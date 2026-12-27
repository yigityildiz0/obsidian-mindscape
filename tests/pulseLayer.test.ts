import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { MAX_EFFECTS, PulseLayer } from '../src/render/PulseLayer';
import type { PulseStyle } from '../src/integrations/agentPulse';
import { arcPoint, CURVE_BOW, fillLinkPositions } from '../src/render/linkCurves';

function makeLayer() {
	const objects: Object3D[] = [];
	const nodePosition = vi.fn((i: number, out: Vector3) => out.set(i * 10, 0, 0));
	const layer = new PulseLayer({
		addObject: (o) => objects.push(o),
		removeObject: (o) => objects.splice(objects.indexOf(o), 1),
		nodePosition,
		nodeRadius: () => 2,
		linkCurvature: () => 0.5,
		pixelScale: () => 500,
	});
	return { layer, objects, nodePosition };
}

const style = (name: PulseStyle['name']): PulseStyle => ({ name, durationMs: 1000, intensity: 1 });

describe('PulseLayer', () => {
	it('does no per-frame work while nothing is alive', () => {
		const { layer, nodePosition } = makeLayer();
		layer.update(0.016);
		expect(nodePosition).not.toHaveBeenCalled();
		expect(layer.alive).toBe(false);
	});

	it('caps live effects and expires them after the style duration', () => {
		const { layer } = makeLayer();
		for (let i = 0; i < 300; i++) layer.push({ node: i % 50, lane: 'a', color: '#ff00aa', linkedToPrev: i % 2 === 0, style: style('comet') });
		expect(layer.liveCount).toBeLessThanOrEqual(MAX_EFFECTS);
		layer.update(0.05);
		expect(layer.alive).toBe(true);
		for (let i = 0; i < 30; i++) layer.update(0.1);
		expect(layer.alive).toBe(false);
	});

	it('heat glows share the budget', () => {
		const { layer } = makeLayer();
		for (let i = 0; i < 300; i++) layer.push({ node: i, lane: `l${i % 3}`, color: '#ffaa00', linkedToPrev: true, style: style('heat') });
		expect(layer.liveCount).toBeLessThanOrEqual(MAX_EFFECTS);
	});

	it('reduced motion shows static halos only', () => {
		const { layer } = makeLayer();
		layer.setReducedMotion(true);
		layer.push({ node: 1, lane: 'a', color: '#fff', linkedToPrev: false, style: style('comet') });
		layer.push({ node: 2, lane: 'a', color: '#fff', linkedToPrev: true, style: style('synapse') });
		expect(layer.liveCount).toBe(2); // one halo per event, no ring / comet / flash
	});

	it.each(['target', 'beam', 'spark', 'orbit'] as const)('%s draws for reading and writing, then ends', (name) => {
		const { layer, objects } = makeLayer();
		for (const [i, writes] of [false, true, false].entries()) layer.push({ node: i + 1, lane: 'a', color: '#7fd4ff', linkedToPrev: i === 1, writes, style: style(name) });
		for (let i = 0; i < 4; i++) layer.update(0.1);
		expect(objects.some((o) => o.visible)).toBe(true);
		for (let i = 0; i < 30; i++) layer.update(0.1);
		expect(layer.alive).toBe(false);
	});

	it('disposes and removes its scene objects', () => {
		const { layer, objects } = makeLayer();
		expect(objects.length).toBe(2);
		layer.dispose();
		expect(objects.length).toBe(0);
	});
});

describe('arcPoint follows the rendered link curve', () => {
	it('matches fillLinkPositions at segment ends', () => {
		const positions = new Float32Array([10, 5, -3, 80, -20, 40]);
		const K = 8;
		const out = new Float32Array(K * 6);
		fillLinkPositions(out, positions, [{ source: 0, target: 1 }], K, 0.6);
		const q = { x: 0, y: 0, z: 0 };
		for (let i = 1; i <= K; i++) {
			arcPoint(10, 5, -3, 80, -20, 40, 0.6 * CURVE_BOW, i / K, q);
			const o = (i - 1) * 6 + 3;
			expect(q.x).toBeCloseTo(out[o]!, 3);
			expect(q.y).toBeCloseTo(out[o + 1]!, 3);
			expect(q.z).toBeCloseTo(out[o + 2]!, 3);
		}
	});
});
