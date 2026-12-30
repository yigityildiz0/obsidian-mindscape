import type { Force, SimLink, SimNode } from 'd3-force-3d';
import { rand } from '../data/seed';
import { emptyAtlas, pruneHubs, type Atlas } from './atlas';

/**
 * Constellation layout: main notes stand around the centre in every direction, each with its own
 * side notes gathered around it. The plan (who belongs to whom, where each main note stands) is
 * computed once per graph on the main thread; the force that holds it runs in the layout worker.
 */
export interface ClusterPlan {
	/** Cluster of each node (index into anchors / radii). The centre's own cluster is 0. */
	cluster: Int32Array;
	/** Main note of each cluster (node index). */
	hubs: Int32Array;
	/** Clusters 1.. in the order they appeared: topics oldest first, inside a topic its main notes. New ones come last. */
	order: Int32Array;
	/** Lasting place number of each cluster; a newcomer takes the lowest free one, nobody else moves. */
	slot: Int32Array;
	/** Topic of each cluster (what groupOf said about its main note). */
	topic: string[];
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
	nodes: readonly { id: string; degree: number; unresolved: boolean; tag: boolean; born?: number }[];
	links: readonly { source: number; target: number }[];
	/** Topic of a note ('' = none). Notes of one topic like to sit side by side. */
	groupOf?: (i: number) => string;
	/** Note in the middle; -1 = the best connected one. */
	centre: number;
	/** What earlier plans of this vault decided; read, and extended when `remember` is set. */
	atlas?: Atlas;
	remember?: boolean;
}

const MIN_SIDE_NOTES = 4;
/** A topic of this many notes gets a main note of its own, however few links it has. */
const MIN_TOPIC = 4;
/** Typical distance between two neighbouring notes of one cluster. */
const SPACING = 13;
const RELAX_STEPS = 260;
/** Far more than anyone can tell apart; the rest joins the note it hangs from. */
const MAX_CLUSTERS = 260;
/** A main note of the last plan stays one until another has clearly more links. */
const INCUMBENT = 1.35;

export function clusterCount(n: number): number {
	return Math.min(Math.max(Math.round(0.85 * Math.sqrt(n)), n < 12 ? 1 : 4), 28);
}

/**
 * The note whose colour the threads at note `i` take: its branch's main note, so that a branch stays one colour
 * even when a note in it is marked otherwise (the note's own dot keeps that colour). Notes of the middle keep theirs.
 */
export function threadNote(plan: ClusterPlan | null | undefined, i: number): number {
	const k = plan?.cluster[i] ?? 0;
	return k ? plan!.hubs[k]! : i;
}

