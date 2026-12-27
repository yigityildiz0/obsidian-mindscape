import type { Force, SimLink, SimNode } from 'd3-force-3d';
import { rand } from '../data/seed';

/**
 * Constellation layout: main notes stand around the centre in every direction, each with its own
 * side notes gathered around it. The plan (who belongs to whom, where each main note stands) is
 * computed once per graph on the main thread; the force that holds it runs in the layout worker.
 */
export interface ClusterPlan {
	/** Cluster of each node (index into anchors / radii), -1 = free. The centre's own cluster is 0. */
	cluster: Int32Array;
	/** Main note of each cluster (node index). */
	hubs: Int32Array;
	/** x,y,z per cluster. */
	anchors: Float32Array;
	/** How far the side notes of a cluster may spread. */
	radii: Float32Array;
	/** The note each note hangs from (main note, or the centre for a main note); -1 = none. */
	parent: Int32Array;
	/** Form looks: a fixed place for every note (x,y,z), see forms.ts. */
	targets?: Float32Array;
}

export interface ClusterInput {
	nodes: readonly { id: string; degree: number; unresolved: boolean; tag: boolean }[];
	links: readonly { source: number; target: number }[];
	/** Notes with the same key (their colour) like to sit side by side. */
	groupOf?: (i: number) => string;
	/** Note in the middle; -1 = the best connected one. */
	centre: number;
}

/** Fewer than this many notes: nothing to gather. */
const MIN_NODES = 12;
const MIN_SIDE_NOTES = 4;
/** Typical distance between two neighbouring notes of one cluster. */
const SPACING = 13;
const RELAX_STEPS = 260;

export function clusterCount(n: number): number {
	return Math.min(Math.max(Math.round(0.85 * Math.sqrt(n)), 4), 28);
}

export function buildClusterPlan(input: ClusterInput): ClusterPlan | null {
	const { nodes, links } = input;
	const n = nodes.length;
	if (n < MIN_NODES || links.length === 0) return null;
	const groupOf = input.groupOf ?? (() => '');
	const adj: number[][] = nodes.map(() => []);
	for (const l of links) {
		if (l.source === l.target) continue;
		adj[l.source]?.push(l.target);
		adj[l.target]?.push(l.source);
	}
	const deg = adj.map((a) => a.length);
	const byDegree = [...nodes.keys()].sort((a, b) => deg[b]! - deg[a]! || (nodes[a]!.id < nodes[b]!.id ? -1 : 1));
	const centre = input.centre >= 0 && input.centre < n ? input.centre : byDegree[0]!;

	// —— main notes: well connected, but not two that share most of their neighbours ——
	const want = clusterCount(n);
	const hubs: number[] = [centre];
	const seen = new Uint8Array(n);
	const similar = (a: number, b: number): number => {
		for (const x of adj[a]!) seen[x] = 1;
		let both = 0;
		for (const x of adj[b]!) both += seen[x]!;
		for (const x of adj[a]!) seen[x] = 0;
		return both / Math.max(Math.min(deg[a]!, deg[b]!), 1);
	};
	for (const limit of [0.45, 0.7]) {
		for (const i of byDegree) {
			if (hubs.length > want) break;
			if (deg[i]! < MIN_SIDE_NOTES || hubs.includes(i) || nodes[i]!.unresolved) continue;
			if (hubs.every((h) => h === centre || similar(h, i) < limit)) hubs.push(i);
		}
	}
	if (hubs.length < 3) return null;

	// —— side notes: the main note they share most with; big hubs do not swallow everything ——
	const cluster = new Int32Array(n).fill(-1);
	const parent = new Int32Array(n).fill(-1);
	hubs.forEach((h, k) => {
		cluster[h] = k;
		if (k > 0) parent[h] = centre;
	});
	const hubOf = new Map(hubs.map((h, k) => [h, k]));
	const score = new Float64Array(hubs.length);
	for (let i = 0; i < n; i++) {
		if (cluster[i]! >= 0) continue;
		score.fill(0);
		for (const j of adj[i]!) {
			const direct = hubOf.get(j);
			if (direct !== undefined) score[direct]! += 2.5 / Math.sqrt(deg[j]!);
			for (const h of adj[j]!) {
				const k = hubOf.get(h);
				if (k !== undefined) score[k]! += 1 / (deg[j]! * Math.sqrt(deg[h]!)); // through a shared neighbour
			}
		}
		const g = groupOf(i);
		let best = -1;
		let bestScore = 0;
		for (let k = 0; k < hubs.length; k++) {
			// the centre keeps only what belongs to nobody else
			const s = score[k]! * (k === 0 ? 0.25 : 1) * (groupOf(hubs[k]!) === g ? 2.2 : 1);
			if (s > bestScore) [best, bestScore] = [k, s];
		}
		if (best < 0) continue;
		cluster[i] = best;
		parent[i] = hubs[best]!;
	}

	// —— directions: spread over the sphere, same colour close together, bigger clusters get more room ——
	const K = hubs.length;
	const size = new Float64Array(K);
	for (let i = 0; i < n; i++) if (cluster[i]! >= 0) size[cluster[i]!]!++;
	const groups = [...new Set(hubs.slice(1).map((h) => groupOf(h)))].sort();
	const dir = new Float64Array(K * 3);
	const golden = Math.PI * (3 - Math.sqrt(5));
	for (let k = 1; k < K; k++) {
		const g = groups.indexOf(groupOf(hubs[k]!));
		const y = groups.length > 1 ? 1 - (2 * (g + 0.5)) / groups.length : 0;
		const r = Math.sqrt(1 - y * y);
		const id = nodes[hubs[k]!]!.id;
		dir[k * 3] = Math.cos(golden * g) * r + (rand(id) - 0.5) * 0.9;
		dir[k * 3 + 1] = y + (rand(`${id}:y`) - 0.5) * 0.9;
		dir[k * 3 + 2] = Math.sin(golden * g) * r + (rand(`${id}:z`) - 0.5) * 0.9;
	}
	const normalize = (k: number) => {
		const l = Math.hypot(dir[k * 3]!, dir[k * 3 + 1]!, dir[k * 3 + 2]!) || 1;
		for (let c = 0; c < 3; c++) dir[k * 3 + c]! /= l;
	};
	for (let k = 1; k < K; k++) normalize(k);
	for (let step = 0; step < RELAX_STEPS; step++) {
		const heat = 0.06 * (1 - step / RELAX_STEPS);
		for (let a = 1; a < K; a++) {
			for (let b = a + 1; b < K; b++) {
				let dx = dir[a * 3]! - dir[b * 3]!;
				let dy = dir[a * 3 + 1]! - dir[b * 3 + 1]!;
				let dz = dir[a * 3 + 2]! - dir[b * 3 + 2]!;
				const d2 = Math.max(dx * dx + dy * dy + dz * dz, 0.01);
				const same = groupOf(hubs[a]!) === groupOf(hubs[b]!);
				const push = (heat * Math.cbrt(size[a]! * size[b]!) * (same ? 0.55 : 1)) / (d2 * 8);
				const l = Math.sqrt(d2);
				dx /= l;
				dy /= l;
				dz /= l;
				const p = Math.min(push, 0.12);
				dir[a * 3]! += dx * p;
				dir[a * 3 + 1]! += dy * p;
				dir[a * 3 + 2]! += dz * p;
				dir[b * 3]! -= dx * p;
				dir[b * 3 + 1]! -= dy * p;
				dir[b * 3 + 2]! -= dz * p;
			}
		}
		for (let k = 1; k < K; k++) normalize(k);
	}

	// —— distances: uneven on purpose, a ball but never a perfect sphere ——
	const radii = new Float32Array(K);
	for (let k = 0; k < K; k++) radii[k] = SPACING * Math.cbrt(Math.max(size[k]!, 1)) * 1.0;
	const mean = 2.9 * SPACING * Math.cbrt(n);
	const anchors = new Float32Array(K * 3);
	for (let k = 1; k < K; k++) {
		const uneven = 0.68 + 0.5 * rand(`${nodes[hubs[k]!]!.id}:r`);
		const r = Math.max(mean * uneven, radii[0]! + radii[k]! + 2 * SPACING);
		for (let c = 0; c < 3; c++) anchors[k * 3 + c] = dir[k * 3 + c]! * r;
	}
	return { cluster, hubs: Int32Array.from(hubs), anchors, radii, parent };
}

