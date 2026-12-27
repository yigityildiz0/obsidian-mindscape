import { planTopics } from '../src/data/topicPlan';
import type { TopicSource } from '../src/data/topics';
import { emptyAtlas, type Atlas } from '../src/layout/atlas';
import type { ClusterPlan } from '../src/layout/clusters';
import { buildForm, type FormId, type Sculpture } from '../src/layout/forms';

export interface VNote {
	path: string;
	born: number;
	tags?: string[];
	links: string[];
}

/** Repeatable random numbers. */
export function dice(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export interface VaultShape {
	notes: number;
	topics: number;
	linked?: boolean;
	dated?: boolean;
	name?: (topic: number) => string;
	seed?: number;
}

/** A vault grown note by note: topics start one after another, notes link to their topic's index and to each other. */
export function grow(shape: VaultShape): VNote[] {
	const r = dice(shape.seed ?? 7);
	const name = shape.name ?? ((q: number) => `Topic ${q}`);
	const out: VNote[] = [];
	const own: VNote[][] = Array.from({ length: shape.topics }, () => []);
	for (let i = 0; i < shape.notes; i++) {
		const open = Math.min(shape.topics, 1 + Math.floor((i / shape.notes) * shape.topics * 1.6));
		const q = i < shape.topics && shape.notes < shape.topics * 3 ? i : Math.floor(Math.pow(r(), 1.3) * open);
		const note: VNote = { path: `${name(q)}/Note ${i}.md`, born: shape.dated === false ? 0 : 1.6e12 + i * 3.6e6, links: [] };
		if (shape.linked !== false) {
			const mine = own[q]!;
			if (mine.length) note.links.push(mine[0]!.path);
			else if (out.length) note.links.push(out[0]!.path);
			for (let l = 0; l < 2; l++) if (mine.length > 2 && r() < 0.7) note.links.push(mine[Math.floor(r() * mine.length)]!.path);
			if (out.length > 5 && r() < 0.25) note.links.push(out[Math.floor(r() * out.length)]!.path);
		}
		own[q]!.push(note);
		out.push(note);
	}
	return out;
}

export interface Built {
	ids: string[];
	key: string[];
	source: TopicSource;
	color: Map<string, string>;
	plan: ClusterPlan | null;
	sculpture: Sculpture | null;
	atlas: Atlas;
}

/** The same steps the view takes: topics → colours → plan → form, with a memory that survives between calls. */
export function build(vault: readonly VNote[], form: FormId, atlas: Atlas = emptyAtlas(), centre = ''): Built {
	const at = new Map(vault.map((v, i) => [v.path, i]));
	const links: { source: number; target: number }[] = [];
	const nodes = vault.map((v) => ({ id: v.path, degree: 0, unresolved: false, tag: false, born: v.born }));
	vault.forEach((v, i) => v.links.forEach((l) => {
		const j = at.get(l);
		if (j === undefined || j === i) return;
		links.push({ source: i, target: j });
		nodes[i]!.degree++;
		nodes[j]!.degree++;
	}));
	const { key, source, color, plan } = planTopics({ nodes, links, centre: at.get(centre) ?? -1, atlas, tagsOf: (i) => vault[i]!.tags ?? [] });
	const sculpture = plan && form !== 'none' ? buildForm({ form, ids: nodes.map((n) => n.id), degree: nodes.map((n) => n.degree), born: nodes.map((n) => n.born), links }, plan) : null;
	return { ids: nodes.map((n) => n.id), key, source, color, plan, sculpture, atlas };
}

/** How far the notes both pictures share have moved, in parts of the picture's size: median and 90th percentile. */
export function moved(a: Built, b: Built, renamed: (id: string) => string = (id) => id): { median: number; p90: number } {
	const at = new Map(b.ids.map((id, i) => [id, i]));
	const R = 35 * Math.cbrt(Math.max(a.ids.length, 30));
	const d: number[] = [];
	const [p, q] = [a.plan!.targets!, b.plan!.targets!];
	a.ids.forEach((id, i) => {
		const j = at.get(renamed(id));
		if (j !== undefined) d.push(Math.hypot(p[i * 3]! - q[j * 3]!, p[i * 3 + 1]! - q[j * 3 + 1]!, p[i * 3 + 2]! - q[j * 3 + 2]!) / R);
	});
	d.sort((x, y) => x - y);
	return { median: d[Math.floor(d.length / 2)]!, p90: d[Math.floor(d.length * 0.9)]! };
}

export const copyAtlas = (a: Atlas): Atlas => JSON.parse(JSON.stringify(a)) as Atlas;
