import { boundedTagHubLimit } from './data/tagLens';
import type { ControlScheme } from './interactions/controlScheme';
import { isControlScheme } from './interactions/controlScheme';
import { QUALITY_PREFS, type QualityPref } from './quality/tiers';
import { LANGS, type LangPref } from './i18n';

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
}

/** 深空背景形态层（v0.4）：三层各自独立开关（0=关），预设给组合，用户可逐层自定义 */
export interface SpaceSettings {
	nebula: number; // 星云天幕强度 0–1（一次性烘焙纹理，强度只调透明度）
	fieldStars: number; // 空间浮星密度 0–1（体积内散布，近大远小视差）
	clusterClouds: number; // 集群云雾强度 0–1（稠密星团上的彩色云团）
}

export type VisualPreset = 'deep-space' | 'adaptive';

/** Backdrop surface chosen by the active style preset: space tokens, light paper, or theme-following ink. */
export type Surface = 'space' | 'paper' | 'ink';
export const SURFACES: readonly Surface[] = ['space', 'paper', 'ink'];

/** Global theme applied across the control panel, overlays, and every style preset. */
export type ThemeMode = 'soft-dark' | 'oled' | 'light' | 'tinted-light';
export const THEME_MODES: readonly ThemeMode[] = ['soft-dark', 'oled', 'light', 'tinted-light'];

/** Auto-orbit axis/direction mode (zero extra GPU cost). */
export type CruiseMode = 'horizontal' | 'horizontal-rev' | 'vertical' | 'diagonal' | 'auto';
export const CRUISE_MODES: readonly CruiseMode[] = ['horizontal', 'horizontal-rev', 'vertical', 'diagonal', 'auto'];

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
	cruiseSpeed: number; // 巡航角速度倍率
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
}

// 默认 = 重做后的「银河」风格预设：致密亮核 + 扁平星盘 + 隐约旋臂（v0.2 银河布局重做）
export const DEFAULT_SETTINGS: GalaxySettings = {
	bloom: { strength: 0.35, radius: 0.35, threshold: 0.22 },
	physics: { repel: 170, linkDistance: 55, linkStrength: 1.1, centerPull: 0.05, flatten: 0.55, coreGravity: 0.1, spiral: 0.02, cortex: 0, cluster: 0 },
	look: { nodeSize: 1, linkOpacity: 0.14, linkCurve: 0.35, twinkle: 0.5, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 0, depth: 0 },
	space: { nebula: 0.35, fieldStars: 0.25, clusterClouds: 0.3 },
	// Idle cruise is off for new installs; mergeSettings keeps a saved value (existing users keep theirs).
	cruise: false,
	cruiseSpeed: 1,
	cruiseMode: 'horizontal',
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
	showStarfield: true,
	labelMode: 'main',
	colorTheme: 'imported',
	qualityOverride: 'auto',
	qualitySchema: QUALITY_SCHEMA,
	preset: 'deep-space',
	activePreset: 'galaxy',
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
};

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
			cluster: num(s.physics?.['cluster'], d.physics.cluster),
		},
		look: {
			nodeSize: num(s.look?.['nodeSize'], d.look.nodeSize),
			linkOpacity: num(s.look?.['linkOpacity'], d.look.linkOpacity),
			linkCurve: num(s.look?.['linkCurve'], d.look.linkCurve),
			twinkle: num(s.look?.['twinkle'], d.look.twinkle),
			sizeBy: (['degree', 'fileSize', 'uniform'] as const).includes(s.look?.['sizeBy'] as SizeBy)
				? (s.look?.['sizeBy'] as SizeBy)
				: d.look.sizeBy,
			nodeStyle: NODE_STYLES.includes(s.look?.['nodeStyle'] as NodeStyle) ? (s.look?.['nodeStyle'] as NodeStyle) : d.look.nodeStyle,
			linkFocus: num(s.look?.['linkFocus'], d.look.linkFocus),
			depth: num(s.look?.['depth'], d.look.depth),
		},
		space: {
			nebula: num(s.space?.['nebula'], d.space.nebula),
			fieldStars: num(s.space?.['fieldStars'], d.space.fieldStars),
			clusterClouds: num(s.space?.['clusterClouds'], d.space.clusterClouds),
		},
		cruise: typeof sv.cruise === 'boolean' ? sv.cruise : d.cruise,
		cruiseSpeed: Math.min(Math.max(num((sv as Record<string, unknown>)['cruiseSpeed'], d.cruiseSpeed), 0.1), 4),
		cruiseMode: CRUISE_MODES.includes((sv as Record<string, unknown>)['cruiseMode'] as CruiseMode)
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
		activePreset: typeof sv.activePreset === 'string' ? sv.activePreset : d.activePreset,
		customPresets: Array.isArray(sv.customPresets)
			? (sv.customPresets as unknown[])
					.filter(
						(p): p is import('./render/stylePresets').StylePreset =>
							!!p && typeof (p as { id?: unknown }).id === 'string' && typeof (p as { physics?: unknown }).physics === 'object' && typeof (p as { bloom?: unknown }).bloom === 'object' && typeof (p as { look?: unknown }).look === 'object',
					)
					// v0.4 前存的预设没有 linkCurve/space：按 0 补齐 = 保持存档当时的直线/无背景观感
					.map((p) => ({
						...p,
						physics: { ...p.physics, cortex: num((p.physics as { cortex?: unknown }).cortex, 0), cluster: num((p.physics as { cluster?: unknown }).cluster, 0) },
						surface: SURFACES.includes((p as { surface?: unknown }).surface as Surface) ? p.surface : undefined,
						look: { ...p.look, linkCurve: num((p.look as { linkCurve?: unknown }).linkCurve, 0), nodeStyle: p.look.nodeStyle ?? 'orb', linkFocus: num((p.look as { linkFocus?: unknown }).linkFocus, 0), depth: num((p.look as { depth?: unknown }).depth, 0) },
						space: {
							nebula: num((p.space as { nebula?: unknown } | undefined)?.nebula, 0),
							fieldStars: num((p.space as { fieldStars?: unknown } | undefined)?.fieldStars, 0),
							clusterClouds: num((p.space as { clusterClouds?: unknown } | undefined)?.clusterClouds, 0),
						},
					}))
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
