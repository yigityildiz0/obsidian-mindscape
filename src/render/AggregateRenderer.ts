import {
	ACESFilmicToneMapping,
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Fog,
	Group,
	HalfFloatType,
	LineBasicMaterial,
	LineDashedMaterial,
	LineSegments,
	NoToneMapping,
	PerspectiveCamera,
	Points,
	PointsMaterial,
	Scene,
	ShaderMaterial,
	Vector2,
	Vector3,
	Quaternion,
	WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import type { Object3D } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphData } from '../types';
import type { NodeStyle, SpaceSettings } from '../settings';
import { PinHalo } from './PinHalo';
import { BLOOM_DEFAULTS, NODE_BASE_RADIUS, NODE_MAX_RADIUS, STARFIELD_ROTATION_RAD_PER_S } from '../constants';
import {
	NODE_FRAGMENT_SHADER,
	NODE_VERTEX_SHADER,
	patchRevealLineShader,
} from './shaders';
import { NEUTRAL } from './palette';
import type { NodeColorFn } from './palette';
import { buildFieldStars, buildStarfield, createStarDiscTexture, disposeStarfield, fieldStarSize, Twinkler } from './starfield';
import { FormLayer, type FormPalette } from './FormLayer';
import { threadNote } from '../layout/clusters';
import { alongPath, lengths, routeBetween } from '../layout/forms/routes';
import type { GraphDisplayTransform } from './graphTransform';
import { fillLinkPositions, fillRevealLinkAttributes, segsFor } from './linkCurves';

/** Colour factor for links across the fissure when midline fade is on (Cortex). */
const MIDLINE_LINK_DIM = 0.12;
import { fitGraphPositions, GRAPH_FIT_RADIUS_FACTOR } from './graphTransform';
import { ClusterClouds, NebulaDome } from './nebula';
import type { VisualTokens } from './presets';
import { TIERS, msaaSamples, tierPixelRatio, type QualityTier } from '../quality/tiers';
import { DEEP_SPACE } from './presets';
import { maxPositionRadius, revealScale } from './reveal';

