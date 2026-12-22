import { describe, expect, it } from 'vitest';
import type { BufferAttribute, Object3D, Points } from 'three';
import { FlowLayer, MAX_FLOW_LINKS } from '../src/render/FlowLayer';

function setup() {
	const objects = new Set<Object3D>();
	const layer = new FlowLayer({
		addObject: (o) => objects.add(o),
		removeObject: (o) => objects.delete(o),
		nodePosition: (i, out) => out.set(i * 100, 0, 0),
		linkCurvature: () => 0,
		pixelScale: () => 500,
	});
	const attr = (name: string) => ([...objects][0] as Points).geometry.getAttribute(name) as BufferAttribute;
	return { layer, objects, attr };
}

describe('FlowLayer', () => {
	it('costs nothing without a selection', () => {
		const { layer, objects } = setup();
		layer.update(0.1);
		expect(layer.alive).toBe(false);
		expect(objects.size).toBe(0);
	});

	it('moves lights from the linking note to the linked one', () => {
		const { layer, attr } = setup();
		layer.setLinks([{ source: 0, target: 1 }], '#ff0000');
		layer.update(0.1);
		const x0 = attr('position').getX(0);
		layer.update(0.1);
		const x1 = attr('position').getX(0);
		expect(x1).toBeGreaterThan(x0);
		expect(x1).toBeLessThanOrEqual(100);
	});

	it('caps the lights of a huge hub', () => {
		const { layer, attr } = setup();
		layer.setLinks(Array.from({ length: 5000 }, (_, i) => ({ source: 0, target: i + 1 })), '#ffffff');
		expect(attr('position').count).toBe(MAX_FLOW_LINKS * 2);
	});

	it('removes its objects when switched off, cleared or disposed', () => {
		const { layer, objects } = setup();
		const links = [{ source: 0, target: 1 }];
		layer.setLinks(links, '#ffffff');
		layer.setEnabled(false);
		expect(objects.size).toBe(0);
		expect(layer.alive).toBe(false);
		layer.setEnabled(true);
		expect(objects.size).toBe(1);
		layer.setLinks([], '#ffffff');
		expect(objects.size).toBe(0);
		layer.setLinks(links, '#ffffff');
		layer.setLightMode(true);
		expect(objects.size).toBe(1);
		layer.dispose();
		expect(objects.size).toBe(0);
	});
});
