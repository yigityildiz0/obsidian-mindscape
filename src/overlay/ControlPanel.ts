import { Menu, Platform, setIcon } from 'obsidian';
import type { CruiseMode, CruisePivot, GalaxySettings, LabelMode, ThemeMode } from '../settings';
import { BRIGHTNESS, CRUISE_FPS, CRUISE_MODES, CRUISE_PIVOTS, DEFAULT_SETTINGS, LABEL_MODES, LABEL_SCALE, NODE_STYLES, RESUME_DELAY, THEME_MODES, THEME_TINT_SWATCHES, formatBytes, lookStateOf, sameLook } from '../settings';
import type { StylePreset } from '../render/stylePresets';
import { FEATURED_PRESETS, STYLE_PRESETS } from '../render/stylePresets';
import type { ColorTheme } from '../render/colorThemes';
import { COLOR_THEMES } from '../render/colorThemes';
import { getLang, t, LANGS } from '../i18n';
import type { Lang, LangPref } from '../i18n';
import { drawPresetIcon } from './presetIcons';
import { helpLines } from './NavCluster';
import { Slider } from './Slider';
import type { TopTag } from '../data/tagLens';

/** Compact header label for CJK languages (two-letter codes would read as noise); the rest use the upper-cased code. */
const LANG_SHORT: Partial<Record<Lang, string>> = { zh: '中', ja: '日', ko: '한' };

export interface ControlPanelCallbacks {
	onBloom: () => void;
	onPhysics: () => void;
	onLook: () => void;
	onLabelMode: (mode: LabelMode) => void;
	onPinHalo: () => void;
	/** Named colours of the graph with their note counts; empty when the colours carry no names. */
	getTopics: () => { label: string; color: string; count: number }[];
	onTopicFocus: (color: string | null) => void;
	onSpace: () => void;
	onCruise: (on: boolean) => void;
	onCruiseSpeed: () => void;
	onCruiseMode: (mode: CruiseMode) => void;
	onCruisePivot: (pivot: CruisePivot) => void;
	onCruisePivotNode: (note: string) => void;
	getSelectedPath: () => string | null;
	onThemeMode: (mode: ThemeMode) => void;
	onThemeTint: (hex: string) => void;
	getCacheStats: () => { entries: number; bytes: number };
	onClearCache: () => void;
	onStylePreset: (p: StylePreset) => void;
	/** Everything behind the notes on or off, in every look. */
	onBackdrop: (on: boolean) => void;
	onBrightness: () => void;
	/** Separation of topic colours or colour vision changed. */
	onColorSpread: () => void;
	/** Defaults of the active look (false) or of all looks (true). */
	onResetLooks: (all: boolean) => void;
	/** One saved look, or all of them (null), as a file. */
	onExportLooks: (i: number | null) => void;
	onImportLooks: (text: string) => void;
	onPresetHover: (p: StylePreset) => void;
	onPresetHoverEnd: () => void;
	onSavePreset: () => void;
	onMovePreset: (i: number, dir: -1 | 1) => void;
	onDeletePreset: (i: number) => void;
	onRenamePreset: (i: number, name: string) => void;
	onRestoreSection: (group: 'bloom' | 'physics' | 'look' | 'space') => void;
	onShowUnresolved: (on: boolean) => void;
	onImportColors: () => void;
	onShuffleColors: () => void;
	onColorTheme: (t: ColorTheme) => void;
	onStarfield: (on: boolean) => void;
	onRecenter: () => void;
	onReveal: () => void;
	onShowOrphans: (on: boolean) => void;
	onShowTags: (on: boolean) => void;
	onTagLens: (tagId: string) => void;
	getTopTags: () => TopTag[];
	onTagColorMode: () => void;
	onTagHubs: () => void;
	onTagHubLimit: () => void;
	onResetTags: () => void;
	onSizeBy: () => void;
	onQuality: () => void;
	onSearch: () => void;
	onTourToggle: () => void;
	onConnectTwo: () => void;
	onTourSpeed: () => void;
	onSectionToggle: (id: string, open: boolean) => void;
	/** 过滤·主：文件夹图例点击（点一下就重建，无需防抖） */
	onHiddenFolders: (hidden: string[]) => void;
	/** 图例数据：顶层文件夹 + 笔记数，按数量降序（全量算，不受过滤影响） */
	getFolders: () => { folder: string; count: number }[];
	/** 顶层文件夹在图上**真实生效**的颜色（含用户导入的 colorGroups）——图例跟图对不上就是装饰 */
	folderColorHex: (folder: string) => string;
	/** 过滤·逃生口：文本查询；调用方负责防抖——每次重建都要重跑布局，不能逐键触发 */
	onFilter: (query: string) => void;
	onLanguage: (pref: LangPref) => void;
	onPanelWidth: (w: number) => void;
	onPanelToggle?: (open: boolean) => void;
	onReset: () => void;
	runScenario: (s: 'S1' | 'S2' | 'S3') => void;
}

const SEC = { look: 'look', space: 'space', physics: 'physics', bloom: 'bloom' } as const;
const SECTION_DEFS: { id: string; group: 'look' | 'physics' | 'bloom' | 'space' }[] = [
	{ id: SEC.look, group: 'look' },
	{ id: SEC.space, group: 'space' },
	{ id: SEC.physics, group: 'physics' },
	{ id: SEC.bloom, group: 'bloom' },
];

/** Preset names are translated per language; zh keeps the upstream Chinese name. */
const I18N_PRESET_NAMES: Record<string, Parameters<typeof t>[0]> = {
	galaxy: 'preset.name.galaxy',
	minimal: 'preset.name.minimal',
	supernova: 'preset.name.supernova',
	cortex: 'preset.name.cortex',
	web: 'preset.name.web',
	reactor: 'preset.name.reactor',
	nerve: 'preset.name.nerve',
	stream: 'preset.name.stream',
	wave: 'preset.name.wave',
	compass: 'preset.name.compass',
	ribbon: 'preset.name.ribbon',
	petals: 'preset.name.petals',
	circuit: 'preset.name.circuit',
	isles: 'preset.name.isles',
	vortex: 'preset.name.vortex',
	bridges: 'preset.name.bridges',
	mandala: 'preset.name.mandala',
	crystal: 'preset.name.crystal',
};

function presetName(p: StylePreset): string {
	if (getLang() === 'zh') return p.name;
	const key = STYLE_PRESETS.includes(p) ? I18N_PRESET_NAMES[p.id] : undefined;
	return key ? t(key) : (p.nameEn ?? p.name);
}
function themeColor(id: string): string {
	if (id === 'mono' || id === 'inkwell') return 'inherit'; // ink tones: follow the panel text color for contrast
	return COLOR_THEMES.find((th) => th.id === id)?.colors[0] ?? '#9aa6c0';
}

/**
 * 控制面板 v4（v0.3 面板重构）：按意图分区（外观 / 导航与动效 / 底栏）；预设扁平列表带图标+副标题、
 * 悬停即时预览、点击提交、分区级「由 X 设定 / 已自定义 / 还原」；自定义预设可排序/删除（原地确认）。
 */
export class ControlPanel {
	readonly statsEl: HTMLElement;
	readonly advStatsEl: HTMLElement;
	private qualityStatusEl: HTMLElement | null = null;
	private root: HTMLElement;
	private body: HTMLElement;
	private sliders: Slider[] = [];
	/** Re-read the settings after a preset, reset or import. */
	private refreshers: (() => void)[] = [];
	private topicHost: HTMLElement | null = null;
	private topicFocus: string | null = null;
	private themeModeBtns: Partial<Record<ThemeMode, HTMLButtonElement>> = {};
	private tintRow: HTMLElement | null = null;
	private tintInput: HTMLInputElement | null = null;
	private tintSwatches: HTMLButtonElement[] = [];
	private cacheInfoEl: HTMLElement | null = null;
	private lightNotes: HTMLElement[] = [];
	private tagBtn: HTMLButtonElement | null = null;
	private tagHost: HTMLElement | null = null;
	private tagOptionsHost: HTMLElement | null = null;
	private tagColorBtn: HTMLButtonElement | null = null;
	private tagHubsBtn: HTMLButtonElement | null = null;
	private tagHubSliderHost: HTMLElement | null = null;
	private themeSel: HTMLSelectElement | null = null;
	private tourPlayBtn: HTMLButtonElement | null = null;
	private presetHost: HTMLElement | null = null;
	private secBadges: Record<string, { badge: HTMLElement; restore: HTMLElement }> = {};
	private filterInput: HTMLInputElement | null = null;
	private filterClearBtn: HTMLElement | null = null;
	private filterNoneEl: HTMLElement | null = null;
	private filterAllBtn: HTMLElement | null = null;
	private folderHost: HTMLElement | null = null;
	private helpEl: HTMLElement | null = null;
	private collapseBtn: HTMLButtonElement;
	private docked = false;
	private wideOpen = true;
	private cb: ControlPanelCallbacks;