const FOCUS_FADE_S = 0.28;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Energy-preserving bloom mip weights (sum 3.0 like three's default): softer, wider falloff. */
const BLOOM_FACTORS = [0.946, 0.804, 0.587, 0.397, 0.266];
/** Node sprite growth when the soft halo is on (disk keeps its apparent size). */
const HALO_SPRITE_SCALE = 1.4;
/** Room for the segmented outer ring of main notes. */
const RING_SPRITE_SCALE = 1.75;
const NODE_STYLE_ID: Record<NodeStyle, number> = { orb: 0, core: 1, dot: 2 };
/** Link weight at full simplicity: inside a cluster, between clusters (a main link stays 1). */
const QUIET_INSIDE = 0.13;
const QUIET_ACROSS = 0.016;
const HUB_GLOW = 0.6;
const HOVER_LINK_OPACITY = 0.5;
const HOVER_FALLBACK_COLOR = new Color('#9aa4b2');

export interface RendererOptions {
	/**
	 * Canvas MSAA, fixed for the context's lifetime. Without it a composer-less tier (Low) keeps
	 * anti-aliasing through a multisampled composer target instead.
	 */
	antialias?: boolean;
}

/**
 * 聚合渲染器：全部节点 1×Points、全部链接 1×LineSegments、星空 3×Points、
 * 选中高亮链接 1×LineSegments。整个场景 <10 draw call。
 * 视觉方向（深空/晨昼）通过 VisualTokens 切换，无需重建 WebGL。
 */
export class AggregateRenderer {
	readonly camera: PerspectiveCamera;
	readonly renderer: WebGLRenderer;

	private scene = new Scene();
	/** null = render straight to the canvas (Low tier). */
	private composer: EffectComposer | null = null;
	private composerSamples = -1;
	private bloomScale = 1;
	private tier: QualityTier = TIERS.high;
	private renderScale = 1;
	/** Supersampling thins 1-px GL lines; their opacity is lifted by the same factor. */
	private lineBoost = 1;
	private bloomPass: UnrealBloomPass;
	private outputPass: OutputPass;
	private renderPass: RenderPass;

	private nodePoints: Points | null = null;
	private nodeMaterial: ShaderMaterial | null = null;
	private nodeGeometry: BufferGeometry | null = null;
	private linkSegments: LineSegments | null = null;
	private linkGeometry: BufferGeometry | null = null;
	private linkMaterial: LineBasicMaterial | null = null;
	private revealLinkMaterial: LineBasicMaterial | null = null;
	private selSegments: LineSegments | null = null;
	private selGeometry: BufferGeometry | null = null;
	private selMaterial: LineBasicMaterial | null = null;
	private revealSelMaterial: LineBasicMaterial | null = null;
	// —— 幽灵边（Constellation 待定建议，虚线暗层；不参与布局/邻接/拾取）——
	private ghostSegments: LineSegments | null = null;
	private ghostGeometry: BufferGeometry | null = null;
	private ghostMaterial: LineDashedMaterial | null = null;
	private ghostLinks: { source: number; target: number; score: number }[] = [];
	private selLinkIdx: number[] = []; // 合并 tier1+tier2，updateSelPositions 用
	private selLinks: ({ source: number; target: number } | undefined)[] = []; // 高亮边子集（曲线填充用）
	private selTier1: number[] = [];
	private selTier2: number[] = [];
	// —— hover highlight: the hovered node's links, a lighter echo of the selection layer ——
	private hoverSegments: LineSegments | null = null;
	private hoverGeometry: BufferGeometry | null = null;
	private hoverMaterial: LineBasicMaterial | null = null;
	private hoverLinks: ({ source: number; target: number } | undefined)[] = [];
	private sky = new Group();
	private starfield: Group;
	private twinkler: Twinkler;
	private starfieldEnabled = true;
	twinkleFreq = 0.5;
	private motes: Points | null = null;
	// —— 1.5: node style, calm links, depth, main notes, pinned centre ——
	private nodeStyle: NodeStyle = 'orb';
	private linkFocus = 0;
	private depth = 0;
	private fog = new Fog(0x000000, 1, 2);
	private depthUniforms = { near: { value: 1 }, far: { value: 2 }, amount: { value: 0 } };
	private timeUniform = { value: 0 };
	private mainAttr: Float32Array = new Float32Array(0);
	private pin = -1;
	private pinHalo: PinHalo | null = null;
	private pinHaloOn = true;
	// —— 1.6: form looks and the master switch for everything behind the notes ——
	private form: FormLayer | null = null;
	private backdrop = true;
	private fit: GraphDisplayTransform = { center: [0, 0, 0], scale: 1, sourceRadius: 0 };
	// —— 曲线连线（v0.4）——
	private linkCurvature = 0;
	private tierLinkSegs = 8;
	private linkK = 1; // 当前链接几何的每边段数（曲率 0 时恒 1 = 旧直线路径）
	// —— 深空背景形态层（v0.4）——
	private space: SpaceSettings = { nebula: 0, fieldStars: 0, clusterClouds: 0 };
	private nebula: NebulaDome | null = null;
	private clouds: ClusterClouds | null = null;
	private fieldStars: Points<BufferGeometry, PointsMaterial> | null = null;
	private fieldStarsDensity = 0; // 已构建的密度（含 tier 缩放触发的强制重建 -1）
	private nebulaTintA = '#46d4dc';
	private nebulaTintB = '#9a7fe0';
	private tierCloudsAllowed = true;
	private tierNebulaAllowed = true;
	private tierStarScale = 1;
	private reveal: { elapsedMs: number; durMs: number; maxR: number; target: Float32Array } | null = null;
	private revealActiveUniform = { value: 0 };
	private revealProgressUniform = { value: 1 };
	private revealMaxRadiusUniform = { value: 1 };
	private linkCurvatureUniform = { value: 0 };

	private data: GraphData = { nodes: [], links: [] };
	/** 力学模拟的原始坐标（Worker 回写 / 暖启动缓存的单一真相，只读不改） */
	private positions: Float32Array = new Float32Array(0);
	private midlineFade = false;
	/** CPU 拟合终点坐标；创世期间保持不变，浮层/拾取按需计算当前显示坐标 */
	private renderPositions: Float32Array = new Float32Array(0);
	/** GPU 节点目标坐标：正常态跟随 renderPositions；创世期间保持不可变终点 */
	private nodeTargetPositions: Float32Array = new Float32Array(0);
	/** fitGraphPositions 的加权用度数，随 setData 重建 */
	private fitWeights: Float32Array = new Float32Array(0);
	private sizes: Float32Array = new Float32Array(0);
	private dimCurrent: Float32Array = new Float32Array(0);
	private dimTarget: Float32Array = new Float32Array(0);
	private dimAnimating = false;

	private colorFn: NodeColorFn = () => NEUTRAL;
	private tokens: VisualTokens = DEEP_SPACE;
	private tierBloomAllowed = true;
	private lastW = 2;
	private shift = 0;
	private lastH = 2;
	private baseLinkOpacity = 0.16;
	private focusActive = false;
	private graphRadiusEstimate: number;

	private projVec = new Vector3();
	private ghostSourceVec = new Vector3();
	private ghostTargetVec = new Vector3();
	private tmpColA = new Color();
	private tmpColB = new Color();
	private tmpHsl = { h: 0, s: 0, l: 0 };
	private pixelScale = 1;
	private nodeScale = 1;
	private readonly canvasAntialias: boolean;
	/** prefers-reduced-motion: background drift and twinkle hold still. */
	reducedMotion = false;

	constructor(container: HTMLElement, graphRadiusEstimate: number, opts: RendererOptions = {}) {
		this.graphRadiusEstimate = graphRadiusEstimate;
		this.canvasAntialias = opts.antialias ?? false;
		this.renderer = new WebGLRenderer({ antialias: this.canvasAntialias, alpha: false });
		this.renderer.setPixelRatio(Math.min(this.devicePixelRatio, 2));
		this.renderer.toneMapping = ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.05;
		this.renderer.info.autoReset = false;
		container.appendChild(this.renderer.domElement);

		this.scene.background = new Color(this.tokens.background);
		this.camera = new PerspectiveCamera(60, 1, 0.5, 50_000);

		const sf = buildStarfield(Math.max(graphRadiusEstimate * 6.5, 1600));
		this.starfield = sf.group;
		this.twinkler = sf.twinkler;
		this.scene.add(this.sky);
		this.sky.add(this.starfield);

		this.renderPass = new RenderPass(this.scene, this.camera);
		this.bloomPass = new UnrealBloomPass(
			new Vector2(2, 2),
			BLOOM_DEFAULTS.strength,
			BLOOM_DEFAULTS.radius,
			BLOOM_DEFAULTS.threshold,
		);
		const factors = this.bloomPass.compositeMaterial.uniforms['bloomFactors'];
		if (factors) factors.value = BLOOM_FACTORS;
		this.outputPass = new OutputPass();
		this.rebuildComposer(0);
	}

	private get devicePixelRatio(): number {
		return this.renderer.domElement.ownerDocument.defaultView?.devicePixelRatio ?? window.devicePixelRatio;
	}

	/**
	 * Composer with an explicit (optionally multisampled) HalfFloat target. The passes are reused;
	 * EffectComposer.dispose only frees its own targets and copy pass.
	 */
	private rebuildComposer(samples: number): void {
		this.composer?.dispose();
		const rt = new WebGLRenderTarget(2, 2, { type: HalfFloatType, samples });
		rt.texture.name = 'Mindscape.composer';
		const composer = new EffectComposer(this.renderer, rt);
		composer.addPass(this.renderPass);
		composer.addPass(this.bloomPass);
		composer.addPass(this.outputPass);
		this.composer = composer;
		this.composerSamples = samples;
		this.sizeComposer();
	}

	private sizeComposer(): void {
		const c = this.composer;
		if (!c) return;
		const pr = this.renderer.getPixelRatio();
		c.setPixelRatio(pr);
		c.setSize(this.lastW, this.lastH);
		// half-resolution bloom on Balanced: the blur is wide anyway, a quarter of the fill cost
		const bs = this.bloomScale > 0 ? this.bloomScale : 1;
		this.bloomPass.setSize(Math.max(Math.round(this.lastW * pr * bs), 2), Math.max(Math.round(this.lastH * pr * bs), 2));
	}

	/** Composer on/off and MSAA samples for the current tier and buffer size. */
	private syncComposer(): void {
		const pr = this.renderer.getPixelRatio();
		const pixels = this.lastW * pr * this.lastH * pr;
		// composer-less tier on a context created without canvas MSAA: a 4× composer target keeps edges smooth
		const samples = msaaSamples(this.tier.composer ? this.tier.msaa : 4, pixels, this.renderer.capabilities.maxSamples);
		if (!this.tier.composer && (this.canvasAntialias || samples === 0)) {
			this.composer?.dispose();
			this.composer = null;
			this.composerSamples = -1;
			return;
		}
		if (!this.composer || samples !== this.composerSamples) this.rebuildComposer(samples);
		else this.sizeComposer();
	}

	// ---------- 数据与颜色 ----------

	setColorFn(fn: NodeColorFn): void {
		this.colorFn = fn;
	}

	setData(data: GraphData, positions: Float32Array): void {
		this.motion = null;
		this.resetRevealState();
		this.data = data;
		this.positions = positions;
		this.disposeGraphObjects();

		const n = data.nodes.length;

		// —— 节点 ——
		this.renderPositions = new Float32Array(n * 3);
		this.nodeTargetPositions = new Float32Array(n * 3);
		this.fitWeights = new Float32Array(n);
		const ghost = new Float32Array(n);
		this.mainAttr = new Float32Array(n);
		for (const h of data.clusters?.hubs ?? []) this.mainAttr[h] = 1;
		this.sizes = new Float32Array(n);
		this.dimCurrent = new Float32Array(n).fill(1);
		this.dimTarget = new Float32Array(n).fill(1);
		for (let i = 0; i < n; i++) {
			const node = data.nodes[i];
			if (!node) continue;
			ghost[i] = node.unresolved ? 1 : 0;
			this.fitWeights[i] = node.degree;
			this.sizes[i] = this.computeSize(node, i);
		}
		this.fitPositions();
		this.nodeTargetPositions.set(this.renderPositions);
		this.nodeGeometry = new BufferGeometry();
		this.nodeGeometry.setAttribute(
			'position',
			new BufferAttribute(this.nodeTargetPositions, 3).setUsage(DynamicDrawUsage),
		);
		this.nodeGeometry.setAttribute('color', new BufferAttribute(new Float32Array(n * 3), 3));
		this.nodeGeometry.setAttribute('aSize', new BufferAttribute(this.sizes, 1));
		this.nodeGeometry.setAttribute('aMain', new BufferAttribute(this.mainAttr, 1));
		this.nodeGeometry.setAttribute('aGhost', new BufferAttribute(ghost, 1));
		this.nodeGeometry.setAttribute('aDim', new BufferAttribute(this.dimCurrent, 1));
		this.nodeMaterial = new ShaderMaterial({
			vertexShader: NODE_VERTEX_SHADER,
			fragmentShader: NODE_FRAGMENT_SHADER,
			vertexColors: true,
			transparent: true,
			premultipliedAlpha: true,
			depthWrite: false,
			uniforms: {
				uPixelScale: { value: this.pixelScale },
				uSizeMul: { value: this.nodeScale },
				uLightMode: { value: this.tokens.lightMode ? 1 : 0 },
				uMaxPoint: { value: 110 * this.renderer.getPixelRatio() },
				uMinPoint: { value: 1.5 * this.renderer.getPixelRatio() },
				uSpriteScale: { value: this.tier.nodeHalo ? HALO_SPRITE_SCALE : 1 },
				uDiskR: { value: this.tier.nodeHalo ? 0.5 / HALO_SPRITE_SCALE : 0.5 },
				uHalo: { value: 0 },
				uHubGlow: { value: 0 },
				uGain: { value: 1 },
				uNodeStyle: { value: 0 },
				uTime: this.timeUniform,
				uDepth: this.depthUniforms.amount,
				uDepthNear: this.depthUniforms.near,
				uDepthFar: this.depthUniforms.far,
				uRevealActive: this.revealActiveUniform,
				uRevealProgress: this.revealProgressUniform,
				uRevealMaxRadius: this.revealMaxRadiusUniform,
			},
		});
		this.syncNodeLook();
		this.nodePoints = new Points(this.nodeGeometry, this.nodeMaterial);
		this.nodePoints.renderOrder = 1; // 节点永远盖住链接网
		this.nodePoints.frustumCulled = false;
		this.scene.add(this.nodePoints);

		// —— 链接 ——（曲线：每边 K 段折线；K=1 = 与旧直线渲染完全等价）
		this.buildLinkLayer();
		this.clouds?.clear(); // 数据重建后簇成员索引失效，等下次沉降重算

		this.recolor();
		this.updatePositions();
		this.buildSelLayer(); // 数据重建后恢复高亮层
		this.setHoverLinks([]); // indices are stale after a rebuild
	}

	/** Same nodes and links, new sizes or tags: update the existing buffers. */
	refreshAttributes(data: GraphData): void {
		this.data = data;
		this.mainAttr.fill(0);
		for (const h of data.clusters?.hubs ?? []) this.mainAttr[h] = 1;
		const main = this.nodeGeometry?.getAttribute('aMain') as BufferAttribute | undefined;
		if (main) main.needsUpdate = true;
		this.setSizeMode(this.sizeMode);
		this.recolor();
	}

	/** Scene scale for a graph that outgrew the first estimate: sky, dust and nebula are rebuilt around it. */
	setGraphRadius(radius: number): void {
		if (radius === this.graphRadiusEstimate) return;
		this.graphRadiusEstimate = radius;
		this.rebuildStarfield(this.tier.starScale);
		if (this.nebula) {
			this.sky.remove(this.nebula.object);
			this.nebula.dispose();
			this.nebula = null;
		}
		this.disposeMotes();
		this.fieldStarsDensity = -1;
		this.syncSpace();
		if (this.tokens.motes) this.buildMotes();
	}

	private rebuildStarfield(scale: number): void {
		const { visible, rotation } = this.starfield;
		const angle = rotation.y;
		disposeStarfield(this.starfield);
		this.sky.remove(this.starfield);
		const sf = buildStarfield(Math.max(this.graphRadiusEstimate * 6.5, 1600), scale);
		this.starfield = sf.group;
		this.twinkler = sf.twinkler;
		this.starfield.visible = visible;
		this.starfield.rotation.y = angle;
		this.sky.add(this.starfield);
	}

	private disposeMotes(): void {
		if (!this.motes) return;
		this.motes.geometry.dispose();
		const mat = this.motes.material as PointsMaterial;
		mat.map?.dispose();
		mat.dispose();
		this.sky.remove(this.motes);
		this.motes = null;
	}

	/** Node sprite uniforms that depend on tier, surface and pixel ratio. */
	private syncNodeLook(): void {
		const u = this.nodeMaterial?.uniforms;
		if (!u) return;
		const pr = this.renderer.getPixelRatio();
		const halo = this.tier.nodeHalo && !this.tokens.lightMode;
		const room = this.nodeStyle === 'core' ? RING_SPRITE_SCALE : halo && this.nodeStyle === 'orb' ? HALO_SPRITE_SCALE : 1;
		u['uSpriteScale']!.value = room;
		u['uDiskR']!.value = 0.5 / room;
		u['uNodeStyle']!.value = NODE_STYLE_ID[this.nodeStyle];
		u['uHalo']!.value = halo ? 0.16 : 0;
		u['uHubGlow']!.value = halo && this.bloomPass.enabled ? HUB_GLOW : 0;
		u['uMaxPoint']!.value = 110 * pr;
		u['uMinPoint']!.value = 1.5 * pr;
		u['uLightMode']!.value = this.tokens.lightMode ? 1 : 0;
		const b = this.brightness;
		u['uGain']!.value = (this.tokens.lightMode ? 1 : b < 1 ? 0.55 + 0.45 * b : 1 + 0.25 * (b - 1)) * (1 - 0.4 * this.quiet) * (0.55 + 0.45 * this.arrived); // notes stay readable however dark the rest
	}

	/** 链接层几何按当前 K（曲率/档位）分配；曲率 0↔>0 或档位变化时重建（毫秒级一次性） */
	private buildLinkLayer(): void {
		if (this.linkSegments) {
			this.scene.remove(this.linkSegments);
			this.linkGeometry?.dispose();
			this.linkMaterial?.dispose();
		}
		const m = this.data.links.length;
		this.linkK = segsFor(this.linkCurvature, this.tierLinkSegs);
		this.linkGeometry = new BufferGeometry();
		this.linkGeometry.setAttribute('position', new BufferAttribute(new Float32Array(m * this.linkK * 2 * 3), 3));
		this.linkGeometry.setAttribute('color', new BufferAttribute(new Float32Array(m * this.linkK * 2 * 4), 4)); // rgb + per-vertex strength
		this.linkMaterial = new LineBasicMaterial({
			vertexColors: true,
			transparent: true,
			opacity: this.effectiveLinkOpacity(),
			depthWrite: false,
		});
		this.linkSegments = new LineSegments(this.linkGeometry, this.linkMaterial);
		this.linkSegments.renderOrder = 0;
		this.linkSegments.frustumCulled = false;
		this.scene.add(this.linkSegments);
	}

	/** 幽灵边数据（节点下标 + 强度 0..1）；空数组 = 移除该层 */
	setGhostLinks(links: { source: number; target: number; score: number }[]): void {
		this.ghostLinks = links;
		this.buildGhostLayer();
	}

	private buildGhostLayer(): void {
		if (this.ghostSegments) {
			this.scene.remove(this.ghostSegments);
			this.ghostGeometry?.dispose();
			this.ghostMaterial?.dispose();
			this.ghostSegments = null;
			this.ghostGeometry = null;
			this.ghostMaterial = null;
		}
		const m = this.ghostLinks.length;
		if (m === 0) return;
		this.ghostGeometry = new BufferGeometry();
		this.ghostGeometry.setAttribute('position', new BufferAttribute(new Float32Array(m * 2 * 3), 3));
		const colors = new Float32Array(m * 2 * 3);
		const base = this.tokens.lightMode ? 0.35 : 0.8; // 亮色主题用深灰，深空用亮灰
		for (let i = 0; i < m; i++) {
			const s = this.ghostLinks[i]?.score ?? 0.5;
			const v = base * (0.45 + 0.55 * s); // score 映射亮度（deferred 已在数据侧 ×0.6）
			for (let k = 0; k < 2; k++) {
				colors[(i * 2 + k) * 3] = v;
				colors[(i * 2 + k) * 3 + 1] = v;
				colors[(i * 2 + k) * 3 + 2] = v * 1.08; // 微偏蓝，与实线区分气质
			}
		}
		this.ghostGeometry.setAttribute('color', new BufferAttribute(colors, 3));
		this.ghostMaterial = new LineDashedMaterial({
			vertexColors: true,
			transparent: true,
			opacity: this.ghostOpacity,
			depthWrite: false,
			dashSize: 2.6,
			gapSize: 3.4,
		});
		this.ghostSegments = new LineSegments(this.ghostGeometry, this.ghostMaterial);
		this.ghostSegments.renderOrder = 0;
		this.ghostSegments.frustumCulled = false;
		this.scene.add(this.ghostSegments);
		this.updateGhostPositions();
	}

	private updateGhostPositions(): void {
		if (!this.ghostGeometry || !this.ghostSegments) return;
		const attr = this.ghostGeometry.getAttribute('position') as BufferAttribute;
		const arr = attr.array as Float32Array;
		for (let i = 0; i < this.ghostLinks.length; i++) {
			const l = this.ghostLinks[i];
			if (!l) continue;
			this.displayPosition(l.source, this.ghostSourceVec);
			this.displayPosition(l.target, this.ghostTargetVec);
			arr[i * 6] = this.ghostSourceVec.x;
			arr[i * 6 + 1] = this.ghostSourceVec.y;
			arr[i * 6 + 2] = this.ghostSourceVec.z;
			arr[i * 6 + 3] = this.ghostTargetVec.x;
			arr[i * 6 + 4] = this.ghostTargetVec.y;
			arr[i * 6 + 5] = this.ghostTargetVec.z;
		}
		attr.needsUpdate = true;
		this.ghostSegments.computeLineDistances(); // 虚线段距离随坐标更新（≤500 边，纳秒级）
	}

	/** 连线弯曲 0–1（滑杆）；跨 0↔>0 时段数变化需重建几何+重染色，其余仅重填顶点 */
	setLinkCurve(v: number): void {
		this.linkCurvature = v;
		this.linkCurvatureUniform.value = v;
		if (segsFor(v, this.tierLinkSegs) !== this.linkK) {
			this.buildLinkLayer();
			this.recolor();
			this.buildSelLayer();
			if (this.reveal) this.activateRevealLinkLayer(this.reveal.target);
		}
		if (!this.reveal) this.updatePositions();
	}

	private sizeMode: 'degree' | 'fileSize' | 'uniform' = 'degree';

	private computeSize(node: import('../types').GraphNode, i: number): number {
		const size = this.baseSize(node);
		if (!this.data.clusters || this.sizeMode === 'uniform') return size;
		// main notes stand out, side notes step back
		return this.mainAttr[i] ? Math.max(size, NODE_BASE_RADIUS * 4) * 1.15 : Math.min(size, NODE_BASE_RADIUS * 2.6) * 0.92;
	}

	private baseSize(node: import('../types').GraphNode): number {
		switch (this.sizeMode) {
			case 'fileSize':
				// 中位笔记 ~2KB；立方根压缩长尾，巨型文档不吞画面
				return Math.min(Math.max(NODE_BASE_RADIUS * (0.7 + 1.1 * Math.cbrt(node.fileSize / 4096)), 1.6), NODE_MAX_RADIUS);
			case 'uniform':
				return NODE_BASE_RADIUS * 1.3;
			default:
				return Math.min(NODE_BASE_RADIUS * (1 + 0.5 * Math.sqrt(node.degree)), NODE_MAX_RADIUS);
		}
	}

	setSizeMode(mode: 'degree' | 'fileSize' | 'uniform'): void {
		this.sizeMode = mode;
		if (!this.nodeGeometry) return;
		for (let i = 0; i < this.data.nodes.length; i++) {
			const node = this.data.nodes[i];
			if (node) this.sizes[i] = this.computeSize(node, i);
		}
		(this.nodeGeometry.getAttribute('aSize') as BufferAttribute).needsUpdate = true;
	}

	/**
	 * 创世动画（G2.5 反馈）：节点从中心按半径波次绽放到沉降坐标。
	 * 目标坐标只快照一次；节点/链接在 GPU 用同一进度展开，CPU 仅维护浮层查询坐标。
	 */
	playReveal(durMs = 2600): void {
		const n = this.data.nodes.length;
		if (n === 0 || !this.nodeGeometry || !this.linkGeometry) return;

		// 重播或数据变化后都先恢复最新完整坐标，避免继承上一轮动画的显示态。
		this.resetRevealState();
		this.updatePositions();
		const target = new Float32Array(this.renderPositions);
		const maxR = maxPositionRadius(target, n);
		this.reveal = { elapsedMs: 0, durMs: Math.max(durMs, 1), maxR, target };
		this.revealActiveUniform.value = 1;
		this.revealProgressUniform.value = 0;
		this.revealMaxRadiusUniform.value = maxR;
		this.syncPinHalo();
		this.activateRevealLinkLayer(target);
		this.activateRevealSelectionLayer(target);
		if (this.ghostMaterial) this.ghostMaterial.opacity = 0;
		this.updateGhostPositions();
		// 编译发生在遮罩淡出阶段；避免把首次 shader program 建立成本打进动画首个可见帧。
		this.renderer.compile(this.scene, this.camera);
	}

	private stepReveal(animationDeltaS: number): void {
		const reveal = this.reveal;
		if (!reveal) return;
		const safeDeltaS = Number.isFinite(animationDeltaS) ? Math.max(animationDeltaS, 0) : 0;
		reveal.elapsedMs += safeDeltaS * 1000;
		const p = Math.min(reveal.elapsedMs / reveal.durMs, 1);
		this.revealProgressUniform.value = p;
		this.syncRevealLinkOpacity(p);
		if (this.ghostMaterial) this.ghostMaterial.opacity = this.ghostOpacity * Math.min(p * 1.6, 1);
		this.updateGhostPositions(); // ≤500 条建议边；保留虚线世界尺度，避免 shader 压缩 dash pattern
		if (p >= 1) {
			this.resetRevealState();
			this.updatePositions(); // also brings the centre ring back
			this.refreshClusterClouds();
		}
	}

	private fillRevealAttributes(
		geometry: BufferGeometry,
		target: Float32Array,
		links: readonly ({ source: number; target: number } | undefined)[],
		K: number,
	): void {
		const vertexCount = links.length * K * 2;
		const floatCount = vertexCount * 3;
		const existingSource = geometry.getAttribute('aSourcePosition') as BufferAttribute | undefined;
		const existingTarget = geometry.getAttribute('aTargetPosition') as BufferAttribute | undefined;
		const existingT = geometry.getAttribute('aCurveT') as BufferAttribute | undefined;
		const reusable =
			existingSource?.array instanceof Float32Array &&
			existingSource.array.length === floatCount &&
			existingTarget?.array instanceof Float32Array &&
			existingTarget.array.length === floatCount &&
			existingT?.array instanceof Float32Array &&
			existingT.array.length === vertexCount;
		const source = reusable ? (existingSource.array as Float32Array) : new Float32Array(floatCount);
		const destination = reusable ? (existingTarget.array as Float32Array) : new Float32Array(floatCount);
		const curveT = reusable ? (existingT.array as Float32Array) : new Float32Array(vertexCount);
		fillRevealLinkAttributes(source, destination, curveT, target, links, K);
		if (!reusable) {
			geometry.setAttribute('aSourcePosition', new BufferAttribute(source, 3));
			geometry.setAttribute('aTargetPosition', new BufferAttribute(destination, 3));
			geometry.setAttribute('aCurveT', new BufferAttribute(curveT, 1));
		} else {
			existingSource.needsUpdate = true;
			existingTarget.needsUpdate = true;
			existingT.needsUpdate = true;
		}
	}

	private createRevealLinkMaterial(opacity: number): LineBasicMaterial {
		const material = new LineBasicMaterial({
			vertexColors: true,
			transparent: true,
			opacity,
			depthWrite: false,
		});
		material.onBeforeCompile = (shader) => {
			patchRevealLineShader(shader, {
				uLinkCurvature: this.linkCurvatureUniform,
				uRevealActive: this.revealActiveUniform,
				uRevealProgress: this.revealProgressUniform,
				uRevealMaxRadius: this.revealMaxRadiusUniform,
			});
		};
		material.customProgramCacheKey = () => 'galaxy-reveal-basic-v1';
		return material;
	}

	private activateRevealLinkLayer(target: Float32Array): void {
		const geometry = this.linkGeometry;
		const segments = this.linkSegments;
		if (!geometry || !segments) return;
		this.fillRevealAttributes(geometry, target, this.data.links, this.linkK);
		this.linkCurvatureUniform.value = this.linkCurvature;
		this.revealLinkMaterial ??= this.createRevealLinkMaterial(this.effectiveLinkOpacity());
		this.revealLinkMaterial.opacity = this.effectiveLinkOpacity() * Math.min(this.revealProgressUniform.value * 1.6, 1);
		segments.material = this.revealLinkMaterial;
	}

	private activateRevealSelectionLayer(target: Float32Array): void {
		if (!this.selGeometry || !this.selSegments || this.selLinks.length === 0) return;
		this.fillRevealAttributes(this.selGeometry, target, this.selLinks, this.linkK);
		this.revealSelMaterial ??= this.createRevealLinkMaterial(this.selOpacity);
		this.revealSelMaterial.opacity = this.selOpacity * Math.min(this.revealProgressUniform.value * 1.6, 1);
		this.selSegments.material = this.revealSelMaterial;
	}

	private syncRevealLinkOpacity(progress: number): void {
		const fade = Math.min(Math.max(progress, 0) * 1.6, 1);
		if (this.revealLinkMaterial) this.revealLinkMaterial.opacity = this.effectiveLinkOpacity() * fade;
		if (this.revealSelMaterial) this.revealSelMaterial.opacity = this.selOpacity * fade;
	}

	private resetRevealState(): void {
		this.reveal = null;
		this.revealActiveUniform.value = 0;
		this.revealProgressUniform.value = 1;
		this.revealMaxRadiusUniform.value = 1;
		if (this.linkSegments && this.linkMaterial) this.linkSegments.material = this.linkMaterial;
		if (this.selSegments && this.selMaterial) this.selSegments.material = this.selMaterial;
		if (this.ghostMaterial) this.ghostMaterial.opacity = this.ghostOpacity;
	}

	get revealing(): boolean {
		return this.reveal !== null;
	}

	/** Cortex: dim links that cross the longitudinal fissure (z = 0 in layout space) so the hemispheres read apart. */
	setMidlineFade(on: boolean): void {
		if (on === this.midlineFade) return;
		this.midlineFade = on;
		this.recolor();
	}

	/** 配色/视觉方向变化时重算颜色（不动坐标） */
	recolor(): void {
		if (!this.nodeGeometry || !this.linkGeometry) return;
		const n = this.data.nodes.length;
		const nodeColAttr = this.nodeGeometry.getAttribute('color') as BufferAttribute;
		const nodeCol = nodeColAttr.array as Float32Array;
		const hsl = this.tmpHsl;
		const tmpA = this.tmpColA;
		const tmpB = this.tmpColB;
		const nodeLightness = this.tokens.nodeLightness;
		for (let i = 0; i < n; i++) {
			const node = this.data.nodes[i];
			if (!node) continue;
			tmpA.copy(this.colorFn(node));
			if (nodeLightness !== null) {
				tmpA.getHSL(hsl);
				tmpA.setHSL(hsl.h, hsl.s * 0.95, nodeLightness);
			}
			const o = i * 3;
			nodeCol[o] = tmpA.r;
			nodeCol[o + 1] = tmpA.g;
			nodeCol[o + 2] = tmpA.b;
		}
		nodeColAttr.needsUpdate = true;

		const linkColAttr = this.linkGeometry.getAttribute('color') as BufferAttribute;
		const linkCol = linkColAttr.array as Float32Array;
		const hasInk = !!this.tokens.linkInk;
		const ink = hasInk ? tmpB.set(this.tokens.linkInk!) : null;
		const vertsPerLink = this.linkK * 2;
		const midline = this.midlineFade;
		const positions = this.positions;
		const focus = this.linkFocus;
		const parent = this.data.clusters?.parent;
		for (let li = 0; li < this.data.links.length; li++) {
			const l = this.data.links[li];
			if (!l) continue;
			let r: number;
			let g: number;
			let b: number;
			if (ink) {
				r = ink.r;
				g = ink.g;
				b = ink.b;
			} else {
				const so = l.source * 3;
				const to = l.target * 3;
				tmpA.setRGB(
					((nodeCol[so] ?? 0.48) + (nodeCol[to] ?? 0.48)) * 0.5,
					((nodeCol[so + 1] ?? 0.53) + (nodeCol[to + 1] ?? 0.53)) * 0.5,
					((nodeCol[so + 2] ?? 0.66) + (nodeCol[to + 2] ?? 0.66)) * 0.5,
				);
				tmpA.getHSL(hsl);
				tmpA.setHSL(hsl.h, hsl.s * 0.4, Math.min(hsl.l, 0.35));
				r = tmpA.r;
				g = tmpA.g;
				b = tmpA.b;
			}
			if (midline && (positions[l.source * 3 + 2] ?? 0) * (positions[l.target * 3 + 2] ?? 0) < 0) {
				r *= MIDLINE_LINK_DIM;
				g *= MIDLINE_LINK_DIM;
				b *= MIDLINE_LINK_DIM;
			}
			const w = this.linkWeight(l.source, l.target);
			let o = li * vertsPerLink * 4;
			const calm = focus > 0 && !ink;
			const so3 = l.source * 3;
			const to3 = l.target * 3;
			for (let v = 0; v < vertsPerLink; v++) {
				let strength = w;
				if (calm) {
					// each end keeps its own note's colour; a main link shines at the main note and thins out toward the side note
					const k = ((v >> 1) + (v & 1)) / this.linkK;
					const dimMid = midline ? r / Math.max(tmpA.r, 1e-4) : 1;
					r = lerp(nodeCol[so3] ?? 0.5, nodeCol[to3] ?? 0.5, k) * 0.8 * Math.min(dimMid, 1);
					g = lerp(nodeCol[so3 + 1] ?? 0.5, nodeCol[to3 + 1] ?? 0.5, k) * 0.8 * Math.min(dimMid, 1);
					b = lerp(nodeCol[so3 + 2] ?? 0.5, nodeCol[to3 + 2] ?? 0.5, k) * 0.8 * Math.min(dimMid, 1);
					if (parent) {
						const away = parent[l.source] === l.target ? 1 - k : k;
						if (parent[l.source] === l.target || parent[l.target] === l.source) strength *= 1 - 0.62 * focus * away;
					}
				}
				linkCol[o++] = r;
				linkCol[o++] = g;
				linkCol[o++] = b;
				linkCol[o++] = strength;
			}
		}
		linkColAttr.needsUpdate = true;
		// 集群云雾跟随节点色（换主题/聚焦重染时同步）
		const fallback = tmpB.set('#7a87a8');
		this.clouds?.recolor((i) => {
			const nd = this.data.nodes[i];
			return nd ? this.colorFn(nd) : fallback;
		});
		if (this.form?.visible) this.form.recolor(this.formPalette());
	}

	/** 1 = full strength. Calm links keep the skeleton (main note to side note) and hush the rest. */
	private linkWeight(a: number, b: number): number {
		const plan = this.data.clusters;
		if (this.linkFocus <= 0) return 1;
		if (!plan) return lerp(1, 0.4, this.linkFocus);
		if (plan.targets) return plan.cluster[a] === plan.cluster[b] ? 0.12 : 0.03; // the threads of the form carry the structure
		if (plan.parent[a] === b || plan.parent[b] === a) return 1;
		return Math.pow(plan.cluster[a] === plan.cluster[b] ? QUIET_INSIDE : QUIET_ACROSS, this.linkFocus);
	}

	setNodeStyle(style: NodeStyle): void {
		this.nodeStyle = style;
		this.syncNodeLook();
	}

	setLinkFocus(v: number): void {
		if (v === this.linkFocus) return;
		this.linkFocus = v;
		this.syncLinkOpacity();
		this.recolor();
	}

	/** The far side of the graph fades: 0 = off, 1 = strong. */
	setDepth(v: number): void {
		this.depth = v;
		this.depthUniforms.amount.value = Math.min(v, 1) * 0.92;
		this.scene.fog = v > 0.01 ? this.fog : null;
	}

	/** Called per frame: camera distance to the point it looks at and the visible radius of the graph. */
	setDepthRange(distance: number, radius: number): void {
		const near = Math.max(distance - radius * 0.75, 1);
		const far = distance + radius * 1.15;
		this.depthUniforms.near.value = near;
		this.depthUniforms.far.value = far;
		this.fog.near = near;
		this.fog.far = near + (far - near) / Math.max(this.depthUniforms.amount.value, 0.05);
	}

	/** 0 = near side, 1 = far side of the graph, for a point at this camera distance. */
	depthOf(distance: number): number {
		const near = this.depthUniforms.near.value;
		return Math.min(Math.max((distance - near) / Math.max(this.depthUniforms.far.value - near, 1), 0), 1);
	}

	/** Radius of a node on screen in CSS pixels. */
	screenRadius(i: number, distance: number): number {
		return Math.min((this.nodeRadius(i) * this.nodeScale * this.pixelScale) / Math.max(distance, 1) / 2 / this.renderer.getPixelRatio(), 55);
	}

	/** The note held in the middle: display coordinates are measured from it and it wears the instrument ring. */
	setPin(index: number, halo: boolean): void {
		this.pinHaloOn = halo;
		if (index !== this.pin) {
			this.pin = index;
			this.updatePositions();
		}
		this.syncPinHalo();
	}

	private syncPinHalo(): void {
		const on = this.pinHaloOn && this.pin >= 0 && this.pin < this.data.nodes.length;
		if (on && !this.pinHalo) {
			this.pinHalo = new PinHalo();
			this.pinHalo.setPixelScale(this.pixelScale);
			this.scene.add(this.pinHalo.object);
		}
		if (!this.pinHalo) return;
		this.pinHalo.object.visible = on && !this.reveal;
		if (!on) return;
		this.displayPosition(this.pin, this.projVec);
		this.pinHalo.place(this.projVec, this.nodeRadius(this.pin) * this.nodeScale * 3.4);
		this.pinHalo.setColor(this.tokens.lightMode ? '#2b5d86' : '#9fdcff');
		this.pinHalo.setAlpha(this.focusActive && (this.dimTarget[this.pin] ?? 1) < 0.5 ? 0.2 : 0.8);
	}

	/** 把力学坐标拟合为 CPU 显示坐标；GPU 目标缓冲由 updatePositions 显式同步。 */
	private fitPositions(): void {
		this.fit = fitGraphPositions(
			this.positions,
			this.renderPositions,
			this.data.nodes.length,
			this.graphRadiusEstimate * GRAPH_FIT_RADIUS_FACTOR,
			this.fitWeights,
			this.pin,
		);
	}

	/** 布局热时每帧调用：先把链接密集的主体居中收进球壳，再按索引 gather 链接 */
	updatePositions(): void {
		if (!this.nodeGeometry || !this.linkGeometry) return;
		if (this.reveal) return; // 本轮目标快照不可变；结束时会一次性追上 Worker 最新坐标
		this.fitPositions();
		if (this.motion) {
			this.motion.target.set(this.renderPositions);
			this.motion.place(this.motion.u, this.motion.target, this.renderPositions);
		}
		this.pushPositions();
	}

	private pushPositions(): void {
		if (!this.nodeGeometry || !this.linkGeometry) return;
		const nodeAttr = this.nodeGeometry.getAttribute('position') as BufferAttribute;
		this.nodeTargetPositions.set(this.renderPositions);
		nodeAttr.needsUpdate = true;

		const linkAttr = this.linkGeometry.getAttribute('position') as BufferAttribute;
		fillLinkPositions(linkAttr.array as Float32Array, this.renderPositions, this.data.links, this.linkK, this.linkCurvature);
		linkAttr.needsUpdate = true;
		this.updateSelPositions();
		this.updateHoverPositions();
		this.updateGhostPositions();
		this.syncPinHalo();
	}

	// ---------- notes in flight (openings and previews) ----------

	private motion: { target: Float32Array; place: (u: number, target: Float32Array, out: Float32Array) => void; u: number; seconds: number; threads: number; onThreads?: () => void } | null = null;

	/**
	 * Move the notes on screen to the places they already have in the layout.
	 * `threads` = moment (0..1) from which a form may start to draw its threads.
	 */
	startMotion(seconds: number, place: (u: number, target: Float32Array, out: Float32Array) => void, onThreads?: () => void): void {
		this.resetRevealState();
		this.motion = null;
		this.updatePositions();
		this.motion = { target: this.renderPositions.slice(), place, u: 0, seconds: this.reducedMotion ? 0.01 : seconds, threads: 0.55, ...(onThreads ? { onThreads } : {}) };
		this.stepMotion(0);
	}

	private stepMotion(deltaS: number): void {
		const m = this.motion;
		if (!m) return;
		m.u = Math.min(m.u + deltaS / m.seconds, 1);
		m.place(m.u, m.target, this.renderPositions);
		if (m.u >= m.threads && m.onThreads) {
			const draw = m.onThreads;
			delete m.onThreads;
			const now = this.renderPositions.slice();
			this.renderPositions.set(m.target); // threads are drawn to where the notes will be
			draw();
			this.renderPositions.set(now);
		}
		if (m.u >= 1) this.motion = null;
		this.pushPositions();
		this.syncLinkOpacity();
		this.syncNodeLook();
	}

	/** Take the places from another buffer (previews have their own). */
	usePositions(positions: Float32Array): void {
		this.positions = positions;
		this.stopMotion();
		this.updatePositions();
	}

	/** Where a note belongs, also while it is still flying in. */
	restPosition(i: number, out: Vector3): Vector3 {
		const p = this.motion?.target ?? this.renderPositions;
		return out.set(p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0);
	}

	/** Places on screen right now (a copy). */
	shownPositions(): Float32Array {
		return this.renderPositions.slice();
	}

	get inMotion(): boolean {
		return this.motion !== null;
	}

	stopMotion(): void {
		if (!this.motion) return;
		this.motion = null;
		this.updatePositions();
		this.syncLinkOpacity();
		this.syncNodeLook();
	}

	/** 0..1: how much of the links and the glow is there while notes fly in. */
	private get arrived(): number {
		return this.motion ? Math.min(Math.max((this.motion.u - 0.45) / 0.5, 0), 1) : 1;
	}

	// ---------- 聚焦与选中高亮 ----------

	/**
	 * 聚焦模式：按每节点权重淡出/提亮。weightOf 返回 aDim 目标（1=全亮，0.12=淡出）；
	 * 分级选中（选中/一度/二度/其余）就是不同的权重值，单 float aDim 足矣。
	 */
	setFocus(weightOf: ((i: number) => number) | null): void {
		const n = this.data.nodes.length;
		this.focusActive = weightOf !== null;
		for (let i = 0; i < n; i++) {
			this.dimTarget[i] = weightOf ? weightOf(i) : 1;
		}
		this.dimAnimating = true;
		this.form?.setFocus(this.focusActive);
		this.syncLinkOpacity();
		this.syncPinHalo();
	}

	/** Jump to the focus targets without the fade (selection restored after a rebuild). */
	snapFocus(): void {
		this.dimCurrent.set(this.dimTarget);
		const attr = this.nodeGeometry?.getAttribute('aDim') as BufferAttribute | undefined;
		if (attr) attr.needsUpdate = true;
		this.dimAnimating = false;
	}

	/** 选中链接高亮：tier1=一度（全饱和），tier2=二度（降亮度）；复用同一层，零新增 draw call */
	setSelectedLinks(tier1: number[], tier2: number[]): void {
		this.selTier1 = tier1;
		this.selTier2 = tier2;
		this.buildSelLayer();
	}

	/** Segments of a highlighted link: more in a form, where it follows the threads. */
	private get lightK(): number {
		return this.data.sculpture ? Math.max(this.linkK, 26) : this.linkK;
	}

	/** Highlighted links run along the threads of the open form, elsewhere on the usual curve. */
	private fillLit(out: Float32Array, links: readonly ({ source: number; target: number } | undefined)[]): void {
		const K = this.lightK;
		if (!this.data.sculpture || this.motion) return fillLinkPositions(out, this.renderPositions, links, K, this.linkCurvature);
		const p = this.litPoint;
		links.forEach((l, li) => {
			const way = l ? this.signalRoute(l.source, l.target) : null;
			if (!l || !way) return fillLinkPositions(out.subarray(li * K * 6, (li + 1) * K * 6), this.renderPositions, [l], K, this.linkCurvature);
			const run = lengths(way);
			let o = li * K * 6;
			for (let s = 0; s < K; s++) for (const e of [s, s + 1]) {
				alongPath(way, run, e / K, p);
				out[o++] = p.x;
				out[o++] = p.y;
				out[o++] = p.z;
			}
		});
	}

	private readonly litPoint = { x: 0, y: 0, z: 0 };

	private buildSelLayer(): void {
		this.selLinkIdx = [...this.selTier1, ...this.selTier2];
		this.selLinks = this.selLinkIdx.map((i) => this.data.links[i]);
		if (this.selSegments) {
			this.scene.remove(this.selSegments);
			this.selGeometry?.dispose();
			this.selMaterial?.dispose();
			this.selSegments = null;
			this.selGeometry = null;
			this.selMaterial = null;
		}
		const m = this.selLinkIdx.length;
		if (m === 0) return;
		const t1 = this.selTier1.length;
		const K = this.linkK; // 高亮层与主链接层同曲率同段数：弧线严格重合
		const vertsPerLink = K * 2;
		const pos = new Float32Array(m * vertsPerLink * 3);
		const col = new Float32Array(m * vertsPerLink * 3);
		const hsl = this.tmpHsl;
		const c = this.tmpColA;
		const fallback = this.tmpColB.set('#9aa4b2');
		for (let k = 0; k < m; k++) {
			const l = this.data.links[this.selLinkIdx[k] ?? -1];
			if (!l) continue;
			const sNode = this.data.nodes[l.source];
			c.copy(sNode ? this.colorFn(sNode) : fallback);
			c.getHSL(hsl);
			const isT2 = k >= t1;
			const light = this.tokens.lightMode ? (isT2 ? 0.34 : 0.42) : isT2 ? 0.46 : 0.62;
			const sat = isT2 ? hsl.s * 0.9 : Math.min(hsl.s * 1.2, 1);
			c.setHSL(hsl.h, sat, light);
			const dim = isT2 ? 0.55 : 1; // 二度进一步压暗，读作外层壳
			const r = c.r * dim;
			const g = c.g * dim;
			const b = c.b * dim;
			let o = k * vertsPerLink * 3;
			for (let v = 0; v < vertsPerLink; v++) {
				col[o++] = r;
				col[o++] = g;
				col[o++] = b;
			}
		}
		this.selGeometry = new BufferGeometry();
		this.selGeometry.setAttribute('position', new BufferAttribute(pos, 3));
		this.selGeometry.setAttribute('color', new BufferAttribute(col, 3));
		this.selMaterial = new LineBasicMaterial({
			vertexColors: true,
			transparent: true,
			opacity: this.selOpacity,
			depthWrite: false,
		});
		this.selSegments = new LineSegments(this.selGeometry, this.selMaterial);
		this.selSegments.renderOrder = 2;
		this.selSegments.frustumCulled = false;
		this.scene.add(this.selSegments);
		this.updateSelPositions();
		if (this.reveal) this.activateRevealSelectionLayer(this.reveal.target);
	}

	private updateSelPositions(): void {
		if (!this.selGeometry || this.selLinks.length === 0) return;
		const attr = this.selGeometry.getAttribute('position') as BufferAttribute;
		this.fillLit(attr.array as Float32Array, this.selLinks);
		attr.needsUpdate = true;
	}

	/**
	 * Hover echo: the hovered node's links drawn a little brighter than the web (no labels, no dimming).
	 * Pass [] to clear. Same geometry path as the selection layer, so curves line up exactly.
	 */
	setHoverLinks(linkIdx: number[]): void {
		this.hoverLinks = linkIdx.map((i) => this.data.links[i]);
		const m = this.hoverLinks.length;
		const vertsPerLink = this.lightK * 2;
		const verts = m * vertsPerLink;
		if (m === 0) {
			if (this.hoverSegments) this.hoverSegments.visible = false;
			return;
		}
		// one growable buffer pair reused across hovers (a mouse sweep must not churn GPU buffers)
		const posAttr = this.hoverGeometry?.getAttribute('position') as BufferAttribute | undefined;
		if (!this.hoverGeometry || !posAttr || posAttr.count < verts) {
			const capacity = Math.max(verts, (posAttr?.count ?? 0) * 2, 256);
			if (!this.hoverGeometry) this.hoverGeometry = new BufferGeometry();
			else this.hoverGeometry.dispose(); // frees the old GPU buffers; the object is reused
			this.hoverGeometry.setAttribute('position', new BufferAttribute(new Float32Array(capacity * 3), 3));
			this.hoverGeometry.setAttribute('color', new BufferAttribute(new Float32Array(capacity * 3), 3));
		}
		if (!this.hoverMaterial) {
			this.hoverMaterial = new LineBasicMaterial({
				vertexColors: true,
				transparent: true,
				opacity: Math.min(HOVER_LINK_OPACITY * this.lineBoost, 1),
				depthWrite: false,
			});
		}
		if (!this.hoverSegments) {
			this.hoverSegments = new LineSegments(this.hoverGeometry, this.hoverMaterial);
			this.hoverSegments.renderOrder = 1;
			this.hoverSegments.frustumCulled = false;
			this.scene.add(this.hoverSegments);
		}
		const colAttr = this.hoverGeometry.getAttribute('color') as BufferAttribute;
		const col = colAttr.array as Float32Array;
		const hsl = this.tmpHsl;
		const ink = this.tokens.linkInk ? this.tmpColB.set(this.tokens.linkInk) : null;
		const c = this.tmpColA;
		for (let k = 0; k < m; k++) {
			const l = this.hoverLinks[k];
			if (!l) continue;
			const sNode = this.data.nodes[l.source];
			if (ink) c.copy(ink);
			else {
				c.copy(sNode ? this.colorFn(sNode) : HOVER_FALLBACK_COLOR);
				c.getHSL(hsl);
				c.setHSL(hsl.h, Math.min(hsl.s * 1.1, 1), this.tokens.lightMode ? 0.4 : 0.58);
			}
			const r = c.r;
			const g = c.g;
			const b = c.b;
			let o = k * vertsPerLink * 3;
			for (let v = 0; v < vertsPerLink; v++) {
				col[o++] = r;
				col[o++] = g;
				col[o++] = b;
			}
		}
		colAttr.clearUpdateRanges();
		colAttr.addUpdateRange(0, verts * 3);
		colAttr.needsUpdate = true;
		this.hoverGeometry.setDrawRange(0, verts);
		this.hoverSegments.visible = !this.reveal;
		this.updateHoverPositions();
	}

	private updateHoverPositions(): void {
		if (!this.hoverGeometry || this.hoverLinks.length === 0) return;
		const attr = this.hoverGeometry.getAttribute('position') as BufferAttribute;
		this.fillLit(attr.array as Float32Array, this.hoverLinks);
		attr.clearUpdateRanges();
		attr.addUpdateRange(0, this.hoverLinks.length * this.lightK * 6);
		attr.needsUpdate = true;
	}

	private get ghostOpacity(): number {
		return Math.min(0.22 * this.lineBoost, 1);
	}

	private get selOpacity(): number {
		return Math.min(0.85 * this.lineBoost, 1);
	}

	private effectiveLinkOpacity(): number {
		const base = Math.min(this.baseLinkOpacity * this.brightness * (1 + 2.2 * this.linkFocus) * this.tokens.linkOpacityScale * this.lineBoost, 1) * (1 - 0.55 * this.quiet) * this.arrived;
		return this.focusActive ? base * 0.25 : base;
	}

	private syncLinkOpacity(): void {
		const opacity = this.effectiveLinkOpacity();
		if (this.linkMaterial) this.linkMaterial.opacity = opacity;
		if (this.selMaterial) this.selMaterial.opacity = this.selOpacity;
		if (this.hoverMaterial) this.hoverMaterial.opacity = Math.min(HOVER_LINK_OPACITY * this.lineBoost, 1);
		if (this.ghostMaterial && !this.reveal) this.ghostMaterial.opacity = this.ghostOpacity;
		if (this.reveal) this.syncRevealLinkOpacity(this.revealProgressUniform.value);
		else if (this.revealLinkMaterial) this.revealLinkMaterial.opacity = opacity;
	}

	// ---------- 视觉方向 ----------

	applyTokens(tokens: VisualTokens, bloomStrengthFromSettings: number): void {
		this.tokens = tokens;
		this.scene.background = new Color(tokens.background);
		this.fog.color.set(tokens.background);
		this.starfield.visible = tokens.starfield && this.starfieldEnabled && this.backdrop;
		this.syncSpace(); // 晨昼强制关背景形态层
		this.renderer.toneMapping = tokens.lightMode ? NoToneMapping : ACESFilmicToneMapping;
		this.bloomPass.enabled = tokens.bloomEnabled && this.tierBloomAllowed && bloomStrengthFromSettings > 0.001;
		this.syncNodeLook();
		if (tokens.motes && !this.motes) this.buildMotes();
		if (this.motes) this.motes.visible = tokens.motes && this.backdrop;
		this.syncLinkOpacity();
		this.recolor();
		this.buildSelLayer();
	}

	get currentTokens(): VisualTokens {
		return this.tokens;
	}

	// ---------- 深空背景形态层（v0.4：星云天幕 / 空间浮星 / 集群云雾） ----------

	/** 三层各自独立开关（0=关）；实际可见性 = 滑杆 × tokens.space × 质量档 */
	setSpace(space: SpaceSettings): void {
		this.space = { ...space };
		this.syncSpace();
	}

	private syncSpace(): void {
		const allowed = this.tokens.space && this.backdrop;
		// 星云天幕：首次开启才建+烘焙（几十 ms 一次性）；此后强度只调透明度
		const nebulaV = allowed && this.tierNebulaAllowed ? this.space.nebula : 0;
		if (nebulaV > 0.005 && !this.nebula) {
			// 体积云半径 = 图半径 ×2.6：云团包裹住图、有近有远，而非贴在无穷远球壳
			this.nebula = new NebulaDome(this.graphRadiusEstimate * 2.6);
			this.nebula.setQuality(this.tierStarScale);
			this.nebula.setPixelScale(this.pixelScale, 1600 * this.renderer.getPixelRatio());
			this.nebula.bake(this.nebulaTintA, this.nebulaTintB);
			this.sky.add(this.nebula.object);
		}
		this.nebula?.setIntensity(nebulaV);
		// 空间浮星：密度/档位变化才重建（≤1200 点，毫秒级）
		const density = allowed ? this.space.fieldStars : 0;
		if (Math.abs(density - this.fieldStarsDensity) > 1e-3) {
			this.disposeFieldStars();
			if (density > 0.005) {
				this.fieldStars = buildFieldStars(this.graphRadiusEstimate * 2.4, density, this.tierStarScale);
				this.scene.add(this.fieldStars);
			}
			this.fieldStarsDensity = density;
		}
		// 集群云雾：mobile 档关（加色大精灵的填充率风险）
		const cloudsV = allowed && this.tierCloudsAllowed ? this.space.clusterClouds : 0;
		if (cloudsV > 0.005 && !this.clouds) {
			this.clouds = new ClusterClouds();
			this.clouds.setPixelScale(this.pixelScale, 300 * this.renderer.getPixelRatio());
			this.scene.add(this.clouds.points);
			this.refreshClusterClouds(); // 暖启动坐标已就位时立即出云；否则等沉降
		}
		this.clouds?.setIntensity(cloudsV);
	}

	/** 星云染色跟配色主题（前两组色）；换主题才重烘焙 */
	setNebulaTint(hexA: string, hexB: string): void {
		if (hexA === this.nebulaTintA && hexB === this.nebulaTintB) return;
		this.nebulaTintA = hexA;
		this.nebulaTintB = hexB;
		this.nebula?.bake(hexA, hexB);
	}

	/** 布局沉降时刻由 GraphController 调用：重算簇质心/散布并重染 */
	refreshClusterClouds(): void {
		if (!this.clouds || this.data.nodes.length === 0) return;
		this.clouds.rebuild(this.data, this.reveal?.target ?? this.renderPositions, this.graphRadiusEstimate);
		const fallback = new Color('#7a87a8');
		this.clouds.recolor((i) => {
			const nd = this.data.nodes[i];
			return nd ? this.colorFn(nd) : fallback;
		});
		this.clouds.setIntensity(this.tokens.space && this.backdrop && this.tierCloudsAllowed ? this.space.clusterClouds : 0);
	}

	private disposeFieldStars(): void {
		if (!this.fieldStars) return;
		this.fieldStars.geometry.dispose();
		this.fieldStars.material.map?.dispose();
		this.fieldStars.material.dispose();
		this.scene.remove(this.fieldStars);
		this.fieldStars = null;
	}

	/** 晨昼模式的尘埃微粒：600 点、近大远小、缓慢漂移 */
	private buildMotes(): void {
		const count = 600;
		const pos = new Float32Array(count * 3);
		const R = this.graphRadiusEstimate * 2.2;
		for (let i = 0; i < count; i++) {
			pos[i * 3] = (Math.random() * 2 - 1) * R;
			pos[i * 3 + 1] = (Math.random() * 2 - 1) * R;
			pos[i * 3 + 2] = (Math.random() * 2 - 1) * R;
		}
		const geo = new BufferGeometry();
		geo.setAttribute('position', new BufferAttribute(pos, 3));
		const mat = new PointsMaterial({
			fog: false,
			color: new Color('#d8d4cb'),
			size: fieldStarSize(R) * 0.8,
			sizeAttenuation: true,
			map: createStarDiscTexture(),
			alphaTest: 0.02,
			transparent: true,
			opacity: 0.55,
			depthWrite: false,
		});
		this.motes = new Points(geo, mat);
		this.motes.renderOrder = -1;
		this.sky.add(this.motes);
	}

	// ---------- 渲染循环 ----------

	render(deltaS: number, animationDeltaS = deltaS): void {
		if (!this.reducedMotion) {
			this.starfield.rotation.y += STARFIELD_ROTATION_RAD_PER_S * deltaS;
			if (this.starfield.visible) this.twinkler.update(deltaS, this.twinkleFreq);
			if (this.nebula?.visible) this.nebula.update(deltaS);
			if (this.fieldStars) this.fieldStars.rotation.y -= STARFIELD_ROTATION_RAD_PER_S * 0.6 * deltaS; // 反向慢转 = 视差
			if (this.motes?.visible) this.motes.rotation.y -= STARFIELD_ROTATION_RAD_PER_S * 2 * deltaS;
		}
		if (!this.reducedMotion) {
			this.timeUniform.value = (this.timeUniform.value + animationDeltaS) % 10_000;
			if (this.pinHalo?.object.visible) this.pinHalo.advance(animationDeltaS);
		}
		if (this.form) {
			this.form.object.visible = this.form.visible && !this.reveal;
			this.form.advance(animationDeltaS, this.reducedMotion);
		}
		this.stepMotion(animationDeltaS);
		this.stepQuiet(animationDeltaS);
		if (this.dimAnimating) this.stepDim(deltaS);
		if (this.reveal) this.stepReveal(animationDeltaS);
		if (this.hoverSegments) this.hoverSegments.visible = !this.reveal && this.hoverLinks.length > 0;
		this.renderer.info.reset();
		if (this.composer) this.composer.render();
		else this.renderer.render(this.scene, this.camera);
	}

	/** Something on screen changes by itself this frame (reveal, focus fade). */
	get animating(): boolean {
		return this.reveal !== null || this.motion !== null || this.dimAnimating || (this.quiet > 0 && !this.signals) || !!this.form?.animating;
	}

	/** Only background motion is visible: sky rotation/twinkle, nebula, field-star or mote drift. */
	get ambientActive(): boolean {
		return this.starfield.visible || !!this.nebula?.visible || this.fieldStars !== null || !!this.motes?.visible || (!!this.form?.moving && !this.reducedMotion);
	}

	private stepDim(deltaS: number): void {
		const k = Math.min(deltaS / FOCUS_FADE_S, 1);
		let active = false;
		for (let i = 0; i < this.dimCurrent.length; i++) {
			const cur = this.dimCurrent[i] ?? 1;
			const tgt = this.dimTarget[i] ?? 1;
			const next = cur + (tgt - cur) * k;
			this.dimCurrent[i] = Math.abs(next - tgt) < 0.005 ? tgt : next;
			if (this.dimCurrent[i] !== tgt) active = true;
		}
		this.dimAnimating = active;
		if (this.nodeGeometry) {
			(this.nodeGeometry.getAttribute('aDim') as BufferAttribute).needsUpdate = true;
		}
	}

	get drawCalls(): number {
		return this.renderer.info.render.calls;
	}

	// ---------- 参数 ----------

	setBloomParams(p: { strength: number; radius: number; threshold: number }): void {
		this.bloomPass.strength = p.strength * this.brightness;
		this.bloomPass.radius = p.radius;
		this.bloomPass.threshold = p.threshold;
		this.bloomPass.enabled = this.tokens.bloomEnabled && this.tierBloomAllowed && p.strength > 0.001;
		this.syncNodeLook();
	}

	getBloomStrength(): number {
		return this.bloomPass.enabled ? this.bloomPass.strength : 0;
	}

	setBloomStrength(v: number): void {
		this.bloomPass.strength = v * this.brightness;
		const enabled = this.tokens.bloomEnabled && this.tierBloomAllowed && v > 0.001;
		if (enabled === this.bloomPass.enabled) return;
		this.bloomPass.enabled = enabled;
		this.syncNodeLook();
	}

	/** Quality tier: post chain, MSAA, pixel ratio, bloom gate, star density, curve segments, background budget. */
	applyTier(tier: QualityTier, bloomStrengthFromSettings: number): void {
		const prev = this.tier;
		this.tier = tier;
		this.tierBloomAllowed = tier.bloomAllowed;
		this.bloomScale = tier.bloomScale;
		this.bloomPass.enabled = this.tokens.bloomEnabled && this.tierBloomAllowed && bloomStrengthFromSettings > 0.001;
		// 星空按档位密度重建（一次性，毫秒级）——only when the density actually changes
		if (prev.starScale !== tier.starScale) this.rebuildStarfield(tier.starScale);
		// 曲线段数换档：几何重建 + 重染 + 高亮层重建（一次性）
		this.tierLinkSegs = tier.linkSegments;
		if (this.linkGeometry && segsFor(this.linkCurvature, this.tierLinkSegs) !== this.linkK) {
			this.buildLinkLayer();
			this.recolor();
			this.buildSelLayer();
			this.setHoverLinks([]);
			if (this.reveal) this.activateRevealLinkLayer(this.reveal.target);
			else this.updatePositions();
		}
		// 背景层预算：星云 sprite 密度 / 浮星密度缩放 / 云雾开关
		this.tierCloudsAllowed = tier.clusterCloudsAllowed;
		this.tierNebulaAllowed = tier.nebulaAllowed;
		if (this.tierStarScale !== tier.starScale) {
			this.tierStarScale = tier.starScale;
			if (this.nebula) {
				this.nebula.setQuality(tier.starScale);
				this.nebula.bake(this.nebulaTintA, this.nebulaTintB); // 按新密度重生成云团
			}
			this.fieldStarsDensity = -1; // 强制按新档位缩放重建浮星
		}
		this.syncSpace();
		this.clouds?.setIntensity(this.tokens.space && this.backdrop && this.tierCloudsAllowed ? this.space.clusterClouds : 0);
		this.resize(this.lastW, this.lastH); // pixel ratio, composer/MSAA and point uniforms follow the tier
		this.syncNodeLook();
	}

	/** Governor's dynamic resolution (1, 0.85, 0.7 of the tier's pixel ratio). */
	setRenderScale(scale: number): void {
		if (scale === this.renderScale) return;
		this.renderScale = scale;
		this.resize(this.lastW, this.lastH);
	}

	setLinkOpacity(v: number): void {
		this.baseLinkOpacity = v;
		this.syncLinkOpacity();
	}

	setNodeScale(v: number): void {
		this.nodeScale = v;
		const u = this.nodeMaterial?.uniforms['uSizeMul'];
		if (u) u.value = v;
		this.syncPinHalo();
	}

	/** 星空背景开关（用户选项）；深空模式下由它最终决定星空可见性 */
	setStarfieldEnabled(on: boolean): void {
		this.starfieldEnabled = on;
		this.starfield.visible = on && this.tokens.starfield && this.backdrop;
	}

	/** Master switch: stars, nebula, dust and the scenery of a form. Notes and their links stay. */
	setBackdrop(on: boolean): void {
		this.backdrop = on;
		this.starfield.visible = on && this.starfieldEnabled && this.tokens.starfield;
		if (this.motes) this.motes.visible = on && this.tokens.motes;
		this.form?.setScenery(on);
		this.syncSpace();
	}

	// ---------- form looks ----------

	/** Notes are leaving their places: take the drawing away until they arrive. */
	hideForm(): void {
		this.form?.hide();
	}

	/** A composition is on screen but its threads are not (something hid them and nothing drew them again). */
	get formMissing(): boolean {
		return !!this.data.sculpture && !!this.data.clusters?.targets && !this.form?.visible;
	}

	/** Notes have arrived: draw the threads and the scenery of the current form (or remove them). */
	showForm(grow = true): void {
		const { sculpture, clusters } = this.data;
		if (!sculpture || !clusters?.targets) {
			this.form?.clear();
			return;
		}
		if (!this.form) {
			this.form = new FormLayer(this.depthUniforms);
			this.scene.add(this.form.object);
		}
		this.form.setPixelScale(this.pixelScale, this.renderer.getPixelRatio());
		this.form.setScenery(this.backdrop);
		this.form.build(sculpture, clusters.targets, this.renderPositions, this.fit, this.formPalette(), grow && !this.reducedMotion);
	}

	setFormLook(strength: number, speed: number): void {
		this.formStrength = strength;
		this.form?.setStrength(strength * this.lineBoost * this.brightness);
		this.form?.setSpeed(speed);
		this.formSpeed = speed;
	}

	/** Overall light: threads, links, glow and the notes themselves. */
	setBrightness(v: number): void {
		const bloom = this.bloomPass.strength / this.brightness;
		this.brightness = v;
		this.bloomPass.strength = bloom * v;
		this.form?.setStrength(this.formStrength * this.lineBoost * v);
		this.syncLinkOpacity();
		this.syncNodeLook();
	}

	/** The sky turns along with the camera, so only the picture seems to turn. */
	setSkyTurn(turn: Quaternion): void {
		this.sky.quaternion.copy(turn);
	}

	private brightness = 1;
	private formStrength = 0.9;
	private formSpeed = 1;

	/** Topics and their share of the notes, for the dial. */
	topicShares: () => FormPalette['shares'] = () => [];

	private formPalette(): FormPalette {
		this.form?.setStrength(this.formStrength * this.lineBoost * this.brightness);
		this.form?.setSpeed(this.formSpeed);
		const none = new Color('#7a87a8');
		return { shares: this.topicShares(), light: this.tokens.lightMode, color: (i) => {
			const node = this.data.nodes[threadNote(this.data.clusters, i)];
			return node ? this.colorFn(node) : none;
		} };
	}

	/** Move the middle of the scene `px` pixels to the right, out from under the panel. */
	setShift(px: number): void {
		if (px === this.shift) return;
		this.shift = px;
		this.syncShift();
	}

	private syncShift(): void {
		if (this.shift) this.camera.setViewOffset(this.lastW, this.lastH, -this.shift, 0, this.lastW, this.lastH);
		else this.camera.clearViewOffset(); // both refresh the projection matrix
	}

	resize(w: number, h: number): void {
		if (w < 2 || h < 2) return;
		this.lastW = w;
		this.lastH = h;
		this.camera.aspect = w / h;
		this.syncShift();
		const dpr = this.devicePixelRatio;
		const pr = tierPixelRatio(this.tier, dpr, w, h, this.renderScale);
		if (pr !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(pr);
		this.renderer.setSize(w, h);
		const boost = Math.min(Math.max(pr / Math.max(dpr, 0.5), 1), 2);
		if (boost !== this.lineBoost) {
			this.lineBoost = boost;
			this.syncLinkOpacity();
		}
		this.syncComposer();
		const physH = h * this.renderer.getPixelRatio();
		this.pixelScale = physH / (2 * Math.tan(((this.camera.fov / 2) * Math.PI) / 180));
		const u = this.nodeMaterial?.uniforms['uPixelScale'];
		if (u) u.value = this.pixelScale;
		this.pinHalo?.setPixelScale(this.pixelScale);
		this.form?.setPixelScale(this.pixelScale, this.renderer.getPixelRatio());
		this.form?.setStrength(this.formStrength * this.lineBoost * this.brightness);
		this.clouds?.setPixelScale(this.pixelScale, 300 * this.renderer.getPixelRatio());
		this.nebula?.setPixelScale(this.pixelScale, 1600 * this.renderer.getPixelRatio());
		this.syncNodeLook();
	}

	/** Drawing-buffer pixel ratio actually in use (tier × governor scale). */
	get pixelRatio(): number {
		return this.renderer.getPixelRatio();
	}

	// ---------- 拾取与投影 ----------

	/** 与 vertex shader 相同的径向展开；只对实际查询的节点计算，不做每帧 O(N) 扫描。 */
	private displayPosition(i: number, out: Vector3): Vector3 {
		const reveal = this.reveal;
		const positions = reveal?.target ?? this.renderPositions;
		const x = positions[i * 3] ?? 0;
		const y = positions[i * 3 + 1] ?? 0;
		const z = positions[i * 3 + 2] ?? 0;
		if (!reveal) return out.set(x, y, z);
		const scale = revealScale(this.revealProgressUniform.value, Math.hypot(x, y, z), reveal.maxR);
		return out.set(x * scale, y * scale, z * scale);
	}

	/** 投影到屏幕逻辑像素；z>1 = 在镜头后 */
	projectNode(i: number, w: number, h: number): { x: number; y: number; behind: boolean } {
		this.displayPosition(i, this.projVec);
		this.projVec.project(this.camera);
		return {
			x: ((this.projVec.x + 1) / 2) * w,
			y: ((1 - this.projVec.y) / 2) * h,
			behind: this.projVec.z > 1,
		};
	}

	/** 屏幕空间最近邻拾取（O(n) 仅在点击/节流 hover 时跑；零分配 + 平方距离） */
	pickNearest(px: number, py: number, w: number, h: number, maxPx: number): number {
		let best = -1;
		let bestDistSq = maxPx * maxPx;
		const halfW = w * 0.5;
		const halfH = h * 0.5;
		const vec = this.projVec;
		const cam = this.camera;
		const count = this.data.nodes.length;
		for (let i = 0; i < count; i++) {
			this.displayPosition(i, vec);
			vec.project(cam);
			if (vec.z > 1) continue;
			const dx = (vec.x + 1) * halfW - px;
			const dy = (1 - vec.y) * halfH - py;
			const d2 = dx * dx + dy * dy;
			if (d2 < bestDistSq) {
				bestDistSq = d2;
				best = i;
			}
		}
		return best;
	}

	nodeRadius(i: number): number {
		return this.sizes[i] ?? NODE_BASE_RADIUS;
	}

	// ---------- Overlay layers (Mindscape pulse effects) ----------

	addObject(obj: Object3D): void {
		this.scene.add(obj);
	}

	removeObject(obj: Object3D): void {
		this.scene.remove(obj);
	}

	/** Layout coordinates → the ones on screen. */
	private shown(path: Float32Array | null | undefined): Float32Array | null {
		if (!path?.length || !this.form?.visible) return null;
		const { center, scale } = this.fit;
		return path.map((v, i) => (v - center[i % 3]!) * scale);
	}

	/** Way of a signal along the threads of the open form. */
	signalRoute(from: number, to: number): Float32Array | null {
		const { sculpture, clusters } = this.data;
		return sculpture && clusters ? this.shown(routeBetween(sculpture, clusters, from, to)) : null;
	}

	/** Signature line of the topic a note belongs to. */
	topicLine(node: number): Float32Array | null {
		const { sculpture, clusters } = this.data;
		return this.shown(sculpture?.accents[clusters?.cluster[node] ?? -1]);
	}

	/** Middle and axis of the open form. */
	formAxis(): { centre: Vector3; axis: Vector3 } {
		const { center, scale } = this.fit;
		const clusters = this.data.clusters;
		const centre = clusters ? this.nodePosition(clusters.hubs[0]!, new Vector3()) : new Vector3(-center[0] * scale, -center[1] * scale, -center[2] * scale);
		return { centre, axis: new Vector3(...(this.data.sculpture?.axis ?? [0, 1, 0])) };
	}

	/** An agent is at work: notes, links and threads step back a little so that the signal leads the eye. */
	setSignals(on: boolean): void {
		this.form?.setSignals(on);
		this.signals = on;
	}

	private stepQuiet(deltaS: number): void {
		const to = this.signals && !this.tokens.lightMode ? 1 : 0;
		if (this.quiet === to) return;
		const next = this.quiet + (to - this.quiet) * Math.min(deltaS * 5, 1);
		this.quiet = Math.abs(next - to) < 0.01 ? to : next;
		this.syncNodeLook();
		this.syncLinkOpacity();
	}

	private signals = false;
	private quiet = 0;

	/** Link curvature slider value (0..1) as currently rendered. */
	get linkCurvatureAmount(): number {
		return this.linkCurvature;
	}

	/** Physical pixels per world unit at distance 1 (matches the node shader's uPixelScale). */
	get pointPixelScale(): number {
		return this.pixelScale;
	}

	nodePosition(i: number, out: Vector3): Vector3 {
		return this.displayPosition(i, out);
	}

	nodeColorHex(i: number): string {
		const node = this.data.nodes[i];
		return node ? `#${this.colorFn(node).getHexString()}` : '#9aa4b2';
	}

	cameraDistanceTo(i: number): number {
		this.displayPosition(i, this.projVec);
		return this.camera.position.distanceTo(this.projVec);
	}

	// ---------- 销毁合同 ----------

	private disposeGraphObjects(): void {
		if (this.nodePoints) this.scene.remove(this.nodePoints);
		if (this.linkSegments) this.scene.remove(this.linkSegments);
		if (this.selSegments) {
			this.scene.remove(this.selSegments);
			this.selGeometry?.dispose();
			this.selMaterial?.dispose();
			this.selSegments = null;
			this.selGeometry = null;
			this.selMaterial = null;
		}
		if (this.ghostSegments) {
			this.scene.remove(this.ghostSegments);
			this.ghostGeometry?.dispose();
			this.ghostMaterial?.dispose();
			this.ghostSegments = null;
			this.ghostGeometry = null;
			this.ghostMaterial = null;
		}
		if (this.hoverSegments) {
			this.scene.remove(this.hoverSegments);
			this.hoverGeometry?.dispose();
			this.hoverMaterial?.dispose();
			this.hoverSegments = null;
			this.hoverGeometry = null;
			this.hoverMaterial = null;
			this.hoverLinks = [];
		}
		this.nodeGeometry?.dispose();
		this.nodeMaterial?.dispose();
		this.linkGeometry?.dispose();
		this.linkMaterial?.dispose();
		this.revealLinkMaterial?.dispose();
		this.revealSelMaterial?.dispose();
		this.nodePoints = null;
		this.linkSegments = null;
		this.nodeGeometry = null;
		this.linkGeometry = null;
		this.nodeMaterial = null;
		this.linkMaterial = null;
		this.revealLinkMaterial = null;
		this.revealSelMaterial = null;
	}

	/** 销毁合同：composer 目标 → 场景资源 → renderer → 强制丢上下文 */
	dispose(): void {
		this.form?.dispose();
		this.disposeGraphObjects();
		disposeStarfield(this.starfield);
		this.sky.remove(this.starfield);
		this.disposeFieldStars();
		if (this.nebula) {
			this.nebula.dispose();
			this.sky.remove(this.nebula.object);
			this.nebula = null;
		}
		if (this.clouds) {
			this.clouds.dispose();
			this.scene.remove(this.clouds.points);
			this.clouds = null;
		}
		this.disposeMotes();
		if (this.pinHalo) {
			this.scene.remove(this.pinHalo.object);
			this.pinHalo.dispose();
			this.pinHalo = null;
		}
		this.bloomPass.dispose();
		this.outputPass.dispose();
		this.renderPass.dispose();
		this.composer?.dispose();
		this.composer = null;
		this.renderer.dispose();
		try {
			this.renderer.forceContextLoss();
		} catch {
			// 上下文可能已丢失
		}
		this.renderer.domElement.remove();
	}
}