/** Holds main notes at their place and keeps side notes inside the ball around them. Fades with alpha. */
export function forceClusters(strength: number, plan: ClusterPlan | null): Force<SimNode> {
	let nodes: SimNode[] = [];
	const force: Force<SimNode> = (alpha: number) => {
		if (!plan || strength <= 0) return;
		const { cluster, hubs, anchors, radii, targets } = plan;
		if (targets) {
			const pull = Math.min(0.25 + alpha * 1.4, 0.9);
			for (const node of nodes) {
				const o = (node.index ?? 0) * 3;
				node.vx = (node.vx ?? 0) * 0.35 + (targets[o]! - (node.x ?? 0)) * pull * 0.5;
				node.vy = (node.vy ?? 0) * 0.35 + (targets[o + 1]! - (node.y ?? 0)) * pull * 0.5;
				node.vz = (node.vz ?? 0) * 0.35 + (targets[o + 2]! - (node.z ?? 0)) * pull * 0.5;
			}
			return;
		}
		const hold = Math.min(strength * alpha * 1.6, 0.9);
		const gather = Math.min(strength * alpha * 1.5, 0.8);
		for (const node of nodes) {
			const i = node.index ?? 0;
			const k = cluster[i] ?? -1;
			if (k < 0) continue;
			const dx = anchors[k * 3]! - (node.x ?? 0);
			const dy = anchors[k * 3 + 1]! - (node.y ?? 0);
			const dz = anchors[k * 3 + 2]! - (node.z ?? 0);
			let f = hold;
			if (hubs[k] !== i) {
				const d = Math.hypot(dx, dy, dz);
				const over = d - radii[k]! * 0.2;
				if (over <= 0) continue;
				f = (gather * over) / Math.max(d, 1e-3);
			}
			node.vx = (node.vx ?? 0) + dx * f;
			node.vy = (node.vy ?? 0) + dy * f;
			node.vz = (node.vz ?? 0) + dz * f;
		}
	};
	force.initialize = (ns: SimNode[]) => {
		nodes = ns;
	};
	return force;
}

/** Links that leave a cluster lose their pull: they would drag the clusters back into one knot. */
export function clusterLinkFactor(strength: number, plan: ClusterPlan | null): (link: SimLink<SimNode>) => number {
	if (!plan || strength <= 0) return () => 1;
	const { cluster } = plan;
	if (plan.targets) return () => 0;
	const loose = Math.max(1 - strength * 1.25, 0.02);
	const at = (e: SimLink<SimNode>['source']) => (typeof e === 'number' ? e : ((e).index ?? 0));
	return (link) => (cluster[at(link.source)] === cluster[at(link.target)] ? 1 : loose);
}
