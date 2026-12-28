import { boundedTagHubLimit } from './data/tagLens';
import type { ControlScheme } from './interactions/controlScheme';
import { isControlScheme } from './interactions/controlScheme';
import { QUALITY_PREFS, type QualityPref } from './quality/tiers';
import { LANGS, type LangPref } from './i18n';
import { FORMS, type FormId } from './layout/forms';
import { emptyAtlas, readAtlas, type Atlas } from './layout/atlas';
import type { StylePreset } from './render/stylePresets';

/** Quality settings schema: 2 = Low/Balanced/High/Ultra (1.1). Absent = the old high/low pair. */
export const QUALITY_SCHEMA = 2;

/**
 * Saved quality → current scale. The old 'low' was DPR 1 with bloom kept, which is what Balanced
 * is now (the new Low drops the post chain entirely); 'high', 'mobile' and 'auto' keep their meaning.
 */
export function migrateQuality(raw: unknown, schema: unknown): QualityPref {
	const v = QUALITY_PREFS.includes(raw as QualityPref) ? (raw as QualityPref) : 'auto';
	if (schema !== QUALITY_SCHEMA && v === 'low') return 'balanced';
	return v;
}

export interface BloomSettings {
	strength: number;
	radius: number;
	threshold: number;
}

export interface PhysicsSettings {
	repel: number; // 正值，布局内取负作 charge
	linkDistance: number;
	linkStrength: number; // 倍率：1 = d3 默认（1/min(端点度数)）
	centerPull: number;
	flatten: number; // 0=球体，>0=Y 轴压扁 → 银河盘
	coreGravity: number; // 径向核心引力：致密亮核（度数加权）；可为负=向外爆发（超新星）
	spiral: number; // 切向旋臂力：0=无臂
	/** Brain-shaped layout: pull onto two ellipsoid hemispheres (0 = off). */
	cortex: number;
	/** Constellation: main notes around the centre, each with its own side notes (0 = off). */
	cluster: number;
}

export type SizeBy = 'degree' | 'fileSize' | 'uniform';

/** Node drawing: glowing orb, core with a thin ring, or a flat dot. */
export type NodeStyle = 'orb' | 'core' | 'dot';
export const NODE_STYLES: readonly NodeStyle[] = ['core', 'orb', 'dot'];

/** Note names in the 3D view: none, only main notes, or more of them while zooming in. */
export type LabelMode = 'off' | 'main' | 'zoom';
export const LABEL_MODES: readonly LabelMode[] = ['off', 'main', 'zoom'];

/** Frame rate of the slow idle rotation; everything you do yourself always runs at the display rate. */
export type CruiseFps = 30 | 60 | 0;
export const CRUISE_FPS: readonly CruiseFps[] = [30, 60, 0];

/** Seconds of quiet before the view returns to its centre; one step above the longest = it stays where you left it. */
export const RESUME_DELAY = { min: 1, max: 60, never: 61, step: 1 } as const;

export interface LookSettings {
	nodeSize: number; // 倍率
	linkOpacity: number;
	linkCurve: number; // 连线弯曲 0–1（0=直线，几何退化为单段，与旧行为等价）
	twinkle: number; // 亮星眨眼频率（0=关）
	sizeBy: SizeBy; // 节点「质量」依据
	nodeStyle: NodeStyle;
	/** Calm links 0–1: only the skeleton stays bright, the rest is hushed until you point at a note. */
	linkFocus: number;
	/** The far side fades 0–1. */
	depth: number;
	/** Composition of the notes (forms.ts); 'none' = the forces decide. */
	form: FormId;
	/** Strength of a form's threads 0–1. */
	fibres: number;
	/** Movement inside a form 0–2 (0 = still). */
	motion: number;
}

/** 深空背景形态层（v0.4）：三层各自独立开关（0=关），预设给组合，用户可逐层自定义 */
export interface SpaceSettings {
	nebula: number; // 星云天幕强度 0–1（一次性烘焙纹理，强度只调透明度）
	fieldStars: number; // 空间浮星密度 0–1（体积内散布，近大远小视差）
	clusterClouds: number; // 集群云雾强度 0–1（稠密星团上的彩色云团）
}

/** The tunable part of a look. */
export interface LookState {
	bloom: BloomSettings;
	physics: PhysicsSettings;
	look: LookSettings;
	space: SpaceSettings;
	starfield: boolean;
}

