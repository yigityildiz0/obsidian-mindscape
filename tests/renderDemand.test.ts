import { describe, expect, it } from 'vitest';
import { cruiseIntervalMs, demandIntervalMs, frameDemand, type FrameDemandInput } from '../src/timing/renderDemand';
import { TIERS } from '../src/quality/tiers';

const still: FrameDemandInput = {
	layoutActive: false,
	cameraMoving: false,
	directorAnimating: false,
	effectsAnimating: false,
	pulsesAlive: false,
	ambient: false,
	reducedMotion: false,
	bench: false,
};

describe('idle rotation frame rate', () => {
	it('follows the setting in front and drops to 30 behind another window', () => {
		expect(cruiseIntervalMs(60, true)).toBeCloseTo(1000 / 60);
		expect(cruiseIntervalMs(0, true)).toBe(0); // display rate
		expect(cruiseIntervalMs(60, false)).toBeCloseTo(1000 / 30);
	});
});

describe('render on demand', () => {
	it('a settled, still scene with no ambient motion is idle', () => {
		expect(frameDemand(still)).toBe('idle');
	});

	it.each([
		'layoutActive',
		'cameraMoving',
		'directorAnimating',
		'effectsAnimating',
		'pulsesAlive',
		'bench',
	] as const)('%s keeps frames continuous, even over ambient', (key) => {
		expect(frameDemand({ ...still, [key]: true })).toBe('continuous');
		expect(frameDemand({ ...still, ambient: true, [key]: true })).toBe('continuous');
	});

	it('only twinkle/drift → ambient, capped to 30 fps on Low/Balanced, uncapped on High/Ultra', () => {
		const d = frameDemand({ ...still, ambient: true });
		expect(d).toBe('ambient');
		expect(demandIntervalMs(d, TIERS.low.ambientFps)).toBeCloseTo(1000 / 30);
		expect(demandIntervalMs(d, TIERS.balanced.ambientFps)).toBeCloseTo(1000 / 30);
		expect(demandIntervalMs(d, TIERS.high.ambientFps)).toBe(0);
		expect(demandIntervalMs(d, TIERS.ultra.ambientFps)).toBe(0);
		expect(demandIntervalMs('continuous', TIERS.low.ambientFps)).toBe(0);
	});

	it('reduced motion freezes ambient drift, so an otherwise still scene goes idle', () => {
		expect(frameDemand({ ...still, ambient: true, reducedMotion: true })).toBe('idle');
		expect(frameDemand({ ...still, ambient: true, reducedMotion: true, cameraMoving: true })).toBe('continuous');
	});

	it('once calm, ambient frames slow down on every tier (High/Ultra 30 fps, Low/Balanced 15 fps)', () => {
		expect(demandIntervalMs('ambient', TIERS.high.ambientFps, true)).toBeCloseTo(1000 / 30);
		expect(demandIntervalMs('ambient', TIERS.ultra.ambientFps, true)).toBeCloseTo(1000 / 30);
		expect(demandIntervalMs('ambient', TIERS.low.ambientFps, true)).toBeCloseTo(1000 / 15);
		expect(demandIntervalMs('ambient', TIERS.balanced.ambientFps, true)).toBeCloseTo(1000 / 15);
		expect(demandIntervalMs('continuous', TIERS.high.ambientFps, true)).toBe(0);
		expect(demandIntervalMs('idle', TIERS.high.ambientFps, true)).toBe(0);
	});
});
