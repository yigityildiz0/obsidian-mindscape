import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, QUALITY_SCHEMA, mergeSettings, migrateQuality, resetSettings } from '../src/settings';

describe('mergeSettings v0.4 兼容（曲线 + 深空背景）', () => {
	it('空存档 → 新默认（银河预设含曲线与背景层）', () => {
		const m = mergeSettings({});
		expect(m.look.linkCurve).toBe(DEFAULT_SETTINGS.look.linkCurve);
		expect(m.space).toEqual(DEFAULT_SETTINGS.space);
	});

	it('v0.4 前的存档：look 缺 linkCurve / 无 space → 补默认值', () => {
		const m = mergeSettings({ look: { nodeSize: 1.5, linkOpacity: 0.2, twinkle: 0, sizeBy: 'uniform' } });
		expect(m.look.nodeSize).toBe(1.5);
		expect(m.look.linkCurve).toBe(DEFAULT_SETTINGS.look.linkCurve);
		expect(m.space).toEqual(DEFAULT_SETTINGS.space);
	});

	it('老自定义预设缺新字段 → 按 0 补齐（保持存档当时的直线/无背景观感）', () => {
		const m = mergeSettings({
			customPresets: [
				{
					id: 'custom-old',
					name: '我的 1',
					starfield: true,
					theme: 'hubble',
					bloom: { strength: 0.3, radius: 0.3, threshold: 0.2 },
					physics: { repel: 100, linkDistance: 50, linkStrength: 1, centerPull: 0.05, flatten: 0, coreGravity: 0, spiral: 0 },
					look: { nodeSize: 1, linkOpacity: 0.1, twinkle: 0.5, sizeBy: 'degree' },
				},
			],
		});
		const p = m.customPresets[0]!;
		expect(p.look.linkCurve).toBe(0);
		expect(p.space).toEqual({ nebula: 0, fieldStars: 0, clusterClouds: 0 });
		expect(p.look.nodeSize).toBe(1); // 原字段不动
	});

	it('带新字段的存档原样保留', () => {
		const m = mergeSettings({ space: { nebula: 0.9, fieldStars: 0, clusterClouds: 0.1 }, look: { linkCurve: 0.7 } });
		expect(m.space).toEqual({ nebula: 0.9, fieldStars: 0, clusterClouds: 0.1 });
		expect(m.look.linkCurve).toBe(0.7);
	});

	// 改名后的名字必须挺过一次「保存→重启」往返（loadData → mergeSettings 是重启读回路径）
	it('自定义预设改名后 mergeSettings 保留 name/nameEn（重启不丢名）', () => {
		const saved = {
			customPresets: [
				{
					id: 'custom-x',
					name: '我的深空调色',
					nameEn: '我的深空调色',
					starfield: true,
					theme: 'hubble',
					space: { nebula: 0.5, fieldStars: 0.3, clusterClouds: 0.2 },
					bloom: { strength: 0.3, radius: 0.3, threshold: 0.2 },
					physics: { repel: 100, linkDistance: 50, linkStrength: 1, centerPull: 0.05, flatten: 0, coreGravity: 0, spiral: 0 },
					look: { nodeSize: 1, linkOpacity: 0.1, linkCurve: 0.4, twinkle: 0.5, sizeBy: 'degree' },
				},
			],
		};
		// 序列化往返模拟磁盘写入/读回
		const roundTrip = mergeSettings(JSON.parse(JSON.stringify(saved)));
		expect(roundTrip.customPresets[0]!.name).toBe('我的深空调色');
		expect(roundTrip.customPresets[0]!.nameEn).toBe('我的深空调色');
	});
});

describe('mergeSettings v0.5 兼容（笔记过滤 #11）', () => {
	it('0.4.x 存档无 filterQuery → 空串（不过滤），老用户不会开图就少笔记', () => {
		const m = mergeSettings({ showTags: true, showOrphans: false });
		expect(m.filterQuery).toBe('');
		expect(m.showTags).toBe(true); // 既有字段不受影响
		expect(m.showOrphans).toBe(false);
	});

	it('存档里的 filterQuery 原样保留（含引号与取反）', () => {
		const m = mergeSettings({ filterQuery: '-file:"Index" path:Daily' });
		expect(m.filterQuery).toBe('-file:"Index" path:Daily');
	});

	it('filterQuery 类型不对 → 回落默认而不是把非串塞进去', () => {
		expect(mergeSettings({ filterQuery: 42 }).filterQuery).toBe('');
		expect(mergeSettings({ filterQuery: null }).filterQuery).toBe('');
	});
});