export type VisualPreset = 'deep-space' | 'adaptive';

/** Backdrop surface chosen by the active style preset: space tokens, light paper, or theme-following ink. */
export type Surface = 'space' | 'paper' | 'ink';
export const SURFACES: readonly Surface[] = ['space', 'paper', 'ink'];

/** Global theme applied across the control panel, overlays, and every style preset. */
export type ThemeMode = 'soft-dark' | 'oled' | 'light' | 'tinted-light';
export const THEME_MODES: readonly ThemeMode[] = ['soft-dark', 'oled', 'light', 'tinted-light'];

/** Auto-orbit axis/direction mode (zero extra GPU cost). */
export type CruiseMode = 'cinema' | 'spin' | 'spiral' | 'drone' | 'crane' | 'dolly' | 'figure8' | 'pendulum' | 'breathe' | 'horizontal' | 'horizontal-rev' | 'vertical' | 'diagonal' | 'auto';
export const CRUISE_MODES: readonly CruiseMode[] = ['cinema', 'spin', 'spiral', 'drone', 'crane', 'dolly', 'figure8', 'pendulum', 'breathe', 'horizontal', 'horizontal-rev', 'vertical', 'diagonal', 'auto'];

/** Pivot point used as the center of auto-orbit rotation. */
export type CruisePivot = 'center' | 'selected' | 'node';
export const CRUISE_PIVOTS: readonly CruisePivot[] = ['center', 'selected', 'node'];

/** Curated tint swatches for soft-dark and tinted-light themes. */
export const THEME_TINT_SWATCHES: readonly string[] = ['#5b84c4', '#c9975a', '#5f9a78', '#8e74c4', '#d17b6f'];

/** Motion preference: follow the operating system, or decide here. */
export type MotionPref = 'auto' | 'reduced' | 'full';
export const MOTION_PREFS: readonly MotionPref[] = ['auto', 'reduced', 'full'];

/** Where a note opens from the 3D view (Obsidian pane types). */
export type OpenIn = 'tab' | 'split' | 'window';
export const OPEN_IN: readonly OpenIn[] = ['tab', 'split', 'window'];

export const LABEL_SCALE = { min: 0.8, max: 1.6, step: 0.1 } as const;

export interface TourSettings {
	speed: number; // 漫游/连接两篇的飞行速度倍率
}

