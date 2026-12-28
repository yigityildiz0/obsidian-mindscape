import type { App } from 'obsidian';
import { freeArea, isDocked, isTight } from '../overlay/paneLayout';
import { Notice, Platform, debounce } from 'obsidian';
import { Color, Quaternion, Spherical, Vector3 } from 'three';
import type { BenchResult, GraphData } from '../types';
import { hash32 } from '../data/seed';
import type { GalaxySettings, LookSettings, LookState } from '../settings';
import { BRIGHTNESS, DEFAULT_SETTINGS, lookStateOf, parseLooks, RESUME_DELAY, sameLook, toLayoutParams } from '../settings';
import { readGraphColorGroups } from '../settings/graphJsonImport';
import type { ColorTheme } from '../render/colorThemes';
import { COLOR_THEMES } from '../render/colorThemes';
import { GraphStore } from '../data/GraphStore';
import type { GraphChange } from '../data/GraphStore';
import { mergePositionCache } from '../data/positionCache';
import { neighborhood, shortestPath } from '../data/Adjacency';
import { seedRadius } from '../data/seed';
import type { LayoutEngine } from '../layout/LayoutEngine';
import { MainThreadForceLayout } from '../layout/MainThreadForceLayout';
import { WorkerForceLayout } from '../layout/WorkerForceLayout';
import { AggregateRenderer } from '../render/AggregateRenderer';
import { makeNodeColorFn, makeTagColorFn, NEUTRAL, colorGroupsNeedTags, type NodeColorFn } from '../render/palette';
import { isNeutral, pickColor, spreadColors } from '../render/colorSpace';
import { planTopics, topicLabel, type TopicPlan } from '../data/topicPlan';
import { renameInAtlas, type Atlas } from '../layout/atlas';
import type { ColorGroup } from '../settings/graphJsonImport';
import { tokensForThemeMode } from '../render/presets';
import type { VisualTokens } from '../render/presets';
import type { Surface, ThemeMode } from '../settings';
import { PulseLayer } from '../render/PulseLayer';
import { FlowLayer } from '../render/FlowLayer';
import { NavCluster } from '../overlay/NavCluster';
import { DRAG_THRESHOLD_PX } from '../constants';
import type { AgentPulseApi } from '../integrations/agentPulse';
import { asPulseEvent, readPulseStyle } from '../integrations/agentPulse';
import { CameraDirector } from '../interactions/CameraDirector';
import { TourDirector } from '../tour/TourDirector';
import { ControlPanel } from '../overlay/ControlPanel';
import type { StylePreset } from '../render/stylePresets';
import { FORM_PHYSICS, STYLE_PRESETS } from '../render/stylePresets';
import { OpeningSound } from '../audio/openingSound';
import { OPENINGS, placeGlide, placeOpening, type OpeningStage } from '../render/openings';
import { buildForm, type FormId } from '../layout/forms';
import { OverlayManager } from '../overlay/OverlayManager';
import { NodeSearchModal } from './SearchModal';
import { resolveLang, setLang, t } from '../i18n';
import type { LangPref } from '../i18n';
import { collectFrames, observeLongTasks, writeBenchResult, sleep } from '../bench/bench';
import type { QualityTier, TierId } from '../quality/tiers';
import { QualityGovernor, TIERS, pickAutoTier, probeGpu } from '../quality/tiers';
import { AMBIENT_CALM_AFTER_MS, CRUISE_CALM_AFTER_MS, cruiseIntervalMs, demandIntervalMs, frameDemand, type FrameDemandInput } from '../timing/renderDemand';
import { elapsedFrameSeconds, frameDeltaSeconds, progress01, safeFrameSeconds } from '../timing/frameClock';
import { WindowFrameLoop } from '../timing/windowFrameLoop';
import { WindowVisibilityBinding } from '../timing/windowVisibility';
import { selectGraphFiles } from '../data/graphFiles';
import { resolveTagLens, toggleTagLens as nextTagLens, topTags } from '../data/tagLens';
import type { TopTag } from '../data/tagLens';

/** Time of the last automatic rebuild after a lost WebGL context (module-wide, survives view rebuilds). */
let lastAutoRebuild = 0;

const WARM_CACHE_MIN_COVERAGE = 0.8;
// 分级调暗（aDim 目标）：选中/一度=全亮，二度=外壳，其余=淡出。起点值，可眼调。
const SELECT_DIM = { self: 1, d1: 1, d2: 0.45, rest: 0.12 };
/** Nothing has changed on screen for this long → stop requesting frames (> adaptive label refresh). */
const IDLE_AFTER_MS = 160;

/**
 * 唯一的组装点：Store → Layout → Renderer → Director → Overlay → Panel。
 * 自有 rAF 循环：布局热时每帧 1 tick；沉降后零上传。
 */
const ORIGIN = new Vector3();
/** Topics named in the panel; the rest still have their colour in the graph. */
const MAX_LEGEND = 24;

export class GraphController {
	readonly store: GraphStore;
	private layout: LayoutEngine = new WorkerForceLayout();
	private renderer: AggregateRenderer | null = null;
	private director: CameraDirector | null = null;
	private overlay: OverlayManager | null = null;
	private panel: ControlPanel | null = null;
	private tour: TourDirector | null = null;

	private frameLoop: WindowFrameLoop | null = null;
	private paused = false;
	private benchMode = false;
	private benchRunning = false;
	private selected = -1;
	/** Id of the selected node: survives index changes, rebuilds and renames. */
	private selectedId: string | null = null;
	/** 数据重建时算一次；chip 点击只读这份 top 12，避免 Lens 激活时重复排序全部标签。 */
	private topTagList: TopTag[] = [];
	private graphRadius = 200;
	private wasSettled = false;
	private shot: { elapsedMs: number; durMs: number; fromBloom: number } | null = null;
	private maskEl: HTMLElement | null = null;

	private hudFrames: number[] = [];
	private lastHudAt = -Infinity;
	/** No room for note card and help at once. */
	private tight = false;
	/** Camera position of a cold start until its first layout has settled. */
	private coldCamera: Vector3 | null = null;
	private emptyEl: HTMLElement | null = null;
	private boundWin: Window | null = null; // 视图当前所在窗口（可能被移动到弹出窗口，见 issue #4）
	private visibilityBinding: WindowVisibilityBinding | null = null;
	private disposeFns: (() => void)[] = [];
	private saveSoon: () => void;
	/** 结构性操作（存/删/移/改名预设）立即写盘，绕开 800ms 防抖——避免存完立刻退出丢失 */
	private saveNow: () => void;
	/** 过滤查询防抖（#11）：每次生效都要重建图 + 重热布局，逐键触发会把大库打死 */
	private filterSoon: ((q: string) => void) & { cancel(): void };
	/** hub 数量滑杆会连续发 input；只在停手后做一次 O(N+tags) 图重建。 */
	private tagHubsSoon: (() => void) & { cancel(): void };
	/** 当前生效的节点调色函数；面板图例要用它取真实颜色，故在此留一份而不只丢给 renderer */
	private colorFn: NodeColorFn = () => NEUTRAL;
	/** What the vault is about, found in its own structure; null until the first graph. */
	private topicPlan: TopicPlan | null = null;
	/** Colour of a topic → colour on screen (colour separation). */
	private shownColor = new Map<string, Color>();
	private tier: QualityTier = TIERS.high;
	/** Auto quality: GPU-picked start tier + frame-time governor (null until first use). */
	private governor: QualityGovernor | null = null;
	private governorSampling = false;
	private tierDropNoticed = false;
	/** Render on demand: camera pose of the previous frame and when the scene last went still. */
	private lastCamPos = new Vector3(Infinity, 0, 0);
	private lastCamQuat = new Quaternion();
	private idleSince: number | null = null;
	private resumeTimer = 0;
	/** Radius the camera frames (95 % of the notes); also the span of the depth fade. */
	private fitRadius = 200;
	/** Last input / wake-up; ambient-only frames slow down AMBIENT_CALM_AFTER_MS after it. */
	private lastWakeAt = -Infinity;
	private readonly demandInput: FrameDemandInput = {
		layoutActive: false,
		cameraMoving: false,
		directorAnimating: false,
		effectsAnimating: false,
		pulsesAlive: false,
		ambient: false,
		reducedMotion: false,
		bench: false,
	};
	/** Re-arms the devicePixelRatio media query on the view's current window. */
	private armPixelRatioWatch: (() => void) | null = null;
	private reducedMotion = false;
	private disposed = false;
	/** WebGL 上下文丢失时由视图重建（GalaxyView 注入） */
	onContextLost: (() => void) | null = null;
	/** Public API events (select / hover), forwarded to the plugin's api.on listeners. */
	onNodeEvent: ((type: 'select' | 'hover', path: string | null) => void) | null = null;
	private pulses: PulseLayer | null = null;
	private flow: FlowLayer | null = null;
	private nav: NavCluster | null = null;
	private applyMotion: (() => void) | null = null;
	private indexById: Map<string, number> | null = null;
	private hovered = -1;

	constructor(
		private app: App,
		private contentEl: HTMLElement,
		private settings: GalaxySettings,
		saveSettings: () => void,
	) {
		this.store = new GraphStore(app);
		this.saveNow = saveSettings;
		this.saveSoon = debounce(saveSettings, 800, true);
		// 300ms：短到打完就出结果，长到连打不会每键重建（3.2k 笔记的库上一次重建+重热是几十 ms 起）
		this.filterSoon = debounce((q: string) => this.store.setFilterQuery(q), 300, false);
		this.tagHubsSoon = debounce(
			() => this.store.setTagHubs(this.settings.showTagHubs, this.settings.tagHubLimit),
			180,
			false,
		);
	}

	get counts(): { nodes: number; links: number } {
		return { nodes: this.store.data.nodes.length, links: this.store.data.links.length };
	}

	async start(): Promise<void> {
		this.store.init(
			this.settings.showUnresolved,
			this.settings.showOrphans,
			this.settings.showTags,
			this.settings.showTagHubs,
			this.settings.tagHubLimit,
			{ hiddenFolders: this.settings.hiddenFolders, query: this.settings.filterQuery },
			(kind) => this.onDataChanged(kind),
		);
		this.store.setColorGroupsNeedTags(colorGroupsNeedTags(this.settings.colorGroups), false);
		await this.store.ensureCacheReady();
		if (this.disposed) return;
		this.store.rebuild(false);

		// 暖启动：用上次沉降坐标覆盖种子 → 重开即成形
		const coverage = this.applyPositionCache();
		const warm = coverage >= WARM_CACHE_MIN_COVERAGE;

		const container = this.contentEl.createDiv({ cls: 'galaxy-view-canvas' });
		this.graphRadius = seedRadius(this.store.data.nodes.length) * 1.6;
		const startTier = this.pickTier();
		// canvas MSAA only when the first frames go straight to the canvas (Low); a later switch
		// to Low on a context without it keeps AA through a multisampled composer target
		const renderer = new AggregateRenderer(container, this.graphRadius, { antialias: !startTier.composer });
		renderer.topicShares = () => this.topicShares();
		this.renderer = renderer;
		this.store.onRenamed = (from, to, folder) => {
			if (renameInAtlas(this.settings.atlas, from, to, folder)) this.saveSoon();
		};
		this.adoptRedesign();
		this.settings.cruiseSpeed = this.settings.speeds[this.settings.activePreset] ?? 1;
		this.planClusters();
		this.applyColorFn();
		const places = this.store.data.clusters?.targets;
		if (places) this.store.positions.set(places); // a composition is known in advance: no layout to wait for
		renderer.setData(this.store.data, this.store.positions);
		renderer.setGhostLinks(this.settings.showGhostEdges ? this.store.ghostLinks : []);
		const fits = !!places || (warm && this.positionsFitPlan());
		this.initLayout(fits ? 0.06 : 1);
		this.syncPin();

		this.director = new CameraDirector(renderer.camera, renderer.renderer.domElement, {
			onFlyToSelected: () => this.flyToSelected(),
			onResetView: () => this.recenter(),
		});
		this.director.resolvePivot = (out) => this.resolveCruisePivot(out);
		this.director.onResume = () => this.returnToCentre();
		// 盘类默认取景仰角（银河重做默认俯视看盘）；Mindscape：按当前激活预设取景
		const activePreset = [...STYLE_PRESETS, ...this.settings.customPresets].find((p) => p.id === this.settings.activePreset);
		const activeElev = activePreset?.frameElevDeg ?? 18;
		this.director.setFramingElev(activeElev, activePreset?.frameSide, activePreset?.frameTurnDeg, activePreset?.swingDeg, activePreset?.frameZoom);

		this.pulses = new PulseLayer({
			addObject: (o) => renderer.addObject(o),
			removeObject: (o) => renderer.removeObject(o),
			nodePosition: (i, out) => renderer.nodePosition(i, out),
			nodeRadius: (i) => renderer.nodeRadius(i),
			linkCurvature: () => renderer.linkCurvatureAmount,
			pixelScale: () => renderer.pointPixelScale,
			route: (from, to) => renderer.signalRoute(from, to),
			accent: (i) => renderer.topicLine(i),
			axis: () => renderer.formAxis(),
			unit: () => renderer.camera.position.distanceTo(this.director?.target ?? ORIGIN) * 0.0075,
		});
		this.flow = new FlowLayer({
			addObject: (o) => renderer.addObject(o),
			removeObject: (o) => renderer.removeObject(o),
			nodePosition: (i, out) => renderer.nodePosition(i, out),
			linkCurvature: () => renderer.linkCurvatureAmount,
			route: (a, b) => (renderer.inMotion ? null : renderer.signalRoute(a, b)),
			pixelScale: () => renderer.pointPixelScale,
		});
		this.bindReducedMotion();
		this.bindPixelRatioWatch();
		this.buildNav();

		this.overlay = new OverlayManager(this.contentEl, this.app, renderer, {
			openNote: (id) => this.openNote(id),
			focusNode: (i) => this.selectNode(i, true),
			getSelectionDepth: () => this.settings.selectionDepth,
			onSelectionDepth: (depth) => {
				this.settings.selectionDepth = depth;
				this.saveSoon();
				if (this.selected >= 0) this.selectNode(this.selected, false);
			},
		});
		this.overlay.setData(this.store.data, this.graphRadius);
		this.overlay.setMainNotes(this.mainNotes());

		this.tour = new TourDirector({
			nodeCount: () => this.store.data.nodes.length,
			degreeOf: (i) => (this.store.data.nodes[i]?.tag ? 0 : (this.store.data.nodes[i]?.degree ?? 0)),
			nodePosition: (i, out) => renderer.nodePosition(i, out),
			graphRadius: () => this.graphRadius,
			selectNode: (i, fly) => this.selectNode(i, fly),
			clearSelection: () => this.clearSelection(),
			recenter: () => this.recenter(),
			flyPath: (wp, dur, opts) => this.director?.flyPath(wp, dur, opts),
			beginIdleOrbit: () => this.director?.beginFocusOrbit(null),
			onPath: () => this.director?.onPath ?? false,
			onStateChange: (on) => {
				this.panel?.setTourRunning(on);
				if (this.director) this.director.tourActive = on; // 巡游期间强制环绕（即便巡航关）
			},
		});

		this.applySettings();
		this.applyPreset();
		this.applyTier();
		this.buildPanel();
		this.applyTagLens();
		this.syncEmptyState();
		this.bindPicking(renderer.renderer.domElement);
		this.bindContextLost(renderer.renderer.domElement);
		this.bindVisibility();
		this.bindWakeEvents();
		this.resize();

		// 首次导入 2D 配色（仅当从未导入过）
		if (this.settings.colorGroups.length === 0) void this.importColors(false);

		// 开场：暖启动走「拉出式」开场镜头；冷启动直接看星系成形（本身就是剧场）
		const f0 = this.computeFraming();
		this.director.setDistanceLimits(f0.radius);
		if (fits) this.playEstablishing();
		else {
			this.director.setInitialFraming(f0.center, f0.radius);
			this.coldCamera = renderer.camera.position.clone();
		}

		const loop = (now: number, previousNow: number | null) => {
			if (this.disposed) return;
			this.director?.noteWake(performance.now());
			// 不同 Electron 窗口的 rAF timestamp 不保证同一 timeOrigin。窗口切换首帧取 0，
			// 动画使用不截短的安全 elapsed 保持真实时长；模拟/渲染仍限制长帧避免跳跃（#14）。
			const animationDeltaS = elapsedFrameSeconds(now, previousNow);
			const deltaS = frameDeltaSeconds(now, previousNow);
			let stepped = false;
			if (!this.paused) {
				// a preview has its own places; the real layout waits until it is over
				stepped = (this.preview ? this.preview.layout?.step() : this.layout.step()) ?? false;
				if (stepped) this.renderer?.updatePositions();
				if (!this.preview && !this.renderer?.inMotion) this.checkSettled();
				if (!this.benchMode) {
					// tick + 相机 update 一起兜底：任一抛错都不能让异常冒泡冻结整个 rAF 循环
					// （曾因 flyby 的 CatmullRom 采样在 director.update 里抛错，整个视图卡死 = 「点了没反应」）
					try {
						this.tour?.tick(animationDeltaS); // 巡游先编排本帧运动，再由 director 执行；随 paused 冻结
						this.director?.update(now, animationDeltaS, deltaS);
					} catch (err) {
						this.tour?.abort();
						this.director?.cancelMotion(); // 清掉可能损坏的路径/补间，避免下一帧继续抛
						new Notice(t('notice.tourError', { msg: err instanceof Error ? err.message : String(err) }));
					}
				}
				this.stepShot(animationDeltaS);
				this.flow?.update(deltaS);
				this.pulses?.update(animationDeltaS); // returns immediately while no pulse is alive
				this.renderer?.setSignals(this.pulses?.alive ?? false);
				if (this.director) this.renderer?.setSkyTurn(this.director.pictureTurn);
				if (this.director) this.renderer?.setDepthRange(renderer.camera.position.distanceTo(this.director.target), this.fitRadius);
				this.renderer?.render(deltaS, animationDeltaS);
				const { clientWidth: w, clientHeight: h } = this.contentEl;
				const cameraDistance = this.director
					? renderer.camera.position.distanceTo(this.director.target)
					: this.graphRadius * 2.6;
				this.overlay?.update(w, h, cameraDistance, now);
			}
			this.updateHud(now);
			this.scheduleNext(now, previousNow, stepped);
		};
		this.frameLoop = new WindowFrameLoop(loop);
		this.frameLoop.setOwner(this.boundWin ?? this.contentEl.ownerDocument.defaultView ?? window);
	}