	constructor(
		parent: HTMLElement,
		private settings: GalaxySettings,
		cb: ControlPanelCallbacks,
	) {
		this.cb = cb;
		this.root = parent.createDiv({ cls: 'galaxy-panel gx-theme-dark', attr: { lang: getLang() } });
		this.root.style.width = `${settings.panelWidth}px`;
		this.buildResizer(cb);

		// —— 顶栏 ——
		const header = this.root.createDiv({ cls: 'galaxy-panel-header' });
		this.statsEl = header.createDiv({ cls: 'galaxy-panel-stats', text: '…' });
		header.createDiv({ cls: 'gx-head-spacer' });
		// 语言：表头显示当前语言码，点开原生 Menu 选 自动 + 全部语言（当前项打勾）——比开关列扩展到多语言更干净
		const langBtn = header.createEl('button', { cls: 'gx-lang-btn', text: this.langLabel(getLang()) });
		langBtn.setAttribute('aria-label', t('set.language'));
		langBtn.addEventListener('click', (e) => this.openLangMenu(e, cb));
		const helpBtn = header.createEl('button', { cls: 'gx-ico', text: '?', attr: { 'aria-label': t('help.title') } });
		const collapseBtn = header.createEl('button', { cls: 'gx-ico galaxy-panel-collapse', text: '−', attr: { 'aria-label': t('panel.toggle') } });
		const body = this.root.createDiv({ cls: 'galaxy-panel-body' });
		this.body = body;
		this.collapseBtn = collapseBtn;
		collapseBtn.addEventListener('click', () => {
			this.setOpen(!this.isOpen);
			this.wideOpen = this.isOpen || this.docked;
		});
		this.setOpen(!Platform.isMobile);
		helpBtn.addEventListener('click', () => this.toggleHelp(header));

		const s = this.settings;
		const d = DEFAULT_SETTINGS;

		// —— always at hand: search, back to the centre, looks ——
		const row1 = body.createDiv({ cls: 'galaxy-panel-row gx-quick' });
		row1.createEl('button', { text: t('panel.search') }).addEventListener('click', cb.onSearch);
		row1.createEl('button', { text: t('panel.recenter') }).addEventListener('click', cb.onRecenter);
		this.buildQuick(body.createDiv({ cls: 'gx-quick-box' }), cb);
		this.presetHost = body.createDiv({ cls: 'gx-preset-host' });
		this.buildPresets();
		this.topicHost = body.createDiv({ cls: 'gx-topics' });
		this.refreshTopics();

		const fmtOff = (v: number) => (v < 0.025 ? t('value.off') : v.toFixed(2));
		const pct = (v: number) => (v < 0.005 ? t('value.off') : `${Math.round(v * 100)}%`);

		// —— centre and rotation ——
		const centre = this.group(body, 'centre', 'panel.sec.centre', { open: true });
		this.buildCentre(centre, cb);

		// —— notes and links ——
		const lookSec = this.group(body, SEC.look, 'panel.sec.nodes', { marker: 'look' });
		this.segment(lookSec, t('look.node'), NODE_STYLES.map((v) => ({ value: v, label: t(`look.node.${v}`) })), () => s.look.nodeStyle, (v) => {
			s.look.nodeStyle = v;
			this.tracked(cb.onLook);
		});
		this.sliders.push(
			new Slider(lookSec, { label: t('slider.look.nodeSize'), min: 0.3, max: 2.5, step: 0.05, defaultValue: d.look.nodeSize, get: () => s.look.nodeSize, set: (v) => (s.look.nodeSize = v), fmt: (v) => `${v.toFixed(2)}×`, onInput: () => this.tracked(cb.onLook) }),
			new Slider(lookSec, { label: t('slider.look.linkOpacity'), min: 0, max: 0.6, step: 0.01, defaultValue: d.look.linkOpacity, get: () => s.look.linkOpacity, set: (v) => (s.look.linkOpacity = v), fmt: pct, onInput: () => this.tracked(cb.onLook) }),
			new Slider(lookSec, { label: t('slider.look.linkFocus'), min: 0, max: 1, step: 0.05, defaultValue: d.look.linkFocus, get: () => s.look.linkFocus, set: (v) => (s.look.linkFocus = v), fmt: pct, onInput: () => this.tracked(cb.onLook) }),
			new Slider(lookSec, { label: t('slider.look.linkCurve'), min: 0, max: 1, step: 0.05, defaultValue: d.look.linkCurve, get: () => s.look.linkCurve, set: (v) => (s.look.linkCurve = v), fmt: pct, onInput: () => this.tracked(cb.onLook) }),
			new Slider(lookSec, { label: t('slider.look.depth'), min: 0, max: 1, step: 0.05, defaultValue: d.look.depth, get: () => s.look.depth, set: (v) => (s.look.depth = v), fmt: pct, onInput: () => this.tracked(cb.onLook) }),
		);
		const formBox = lookSec.createDiv();
		this.formOnly.push(formBox);
		this.sliders.push(
			new Slider(formBox, { label: t('slider.look.fibres'), min: 0, max: 1, step: 0.05, defaultValue: d.look.fibres, get: () => s.look.fibres, set: (v) => (s.look.fibres = v), fmt: pct, onInput: () => this.tracked(cb.onLook) }),
			new Slider(formBox, { label: t('slider.look.motion'), min: 0, max: 2, step: 0.1, defaultValue: d.look.motion, get: () => s.look.motion, set: (v) => (s.look.motion = v), fmt: (v) => (v < 0.05 ? t('value.off') : `${v.toFixed(1)}×`), onInput: () => this.tracked(cb.onLook) }),
		);
		this.select(lookSec, null, (['degree', 'fileSize', 'uniform'] as const).map((v) => ({ value: v, label: t(`sizeBy.${v}`) })), () => s.look.sizeBy, (v) => {
			s.look.sizeBy = v;
			this.tracked(cb.onSizeBy);
		});

		// —— names ——
		const nameSec = this.group(body, 'labels', 'panel.sec.labels');
		this.segment(nameSec, null, LABEL_MODES.map((v) => ({ value: v, label: t(`labels.${v}`) })), () => s.labelMode, (v) => {
			s.labelMode = v;
			cb.onLabelMode(v);
		});
		this.sliders.push(new Slider(nameSec, { label: t('set.labelScale'), min: LABEL_SCALE.min, max: LABEL_SCALE.max, step: LABEL_SCALE.step, defaultValue: d.labelScale, get: () => s.labelScale, set: (v) => (s.labelScale = v), fmt: (v) => `${v.toFixed(1)}×`, onInput: () => cb.onLabelMode(s.labelMode) }));

		// —— arrangement: three everyday sliders, the forces behind "fine tuning" ——
		const layoutSec = this.group(body, SEC.physics, 'panel.sec.layout', { marker: 'physics' });
		this.formOnly.push(layoutSec.createDiv({ cls: 'gx-nav-sub', text: t('layout.formNote') }));
		const phySec = layoutSec.createDiv();
		this.forcesOnly.push(phySec);
		const phys = (host: HTMLElement, label: string, key: keyof GalaxySettings['physics'], min: number, max: number, step: number, fmt: (v: number) => string) =>
			this.sliders.push(new Slider(host, { label, min, max, step, defaultValue: d.physics[key], get: () => s.physics[key], set: (v) => (s.physics[key] = v), fmt, onInput: () => this.tracked(cb.onPhysics) }));
		const whole = (v: number) => String(Math.round(v));
		phys(phySec, t('slider.phys.cluster'), 'cluster', 0, 1, 0.05, pct);
		phys(phySec, t('slider.phys.linkDistance'), 'linkDistance', 20, 200, 5, whole);
		phys(phySec, t('slider.phys.repel'), 'repel', 20, 400, 5, whole);
		const fine = this.group(phySec, 'physicsFine', 'panel.fine', { nested: true });
		phys(fine, t('slider.phys.linkStrength'), 'linkStrength', 0.1, 2, 0.1, (v) => `${v.toFixed(1)}×`);
		phys(fine, t('slider.phys.centerPull'), 'centerPull', 0, 0.2, 0.005, (v) => v.toFixed(3));
		phys(fine, t('slider.phys.coreGravity'), 'coreGravity', -0.1, 0.3, 0.005, (v) => v.toFixed(3));
		phys(fine, t('slider.phys.flatten'), 'flatten', 0, 0.8, 0.02, fmtOff);
		phys(fine, t('slider.phys.spiral'), 'spiral', 0, 0.1, 0.005, (v) => (v < 0.001 ? t('value.off') : v.toFixed(3)));
		phys(fine, t('slider.phys.cortex'), 'cortex', 0, 1, 0.05, pct);

		// —— colours and theme ——
		const colorSec = this.group(body, 'colors', 'panel.sec.colors');
		this.buildThemeBar(colorSec, cb);
		const themeSel = colorSec.createEl('select', { cls: 'gx-theme-select' });
		this.themeSel = themeSel;
		const customOpt = themeSel.createEl('option', { text: t('look.theme.placeholder'), value: '' });
		customOpt.disabled = true;
		for (const th of COLOR_THEMES) themeSel.createEl('option', { text: th.name, value: th.id });
		themeSel.value = COLOR_THEMES.some((th) => th.id === s.colorTheme) ? s.colorTheme : '';
		if (!themeSel.value) customOpt.selected = true;
		themeSel.addEventListener('change', () => {
			const th = COLOR_THEMES.find((x) => x.id === themeSel.value);
			if (th) {
				cb.onColorTheme(th);
				this.refreshMarkers();
			}
		});
		this.toggle(colorSec, t('colors.blind'), () => s.colorBlind, (on) => {
			s.colorBlind = on;
			cb.onColorSpread();
		});
		const colorRow = colorSec.createDiv({ cls: 'galaxy-panel-row' });
		colorRow.createEl('button', { text: t('look.import') }).addEventListener('click', () => {
			cb.onImportColors();
			customOpt.selected = true;
		});
		colorRow.createEl('button', { text: t('look.shuffle') }).addEventListener('click', () => {
			cb.onShuffleColors();
			customOpt.selected = true;
		});

		// —— what is in the graph ——
		this.buildFilterSection(body, cb);
		this.buildTagsSection(body, cb);

		// —— background and glow ——
		const spaceSec = this.group(body, SEC.space, 'panel.sec.backdrop', { marker: 'space' });
		this.lightNotes.push(spaceSec.createDiv({ cls: 'gx-light-note', text: t('theme.lightEffectNote') }));
		this.toggle(spaceSec, t('sw.starfield'), () => s.showStarfield, (on) => {
			s.showStarfield = on;
			this.tracked(() => cb.onStarfield(on));
		});
		this.sliders.push(
			new Slider(spaceSec, { label: t('slider.look.twinkle'), min: 0, max: 2, step: 0.1, defaultValue: d.look.twinkle, get: () => s.look.twinkle, set: (v) => (s.look.twinkle = v), fmt: (v) => (v < 0.05 ? t('value.off') : `${v.toFixed(1)}`), onInput: () => this.tracked(cb.onLook) }),
			new Slider(spaceSec, { label: t('slider.space.nebula'), min: 0, max: 1, step: 0.05, defaultValue: d.space.nebula, get: () => s.space.nebula, set: (v) => (s.space.nebula = v), fmt: pct, onInput: () => this.tracked(cb.onSpace) }),
			new Slider(spaceSec, { label: t('slider.space.fieldStars'), min: 0, max: 1, step: 0.05, defaultValue: d.space.fieldStars, get: () => s.space.fieldStars, set: (v) => (s.space.fieldStars = v), fmt: pct, onInput: () => this.tracked(cb.onSpace) }),
			new Slider(spaceSec, { label: t('slider.space.clusterClouds'), min: 0, max: 1, step: 0.05, defaultValue: d.space.clusterClouds, get: () => s.space.clusterClouds, set: (v) => (s.space.clusterClouds = v), fmt: pct, onInput: () => this.tracked(cb.onSpace) }),
		);
		const bloomSec = this.group(spaceSec, SEC.bloom, 'panel.sec.bloom', { marker: 'bloom', nested: true });
		this.sliders.push(
			new Slider(bloomSec, { label: t('slider.bloom.strength'), min: 0, max: 2.5, step: 0.05, defaultValue: d.bloom.strength, get: () => s.bloom.strength, set: (v) => (s.bloom.strength = v), fmt: fmtOff, onInput: () => this.tracked(cb.onBloom) }),
			new Slider(bloomSec, { label: t('slider.bloom.radius'), min: 0, max: 1.2, step: 0.05, defaultValue: d.bloom.radius, get: () => s.bloom.radius, set: (v) => (s.bloom.radius = v), onInput: () => this.tracked(cb.onBloom) }),
			new Slider(bloomSec, { label: t('slider.bloom.threshold'), min: 0, max: 1, step: 0.05, defaultValue: d.bloom.threshold, get: () => s.bloom.threshold, set: (v) => (s.bloom.threshold = v), onInput: () => this.tracked(cb.onBloom) }),
		);

		// —— trips ——
		const navBody = this.group(body, 'trips', 'panel.sec.trips');
		if (!Platform.isMobile) {
			const tb = navBody.createDiv({ cls: 'gx-nav-block' });
			const tbh = tb.createDiv({ cls: 'gx-nav-head' });
			tbh.createSpan({ text: t('nav.wander') });
			this.tourPlayBtn = tbh.createEl('button', { cls: 'gx-play', text: `▶ ${t('tour.play')}` });
			this.tourPlayBtn.addEventListener('click', () => cb.onTourToggle());
			tb.createDiv({ cls: 'gx-nav-sub', text: t('nav.wanderSub') });
			this.sliders.push(new Slider(tb, { label: t('slider.tour.speed'), min: 0.2, max: 3, step: 0.1, defaultValue: d.tour.speed, get: () => s.tour.speed, set: (v) => (s.tour.speed = v), fmt: (v) => `${v.toFixed(1)}×`, onInput: cb.onTourSpeed }));
		}
		const ct = navBody.createDiv({ cls: 'gx-nav-block' });
		const cth = ct.createDiv({ cls: 'gx-nav-head' });
		cth.createSpan({ text: t('nav.connect') });
		cth.createEl('button', { cls: 'gx-play', text: t('nav.connectGo') }).addEventListener('click', () => cb.onConnectTwo());
		ct.createDiv({ cls: 'gx-nav-sub', text: t('nav.connectSub') });
		navBody.createEl('button', { cls: 'gx-textlink', text: t('nav.replay') }).addEventListener('click', cb.onReveal);

		// —— advanced ——
		const advBody = this.group(body, 'advanced', 'panel.sec.advanced');
		// Auto + the four desktop tiers; mobile simulation stays in the settings tab (fewer, calmer buttons)
		const qRow = advBody.createDiv({ cls: 'gx-seg gx-seg-quality' });
		const qOpts: { v: GalaxySettings['qualityOverride']; k: Parameters<typeof t>[0] }[] = [
			{ v: 'auto', k: 'q.auto' }, { v: 'low', k: 'q.low' }, { v: 'balanced', k: 'q.balanced' }, { v: 'high', k: 'q.high' }, { v: 'ultra', k: 'q.ultra' },
		];
		for (const o of qOpts) {
			const b = qRow.createEl('button', { text: t(o.k) });
			b.toggleClass('is-on', s.qualityOverride === o.v);
			b.addEventListener('click', () => {
				s.qualityOverride = o.v;
				for (const c of Array.from(qRow.children)) c.removeClass('is-on');
				b.addClass('is-on');
				cb.onQuality();
			});
		}
		this.qualityStatusEl = advBody.createDiv({ cls: 'gx-quality-status' });
		advBody.createDiv({ cls: 'gx-sub', text: t('quality.autoSub') });
		this.advStatsEl = advBody.createDiv({ cls: 'gx-adv-stats', text: '…' });
		const storageBox = advBody.createDiv({ cls: 'gx-storage-row' });
		this.cacheInfoEl = storageBox.createSpan({ cls: 'gx-storage-info' });
		const clearCacheBtn = storageBox.createEl('button', { cls: 'gx-textlike gx-storage-btn', text: t('cache.clear') });
		let clearArmedUntil = 0;
		clearCacheBtn.addEventListener('click', () => {
			if (Date.now() > clearArmedUntil) {
				clearArmedUntil = Date.now() + 4000;
				clearCacheBtn.setText(t('cache.clearConfirm'));
				window.setTimeout(() => {
					if (Date.now() >= clearArmedUntil) clearCacheBtn.setText(t('cache.clear'));
				}, 4000);
				return;
			}
			clearArmedUntil = 0;
			clearCacheBtn.setText(t('cache.clear'));
			cb.onClearCache();
		});
		this.refreshStorage();
		if (__GALAXY_DEV__) {
			const devRow = advBody.createDiv({ cls: 'galaxy-panel-row' });
			for (const sc of ['S1', 'S2', 'S3'] as const) devRow.createEl('button', { text: sc }).addEventListener('click', () => cb.runScenario(sc));
		}


		// —— foot ——
		const fRow = body.createDiv({ cls: 'gx-footer' }).createDiv({ cls: 'galaxy-panel-row' });
		fRow.createEl('button', { cls: 'gx-textlike', text: t('adv.resetAll') }).addEventListener('click', () => {
			cb.onReset();
			this.refreshAll();
		});

		this.buildThemeState();
		this.refreshMarkers();
	}

