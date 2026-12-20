import { describe, expect, it } from 'vitest';
import type { SimNode } from 'd3-force-3d';
import { cerebellumTarget, cortexGroups, cortexShape, cortexTarget, forceCortex, lobeAnchor, lobeSides } from '../src/layout/galaxyForces';

/** Normalised ellipsoid radius of p relative to the hemisphere on `side` (1 = on the surface). */
function shellRadius(x: number, y: number, z: number, side: -1 | 1, R: number): number {
	const { ax, by, cz, cx } = cortexShape(R);
	return Math.hypot((z - side * cx) / ax, y / by, x / cz);
}

function rng(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 0xffffffff;
	};
}

describe('cortexTarget', () => {
	const R = 300;
	const { gap, floor } = cortexShape(R);

	it('projects points onto the hemisphere surface (or the flat medial wall / base)', () => {
		const rand = rng(7);
		for (let i = 0; i < 500; i++) {
			const p = [(rand() * 2 - 1) * 2 * R, (rand() * 2 - 1) * 2 * R, (rand() * 2 - 1) * 2 * R] as const;
			const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
			const [x, y, z] = cortexTarget(p[0], p[1], p[2], side, R);
			expect(z * side).toBeGreaterThanOrEqual(gap / 2 - 1e-9); // never crosses the fissure
			expect(y).toBeGreaterThanOrEqual(floor - 1e-9); // flat base
			const onWall = Math.abs(z * side - gap / 2) < 1e-9 || Math.abs(y - floor) < 1e-9;
			if (!onWall) expect(shellRadius(x, y, z, side, R)).toBeCloseTo(1, 6);
		}
	});

	it('depth < 1 lands inside the shell', () => {
		const [x, y, z] = cortexTarget(30, 10, 2 * R, 1, R, 0.85);
		expect(shellRadius(x, y, z, 1, R)).toBeCloseTo(0.85, 6);
	});

	it('lobe anchors sit on their hemisphere, front to back', () => {
		let prev = -Infinity;
		for (let k = 0; k < 4; k++) {
			const p = lobeAnchor(1, k, 4, R);
			expect(p[2]).toBeGreaterThan(0);
			expect(p[0]).toBeGreaterThan(prev);
			prev = p[0];
		}
		expect(lobeAnchor(-1, 0, 3, R)[2]).toBeLessThan(0);
	});

	it('lobeSides balances group sizes across hemispheres', () => {
		const sizes = [46, 27, 19, 24, 30, 23, 17];
		const groups = Int32Array.from(sizes.flatMap((s, g) => new Array<number>(s).fill(g)));
		const { side, perSide } = lobeSides(groups, groups.length);
		let left = 0;
		sizes.forEach((s, g) => (left += side[g] === -1 ? s : 0));
		const total = sizes.reduce((a, b) => a + b, 0);
		expect(Math.abs(2 * left - total)).toBeLessThanOrEqual(20);
		expect(perSide[0] + perSide[1]).toBe(sizes.length);
	});

	it('cerebellumTarget sits below and behind the cerebrum, across the midline', () => {
		const { cbx, cby } = cortexShape(R);
		const [x, y, z] = cerebellumTarget(R, 0, 0.3 * R, R);
		expect(Math.abs(y - cby)).toBeLessThan(0.2 * R);
		expect(x).toBeGreaterThan(cbx);
		expect(z).toBeGreaterThan(0);
	});
});

describe('forceCortex', () => {
	it('random points end near the two hemisphere surfaces', () => {
		const R = 200;
		const rand = rng(42);
		const n = 300;
		const nodes: SimNode[] = Array.from({ length: n }, (_, i) => ({
			index: i,
			x: (rand() * 2 - 1) * R * 1.5,
			y: (rand() * 2 - 1) * R * 1.5,
			z: (rand() * 2 - 1) * R * 1.5,
			vx: 0,
			vy: 0,
			vz: 0,
		}));
		const groups = Int32Array.from({ length: n }, (_, i) => (i % 5 === 0 ? -1 : i % 4));
		const degrees = Float32Array.from({ length: n }, () => 2);
		const force = forceCortex(0.8, groups, degrees, R);
		force.initialize?.(nodes, Math.random, 3);
		for (let tick = 0; tick < 300; tick++) {
			force(1);
			for (const nd of nodes) {
				nd.vx = (nd.vx ?? 0) * 0.6;
				nd.vy = (nd.vy ?? 0) * 0.6;
				nd.vz = (nd.vz ?? 0) * 0.6;
				nd.x = (nd.x ?? 0) + nd.vx;
				nd.y = (nd.y ?? 0) + nd.vy;
				nd.z = (nd.z ?? 0) + nd.vz;
			}
		}
		const { gap } = cortexShape(R);
		let left = 0;
		for (const nd of nodes) {
			const side: -1 | 1 = (nd.z ?? 0) < 0 ? -1 : 1;
			if (side < 0) left++;
			expect(Math.abs(nd.z ?? 0)).toBeGreaterThan(gap / 2 - 1);
			const r = shellRadius(nd.x ?? 0, nd.y ?? 0, nd.z ?? 0, side, R);
			// on the cortical shell: between the deepest hub depth and slightly past the surface
			expect(r).toBeGreaterThan(0.75);
			expect(r).toBeLessThan(1.1);
		}
		// both hemispheres are populated
		expect(left).toBeGreaterThan(n * 0.25);
		expect(left).toBeLessThan(n * 0.75);
	});

	it('cortexGroups: sorted top folders, -1 for root, tags and unresolved', () => {
		const g = cortexGroups([
			{ folderTop: 'b', unresolved: false, tag: false },
			{ folderTop: 'a', unresolved: false, tag: false },
			{ folderTop: '', unresolved: false, tag: false },
			{ folderTop: '__tag__', unresolved: false, tag: true },
			{ folderTop: '__unresolved__', unresolved: true, tag: false },
		]);
		expect(Array.from(g)).toEqual([1, 0, -1, -1, -1]);
	});
});