export interface GalaxySettings {
	bloom: BloomSettings;
	physics: PhysicsSettings;
	look: LookSettings;
	space: SpaceSettings;
	cruise: boolean;
	cruiseSpeed: number; // 巡航角速度倍率（当前外观）
	/** Speed chosen in each look; a look that is missing moves at its own pace. */
	speeds: Record<string, number>;
	/** Soft sound while a look opens. */
	sound: boolean;
	soundVolume: number;
	/** Auto-orbit axis and direction mode. */
	cruiseMode: CruiseMode;
	/** Auto-orbit center target: whole graph center, selected note, or a pinned note. */
	cruisePivot: CruisePivot;
	/** Note path or name used when cruisePivot is 'node' (e.g. 'Ben.md'). */
	cruisePivotNode: string;
	/** Seconds of quiet before the view glides back to its centre and turns again (RESUME_DELAY.never = never). */
	resumeDelayS: number;
	cruiseFps: CruiseFps;
	/** Instrument ring around the pinned centre note. */
	pinHalo: boolean;
	/** Global visual theme for the panel and all style presets. */
	themeMode: ThemeMode;
	/** Accent/backdrop tint color (#rrggbb) used by soft-dark and tinted-light themes. */
	themeTint: string;
	/** Camera control scheme: core-graph-like ('graph') or upstream orbit-first ('orbit'). */
	controlScheme: ControlScheme;
	/** Auto-orbit around a node after clicking it. */
	focusOrbit: boolean;
	/** Backdrop surface set by the active style preset. */
	surface: Surface;
	/** The one-time "import Galaxy View settings" notice was shown. */
	galaxyImportOffered: boolean;
	showUnresolved: boolean;
	showOrphans: boolean;
	/** 标签探索总闸：读取笔记标签并显示 chips；默认不增加 hub 节点。 */
	showTags: boolean;
	/** 当前 Tag Lens 的标签节点 id（tag:#...）；null=未激活 */
	tagLens: string | null;
	/** 按笔记首个标签着色；showTags 关闭时不生效。 */
	colorByTag: boolean;
	/** 可选 top-N 标签 hub；只有 showTags 同时开启才进入图与布局。 */
	showTagHubs: boolean;
	/** 标签 hub 数量硬限制 5–50。 */
	tagHubLimit: number;
	/** 过滤·主：被点灭的顶层文件夹（面板图例）；空数组=全显示 */
	hiddenFolders: string[];
	/** 过滤·逃生口：文本查询，只给图例表达不了的横切模式（散落各处的 Index 等）。语法见 data/noteFilter.ts */
	filterQuery: string;
	/** 幽灵边：Constellation 伴侣插件的待确认链接建议（虚线；接受后自动变实线） */
	showGhostEdges: boolean;
	/** Master switch for everything behind the notes, in every look. */
	backdrop: boolean;
	/** What the user changed in each look; a look comes back the way it was left. */
	lookOverrides: Record<string, LookState>;
	/** 深空星空背景开关（用户选项） */
	showStarfield: boolean;
	labelMode: LabelMode;
	colorTheme: string;
	/** Rendering quality: auto (GPU pick + governor) or a manual tier; mobile on desktop = simulation. */
	qualityOverride: QualityPref;
	/** Schema of qualityOverride (see migrateQuality). */
	qualitySchema: number;
	preset: VisualPreset;
	/** 当前激活的风格预设 id（面板「由 X 设定 / 已自定义」标记用） */
	activePreset: string;
	/** 用户保存的自定义预设（可排序/删除） */
	customPresets: import('./render/stylePresets').StylePreset[];
	/** UI language: auto follows Obsidian (see src/i18n), or one of the 12 supported codes. */
	language: LangPref;
	/** 面板各折叠分区的展开状态（稳定 sectionId → 是否展开） */
	panelSections: Record<string, boolean>;
	/** 浮动面板宽度（px，可拖右边缘调整） */
	panelWidth: number;
	/** 首屏提示是否已看过（看过后不再默认弹出） */
	hintsSeen: boolean;
	/** 选中时高亮的关联深度：1=一度邻居，2=含二度（分级调暗） */
	selectionDepth: 1 | 2;
	/** 巡游/自动驾驶（v0.3） */
	tour: TourSettings;
	/** 从 .obsidian/graph.json 一次性导入的 2D 配色（可在面板重新导入） */
	colorGroups: import('./settings/graphJsonImport').ColorGroup[];
	motion: MotionPref;
	/** Lights along the links of the selected note. */
	linkFlow: boolean;
	openIn: OpenIn;
	/** The camera follows the note that is opened elsewhere in Obsidian. */
	followActive: boolean;
	/** Multiplier for the note names in the 3D view. */
	labelScale: number;
	/** 沉降坐标缓存：暖启动用（id → [x,y,z]） */
	positionCache: Record<string, [number, number, number]>;
	/** Overall light of threads, links, notes and glow (BRIGHTNESS); agent signals keep theirs. */
	brightness: number;
	/** How far similar topic colours are pulled apart, 0–1. */
	colorSpread: number;
	/** Tell colours apart by lightness and blue-yellow too (red-green blindness). */
	colorBlind: boolean;
	/** What the graph remembers so that it keeps its shape while the vault grows. */
	atlas: Atlas;
}

export const BRIGHTNESS = { min: 0.3, max: 1.7, step: 0.05 } as const;

