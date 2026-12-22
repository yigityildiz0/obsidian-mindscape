import type { GraphNode } from '../types';

export type PositionCache = Record<string, [number, number, number]>;

const round = (v: number | undefined): number => Math.round((v ?? 0) * 10) / 10;

/**
 * Warm-start cache after a layout settled. Notes hidden by a filter keep their last position, so clearing
 * the filter or reopening the view does not start from scratch; entries of deleted notes are dropped.
 */
export function mergePositionCache(
	old: PositionCache,
	nodes: readonly GraphNode[],
	positions: Float32Array,
	exists: (id: string) => boolean,
): PositionCache {
	const next: PositionCache = {};
	nodes.forEach((n, i) => {
		next[n.id] = [round(positions[i * 3]), round(positions[i * 3 + 1]), round(positions[i * 3 + 2])];
	});
	for (const id of Object.keys(old)) {
		const p = old[id];
		if (p && !(id in next) && exists(id)) next[id] = p;
	}
	return next;
}