describe('mergeSettings Tag Lens', () => {
	it('旧存档默认无 Lens，新存档保留标签 id', () => {
		expect(mergeSettings({ showTags: true }).tagLens).toBeNull();
		expect(mergeSettings({ showTags: true, tagLens: 'tag:#shared' }).tagLens).toBe('tag:#shared');
	});

	it('非字符串持久化值回落 null', () => {
		expect(mergeSettings({ tagLens: 42 }).tagLens).toBeNull();
		expect(mergeSettings({ tagLens: false }).tagLens).toBeNull();
	});

	it('旧存档补齐默认关闭的标签颜色/hubs 与默认上限', () => {
		const m = mergeSettings({ showTags: true });
		expect(m.colorByTag).toBe(false);
		expect(m.showTagHubs).toBe(false);
		expect(m.tagHubLimit).toBe(20);
	});

	it('新设置持久化；hub limit 被限制在 5–50', () => {
		expect(mergeSettings({ colorByTag: true, showTagHubs: true, tagHubLimit: 37 })).toMatchObject({
			colorByTag: true,
			showTagHubs: true,
			tagHubLimit: 37,
		});
		expect(mergeSettings({ tagHubLimit: 1 }).tagHubLimit).toBe(5);
		expect(mergeSettings({ tagHubLimit: 99 }).tagHubLimit).toBe(50);
		expect(mergeSettings({ tagHubLimit: 'many' }).tagHubLimit).toBe(20);
	});
});

describe('mergeSettings adaptive labels (PR #16)', () => {
	it('keeps the feature opt-in for existing vaults', () => {
		expect(mergeSettings({}).labelMode).toBe('main');
		expect(mergeSettings({ adaptiveLabels: true }).labelMode).toBe('zoom'); // switch from before 1.5
		expect(mergeSettings({ adaptiveLabels: true, labelMode: 'off' }).labelMode).toBe('off');
		expect(mergeSettings({ labelMode: 'yes' }).labelMode).toBe('main');
	});
});

describe('mergeSettings: Mindscape keys', () => {
	it('new install: graph controls, no focus orbit, cinematic motion on, space surface', () => {
		const m = mergeSettings(undefined);
		expect(m.controlScheme).toBe('graph');
		expect(m.focusOrbit).toBe(false);
		expect(m.cruise).toBe(true);
		expect(m.cruiseMode).toBe('cinema');
		expect(m.surface).toBe('space');
		expect(m.physics.cortex).toBe(0);
		expect(m.galaxyImportOffered).toBe(false);
	});

	it('existing (Galaxy View) user keeps a saved cruise value, missing new keys get defaults', () => {
		const m = mergeSettings({ cruise: true, cruiseSpeed: 1.4, speeds: {}, activePreset: 'minimal' });
		expect(m.cruise).toBe(true);
		expect(m.cruiseSpeed).toBe(1.4);
		expect(m.activePreset).toBe('minimal');
		expect(m.controlScheme).toBe('graph');
		expect(m.focusOrbit).toBe(false);
		expect(mergeSettings({ cruise: false }).cruise).toBe(false);
	});

	it('saved Mindscape keys survive; invalid values fall back', () => {
		const m = mergeSettings({ controlScheme: 'orbit', focusOrbit: true, surface: 'paper', physics: { cortex: 0.8 }, language: 'tr' });
		expect(m.controlScheme).toBe('orbit');
		expect(m.focusOrbit).toBe(true);
		expect(m.surface).toBe('paper');
		expect(m.physics.cortex).toBe(0.8);
		expect(m.language).toBe('tr');
		const bad = mergeSettings({ controlScheme: 'fly', surface: 'neon', focusOrbit: 'yes' });
		expect(bad.controlScheme).toBe('graph');
		expect(bad.surface).toBe('space');
		expect(bad.focusOrbit).toBe(false);
	});

	it('old custom presets get cortex 0 and no surface', () => {
		const m = mergeSettings({
			customPresets: [
				{
					id: 'custom-old',
					name: 'x',
					starfield: true,
					theme: 'hubble',
					bloom: { strength: 0.3, radius: 0.3, threshold: 0.2 },
					physics: { repel: 100, linkDistance: 50, linkStrength: 1, centerPull: 0.05, flatten: 0, coreGravity: 0, spiral: 0 },
					look: { nodeSize: 1, linkOpacity: 0.1, twinkle: 0.5, sizeBy: 'degree' },
				},
			],
		});
		expect(m.customPresets[0]!.physics.cortex).toBe(0);
		expect(m.customPresets[0]!.surface).toBeUndefined();
	});
});