// New installs start with the Minimal look (stylePresets.ts, 'minimal')
export const DEFAULT_SETTINGS: GalaxySettings = {
	bloom: { strength: 0, radius: 0.3, threshold: 0.3 },
	physics: { repel: 120, linkDistance: 30, linkStrength: 0.8, centerPull: 0.01, flatten: 0, coreGravity: 0, spiral: 0, cortex: 0, cluster: 0.8 },
	look: { nodeSize: 1.25, linkOpacity: 0.2, linkCurve: 0.18, twinkle: 0, sizeBy: 'degree', nodeStyle: 'core', linkFocus: 0.75, depth: 0.55, form: 'none', fibres: 0.9, motion: 1 },
	space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
	// Every look moves in its own way from the start; a saved choice stays as it is.
	cruise: true,
	cruiseSpeed: 1,
	speeds: {},
	sound: false,
	soundVolume: 0.5,
	cruiseMode: 'cinema',
	cruisePivot: 'center',
	cruisePivotNode: '',
	resumeDelayS: 6,
	cruiseFps: 60,
	pinHalo: true,
	themeMode: 'soft-dark',
	themeTint: '#5b84c4',
	controlScheme: 'graph',
	focusOrbit: false,
	surface: 'space',
	galaxyImportOffered: false,
	showUnresolved: false,
	showOrphans: true,
	showTags: false,
	tagLens: null,
	colorByTag: false,
	showTagHubs: false,
	tagHubLimit: 20,
	hiddenFolders: [],
	filterQuery: '',
	// 默认关：ghost 幽灵边依赖 Constellation 伴侣插件（尚未正式发布），随 0.4.0 发布但先不打扰普通用户
	showGhostEdges: false,
	backdrop: true,
	lookOverrides: {},
	showStarfield: false,
	labelMode: 'main',
	colorTheme: 'imported',
	qualityOverride: 'auto',
	qualitySchema: QUALITY_SCHEMA,
	preset: 'deep-space',
	activePreset: 'minimal',
	customPresets: [],
	language: 'auto',
	panelSections: {},
	panelWidth: 300,
	hintsSeen: false,
	selectionDepth: 1,
	tour: { speed: 1 },
	colorGroups: [],
	motion: 'auto',
	linkFlow: true,
	openIn: 'tab',
	followActive: false,
	labelScale: 1,
	positionCache: {},
	brightness: 1,
	colorSpread: 0,
	colorBlind: false,
	atlas: emptyAtlas(),
};

/** Looks of earlier versions that were too close to another one. */
export const RETIRED_LOOKS: readonly string[] = ['hologram', 'synapse', 'deepfield', 'paper', 'ink', 'spiral', 'orbits', 'nebula', 'fireworks'];

/** Where a removed look moves to: the user's values stay, only the name they hang on changes. */
const NEAREST_LOOK: Readonly<Record<string, string>> = { spiral: 'galaxy', orbits: 'galaxy', nebula: 'supernova', fireworks: 'supernova' };

const finite = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function formOptions(look: Record<string, unknown> | undefined): Pick<LookSettings, 'form' | 'fibres' | 'motion'> {
	const d = DEFAULT_SETTINGS.look;
	return {
		form: FORMS.includes(look?.['form'] as FormId) ? (look?.['form'] as FormId) : 'none',
		fibres: Math.min(Math.max(finite(look?.['fibres'], d.fibres), 0), 1),
		motion: Math.min(Math.max(finite(look?.['motion'], d.motion), 0), 2),
	};
}

/** Numbers and choices of a stored or imported look; what is missing or broken stays off. */
export function readLookState(raw: unknown): LookState | null {
	if (!raw || typeof raw !== 'object') return null;
	const p = raw as Record<string, unknown>;
	const part = (k: string): Record<string, unknown> | null => (p[k] && typeof p[k] === 'object' ? (p[k] as Record<string, unknown>) : null);
	const [bloom, physics, look, space] = [part('bloom'), part('physics'), part('look'), part('space') ?? {}];
	if (!bloom || !physics || !look) return null;
	const n = (o: Record<string, unknown>, k: string, off = 0) => finite(o[k], off);
	return {
		bloom: { strength: n(bloom, 'strength'), radius: n(bloom, 'radius', 0.3), threshold: n(bloom, 'threshold', 0.3) },
		physics: {
			repel: n(physics, 'repel', 170),
			linkDistance: n(physics, 'linkDistance', 55),
			linkStrength: n(physics, 'linkStrength', 1),
			centerPull: n(physics, 'centerPull', 0.03),
			flatten: n(physics, 'flatten'),
			coreGravity: n(physics, 'coreGravity'),
			spiral: n(physics, 'spiral'),
			cortex: n(physics, 'cortex'),
			cluster: n(physics, 'cluster'),
		},
		look: {
			nodeSize: n(look, 'nodeSize', 1),
			linkOpacity: n(look, 'linkOpacity', 0.14),
			linkCurve: n(look, 'linkCurve'),
			twinkle: n(look, 'twinkle'),
			sizeBy: (['degree', 'fileSize', 'uniform'] as const).find((v) => v === look['sizeBy']) ?? 'degree',
			nodeStyle: NODE_STYLES.find((v) => v === look['nodeStyle']) ?? 'orb',
			linkFocus: n(look, 'linkFocus'),
			depth: n(look, 'depth'),
			...formOptions(look),
		},
		space: { nebula: n(space, 'nebula'), fieldStars: n(space, 'fieldStars'), clusterClouds: n(space, 'clusterClouds') },
		starfield: p['starfield'] === true,
	};
}