	/**
	 * Electron GPU reset (sleep/wake, driver reset, display change) → three.js restores the context itself;
	 * if it has not come back after 2 s, rebuild the view once. A second loss within 30 s shows the click-to-rebuild mask.
	 */
	private bindContextLost(canvas: HTMLElement): void {
		const win = canvas.ownerDocument.defaultView ?? window;
		let timer = 0;
		let mask: HTMLElement | null = null;
		const onLost = (e: Event) => {
			e.preventDefault(); // lets the browser restore the context
			win.clearTimeout(timer);
			timer = win.setTimeout(() => {
				if (Date.now() - lastAutoRebuild > 30_000) {
					lastAutoRebuild = Date.now();
					this.onContextLost?.();
					return;
				}
				mask?.remove();
				mask = this.contentEl.createDiv({ cls: 'gx-mask' });
				const btn = mask.createEl('button', { cls: 'gx-mask-btn', text: t('mask.contextLost') });
				btn.addEventListener('click', () => this.onContextLost?.());
			}, 2000);
		};
		const onRestored = () => {
			win.clearTimeout(timer);
			mask?.remove(); // the driver came back after all: no need to ask for a rebuild
			mask = null;
			this.requestRender();
		};
		canvas.addEventListener('webglcontextlost', onLost);
		canvas.addEventListener('webglcontextrestored', onRestored);
		this.disposeFns.push(() => {
			win.clearTimeout(timer);
			canvas.removeEventListener('webglcontextlost', onLost);
			canvas.removeEventListener('webglcontextrestored', onRestored);
		});
	}

	private openNote(id: string): void {
		const pane = this.settings.openIn === 'window' && !Platform.isDesktopApp ? 'tab' : this.settings.openIn;
		void this.app.workspace.openLinkText(id, '', pane);
	}

	/** Select a note by path and fly to it; false when the graph does not contain it. */
	showNote(path: string): boolean {
		const i = this.indexOfPath(path);
		if (i < 0) return false;
		this.selectNode(i, true);
		return true;
	}

	/** Setting "Follow the active note": quiet when the note is already selected or filtered out. */
	followNote(path: string): void {
		if (this.settings.followActive && path !== this.selectedId) this.showNote(path);
	}

	resize(): void {
		// 视图可能被「移动到新窗口」——document 变了就重绑可见性（否则旧观察器误判不可见 → 黑屏，issue #4）
		if (this.contentEl.ownerDocument.defaultView !== this.boundWin) this.rebindVisibility();
		const { clientWidth: w, clientHeight: h } = this.contentEl;
		this.renderer?.resize(w, h);
		this.syncPane();
		this.requestRender();
	}

	/** Narrow pane or phone: panel folded, card as a bottom sheet, one overlay at a time. */
	private syncPane(): void {
		const { clientWidth } = this.contentEl;
		const docked = isDocked(clientWidth, this.settings.panelWidth, this.tier.id === 'mobile');
		this.tight = docked || isTight(clientWidth, this.settings.panelWidth);
		this.contentEl.toggleClass('gx-tight', this.tight);
		this.contentEl.toggleClass('gx-docked', docked);
		this.panel?.setDocked(docked);
		this.overlay?.setDocked(docked);
		this.syncInsets();
	}

	private syncInsets(): void {
		const left = (this.panel?.width ?? 0) + 18;
		const right = (this.nav?.width ?? 0) + 18;
		this.overlay?.setInsets(left, right);
		// a folded panel is only a strip at the top; in a docked pane it opens over the scene
		const beside = !!this.panel?.isOpen && !this.contentEl.hasClass('gx-docked');
		const { shift, share } = freeArea(beside ? this.contentEl.clientWidth : 0, left, right);
		this.renderer?.setShift(shift);
		if (this.director) this.director.visibleShare = share;
		this.requestRender();
	}

	// ---------- 暖启动与开场镜头 ----------

	private applyPositionCache(): number {
		const cache = this.settings.positionCache;
		const nodes = this.store.data.nodes;
		if (nodes.length === 0) return 0;
		let hits = 0;
		nodes.forEach((n, i) => {
			const p = cache[n.id];
			if (!Array.isArray(p) || !p.every(Number.isFinite) || p.length < 3) return; // one broken entry must not poison the layout
			this.store.positions[i * 3] = p[0];
			this.store.positions[i * 3 + 1] = p[1];
			this.store.positions[i * 3 + 2] = p[2];
			hits++;
		});
		return hits / nodes.length;
	}

	private checkSettled(): void {
		const settled = this.layout.isSettled();
		if (settled && !this.wasSettled) {
			this.renderer?.refreshClusterClouds(); // 集群云雾按沉降后的坐标重算
			if (!this.threadsDrawn) this.renderer?.showForm();
			this.threadsDrawn = false;
			if (!this.store.data.clusters?.targets) this.settledPlaces.set(this.settings.activePreset, this.store.positions.slice());
			if (this.settings.physics.cortex > 0) this.renderer?.recolor(); // midline fade follows settled hemispheres
			this.director?.setDistanceLimits(this.computeFraming().radius);
			this.fitAfterColdStart();
			// free layouts find their size while they settle: frame the finished picture unless the user looks elsewhere
			if (this.reframe && this.selected < 0 && this.director?.untouched) this.returnToCentre();
			this.reframe = false;
			// 沉降时刻：写暖启动缓存（坐标取整 1 位小数，控制 data.json 体积）
			// the places of a composition are worked out from the vault each time: nothing to store
			if (this.store.data.clusters?.targets) this.settings.positionCache = {};
			else this.settings.positionCache = mergePositionCache(this.settings.positionCache, this.store.data.nodes, this.store.positions, (id) =>
				this.app.vault.getAbstractFileByPath(id) !== null,
			);
			this.saveSoon();
		}
		this.wasSettled = settled;
	}

	/** A cold start frames the small seed cloud; once it has spread out, show all of it unless the user already looks elsewhere. */
	private fitAfterColdStart(): void {
		const start = this.coldCamera;
		this.coldCamera = null;
		const { renderer, director } = this;
		if (!start || !renderer || !director || this.selected >= 0 || director.tourActive) return;
		if (renderer.camera.position.distanceTo(start) > start.length() * 0.01) return;
		const f = this.computeFraming();
		director.resetView(f.center, f.radius);
	}

	private playEstablishing(): void {
		const renderer = this.renderer;
		const director = this.director;
		if (!renderer || !director) return;
		this.maskEl = this.contentEl.createDiv({ cls: 'gx-mask' });
		this.maskEl.createDiv({ cls: 'gx-mask-text', text: t('mask.building') });
		// 等几帧让首批渲染就绪，再揭幕拉出
		window.setTimeout(() => {
			if (!this.maskEl) return;
			this.maskEl.addClass('is-fading');
			window.setTimeout(() => {
				this.maskEl?.remove();
				this.maskEl = null;
			}, 650);
			this.playOpening();
		}, 450);
	}

	/** 开场期间辉光从 1.8× 回落到设置值（NASA「明亮诞生」） */
	private stepShot(deltaS: number): void {
		if (!this.shot || !this.renderer) return;
		this.shot.elapsedMs += safeFrameSeconds(deltaS) * 1000;
		const t = progress01(this.shot.elapsedMs, this.shot.durMs);
		const v = this.shot.fromBloom + (this.settings.bloom.strength - this.shot.fromBloom) * t;
		this.renderer.setBloomStrength(v);
		if (t >= 1) this.shot = null;
	}

	// ---------- 数据 ----------

	/** Colours for new topics when a theme is chosen; empty = the widest gap in what is already used. */
	private topicPalette(): string[] {
		const theme = COLOR_THEMES.find((th) => th.id === this.settings.colorTheme);
		return theme ? this.themeColors(theme) : [];
	}

	/** Colour a note gets from the user's own groups, null = none of them. */
	private groupColor(groups: readonly ColorGroup[]): (i: number) => string | null {
		const none = new Color();
		const fn = makeNodeColorFn(groups, () => none);
		return (i) => {
			const node = this.store.data.nodes[i];
			const c = node ? fn(node) : none;
			return c === none ? null : `#${c.getHexString()}`;
		};
	}