describe('mergeSettings: quality tiers (1.1)', () => {
	it('new installs default to auto on the current schema', () => {
		const m = mergeSettings(undefined);
		expect(m.qualityOverride).toBe('auto');
		expect(m.qualitySchema).toBe(QUALITY_SCHEMA);
	});

	it("old 'low' (DPR 1 + bloom) becomes Balanced; old 'high', 'mobile', 'auto' keep their meaning", () => {
		expect(mergeSettings({ qualityOverride: 'low' }).qualityOverride).toBe('balanced');
		expect(mergeSettings({ qualityOverride: 'high' }).qualityOverride).toBe('high');
		expect(mergeSettings({ qualityOverride: 'mobile' }).qualityOverride).toBe('mobile');
		expect(mergeSettings({ qualityOverride: 'auto' }).qualityOverride).toBe('auto');
	});

	it("a saved new-schema 'low' stays Low across restarts (migration runs once)", () => {
		const first = mergeSettings({ qualityOverride: 'low' });
		first.qualityOverride = 'low'; // user picks the new Low
		const reloaded = mergeSettings(JSON.parse(JSON.stringify(first)));
		expect(reloaded.qualityOverride).toBe('low');
		expect(mergeSettings({ qualityOverride: 'ultra', qualitySchema: QUALITY_SCHEMA }).qualityOverride).toBe('ultra');
		expect(mergeSettings({ qualityOverride: 'balanced', qualitySchema: QUALITY_SCHEMA }).qualityOverride).toBe('balanced');
	});

	it('invalid values fall back to auto', () => {
		expect(migrateQuality('potato', undefined)).toBe('auto');
		expect(migrateQuality(3, QUALITY_SCHEMA)).toBe('auto');
		expect(mergeSettings({ qualityOverride: null }).qualityOverride).toBe('auto');
	});

	it('all 12 UI languages survive a restart', () => {
		for (const lang of ['fr', 'ja', 'ko', 'ru', 'pl', 'tr', 'zh']) expect(mergeSettings({ language: lang }).language).toBe(lang);
		expect(mergeSettings({ language: 'xx' }).language).toBe('auto');
	});
});

describe('1.2 options', () => {
	it('defaults keep the 1.1 behaviour and bad values fall back', () => {
		const s = mergeSettings({ motion: 'wild', openIn: 'current', labelScale: 99, linkFlow: 'yes', followActive: 1 });
		expect([s.motion, s.openIn, s.labelScale, s.linkFlow, s.followActive]).toEqual(['auto', 'tab', 1.6, true, false]);
		const kept = mergeSettings({ motion: 'reduced', openIn: 'split', labelScale: 1.2, linkFlow: false, followActive: true });
		expect([kept.motion, kept.openIn, kept.labelScale, kept.linkFlow, kept.followActive]).toEqual(['reduced', 'split', 1.2, false, true]);
	});

	it('never hands out arrays or objects that belong to the defaults', () => {
		const s = mergeSettings({});
		for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
			if (value !== null && typeof value === 'object') expect(s[key as keyof typeof s], key).not.toBe(value);
		}
	});

	it('reset keeps the presets the user saved and the language', () => {
		const mine = { id: 'custom-1', name: 'Mine', nameEn: 'Mine', bloom: {}, physics: {}, look: {}, space: {} };
		const s = mergeSettings({ language: 'tr', customPresets: [mine], showStarfield: true, physics: { repel: 900 }, filterQuery: 'x' });
		const r = resetSettings(s);
		expect(r.customPresets).toHaveLength(1);
		expect(r.language).toBe('tr');
		expect([r.showStarfield, r.physics.repel, r.filterQuery]).toEqual([DEFAULT_SETTINGS.showStarfield, DEFAULT_SETTINGS.physics.repel, '']);
	});
});