/** A saved look, from the settings file or from an exported one. */
export function readPreset(raw: unknown): StylePreset | null {
	const state = readLookState(raw);
	const p = raw as Partial<Record<keyof StylePreset, unknown>>;
	if (!state || typeof p.id !== 'string') return null;
	const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 60) : p.id;
	return {
		...state,
		id: p.id,
		name,
		nameEn: typeof p.nameEn === 'string' ? p.nameEn.slice(0, 60) : name,
		theme: typeof p.theme === 'string' ? p.theme : 'imported',
		surface: SURFACES.find((v) => v === p.surface),
		...(typeof p.frameElevDeg === 'number' ? { frameElevDeg: finite(p.frameElevDeg, 18) } : {}),
		...(typeof p.frameSide === 'number' ? { frameSide: finite(p.frameSide, 0.35) } : {}),
		...(typeof p.frameTurnDeg === 'number' ? { frameTurnDeg: finite(p.frameTurnDeg, 0) } : {}),
		...(typeof p.frameZoom === 'number' ? { frameZoom: Math.min(Math.max(finite(p.frameZoom, 1), 0.5), 2) } : {}),
		...(typeof p.swingDeg === 'number' ? { swingDeg: Math.min(Math.max(finite(p.swingDeg, 0), 0), 180) } : {}),
	};
}

/** True when two looks would be drawn the same way. */
export function sameLook(a: LookState, b: LookState): boolean {
	const same = (x: object, y: object): boolean =>
		Object.entries(x).every(([k, v]) => {
			const w = (y as Record<string, unknown>)[k];
			return typeof v === 'number' && typeof w === 'number' ? Math.abs(v - w) < 1e-4 : v === w;
		});
	return a.starfield === b.starfield && same(a.bloom, b.bloom) && same(a.physics, b.physics) && same(a.look, b.look) && same(a.space, b.space);
}

export function lookStateOf(s: Pick<GalaxySettings, 'bloom' | 'physics' | 'look' | 'space' | 'showStarfield'>): LookState {
	return { bloom: { ...s.bloom }, physics: { ...s.physics }, look: { ...s.look }, space: { ...s.space }, starfield: s.showStarfield };
}

/** Text of an export file: `{"mindscapeLooks": [...]}`. Returns the usable looks in it. */
export function parseLooks(text: string): StylePreset[] {
	try {
		const doc = JSON.parse(text) as { mindscapeLooks?: unknown };
		const list = Array.isArray(doc) ? (doc as unknown[]) : Array.isArray(doc.mindscapeLooks) ? (doc.mindscapeLooks as unknown[]) : [];
		return list.map(readPreset).filter((p): p is StylePreset => p !== null).slice(0, 100);
	} catch {
		return [];
	}
}

function mergeOverrides(raw: unknown): Record<string, LookState> {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
	const out: Record<string, LookState> = {};
	for (const [id, v] of Object.entries(raw)) {
		const state = readLookState(v);
		if (state && !RETIRED_LOOKS.includes(id)) out[id] = state;
	}
	return out;
}

