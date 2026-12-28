import type { BloomSettings, LookSettings, PhysicsSettings, SpaceSettings, Surface } from '../settings';

/**
 * 风格预设 = 一整套外观：辉光 + 力学 + 外观 + 星空背景开关 + 深空背景形态层 + 配色主题 + 取景仰角。
 * v0.3 面板重做：合并为一条扁平列表（靠名字/图标区分），每个预设在「有无星空 / 配色 /
 * 大小 / 力学 / 辉光」五个维度同时拉开差异。名称/副标题走 i18n（preset.sub.<id>），
 * 图标由 src/overlay/presetIcons.ts 按 id 现画。数值是起点值，最终以真机眼调为准。
 *
 * v0.4 新增两个维度（曲线弯曲 look.linkCurve + 背景形态层 space），配值大原则（Rick 拍板）：
 * 贴合各预设自身气质、预设之间拉开区分度——银河克制正统 / 旋臂流动 / 轨道大弧净空 /
 * 深空场直线+浮星海（哈勃深场的满视野远景小点）/ 星云满云雾 / 极简全关 /
 * 烟火纯黑底爆发 / 超新星暖尘余晖。
 */
export interface StylePreset {
	id: string;
	name: string; // 中文名（英文名走 nameEn；面板按语言取）
	nameEn?: string;
	/** 星点天幕开关（球壳背景星） */
	starfield: boolean;
	/** 深空背景形态层（星云天幕/空间浮星/集群云雾，0=关） */
	space: SpaceSettings;
	/** 配色主题 id（见 colorThemes.ts）——预设会一并套用 */
	theme: string;
	/** 相机取景仰角（度）：盘类俯视看臂 ~50°，球/团类保持 18° */
	frameElevDeg?: number;
	/** Sideways part of the framing view direction (default 0.35 = three-quarter view; 0 = straight on). */
	frameSide?: number;
	/** Turn of the framing direction around the vertical (degrees), for looks with a front. */
	frameTurnDeg?: number;
	/** Rotation swings this many degrees to either side of the front instead of going around. */
	swingDeg?: number;
	/** Wide, flat compositions may be framed closer than the ball around them (1 = the whole ball). */
	frameZoom?: number;
	/** Backdrop surface (default 'space'): 'paper' = light page, 'ink' = follows the Obsidian theme. */
	surface?: Surface;
	bloom: BloomSettings;
	physics: PhysicsSettings;
	look: LookSettings;
}

/** Shown first in the panel; the other looks wait behind "more". */

/** Forms place the notes themselves; the forces only smooth the way there. */
export const FORM_PHYSICS: PhysicsSettings = { repel: 20, linkDistance: 30, linkStrength: 0.1, centerPull: 0, flatten: 0, coreGravity: 0, spiral: 0, cortex: 0, cluster: 0.8 };