	/** Notes that a list of single files paints grey: a tool's way of saying "no topic yet". A grey folder or tag rule is a wish and stays. */
	private unsorted(): (i: number) => boolean {
		const files = new Set<string>();
		for (const g of this.settings.colorGroups) {
			if (g.label || !isNeutral(g.color) || !/^path:"[^"]+\.\w+"(\s+OR\s+path:"[^"]+\.\w+")*$/.test(g.query.trim())) continue;
			for (const m of g.query.matchAll(/path:"([^"]+)"/g)) files.add(m[1]!.toLowerCase());
		}
		return (i) => files.has(this.store.data.nodes[i]!.id.toLowerCase());
	}

	/** Topics, their colours and the places of the main notes. A filtered graph is only a glimpse: nothing of it is remembered. */
	private readTopics(): TopicPlan {
		const { nodes } = this.store.data;
		const before = JSON.stringify(this.settings.atlas);
		const glimpse = this.store.isPartial() || nodes.length === 0;
		const atlas = glimpse ? (JSON.parse(before) as Atlas) : this.settings.atlas;
		this.topicPlan = this.planFrom(atlas);
		if (!glimpse && JSON.stringify(atlas) !== before) this.saveSoon();
		return this.topicPlan;
	}

	private planFrom(atlas: Atlas): TopicPlan {
		const { nodes, links } = this.store.data;
		return planTopics({
			nodes, links, atlas,
			centre: this.settings.cruisePivot === 'node' ? this.resolvePivotNodeIndex() : -1,
			tagsOf: (i) => this.store.tagsOf(nodes[i]!.id),
			groupColor: this.settings.colorGroups.length > 0 ? this.groupColor(this.settings.colorGroups) : undefined,
			unsorted: this.unsorted(),
			palette: this.topicPalette(),
			cycle: this.settings.colorTheme === 'mono',
		});
	}

	/** The one way colours reach the graph: the user's groups first, else the topic; then the separation chosen by the user. */
	private applyColorFn(groups: readonly ColorGroup[] = this.settings.colorGroups): void {
		const { nodes } = this.store.data;
		const plan = this.topicPlan ?? this.readTopics();
		const own = new Map<string, Color>();
		const byKey = new Map<string, Color>();
		nodes.forEach((n, i) => {
			const hex = plan.color.get(plan.key[i] ?? '');
			if (!hex) return;
			let c = byKey.get(hex);
			if (!c) byKey.set(hex, (c = new Color(hex)));
			own.set(n.id, c);
		});
		const rest: NodeColorFn = (n) => own.get(n.id) ?? NEUTRAL;
		const freed = new Set([...plan.freed].map((i) => nodes[i]?.id));
		const grouped = makeNodeColorFn(groups, rest);
		const base: NodeColorFn = groups.length > 0 ? (n) => (freed.has(n.id) ? rest(n) : grouped(n)) : rest;
		const raw = this.settings.showTags && this.settings.colorByTag ? makeTagColorFn(base) : base;
		this.shownColor.clear();
		const { colorSpread, colorBlind } = this.settings;
		if (colorSpread > 0 || colorBlind) {
			const used = [...new Set(nodes.map((n) => `#${raw(n).getHexString()}`))].sort();
			for (const [from, to] of spreadColors(used, Math.max(colorSpread, colorBlind ? 0.6 : 0), colorBlind)) this.shownColor.set(from, new Color(to));
			this.colorFn = (n) => {
				const c = raw(n);
				return this.shownColor.get(`#${c.getHexString()}`) ?? c;
			};
		} else this.colorFn = raw;
		this.renderer?.setColorFn(this.colorFn);
		this.panel?.refreshFolders();
		this.panel?.refreshTopics();
	}

	/** Groups or theme changed: topics follow, places stay until the graph itself changes. */
	private recolorTopics(): void {
		this.readTopics();
		this.applyColorFn();
		this.renderer?.recolor();
		this.syncNebulaTint();
		this.requestRender();
		this.saveSoon();
	}

	/** Colour most notes of a top folder have in the graph, for the legend. */
	private folderHex(folder: string): string {
		const count = new Map<string, number>();
		for (const n of this.store.data.nodes) {
			if (n.folderTop !== folder || n.unresolved || n.tag) continue;
			const hex = `#${this.colorFn(n).getHexString()}`;
			count.set(hex, (count.get(hex) ?? 0) + 1);
		}
		return [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? `#${NEUTRAL.getHexString()}`;
	}

	private onDataChanged(kind: GraphChange): void {
		this.requestRender();
		if (kind === 'ghosts') {
			this.syncGhostLinks(); // suggested links never move the graph
			return;
		}
		this.topTagList = topTags(this.store.data, 12, this.settings.tagLens);
		if (!this.renderer) return;
		if (kind === 'attributes') {
			if (this.preview) this.preview.data = { ...this.preview.data, nodes: this.store.data.nodes };
			this.renderer.refreshAttributes(this.preview?.data ?? this.store.data);
			this.applyTagLens();
			return;
		}
		this.indexById = null;
		this.flow?.setLinks([], '#ffffff');
		this.pulses?.clear(); // node indices are about to change
		if (this.dropPreview()) {
			this.applyCruise();
			this.frameLook(this.lookById(this.settings.activePreset));
		}
		this.settledPlaces.clear();
		this.tour?.abort(); // 索引即将重排，中止巡游以免飞错节点
		if (this.hovered >= 0) this.onNodeEvent?.('hover', null);
		this.hovered = -1;
		const keepId = this.selectedId === null ? null : this.store.currentId(this.selectedId);
		const keep = keepId === null ? -1 : this.indexOfPath(keepId);
		this.selected = -1;
		this.growGraphRadius();
		this.planClusters();
		this.applyColorFn(); // topics may have changed: colours and legend follow
		this.renderer.setData(this.store.data, this.store.positions);
		this.syncGhostLinks();
		this.overlay?.setData(this.store.data, this.graphRadius, keep);
		this.overlay?.setMainNotes(this.mainNotes());
		if (keep >= 0) {
			this.selectNode(keep, false);
			this.renderer.snapFocus(); // the selection never went away: no fade
			this.applyTagLens();
		} else this.clearSelection();
		// 过滤到空图时给一句——整个 3D 视图空掉会像崩了，这个不是「一试就懂」的
		this.panel?.setFilterEmpty(this.store.isFiltered() && this.store.data.nodes.length === 0);
		this.syncEmptyState();
		// 身份保持合并已保住旧坐标，低温重热让新节点滑入而不是全图爆炸
		this.initLayout(0.3);
		this.syncPin();
		this.wasSettled = false;
	}

	private syncGhostLinks(): void {
		this.renderer?.setGhostLinks(this.settings.showGhostEdges ? this.store.ghostLinks : []);
	}

	/**
	 * Scene size follows a vault that outgrew it (opened empty or filtered, bulk import). It never shrinks:
	 * a filter must not zoom the scene.
	 */
	private growGraphRadius(): void {
		const wanted = seedRadius(this.store.data.nodes.length) * 1.6;
		if (wanted < this.graphRadius * 1.25) return;
		this.graphRadius = wanted;
		this.renderer?.setGraphRadius(wanted);
		this.director?.setDistanceLimits(wanted);
		if (this.selectedId === null) this.director?.resetView(new Vector3(), wanted);
	}

	/** A black canvas looks broken: say why there is nothing to see. */
	private syncEmptyState(): void {
		if (this.store.data.nodes.length > 0) {
			this.emptyEl?.remove();
			this.emptyEl = null;
			return;
		}
		this.emptyEl ??= this.contentEl.createDiv({ cls: 'gx-empty', attr: { role: 'status' } });
		this.emptyEl.empty();
		const filtered = this.store.isFiltered();
		const art = this.emptyEl.createDiv({ cls: 'gx-empty-art', attr: { 'aria-hidden': 'true' } });
		for (let i = 0; i < 3; i++) art.createDiv();
		this.emptyEl.createDiv({ cls: 'gx-empty-title', text: t(filtered ? 'empty.filtered' : 'empty.title') });
		this.emptyEl.createDiv({ cls: 'gx-empty-text', text: t(filtered ? 'empty.filteredText' : 'empty.text') });
	}

	/** Build current layout parameters, anchoring the pinned orbit node at origin when active. */
	private currentLayoutParams(s: { physics: GalaxySettings['physics']; look: { form: FormId } } = this.settings, clusters = this.store.data.clusters): import('../types').LayoutParams {
		// a form places the notes itself; the forces must not argue with it
		const formed = s.look.form !== 'none' && !!clusters?.targets;
		// too few links for a composition: the calm default forces take over (FORM_PHYSICS alone would leave a heap)
		const loose = s.look.form !== 'none' ? DEFAULT_SETTINGS.physics : s.physics;
		const params = toLayoutParams(formed ? FORM_PHYSICS : loose);
		if (this.settings.cruisePivot === 'node') {
			const idx = this.resolvePivotNodeIndex();
			if (idx >= 0) params.pinnedIndex = idx;
		}
		return params;
	}

	/** Main notes and their side notes for the constellation layout; null while it is off. */
	private planClusters(): void {
		const data = this.store.data;
		const form = this.settings.look.form;
		const { plan } = this.readTopics();
		data.sculpture = null;
		data.clusters = this.settings.physics.cluster > 0 || form !== 'none' ? plan : null;
		if (form !== 'none' && plan) {
			const { nodes, links } = data;
			data.sculpture = buildForm({ form, links, ids: nodes.map((n) => n.id), degree: nodes.map((n) => n.degree), born: nodes.map((n) => n.born ?? 0) }, plan);
		}
		this.director?.motionAxis.set(...(data.sculpture?.axis ?? [0, 1, 0]));
		this.plannedForm = form;
		this.syncedCentre = this.centreKey();
	}

	private syncedCentre = '';

	private centreKey(): string {
		return `${this.settings.cruisePivot}|${this.settings.cruisePivotNode}`;
	}

	/** The form the current plan was made for. */
	private plannedForm: FormId = 'none';

	/** Saved positions may come from another layout: then the graph has to form anew instead of warming up. */
	private positionsFitPlan(): boolean {
		const plan = this.store.data.clusters;
		if (!plan) return true;
		const pos = this.store.positions;
		let off = 0;
		let size = 0;
		plan.hubs.forEach((h, k) => {
			const [x, y, z] = [plan.anchors[k * 3]!, plan.anchors[k * 3 + 1]!, plan.anchors[k * 3 + 2]!];
			off += Math.hypot(pos[h * 3]! - x, pos[h * 3 + 1]! - y, pos[h * 3 + 2]! - z);
			size += Math.hypot(x, y, z);
		});
		return off < size * 0.35;
	}

	/** Layout setting or centre changed. Rebuilds the plan only when it matters, else just retunes the forces. */
	private relayout(replan: boolean, glide = true): void {
		const had = !!this.store.data.clusters;
		const form = this.settings.look.form;
		const wants = this.settings.physics.cluster > 0 || form !== 'none';
		if (had !== wants || (wants && replan) || form !== this.plannedForm) {
			this.planClusters();
			this.renderer?.refreshAttributes(this.store.data);
			this.overlay?.setMainNotes(this.mainNotes());
			const from = this.renderer?.shownPositions();
			// the places are known already: the layout only holds them, the way there is a movement on screen
			const known = this.store.data.clusters?.targets ?? (glide ? undefined : this.settledPlaces.get(this.settings.activePreset));
			if (known?.length === this.store.positions.length) this.store.positions.set(known);
			this.initLayout(known ? 0.02 : 0.7);
			if (glide && known && from) this.glideFrom(from);
		} else if (form !== 'none' && this.store.data.clusters?.targets) {
			this.syncPin(); // same composition: every note is already in its place
			this.requestRender();
			return;
		} else this.layout.updateParams(this.currentLayoutParams());
		this.syncedCentre = this.centreKey();
		this.syncPin();
		this.wasSettled = false;
		this.requestRender();
	}

	private mainNotes(): readonly number[] {
		return Array.from(this.store.data.clusters?.hubs ?? []);
	}

	private syncPin(): void {
		const pin = this.settings.cruisePivot === 'node' ? this.resolvePivotNodeIndex() : -1;
		this.renderer?.setPin(pin, this.settings.pinHalo);
	}

	/** Every movement starts from the framing of the look. */
	private restartCruise(): void {
		this.requestRender();
		if (!this.director || !this.settings.cruise) return;
		this.director.resetCruiseAnchor();
		this.returnToCentre();
	}

	/** After the quiet time: glide back to the centre (pinned note, selected note or the whole graph), then turn. */
	private returnToCentre(): boolean {
		const director = this.director;
		if (!director) return false;
		if (this.settings.cruisePivot === 'selected' && this.selected >= 0) return false; // keep turning around it where the user left it
		// only the camera returns: an open card, the selection and a chosen topic stay as they are
		const f = this.computeFraming();
		director.setDistanceLimits(f.radius);
		director.resetView(f.center, f.radius, () => director.beginFocusOrbit(null));
		return true;
	}

	/** Worker 优先，创建失败（罕见环境）回退主线程实现 */
	private initLayout(initialAlpha: number): void {
		this.renderer?.hideForm();
		const params = this.currentLayoutParams();
		const useMainThread = (alpha: number) => {
			this.layout.dispose();
			this.layout = new MainThreadForceLayout();
			this.layout.init(this.store.data, this.store.positions, params, alpha);
			new Notice(t('notice.workerFallback'));
		};
		// a worker that is blocked after creation reports it as an event, not as an exception
		if (this.layout instanceof WorkerForceLayout) {
			this.layout.onError = () => {
				if (!this.disposed) useMainThread(initialAlpha);
			};
		}
		try {
			this.layout.init(this.store.data, this.store.positions, params, initialAlpha);
		} catch (err) {
			if (this.layout instanceof MainThreadForceLayout) throw err;
			useMainThread(initialAlpha);
		}
	}

	// ---------- 质量档位（M4） ----------

	/** Platform.isMobile is a hard cap; a manual choice always wins; auto = GPU pick + governor. */
	private pickTier(): QualityTier {
		if (Platform.isMobile) return TIERS.mobile;
		const o = this.settings.qualityOverride;
		if (o !== 'auto') return TIERS[o];
		return TIERS[this.autoGovernor().tier];
	}

	/** Lazily probe the GPU once and seed the governor from it. */
	private autoGovernor(): QualityGovernor {
		if (this.governor) return this.governor;
		const win = this.contentEl.ownerDocument.defaultView ?? window;
		const nav = win.navigator as Navigator & { deviceMemory?: number };
		const pick = pickAutoTier({
			gpu: probeGpu(this.contentEl.ownerDocument),
			devicePixelRatio: win.devicePixelRatio || 1,
			viewportW: this.contentEl.clientWidth || win.innerWidth,
			viewportH: this.contentEl.clientHeight || win.innerHeight,
			hardwareConcurrency: nav.hardwareConcurrency,
			deviceMemory: nav.deviceMemory,
		});
		this.governor = new QualityGovernor(pick.start, pick.ceiling);
		return this.governor;
	}

	private get autoQuality(): boolean {
		return !Platform.isMobile && this.settings.qualityOverride === 'auto';
	}

	applyTier(): void {
		const prev = this.tier.id;
		this.tier = this.pickTier();
		const auto = this.autoQuality;
		if (this.governor) this.governor.enabled = auto;
		if (this.tier.id === 'mobile') this.tour?.abort(); // 移动档禁用巡游（面板分区也隐藏）
		this.renderer?.applyTier(this.tier, this.settings.bloom.strength);
		this.renderer?.setRenderScale(auto && this.governor ? this.governor.renderScale : 1);
		this.overlay?.setBudgets(this.tier.hubLabels, this.tier.neighborLabels);
		this.contentEl.toggleClass('gx-mobile', this.tier.id === 'mobile');
		this.syncPane();
		this.store.setCaps(this.tier.nodeCap, this.tier.linkCap); // 变化时触发重建
		if (this.tier.nodeCap !== null && prev !== this.tier.id) {
			const total = selectGraphFiles(this.app.vault.getFiles()).length;
			if (total > this.tier.nodeCap) new Notice(t('notice.mobileCap', { n: this.tier.nodeCap, total }));
		}
		this.syncFlow();
		this.refreshQualityStatus();
		this.requestRender();
	}

	/** Panel line under the quality buttons: the tier actually running (and its render scale). */
	private refreshQualityStatus(): void {
		const scale = this.autoQuality && this.governor ? this.governor.renderScale : 1;
		this.panel?.setQualityStatus(this.tier.id, Math.round(scale * 100));
	}

	/**
	 * Feed the governor with continuous, uncapped frames of a settled scene. Idle gaps, capped
	 * ambient frames, reveals and benchmarks are not samples; an interruption restarts its hold timers.
	 */
	private sampleGovernor(now: number, previousNow: number | null, sampleable: boolean): void {
		const g = this.governor;
		if (!g || !this.autoQuality) return;
		if (!sampleable || previousNow === null) {
			if (this.governorSampling) g.interrupt();
			this.governorSampling = false;
			return;
		}
		this.governorSampling = true;
		const prevTier: TierId = g.tier;
		if (!g.sample(now, now - previousNow)) return;
		if (g.tier !== prevTier) {
			const dropped = TIERS[g.tier].starScale < TIERS[prevTier].starScale;
			this.applyTier();
			if (dropped && !this.tierDropNoticed) {
				this.tierDropNoticed = true;
				new Notice(t('notice.watchdog'));
			}
		} else {
			this.renderer?.setRenderScale(g.renderScale);
			this.refreshQualityStatus();
		}
	}

	// ---------- 按需渲染 (render on demand) ----------

	/** Wake the frame loop: input, setting/data change, pulse, resize. Cheap and idempotent. */
	requestRender(): void {
		this.idleSince = null;
		this.lastWakeAt = performance.now();
		this.frameLoop?.setMinInterval(0); // a capped ambient loop must answer input on the next frame
		this.frameLoop?.wake();
	}

	/** Any pointer/key/form activity inside the view (canvas, panel, nav, card) wakes rendering. */
	private bindWakeEvents(): void {
		const wake = () => this.requestRender();
		// a bare hover move only matters when the hovered node changes (setHovered wakes then)
		const onMove = (e: PointerEvent) => {
			if (e.buttons !== 0) this.requestRender();
		};
		const types = ['pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'change', 'focusin'] as const;
		for (const type of types) this.contentEl.addEventListener(type, wake, { capture: true, passive: true });
		this.contentEl.addEventListener('pointermove', onMove, { capture: true, passive: true });
		this.disposeFns.push(() => {
			for (const type of types) this.contentEl.removeEventListener(type, wake, { capture: true });
			this.contentEl.removeEventListener('pointermove', onMove, { capture: true });
		});
	}

	private cameraMoved(): boolean {
		const cam = this.renderer?.camera;
		if (!cam) return false;
		const dist = this.director ? cam.position.distanceTo(this.director.target) : this.graphRadius;
		const eps = Math.max(dist * 1e-5, 1e-6);
		const moved = cam.position.distanceToSquared(this.lastCamPos) > eps * eps || 1 - Math.abs(cam.quaternion.dot(this.lastCamQuat)) > 1e-11;
		this.lastCamPos.copy(cam.position);
		this.lastCamQuat.copy(cam.quaternion);
		return moved;
	}

	/** After each frame: decide continuous / ambient (maybe capped) / idle, and sample the governor. */
	private scheduleNext(now: number, previousNow: number | null, stepped: boolean): void {
		const loop = this.frameLoop;
		const renderer = this.renderer;
		if (!loop || !renderer) return;
		if (this.paused) {
			this.sampleGovernor(now, previousNow, false);
			loop.sleep(); // the visibility binding wakes us
			return;
		}
		const layoutActive = stepped || !this.layout.isSettled() || !!(this.preview?.layout && !this.preview.layout.isSettled());
		const effects = renderer.animating || this.shot !== null || this.maskEl !== null;
		const d = this.demandInput;
		const cruising = this.director?.isCruising ?? false;
		d.layoutActive = layoutActive;
		d.cameraMoving = this.cameraMoved();
		d.directorAnimating = (this.director?.animating ?? false) || (this.tour?.isRunning ?? false);
		d.effectsAnimating = effects;
		d.pulsesAlive = this.pulses?.alive ?? false;
		d.ambient = renderer.ambientActive || (this.flow?.alive ?? false);
		d.reducedMotion = this.reducedMotion;
		d.bench = this.benchMode || this.benchRunning;
		const demand = frameDemand(d);
		const quietFor = now - this.lastWakeAt;
		let interval = demandIntervalMs(demand, this.tier.ambientFps, quietFor >= AMBIENT_CALM_AFTER_MS);
		if (cruising && !layoutActive && !effects && !d.pulsesAlive && !d.bench && quietFor >= CRUISE_CALM_AFTER_MS) {
			interval = cruiseIntervalMs(this.settings.cruiseFps, this.contentEl.ownerDocument.hasFocus());
		}
		loop.setMinInterval(interval);
		this.sampleGovernor(now, previousNow, demand !== 'idle' && interval === 0 && !layoutActive && !effects && !this.benchRunning);
		if (demand !== 'idle') {
			this.idleSince = null;
			return;
		}
		this.idleSince ??= now;
		if (now - this.idleSince < IDLE_AFTER_MS) return;
		this.idleSince = null;
		loop.sleep();
		// the camera only waits for its turn: draw nothing until then
		const wait = this.director?.waitMs ?? 0;
		if (wait > 0 && Number.isFinite(wait)) {
			this.director?.noteSleep(performance.now());
			window.clearTimeout(this.resumeTimer);
			this.resumeTimer = window.setTimeout(() => this.requestRender(), wait + 20);
		}
		this.showIdleHud();
	}

	// ---------- 设置与视觉方向 ----------

	private applySettings(): void {
		this.requestRender();
		const s = this.settings;
		this.renderer?.setBrightness(s.brightness);
		this.renderer?.setBloomParams(s.bloom);
		this.renderer?.setNodeScale(s.look.nodeSize);
		this.renderer?.setLinkOpacity(s.look.linkOpacity);
		this.renderer?.setLinkCurve(s.look.linkCurve);
		this.renderer?.setSizeMode(s.look.sizeBy);
		this.applyLook();
		this.renderer?.setMidlineFade(s.physics.cortex > 0);
		this.renderer?.setStarfieldEnabled(s.showStarfield);
		this.renderer?.setBackdrop(s.backdrop);
		this.overlay?.setLabelMode(s.labelMode);
		this.overlay?.setLabelScale(s.labelScale);
		this.applyMotion?.();
		this.syncFlow();
		this.syncNebulaTint();
		this.renderer?.setSpace(s.space);
		if (this.renderer) this.renderer.twinkleFreq = s.look.twinkle;
		if (this.director) {
			this.applyCruise();
			if (this.director.controlScheme !== s.controlScheme) {
				this.director.setControlScheme(s.controlScheme);
				this.nav?.refresh();
			}
		}
	}

	/** The built-in look this one is made of: its camera sequence and its signal effect. */
	lookId(): string {
		const { activePreset, look } = this.preview ? { activePreset: this.preview.id, look: this.preview.look } : this.settings;
		if (STYLE_PRESETS.some((p) => p.id === activePreset)) return activePreset;
		return STYLE_PRESETS.find((p) => p.look.form === look.form && (look.form !== 'none' || p.id === 'minimal'))?.id ?? 'minimal';
	}

	/** Rotation: speed, axis and how long the view waits before it returns to its centre. */
	private applyCruise(): void {
		const { director, settings: s } = this;
		if (!director) return;
		director.cruiseEnabled = s.cruise;
		director.cruiseSpeed = this.preview ? (s.speeds[this.preview.id] ?? 1) : s.cruiseSpeed;
		director.cruiseMode = s.cruiseMode;
		director.motionLook = this.lookId();
		director.motionAxis.set(...((this.preview?.data ?? this.store.data).sculpture?.axis ?? [0, 1, 0]));
		director.resumeDelayMs = s.resumeDelayS >= RESUME_DELAY.never ? Infinity : s.resumeDelayS * 1000;
	}

	/** Topics with their colour on screen, biggest first. */
	private topics(): { label: string; color: string; count: number }[] {
		const plan = this.topicPlan;
		if (!plan) return [];
		const names = new Map<string, string>();
		for (const g of this.settings.colorGroups) if (g.label && !names.has(g.color.toLowerCase())) names.set(g.color.toLowerCase(), g.label);
		const found = new Map<string, { label: string; color: string; count: number }>();
		this.store.data.nodes.forEach((n, i) => {
			const key = plan.key[i];
			if (!key) return;
			const label = key.startsWith('h:') ? names.get(key.slice(2)) : topicLabel(key);
			if (!label) return;
			const color = `#${this.colorFn(n).getHexString()}`;
			const t = found.get(color);
			if (t) t.count++;
			else found.set(color, { label, color, count: 1 });
		});
		return [...found.values()].sort((x, y) => y.count - x.count).slice(0, MAX_LEGEND);
	}

	/** Share of each colour among the notes, biggest first (for the dial of a form). */
	private topicShares(): { color: string; share: number }[] {
		const count = new Map<string, number>();
		for (const n of this.store.data.nodes) {
			const hex = `#${this.colorFn(n).getHexString()}`;
			count.set(hex, (count.get(hex) ?? 0) + 1);
		}
		const all = Math.max(this.store.data.nodes.length, 1);
		return [...count].sort((a, b) => b[1] - a[1]).map(([color, n]) => ({ color, share: n / all }));
	}

	private focusTopic(color: string | null): void {
		this.clearSelection();
		if (color === null) return;
		const nodes = this.store.data.nodes;
		const has = nodes.map((n) => `#${this.colorFn(n).getHexString()}` === color);
		this.renderer?.setFocus((i) => (has[i] ? SELECT_DIM.self : SELECT_DIM.rest));
		this.overlay?.setFocusFilter((i) => has[i] ?? false);
	}

	/** Look options of the active settings (or of a previewed preset). */
	private applyLook(look: LookSettings = this.settings.look): void {
		this.renderer?.setNodeStyle(look.nodeStyle);
		this.renderer?.setLinkFocus(look.linkFocus);
		this.renderer?.setDepth(look.depth);
		this.renderer?.setFormLook(look.fibres, look.motion);
	}

	/** Link lights: only for a selected note, only where the tier can afford a halo, never with reduced motion. */
	private syncFlow(): void {
		this.flow?.setEnabled(this.settings.linkFlow && this.tier.nodeHalo && !this.reducedMotion);
	}

	/** 星云天幕染色 = 当前配色前两组（无导入色时回退哈勃青/紫）；换主题/洗牌/导入后调用 */
	private syncNebulaTint(): void {
		const top = this.topics();
		const a = top[0]?.color ?? '#46d4dc';
		const b = top[1]?.color ?? top[0]?.color ?? '#9a7fe0';
		this.renderer?.setNebulaTint(a, b);
	}

	/** 风格预设 = 辉光+力学+外观+星空+配色 成套切换（点击提交） */
	applyStylePreset(p: StylePreset, fresh = false): void {
		const shown = this.renderer?.shownPositions(); // a click on a previewed look goes on from the preview
		this.dropPreview();
		if (!fresh) this.stashLook();
		// a look comes back the way it was left, unless its defaults are asked for
		const state: LookState = fresh ? p : this.stateOf(p);
		this.settings.cruiseSpeed = this.settings.speeds[p.id] ?? 1;
		Object.assign(this.settings.bloom, state.bloom);
		Object.assign(this.settings.physics, state.physics);
		Object.assign(this.settings.look, state.look);
		Object.assign(this.settings.space, state.space);
		this.settings.showStarfield = state.starfield;
		this.settings.activePreset = p.id;
		this.settings.surface = p.surface ?? 'space';
		this.applySettings(); // 含 setStarfieldEnabled
		this.applyPreset(); // global themeMode applies across every preset
		const theme = COLOR_THEMES.find((t) => t.id === p.theme);
		// Imported per-note colors win: a preset must not repaint them with a palette.
		if (theme && this.settings.colorTheme !== 'imported') this.applyColorTheme(theme); // 套用并持久化配色
		this.relayout(false, false);
		this.frameLook(p);
		if (this.settings.look.form !== 'none' && this.store.data.nodes.length > 0 && !this.store.data.clusters?.targets) new Notice(t('look.tooFew'));
		this.clearSelection();
		this.playOpening(shown);
		this.saveNow(); // chosen looks survive even if the app is closed right away
	}

	/** What was changed in a look; changes made to an older version of it that worked differently no longer fit. */
	private stateOf(p: StylePreset): LookState {
		const own = this.settings.lookOverrides[p.id];
		return own && own.look.form === p.look.form ? own : p;
	}

	/** The active look was redesigned since the last session: take its new values. */
	private adoptRedesign(): void {
		const s = this.settings;
		const p = STYLE_PRESETS.find((x) => x.id === s.activePreset);
		if (!p || p.look.form === s.look.form) return;
		Object.assign(s.bloom, p.bloom);
		Object.assign(s.physics, p.physics);
		Object.assign(s.look, p.look);
		Object.assign(s.space, p.space);
		s.showStarfield = p.starfield;
		delete s.lookOverrides[p.id];
	}

	private readonly sound = new OpeningSound(() => this.contentEl.ownerDocument.defaultView ?? window);

	private frameLook(p: StylePreset | undefined): void {
		this.director?.setFramingElev(p?.frameElevDeg ?? 18, p?.frameSide, p?.frameTurnDeg, p?.swingDeg, p?.frameZoom);
	}

	// ---------- openings and previews ----------

	/** Settled places of looks without a form, so that they come back at once. */
	private settledPlaces = new Map<string, Float32Array>();
	private threadsDrawn = false;
	private reframe = false;
	private preview: { id: string; look: LookSettings; data: GraphData; positions: Float32Array; layout: LayoutEngine | null } | null = null;
	private previewTimer = 0;

	private drawThreads = (): void => {
		this.renderer?.showForm();
		this.threadsDrawn = !this.preview && !!this.store.data.clusters?.targets;
	};

	/** Notes glide from where they are to the places of the layout. */
	private glideFrom(from: Float32Array): void {
		this.renderer?.startMotion(1.1, (u, target, out) => placeGlide(from, target, u, out), this.drawThreads);
		this.requestRender();
	}

	/** The look comes to life: its notes, its threads and its camera, each in its own way. */
	private playOpening(shown?: Float32Array): void {
		const { renderer, director } = this;
		if (!renderer || !director || this.store.data.nodes.length === 0) return;
		const look = this.lookId();
		const { seconds } = OPENINGS[look] ?? OPENINGS['minimal']!;
		const from = shown ?? renderer.shownPositions();
		renderer.hideForm();
		let stage: OpeningStage | null = null;
		renderer.startMotion(seconds, (u, target, out) => {
			stage ??= this.openingStage(target);
			placeOpening(look, u, stage, out);
			// no hard cut: the picture on screen dissolves into the first moment
			const k = Math.min(u / 0.14, 1);
			if (k < 1) for (let i = 0; i < out.length; i++) out[i] = from[i]! + (out[i]! - from[i]!) * k * k * (3 - 2 * k);
		}, this.drawThreads);
		const f = this.computeFraming();
		director.setDistanceLimits(f.radius);
		director.playEntrance(look, f.center, f.radius, seconds + 0.8, () => director.beginFocusOrbit(null));
		this.reframe = !this.layout.isSettled() && !this.store.data.clusters?.targets;
		this.shot = this.reducedMotion ? null : { elapsedMs: 0, durMs: seconds * 1000, fromBloom: this.settings.bloom.strength * 1.5 };
		if (this.settings.sound && !this.paused) this.sound.play(look, seconds, this.settings.soundVolume);
		this.frameLoop?.resetClock();
		this.requestRender();
	}

	private openingStage(target: Float32Array): OpeningStage {
		const plan = this.store.data.clusters ?? this.topicPlan?.plan ?? null;
		const count = this.store.data.nodes.length;
		const f = this.computeFraming();
		const turn = new Float32Array(count);
		const rank = new Float32Array(count);
		if (plan) {
			const place = new Float32Array(plan.hubs.length);
			plan.order.forEach((c, k) => (place[c] = (k + 1) / Math.max(plan.order.length, 1)));
			const size = new Float32Array(plan.hubs.length);
			const seen = new Float32Array(plan.hubs.length);
			for (let i = 0; i < count; i++) size[plan.cluster[i]!]!++;
			for (let i = 0; i < count; i++) {
				const c = plan.cluster[i]!;
				turn[i] = place[c]!;
				rank[i] = plan.hubs[c] === i ? 0 : ++seen[c]! / Math.max(size[c]!, 1);
			}
		}
		const hubs = new Set(plan?.hubs ?? []);
		const middle = plan?.hubs[0] ?? -1;
		const ways = new Map<number, Float32Array | null>();
		return {
			target, count, turn, rank,
			centre: [f.center.x, f.center.y, f.center.z],
			radius: f.radius,
			axis: this.store.data.sculpture?.axis ?? [0, 1, 0],
			parent: plan?.parent ?? new Int32Array(count).fill(-1),
			isHub: (i) => hubs.has(i),
			way: (i) => {
				let w = ways.get(i);
				if (w === undefined) ways.set(i, (w = middle >= 0 && count <= 6000 ? (this.renderer?.signalRoute(middle, i) ?? null) : null));
				return w;
			},
			rnd: (i, salt) => hash32(`${salt}${i}`) / 4294967296,
		};
	}

	/** Show the look itself: its places, threads, camera and movement, without touching the real layout or any setting. */
	private showPreview(p: StylePreset): void {
		const { renderer } = this;
		if (!renderer || this.store.data.nodes.length === 0 || this.tour?.isRunning) return;
		const from = renderer.shownPositions();
		this.preview?.layout?.dispose();
		const plan = this.planFrom(JSON.parse(JSON.stringify(this.settings.atlas)) as Atlas).plan;
		const { nodes, links } = this.store.data;
		const form = p.look.form;
		const data: GraphData = { ...this.store.data, sculpture: null, clusters: p.physics.cluster > 0 || form !== 'none' ? plan : null };
		if (form !== 'none' && plan) data.sculpture = buildForm({ form, links, ids: nodes.map((n) => n.id), degree: nodes.map((n) => n.degree), born: nodes.map((n) => n.born ?? 0) }, plan);
		const known = data.clusters?.targets ?? this.settledPlaces.get(p.id);
		const positions = (known ?? this.store.positions).slice();
		let layout: LayoutEngine | null = null;
		if (!known) {
			try {
				layout = new WorkerForceLayout();
				layout.init(data, positions, this.currentLayoutParams(p, data.clusters), 0.7);
			} catch {
				layout = null; // no worker here: the preview shows light and colours only
			}
		}
		this.preview = { id: p.id, look: p.look, data, positions, layout };
		renderer.hideForm();
		renderer.refreshAttributes(data);
		renderer.usePositions(positions);
		this.glideFrom(from);
		this.applyCruise();
		this.frameLook(p);
		if (this.selected < 0) this.returnToCentre();
	}

	/** Forget the preview without a movement (another one follows at once). */
	private dropPreview(): boolean {
		window.clearTimeout(this.previewTimer);
		const { preview, renderer } = this;
		if (!preview) return false;
		preview.layout?.dispose();
		this.preview = null;
		renderer?.hideForm();
		renderer?.refreshAttributes(this.store.data);
		renderer?.usePositions(this.store.positions);
		return true;
	}

	/** The pointer rests on a look: first its light and colours, a moment later the look itself. */
	previewStylePreset(preset: StylePreset): void {
		window.clearTimeout(this.previewTimer);
		if (preset.id === this.settings.activePreset) {
			this.endStylePreview();
			return;
		}
		this.previewTimer = window.setTimeout(() => {
			const p = { ...preset, ...this.stateOf(preset) };
			this.previewLight(preset);
			this.showPreview(p);
		}, 160);
	}

	private previewLight(preset: StylePreset): void {
		const p: StylePreset = { ...preset, ...this.stateOf(preset) }; // what a click would give
		const r = this.renderer;
		if (!r) return;
		r.setBloomParams(p.bloom);
		r.setNodeScale(p.look.nodeSize);
		r.setLinkOpacity(p.look.linkOpacity);
		r.setLinkCurve(p.look.linkCurve);
		r.twinkleFreq = p.look.twinkle;
		r.setSizeMode(p.look.sizeBy);
		this.applyLook(p.look);
		r.setStarfieldEnabled(p.starfield);
		r.setSpace(p.space); // 星云染色沿用已烘焙纹理（悬停不重烘焙，点击提交才换色）
		const theme = COLOR_THEMES.find((t) => t.id === p.theme);
		if (theme && this.settings.colorTheme !== 'imported' && this.settings.colorGroups.length > 0) {
			this.applyColorFn(this.themedGroups(theme));
			r.recolor();
		}
	}

	/** 结束预览：把「视觉」参数还原到已提交的设置 */
	endStylePreview(glide = true): void {
		window.clearTimeout(this.previewTimer);
		if (!glide) return this.finishPreview(false);
		// moving on to the next card must not bounce back in between
		this.previewTimer = window.setTimeout(() => this.finishPreview(true), 140);
	}

	private finishPreview(glide: boolean): void {
		const r = this.renderer;
		if (!r) return;
		const s = this.settings;
		const from = r.shownPositions();
		if (this.dropPreview()) {
			this.applyCruise();
			this.frameLook(this.lookById(s.activePreset));
			if (glide) {
				this.glideFrom(from);
				if (this.selected < 0) this.returnToCentre();
			}
		}
		r.setBloomParams(s.bloom);
		r.setNodeScale(s.look.nodeSize);
		r.setLinkOpacity(s.look.linkOpacity);
		r.setLinkCurve(s.look.linkCurve);
		r.twinkleFreq = s.look.twinkle;
		r.setSizeMode(s.look.sizeBy);
		this.applyLook();
		r.setStarfieldEnabled(s.showStarfield);
		r.setSpace(s.space);
		if (r.currentTokens !== this.tokensFor(s.surface)) this.applyPreset();
		this.applyColorFn();
		r.recolor();
	}

	// ---------- 自定义预设 ----------

	private lookById(id: string): StylePreset | undefined {
		return [...STYLE_PRESETS, ...this.settings.customPresets].find((x) => x.id === id);
	}

	/** Remember what was changed in the active look before another one takes over. */
	private stashLook(): void {
		const s = this.settings;
		const base = this.lookById(s.activePreset);
		if (!base) return;
		const now = lookStateOf(s);
		if (sameLook(now, base)) delete s.lookOverrides[base.id];
		else s.lookOverrides[base.id] = now;
	}

	/** Back to the defaults: the active look, or every look at once. */
	resetLooks(all: boolean): void {
		const s = this.settings;
		if (all) s.lookOverrides = {};
		else delete s.lookOverrides[s.activePreset];
		const base = this.lookById(s.activePreset) ?? this.lookById(DEFAULT_SETTINGS.activePreset);
		if (base) this.applyStylePreset(base, true);
		this.saveNow();
		this.panel?.refreshPresets();
		this.panel?.refreshAll();
	}

	/** Saved looks as a file; one of them, or all. */
	exportLooks(index: number | null): void {
		this.stashLook();
		// the file carries a look the way it is now, later changes included
		const all = this.settings.customPresets.map((p) => ({ ...p, ...this.settings.lookOverrides[p.id] }));
		const list = index === null ? all : all.slice(index, index + 1);
		if (list.length === 0) {
			new Notice(t('mine.none'));
			return;
		}
		const doc = this.contentEl.ownerDocument;
		const url = URL.createObjectURL(new Blob([JSON.stringify({ mindscapeLooks: list }, null, '\t')], { type: 'application/json' }));
		const a = doc.createElement('a');
		a.href = url;
		a.download = `${(index === null ? 'mindscape-looks' : (list[0]?.name ?? 'look')).replace(/[\\/:*?"<>|]/g, '-')}.json`;
		a.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}

	/** Looks from an exported file join the saved ones; nothing is overwritten. */
	importLooks(text: string): number {
		const looks = parseLooks(text);
		const taken = new Set([...STYLE_PRESETS, ...this.settings.customPresets].map((p) => p.id));
		looks.forEach((p, i) => {
			if (!p.id.startsWith('custom-') || taken.has(p.id)) p.id = `custom-${Date.now().toString(36)}-${i}`;
			taken.add(p.id);
			this.settings.customPresets.push(p);
		});
		new Notice(looks.length ? t('mine.imported', { n: looks.length }) : t('mine.importFail'));
		if (looks.length) {
			this.saveNow();
			this.panel?.refreshPresets();
		}
		return looks.length;
	}

	/** 存当前参数为一个用户预设 */
	saveCurrentAsPreset(): void {
		const n = this.settings.customPresets.length + 1;
		const from = this.lookById(this.settings.activePreset);
		const id = `custom-${Date.now().toString(36)}`;
		const p: StylePreset = {
			id,
			name: t('mine.name', { n }),
			nameEn: t('mine.name', { n }),
			theme: this.settings.colorTheme,
			surface: this.settings.surface,
			...lookStateOf(this.settings),
			...(from?.frameElevDeg !== undefined ? { frameElevDeg: from.frameElevDeg } : {}),
			...(from?.frameSide !== undefined ? { frameSide: from.frameSide } : {}),
			...(from?.frameTurnDeg !== undefined ? { frameTurnDeg: from.frameTurnDeg } : {}),
			...(from?.frameZoom !== undefined ? { frameZoom: from.frameZoom } : {}),
			...(from?.swingDeg !== undefined ? { swingDeg: from.swingDeg } : {}),
		};
		this.stashLook();
		this.settings.customPresets.push(p);
		this.settings.activePreset = id;
		this.saveNow();
		this.panel?.refreshPresets();
		this.panel?.renameLast();
	}

	moveCustomPreset(i: number, dir: -1 | 1): void {
		const a = this.settings.customPresets;
		const j = i + dir;
		if (j < 0 || j >= a.length) return;
		const tmp = a[i]!;
		a[i] = a[j]!;
		a[j] = tmp;
		this.saveNow();
		this.panel?.refreshPresets();
	}

	deleteCustomPreset(i: number): void {
		const removed = this.settings.customPresets.splice(i, 1)[0];
		if (removed && this.settings.activePreset === removed.id) this.settings.activePreset = '';
		if (removed) delete this.settings.lookOverrides[removed.id];
		this.saveNow();
		this.panel?.refreshPresets();
	}

	/** 重命名自定义预设：名称同步写入 name/nameEn（两语言都用它，不再回退到「我的 N」）；立即写盘 */
	renameCustomPreset(i: number, name: string): void {
		const p = this.settings.customPresets[i];
		if (!p) return;
		const trimmed = name.trim();
		if (!trimmed) return;
		p.name = trimmed;
		p.nameEn = trimmed;
		this.saveNow();
		this.panel?.refreshPresets();
	}

	/** 分区级还原：把某分区参数复位到当前激活预设的值 */
	restorePresetSection(group: 'bloom' | 'physics' | 'look' | 'space'): void {
		const p = [...STYLE_PRESETS, ...this.settings.customPresets].find((x) => x.id === this.settings.activePreset);
		if (!p) return;
		if (group === 'bloom') Object.assign(this.settings.bloom, p.bloom);
		else if (group === 'physics') Object.assign(this.settings.physics, p.physics);
		else if (group === 'space') {
			Object.assign(this.settings.space, p.space);
			this.settings.showStarfield = p.starfield;
		} else {
			Object.assign(this.settings.look, p.look);
			const theme = COLOR_THEMES.find((t) => t.id === p.theme);
			if (theme && this.settings.colorTheme !== 'imported') this.applyColorTheme(theme);
		}
		this.applySettings();
		if (group === 'physics') this.relayout(false);
		this.saveSoon();
		this.panel?.refreshAll();
	}

	/** 回中心：清选中 + 平滑回总览 + 到达即绕全局中心巡航 */
	recenter(): void {
		this.clearSelection();
		const f = this.computeFraming();
		this.director?.setDistanceLimits(f.radius);
		this.director?.resetView(f.center, f.radius, () => this.director?.beginFocusOrbit(null));
	}

	/**
	 * 节点云实际取景参数：质心 + 到质心距离的 95 分位半径（避开个别离群孤儿把镜头拉太远/带偏中心）。
	 * 取景用它而非固定种子半径+原点 → 力学铺展多大、质心怎么漂都能框全且居中。无渲染器时回退。
	 */
	private computeFraming(): { center: Vector3; radius: number } {
		const r = this.renderer;
		const n = this.store.data.nodes.length;
		if (!r || n === 0) return { center: new Vector3(), radius: this.graphRadius };
		const tmp = new Vector3();
		const center = new Vector3();
		const pin = this.settings.cruisePivot === 'node' ? this.resolvePivotNodeIndex() : -1;
		if (pin >= 0) r.restPosition(pin, center);
		else {
			for (let i = 0; i < n; i++) center.add(r.restPosition(i, tmp));
			center.divideScalar(n);
		}
		const dists = new Float64Array(n);
		for (let i = 0; i < n; i++) dists[i] = r.restPosition(i, tmp).distanceTo(center);
		dists.sort(); // 定型数组默认按数值升序
		const idx = Math.min(n - 1, Math.floor(n * 0.95));
		this.fitRadius = Math.max(dists[idx] ?? this.graphRadius, this.graphRadius * 0.3);
		return { center, radius: this.fitRadius };
	}

	private pivotTmp = new Vector3();
	private pivotCentroid = new Vector3();
	private pivotCentroidAt = 0;

	private resolvePivotNodeIndex(): number {
		const raw = this.settings.cruisePivotNode.trim();
		if (!raw) return -1;
		let idx = this.indexOfPath(raw);
		if (idx < 0) {
			const nodes = this.store.data.nodes;
			const q = raw.toLowerCase();
			const qMd = q.endsWith('.md') ? q : `${q}.md`;
			const qBase = q.endsWith('.md') ? q.slice(0, -3) : q;
			for (let i = 0; i < nodes.length; i++) {
				const node = nodes[i];
				if (!node) continue;
				const idLow = node.id.toLowerCase();
				const nameLow = node.name.toLowerCase();
				if (idLow === q || idLow === qMd || nameLow === qBase) {
					idx = i;
					break;
				}
			}
		}
		return idx;
	}

	/** Resolve the active auto-orbit pivot point into `out` with zero per-frame allocations. */
	private resolveCruisePivot(out: Vector3): boolean {
		const r = this.renderer;
		const nodes = this.store.data.nodes;
		if (!r || nodes.length === 0) return false;
		const mode = this.settings.cruisePivot;
		if (mode === 'selected' && this.selectedId !== null) {
			const idx = this.indexOfPath(this.selectedId);
			if (idx >= 0) {
				r.nodePosition(idx, out);
				return true;
			}
		} else if (mode === 'node') {
			const idx = this.resolvePivotNodeIndex();
			if (idx >= 0) {
				r.nodePosition(idx, out);
				return true;
			}
		}
		const now = performance.now();
		if (this.pivotCentroidAt === 0 || now - this.pivotCentroidAt > 500) {
			this.pivotCentroid.set(0, 0, 0);
			for (let i = 0; i < nodes.length; i++) this.pivotCentroid.add(r.nodePosition(i, this.pivotTmp));
			this.pivotCentroid.divideScalar(nodes.length);
			this.pivotCentroidAt = now;
		}
		out.copy(this.pivotCentroid);
		return true;
	}

	/** The user's groups in the colours of a theme: one colour per topic, never two topics in the same one. */
	private themedGroups(theme: ColorTheme): ColorGroup[] {
		const palette = this.themeColors(theme);
		const count = new Map<string, number>();
		for (const g of this.settings.colorGroups) count.set(g.color, (count.get(g.color) ?? 0) + 1);
		const next = new Map<string, string>();
		[...count].sort((a, b) => b[1] - a[1]).forEach(([color], i) => {
			next.set(color, palette[i] ?? (theme.id === 'mono' ? palette[i % palette.length]! : pickColor([...next.values()])));
		});
		return this.settings.colorGroups.map((g) => ({ ...g, color: next.get(g.color) ?? g.color }));
	}

	/** Colour theme for all topics, the ones that will come included. */
	applyColorTheme(theme: ColorTheme): void {
		this.settings.colorGroups = this.themedGroups(theme);
		this.settings.colorTheme = theme.id;
		for (const topic of Object.values(this.settings.atlas.topics)) delete topic.c;
		this.recolorTopics();
	}

	toggleMotion(): void {
		this.panel?.setCruise(!this.settings.cruise);
	}

	nextLook(): void {
		const all = [...STYLE_PRESETS, ...this.settings.customPresets];
		const p = all[(all.findIndex((x) => x.id === this.settings.activePreset) + 1) % all.length];
		if (!p) return;
		this.applyStylePreset(p);
		this.panel?.refreshAll();
	}

	stepBrightness(dir: 1 | -1): void {
		const { min, max } = BRIGHTNESS;
		this.settings.brightness = Math.min(max, Math.max(min, Math.round((this.settings.brightness + dir * 0.1) * 100) / 100));
		this.renderer?.setBrightness(this.settings.brightness);
		this.panel?.refreshAll();
		this.requestRender();
		this.saveSoon();
	}

	/** The opening of the look once more. */
	playRevealManually(): void {
		this.endStylePreview(false);
		this.clearSelection();
		this.playOpening();
	}

	/** 在已导入的颜色组之间洗牌（同组不变，颜色互换） */
	shuffleColors(): void {
		const groups = this.settings.colorGroups;
		const topics = Object.values(this.settings.atlas.topics).filter((x) => x.c);
		const colors = [...new Set([...groups.map((g) => g.color), ...topics.map((x) => x.c!)])];
		if (colors.length < 2) {
			new Notice(t('notice.needImport'));
			return;
		}
		const mixed = [...colors];
		for (let i = mixed.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
		}
		const to = new Map(colors.map((c, i) => [c, mixed[i]!]));
		for (const g of groups) g.color = to.get(g.color) ?? g.color;
		for (const x of topics) x.c = to.get(x.c!) ?? x.c;
		this.settings.colorTheme = 'custom';
		this.recolorTopics();
	}

	private tokenCache: { key: string; tokens: VisualTokens } | null = null;

	/**
	 * Tokens for the global theme mode (applies across the left panel, overlays, and every preset).
	 */
	private tokensFor(_surface?: Surface): VisualTokens {
		const mode: ThemeMode = this.settings.themeMode;
		const tint = this.settings.themeTint;
		const key = `${mode}|${tint}`;
		if (this.tokenCache?.key !== key) {
			this.tokenCache = { key, tokens: tokensForThemeMode(mode, tint) };
		}
		return this.tokenCache.tokens;
	}

	/** Theme palette; 'mono' follows the active Mindscape theme contrast. */
	private themeColors(theme: ColorTheme): string[] {
		if (theme.id !== 'mono') return theme.colors;
		const tokens = this.tokensFor();
		const base = new Color(tokens.panelCss?.panelText ?? (tokens.lightMode ? '#141c2b' : '#eef2fb'));
		const bg = new Color(tokens.background);
		return [0, 0.18, 0.32, 0.1, 0.25, 0.4, 0.05, 0.22, 0.36].map((k) => `#${base.clone().lerp(bg, k).getHexString()}`);
	}

	/** Apply global theme mode tokens to WebGL scene, panel, labels, card, and nav cluster. */
	applyPreset(surface: Surface = this.settings.surface): void {
		if (!this.renderer) return;
		this.requestRender();
		const tokens = this.tokensFor(surface);
		this.renderer.applyTokens(tokens, this.settings.bloom.strength);
		this.panel?.setPanelTheme(tokens.panelClass);
		this.contentEl.toggleClass('gx-daylight', tokens.lightMode);
		this.contentEl.toggleClass('gx-oled', tokens.id === 'oled');
		this.contentEl.toggleClass('gx-tinted', tokens.id === 'tinted-light');
		if (tokens.panelCss) {
			const c = tokens.panelCss;
			this.contentEl.setCssProps({
				'--gx-panel-bg': c.panelBg,
				'--gx-panel-border': c.panelBorder,
				'--gx-panel-card': c.panelCardBg,
				'--gx-panel-input': c.panelInputBg,
				'--gx-accent': c.panelAccent,
				'--gx-accent-soft': c.panelAccentSoft,
				'--gx-panel-text': c.panelText,
				'--gx-panel-muted': c.panelMuted,
				'--gx-panel-shadow': c.panelShadow,
				'--gx-card-bg': c.cardBg,
				'--gx-card-border': c.cardBorder,
				'--gx-label-color': c.labelColor,
				'--gx-label-shadow': c.labelShadow,
			});
		}
		this.pulses?.setLightMode(tokens.lightMode);
		this.flow?.setLightMode(tokens.lightMode);
	}

	/** Position cache size readout (bytes + entry count). */
	getCacheStats(): { entries: number; bytes: number } {
		const cache = this.settings.positionCache;
		const entries = Object.keys(cache).length;
		const bytes = entries === 0 ? 0 : new TextEncoder().encode(JSON.stringify(cache)).length;
		return { entries, bytes };
	}

	clearPositionCache(): void {
		this.settings.positionCache = {};
		this.saveNow();
		this.panel?.refreshStorage();
		this.initLayout(0.6);
		this.wasSettled = false;
		this.requestRender();
	}

	/** workspace css-change（由视图转发） */
	onCssChange(): void {
		this.requestRender();
		if (this.settings.preset === 'adaptive' || this.settings.surface !== 'space') this.applyPreset();
		if (this.settings.colorTheme === 'mono') {
			const mono = COLOR_THEMES.find((th) => th.id === 'mono');
			if (mono) this.applyColorTheme(mono);
		}
	}

	private async importColors(notify: boolean): Promise<void> {
		const groups = await readGraphColorGroups(this.app);
		if (this.disposed) return;
		if (!groups || groups.length === 0) {
			if (notify) new Notice(t('notice.noColorGroups'));
			return;
		}
		this.settings.colorGroups = groups;
		this.settings.colorTheme = 'imported';
		this.store.setColorGroupsNeedTags(colorGroupsNeedTags(groups));
		this.recolorTopics();
		this.panel?.refreshAll();
		if (notify) new Notice(t('notice.imported', { n: groups.length }));
	}

	// ---------- 选中 / 聚焦 / 搜索 ----------

	openSearch(): void {
		const nodes = this.store.data.nodes; // the graph may be rebuilt while the search is open: pick by id
		new NodeSearchModal(this.app, nodes, (i) => void this.showNote(nodes[i]?.id ?? '')).open();
	}

	selectNode(index: number, fly: boolean): void {
		if (this.tight && index >= 0) this.nav?.closeCard(); // the note card needs the room
		const renderer = this.renderer;
		const director = this.director;
		if (!renderer || !director) return;
		this.requestRender();
		const id = this.store.data.nodes[index]?.id ?? null;
		const changed = this.selectedId !== id;
		this.selected = index;
		this.selectedId = id;
		if (changed) this.onNodeEvent?.('select', id);
		// CSR 邻域 BFS 到设定深度（取代旧 O(全边) 扫描）
		const { depthOf, linkTier1, linkTier2 } = neighborhood(this.store.adjacency, index, this.settings.selectionDepth);
		// 一度环：标签与环绕方向只用一度（二度会冲淡质心）
		const ring1: number[] = [];
		for (const [i, dd] of depthOf) if (dd === 1) ring1.push(i);
		renderer.setFocus((i) => {
			const dd = depthOf.get(i);
			return dd === undefined ? SELECT_DIM.rest : dd === 0 ? SELECT_DIM.self : dd === 1 ? SELECT_DIM.d1 : SELECT_DIM.d2;
		});
		renderer.setSelectedLinks(linkTier1, linkTier2);
		const links = this.store.data.links;
		this.flow?.setLinks(linkTier1.flatMap((li) => links[li] ?? []), renderer.nodeColorHex(index));
		this.overlay?.setFocusFilter((i) => depthOf.has(i));
		this.overlay?.setSelection(index, new Set(ring1));
		if (fly) {
			const pos = renderer.nodePosition(index, new Vector3());
			// 一度质心方向：到达后环绕优先扫过链接密集的一侧
			const density = new Vector3();
			let count = 0;
			const tmp = new Vector3();
			for (const ni of ring1) {
				density.add(renderer.nodePosition(ni, tmp));
				count++;
			}
			const densityDir = count > 0 ? density.divideScalar(count).sub(pos) : null;
			// Auto-orbit after a click only when the user opted in (focusOrbit); idle cruise still resumes on its own.
			director.flyTo(pos, renderer.nodeRadius(index), () => {
				if (this.settings.focusOrbit) director.beginFocusOrbit(densityDir, true);
			});
		}
	}

	/** 关联深度切换（1↔2）：翻字段、持久化、若有选中则立即重算高亮（不移镜头） */
	cycleSelectionDepth(): void {
		this.settings.selectionDepth = this.settings.selectionDepth === 1 ? 2 : 1;
		this.saveSoon();
		if (this.selected >= 0) this.selectNode(this.selected, false);
	}

	clearSelection(): void {
		this.requestRender();
		if (this.selectedId !== null) this.onNodeEvent?.('select', null);
		this.selected = -1;
		this.selectedId = null;
		this.flow?.setLinks([], '#ffffff');
		this.overlay?.setSelection(-1, new Set());
		this.applyTagLens();
	}

	/** Tag Lens 不建立第二套标签数据：直接读取笔记 tags；可选 hub 只补充视觉节点与边。 */
	private applyTagLens(): void {
		const resolved = resolveTagLens(this.store.data, this.store.adjacency, this.settings.showTags, this.settings.tagLens);
		if (this.settings.tagLens !== resolved.id) {
			// 关闭标签或过滤/重建后标签消失：持久化状态也必须同步清掉。
			this.settings.tagLens = resolved.id;
			this.saveSoon();
		}
		this.panel?.refreshTags();
		if (this.selected >= 0) return; // 普通节点选择临时覆盖 Lens；清选择时会再次调用本方法。
		if (!resolved.focus) {
			this.renderer?.setFocus(null);
			this.renderer?.setSelectedLinks([], []);
			this.overlay?.setFocusFilter(null);
			return;
		}
		this.renderer?.setFocus((index) => (resolved.focus?.nodeIndices.has(index) ? SELECT_DIM.self : SELECT_DIM.rest));
		this.renderer?.setSelectedLinks(resolved.focus.linkIndices, []);
		const lensNodes = resolved.focus.nodeIndices;
		this.overlay?.setFocusFilter((index) => lensNodes.has(index));
	}

	private toggleTagLens(tagId: string): void {
		if (!this.settings.showTags) return;
		this.settings.tagLens = nextTagLens(this.settings.tagLens, tagId);
		this.applyTagLens();
		this.saveSoon();
	}

	// ---------- 巡游 / 自动驾驶（v0.3；方向 C = 漫游 + 连接两篇） ----------

	/** 面板「漫游」按钮 / 命令：开始或停止氛围自动巡游 */
	toggleTour(): void {
		if (!this.tour) return;
		this.requestRender();
		try {
			if (this.tour.isRunning) {
				this.tour.stop();
				return;
			}
			this.tour.startWander(this.settings.tour.speed);
			// 无论成功与否都给即时反馈——避免「点了没反应」：能起则「已开始」，否则说明原因（如尚无节点）
			new Notice(this.tour.isRunning ? t('notice.tourStart') : t('notice.tourEmpty'));
		} catch (err) {
			this.tour?.abort();
			new Notice(t('notice.tourError', { msg: err instanceof Error ? err.message : String(err) }));
		}
	}

	/** 连接两篇：选起点 → 选终点 → BFS 最短路 → 逐节点走 */
	startConnectTwo(): void {
		const nodes = this.store.data.nodes;
		if (nodes.length < 2) {
			new Notice(t('notice.tourEmpty'));
			return;
		}
		new Notice(t('notice.guidedPick')); // 即时反馈：引导巡游需先选两点，弹选择器
		new NodeSearchModal(
			this.app,
			nodes,
			(startIdx) => {
				new NodeSearchModal(
					this.app,
					nodes,
					(endIdx) => {
						const from = this.indexOfPath(nodes[startIdx]?.id ?? '');
						const to = this.indexOfPath(nodes[endIdx]?.id ?? '');
						const path = from < 0 || to < 0 ? [] : shortestPath(this.store.adjacency, from, to);
						if (path.length < 2) {
							new Notice(t('notice.noPath'));
							return;
						}
						this.tour?.startGuided(path, this.settings.tour.speed);
						if (this.tour?.isRunning) new Notice(t('notice.tourStart'));
					},
					t('search.pickEnd'),
				).open();
			},
			t('search.pickStart'),
		).open();
	}

	setTourSpeed(): void {
		this.tour?.setSpeed(this.settings.tour.speed);
		this.saveSoon();
	}

	private flyToSelected(): void {
		if (this.selected < 0 || !this.renderer || !this.director) return;
		const pos = this.renderer.nodePosition(this.selected, new Vector3());
		this.director.flyTo(pos, this.renderer.nodeRadius(this.selected));
	}

	// ---------- 拾取 ----------

	private bindPicking(dom: HTMLElement): void {
		// Travel is tracked over the whole gesture with the shared threshold: a modifier-drag that
		// returns near its start point is still a drag and must not select (upstream Shift-click leak).
		let downX = 0;
		let downY = 0;
		let moved = false;
		const onDown = (e: PointerEvent) => {
			downX = e.clientX;
			downY = e.clientY;
			moved = false;
		};
		const onUp = (e: PointerEvent) => {
			if (e.button !== 0 || moved) return;
			if (Math.hypot(e.clientX - downX, e.clientY - downY) > DRAG_THRESHOLD_PX) return;
			const rect = dom.getBoundingClientRect();
			const i = this.renderer?.pickNearest(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 14) ?? -1;
			if (i >= 0) this.selectNode(i, true);
			else {
				this.director?.pause(); // a click on empty space stops the rotation; it comes back after the quiet time
				this.clearSelection();
			}
		};
		let hoverPending = false;
		const onMove = (e: PointerEvent) => {
			if (e.buttons !== 0 && Math.hypot(e.clientX - downX, e.clientY - downY) > DRAG_THRESHOLD_PX) moved = true;
			const throttle = this.tier.hoverThrottleMs;
			if (throttle === null || hoverPending || e.buttons !== 0) return; // 移动档：仅 tap，无 hover；拖动中不拾取
			hoverPending = true;
			window.setTimeout(() => {
				hoverPending = false;
				const renderer = this.renderer;
				if (!renderer) return;
				const rect = dom.getBoundingClientRect();
				const i = renderer.pickNearest(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 10);
				this.setHovered(i);
				dom.toggleClass('is-node-hover', i >= 0);
			}, throttle);
		};
		const onLeave = () => {
			this.setHovered(-1);
			dom.removeClass('is-node-hover');
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				this.clearSelection();
				e.preventDefault();
			}
		};
		// 双击选中节点 → 打开笔记（公开用户最大 affordance）
		const onDblClick = (e: MouseEvent) => {
			if (e.button !== 0 || this.selected < 0) return;
			const node = this.store.data.nodes[this.selected];
			if (node && !node.unresolved && !node.tag) this.openNote(node.id);
		};
		dom.addEventListener('pointerdown', onDown);
		dom.addEventListener('pointerup', onUp);
		dom.addEventListener('pointermove', onMove);
		dom.addEventListener('pointerleave', onLeave);
		dom.addEventListener('keydown', onKey);
		dom.addEventListener('dblclick', onDblClick);
		this.disposeFns.push(() => {
			dom.removeEventListener('pointerdown', onDown);
			dom.removeEventListener('pointerup', onUp);
			dom.removeEventListener('pointermove', onMove);
			dom.removeEventListener('pointerleave', onLeave);
			dom.removeEventListener('keydown', onKey);
			dom.removeEventListener('dblclick', onDblClick);
		});
	}

	private setHovered(i: number): void {
		this.overlay?.setHover(i);
		if (i === this.hovered) return;
		this.hovered = i;
		this.requestRender();
		// links of the hovered node light up a little (the selected node already has its own layer)
		this.renderer?.setHoverLinks(i >= 0 && i !== this.selected ? neighborhood(this.store.adjacency, i, 1).linkTier1 : []);
		this.onNodeEvent?.('hover', i >= 0 ? (this.store.data.nodes[i]?.id ?? null) : null);
	}

	// ---------- Mindscape: navigation cluster, public API, Agent Pulse ----------

	private buildNav(): void {
		this.nav?.dispose();
		this.nav = new NavCluster(
			this.contentEl,
			() => this.settings.controlScheme,
			{
				onLayout: () => this.syncInsets(),
				onZoomIn: () => this.director?.zoomStep(1),
				onZoomOut: () => this.director?.zoomStep(-1),
				onHome: () => this.recenter(),
				onFullscreen: () => this.toggleFullscreen(),
				onHintSeen: () => {
					if (this.settings.hintsSeen) return;
					this.settings.hintsSeen = true;
					this.saveSoon();
				},
			},
			!this.settings.hintsSeen,
		);
	}

	/** Toggle Electron/browser fullscreen strictly on the 3D view container (Esc exits). */
	private toggleFullscreen(): void {
		const doc = this.contentEl.ownerDocument;
		if (doc.fullscreenElement === this.contentEl) {
			void doc.exitFullscreen?.();
		} else if (typeof this.contentEl.requestFullscreen === 'function') {
			void this.contentEl.requestFullscreen();
		}
	}

	private bindReducedMotion(): void {
		const win = this.contentEl.ownerDocument.defaultView ?? window;
		const q = win.matchMedia('(prefers-reduced-motion: reduce)');
		const apply = () => {
			const pref = this.settings.motion;
			const on = pref === 'reduced' || (pref === 'auto' && q.matches);
			this.reducedMotion = on;
			if (this.renderer) this.renderer.reducedMotion = on;
			if (this.director) this.director.reducedMotion = on;
			this.pulses?.setReducedMotion(on);
			this.contentEl.toggleClass('gx-reduced', on);
			this.syncFlow();
			this.requestRender();
		};
		apply();
		this.applyMotion = apply;
		q.addEventListener('change', apply);
		this.disposeFns.push(() => q.removeEventListener('change', apply));
	}

	/** Moving the view to a monitor with another devicePixelRatio (no size change) re-renders at the new ratio. */
	private bindPixelRatioWatch(): void {
		let q: MediaQueryList | null = null;
		const onChange = () => {
			this.resize();
			arm();
		};
		const arm = () => {
			q?.removeEventListener('change', onChange);
			const win = this.contentEl.ownerDocument.defaultView ?? window;
			q = win.matchMedia(`(resolution: ${win.devicePixelRatio || 1}dppx)`);
			q.addEventListener('change', onChange);
		};
		arm();
		this.armPixelRatioWatch = arm;
		this.disposeFns.push(() => {
			q?.removeEventListener('change', onChange);
			this.armPixelRatioWatch = null;
		});
	}

	/** Node index for a vault path (lazy map, rebuilt after data changes). */
	indexOfPath(path: string): number {
		if (!this.indexById) {
			const map = new Map<string, number>();
			this.store.data.nodes.forEach((n, i) => map.set(n.id, i));
			this.indexById = map;
		}
		return this.indexById.get(path) ?? -1;
	}

	/** Screen position (px, relative to the view canvas) of a note's node; null if not in the graph. */
	projectPath(path: string): { x: number; y: number; behind: boolean } | null {
		const i = this.indexOfPath(path);
		if (i < 0 || !this.renderer) return null;
		const canvas = this.renderer.renderer.domElement;
		return this.renderer.projectNode(i, canvas.clientWidth, canvas.clientHeight);
	}

	/** World position of a note's node; null if not in the graph. */
	positionOfPath(path: string): { x: number; y: number; z: number } | null {
		const i = this.indexOfPath(path);
		if (i < 0 || !this.renderer) return null;
		const v = this.renderer.nodePosition(i, new Vector3());
		return { x: v.x, y: v.y, z: v.z };
	}

	/** One Agent Pulse event (workspace event payload); draws native effects for mapped nodes. */
	onAgentPulse(raw: unknown, api: AgentPulseApi | null): void {
		const ev = asPulseEvent(raw);
		if (!ev?.path || !this.pulses || this.paused) return; // hidden view: do not queue stale effects
		const node = this.indexOfPath(ev.path);
		if (node < 0) return;
		this.requestRender();
		this.pulses.push({ node, lane: ev.lane, color: ev.color, linkedToPrev: ev.linkedToPrev, writes: ev.op !== undefined && ev.op !== 'read' && ev.op !== 'search', style: readPulseStyle(api, this.lookId()) });
	}

	// ---------- 可见性暂停 ----------

	private bindVisibility(): void {
		this.visibilityBinding = new WindowVisibilityBinding(this.contentEl, (paused) => {
			if (this.paused !== paused) this.frameLoop?.resetClock();
			this.paused = paused;
			this.store.setSuspended(paused); // a hidden view catches up with one rebuild when shown
			if (!paused) this.requestRender();
		});
		this.rebindVisibility();
	}

	/**
	 * 把可见性判断绑定到「视图当前所在窗口」，支持被移动到弹出窗口（issue #4）：
	 * 旧实现用全局 activeDocument + 主窗口的 IntersectionObserver——视图移到新窗口后，
	 * 观察器把已在新窗口里的元素当作不可见 → paused=true → 渲染循环跳过 → 黑屏。
	 * 这里改用视图自己 document 的可见性 + 新窗口的 IntersectionObserver（root 才是对的）。
	 */
	private rebindVisibility(): void {
		const doc = this.contentEl.ownerDocument;
		const win = doc.defaultView ?? window;
		if (this.boundWin !== win) {
			this.hudFrames = [];
			this.governor?.interrupt();
			this.governorSampling = false;
			this.armPixelRatioWatch?.();
		}
		this.boundWin = win;
		this.visibilityBinding?.bind(win, doc);
		// rAF ID 只能由创建它的 Window 取消；换窗时立即交接，不等旧窗口再跑一帧。
		this.frameLoop?.setOwner(win);
	}

	// ---------- 控制面板 ----------

	private buildPanel(): void {
		const panel = (this.panel = new ControlPanel(this.contentEl, this.settings, {
			onBloom: () => {
				this.renderer?.setBloomParams(this.settings.bloom);
				this.saveSoon();
			},
			onPhysics: () => {
				this.relayout(false);
				this.saveSoon();
			},
			onLook: () => {
				this.renderer?.setNodeScale(this.settings.look.nodeSize);
				this.renderer?.setLinkOpacity(this.settings.look.linkOpacity);
				this.renderer?.setLinkCurve(this.settings.look.linkCurve);
				if (this.renderer) this.renderer.twinkleFreq = this.settings.look.twinkle;
				this.applyLook();
				this.saveSoon();
			},
			onLabelMode: (mode) => {
				this.overlay?.setLabelMode(mode);
				this.overlay?.setLabelScale(this.settings.labelScale);
				this.saveSoon();
			},
			onSpace: () => {
				this.renderer?.setSpace(this.settings.space);
				this.saveSoon();
			},
			onSizeBy: () => {
				this.renderer?.setSizeMode(this.settings.look.sizeBy);
				this.saveSoon();
			},
			onCruise: (on) => {
				if (this.director) this.director.cruiseEnabled = on;
				this.requestRender();
				this.saveSoon();
			},
			onCruiseMode: (mode) => {
				this.settings.cruiseMode = mode;
				this.applyCruise();
				this.restartCruise();
				this.saveSoon();
			},
			onCruisePivot: (pivot) => {
				this.settings.cruisePivot = pivot;
				this.pivotCentroidAt = 0;
				this.director?.resetCruiseAnchor();
				this.relayout(true);
				this.saveSoon();
			},
			onPinHalo: () => {
				this.syncPin();
				this.requestRender();
				this.saveSoon();
			},
			getTopics: () => this.topics(),
			onTopicFocus: (color) => this.focusTopic(color),
			onCruisePivotNode: (note) => {
				this.settings.cruisePivotNode = note;
				this.director?.resetCruiseAnchor();
				this.relayout(true);
				this.saveSoon();
			},
			getSelectedPath: () => this.selectedId,
			onThemeMode: (mode) => {
				this.settings.themeMode = mode;
				this.tokenCache = null;
				this.applyPreset();
				if (this.settings.colorTheme === 'mono') {
					const mono = COLOR_THEMES.find((th) => th.id === 'mono');
					if (mono) this.applyColorTheme(mono);
				}
				this.saveSoon();
			},
			onThemeTint: (hex) => {
				this.settings.themeTint = hex;
				this.tokenCache = null;
				this.applyPreset();
				if (this.settings.colorTheme === 'mono') {
					const mono = COLOR_THEMES.find((th) => th.id === 'mono');
					if (mono) this.applyColorTheme(mono);
				}
				this.saveSoon();
			},
			getCacheStats: () => this.getCacheStats(),
			onClearCache: () => this.clearPositionCache(),
			onPresetHover: (p) => this.previewStylePreset(p),
			onPresetHoverEnd: () => this.endStylePreview(),
			onSavePreset: () => this.saveCurrentAsPreset(),
			onMovePreset: (i, dir) => this.moveCustomPreset(i, dir),
			onDeletePreset: (i) => this.deleteCustomPreset(i),
			onRenamePreset: (i, name) => this.renameCustomPreset(i, name),
			onRestoreSection: (g) => this.restorePresetSection(g),
			onShowUnresolved: (on) => {
				this.store.setIncludeUnresolved(on);
				this.saveSoon();
			},
			onImportColors: () => void this.importColors(true),
			onShuffleColors: () => this.shuffleColors(),
			onColorTheme: (t) => this.applyColorTheme(t),
			onRecenter: () => this.recenter(),
			onReveal: () => this.playRevealManually(),
			onShowOrphans: (on) => {
				this.store.setIncludeOrphans(on);
				this.saveSoon();
			},
			onShowTags: (on) => {
				if (!on) this.settings.tagLens = null;
				this.store.setIncludeTags(on);
				this.saveSoon();
			},
			onTagLens: (tagId) => this.toggleTagLens(tagId),
			getTopTags: () => this.topTagList,
			onTagColorMode: () => {
				this.applyColorFn();
				this.renderer?.recolor();
				this.saveSoon();
			},
			onTagHubs: () => {
				this.tagHubsSoon.cancel();
				this.store.setTagHubs(this.settings.showTagHubs, this.settings.tagHubLimit);
				this.saveSoon();
			},
			onTagHubLimit: () => {
				this.tagHubsSoon();
				this.saveSoon();
			},
			onResetTags: () => this.resetTags(),
			onHiddenFolders: (hidden) => {
				this.store.setHiddenFolders(hidden); // 点一下就重建，不防抖
				this.saveSoon();
			},
			onFilter: (q) => {
				this.filterSoon(q); // 逐键会重建图 + 重跑布局，必须防抖
				this.saveSoon();
			},
			onStarfield: (on) => {
				this.renderer?.setStarfieldEnabled(on);
				this.saveSoon();
			},
			onStylePreset: (p) => this.applyStylePreset(p),
			onBackdrop: (on) => {
				this.renderer?.setBackdrop(on);
				this.requestRender();
				this.saveSoon();
			},
			onBrightness: () => {
				this.renderer?.setBrightness(this.settings.brightness);
				this.requestRender();
				this.saveSoon();
			},
			onColorSpread: () => {
				this.applyColorFn();
				this.renderer?.recolor();
				this.requestRender();
				this.saveSoon();
			},
			onResetLooks: (all) => this.resetLooks(all),
			onExportLooks: (i) => this.exportLooks(i),
			onImportLooks: (text) => this.importLooks(text),
			onSound: (on) => {
				if (on) this.sound.play(this.lookId(), 2.4, this.settings.soundVolume);
				else if (on === false) this.sound.fade(0.3);
				this.saveSoon();
			},
			onCruiseSpeed: () => {
				const { speeds, activePreset, cruiseSpeed } = this.settings;
				if (cruiseSpeed === 1) delete speeds[activePreset];
				else speeds[activePreset] = cruiseSpeed;
				this.applyCruise();
				this.saveSoon();
			},
			onQuality: () => {
				this.governor?.resetWindow(performance.now());
				this.applyTier();
				this.saveSoon();
			},
			onSearch: () => this.openSearch(),
			onTourToggle: () => this.toggleTour(),
			onConnectTwo: () => this.startConnectTwo(),
			onTourSpeed: () => this.setTourSpeed(),
			onSectionToggle: (id, open) => {
				this.settings.panelSections[id] = open;
				this.saveSoon();
			},
			getFolders: () => this.store.folders,
			folderColorHex: (f) => this.folderHex(f),
			onLanguage: (lang) => this.setLanguage(lang),
			onPanelWidth: (w) => {
				this.settings.panelWidth = w;
				this.syncPane();
				this.saveSoon();
			},
			onPanelToggle: () => this.syncInsets(),
			onReset: () => {
				// everything back to the default look; saved looks stay
				this.settings.focusOrbit = DEFAULT_SETTINGS.focusOrbit;
				const plain = this.lookById(DEFAULT_SETTINGS.activePreset);
				this.settings.lookOverrides = {};
				this.settings.backdrop = DEFAULT_SETTINGS.backdrop;
				this.settings.brightness = DEFAULT_SETTINGS.brightness;
				this.settings.colorSpread = DEFAULT_SETTINGS.colorSpread;
				this.settings.colorBlind = DEFAULT_SETTINGS.colorBlind;
				this.settings.cruise = DEFAULT_SETTINGS.cruise;
				this.settings.cruiseSpeed = DEFAULT_SETTINGS.cruiseSpeed;
				this.settings.cruiseMode = DEFAULT_SETTINGS.cruiseMode;
				this.settings.cruisePivot = DEFAULT_SETTINGS.cruisePivot;
				this.settings.cruisePivotNode = DEFAULT_SETTINGS.cruisePivotNode;
				this.settings.resumeDelayS = DEFAULT_SETTINGS.resumeDelayS;
				this.settings.cruiseFps = DEFAULT_SETTINGS.cruiseFps;
				this.settings.pinHalo = DEFAULT_SETTINGS.pinHalo;
				this.settings.labelMode = DEFAULT_SETTINGS.labelMode;
				this.settings.themeMode = DEFAULT_SETTINGS.themeMode;
				this.settings.themeTint = DEFAULT_SETTINGS.themeTint;
				this.tokenCache = null;
				this.pivotCentroidAt = 0;
				if (plain) this.applyStylePreset(plain, true);
				this.applyColorFn();
				this.renderer?.recolor();
				if (this.director) {
					this.applyCruise();
					this.director.resetCruiseAnchor();
				}
			},
			runScenario: (s) => void this.runScenario(s),
		}));
		// a rebuilt panel (language change) must keep the theme class of the current tokens
		if (this.renderer) panel.setPanelTheme(this.renderer.currentTokens.panelClass);
		this.refreshQualityStatus();
	}

	/** 只复位标签可视化，不碰预设、文件夹配色、过滤或导航。 */
	private resetTags(): void {
		this.settings.tagLens = null;
		this.settings.colorByTag = DEFAULT_SETTINGS.colorByTag;
		this.settings.showTagHubs = DEFAULT_SETTINGS.showTagHubs;
		this.settings.tagHubLimit = DEFAULT_SETTINGS.tagHubLimit;
		this.tagHubsSoon.cancel();
		this.applyColorFn();
		this.renderer?.recolor();
		this.store.setTagHubs(this.settings.showTagHubs, this.settings.tagHubLimit);
		this.clearSelection();
		this.panel?.refreshAll();
		this.saveSoon();
	}

	/** 语言切换后：销毁旧面板、按当前语言重建 */
	rebuildPanel(): void {
		this.requestRender();
		const open = this.panel?.isOpen ?? true;
		this.panel?.dispose();
		this.panel = null;
		this.buildPanel();
		if (this.nav) this.buildNav(); // labels follow the language
		this.syncPane();
		(this.panel as ControlPanel | null)?.setOpen(open);
	}

	/** Everything the settings page can change at once (reset, Galaxy View import). */
	reloadSettings(): void {
		this.syncFromSettings();
		this.refreshLayoutParams();
		this.refreshLanguage();
		if (this.settings.colorGroups.length === 0) void this.importColors(false);
	}

	/** Texts drawn by this view, after the language changed. */
	refreshLanguage(): void {
		this.rebuildPanel();
		this.syncEmptyState();
		if (this.selected >= 0) this.selectNode(this.selected, false); // 卡片按新语言重建
	}

	/** 面板顶栏语言切换（自动 + 六语） */
	setLanguage(pref: LangPref): void {
		this.settings.language = pref;
		setLang(resolveLang(pref));
		this.saveSoon();
		this.refreshLanguage();
	}

	/** Push the current physics to the layout and reheat (after a settings import). */
	refreshLayoutParams(): void {
		this.relayout(true);
	}

	/** 设置页改动耐久偏好后，把它们重新应用到本视图 */
	syncFromSettings(): void {
		this.applySettings();
		if (this.centreKey() !== this.syncedCentre) this.relayout(true);
		else this.syncPin();
		this.applyPreset();
		this.governor?.resetWindow(performance.now());
		this.applyTier(); // 内部按 qualityOverride 重选档 + store.setCaps
		const s = this.settings;
		this.store.batch(() => {
			this.store.setIncludeOrphans(s.showOrphans);
			this.store.setIncludeUnresolved(s.showUnresolved);
			this.store.setTagHubs(s.showTagHubs, s.tagHubLimit);
			this.store.setIncludeTags(s.showTags);
			this.store.setShowGhostEdges(s.showGhostEdges);
			this.store.setHiddenFolders(s.hiddenFolders);
			this.store.setFilterQuery(s.filterQuery);
			this.store.setColorGroupsNeedTags(colorGroupsNeedTags(s.colorGroups));
		});
		this.recolorTopics();
		this.applyTagLens();
		this.panel?.refreshAll();
	}

	/** HUD while asleep: fps would read stale, so say the view is idle instead. */
	private showIdleHud(): void {
		const c = this.counts;
		this.hudFrames = [];
		this.panel?.statsEl?.setText(t('hud.notes', { n: c.nodes }));
		this.panel?.advStatsEl?.setText(`${t('hud.idle')} · ${this.renderer?.drawCalls ?? 0} calls · ${c.nodes}n/${c.links}l · ${t('hud.settled')}`);
	}

	private updateHud(now: number): void {
		this.hudFrames.push(now); // 每帧都记（看门狗用），仅文本节流
		while (this.hudFrames.length > 0 && now - (this.hudFrames[0] ?? 0) > 1000) this.hudFrames.shift();
		if (now - this.lastHudAt < 500 && now >= this.lastHudAt) return; // two DOM writes a second, not one per frame
		this.lastHudAt = now;
		const c = this.counts;
		this.panel?.statsEl?.setText(t('hud.notes', { n: c.nodes })); // 头部：只留笔记数
		this.panel?.advStatsEl?.setText(
			`${this.hudFrames.length} fps · ${this.tier.id} ${(this.renderer?.pixelRatio ?? 1).toFixed(2)}× · ${this.renderer?.drawCalls ?? 0} calls · ${c.nodes}n/${c.links}l · ` +
				`${this.layout.isSettled() ? t('hud.settled') : t('hud.layouting')}`,
		); // fps/技术指标下放到「高级」
	}

	// ---------- 基准（与 M0/M1 同场景语义） ----------

	private waitSettle(timeoutMs = 120_000): Promise<void> {
		return new Promise((resolve) => {
			const t0 = performance.now();
			const check = () => {
				if (this.layout.isSettled() || performance.now() - t0 > timeoutMs) resolve();
				else window.setTimeout(check, 100);
			};
			check();
		});
	}

	async runScenario(scenario: 'S1' | 'S2' | 'S3'): Promise<BenchResult | null> {
		if (this.benchRunning || !this.renderer || !this.director) return null;
		this.benchRunning = true;
		try {
			if (scenario === 'S2') return await this.benchColdLayout();
			return await this.benchOrbit(scenario);
		} finally {
			this.benchRunning = false;
		}
	}

	private async benchOrbit(scenario: 'S1' | 'S3'): Promise<BenchResult> {
		const renderer = this.renderer;
		const director = this.director;
		if (!renderer || !director) throw new Error('not ready');

		const wantUnresolved = scenario === 'S3';
		if (this.store.getIncludeUnresolved() !== wantUnresolved) {
			this.store.setIncludeUnresolved(wantUnresolved);
		}
		new Notice(`${scenario}：等待布局沉降…`);
		await this.waitSettle();
		if (renderer.getBloomStrength() < 0.01) renderer.setBloomStrength(0.9);
		await sleep(300);

		this.benchMode = true;
		const target = director.target.clone();
		const sph = new Spherical().setFromVector3(renderer.camera.position.clone().sub(target));
		new Notice(`${scenario}：20s 环绕测帧率…`);
		const stats = await collectFrames(20_000, (elapsed) => {
			const angle = sph.theta + (elapsed / 20_000) * Math.PI * 2;
			renderer.camera.position.setFromSpherical(new Spherical(sph.radius, sph.phi, angle)).add(target);
			renderer.camera.lookAt(target);
		});
		this.benchMode = false;

		const result: BenchResult = {
			scenario,
			timestamp: new Date().toISOString(),
			nodes: this.counts.nodes,
			links: this.counts.links,
			bloom: renderer.getBloomStrength() > 0,
			drawCalls: renderer.drawCalls,
			renderer: 'aggregate',
			tier: this.tier.id,
			pixelRatio: renderer.pixelRatio,
			...stats,
		};
		await writeBenchResult(this.app, result);
		new Notice(`${scenario} 完成：avg ${stats.avgFps.toFixed(1)} fps · ${renderer.drawCalls} calls`);
		return result;
	}

	private async benchColdLayout(): Promise<BenchResult> {
		new Notice('S2：冷布局开始（预算化 tick，期间界面应保持可用）…');
		if (this.store.getIncludeUnresolved()) this.store.setIncludeUnresolved(false);
		await sleep(300);
		const longTasks = observeLongTasks();
		const t0 = performance.now();
		this.settings.positionCache = {}; // 冷布局必须无暖启动
		this.store.rebuild(false); // 触发 onDataChanged（alpha 0.3）……
		this.initLayout(1); // ……随即以完整冷布局语义重新点火（M2 起的语义偏差在此修正）
		this.wasSettled = false;
		await this.waitSettle();
		const settleMs = performance.now() - t0;
		const ticks = this.layout.ticks;
		const lt = longTasks.stop();

		const result: BenchResult = {
			scenario: 'S2',
			timestamp: new Date().toISOString(),
			nodes: this.counts.nodes,
			links: this.counts.links,
			bloom: (this.renderer?.getBloomStrength() ?? 0) > 0,
			renderer: 'aggregate',
			settleMs,
			ticks,
			avgTickMs: ticks > 0 ? settleMs / ticks : -1,
			longTaskCount: lt.count,
			longestTaskMs: lt.longestMs,
			longTaskTotalMs: lt.totalMs,
		};
		await writeBenchResult(this.app, result);
		new Notice(`S2 完成：沉降 ${(settleMs / 1000).toFixed(1)}s / ${ticks} ticks，最长阻塞 ${lt.longestMs.toFixed(0)}ms`);
		return result;
	}

	// ---------- 销毁合同 ----------

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		window.clearTimeout(this.resumeTimer);
		this.tagHubsSoon.cancel();
		this.filterSoon.cancel();
		this.store.unload();
		this.frameLoop?.dispose();
		this.frameLoop = null;
		this.visibilityBinding?.dispose();
		this.visibilityBinding = null;
		this.boundWin = null;
		for (const fn of this.disposeFns) fn();
		this.disposeFns = [];
		this.maskEl?.remove();
		this.maskEl = null;
		this.emptyEl?.remove();
		this.emptyEl = null;
		this.preview?.layout?.dispose();
		this.preview = null;
		window.clearTimeout(this.previewTimer);
		this.sound.dispose();
		this.overlay?.dispose();
		this.overlay = null;
		this.pulses?.dispose();
		this.pulses = null;
		this.flow?.dispose();
		this.flow = null;
		this.applyMotion = null;
		this.nav?.dispose();
		this.nav = null;
		this.indexById = null;
		this.onNodeEvent = null;
		this.director?.dispose();
		this.director = null;
		this.layout.dispose();
		this.renderer?.dispose();
		this.renderer = null;
		this.panel?.dispose();
		this.panel = null;
	}
}