export function mergeSettings(saved: unknown): GalaxySettings {
	const d = DEFAULT_SETTINGS;
	const s = (saved ?? {}) as Partial<Record<keyof GalaxySettings, Record<string, unknown>>>;
	const sv = (saved ?? {}) as Partial<Record<keyof GalaxySettings, unknown>> & {
		cruise?: unknown;
		showUnresolved?: unknown;
		preset?: unknown;
		colorGroups?: unknown[];
		positionCache?: unknown;
	};
	const num = (v: unknown, fallback: number) => (typeof v === 'number' && isFinite(v) ? v : fallback);
	return {
		bloom: {
			strength: num(s.bloom?.['strength'], d.bloom.strength),
			radius: num(s.bloom?.['radius'], d.bloom.radius),
			threshold: num(s.bloom?.['threshold'], d.bloom.threshold),
		},
		physics: {
			repel: num(s.physics?.['repel'], d.physics.repel),
			linkDistance: num(s.physics?.['linkDistance'], d.physics.linkDistance),
			linkStrength: num(s.physics?.['linkStrength'], d.physics.linkStrength),
			centerPull: num(s.physics?.['centerPull'], d.physics.centerPull),
			flatten: num(s.physics?.['flatten'], d.physics.flatten),
			coreGravity: num(s.physics?.['coreGravity'], d.physics.coreGravity),
			spiral: num(s.physics?.['spiral'], d.physics.spiral),
			cortex: num(s.physics?.['cortex'], d.physics.cortex),
			cluster: num(s.physics?.['cluster'], s.physics ? 0 : d.physics.cluster),
		},
		look: {
			nodeSize: num(s.look?.['nodeSize'], d.look.nodeSize),
			linkOpacity: num(s.look?.['linkOpacity'], d.look.linkOpacity),
			linkCurve: num(s.look?.['linkCurve'], d.look.linkCurve),
			twinkle: num(s.look?.['twinkle'], d.look.twinkle),
			sizeBy: (['degree', 'fileSize', 'uniform'] as const).includes(s.look?.['sizeBy'] as SizeBy)
				? (s.look?.['sizeBy'] as SizeBy)
				: d.look.sizeBy,
			nodeStyle: NODE_STYLES.includes(s.look?.['nodeStyle'] as NodeStyle) ? (s.look?.['nodeStyle'] as NodeStyle) : s.look ? 'orb' : d.look.nodeStyle,
			linkFocus: num(s.look?.['linkFocus'], s.look ? 0 : d.look.linkFocus),
			depth: num(s.look?.['depth'], s.look ? 0 : d.look.depth),
			...formOptions(s.look),
		},
		space: {
			nebula: num(s.space?.['nebula'], d.space.nebula),
			fieldStars: num(s.space?.['fieldStars'], d.space.fieldStars),
			clusterClouds: num(s.space?.['clusterClouds'], d.space.clusterClouds),
		},
		cruise: typeof sv.cruise === 'boolean' ? sv.cruise : d.cruise,
		// before 1.7 there was one speed for all looks, made for plain orbits
		cruiseSpeed: sv.speeds ? Math.min(Math.max(num((sv as Record<string, unknown>)['cruiseSpeed'], d.cruiseSpeed), 0.1), 4) : d.cruiseSpeed,
		speeds: Object.fromEntries(Object.entries(sv.speeds && typeof sv.speeds === 'object' ? sv.speeds : {}).filter(([, v]) => typeof v === 'number' && v >= 0.1 && v <= 4).slice(0, 200)),
		sound: sv.sound === true,
		soundVolume: Math.min(Math.max(num((sv as Record<string, unknown>)['soundVolume'], d.soundVolume), 0), 1),
		// 1.6 and older: a turned-off cruise still carries the old default direction, nobody chose it
		cruiseMode: sv.cruise === false && !sv.atlas && (sv as Record<string, unknown>)['cruiseMode'] === 'horizontal' ? d.cruiseMode : CRUISE_MODES.includes((sv as Record<string, unknown>)['cruiseMode'] as CruiseMode)
			? ((sv as Record<string, unknown>)['cruiseMode'] as CruiseMode)
			: d.cruiseMode,
		cruisePivot: CRUISE_PIVOTS.includes((sv as Record<string, unknown>)['cruisePivot'] as CruisePivot)
			? ((sv as Record<string, unknown>)['cruisePivot'] as CruisePivot)
			: d.cruisePivot,
		cruisePivotNode:
			typeof (sv as Record<string, unknown>)['cruisePivotNode'] === 'string'
				? ((sv as Record<string, unknown>)['cruisePivotNode'] as string).trim()
				: d.cruisePivotNode,
		resumeDelayS: Math.min(Math.max(num(sv.resumeDelayS, d.resumeDelayS), RESUME_DELAY.min), RESUME_DELAY.never),
		cruiseFps: CRUISE_FPS.includes(sv.cruiseFps as CruiseFps) ? (sv.cruiseFps as CruiseFps) : d.cruiseFps,
		brightness: Math.min(Math.max(num(sv.brightness, d.brightness), BRIGHTNESS.min), BRIGHTNESS.max),
		colorSpread: Math.min(Math.max(num(sv.colorSpread, d.colorSpread), 0), 1),
		colorBlind: sv.colorBlind === true,
		atlas: readAtlas(sv.atlas),
		pinHalo: typeof sv.pinHalo === 'boolean' ? sv.pinHalo : d.pinHalo,
		themeMode: THEME_MODES.includes((sv as Record<string, unknown>)['themeMode'] as ThemeMode)
			? ((sv as Record<string, unknown>)['themeMode'] as ThemeMode)
			: d.themeMode,
		themeTint:
			typeof (sv as Record<string, unknown>)['themeTint'] === 'string' &&
			/^#[0-9a-f]{6}$/i.test((sv as Record<string, unknown>)['themeTint'] as string)
				? ((sv as Record<string, unknown>)['themeTint'] as string).toLowerCase()
				: d.themeTint,
		controlScheme: isControlScheme((sv as Record<string, unknown>)['controlScheme'])
			? ((sv as Record<string, unknown>)['controlScheme'] as ControlScheme)
			: d.controlScheme,
		focusOrbit:
			typeof (sv as Record<string, unknown>)['focusOrbit'] === 'boolean'
				? ((sv as Record<string, unknown>)['focusOrbit'] as boolean)
				: d.focusOrbit,
		surface: SURFACES.includes((sv as Record<string, unknown>)['surface'] as Surface)
			? ((sv as Record<string, unknown>)['surface'] as Surface)
			: d.surface,
		galaxyImportOffered:
			typeof (sv as Record<string, unknown>)['galaxyImportOffered'] === 'boolean'
				? ((sv as Record<string, unknown>)['galaxyImportOffered'] as boolean)
				: d.galaxyImportOffered,
		showUnresolved: typeof sv.showUnresolved === 'boolean' ? sv.showUnresolved : d.showUnresolved,
		showOrphans:
			typeof (sv as Record<string, unknown>)['showOrphans'] === 'boolean'
				? ((sv as Record<string, unknown>)['showOrphans'] as boolean)
				: d.showOrphans,
		showTags:
			typeof (sv as Record<string, unknown>)['showTags'] === 'boolean'
				? ((sv as Record<string, unknown>)['showTags'] as boolean)
				: d.showTags,
		tagLens:
			typeof (sv as Record<string, unknown>)['tagLens'] === 'string'
				? ((sv as Record<string, unknown>)['tagLens'] as string)
				: null,
		colorByTag:
			typeof (sv as Record<string, unknown>)['colorByTag'] === 'boolean'
				? ((sv as Record<string, unknown>)['colorByTag'] as boolean)
				: d.colorByTag,
		showTagHubs:
			typeof (sv as Record<string, unknown>)['showTagHubs'] === 'boolean'
				? ((sv as Record<string, unknown>)['showTagHubs'] as boolean)
				: d.showTagHubs,
		tagHubLimit: boundedTagHubLimit(
			num((sv as Record<string, unknown>)['tagHubLimit'], d.tagHubLimit),
		),
		hiddenFolders: Array.isArray((sv as Record<string, unknown>)['hiddenFolders'])
			? ((sv as Record<string, unknown>)['hiddenFolders'] as unknown[]).filter((x): x is string => typeof x === 'string')
			: [...d.hiddenFolders],
		filterQuery:
			typeof (sv as Record<string, unknown>)['filterQuery'] === 'string'
				? ((sv as Record<string, unknown>)['filterQuery'] as string)
				: d.filterQuery,
		showGhostEdges:
			typeof (sv as Record<string, unknown>)['showGhostEdges'] === 'boolean'
				? ((sv as Record<string, unknown>)['showGhostEdges'] as boolean)
				: d.showGhostEdges,
		backdrop: typeof sv.backdrop === 'boolean' ? sv.backdrop : d.backdrop,
		lookOverrides: mergeOverrides(sv.lookOverrides),
		showStarfield: typeof sv.showStarfield === 'boolean' ? sv.showStarfield : d.showStarfield,
		// before 1.5 there was only the on/off switch of the zoom mode
		labelMode: LABEL_MODES.includes(sv.labelMode as LabelMode) ? (sv.labelMode as LabelMode) : (sv as Record<string, unknown>)['adaptiveLabels'] === true ? 'zoom' : d.labelMode,
		colorTheme:
			typeof (sv as Record<string, unknown>)['colorTheme'] === 'string'
				? ((sv as Record<string, unknown>)['colorTheme'] as string)
				: d.colorTheme,
		qualityOverride: migrateQuality((sv as Record<string, unknown>)['qualityOverride'], (sv as Record<string, unknown>)['qualitySchema']),
		qualitySchema: QUALITY_SCHEMA,
		preset: sv.preset === 'adaptive' ? 'adaptive' : 'deep-space',
		activePreset: typeof sv.activePreset === 'string' ? (RETIRED_LOOKS.includes(sv.activePreset) ? (NEAREST_LOOK[sv.activePreset] ?? '') : sv.activePreset) : s.physics || s.look ? '' : d.activePreset,
		customPresets: Array.isArray(sv.customPresets)
			? (sv.customPresets as unknown[]).map(readPreset).filter((p): p is StylePreset => p !== null)
			: [],
		// all 12 languages persist (the list used to stop at tr, so fr/ja/ko/ru/pl reset on restart)
		language: sv.language === 'auto' || LANGS.some((l) => l.code === sv.language) ? (sv.language as LangPref) : d.language,
		panelSections:
			sv.panelSections && typeof sv.panelSections === 'object' && !Array.isArray(sv.panelSections)
				? (Object.fromEntries(
						Object.entries(sv.panelSections as Record<string, unknown>).filter(([, v]) => typeof v === 'boolean'),
					) as Record<string, boolean>)
				: {},
		panelWidth: Math.min(Math.max(num(sv.panelWidth, d.panelWidth), 240), 480),
		hintsSeen: typeof sv.hintsSeen === 'boolean' ? sv.hintsSeen : d.hintsSeen,
		selectionDepth: sv.selectionDepth === 2 ? 2 : 1,
		tour: {
			speed: num((sv.tour as Record<string, unknown> | undefined)?.['speed'], d.tour.speed),
		},
		colorGroups: Array.isArray(sv.colorGroups)
			? sv.colorGroups.filter(
					(g): g is import('./settings/graphJsonImport').ColorGroup =>
						typeof (g as { query?: unknown })?.query === 'string' &&
						typeof (g as { color?: unknown })?.color === 'string',
				)
			: [],
		motion: MOTION_PREFS.includes(sv.motion as MotionPref) ? (sv.motion as MotionPref) : d.motion,
		linkFlow: typeof sv.linkFlow === 'boolean' ? sv.linkFlow : d.linkFlow,
		openIn: OPEN_IN.includes(sv.openIn as OpenIn) ? (sv.openIn as OpenIn) : d.openIn,
		followActive: typeof sv.followActive === 'boolean' ? sv.followActive : d.followActive,
		labelScale: Math.min(Math.max(num(sv.labelScale, d.labelScale), LABEL_SCALE.min), LABEL_SCALE.max),
		positionCache:
			sv.positionCache && typeof sv.positionCache === 'object'
				? (sv.positionCache as Record<string, [number, number, number]>)
				: {},
	};
}

/**
 * "Reset all": every option back to its default. Kept: things the user made (presets), the language,
 * what was already shown once, and the warm-start positions.
 */
export function resetSettings(s: GalaxySettings): GalaxySettings {
	return mergeSettings({
		language: s.language,
		customPresets: s.customPresets,
		positionCache: s.positionCache,
		atlas: s.atlas,
		galaxyImportOffered: s.galaxyImportOffered,
		hintsSeen: s.hintsSeen,
	});
}

/** Format byte count cleanly as B, KB, MB, or GB (rounded). */
export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
	if (bytes < 1024) return `${Math.round(bytes)} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
	if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** 视图通过它拿设置与持久化（避免与 main.ts 循环依赖） */
export interface SettingsHost {
	settings: GalaxySettings;
	saveSettings(): Promise<void>;
}

export function toLayoutParams(p: PhysicsSettings): import('./types').LayoutParams {
	return {
		charge: -p.repel,
		linkDistance: p.linkDistance,
		linkStrength: p.linkStrength,
		centerPull: p.centerPull,
		flatten: p.flatten,
		coreGravity: p.coreGravity,
		spiral: p.spiral,
		cortex: p.cortex,
		cluster: p.cluster,
		velocityDecay: 0.6,
	};
}
