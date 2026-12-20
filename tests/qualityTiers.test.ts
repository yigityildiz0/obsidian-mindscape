import { describe, expect, it } from 'vitest';
import { effectivePixelRatio } from '../src/quality/tiers';

describe('effectivePixelRatio', () => {
	it('设备 DPR 低于档位上限时保持设备值', () => {
		expect(effectivePixelRatio(1, 2)).toBe(1);
	});

	it('设备 DPR 高于档位上限时应用档位上限', () => {
		expect(effectivePixelRatio(3, 1.5)).toBe(1.5);
	});
});

import {
	MSAA_SAMPLE_BUDGET,
	QualityGovernor,
	TIERS,
	ULTRA_PIXEL_BUDGET,
	classifyGpu,
	msaaSamples,
	pickAutoTier,
	tierPixelRatio,
	type TierId,
} from '../src/quality/tiers';

const desk = { devicePixelRatio: 1, viewportW: 1920, viewportH: 1080 };

describe('classifyGpu', () => {
	it.each([
		['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
		['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
		['Mali-G78 MP14', 'low'],
		['Adreno (TM) 650', 'low'],
		['PowerVR Rogue GE8320', 'low'],
		['llvmpipe (LLVM 15.0.7, 256 bits)', 'low'],
		['Google SwiftShader', 'low'],
		['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)', 'low'],
		['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'balanced'],
		['AMD Radeon Graphics', 'balanced'],
		['ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
		['NVIDIA GeForce GTX 1660 SUPER', 'high'],
		['ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
		['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)', 'high'],
		['NVIDIA GeForce GTX 1050 Ti', 'balanced'], // older discrete: safe middle, the governor may climb
		['AMD Radeon RX 580', 'balanced'],
	] as const)('%s → %s', (gpu, tier) => {
		expect(classifyGpu(gpu)).toBe(tier);
	});

	it('unknown or masked GPU starts balanced', () => {
		expect(classifyGpu(null)).toBe('balanced');
		expect(classifyGpu('WebKit WebGL')).toBe('balanced');
	});
});

describe('pickAutoTier', () => {
	it('strong GPU within the pixel budget goes Ultra; above it stays High', () => {
		expect(pickAutoTier({ ...desk, gpu: 'NVIDIA GeForce RTX 4070' })).toEqual({ start: 'ultra', ceiling: 'ultra' });
		const huge = pickAutoTier({ gpu: 'NVIDIA GeForce RTX 4070', devicePixelRatio: 2, viewportW: 2560, viewportH: 1440 });
		expect(huge.start).toBe('high');
		expect(huge.ceiling).toBe('ultra');
	});

	it('integrated GPUs start low/balanced and may climb one tier', () => {
		expect(pickAutoTier({ ...desk, gpu: 'Intel(R) UHD Graphics' })).toEqual({ start: 'low', ceiling: 'balanced' });
		expect(pickAutoTier({ ...desk, gpu: 'AMD Radeon(TM) Graphics' })).toEqual({ start: 'balanced', ceiling: 'high' });
	});

	it('≤4 cores or ≤4 GB memory caps start and ceiling at Balanced', () => {
		expect(pickAutoTier({ ...desk, gpu: 'NVIDIA GeForce RTX 3060', hardwareConcurrency: 4 })).toEqual({ start: 'balanced', ceiling: 'balanced' });
		expect(pickAutoTier({ ...desk, gpu: 'Apple M1', deviceMemory: 4 })).toEqual({ start: 'balanced', ceiling: 'balanced' });
		expect(pickAutoTier({ ...desk, gpu: 'Intel Iris', hardwareConcurrency: 2 })).toEqual({ start: 'low', ceiling: 'balanced' });
		// 8 cores / 8 GB: no cap
		expect(pickAutoTier({ ...desk, gpu: 'NVIDIA GeForce RTX 3060', hardwareConcurrency: 8, deviceMemory: 8 }).start).toBe('ultra');
	});
});

describe('tierPixelRatio', () => {
	it('caps the device ratio per tier and applies the governor scale', () => {
		expect(tierPixelRatio(TIERS.low, 2, 1280, 800)).toBe(1);
		expect(tierPixelRatio(TIERS.balanced, 2, 1280, 800)).toBe(1.5);
		expect(tierPixelRatio(TIERS.high, 2, 1280, 800)).toBe(2);
		expect(tierPixelRatio(TIERS.high, 2, 1280, 800, 0.85)).toBeCloseTo(1.7);
	});

	it('Ultra supersamples up to 2× but never past the pixel budget', () => {
		expect(tierPixelRatio(TIERS.ultra, 1, 1280, 720)).toBe(2);
		const pr = tierPixelRatio(TIERS.ultra, 1, 2560, 1440);
		expect(pr).toBeGreaterThan(1);
		expect(2560 * 1440 * pr * pr).toBeLessThanOrEqual(ULTRA_PIXEL_BUDGET + 1);
		expect(tierPixelRatio(TIERS.ultra, 2, 3840, 2160)).toBe(1); // huge view: no below-1 rendering
	});
});

describe('msaaSamples', () => {
	it('keeps samples × pixels within budget and respects device/tier limits', () => {
		expect(msaaSamples(8, 1920 * 1080, 16)).toBe(8);
		expect(msaaSamples(8, 2560 * 1440, 16)).toBe(4);
		expect(msaaSamples(8, 3840 * 2160, 16)).toBe(2);
		expect(msaaSamples(8, 1920 * 1080, 4)).toBe(4);
		expect(msaaSamples(0, 1920 * 1080, 16)).toBe(0);
		expect(msaaSamples(8, MSAA_SAMPLE_BUDGET, 16)).toBe(0);
	});
});

type Frame = number | ((g: QualityGovernor) => number);

/**
 * Feeds frames for `ms` milliseconds at 60 Hz sampling; returns the new clock. A number is a frame
 * time that ignores quality (vsync / frame cap); a function models GPU cost per tier and scale.
 */
function run(g: QualityGovernor, t0: number, ms: number, frame: Frame): number {
	let t = t0;
	for (const end = t0 + ms; t < end; t += 16.7) g.sample(t, typeof frame === 'number' ? frame : frame(g));
	return t;
}

/** GPU-bound frames on a 60 Hz display: cost scales with tier and pixel count (scale²). */
function gpu(cost: Partial<Record<TierId, number>>): (g: QualityGovernor) => number {
	return (g) => Math.max(16.7, (cost[g.tier] ?? 16.7) * g.renderScale ** 2);
}

describe('QualityGovernor', () => {
	it('lowers render scale before dropping a tier, after ~1.5 s above budget', () => {
		const g = new QualityGovernor('high', 'ultra');
		const heavy = gpu({ high: 45, balanced: 18.5 }); // high: 45 → 32.5 → 22 ms; balanced sits in the band
		let t = run(g, 0, 1000, heavy); // settle window after construction is not active yet (no change happened)
		expect(g.renderScale).toBe(1);
		t = run(g, t, 800, heavy);
		expect(g.renderScale).toBe(0.85);
		expect(g.tier).toBe('high');
		t = run(g, t, 2700, heavy);
		expect(g.renderScale).toBe(0.7);
		run(g, t, 2700, heavy);
		expect(g.tier).toBe('balanced');
		expect(g.renderScale).toBe(1);
	});

	it('hysteresis: frames between calm and budget change nothing', () => {
		const g = new QualityGovernor('balanced', 'high');
		run(g, 0, 60_000, 18.5);
		expect(g.tier).toBe('balanced');
		expect(g.renderScale).toBe(1);
	});

	it('steps up only after a sustained calm period, scale first', () => {
		const g = new QualityGovernor('high', 'ultra');
		let t = run(g, 0, 3000, (q) => (q.renderScale === 1 ? 30 : 16.7)); // → 0.85
		expect(g.renderScale).toBe(0.85);
		t = run(g, t, 9000, 16.7);
		expect(g.renderScale).toBe(0.85); // not yet: 10 s of calm required
		t = run(g, t, 3000, 16.7);
		expect(g.renderScale).toBe(1);
		run(g, t, 12_000, 16.7);
		expect(g.tier).toBe('ultra');
	});

	it('a step-down right after a step-up doubles the calm hold (backoff)', () => {
		const g = new QualityGovernor('balanced', 'high');
		let t = run(g, 0, 12_000, 16.7);
		expect(g.tier).toBe('high'); // probe up
		expect(g.requiredCalmMs).toBe(10_000);
		const heavyHigh = gpu({ balanced: 16, high: 30 });
		t = run(g, t, 4000, heavyHigh); // too slow on high → scale down = failed probe
		expect(g.requiredCalmMs).toBe(20_000);
		run(g, t, 4000, heavyHigh);
		expect(g.requiredCalmMs).toBe(20_000); // further drops in the same slide do not double again
	});

	it('never moves when disabled (manual quality wins) and ignores outliers', () => {
		const g = new QualityGovernor('high', 'ultra');
		g.enabled = false;
		run(g, 0, 20_000, 40);
		expect(g.tier).toBe('high');
		expect(g.renderScale).toBe(1);
		g.enabled = true;
		run(g, 0, 20_000, 400); // tab switch / hitch sized gaps are not samples
		expect(g.tier).toBe('high');
	});

	it('an interruption restarts the hold timers so idle gaps never count as calm', () => {
		const g = new QualityGovernor('balanced', 'high');
		let t = run(g, 0, 9000, 16.7);
		g.interrupt();
		t = run(g, t + 60_000, 9000, 16.7);
		expect(g.tier).toBe('balanced');
		run(g, t, 2000, 16.7);
		expect(g.tier).toBe('high');
	});

	it('stays inside floor and ceiling', () => {
		const low = new QualityGovernor('low', 'balanced');
		run(low, 0, 30_000, gpu({ low: 120, balanced: 240 }));
		expect(low.tier).toBe('low');
		expect(low.renderScale).toBe(0.7);
		const top = new QualityGovernor('ultra', 'ultra');
		run(top, 0, 60_000, 8);
		expect(top.tier).toBe('ultra');
	});

	it('a capped frame rate (30 fps / power saver) is a floor, not a reason to walk down to Low', () => {
		const g = new QualityGovernor('balanced', 'high');
		let t = run(g, 0, 4000, 33.3); // step down to 0.85 is probed and undone: frames did not get faster
		expect(g.renderScale).toBe(1);
		expect(g.tier).toBe('balanced');
		expect(g.budgetMs).toBeGreaterThan(40);
		t = run(g, t, 60_000, 33.3);
		expect(g.tier).not.toBe('low');
		expect(g.renderScale).toBe(1);
		// the cap lifts: the floor expires and is re-probed, a genuinely heavy tier steps down again
		run(g, t, 150_000, gpu({ balanced: 16, high: 30 }));
		expect(g.budgetMs).toBe(20);
		expect(g.tier === 'balanced' || g.renderScale < 1).toBe(true);
	});

	it('a 50 Hz display (20 ms frames) does not drag the tier down', () => {
		const g = new QualityGovernor('high', 'ultra');
		// vsync just above 20 ms; only Ultra at full scale is genuinely GPU-bound
		run(g, 0, 60_000, (q) => Math.max(20.4, q.tier === 'ultra' ? 26 * q.renderScale ** 2 : 12));
		expect(['high', 'ultra']).toContain(g.tier);
	});
});
