import { CatmullRomCurve3, PerspectiveCamera, Quaternion, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CRUISE, DRAG_THRESHOLD_PX, FLY_TO } from '../constants';
import type { CruiseMode } from '../settings';
import type { ControlScheme, DragModifiers } from './controlScheme';
import { dragMode, orbitControlsMapping } from './controlScheme';
import { progress01, safeFrameSeconds } from '../timing/frameClock';
import { applyPose, entranceOf, paceOf, reelFor, REST, sampleReel, type Pose, type Reel, type Stage } from './motion';

function easeInOutCubic(t: number): number {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const WORLD_UP = new Vector3(0, 1, 0);
const IDENTITY = new Quaternion();
/** Sequence seconds per second at speed 1. */
const REEL_PACE = 0.5;
/** How fast a turned picture stands upright again once the user takes over (per second). */
const LEVEL_RATE = 4;
const BANK_MAX = 0.6; // 飞掠最大侧倾（弧度，~34°）
// 取景余量：相机竖直 FOV 恰好容下节点云球半径后，再乘该系数留出四周留白（>1 = 更远的全局视角）
const FRAMING_MARGIN = 1.12;
/** One zoom step (buttons, +/- keys): distance multiplier. */
const ZOOM_STEP = 0.8;

/** Is the focused element something the user types into (never steal focus from it)? */
function isEditable(el: Element | null): boolean {
	if (!el) return false;
	if (el.instanceOf(HTMLInputElement) || el.instanceOf(HTMLTextAreaElement) || el.instanceOf(HTMLSelectElement)) return true;
	return el.instanceOf(HTMLElement) && el.isContentEditable;
}

function prefersReducedMotion(win: Window): boolean {
	return win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

interface Tween {
	elapsedMs: number;
	durMs: number;
	fromPos: Vector3;
	toPos: Vector3;
	fromTarget: Vector3;
	toTarget: Vector3;
	onDone?: () => void;
}

/** 样条路径运动（巡游用）：相机沿 CatmullRom 曲线走，看向切线前瞻或固定点 */
interface PathTween {
	elapsedMs: number;
	durMs: number;
	curve: CatmullRomCurve3;
	lookMode: 'tangent' | 'fixed';
	fixedTarget: Vector3;
	lookAhead: number;
	bank: number;
	onDone?: () => void;
}

export interface FlyPathOptions {
	lookMode?: 'tangent' | 'fixed';
	target?: Vector3;
	lookAhead?: number;
	/** 0=不侧倾；>0 飞掠随转弯压路侧倾（0..1） */
	bank?: number;
	onDone?: () => void;
}

export interface CameraHooks {
	/** F 键：飞向当前选中（无选中则忽略） */
	onFlyToSelected: () => void;
	/** R 键：回总览 */
	onResetView: () => void;
}

const FLY_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e']);

/**
 * 镜头导演：三层交互自由度（G1 反馈「像 FPS / Google Earth 一样移动」）
 * - 轨道基底（Mindscape）：方案见 controlScheme.ts——'graph' 左键平移 / 右键·Alt·Shift 环绕；
 *   'orbit' 左键环绕 / 右键·修饰键 平移。滚轮朝光标缩放，修饰键逐次移动实时读取。
 * - FPS 飞行：WASD 前后左右 + Q/E 升降，速度随离目标距离自适应，Shift ×3
 * - 编排：点击/搜索飞行 tween、闲置巡航（双不可通约周期）、F 飞向选中、R 回总览
 * 按键只在画布聚焦时生效（tabindex），不抢 Obsidian 全局快捷键。
 */
export class CameraDirector {
	cruiseEnabled = true;
	/** 巡航角速度倍率（面板「巡航速度」滑杆） */
	cruiseSpeed = 1;
	/** Rotation axis / direction mode for auto-orbit (zero extra draw calls or allocations). */
	cruiseMode: CruiseMode = 'horizontal';
	/** Which look's own sequence 'cinema' plays, and the axis 'spin' turns around. */
	motionLook = 'minimal';
	readonly motionAxis = new Vector3(0, 1, 0);
	/** Turn of the picture right now: a sky that takes it over stands still behind it. */
	readonly pictureTurn = new Quaternion();
	private stage: Stage = { offset: new Vector3(), axis: this.motionAxis, radius: 1 };
	private stageTarget = new Vector3();
	private stageShift = new Vector3();
	private pose: Pose = { ...REST };
	private reel: Reel | null = null;
	/** Optional dynamic pivot resolver for auto-orbit (zero allocations; writes into `out`). */
	resolvePivot: ((out: Vector3) => boolean) | null = null;
	/** 巡游进行中：即便用户关了巡航，也强制环绕（每腿飞达后有明显运动） */
	tourActive = false;
	/** Set by the view (setting + operating system); null = ask the operating system. */
	reducedMotion: boolean | null = null;
	/** 初始/回总览取景仰角（度）：盘类预设俯视看臂（~50°），默认 18° */
	private framingElevDeg = 18;
	private framingSide = 0.35;
	private framingTurnDeg = 0;
	private framingZoom = 1;
	/** A look with a front: the rotation swings this far to either side (radians) instead of going around. 0 = full turns. */
	private swing = 0;
	/** The mouse button is held in a drag: the view belongs to the user, however long it takes. */
	private held = false;

	private controls: OrbitControls;
	private tween: Tween | null = null;
	private path: PathTween | null = null;
	private pathPos = new Vector3();
	private pathTan = new Vector3();
	private pathTan2 = new Vector3();
	private pathRight = new Vector3();
	private pathUp = new Vector3();
	private idleMs = 0;
	/** Seconds of quiet before the camera takes over again (Infinity = never). */
	resumeDelayMs: number = CRUISE.resumeDelayMs;
	/** The user moved the view: before turning again it first glides back to its centre. Returns true when it starts a flight. */
	onResume: (() => boolean) | null = null;
	private disturbed = false;
	private cruising = false;
	private asleepSince: number | null = null;
	private cruiseAnchor: Spherical | null = null;
	private cruiseAnchorStorage = new Spherical();
	private cruiseBasisA = new Vector3();
	private cruiseBasisB = new Vector3();
	private cruiseT = 0;
	private cruiseDir = 1;
	private pendingDensityDir: Vector3 | null = null;
	private pressed = new Set<string>();
	private shiftHeld = false;
	private scheme: ControlScheme = 'graph';
	private mods: DragModifiers = { shift: false, alt: false, ctrl: false, meta: false };
	/** Auto-orbit after a click was requested (focusOrbit setting); cleared by any input. */
	private focusOrbitActive = false;
	private tmpOffset = new Vector3();
	private tmpSph = new Spherical();
	private tmpDir = new Vector3();
	private tmpRight = new Vector3();
	private tmpMove = new Vector3();
	private tmpPivot = new Vector3();
	private disposeFns: (() => void)[] = [];

	constructor(
		private camera: PerspectiveCamera,
		private dom: HTMLElement,
		private hooks: CameraHooks,
	) {
		this.controls = new OrbitControls(camera, dom);
		this.controls.enableDamping = true;
		this.controls.dampingFactor = 0.08;
		this.controls.zoomToCursor = true; // 滚轮朝光标缩放（倍率式，天然随距离缩放速度）
		this.controls.zoomSpeed = 1.2;
		this.controls.keyPanSpeed = 24;
		this.controls.listenToKeyEvents(dom); // 方向键平移（Shift+方向键环绕），仅画布聚焦时
		dom.tabIndex = 0; // 画布可聚焦 → 键盘飞行不影响 Obsidian 其他快捷键
		dom.addClass('ms-canvas');
		this.setControlScheme('graph');
		this.bindPointer();
		this.bindKeys();
	}

	/** Switch the control scheme live (settings tab). */
	setControlScheme(scheme: ControlScheme): void {
		this.scheme = scheme;
		const m = orbitControlsMapping(scheme);
		this.controls.mouseButtons = { ...m.mouseButtons };
		this.controls.touches = { ...m.touches };
	}

	get controlScheme(): ControlScheme {
		return this.scheme;
	}

	/** Sane zoom limits derived from the graph radius (never inside a node, never lost in space). */
	setDistanceLimits(fitRadius: number): void {
		const r = Math.max(fitRadius, 1);
		this.stage.radius = r;
		this.controls.minDistance = Math.min(Math.max(r * 0.02, 1), 20);
		this.controls.maxDistance = Math.max(r * 12, 400);
	}

	/** One zoom step toward (+1) or away from (-1) the orbit target, smoothly. */
	zoomStep(direction: 1 | -1): void {
		this.markInput();
		const offset = this.camera.position.clone().sub(this.controls.target);
		const len = offset.length();
		if (len < 1e-6) return;
		const next = Math.min(Math.max(len * (direction > 0 ? ZOOM_STEP : 1 / ZOOM_STEP), this.controls.minDistance), this.controls.maxDistance);
		offset.multiplyScalar(next / len);
		this.startTween(this.controls.target.clone().add(offset), this.controls.target.clone(), 220);
	}

	get target(): Vector3 {
		return this.controls.target;
	}

	private markInput(): void {
		this.pause();
		this.disturbed = true;
		this.tween = null; // 任何输入打断飞行（停在当前位置，不跳变）
		this.path = null; // 任何输入也打断巡游路径
		this.entrance = null;
		this.focusOrbitActive = false;
	}

	/** A click or another sign of attention: stop turning and start counting the quiet time again. */
	pause(): void {
		this.idleMs = 0;
		if (this.reel && this.cruiseAnchor) this.disturbed = true; // stopped in the middle of a shot: glide back before the next one
		this.cruiseAnchor = null;
		this.asleepSince = null;
	}

	/** Slow idle rotation is what moves the camera right now (its frame rate may be capped). */
	get isCruising(): boolean {
		return this.cruising;
	}

	/** Milliseconds until the camera takes over again; 0 = nothing is pending, Infinity = it never will. */
	get waitMs(): number {
		if (!this.drifting || this.path || this.tween || this.entrance || this.pressed.size > 0) return 0;
		return Math.max(this.quietDelay - this.idleMs, 0);
	}

	/** The frame loop stops drawing while the camera only waits; the time asleep still counts as quiet time. */
	noteSleep(at: number): void {
		this.asleepSince = at;
	}

	noteWake(at: number): void {
		if (this.asleepSince !== null) this.idleMs += Math.max(at - this.asleepSince, 0);
		this.asleepSince = null;
	}

	/**
	 * The director will move the camera on its own (render on demand must keep frames coming):
	 * a tween or path, held fly keys, or cruise / tour / focus orbit (running or waiting to resume).
	 */
	/** The camera moves on its own. Reduced motion keeps only the tour, which the user starts explicitly. */
	/** Circling a clicked note or a tour is asked for on its own: "never return" does not stop it. */
	private get quietDelay(): number {
		return this.focusOrbitActive || this.tourActive ? Math.min(this.resumeDelayMs, CRUISE.resumeDelayMs) : this.resumeDelayMs;
	}

	private get drifting(): boolean {
		return this.tourActive || (this.reducedMotion !== true && (this.cruiseEnabled || this.focusOrbitActive));
	}

	/** Nobody has moved the camera since it was framed. */
	get untouched(): boolean {
		return !this.disturbed && this.pressed.size === 0;
	}

	get animating(): boolean {
		return this.entrance !== null || this.path !== null || this.tween !== null || this.pressed.size > 0 || (this.drifting && this.idleMs >= this.quietDelay);
	}

	/** 是否正在跑一段巡游路径（TourDirector 据此决定何时发下一腿） */
	get onPath(): boolean {
		return this.path !== null;
	}

	/**
	 * 沿样条路径飞行（巡游基元）。waypoints ≥2；lookMode='tangent' 看向前方（飞掠），
	 * 'fixed' 看向固定点。零每帧分配：曲线一次性构建，每帧只采样进预分配 Vector3。
	 */
	flyPath(waypoints: Vector3[], durMs: number, opts: FlyPathOptions = {}): void {
		// 清洗控制点：剔除非有限点（NaN 位置）与相邻重合点。二者都会让 CatmullRom 的
		// 弧长映射产出 NaN → getPoint 索引到 undefined 控制点 → 在 update 里抛错并冻结整个渲染循环。
		const pts: Vector3[] = [];
		for (const w of waypoints) {
			if (!Number.isFinite(w.x) || !Number.isFinite(w.y) || !Number.isFinite(w.z)) continue;
			const last = pts[pts.length - 1];
			if (last && last.distanceToSquared(w) < 1e-4) continue;
			pts.push(w.clone());
		}
		if (pts.length < 2) return;
		// 用 uniform（'catmullrom'）而非默认 'centripetal'：后者按点距开方，控制点异常时更脆。
		const curve = new CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
		this.path = {
			elapsedMs: 0,
			durMs: Math.max(1, durMs),
			curve,
			lookMode: opts.lookMode ?? 'tangent',
			fixedTarget: (opts.target ?? new Vector3()).clone(),
			lookAhead: opts.lookAhead ?? 60,
			bank: opts.bank ?? 0,
		};
		if (opts.onDone) this.path.onDone = opts.onDone;
		this.tween = null;
		this.cruiseAnchor = null;
	}

	/** Clear the cached orbit anchor so the next cruise frame re-anchors around the current pivot. */
	resetCruiseAnchor(): void {
		this.cruiseAnchor = null;
	}

	/** 外部（如渲染循环兜底）安全清除进行中的路径/补间，恢复水平地平线；不触发 onDone。 */
	cancelMotion(): void {
		this.path = null;
		this.entrance = null;
		this.tween = null;
		this.camera.up.set(0, 1, 0);
	}

	private bindPointer(): void {
		// 只有「真正拖动 / 缩放」才打断环绕——纯点击（选点）不该停巡航。
		// 鼠标左/右键拖动由这里按当前修饰键逐次决定（平移/环绕），中键与触摸交给 OrbitControls。
		let downX = 0;
		let downY = 0;
		let dragging = false;
		let drag: { pointerId: number; button: number; lastX: number; lastY: number } | null = null;
		const readMods = (e: MouseEvent | KeyboardEvent) => {
			this.mods = { shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey };
		};
		const applyDrag = (dx: number, dy: number, button: number) => {
			const mode = dragMode(this.scheme, button, this.mods);
			if (mode === 'orbit') {
				const h = Math.max(this.dom.clientHeight, 1);
				this.controls.rotateLeft((2 * Math.PI * dx) / h);
				this.controls.rotateUp((2 * Math.PI * dy) / h);
			} else if (mode === 'pan') {
				this.controls.pan(dx, dy);
			}
		};
		const onDown = (e: PointerEvent) => {
			if (!e.isTrusted) return;
			this.dom.focus({ preventScroll: true });
			readMods(e);
			downX = e.clientX;
			downY = e.clientY;
			dragging = false;
			drag = e.pointerType !== 'touch' && (e.button === 0 || e.button === 2)
				? { pointerId: e.pointerId, button: e.button, lastX: e.clientX, lastY: e.clientY }
				: null;
			// 注意：此处不 markInput——等移动超阈值才算拖动
		};
		const onMove = (e: PointerEvent) => {
			readMods(e); // 修饰键实时读取：拖动中按下/松开 Shift 立即切换平移/环绕
			if (e.buttons === 0) {
				this.held = false; // released where no event reached us
				return; // 未按住不算拖动
			}
			if (!dragging && Math.hypot(e.clientX - downX, e.clientY - downY) > DRAG_THRESHOLD_PX) {
				dragging = true;
				this.held = true;
				this.markInput(); // 拖动确立 → 接管相机、停环绕（OrbitControls 每帧读当前机位，无跳变）
				this.dom.addClass('is-dragging');
			}
			if (!drag || drag.pointerId !== e.pointerId || !dragging) return;
			applyDrag(e.clientX - drag.lastX, e.clientY - drag.lastY, drag.button);
			drag.lastX = e.clientX;
			drag.lastY = e.clientY;
		};
		const onUp = (e: PointerEvent) => {
			if (drag && drag.pointerId !== e.pointerId) return;
			drag = null;
			this.held = false;
			this.dom.removeClass('is-dragging');
		};
		const onEnter = () => {
			const doc = this.dom.ownerDocument;
			if (doc.activeElement !== this.dom && !isEditable(doc.activeElement)) this.dom.focus({ preventScroll: true });
		};
		const onWheel = () => this.markInput(); // 缩放是明确操作，直接打断
		const onTouchMove = () => this.markInput(); // 触摸：拖动/捏合才打断（点按不触发 touchmove）
		this.dom.addEventListener('pointerdown', onDown, { capture: true });
		this.dom.addEventListener('pointermove', onMove);
		this.dom.addEventListener('pointerup', onUp);
		this.dom.addEventListener('pointercancel', onUp);
		this.dom.addEventListener('pointerenter', onEnter);
		this.dom.addEventListener('wheel', onWheel, { passive: true });
		this.dom.addEventListener('touchmove', onTouchMove, { passive: true });
		this.disposeFns.push(() => {
			this.dom.removeEventListener('pointerdown', onDown, { capture: true });
			this.dom.removeEventListener('pointermove', onMove);
			this.dom.removeEventListener('pointerup', onUp);
			this.dom.removeEventListener('pointercancel', onUp);
			this.dom.removeEventListener('pointerenter', onEnter);
			this.dom.removeEventListener('wheel', onWheel);
			this.dom.removeEventListener('touchmove', onTouchMove);
		});
	}

	private bindKeys(): void {
		const onKeyDown = (e: KeyboardEvent) => {
			const k = e.key.toLowerCase();
			this.shiftHeld = e.shiftKey;
			this.mods = { shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey };
			if (e.ctrlKey || e.metaKey) return; // 不抢 Obsidian 的 Ctrl/⌘ 组合键
			if (k === '+' || k === '=' || k === '-' || k === '_') {
				this.zoomStep(k === '-' || k === '_' ? -1 : 1);
				e.preventDefault();
			} else if (k.startsWith('arrow')) {
				this.markInput(); // 方向键由 OrbitControls 平移/环绕；这里只负责打断巡航
			} else if (FLY_KEYS.has(k)) {
				this.pressed.add(k);
				this.markInput();
				e.preventDefault();
				e.stopPropagation();
			} else if (k === 'f') {
				this.hooks.onFlyToSelected();
				e.preventDefault();
			} else if (k === 'r') {
				this.hooks.onResetView();
				e.preventDefault();
			}
		};
		const onKeyUp = (e: KeyboardEvent) => {
			this.shiftHeld = e.shiftKey;
			this.mods = { shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey };
			this.pressed.delete(e.key.toLowerCase());
		};
		const onBlur = () => {
			this.pressed.clear();
			this.mods = { shift: false, alt: false, ctrl: false, meta: false };
		};
		this.dom.addEventListener('keydown', onKeyDown);
		this.dom.addEventListener('keyup', onKeyUp);
		this.dom.addEventListener('blur', onBlur);
		this.disposeFns.push(() => {
			this.dom.removeEventListener('keydown', onKeyDown);
			this.dom.removeEventListener('keyup', onKeyUp);
			this.dom.removeEventListener('blur', onBlur);
		});
	}

	/** WASD/QE：相机与轨道目标同步平移，飞完仍可正常环绕 */
	private applyFly(deltaS: number): boolean {
		if (this.pressed.size === 0) return false;
		const dist = this.camera.position.distanceTo(this.controls.target);
		const speed = Math.min(Math.max(dist * 0.8, 10), 600) * (this.shiftHeld ? 3 : 1);
		const fwd = this.camera.getWorldDirection(this.tmpDir);
		this.tmpRight.crossVectors(fwd, this.camera.up).normalize();
		const move = this.tmpMove.set(0, 0, 0);
		if (this.pressed.has('w')) move.add(fwd);
		if (this.pressed.has('s')) move.sub(fwd);
		if (this.pressed.has('d')) move.add(this.tmpRight);
		if (this.pressed.has('a')) move.sub(this.tmpRight);
		if (this.pressed.has('e')) move.y += 1;
		if (this.pressed.has('q')) move.y -= 1;
		if (move.lengthSq() < 1e-8) return false;
		move.normalize().multiplyScalar(speed * deltaS);
		this.camera.position.add(move);
		this.controls.target.add(move);
		this.idleMs = 0;
		return true;
	}

	/** 初始机位：绕节点云实际质心 center、按实际半径 fitRadius 取全局视角 */
	/** Share of the pane width the panel and the buttons leave free. */
	visibleShare = 1;

	private entrance: { from: Pose; elapsedMs: number; durMs: number; onDone?: () => void } | null = null;

	/** Opening shot of a look: from its own starting point to the framing, in one breath. Any input ends it. */
	playEntrance(look: string, center: Vector3, fitRadius: number, seconds: number, onDone?: () => void): void {
		if (this.reducedMotion ?? prefersReducedMotion(this.dom.ownerDocument.defaultView ?? activeWindow)) return this.resetView(center, fitRadius, onDone);
		this.tween = null;
		this.path = null;
		this.cruiseAnchor = null;
		this.reel = null;
		this.stage.offset.copy(this.framingPosition(center, fitRadius)).sub(center);
		this.stage.radius = Math.max(fitRadius, 1);
		this.stageTarget.copy(center);
		this.entrance = { from: entranceOf(look), elapsedMs: 0, durMs: seconds * 1000 };
		if (onDone) this.entrance.onDone = onDone;
	}

	private stepEntrance(frameMs: number): void {
		const e = this.entrance!;
		e.elapsedMs += frameMs;
		const t = progress01(e.elapsedMs, e.durMs);
		const k = 1 - Math.pow(1 - easeInOutCubic(t), 1.5);
		for (const c of Object.keys(REST) as (keyof Pose)[]) this.pose[c] = e.from[c] + (REST[c] - e.from[c]) * k;
		applyPose(this.stage, this.pose, this.tmpOffset, this.camera.up, this.stageShift);
		this.pictureTurn.setFromAxisAngle(this.motionAxis, this.pose.spin);
		this.controls.target.copy(this.stageTarget).add(this.stageShift);
		this.camera.position.copy(this.controls.target).add(this.tmpOffset);
		this.camera.lookAt(this.controls.target);
		if (t < 1) return;
		this.entrance = null;
		this.idleMs = 0;
		e.onDone?.();
	}

	setInitialFraming(center: Vector3, fitRadius: number): void {
		this.camera.position.copy(this.framingPosition(center, fitRadius));
		this.controls.target.copy(center);
		this.controls.update();
	}

	/** 盘类预设俯视看臂：设更高仰角（applyStylePreset / 启动时按预设设置） */
	setFramingElev(deg: number, side = 0.35, turnDeg = 0, swingDeg = 0, zoom = 1): void {
		this.framingZoom = zoom;
		this.framingElevDeg = deg;
		this.framingSide = side;
		this.framingTurnDeg = turnDeg;
		const swing = (swingDeg * Math.PI) / 180;
		if (swing !== this.swing) this.cruiseAnchor = null;
		this.swing = swing;
	}

	/**
	 * 取景机位：绕质心 center，按相机竖直 FOV 恰好容下半径 fitRadius 的球（× 余量）算距离——
	 * 真正的全局视角，随不同 vault 规模/预设铺展自适应（取代旧的「种子半径 ×3」固定倍率+盯原点）。
	 */
	private framingPosition(center: Vector3, fitRadius: number): Vector3 {
		const half = (this.camera.fov * Math.PI) / 360;
		// a narrow or partly covered pane is limited by its width, not its height
		const tight = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect * this.visibleShare));
		const dist = (Math.max(fitRadius, 1) / Math.sin(tight)) * (FRAMING_MARGIN / this.framingZoom);
		const elev = (this.framingElevDeg * Math.PI) / 180;
		// 视线方向：仰角 + 轻微 z 偏移取 3/4 视角看出深度；单位化后乘距离，再落到质心上
		return new Vector3(Math.cos(elev), Math.sin(elev), this.framingSide).normalize().applyAxisAngle(WORLD_UP, (this.framingTurnDeg * Math.PI) / 180).multiplyScalar(dist).add(center);
	}

	/** R/回中心：平滑回总览（绕质心 center，居中不偏） */
	resetView(center: Vector3, fitRadius: number, onDone?: () => void): void {
		this.startTween(this.framingPosition(center, fitRadius), center.clone(), 1200, onDone);
	}

	/**
	 * 飞达节点后立即开始环绕（不等闲置 10s），且旋转方向优先扫过邻居密集的一侧
	 * （G2 反馈：5 条链接 4 条朝南 → 先划过南方）。
	 */
	beginFocusOrbit(densityDir: Vector3 | null, force = false): void {
		this.pendingDensityDir = densityDir;
		this.cruiseAnchor = null;
		if (force) this.focusOrbitActive = true; // focusOrbit setting: orbit this node even with cruise off
		this.idleMs = (Number.isFinite(this.quietDelay) ? this.quietDelay : 0) + 1;
		this.disturbed = false;
	}

	flyTo(nodePos: Vector3, nodeRadius: number, onDone?: () => void): void {
		this.disturbed = true;
		const dist = Math.min(Math.max(nodeRadius * FLY_TO.distancePerRadius, FLY_TO.minDistance), FLY_TO.maxDistance);
		// 保持当前视角方向但偏转 15° 方位角——到达时不正对节点，邻域可见
		const dir = this.camera.position.clone().sub(nodePos);
		if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
		this.tmpSph.setFromVector3(dir);
		this.tmpSph.theta += FLY_TO.azimuthOffsetRad;
		this.tmpSph.radius = dist;
		const toPos = nodePos.clone().add(new Vector3().setFromSpherical(this.tmpSph));
		const travel = this.camera.position.distanceTo(toPos);
		const durMs = Math.min(Math.max(FLY_TO.minMs + FLY_TO.msPerWorldUnit * travel, FLY_TO.minMs), FLY_TO.maxMs);
		this.startTween(toPos, nodePos.clone(), durMs, onDone);
	}

	private startTween(toPos: Vector3, toTarget: Vector3, durMs: number, onDone?: () => void): void {
		this.entrance = null;
		const win = this.dom.ownerDocument.defaultView ?? activeWindow;
		this.tween = {
			elapsedMs: 0,
			durMs: (this.reducedMotion ?? prefersReducedMotion(win)) ? 1 : durMs,
			fromPos: this.camera.position.clone(),
			toPos,
			fromTarget: this.controls.target.clone(),
			toTarget,
		};
		if (onDone) this.tween.onDone = onDone;
	}

	/** 每帧驱动；返回当前是否处于巡航中（HUD 显示用） */
	update(now: number, animationDeltaS: number, motionDeltaS = animationDeltaS): boolean {
		// 相机运动只累计帧间隔，不使用 rAF 的绝对时间戳。弹出窗口可有不同的
		// performance.timeOrigin；绝对时间混用会产生负进度并把相机外插到远处（#14）。
		void now;
		const turned = this.cruising && this.reel !== null;
		this.cruising = false;
		const frameS = safeFrameSeconds(animationDeltaS);
		const motionFrameS = safeFrameSeconds(motionDeltaS);
		const frameMs = frameS * 1000;
		if (this.entrance) {
			this.stepEntrance(frameMs);
			return false;
		}
		if (this.path) {
			const pt = this.path;
			pt.elapsedMs += frameMs;
			const t = progress01(pt.elapsedMs, pt.durMs);
			const u = easeInOutCubic(t);
			// 曲线采样兜底：即便清洗后仍触发 three.js 边界异常，也绝不让它冒泡冻结整个渲染循环——
			// 就地放弃这段路径、把地平线交回 OrbitControls。
			try {
				pt.curve.getPointAt(u, this.pathPos); // 弧长参数化 → 匀速
			} catch {
				this.camera.up.set(0, 1, 0);
				this.path = null;
				pt.onDone?.();
				this.idleMs = 0;
				return false;
			}
			if (!Number.isFinite(this.pathPos.x) || !Number.isFinite(this.pathPos.y) || !Number.isFinite(this.pathPos.z)) {
				this.camera.up.set(0, 1, 0);
				this.path = null;
				pt.onDone?.();
				this.idleMs = 0;
				return false;
			}
			this.camera.position.copy(this.pathPos);
			if (pt.lookMode === 'tangent') {
				pt.curve.getTangentAt(u, this.pathTan);
				this.controls.target.copy(this.pathPos).addScaledVector(this.pathTan, pt.lookAhead);
				// 压路侧倾：按前方切线的水平转向量把 up 绕视线方向 roll 进弯里
				if (pt.bank > 0 && t < 0.999) {
					pt.curve.getTangentAt(Math.min(u + 0.02, 1), this.pathTan2);
					this.pathRight.crossVectors(this.pathTan, WORLD_UP).normalize();
					const turn = this.pathTan2.dot(this.pathRight); // >0 右转
					const roll = Math.max(Math.min(-turn * pt.bank * 6, BANK_MAX), -BANK_MAX);
					this.pathUp.copy(this.pathTan).normalize(); // 视线方向作 roll 轴（复用 scratch）
					this.camera.up.copy(WORLD_UP).applyAxisAngle(this.pathUp, roll).normalize();
				} else {
					this.camera.up.set(0, 1, 0);
				}
			} else {
				this.controls.target.copy(pt.fixedTarget);
				this.camera.up.set(0, 1, 0);
			}
			this.controls.update();
			if (t >= 1) {
				this.camera.up.set(0, 1, 0); // 交回 OrbitControls 前重置地平线
				this.path = null;
				pt.onDone?.();
				this.idleMs = 0; // 到达后等满闲置时长再起巡航
			}
			return false;
		}

		if (!turned || this.tween) this.level(frameS);

		if (this.tween) {
			const tw = this.tween;
			tw.elapsedMs += frameMs;
			const t = progress01(tw.elapsedMs, tw.durMs);
			const k = easeInOutCubic(t);
			this.camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
			this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
			this.controls.update();
			if (t >= 1) {
				this.tween = null;
				this.idleMs = 0; // 到达后等满闲置时长再起巡航
				tw.onDone?.(); // may start the orbit at once (beginFocusOrbit)
			}
			return false;
		}

		const flying = this.applyFly(motionFrameS);

		if (this.held) this.idleMs = 0;
		else if (!flying) this.idleMs += frameMs;
		if (!flying && this.drifting && this.idleMs > this.quietDelay) {
			if (this.disturbed && !this.tourActive) {
				this.disturbed = false;
				if (this.onResume?.()) return false;
			}
			this.cruising = true;
			// 0→满速渐起，无顿挫
			const ramp = Math.min(Math.max((this.idleMs - this.quietDelay) / CRUISE.rampUpMs, 0), 1);
			const reel = this.focusOrbitActive && this.cruiseMode === 'cinema' ? null : reelFor(this.cruiseMode, this.motionLook);
			if (reel !== this.reel) this.cruiseAnchor = null;
			this.reel = reel;
			const centre = reel && this.cruiseAnchor ? this.stageTarget : this.controls.target;
			if (this.resolvePivot?.(this.tmpPivot)) {
				const k = Math.min(1, 1 - Math.exp(-Math.max(frameS, 0.001) * 5));
				centre.lerp(this.tmpPivot, k);
			}
			if (!this.cruiseAnchor) {
				this.tmpOffset.copy(this.camera.position).sub(this.controls.target);
				this.cruiseAnchor = this.cruiseAnchorStorage.setFromVector3(this.tmpOffset);
				this.stage.offset.copy(this.tmpOffset);
				this.stageTarget.copy(this.controls.target);
				this.cruiseT = 0;
				this.cruiseDir = 1;
				// 邻居密集方向 → 选择能更早扫过该侧的旋转方向
				if (this.pendingDensityDir && this.pendingDensityDir.lengthSq() > 1e-6) {
					const densityTheta = this.tmpSph.setFromVector3(this.pendingDensityDir).theta;
					let delta = densityTheta - this.cruiseAnchor.theta;
					while (delta > Math.PI) delta -= 2 * Math.PI;
					while (delta < -Math.PI) delta += 2 * Math.PI;
					this.cruiseDir = delta >= 0 ? 1 : -1;
				}
				this.pendingDensityDir = null;
				// Build tilted orthonormal basis once per anchor for diagonal orbit (zero pole flips).
				const r0 = Math.max(this.cruiseAnchor.radius, 1e-4);
				this.cruiseBasisA.copy(this.tmpOffset).divideScalar(r0);
				// Tilted axis ~40° off Y so the diagonal orbit sweeps smoothly across both azimuth and pitch.
				this.tmpDir.set(0.6428, 0.7660, 0).normalize();
				this.cruiseBasisB.crossVectors(this.tmpDir, this.cruiseBasisA);
				if (this.cruiseBasisB.lengthSq() < 1e-6) {
					this.tmpDir.set(0, 0.7660, 0.6428).normalize();
					this.cruiseBasisB.crossVectors(this.tmpDir, this.cruiseBasisA);
				}
				this.cruiseBasisB.normalize();
			}
			this.cruiseT += frameS * ramp;
			const t = this.cruiseT;
			const a = this.cruiseAnchor;
			if (reel) {
				applyPose(this.stage, sampleReel(reel, t * this.cruiseSpeed * REEL_PACE * paceOf(this.motionLook), this.pose), this.tmpOffset, this.camera.up, this.stageShift);
				this.pictureTurn.setFromAxisAngle(this.motionAxis, this.pose.spin);
				this.controls.target.copy(this.stageTarget).add(this.stageShift);
				this.camera.position.copy(this.controls.target).add(this.tmpOffset);
				this.camera.lookAt(this.controls.target);
				return true;
			}
			const w = CRUISE.angularSpeed * this.cruiseSpeed;
			const breath = 1 + CRUISE.radiusBreath * Math.sin((2 * Math.PI * t) / CRUISE.radiusPeriodS);
			const radius = a.radius * breath;
			const mode = this.cruiseMode;

			if (this.swing > 0 && !this.focusOrbitActive && (mode === 'horizontal' || mode === 'horizontal-rev')) {
				// slow pendulum around the front of the picture, a little up and down with it
				const k = w * t * 0.55;
				this.tmpSph.radius = radius;
				this.tmpSph.theta = a.theta + this.cruiseDir * this.swing * Math.sin(k);
				this.tmpSph.phi = Math.min(Math.max(a.phi + this.swing * 0.35 * Math.sin(k * 0.61), 0.2), Math.PI - 0.2);
				this.camera.position.setFromSpherical(this.tmpSph).add(this.controls.target);
			} else if (mode === 'diagonal') {
				const angle = w * t;
				const ca = Math.cos(angle);
				const sa = Math.sin(angle);
				// Keep camera clear of exact zenith/nadir so lookAt(WORLD_UP) never flips.
				this.tmpOffset
					.set(0, 0, 0)
					.addScaledVector(this.cruiseBasisA, ca * radius)
					.addScaledVector(this.cruiseBasisB, sa * radius);
				const horiz = Math.hypot(this.tmpOffset.x, this.tmpOffset.z);
				const minH = radius * 0.14;
				if (horiz < minH) {
					const s = horiz > 1e-6 ? minH / horiz : 1;
					if (horiz > 1e-6) {
						this.tmpOffset.x *= s;
						this.tmpOffset.z *= s;
					} else {
						this.tmpOffset.x = minH;
					}
					this.tmpOffset.y = Math.sign(this.tmpOffset.y || 1) * Math.sqrt(Math.max(radius * radius - minH * minH, 0));
				}
				this.camera.position.copy(this.tmpOffset).add(this.controls.target);
			} else if (mode === 'vertical') {
				// Smooth top-to-bottom sweep without crossing the gimbal poles.
				const phiMin = 0.2;
				const phiMax = Math.PI - 0.2;
				const mid = (phiMin + phiMax) * 0.5;
				const amp = (phiMax - phiMin) * 0.5;
				const phase = Math.asin(Math.max(-1, Math.min(1, (a.phi - mid) / amp))) + w * t * 1.15;
				this.tmpSph.radius = radius;
				this.tmpSph.theta = a.theta + 0.08 * (Math.sin(phase * 0.5) - Math.sin((phase - w * t * 1.15) * 0.5));
				this.tmpSph.phi = mid + amp * Math.sin(phase);
				this.camera.position.setFromSpherical(this.tmpSph).add(this.controls.target);
			} else if (mode === 'auto') {
				// Multi-axis continuous drift: incommensurable periods smoothly vary both axis and direction.
				const drift = Math.sin(0.09 * w * t + 0.4) * 1.45 + 0.65 * Math.cos(0.037 * w * t) - (Math.sin(0.4) * 1.45 + 0.65); // 0 at t = 0: no jump when it takes over
				const thetaPhase = w * t * 0.8 + 0.9 * Math.sin(0.18 * w * t);
				const phiBase = Math.PI * 0.5;
				const phiStartOffset = Math.max(-1.05, Math.min(1.05, a.phi - phiBase));
				const phi = Math.min(
					Math.max(phiBase + 1.05 * Math.sin(w * t * 0.62 + Math.asin(phiStartOffset / 1.05)) + 0.18 * Math.sin(0.23 * w * t), 0.24),
					Math.PI - 0.24,
				);
				this.tmpSph.radius = radius;
				this.tmpSph.theta = a.theta + this.cruiseDir * (thetaPhase + 0.45 * drift);
				this.tmpSph.phi = phi;
				this.camera.position.setFromSpherical(this.tmpSph).add(this.controls.target);
			} else {
				const dir = mode === 'horizontal-rev' ? -1 : this.cruiseDir;
				const elev = ((CRUISE.elevationDeg * Math.PI) / 180) * Math.sin((2 * Math.PI * t) / CRUISE.elevationPeriodS);
				this.tmpSph.radius = radius;
				this.tmpSph.theta = a.theta + dir * w * t;
				this.tmpSph.phi = Math.min(Math.max(a.phi + elev, 0.05), Math.PI - 0.05);
				this.camera.position.setFromSpherical(this.tmpSph).add(this.controls.target);
			}
			this.camera.lookAt(this.controls.target);
			return true;
		}

		this.controls.update();
		return false;
	}

	/** The horizon comes back softly after a turned or tilted shot. */
	private level(dt: number): void {
		const up = this.camera.up;
		if (up.y > 0.99999) {
			if (up.y !== 1) up.copy(WORLD_UP);
			this.pictureTurn.identity();
			return;
		}
		const k = 1 - Math.exp(-LEVEL_RATE * dt);
		this.pictureTurn.slerp(IDENTITY, k);
		// both ups as seen by the camera: roll by a part of the angle between them, whichever way is shorter
		const view = this.tmpDir.copy(this.controls.target).sub(this.camera.position).normalize();
		const flat = this.tmpMove.copy(WORLD_UP).addScaledVector(view, -view.y);
		const now = this.tmpRight.copy(up).addScaledVector(view, -up.dot(view));
		if (flat.lengthSq() < 1e-6 || now.lengthSq() < 1e-6) {
			up.copy(WORLD_UP);
			return;
		}
		flat.normalize();
		now.normalize();
		const angle = Math.atan2(this.tmpPivot.crossVectors(now, flat).dot(view), now.dot(flat));
		if (Math.abs(angle) < 0.002) up.copy(WORLD_UP);
		else up.copy(now).applyAxisAngle(view, angle * k);
	}

	dispose(): void {
		this.tween = null;
		this.pressed.clear();
		for (const fn of this.disposeFns) fn();
		this.disposeFns = [];
		this.controls.dispose();
	}
}
