import { describe, expect, it } from 'vitest';
import { ENTRANCES, entranceOf, REST, SEQUENCES } from '../src/interactions/motion';
import { OPENINGS, placeGlide, placeOpening, type OpeningStage } from '../src/render/openings';
import { STYLE_PRESETS } from '../src/render/stylePresets';

const count = 60;
const target = Float32Array.from({ length: count * 3 }, (_, i) => Math.sin(i * 12.9898) * 100);
target.set([0, 0, 0]);
const stage = (way: OpeningStage['way']): OpeningStage => ({
	target, count, way,
	centre: [0, 0, 0],
	radius: 120,
	axis: [0, 1, 0],
	parent: Int32Array.from({ length: count }, (_, i) => (i < 5 ? -1 : 1 + (i % 4))),
	isHub: (i) => i < 5,
	turn: Float32Array.from({ length: count }, (_, i) => (i % 5) / 4),
	rank: Float32Array.from({ length: count }, (_, i) => i / count),
	rnd: (i) => (i * 0.618) % 1,
});
const straight = stage(() => null);
const winding = stage((i) => Float32Array.from([0, 0, 0, 20, 30, 0, target[i * 3]!, target[i * 3 + 1]!, target[i * 3 + 2]!]));

describe('openings', () => {
	it('every look has its own opening, its own entrance and its own camera sequence', () => {
		for (const { id } of STYLE_PRESETS) {
			expect(OPENINGS[id], id).toBeDefined();
			expect(ENTRANCES[id], id).toBeDefined();
			expect(SEQUENCES[id], id).toBeDefined();
		}
		expect(new Set(STYLE_PRESETS.map((p) => JSON.stringify(entranceOf(p.id)))).size).toBe(STYLE_PRESETS.length);
		for (const p of STYLE_PRESETS) for (const k of Object.keys(REST) as (keyof typeof REST)[]) expect(Number.isFinite(entranceOf(p.id)[k])).toBe(true);
	});

	for (const id of Object.keys(OPENINGS)) {
		it(`${id}: stays finite, moves, never jumps and ends exactly in place`, () => {
			for (const s of [straight, winding]) {
				const out = new Float32Array(count * 3);
				let before: Float32Array | null = null;
				let worst = 0;
				let moved = 0;
				for (let f = 0; f <= 400; f++) {
					placeOpening(id, f / 400, s, out);
					for (const v of out) if (!Number.isFinite(v) || Math.abs(v) > 2000) throw new Error(`${id} ${f}: ${v}`);
					if (before) for (let i = 0; i < count; i++) {
						const d = Math.hypot(out[i * 3]! - before[i * 3]!, out[i * 3 + 1]! - before[i * 3 + 1]!, out[i * 3 + 2]! - before[i * 3 + 2]!);
						worst = Math.max(worst, d);
						moved += d;
					}
					before = out.slice();
				}
				expect(worst).toBeLessThan(26);
				expect(moved / count).toBeGreaterThan(20);
				expect(Array.from(out)).toEqual(Array.from(target));
			}
		});
	}

	it('a vault with a single note and an unknown look still open', () => {
		const one: OpeningStage = { ...straight, count: 1, target: new Float32Array(3) };
		const out = new Float32Array(3);
		for (const id of [...Object.keys(OPENINGS), 'made by someone else']) for (const u of [0, 0.3, 1]) {
			placeOpening(id, u, one, out);
			expect(out.every(Number.isFinite)).toBe(true);
		}
	});

	it('a preview glides from what is on screen to the look', () => {
		const from = target.map((v) => 50 - v);
		const out = new Float32Array(count * 3);
		placeGlide(from, target, 0, out);
		expect(Array.from(out)).toEqual(Array.from(from));
		placeGlide(from, target, 1, out);
		expect(out[30]).toBeCloseTo(target[30]!, 4);
	});
});
