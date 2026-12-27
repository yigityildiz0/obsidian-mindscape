import { describe, expect, it } from 'vitest';
import { buildClusterPlan, clusterCount } from '../src/layout/clusters';
import { MainThreadForceLayout } from '../src/layout/MainThreadForceLayout';
import { STYLE_PRESETS } from '../src/render/stylePresets';
import { toLayoutParams } from '../src/settings';
import type { GraphNode } from '../src/types';

/** A centre, `hubs` main notes linked to it, each with `side` notes; a few links across. */
function graph(hubs: number, side: number) {
	const nodes: GraphNode[] = [];
	const links: { source: number; target: number }[] = [];
	const add = (id: string) => nodes.push({ id, name: id, folderTop: '', degree: 0, inDegree: 0, outDegree: 0, fileSize: 0, tags: [], unresolved: false, tag: false }) - 1;
	const centre = add('Me.md');
	const main: number[] = [];
	for (let h = 0; h < hubs; h++) {
		const hub = add(`Hub ${h}.md`);
		main.push(hub);
		links.push({ source: centre, target: hub });
		for (let k = 0; k < side; k++) links.push({ source: hub, target: add(`Hub ${h} note ${k}.md`) });
	}
	for (let h = 1; h < hubs; h++) links.push({ source: main[h]! + 1, target: main[h - 1]! + 1 });
	for (const l of links) for (const i of [l.source, l.target]) nodes[i]!.degree++;
	return { nodes, links, centre, main };
}

describe('constellation plan', () => {
	it('finds the main notes and gives every side note to its own', () => {
		const g = graph(9, 12);
		const plan = buildClusterPlan({ ...g })!;
		expect(plan.hubs[0]).toBe(g.centre);
		expect([...plan.hubs].slice(1).sort((a, b) => a - b)).toEqual(g.main);
		for (const [h, hub] of g.main.entries()) {
			for (let k = 1; k <= 12; k++) expect(plan.parent[hub + k], `hub ${h} note ${k}`).toBe(hub);
			expect(plan.parent[hub]).toBe(g.centre);
		}
	});

	it('spreads in all three dimensions, but not as a perfect sphere', () => {
		const plan = buildClusterPlan({ ...graph(16, 10) })!;
		const axis = [0, 1, 2].map((c) => {
			let sum = 0;
			for (let k = 1; k < plan.hubs.length; k++) sum += plan.anchors[k * 3 + c]! ** 2;
			return Math.sqrt(sum / (plan.hubs.length - 1));
		});
		expect(Math.min(...axis) / Math.max(...axis)).toBeGreaterThan(0.6);
		const r = [...plan.hubs].slice(1).map((_, k) => Math.hypot(...plan.anchors.subarray((k + 1) * 3, (k + 1) * 3 + 3)));
		expect(Math.max(...r) / Math.min(...r)).toBeGreaterThan(1.15);
	});

	it('is the same every time and works for tiny and unlinked graphs too', () => {
		const g = graph(8, 9);
		expect(buildClusterPlan({ ...g })!.anchors).toEqual(buildClusterPlan({ ...g })!.anchors);
		expect(buildClusterPlan({ ...graph(1, 3) })!.hubs.length).toBeGreaterThan(1);
		expect(buildClusterPlan({ nodes: g.nodes, links: [], centre: 0 })!.hubs.length).toBeGreaterThan(2);
		expect(buildClusterPlan({ nodes: [], links: [], centre: -1 })).toBeNull();
		expect(clusterCount(445)).toBeLessThanOrEqual(28);
	});

	it('the layout settles with side notes nearer to their main note than to any other', () => {
		const g = graph(9, 12);
		const clusters = buildClusterPlan({ ...g });
		const pos = new Float32Array(g.nodes.length * 3).map((_, i) => ((i * 7919) % 200) - 100);
		const layout = new MainThreadForceLayout();
		layout.init({ nodes: g.nodes, links: g.links, clusters }, pos, { ...toLayoutParams(STYLE_PRESETS.find((p) => p.id === 'minimal')!.physics), pinnedIndex: g.centre }, 1);
		for (let i = 0; i < 320 && !layout.isSettled(); i++) layout.step();
		const d = (a: number, b: number) => Math.hypot(pos[a * 3]! - pos[b * 3]!, pos[a * 3 + 1]! - pos[b * 3 + 1]!, pos[a * 3 + 2]! - pos[b * 3 + 2]!);
		let own = 0;
		for (const hub of g.main) for (let k = 1; k <= 12; k++) if (g.main.every((o) => o === hub || d(hub + k, hub) < d(hub + k, o))) own++;
		expect(own / (9 * 12)).toBeGreaterThan(0.95);
		expect(d(g.centre, g.centre)).toBe(0);
		expect(pos.every(Number.isFinite)).toBe(true);
	});
});