export function buildClusterPlan(input: ClusterInput): ClusterPlan | null {
	const { nodes, links } = input;
	const n = nodes.length;
	if (n === 0) return null;
	const atlas = input.atlas ?? emptyAtlas();
	const known = atlas.hubs;
	const group = nodes.map((_, i) => input.groupOf?.(i) ?? '');
	const adj: number[][] = nodes.map(() => []);
	for (const l of links) {
		if (l.source === l.target) continue;
		adj[l.source]?.push(l.target);
		adj[l.target]?.push(l.source);
	}
	const deg = adj.map((a) => a.length);
	const age = (i: number): number => nodes[i]!.born || Infinity;
	const weight = (i: number): number => deg[i]! * (nodes[i]!.id in known ? INCUMBENT : 1);
	const byDegree = [...nodes.keys()].sort((a, b) => weight(b) - weight(a) || age(a) - age(b) || (nodes[a]!.id < nodes[b]!.id ? -1 : 1));
	const centre = input.centre >= 0 && input.centre < n ? input.centre : byDegree[0]!;

	// —— main notes: well connected, but not two that share most of their neighbours ——
	const members = new Map<string, number>();
	for (let i = 0; i < n; i++) if (group[i]) members.set(group[i]!, (members.get(group[i]!) ?? 0) + 1);
	const topics = [...members].filter(([, c]) => c >= MIN_TOPIC).map(([g]) => g);
	const want = clusterCount(n);
	const hubs: number[] = [centre];
	const isHub = new Uint8Array(n);
	isHub[centre] = 1;
	const push = (i: number): void => {
		hubs.push(i);
		isHub[i] = 1;
	};
	const seen = new Uint8Array(n);
	const similar = (a: number, b: number): number => {
		for (const x of adj[a]!) seen[x] = 1;
		let both = 0;
		for (const x of adj[b]!) both += seen[x]!;
		for (const x of adj[a]!) seen[x] = 0;
		return both / Math.max(Math.min(deg[a]!, deg[b]!), 1);
	};
	// who led before still leads: a busier newcomer joins them instead of pushing one out
	for (const i of byDegree) if (hubs.length <= want * 1.4 && nodes[i]!.id in known && !isHub[i] && deg[i]! > 0) push(i);
	for (const limit of [0.45, 0.7]) {
		for (const i of byDegree) {
			if (hubs.length > want) break;
			if (deg[i]! < MIN_SIDE_NOTES || isHub[i] || nodes[i]!.unresolved) continue;
			if (hubs.every((h) => h === centre || similar(h, i) < limit)) push(i);
		}
	}
	// a topic that found no main note gets its best connected (or oldest) one: a new folder shows up as its own branch
	const led = new Set(hubs.slice(1).map((h) => group[h]!));
	for (const g of topics.sort((a, b) => members.get(b)! - members.get(a)! || (a < b ? -1 : 1))) {
		if (led.has(g) || hubs.length >= MAX_CLUSTERS) continue;
		const best = byDegree.find((i) => group[i] === g && !isHub[i] && !nodes[i]!.tag);
		if (best !== undefined) push(best);
	}
	// few or no links and one topic: the oldest notes lead small groups
	if (hubs.length < 3 && n >= 3) {
		const few = Math.min(want, Math.max(Math.round(n / 7), 2));
		for (const i of byDegree) {
			if (hubs.length > few) break;
			if (!isHub[i]) push(i);
		}
	}
	const K = hubs.length;

	// —— order: remembered ones first, the rest by age ——
	const oldest = new Map<string, number>();
	for (let i = 0; i < n; i++) oldest.set(group[i]!, Math.min(oldest.get(group[i]!) ?? Infinity, age(i)));
	const text = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
	const later = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);
	const topicList = [...new Set(hubs.slice(1).map((h) => group[h]!))].sort((a, b) => later(atlas.topics[a]?.n ?? Infinity, atlas.topics[b]?.n ?? Infinity) || later(oldest.get(a)!, oldest.get(b)!) || text(a, b));
	const place = new Map(topicList.map((g, i) => [g, i]));
	const rankOf = (h: number): number => known[nodes[h]!.id]?.n ?? Infinity;
	const order = Array.from({ length: K - 1 }, (_, i) => i + 1).sort((a, b) => {
		const [x, y] = [hubs[a]!, hubs[b]!];
		return place.get(group[x]!)! - place.get(group[y]!)! || later(rankOf(x), rankOf(y)) || later(age(x), age(y)) || text(nodes[x]!.id, nodes[y]!.id);
	});

	const slot = new Int32Array(K).fill(-1);
	const taken = new Set<number>();
	for (const k of order) {
		const s = known[nodes[hubs[k]!]!.id]?.s;
		if (s === undefined || taken.has(s) || s > K * 2) continue;
		slot[k] = s;
		taken.add(s);
	}
	let free = 0;
	for (const k of order) {
		if (slot[k]! >= 0) continue;
		while (taken.has(free)) free++;
		slot[k] = free;
		taken.add(free);
	}

	// —— side notes: the main note they share most with; big hubs do not swallow everything ——
	const cluster = new Int32Array(n).fill(-1);
	const parent = new Int32Array(n).fill(-1);
	const hubIndex = new Int32Array(n).fill(-1);
	hubs.forEach((h, k) => {
		cluster[h] = k;
		hubIndex[h] = k;
		if (k > 0) parent[h] = centre;
	});
	const ofTopic = new Map<string, number[]>();
	for (const k of order) ofTopic.set(group[hubs[k]!]!, [...(ofTopic.get(group[hubs[k]!]!) ?? []), k]);
	const score = new Float64Array(K);
	for (let i = 0; i < n; i++) {
		if (cluster[i]! >= 0) continue;
		score.fill(0);
		for (const j of adj[i]!) {
			if (hubIndex[j]! >= 0) score[hubIndex[j]!]! += 2.5 / Math.sqrt(deg[j]!);
			for (const h of adj[j]!) if (hubIndex[h]! >= 0) score[hubIndex[h]!]! += 1 / (deg[j]! * Math.sqrt(deg[h]!)); // through a shared neighbour
		}
		let best = -1;
		let bestScore = 0;
		// a branch has one colour: while its topic has a main note of its own, a note stays with that topic
		const kin = ofTopic.get(group[i]!);
		for (let k = 0; k < K; k++) {
			if (kin && group[hubs[k]!] !== group[i]) continue;
			// the centre keeps only what belongs to nobody else
			const s = score[k]! * (k === 0 ? 0.25 : 1);
			if (s > bestScore) [best, bestScore] = [k, s];
		}
		if (best < 0) {
			// no link leads anywhere: its topic takes it in, else it joins one of the groups for good
			// highest draw per note and main note: a main note that comes or goes moves only the notes that drew it
			let draw = -1;
			best = 0;
			for (const k of kin ?? order) {
				const r = rand(`${nodes[i]!.id}|${nodes[hubs[k]!]!.id}`);
				if (r > draw) [draw, best] = [r, k];
			}
		}
		cluster[i] = best;
		parent[i] = hubs[best]!;
	}

	// —— directions: spread over the sphere, one topic close together, bigger clusters get more room ——
	const size = new Float64Array(K);
	for (let i = 0; i < n; i++) size[cluster[i]!]!++;
	const dir = new Float64Array(K * 3);
	const golden = Math.PI * (3 - Math.sqrt(5));
	/** Remembered main notes hardly give way: the newcomer looks for room. */
	const loose = new Float64Array(K).fill(1);
	const normalize = (k: number) => {
		const l = Math.hypot(dir[k * 3]!, dir[k * 3 + 1]!, dir[k * 3 + 2]!) || 1;
		for (let c = 0; c < 3; c++) dir[k * 3 + c]! /= l;
	};
	const settled: number[] = [];
	for (const k of order) {
		const d = known[nodes[hubs[k]!]!.id]?.d;
		if (!d) continue;
		dir.set(d, k * 3);
		normalize(k);
		loose[k] = 0.06;
		settled.push(k);
	}
	const kept = settled.length;
	for (const k of order) {
		if (loose[k]! < 1) continue;
		const g = group[hubs[k]!]!;
		const id = nodes[hubs[k]!]!.id;
		const jitter = (s: string) => (rand(`${id}${s}`) - 0.5) * 0.9;
		if (kept === 0) {
			const t = place.get(g)!;
			const y = topicList.length > 1 ? 1 - (2 * (t + 0.5)) / topicList.length : 0;
			const r = Math.sqrt(1 - y * y);
			dir.set([Math.cos(golden * t) * r + jitter(''), y + jitter(':y'), Math.sin(golden * t) * r + jitter(':z')], k * 3);
		} else {
			// next to its topic if there is one, otherwise the widest gap between all others
			const kin = settled.filter((o) => group[hubs[o]!] === g);
			let bestGap = -Infinity;
			let at = [0, 1, 0];
			for (let q = 0; q < 160; q++) {
				const y = 1 - (2 * (q + 0.5)) / 160;
				const r = Math.sqrt(1 - y * y);
				const p = [Math.cos(golden * q) * r, y, Math.sin(golden * q) * r];
				const dot = (o: number) => p[0]! * dir[o * 3]! + p[1]! * dir[o * 3 + 1]! + p[2]! * dir[o * 3 + 2]!;
				let gap = 2;
				for (const o of settled) gap = Math.min(gap, 1 - dot(o));
				if (kin.length) gap = Math.min(gap, 0.25) + 0.35 * Math.max(...kin.map(dot));
				if (gap > bestGap) [bestGap, at] = [gap, p];
			}
			dir.set(at, k * 3);
		}
		normalize(k);
		settled.push(k);
	}
	const steps = kept > 0 && kept === K - 1 ? 0 : Math.min(RELAX_STEPS, Math.ceil(2.4e6 / (K * K))); // everything is in its remembered place
	for (let step = 0; step < steps; step++) {
		const heat = 0.06 * (1 - step / steps);
		for (let a = 1; a < K; a++) {
			for (let b = a + 1; b < K; b++) {
				let dx = dir[a * 3]! - dir[b * 3]!;
				let dy = dir[a * 3 + 1]! - dir[b * 3 + 1]!;
				let dz = dir[a * 3 + 2]! - dir[b * 3 + 2]!;
				const d2 = Math.max(dx * dx + dy * dy + dz * dz, 0.01);
				const same = group[hubs[a]!] === group[hubs[b]!];
				const l = Math.sqrt(d2);
				const p = Math.min((heat * Math.cbrt(size[a]! * size[b]!) * (same ? 0.55 : 1)) / (d2 * 8), 0.12);
				dx = (dx / l) * p;
				dy = (dy / l) * p;
				dz = (dz / l) * p;
				dir[a * 3]! += dx * loose[a]!;
				dir[a * 3 + 1]! += dy * loose[a]!;
				dir[a * 3 + 2]! += dz * loose[a]!;
				dir[b * 3]! -= dx * loose[b]!;
				dir[b * 3 + 1]! -= dy * loose[b]!;
				dir[b * 3 + 2]! -= dz * loose[b]!;
			}
		}
		for (let k = 1; k < K; k++) normalize(k);
	}

	// —— distances: uneven on purpose, a ball but never a perfect sphere ——
	const radii = new Float32Array(K);
	for (let k = 0; k < K; k++) radii[k] = SPACING * Math.cbrt(Math.max(size[k]!, 1));
	const mean = 2.9 * SPACING * Math.cbrt(n);
	const anchors = new Float32Array(K * 3);
	for (let k = 1; k < K; k++) {
		const uneven = 0.68 + 0.5 * rand(`${nodes[hubs[k]!]!.id}:r`);
		const r = Math.max(mean * uneven, radii[0]! + radii[k]! + 2 * SPACING);
		for (let c = 0; c < 3; c++) anchors[k * 3 + c] = dir[k * 3 + c]! * r;
	}

	if (input.remember) {
		for (const g of topicList) atlas.topics[g] ??= { n: atlas.next++ };
		const three = (x: number) => Math.round(x * 1000) / 1000;
		for (const k of order) {
			const id = nodes[hubs[k]!]!.id;
			const entry = (known[id] ??= { n: atlas.next++ });
			entry.d = [three(dir[k * 3]!), three(dir[k * 3 + 1]!), three(dir[k * 3 + 2]!)];
			entry.s = slot[k]!;
		}
		pruneHubs(atlas, new Set(hubs.map((h) => nodes[h]!.id)));
	}
	return { cluster, hubs: Int32Array.from(hubs), order: Int32Array.from(order), slot, topic: hubs.map((h) => group[h]!), anchors, radii, parent };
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
