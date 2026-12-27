import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { applyPose, compile, MOVES, reelFor, REST, sampleReel, SEQUENCES, type Pose, type Sequence } from '../src/interactions/motion';
import { STYLE_PRESETS } from '../src/render/stylePresets';

const all: Record<string, Sequence> = { ...SEQUENCES, ...MOVES };
const TURN = Math.PI * 2;

describe('camera sequences', () => {
	it('every look has its own', () => {
		for (const p of STYLE_PRESETS) expect(SEQUENCES[p.id], p.id).toBeDefined();
		expect(new Set(Object.values(SEQUENCES).map((s) => JSON.stringify(s.keys))).size).toBe(Object.keys(SEQUENCES).length);
	});

	it.each(Object.keys(all))('%s starts at the framing, ends there and never jerks', (id) => {
		const reel = compile(all[id]!);
		const p: Pose = { ...REST };
		expect(sampleReel(reel, 0, p)).toEqual(REST);
		sampleReel(reel, reel.seconds - 1e-6, p);
		for (const c of ['pitch', 'roll', 'x', 'y', 'z'] as const) expect(p[c], c).toBeCloseTo(0, 3);
		expect(p.zoom).toBeCloseTo(1, 3);
		for (const c of ['spin', 'yaw'] as const) expect(Math.abs(p[c] / TURN - Math.round(p[c] / TURN)), c).toBeLessThan(1e-3);
		// through two rounds: speed changes gently, also over the seam
		const stage = { offset: new Vector3(0, 90, 300), axis: new Vector3(0, 0, 1), radius: 200 };
		const [o, up, sh] = [new Vector3(), new Vector3(), new Vector3()];
		const at = (t: number) => {
			applyPose(stage, sampleReel(reel, t, p), o, up, sh);
			expect(up.length()).toBeCloseTo(1, 5);
			expect(Math.abs(up.dot(o.clone().normalize()))).toBeLessThan(0.995);
			return o.clone().add(sh);
		};
		const dt = 1 / 30;
		let a = at(0);
		let b = at(dt);
		for (let t = 2 * dt; t < reel.seconds * 2; t += dt) {
			const c = at(t);
			expect(c.distanceTo(b), `speed at ${t.toFixed(1)} s`).toBeLessThan(200 * dt);
			expect(c.clone().sub(b).sub(b.clone().sub(a)).length() / dt, `jerk at ${t.toFixed(1)} s`).toBeLessThan(8);
			[a, b] = [b, c];
		}
	});

	it('turning in place keeps the point of view: the axis stays where it is on screen', () => {
		const stage = { offset: new Vector3(60, 70, 300), axis: new Vector3(0, 0, 1), radius: 200 };
		const [o, up, sh] = [new Vector3(), new Vector3(), new Vector3()];
		const look = (t: number) => {
			applyPose(stage, sampleReel(reelFor('spin', 'reactor')!, t, { ...REST }), o, up, sh);
			const view = o.clone().normalize();
			const right = new Vector3().crossVectors(up, view).normalize();
			return [right.dot(stage.axis), new Vector3().crossVectors(view, right).dot(stage.axis), view.dot(stage.axis)];
		};
		const start = look(0);
		for (const t of [10, 33, 61]) look(t).forEach((v, i) => expect(v).toBeCloseTo(start[i]!, 6));
	});
});