	// ---------- building blocks ----------

	/** One foldable group; at most a few are open, the state is remembered. */
	private group(
		host: HTMLElement,
		id: string,
		key: Parameters<typeof t>[0],
		opts: { marker?: 'look' | 'physics' | 'bloom' | 'space'; open?: boolean; nested?: boolean } = {},
	): HTMLElement {
		const det = host.createEl('details', { cls: opts.nested ? 'gx-section gx-group is-nested' : 'gx-section gx-group' });
		if (this.settings.panelSections[id] ?? opts.open) det.setAttribute('open', '');
		const sum = det.createEl('summary');
		sum.createSpan({ cls: 'gx-sec-title', text: t(key) });
		sum.createSpan({ cls: 'gx-sec-head-spacer' });
		if (opts.marker) {
			const marker = opts.marker;
			const badge = sum.createSpan({ cls: 'gx-sec-badge' });
			// span（非 button）：summary 内放 button 会触发「interactive element inside summary」a11y 告警
			const restore = sum.createSpan({ cls: 'gx-sec-restore', text: t('sec.restore') });
			restore.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation();
				this.cb.onRestoreSection(marker);
			});
			this.secBadges[id] = { badge, restore };
		}
		sum.createSpan({ cls: 'gx-caret', text: '▸' });
		det.addEventListener('toggle', () => this.cb.onSectionToggle(id, det.open));
		return det.createDiv({ cls: 'gx-section-body' });
	}

	/** Name on the left, switch on the right. */
	private toggle(host: HTMLElement, label: string, get: () => boolean, set: (on: boolean) => void): void {
		const row = host.createDiv({ cls: 'gx-row', attr: { role: 'switch', tabindex: '0', 'aria-label': label } });
		row.createSpan({ cls: 'gx-row-label', text: label });
		row.createSpan({ cls: 'gx-switch' });
		const refresh = () => {
			row.toggleClass('is-on', get());
			row.setAttribute('aria-checked', String(get()));
		};
		const flip = () => {
			set(!get());
			refresh();
		};
		row.addEventListener('click', flip);
		row.addEventListener('keydown', (e) => {
			if (e.key !== 'Enter' && e.key !== ' ') return;
			e.preventDefault();
			flip();
		});
		refresh();
		this.refreshers.push(refresh);
	}

	/** A few choices side by side. */
	private segment<V extends string | number>(host: HTMLElement, label: string | null, options: { value: V; label: string }[], get: () => V, set: (v: V) => void): void {
		if (label) host.createDiv({ cls: 'gx-field-label', text: label });
		const seg = host.createDiv({ cls: 'gx-seg gx-seg-field', attr: { role: 'group', ...(label ? { 'aria-label': label } : {}) } });
		const buttons = options.map((o) => {
			const b = seg.createEl('button', { text: o.label });
			b.addEventListener('click', () => {
				set(o.value);
				refresh();
			});
			return { b, value: o.value };
		});
		const refresh = () => {
			for (const { b, value } of buttons) {
				b.toggleClass('is-on', value === get());
				b.setAttribute('aria-pressed', String(value === get()));
			}
		};
		refresh();
		this.refreshers.push(refresh);
	}

	private select<V extends string>(host: HTMLElement, label: string | null, options: { value: V; label: string }[], get: () => V, set: (v: V) => void): HTMLSelectElement {
		const row = host.createDiv({ cls: 'gx-orbit-mode-row' });
		if (label) row.createSpan({ cls: 'gx-orbit-mode-label', text: label });
		const sel = row.createEl('select', { cls: 'gx-theme-select gx-orbit-mode-sel', attr: label ? { 'aria-label': label } : {} });
		for (const o of options) sel.createEl('option', { value: o.value, text: o.label });
		sel.addEventListener('change', () => set(sel.value as V));
		const refresh = () => (sel.value = get());
		refresh();
		this.refreshers.push(refresh);
		return sel;
	}

	/** What is changed most often: light, colours, background and movement, without opening anything. */
	private buildQuick(host: HTMLElement, cb: ControlPanelCallbacks): void {
		const s = this.settings;
		const d = DEFAULT_SETTINGS;
		const pct = (v: number) => `${Math.round(v * 100)}%`;
		this.sliders.push(
			new Slider(host, { label: t('quick.brightness'), min: BRIGHTNESS.min, max: BRIGHTNESS.max, step: BRIGHTNESS.step, defaultValue: d.brightness, get: () => s.brightness, set: (v) => (s.brightness = v), fmt: pct, onInput: cb.onBrightness }),
			new Slider(host, { label: t('quick.spread'), min: 0, max: 1, step: 0.05, defaultValue: d.colorSpread, get: () => s.colorSpread, set: (v) => (s.colorSpread = v), fmt: (v) => (v < 0.01 ? t('value.off') : pct(v)), onInput: cb.onColorSpread }),
		);
		const move = host.createDiv({ cls: 'gx-move-row' });
		const play = move.createEl('button', { cls: 'gx-move-play' });
		this.select(move, null, CRUISE_MODES.map((v) => ({ value: v, label: t(`cruise.mode.${v}`) })), () => s.cruiseMode, (v) => {
			s.cruiseMode = v;
			if (!s.cruise) this.setCruise(true); // choosing a movement means wanting to see it
			cb.onCruiseMode(v);
		}).setAttribute('aria-label', t('quick.motion'));
		play.addEventListener('click', () => this.setCruise(!s.cruise));
		const again = move.createEl('button', { cls: 'gx-move-play', attr: { 'aria-label': t('nav.replay') } });
		setIcon(again, 'clapperboard');
		again.addEventListener('click', cb.onReveal);
		const refresh = () => {
			play.empty();
			setIcon(play, s.cruise ? 'pause' : 'play');
			play.setAttribute('aria-label', t(s.cruise ? 'quick.pause' : 'quick.play'));
			play.toggleClass('is-on', s.cruise);
		};
		refresh();
		this.refreshers.push(refresh);
		this.toggle(host, t('backdrop.label'), () => s.backdrop, (on) => {
			s.backdrop = on;
			cb.onBackdrop(on);
		});
	}

	setCruise(on: boolean): void {
		this.settings.cruise = on;
		this.cb.onCruise(on);
		for (const r of this.refreshers) r();
	}

	/** Which note stands in the middle, and how the view turns around it. */
	private buildCentre(host: HTMLElement, cb: ControlPanelCallbacks): void {
		const s = this.settings;
		const d = DEFAULT_SETTINGS;
		this.select(host, t('cruise.pivot'), CRUISE_PIVOTS.map((v) => ({ value: v, label: t(`cruise.pivot.${v}`) })), () => s.cruisePivot, (v) => {
			s.cruisePivot = v;
			syncPivot();
			cb.onCruisePivot(v);
		});
		const pinBox = host.createDiv({ cls: 'gx-orbit-pivot-row' });
		const input = pinBox.createEl('input', {
			type: 'text',
			cls: 'gx-orbit-pivot-input',
			placeholder: t('cruise.pivotNode.placeholder'),
			attr: { 'aria-label': t('cruise.pivotNode') },
		});
		const apply = () => {
			s.cruisePivotNode = input.value.trim();
			cb.onCruisePivotNode(s.cruisePivotNode);
		};
		input.addEventListener('change', apply);
		input.addEventListener('keydown', (e) => {
			e.stopPropagation(); // typing a note name must not fly the camera
			if (e.key === 'Enter') apply();
		});
		pinBox.createEl('button', { cls: 'gx-orbit-pivot-btn', text: t('cruise.pivotNode.useSelected') }).addEventListener('click', () => {
			const sel = cb.getSelectedPath();
			if (!sel) return;
			input.value = sel;
			apply();
		});
		const haloBox = host.createDiv();
		this.toggle(haloBox, t('centre.halo'), () => s.pinHalo, (on) => {
			s.pinHalo = on;
			cb.onPinHalo();
		});
		const syncPivot = () => {
			const pinned = s.cruisePivot === 'node';
			pinBox.toggleClass('is-hidden', !pinned);
			haloBox.toggleClass('is-hidden', !pinned);
			if (input.ownerDocument.activeElement !== input) input.value = s.cruisePivotNode;
		};
		syncPivot();
		this.refreshers.push(syncPivot);

		const orbit = host.createDiv();
		const syncOrbit = () => orbit.toggleClass('is-hidden', !s.cruise);
		syncOrbit();
		this.refreshers.push(syncOrbit);
		this.sliders.push(
			new Slider(orbit, {
				label: t('centre.resume'), min: RESUME_DELAY.min, max: RESUME_DELAY.never, step: RESUME_DELAY.step, defaultValue: d.resumeDelayS,
				get: () => s.resumeDelayS, set: (v) => (s.resumeDelayS = v),
				fmt: (v) => (v >= RESUME_DELAY.never ? t('centre.resume.never') : t('centre.resume.value', { n: Math.round(v) })),
				onInput: cb.onCruiseSpeed,
			}),
		);
		orbit.createDiv({ cls: 'gx-nav-sub', text: t('centre.resume.desc') });
		this.sliders.push(new Slider(orbit, { label: t('slider.cruise.speed'), min: 0.1, max: 4, step: 0.1, defaultValue: d.cruiseSpeed, get: () => s.cruiseSpeed, set: (v) => (s.cruiseSpeed = v), fmt: (v) => `${v.toFixed(1)}×`, onInput: cb.onCruiseSpeed }));
		this.segment(orbit, t('centre.fps'), CRUISE_FPS.map((v) => ({ value: v, label: v === 0 ? t('centre.fps.display') : String(v) })), () => s.cruiseFps, (v) => {
			s.cruiseFps = v;
			cb.onCruiseSpeed();
		});
	}

	/** Topic legend: the colours of the graph with their names. A click shows only that topic, a second one everything. */
	refreshTopics(): void {
		const host = this.topicHost;
		if (!host) return;
		host.empty();
		const topics = this.cb.getTopics();
		host.toggleClass('is-hidden', topics.length === 0);
		if (!topics.some((x) => x.color === this.topicFocus)) this.topicFocus = null;
		for (const topic of topics) {
			const chip = host.createEl('button', { cls: 'gx-topic' });
			chip.style.setProperty('--gx-folder-color', topic.color);
			chip.createSpan({ cls: 'gx-folder-dot' });
			chip.createSpan({ cls: 'gx-topic-name', text: topic.label });
			chip.toggleClass('is-on', this.topicFocus === topic.color);
			chip.toggleClass('is-off', this.topicFocus !== null && this.topicFocus !== topic.color);
			chip.addEventListener('click', () => {
				this.topicFocus = this.topicFocus === topic.color ? null : topic.color;
				this.cb.onTopicFocus(this.topicFocus);
				this.refreshTopics();
			});
		}
	}

	// ---------- Tema seçici ----------

	private buildThemeBar(body: HTMLElement, cb: ControlPanelCallbacks): void {
		const wrap = body.createDiv({ cls: 'gx-theme-bar' });
		const seg = wrap.createDiv({ cls: 'gx-seg gx-seg-theme', attr: { role: 'group', 'aria-label': t('theme.title') } });
		this.themeModeBtns = {};
		const shortKey: Record<ThemeMode, Parameters<typeof t>[0]> = {
			'soft-dark': 'theme.short.softDark',
			oled: 'theme.short.oled',
			light: 'theme.short.light',
			'tinted-light': 'theme.short.tintedLight',
		};
		const fullKey: Record<ThemeMode, Parameters<typeof t>[0]> = {
			'soft-dark': 'theme.mode.softDark',
			oled: 'theme.mode.oled',
			light: 'theme.mode.light',
			'tinted-light': 'theme.mode.tintedLight',
		};
		for (const mode of THEME_MODES) {
			const b = seg.createEl('button', {
				text: t(shortKey[mode]),
				attr: { 'aria-label': t(fullKey[mode]), 'aria-pressed': String(this.settings.themeMode === mode) },
			});
			b.addEventListener('click', () => {
				this.settings.themeMode = mode;
				cb.onThemeMode(mode);
				this.buildThemeState();
			});
			this.themeModeBtns[mode] = b;
		}
		const tintRow = wrap.createDiv({ cls: 'gx-tint-row' });
		tintRow.createSpan({ cls: 'gx-tint-label', text: t('theme.tint') });
		const swatchWrap = tintRow.createDiv({ cls: 'gx-tint-swatches' });
		this.tintSwatches = [];
		for (const hex of THEME_TINT_SWATCHES) {
			const sw = swatchWrap.createEl('button', {
				cls: 'gx-tint-swatch',
				attr: { type: 'button', 'aria-label': hex, 'data-color': hex },
			});
			sw.style.setProperty('--gx-sw-color', hex);
			sw.addEventListener('click', () => {
				this.settings.themeTint = hex;
				if (this.tintInput) this.tintInput.value = hex;
				cb.onThemeTint(hex);
				this.buildThemeState();
			});
			this.tintSwatches.push(sw);
		}
		const picker = swatchWrap.createEl('input', {
			cls: 'gx-tint-picker',
			type: 'color',
			attr: { 'aria-label': t('theme.tint') },
		});
		picker.value = this.settings.themeTint;
		picker.addEventListener('input', () => {
			const hex = picker.value.toLowerCase();
			this.settings.themeTint = hex;
			cb.onThemeTint(hex);
			this.buildThemeState();
		});
		this.tintInput = picker;
		this.tintRow = tintRow;
	}

	private buildThemeState(): void {
		const mode = this.settings.themeMode;
		const isLight = mode === 'light' || mode === 'tinted-light';
		for (const m of THEME_MODES) {
			const b = this.themeModeBtns[m];
			if (!b) continue;
			const on = m === mode;
			b.toggleClass('is-on', on);
			b.setAttribute('aria-pressed', String(on));
		}
		const showTint = mode === 'soft-dark' || mode === 'tinted-light';
		this.tintRow?.toggleClass('is-hidden', !showTint);
		const curTint = this.settings.themeTint.toLowerCase();
		if (this.tintInput && this.tintInput.value.toLowerCase() !== curTint) this.tintInput.value = curTint;
		for (const sw of this.tintSwatches) {
			sw.toggleClass('is-on', (sw.dataset.color ?? '').toLowerCase() === curTint);
		}
		for (const el of this.lightNotes) el.toggleClass('is-hidden', !isLight);
	}

	refreshStorage(): void {
		if (!this.cacheInfoEl) return;
		const { entries, bytes } = this.cb.getCacheStats();
		this.cacheInfoEl.setText(t('cache.size', { size: formatBytes(bytes), n: entries }));
	}

	// ---------- 预设 ----------

	private buildPresets(): void {
		const host = this.presetHost;
		if (!host) return;
		host.empty();
		const grid = host.createDiv({ cls: 'gx-cards' });
		// a few looks up front (the active one always among them), the rest one click away
		const featured = [...FEATURED_PRESETS];
		if (STYLE_PRESETS.some((p) => p.id === this.settings.activePreset) && !featured.includes(this.settings.activePreset)) featured[featured.length - 1] = this.settings.activePreset;
		for (const id of featured) {
			const p = STYLE_PRESETS.find((x) => x.id === id);
			if (p) this.makePresetCard(grid, p, false, 0);
		}
		const more = this.group(host, 'presets', 'preset.more', { nested: true }).createDiv({ cls: 'gx-cards' });
		for (const p of STYLE_PRESETS) if (!featured.includes(p.id)) this.makePresetCard(more, p, false, 0);
		const custom = this.settings.customPresets;
		if (custom.length > 0) {
			host.createDiv({ cls: 'gx-preset-label', text: t('preset.mine') });
			const cg = host.createDiv({ cls: 'gx-cards' });
			custom.forEach((p, i) => this.makePresetCard(cg, p, true, i));
		}
		this.buildPresetTools(host);
	}

	/** Save, exchange and reset looks. */
	private buildPresetTools(host: HTMLElement): void {
		const row = host.createDiv({ cls: 'gx-preset-tools' });
		const button = (label: string, tip: string, run: () => void): HTMLButtonElement => {
			const b = row.createEl('button', { text: label });
			b.addEventListener('click', run);
			return b;
		};
		button(t('mine.save'), t('mine.saveTip'), () => this.cb.onSavePreset());
		button(t('mine.import'), t('mine.importTip'), () => {
			const input = createEl('input', { type: 'file', attr: { accept: '.json,application/json' } });
			input.addEventListener('change', () => {
				const file = input.files?.[0];
				if (file && file.size < 2_000_000) void file.text().then((text) => this.cb.onImportLooks(text));
			});
			input.click();
		});
		if (this.settings.customPresets.length > 0) button(t('mine.export'), t('mine.exportTip'), () => this.cb.onExportLooks(null));
		const back = host.createDiv({ cls: 'gx-preset-tools is-reset' });
		this.lookResetBtn = back.createEl('button', { text: t('look.reset') });
		this.lookResetBtn.addEventListener('click', () => this.cb.onResetLooks(false));
		this.looksResetBtn = back.createEl('button', { text: t('look.resetAll') });
		let armed = 0;
		this.looksResetBtn.addEventListener('click', (e) => {
			const b = e.currentTarget as HTMLElement;
			if (Date.now() > armed) {
				armed = Date.now() + 4000;
				b.setText(t('look.resetAllSure'));
				window.setTimeout(() => b.setText(t('look.resetAll')), 4000);
				return;
			}
			armed = 0;
			this.cb.onResetLooks(true);
		});
	}

	/** Controls that mean something only in form looks, or only when the forces decide. */
	private formOnly: HTMLElement[] = [];
	private forcesOnly: HTMLElement[] = [];
	private lookResetBtn: HTMLButtonElement | null = null;
	private looksResetBtn: HTMLButtonElement | null = null;

	/** A look that was just saved gets its name right away. */
	renameLast(): void {
		const i = this.settings.customPresets.length - 1;
		const p = this.settings.customPresets[i];
		const cards = this.presetHost?.querySelectorAll<HTMLElement>('.gx-pcard.is-mine');
		const card = cards?.[i];
		const name = card?.querySelector<HTMLElement>('.gx-pcard-name');
		if (p && card && name) this.beginRename(i, card, name, p);
	}

	private makePresetCard(grid: HTMLElement, p: StylePreset, isMine: boolean, idx: number): void {
		// div（非 button）：Obsidian 的 button 默认 inline-flex 居中 + 固定高，会把卡片的多行内容压扁/裁掉。
		const card = grid.createDiv({ cls: 'gx-pcard', attr: { role: 'button', tabindex: '0' } });
		card.toggleClass('is-active', p.id === this.settings.activePreset);
		card.toggleClass('is-mine', isMine);
		card.dataset.preset = p.id;
		const nameRow = card.createDiv({ cls: 'gx-pcard-n' });
		const icon = nameRow.createSpan({ cls: 'gx-pcard-icon' });
		try {
			drawPresetIcon(icon, isMine ? 'custom' : p.id, themeColor(p.theme));
		} catch {
			/* 图标是装饰，画不出也不影响卡片 */
		}
		const nameSpan = nameRow.createSpan({ cls: 'gx-pcard-name', text: presetName(p) });
		// 内置预设的副标题=气质描述（有效区分信息）；自定义预设无副标题（避免每张都印同一句废话）
		if (!isMine) card.setAttribute('aria-description', t(`preset.sub.${p.id}` as Parameters<typeof t>[0]));
		if (isMine) {
			// 四个管理操作（改名/上移/下移/删除）收进一个 ⋯ 菜单：右上角只留一个点，不挤不遮名字
			const ops = card.createDiv({ cls: 'gx-mine-ops' });
			const more = ops.createEl('button', { cls: 'gx-more', text: '⋯' });
			more.setAttribute('aria-label', t('mine.more'));
			more.addEventListener('click', (e) => { e.stopPropagation(); this.openPresetMenu(e, idx, card, nameSpan, p); });
		}
		const commit = () => { this.cb.onStylePreset(p); this.refreshAll(); };
		card.addEventListener('mouseenter', () => { this.cb.onPresetHover(p); this.showPreviewMarkers(presetName(p)); });
		card.addEventListener('mouseleave', () => { this.cb.onPresetHoverEnd(); this.refreshMarkers(); });
		card.addEventListener('click', commit);
		card.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				commit();
			}
		});
	}

	/** 自定义预设的 ⋯ 菜单：改名 / 上移 / 下移 / 删除（管理操作低频，收进菜单避免卡片右上角挤按钮） */
	private openPresetMenu(e: MouseEvent, idx: number, card: HTMLElement, nameSpan: HTMLElement, p: StylePreset): void {
		const last = this.settings.customPresets.length - 1;
		const menu = new Menu();
		menu.addItem((i) => i.setTitle(t('mine.rename')).setIcon('pencil').onClick(() => this.beginRename(idx, card, nameSpan, p)));
		menu.addItem((i) => i.setTitle(t('mine.up')).setIcon('arrow-up').setDisabled(idx === 0).onClick(() => this.cb.onMovePreset(idx, -1)));
		menu.addItem((i) => i.setTitle(t('mine.down')).setIcon('arrow-down').setDisabled(idx === last).onClick(() => this.cb.onMovePreset(idx, 1)));
		menu.addItem((i) => i.setTitle(t('mine.export')).setIcon('download').onClick(() => this.cb.onExportLooks(idx)));
		menu.addSeparator();
		menu.addItem((i) => i.setTitle(t('mine.del')).setIcon('trash').onClick(() => this.cb.onDeletePreset(idx)));
		menu.showAtMouseEvent(e);
	}

	/** 内联重命名：把名字 span 原地换成输入框，Enter/失焦提交、Esc 取消；成功后由 refreshPresets 重建卡片 */
	private beginRename(idx: number, card: HTMLElement, nameSpan: HTMLElement, p: StylePreset): void {
		const input = nameSpan.parentElement?.createEl('input', { cls: 'gx-pcard-rename', value: presetName(p) });
		if (!input) return;
		card.addClass('is-renaming'); // 编辑态隐藏 ✎↑↓×，输入框独占整行
		nameSpan.replaceWith(input);
		input.focus();
		input.select();
		let done = false;
		const finish = (save: boolean) => {
			if (done) return;
			done = true;
			const v = input.value.trim();
			if (save && v) this.cb.onRenamePreset(idx, v); // → refreshPresets 重建
			else this.buildPresets(); // 取消或空值：重建还原原名
		};
		// 输入框内的按键/点击都不能冒泡到卡片（否则触发应用预设或空格键翻页）
		input.addEventListener('keydown', (e) => {
			e.stopPropagation();
			if (e.key === 'Enter') { e.preventDefault(); finish(true); }
			else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
		});
		input.addEventListener('click', (e) => e.stopPropagation());
		input.addEventListener('blur', () => finish(true));
	}

	/** GraphController 存/移/删预设后调用：重建卡片区 */
	refreshPresets(): void {
		this.buildPresets();
		this.refreshMarkers();
	}

	// ---------- 分区标记 ----------

	/** 参数改动经此包一层：回调 + 立刻刷新分区标记 */
	private tracked(fn: () => void): void {
		fn();
		this.refreshMarkers();
	}

	private activePresetObj(): StylePreset | undefined {
		return [...STYLE_PRESETS, ...this.settings.customPresets].find((p) => p.id === this.settings.activePreset);
	}
	private near(a: number, b: number): boolean {
		return Math.abs(a - b) < 1e-4;
	}
	/**
	 * 「过滤」分区（#11）：可点的文件夹图例（主）＋ 折叠的文本查询（逃生口）＋ 未解析/孤儿开关。
	 *
	 * 为什么图例是主体：节点一直按顶层文件夹上色，但面板从来没暴露过图例——用户看见一团团彩色，
	 * 既不知道颜色什么意思、也没法对它做任何事。把图例做成可点的，一个东西同时回答
	 * 「这个颜色什么意思」和「只给我看这块」，且零语法。文本框只留给图例表达不了的横切模式。
	 *
	 * 文案克制：分区标题已说明用途，故 placeholder 不重复「过滤笔记…」而是给一个可用的真实查询把语法教掉；
	 * 面板头部已经在显示笔记数，所以不加「显示 N/M 篇」——只有零匹配才提示（整个视图空掉会像崩了）。
	 */
	private buildFilterSection(body: HTMLElement, cb: ControlPanelCallbacks): void {
		const s = this.settings;
		const det = body.createEl('details', { cls: 'gx-section gx-group' });
		if (s.panelSections['filter']) det.setAttribute('open', '');
		const sum = det.createEl('summary');
		sum.createSpan({ cls: 'gx-sec-title', text: t('panel.sec.filter') });
		sum.createSpan({ cls: 'gx-sec-head-spacer' });
		// 「全选」只在有点灭的文件夹时出现——没什么可还原时它是零信息量的
		this.filterAllBtn = sum.createSpan({ cls: 'gx-sec-restore', text: t('filter.all') });
		this.filterAllBtn.addEventListener('click', (e) => {
			e.preventDefault();
			e.stopPropagation();
			s.hiddenFolders = [];
			cb.onHiddenFolders([]);
			this.refreshFolders();
		});
		sum.createSpan({ cls: 'gx-caret', text: '▸' });
		det.addEventListener('toggle', () => cb.onSectionToggle('filter', det.open));
		const fBody = det.createDiv({ cls: 'gx-section-body' });

		// —— 主：文件夹图例 ——
		this.folderHost = fBody.createDiv({ cls: 'gx-folders' });
		this.refreshFolders();

		this.filterNoneEl = fBody.createDiv({ cls: 'gx-filter-none' });
		this.filterNoneEl.toggleClass('is-hidden', true);

		// —— 次：文本查询逃生口（默认折叠；图例表达不了的横切模式才用） ——
		const esc = fBody.createDiv({ cls: 'gx-filter-esc' });
		const escToggle = esc.createDiv({ cls: 'gx-filter-esc-t' });
		escToggle.createSpan({ text: '＋' });
		escToggle.createSpan({ text: t('filter.byName') });
		const escBody = esc.createDiv({ cls: 'gx-filter-esc-b' });
		// 存档里有查询就默认展开——否则用户看不见自己正被一个隐形条件过滤着
		const startOpen = s.filterQuery.length > 0;
		escBody.toggleClass('is-open', startOpen);
		escToggle.toggleClass('is-open', startOpen);
		escToggle.addEventListener('click', () => {
			const open = !escBody.hasClass('is-open');
			escBody.toggleClass('is-open', open);
			escToggle.toggleClass('is-open', open);
			if (open) this.filterInput?.focus();
		});

		const wrap = escBody.createDiv({ cls: 'gx-filter' });
		const input = wrap.createEl('input', { cls: 'gx-filter-input', type: 'text' });
		input.placeholder = t('filter.placeholder');
		input.spellcheck = false;
		input.value = s.filterQuery;
		this.filterInput = input;

		const clear = wrap.createEl('button', { cls: 'gx-filter-clear', text: '✕' });
		clear.setAttr('aria-label', t('filter.clear'));
		clear.toggleClass('is-hidden', s.filterQuery.length === 0);
		this.filterClearBtn = clear;

		const push = (v: string) => {
			s.filterQuery = v;
			clear.toggleClass('is-hidden', v.length === 0);
			cb.onFilter(v);
		};
		input.addEventListener('input', () => push(input.value));
		// Esc 清空（输入框内的 Esc 不该冒泡去取消节点选中）
		input.addEventListener('keydown', (e) => {
			if (e.key !== 'Escape') return;
			e.stopPropagation();
			if (input.value.length === 0) return;
			input.value = '';
			push('');
		});
		clear.addEventListener('click', () => {
			input.value = '';
			push('');
			input.focus();
		});

		this.toggle(fBody, t('sw.orphans'), () => s.showOrphans, (on) => {
			s.showOrphans = on;
			cb.onShowOrphans(on);
		});
		this.toggle(fBody, t('sw.unresolved'), () => s.showUnresolved, (on) => {
			s.showUnresolved = on;
			cb.onShowUnresolved(on);
		});
	}

	/** 标签数据总闸 + Lens/颜色/有界 hubs；三个视觉开关默认都不改变图谱。 */
	private buildTagsSection(body: HTMLElement, cb: ControlPanelCallbacks): void {
		const s = this.settings;
		const det = body.createEl('details', { cls: 'gx-section gx-group' });
		if (s.panelSections['tags'] === true || (s.panelSections['tags'] === undefined && s.showTags)) det.setAttribute('open', '');
		const sum = det.createEl('summary');
		sum.createSpan({ cls: 'gx-sec-title', text: t('panel.sec.tags') });
		sum.createSpan({ cls: 'gx-sec-head-spacer' });
		sum.createSpan({ cls: 'gx-caret', text: '▸' });
		det.addEventListener('toggle', () => cb.onSectionToggle('tags', det.open));
		const tagBody = det.createDiv({ cls: 'gx-section-body' });
		const row = tagBody.createDiv({ cls: 'galaxy-panel-row' });
		this.tagBtn = row.createEl('button', { text: this.tagLabel() });
		this.tagBtn.addEventListener('click', () => {
			s.showTags = !s.showTags;
			if (!s.showTags) s.tagLens = null;
			cb.onShowTags(s.showTags);
			this.refreshTags();
		});
		this.tagOptionsHost = tagBody.createDiv({ cls: 'gx-tag-options' });
		const optionsRow = this.tagOptionsHost.createDiv({ cls: 'galaxy-panel-row' });
		this.tagColorBtn = optionsRow.createEl('button', { text: this.tagColorLabel() });
		this.tagColorBtn.addEventListener('click', () => {
			s.colorByTag = !s.colorByTag;
			cb.onTagColorMode();
			this.refreshTags();
		});
		this.tagHubsBtn = optionsRow.createEl('button', { text: this.tagHubsLabel() });
		this.tagHubsBtn.addEventListener('click', () => {
			s.showTagHubs = !s.showTagHubs;
			cb.onTagHubs();
			this.refreshTags();
		});
		this.tagHubSliderHost = this.tagOptionsHost.createDiv({ cls: 'gx-tag-hub-slider' });
		this.sliders.push(new Slider(this.tagHubSliderHost, {
			label: t('tag.hubs.limit'),
			min: 5,
			max: 50,
			step: 1,
			defaultValue: DEFAULT_SETTINGS.tagHubLimit,
			get: () => s.tagHubLimit,
			set: (v) => (s.tagHubLimit = v),
			fmt: (v) => String(Math.round(v)),
			onInput: cb.onTagHubLimit,
		}));
		this.tagOptionsHost.createEl('button', { cls: 'gx-textlink', text: t('tag.reset') }).addEventListener('click', () => {
			cb.onResetTags();
			this.refreshTags();
		});
		this.tagHost = tagBody.createDiv({ cls: 'gx-tags' });
		this.refreshTags();
	}

	/** 数据重建、Lens 切换和设置同步后重画标签 chips。 */
	refreshTags(): void {
		this.tagBtn?.setText(this.tagLabel());
		this.tagColorBtn?.setText(this.tagColorLabel());
		this.tagHubsBtn?.setText(this.tagHubsLabel());
		this.tagOptionsHost?.toggleClass('is-hidden', !this.settings.showTags);
		this.tagHubSliderHost?.toggleClass('is-hidden', !this.settings.showTags || !this.settings.showTagHubs);
		const host = this.tagHost;
		if (!host) return;
		host.empty();
		host.toggleClass('is-hidden', !this.settings.showTags);
		if (!this.settings.showTags) return;
		for (const tag of this.cb.getTopTags()) {
			const chip = host.createEl('button', { cls: 'gx-tag-chip' });
			const active = this.settings.tagLens === tag.id;
			chip.toggleClass('is-active', active);
			chip.setAttribute('aria-pressed', String(active));
			chip.createSpan({ cls: 'gx-tag-name', text: tag.name });
			chip.createSpan({ cls: 'gx-tag-count', text: String(tag.count) });
			chip.addEventListener('click', () => {
				this.cb.onTagLens(tag.id);
			});
		}
	}

	/** 由 GraphController 在重建后调用：零匹配才出提示，其余留白（头部笔记数已在变） */
	setFilterEmpty(empty: boolean): void {
		if (!this.filterNoneEl) return;
		this.filterNoneEl.setText(empty ? t('filter.none') : '');
		this.filterNoneEl.toggleClass('is-hidden', !empty);
	}

	/** 重画文件夹图例。数据与颜色都走回调实时取——面板在构造函数里就 build，字段注入会晚一步 */
	refreshFolders(): void {
		const host = this.folderHost;
		if (!host) return;
		host.empty();
		const hidden = new Set(this.settings.hiddenFolders);
		const list = this.cb.getFolders();
		for (const { folder, count } of list) {
			const chip = host.createDiv({ cls: 'gx-folder' });
			chip.toggleClass('is-off', hidden.has(folder));
			const dot = chip.createSpan({ cls: 'gx-folder-dot' });
			dot.style.setProperty('--gx-folder-color', this.cb.folderColorHex(folder));
			const folderLabel = folder === '' ? t('filter.rootFolder') : folder;
			chip.createSpan({ cls: 'gx-folder-name', text: folderLabel });
			chip.createSpan({ cls: 'gx-folder-count', text: String(count) });

			// 「只看」＝把其余全点灭。hover 才出，因为它是加速器不是主操作
			const solo = chip.createSpan({ cls: 'gx-folder-solo', text: t('filter.solo') });
			solo.addEventListener('click', (e) => {
				e.stopPropagation();
				const others = list.map((f) => f.folder).filter((f) => f !== folder);
				// 已经是「只看它」了 → 再点还原，避免变成死胡同
				const isSolo = others.every((f) => hidden.has(f)) && !hidden.has(folder);
				this.applyHidden(isSolo ? [] : others);
			});

			chip.addEventListener('click', () => {
				const next = new Set(hidden);
				next.has(folder) ? next.delete(folder) : next.add(folder);
				this.applyHidden([...next]);
			});
		}
		// 用 gx-hide 而非 is-hidden：.gx-sec-restore 的显隐规则是 gx-hide（既有约定，见 styles.css）
		this.filterAllBtn?.toggleClass('gx-hide', hidden.size === 0);
	}

	private applyHidden(next: string[]): void {
		this.settings.hiddenFolders = next;
		this.cb.onHiddenFolders(next);
		this.refreshFolders();
	}

	private sectionClean(group: 'look' | 'physics' | 'bloom' | 'space'): boolean {
		const p = this.activePresetObj();
		if (!p) return false;
		const s = this.settings;
		if (group === 'bloom') return this.near(s.bloom.strength, p.bloom.strength) && this.near(s.bloom.radius, p.bloom.radius) && this.near(s.bloom.threshold, p.bloom.threshold);
		if (group === 'physics') return (['repel', 'linkDistance', 'linkStrength', 'centerPull', 'flatten', 'coreGravity', 'spiral', 'cortex', 'cluster'] as const).every((k) => this.near(s.physics[k], p.physics[k]));
		if (group === 'space') return (['nebula', 'fieldStars', 'clusterClouds'] as const).every((k) => this.near(s.space[k], p.space[k])) && s.showStarfield === p.starfield;
		return this.near(s.look.nodeSize, p.look.nodeSize) && this.near(s.look.linkOpacity, p.look.linkOpacity) && this.near(s.look.linkCurve, p.look.linkCurve) && this.near(s.look.twinkle, p.look.twinkle) && s.look.nodeStyle === p.look.nodeStyle && this.near(s.look.linkFocus, p.look.linkFocus) && this.near(s.look.depth, p.look.depth) && s.look.sizeBy === p.look.sizeBy && this.near(s.look.fibres, p.look.fibres) && this.near(s.look.motion, p.look.motion);
	}

	private refreshMarkers(): void {
		const p = this.activePresetObj();
		const others = Object.keys(this.settings.lookOverrides).some((id) => id !== this.settings.activePreset);
		const changed = !!p && !sameLook(lookStateOf(this.settings), p);
		this.lookResetBtn?.toggleClass('is-hidden', !changed);
		this.looksResetBtn?.toggleClass('is-hidden', !changed && !others);
		for (const el of this.formOnly) el.toggleClass('is-hidden', this.settings.look.form === 'none');
		for (const el of this.forcesOnly) el.toggleClass('is-hidden', this.settings.look.form !== 'none');
		for (const def of SECTION_DEFS) {
			const reg = this.secBadges[def.id];
			if (!reg) continue;
			if (!p) {
				reg.badge.setText('');
				reg.badge.className = 'gx-sec-badge';
				reg.restore.toggleClass('gx-hide', true);
				continue;
			}
			const clean = this.sectionClean(def.group);
			reg.badge.setText(clean ? t('sec.setBy', { n: presetName(p) }) : t('sec.customized'));
			reg.badge.className = 'gx-sec-badge' + (clean ? '' : ' is-dirty');
			reg.restore.toggleClass('gx-hide', clean);
		}
	}

	private showPreviewMarkers(name: string): void {
		for (const def of SECTION_DEFS) {
			const reg = this.secBadges[def.id];
			if (!reg) continue;
			reg.badge.setText(t('sec.preview', { n: name }));
			reg.badge.className = 'gx-sec-badge is-preview';
			reg.restore.toggleClass('gx-hide', true);
		}
	}

	// ---------- 帮助浮层 ----------

	private toggleHelp(anchor: HTMLElement): void {
		if (this.helpEl) {
			this.helpEl.remove();
			this.helpEl = null;
			return;
		}
		const pop = anchor.createDiv({ cls: 'gx-help-pop' });
		pop.createEl('h4', { text: t('help.title') });
		const lines = pop.createDiv({ cls: 'gx-help-lines' });
		for (const key of [...helpLines(this.settings.controlScheme), 'help.dblclick'] as const) {
			lines.createDiv({ text: t(key) });
		}
		this.helpEl = pop;
	}

	// ---------- 标签 ----------

	private tagLabel(): string {
		return this.settings.showTags ? t('adv.tag.on') : t('adv.tag.off');
	}
	private tagColorLabel(): string {
		return this.settings.colorByTag ? t('tag.color.on') : t('tag.color.off');
	}
	private tagHubsLabel(): string {
		return this.settings.showTagHubs ? t('tag.hubs.on') : t('tag.hubs.off');
	}

	refreshAll(): void {
		for (const sl of this.sliders) sl.refresh();
		for (const refresh of this.refreshers) refresh();
		this.refreshTopics();
		this.buildThemeState();
		this.refreshStorage();
		this.tagBtn?.setText(this.tagLabel());
		this.refreshTags();
		if (this.themeSel) {
			this.themeSel.value = COLOR_THEMES.some((th) => th.id === this.settings.colorTheme) ? this.settings.colorTheme : '';
		}
		this.buildPresets();
		this.refreshMarkers();
	}

	/** Tier actually running (auto pick or manual) and the governor's render scale in percent. */
	setQualityStatus(tier: 'low' | 'balanced' | 'high' | 'ultra' | 'mobile', scalePct: number): void {
		if (!this.qualityStatusEl) return;
		const name = t(`q.${tier}`);
		this.qualityStatusEl.setText(scalePct < 100 ? t('quality.activeScaled', { tier: name, pct: scalePct }) : t('quality.active', { tier: name }));
	}

	setTourRunning(on: boolean): void {
		this.tourPlayBtn?.setText(on ? `■ ${t('tour.stop')}` : `▶ ${t('tour.play')}`);
	}

	/** 右边缘拖拽调宽（240–480px），松手持久化 */
	private buildResizer(cb: ControlPanelCallbacks): void {
		const grip = this.root.createDiv({ cls: 'gx-resizer' });
		grip.addEventListener('pointerdown', (e) => {
			e.preventDefault();
			grip.setPointerCapture(e.pointerId);
			const startX = e.clientX;
			const startW = this.root.getBoundingClientRect().width;
			const move = (ev: PointerEvent) => {
				const w = Math.min(Math.max(startW + (ev.clientX - startX), 240), 480);
				this.root.style.width = `${w}px`;
			};
			const up = (ev: PointerEvent) => {
				grip.releasePointerCapture(ev.pointerId);
				grip.removeEventListener('pointermove', move);
				grip.removeEventListener('pointerup', up);
				cb.onPanelWidth(this.root.getBoundingClientRect().width);
			};
			grip.addEventListener('pointermove', move);
			grip.addEventListener('pointerup', up);
		});
	}

	/** 表头语言按钮的短标签：中日韩用单字（中/日/한），其余用大写码（EN/DE/FR…） */
	private langLabel(l: Lang): string {
		return LANG_SHORT[l] ?? l.toUpperCase();
	}

	/** 语言菜单：自动 + 全部语言（原生 Menu，超出视口高度时由 Obsidian 滚动），当前偏好项打勾 */
	private openLangMenu(e: MouseEvent, cb: ControlPanelCallbacks): void {
		const menu = new Menu();
		menu.addItem((i) => i.setTitle(t('set.language.auto')).setChecked(this.settings.language === 'auto').onClick(() => cb.onLanguage('auto')));
		for (const l of LANGS) {
			menu.addItem((i) => i.setTitle(l.name).setChecked(this.settings.language === l.code).onClick(() => cb.onLanguage(l.code)));
		}
		menu.showAtMouseEvent(e);
	}

	get isOpen(): boolean {
		return !this.body.hasClass('is-hidden');
	}

	get width(): number {
		return this.root.offsetWidth;
	}

	setOpen(open: boolean): void {
		this.body.toggleClass('is-hidden', !open);
		this.collapseBtn.setText(open ? '−' : '+');
		this.collapseBtn.setAttribute('aria-expanded', String(open));
		this.root.parentElement?.toggleClass('gx-panel-open', open);
		this.cb.onPanelToggle?.(open);
	}

	/** A docked pane starts with the panel folded; back in a wide pane it opens again unless the user folded it there. */
	setDocked(docked: boolean): void {
		if (this.docked === docked) return;
		this.docked = docked;
		this.setOpen(!docked && this.wideOpen);
	}

	setPanelTheme(cls: 'gx-theme-dark' | 'gx-theme-oled' | 'gx-theme-light' | 'gx-theme-tinted'): void {
		this.root.removeClass('gx-theme-dark', 'gx-theme-oled', 'gx-theme-light', 'gx-theme-tinted');
		this.root.addClass(cls);
	}

	dispose(): void {
		this.root.remove();
		this.sliders = [];
		this.refreshers = [];
		this.secBadges = {};
	}
}
