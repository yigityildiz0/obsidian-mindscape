import { describe, expect, it } from 'vitest';
import { MainThreadForceLayout } from '../src/layout/MainThreadForceLayout';
import { STYLE_PRESETS } from '../src/render/stylePresets';
import { toLayoutParams } from '../src/settings';
import type { GraphData } from '../src/types';

function makeGraph(): GraphData {
	const nodes = [
		{ id: 'A.md', name: 'A', folderTop: '', degree: 2, inDegree: 1, outDegree: 1, fileSize: 100, tags: [], unresolved: false, tag: false },
		{ id: 'B.md', name: 'B', folderTop: 'f1', degree: 1, inDegree: 1, outDegree: 0, fileSize: 100, tags: [], unresolved: false, tag: false },
		{ id: 'C.md', name: 'C', folderTop: 'f2', degree: 1, inDegree: 0, outDegree: 1, fileSize: 100, tags: [], unresolved: false, tag: false },
	];
	return { nodes, links: [{ source: 0, target: 1 }, { source: 2, target: 0 }] };
}

describe('pinnedIndex layout anchor', () => {
	it('keeps the pinned node anchored at the origin across ticks', () => {
		const data = makeGraph();
		const positions = new Float32Array([40, -25, 30, 120, 60, -40, -80, 90, 55]);
		const minimal = STYLE_PRESETS.find((p) => p.id === 'minimal')!;
		const layout = new MainThreadForceLayout();
		layout.init(data, positions, { ...toLayoutParams(minimal.physics), pinnedIndex: 0 }, 1);
		for (let i = 0; i < 40; i++) layout.step();
		expect(positions[0]).toBe(0);
		expect(positions[1]).toBe(0);
		expect(positions[2]).toBe(0);
		layout.dispose();
	});

	it('moves the anchor when pinnedIndex changes and releases it when cleared', () => {
		const data = makeGraph();
		const positions = new Float32Array([40, -25, 30, 120, 60, -40, -80, 90, 55]);
		const minimal = STYLE_PRESETS.find((p) => p.id === 'minimal')!;
		const base = toLayoutParams(minimal.physics);
		const layout = new MainThreadForceLayout();
		layout.init(data, positions, { ...base, pinnedIndex: 0 }, 1);
		for (let i = 0; i < 10; i++) layout.step();
		expect(positions[0]).toBe(0);

		layout.updateParams({ ...base, pinnedIndex: 1 });
		for (let i = 0; i < 20; i++) layout.step();
		expect(positions[3]).toBe(0);
		expect(positions[4]).toBe(0);
		expect(positions[5]).toBe(0);

		layout.updateParams({ ...base });
		for (let i = 0; i < 30; i++) layout.step();
		// Released node is free to move away from origin under link + charge forces
		expect(Math.hypot(positions[3]!, positions[4]!, positions[5]!)).toBeGreaterThan(0);
		layout.dispose();
	});
});
