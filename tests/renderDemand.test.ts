import { describe, expect, it } from 'vitest';
import { demandIntervalMs, frameDemand, type FrameDemandInput } from '../src/timing/renderDemand';
import { TIERS } from '../src/quality/tiers';

const still: FrameDemandInput = {
	layoutActive: false,
	cameraMoving: false,
	directorAnimating: false,
	effectsAnimating: false,
	pulsesAlive: false,
	ambient: false,
	bench: false,
};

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
});
