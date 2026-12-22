import { describe, expect, it } from 'vitest';
import { mergePositionCache } from '../src/data/positionCache';
import type { GraphNode } from '../src/types';

const node = (id: string) => ({ id }) as GraphNode;

describe('mergePositionCache', () => {
	it('keeps notes that a filter hides and drops deleted ones', () => {
		const old = { 'a.md': [1, 1, 1], 'hidden.md': [2, 2, 2], 'deleted.md': [3, 3, 3] } as Record<string, [number, number, number]>;
		const next = mergePositionCache(old, [node('a.md')], new Float32Array([10.04, 20.06, 30]), (id) => id !== 'deleted.md');
		expect(next).toEqual({ 'a.md': [10, 20.1, 30], 'hidden.md': [2, 2, 2] });
	});

	it('an empty graph (filter without a match) does not wipe the cache', () => {
		const old = { 'a.md': [1, 2, 3] } as Record<string, [number, number, number]>;
		expect(mergePositionCache(old, [], new Float32Array(0), () => true)).toEqual(old);
	});
});
