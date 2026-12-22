import { describe, expect, it } from 'vitest';
import { forceManyBody, type SimNode } from 'd3-force-3d';
import { forceCharge } from '../src/layout/chargeForce';

/** Deterministic points: clustered, spread over several scales, off-centre. */
function cloud(n: number, scale: number): SimNode[] {
	let s = 42;
	const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
	return Array.from({ length: n }, (_, index) => {
		const r = scale * rnd() ** 3;
		return { index, x: r * (rnd() - 0.4), y: r * (rnd() - 0.5), z: r * (rnd() - 0.6), vx: 0, vy: 0, vz: 0 };
	});
}

const run = (nodes: SimNode[], force: { (alpha: number): void; initialize?: (n: SimNode[], ...a: never[]) => void }) => {
	const copy = nodes.map((n) => ({ ...n }));
	(force.initialize as (n: SimNode[], random: () => number, dim: number) => void)(copy, () => 0.75, 3);
	force(0.7);
	return copy.map((n) => [n.vx ?? 0, n.vy ?? 0, n.vz ?? 0]);
};

function expectSame(nodes: SimNode[]): void {
	const reference = run(nodes, forceManyBody<SimNode>().strength(-170).distanceMax(800));
	const ours = run(nodes, forceCharge(-170, 800));
	const scale = Math.max(...reference.flat().map(Math.abs), 1e-9);
	ours.forEach((v, i) => v.forEach((x, k) => expect(Math.abs(x - reference[i]![k]!) / scale).toBeLessThan(1e-9)));
}

describe('forceCharge', () => {
	it.each([
		[1, 100],
		[2, 100],
		[336, 300],
		[2000, 900],
		[500, 6000], // wider than distanceMax
	])('matches d3-force-3d for %i nodes over %i units', (n, scale) => expectSame(cloud(n, scale)));

	it('matches it for notes on the same spot and on one axis', () => {
		const nodes = cloud(40, 200);
		for (let i = 0; i < 10; i++) Object.assign(nodes[i]!, { x: 5, y: 5, z: 5 });
		for (let i = 10; i < 20; i++) Object.assign(nodes[i]!, { y: 0, z: 0 });
		expectSame(nodes);
	});

	it('does nothing without nodes or charge, and leaves broken positions out', () => {
		expect(run([], forceCharge(-100, 800) as never)).toEqual([]);
		expect(run(cloud(5, 50), forceCharge(0, 800) as never).flat().every((v) => v === 0)).toBe(true);
		const broken = cloud(5, 50);
		broken[1]!.x = NaN;
		broken[2]!.x = NaN;
		const v = run(broken, forceCharge(-100, 800));
		expect(v.flat().every(Number.isFinite)).toBe(true);
		expect([v[0]!.some((x) => x !== 0), v[2]]).toEqual([true, [0, 0, 0]]);
	});

	it('takes a new strength without a new force', () => {
		const nodes = cloud(50, 100);
		const f = forceCharge(-10, 800);
		const weak = run(nodes, f);
		const strong = run(nodes, f.strength(-20));
		expect(strong[0]![0]! / weak[0]![0]!).toBeCloseTo(2);
	});
});
