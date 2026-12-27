import type { ClusterPlan } from '../clusters';
import { TWIG_POINTS, type Sculpture } from './kit';

/** The way a signal takes through a form: along its threads, over the main notes, never straight through the picture. */
export function routeBetween(form: Sculpture, plan: ClusterPlan, from: number, to: number): Float32Array | null {
	if (from === to) return null;
	const a = plan.cluster[from] ?? -1;
	const b = plan.cluster[to] ?? -1;
	if (a < 0 || b < 0) return null;
	const pts: number[] = [];
	const walk = (path: ArrayLike<number>, back: boolean): void => {
		const n = path.length / 3;
		for (let i = 0; i < n; i++) {
			const j = (back ? n - 1 - i : i) * 3;
			const l = pts.length;
			const [x, y, z] = [path[j]!, path[j + 1]!, path[j + 2]!];
			if (l >= 3 && Math.hypot(pts[l - 3]! - x, pts[l - 2]! - y, pts[l - 1]! - z) < 0.01) continue;
			pts.push(x, y, z);
		}
	};
	const twig = (i: number): Float32Array => form.twigs.subarray(i * TWIG_POINTS * 3, (i + 1) * TWIG_POINTS * 3);
	if (plan.hubs[a] !== from) walk(twig(from), true);
	if (a !== b) {
		if (a > 0) walk(form.stems[a]!, true);
		if (b > 0) walk(form.stems[b]!, false);
	}
	if (plan.hubs[b] !== to) walk(twig(to), false);
	return pts.length >= 6 ? Float32Array.from(pts) : null;
}

/** Running length at every point, for even speed along the way. */
export function lengths(path: ArrayLike<number>): Float32Array {
	const n = path.length / 3;
	const out = new Float32Array(n);
	for (let i = 1; i < n; i++) out[i] = out[i - 1]! + Math.hypot(path[i * 3]! - path[i * 3 - 3]!, path[i * 3 + 1]! - path[i * 3 - 2]!, path[i * 3 + 2]! - path[i * 3 - 1]!);
	return out;
}

export function alongPath(path: ArrayLike<number>, run: Float32Array, u: number, out: { x: number; y: number; z: number }): void {
	const n = run.length;
	const want = Math.min(Math.max(u, 0), 1) * run[n - 1]!;
	let lo = 0;
	let hi = n - 1;
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1;
		if (run[mid]! <= want) lo = mid;
		else hi = mid;
	}
	const k = (want - run[lo]!) / Math.max(run[hi]! - run[lo]!, 1e-6);
	out.x = path[lo * 3]! + (path[hi * 3]! - path[lo * 3]!) * k;
	out.y = path[lo * 3 + 1]! + (path[hi * 3 + 1]! - path[lo * 3 + 1]!) * k;
	out.z = path[lo * 3 + 2]! + (path[hi * 3 + 2]! - path[lo * 3 + 2]!) * k;
}