export const STYLE_PRESETS: StylePreset[] = [
	{
		id: 'minimal', name: '极简', nameEn: 'Minimal', starfield: false, theme: 'matrix', frameElevDeg: 18,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0, radius: 0.3, threshold: 0.3 },
		physics: { repel: 120, linkDistance: 30, linkStrength: 0.8, centerPull: 0.01, flatten: 0, coreGravity: 0, spiral: 0, cortex: 0, cluster: 0.8 },
		look: { nodeSize: 1.25, linkOpacity: 0.2, linkCurve: 0.18, twinkle: 0, sizeBy: 'degree', nodeStyle: 'core', linkFocus: 0.75, depth: 0.55, form: 'none', fibres: 0.9, motion: 1 },
	},
	// —— forms: every note has its place in one composition (layout/forms.ts) ——
	{
		id: 'reactor', name: '核心', nameEn: 'Core', starfield: false, theme: 'cyber', frameElevDeg: 14, frameSide: 0.2, frameTurnDeg: -90, swingDeg: 50,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.5, radius: 0.5, threshold: 0.1 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.8, linkOpacity: 0.1, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'core', linkFocus: 1, depth: 0.5, form: 'reactor', fibres: 0.85, motion: 1 },
	},
	{
		id: 'nerve', name: '神经', nameEn: 'Nerve', starfield: false, theme: 'aurora', frameElevDeg: 12, frameSide: 0.3,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.32, radius: 0.45, threshold: 0.25 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.08, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.45, form: 'nerve', fibres: 0.85, motion: 1 },
	},
	{
		id: 'stream', name: '时间流', nameEn: 'Timeline', starfield: false, theme: 'synapse', frameElevDeg: 10, frameSide: 0, frameTurnDeg: -90, swingDeg: 32, frameZoom: 1.4,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.3, radius: 0.42, threshold: 0.25 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.08, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.35, form: 'stream', fibres: 0.9, motion: 1 },
	},
	{
		id: 'wave', name: '波浪', nameEn: 'Wave', starfield: false, theme: 'hubble', frameElevDeg: 34, frameSide: 0.2,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.4, threshold: 0.15 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.85, linkOpacity: 0.06, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.45, form: 'wave', fibres: 0.9, motion: 1 },
	},
	{
		id: 'compass', name: '罗盘', nameEn: 'Compass', starfield: false, theme: 'synapse', frameElevDeg: 10, frameSide: 0.2,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.4, threshold: 0.12 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.5, form: 'compass', fibres: 0.9, motion: 1 },
	},
	{
		id: 'ribbon', name: '光幕', nameEn: 'Curtains', starfield: false, theme: 'aurora', frameElevDeg: 4, frameSide: 0.25, frameTurnDeg: -90, swingDeg: 60, frameZoom: 1.3,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.5, radius: 0.55, threshold: 0.1 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.65, linkOpacity: 0.06, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.45, form: 'ribbon', fibres: 0.85, motion: 1 },
	},
	{
		id: 'petals', name: '绽放', nameEn: 'Blossom', starfield: false, theme: 'sunset', frameElevDeg: 40, frameSide: 0.2,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.45, radius: 0.5, threshold: 0.1 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.06, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.4, form: 'bloom', fibres: 0.85, motion: 1 },
	},
	{
		id: 'circuit', name: '电路', nameEn: 'Circuit', starfield: false, theme: 'synapse', frameElevDeg: 16, frameSide: 0, frameTurnDeg: -90, swingDeg: 40, frameZoom: 1.1,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.25, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.8, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.4, form: 'circuit', fibres: 0.85, motion: 1 },
	},
	{
		id: 'isles', name: '群岛', nameEn: 'Islands', starfield: false, theme: 'hubble', frameElevDeg: 42, frameSide: 0.2, frameZoom: 1.25,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.25, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.85, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.4, form: 'isles', fibres: 1, motion: 1 },
	},
	{
		id: 'vortex', name: '漩涡', nameEn: 'Vortex', starfield: false, theme: 'aurora', frameElevDeg: 30, frameSide: 0.2,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.4, form: 'vortex', fibres: 0.7, motion: 1 },
	},
	{
		id: 'bridges', name: '桥', nameEn: 'Bridges', starfield: false, theme: 'sunset', frameElevDeg: 8, frameSide: 0, frameTurnDeg: -90, swingDeg: 32, frameZoom: 1.25,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.3, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.3, form: 'bridges', fibres: 0.75, motion: 1 },
	},
	{
		id: 'mandala', name: '曼陀罗', nameEn: 'Mandala', starfield: false, theme: 'cyber', frameElevDeg: 8, frameSide: 0, frameTurnDeg: -90, swingDeg: 40, frameZoom: 1,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.3, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'dot', linkFocus: 1, depth: 0.3, form: 'mandala', fibres: 0.75, motion: 1 },
	},
	{
		id: 'crystal', name: '水晶', nameEn: 'Crystal', starfield: false, theme: 'synapse', frameElevDeg: 16, frameSide: 0.3,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.4, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.05, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'core', linkFocus: 1, depth: 0.5, form: 'crystal', fibres: 0.8, motion: 1 },
	},
	{
		// A spider's web with dew
		id: 'web', name: '蛛网', nameEn: 'Web', starfield: false, theme: 'matrix', frameElevDeg: 10, frameSide: 0.15, frameTurnDeg: -90, swingDeg: 60, frameZoom: 1.08,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.25, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.75, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'web', fibres: 0.85, motion: 1 },
	},
	{
		// Every topic a planet; keeps the id of the old Galaxy look
		id: 'galaxy', name: '行星', nameEn: 'Planets', starfield: false, theme: 'hubble', frameElevDeg: 34, frameSide: 0.2, frameZoom: 1.2,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.62, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'galaxy', fibres: 0.85, motion: 1 },
	},
	{
		// The moment after the blast
		id: 'supernova', name: '超新星', nameEn: 'Supernova', starfield: false, theme: 'sunset', frameElevDeg: 16, frameSide: 0.3, frameZoom: 0.86,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.42, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'supernova', fibres: 0.85, motion: 1 },
	},
	{
		// A brain: topics are regions of its folds
		id: 'cortex', name: '皮层', nameEn: 'Cortex', starfield: false, theme: 'cortex', frameElevDeg: 16, frameSide: 0, frameTurnDeg: -62, frameZoom: 1.12,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.04, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'cortex', fibres: 0.85, motion: 1 },
	},
	{
		// DNA: notes are the pairs
		id: 'helix', name: '双螺旋', nameEn: 'Helix', starfield: false, theme: 'synapse', frameElevDeg: 12, frameSide: 0.1, frameTurnDeg: -90, swingDeg: 70, frameZoom: 1.1,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.8, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'core', linkFocus: 1, depth: 0.5, form: 'helix', fibres: 0.85, motion: 1 },
	},
	{
		// One fibre per topic from the root into its bough
		id: 'tree', name: '生命树', nameEn: 'Tree of life', starfield: false, theme: 'aurora', frameElevDeg: 12, frameSide: 0.2, frameZoom: 0.98,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.35, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.72, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'tree', fibres: 0.85, motion: 1 },
	},
	{
		// Topics are the arms of a jellyfish
		id: 'jelly', name: '水母', nameEn: 'Jellyfish', starfield: false, theme: 'cyber', frameElevDeg: 8, frameSide: 0.2, frameZoom: 0.92,
		space: { nebula: 0, fieldStars: 0, clusterClouds: 0 },
		bloom: { strength: 0.4, radius: 0.45, threshold: 0.2 },
		physics: FORM_PHYSICS,
		look: { nodeSize: 0.7, linkOpacity: 0.03, linkCurve: 0.3, twinkle: 0, sizeBy: 'degree', nodeStyle: 'orb', linkFocus: 1, depth: 0.5, form: 'jelly', fibres: 0.85, motion: 1 },
	},
];
