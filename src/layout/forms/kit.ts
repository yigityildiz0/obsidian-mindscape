import { rand } from '../../data/seed';
import type { ClusterPlan } from '../clusters';

/**
 * Tools shared by the forms. A form gives every note a place and draws the lines and dots that carry it.
 * Everything grows from the cluster plan (centre → main notes → side notes) in its remembered order, so a new
 * topic takes the next free place and the rest stays where it was. Colours are references to notes.
 */
export type V3 = [number, number, number];

/** Vertex pairs (line segments) or single dots, in layout coordinates. */
export class Strokes {
	pos: number[] = [];
	/** Two notes whose colours are mixed, how much of the second, how much white, strength. */
	ref: number[] = [];
	mix: number[] = [];
	/** 0..1 along the stroke, phase, sway in world units. */
	anim: number[] = [];
	/** Note this vertex follows (-1 = none) and how much. */
	bind: number[] = [];

	get count(): number {
		return this.pos.length / 3;
	}

	vertex(p: V3, a: number, b: number, mix: number, white: number, strength: number, t: number, seed: number, sway: number, node = -1, follow = 0): void {
		this.pos.push(p[0], p[1], p[2]);
		this.ref.push(a, b);
		this.mix.push(mix, white, strength);
		this.anim.push(t, seed, sway);
		this.bind.push(node, follow);
	}
}

export interface StrokeStyle {
	from: number;
	to: number;
	/** Strength at the start and at the end. */
	fade: [number, number];
	white?: [number, number];
	seed: number;
	sway?: number;
	node?: number;
	/** Part of the whole growth this stroke covers (a twig starts where its branch ends). */
	span?: [number, number];
}

export interface Sculpture {
	form: string;
	/** Belongs to the notes: threads between the centre, main notes and side notes. */
	fibres: Strokes;
	/** Scenery: rings, dust, lattice. Hidden together with the background. */
	decor: Strokes;
	dots: Strokes;
	/** Rings that turn on their own: which part of `decor` (vertex range), axis and speed. */
	spin: { start: number; count: number; axis: V3; speed: number }[];
	/** Dots ride a travelling wave (wave mesh). */
	ripple: number;
	/** The instrument ring that always faces the viewer; radius 0 = none. */
	dial: number;
	/** The form's own axis: "turn in place" spins around it. */
	axis: V3;
	/** Ways a signal can take, in layout coordinates: centre → main note per cluster, main note → side note per note. */
	stems: Float32Array[];
	twigs: Float32Array;
	/** The signature line of each cluster (its arc, rim, contour, edge): lights up when something happens there. */
	accents: Float32Array[];
}
/** Points per way in `twigs`. */
export const TWIG_POINTS = 8;

export interface FormInput {
	form: string;
	ids: readonly string[];
	degree: ArrayLike<number>;
	/** When each note came into being (ms, 0 = unknown): notes take their places in this order. */
	born?: ArrayLike<number>;
	/** Real links, strongest use in Bridges and Mandala. */
	links?: readonly { source: number; target: number }[];
}

export const TAU = Math.PI * 2;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Two directions across `d`. */
export function frame(d: V3): [V3, V3] {
	const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
	const u = norm(cross(d, up));
	return [u, cross(d, u)];
}

export function bezier(a: V3, b: V3, c: V3, d: V3, t: number): V3 {
	const s = 1 - t;
	const [w0, w1, w2, w3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
	return [0, 1, 2].map((k) => w0 * a[k]! + w1 * b[k]! + w2 * c[k]! + w3 * d[k]!) as V3;
}

/** Smooth wandering 0-centred noise along a stroke: a few sines with the stroke's own phases. */
export function wander(t: number, seed: number, k: number): number {
	const s = seed * 97.13 + k * 11.7;
	return Math.sin(t * 5.1 + s) * 0.55 + Math.sin(t * 11.3 + s * 1.7) * 0.3 + Math.sin(t * 23.9 + s * 2.3) * 0.15;
}

export function stroke(out: Strokes, at: (t: number) => V3, steps: number, s: StrokeStyle): void {
	const [t0, t1] = s.span ?? [0, 1];
	const [w0, w1] = s.white ?? [0, 0];
	let prev = at(0);
	let pt = 0;
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const p = at(t);
		for (const [q, k] of [[prev, pt], [p, t]] as const) {
			out.vertex(q, s.from, s.to, k, lerp(w0, w1, k), lerp(s.fade[0], s.fade[1], k), lerp(t0, t1, k), s.seed, (s.sway ?? 0) * Math.sin(Math.PI * k), s.node ?? -1, k * k);
		}
		prev = p;
		pt = t;
	}
}

/** A thread from a to d that leaves along b, arrives along c and wanders a little on the way. */
export function thread(out: Strokes, a: V3, b: V3, c: V3, d: V3, steps: number, rough: number, s: StrokeStyle): void {
	const [u, v] = frame(norm(sub(d, a)));
	stroke(
		out,
		(t) => {
			const p = bezier(a, b, c, d, t);
			const k = Math.sin(Math.PI * t) * rough;
			return add(p, add(mul(u, wander(t, s.seed, 1) * k), mul(v, wander(t, s.seed, 2) * k)));
		},
		steps,
		s,
	);
}


/** Everything a form needs to know about the vault, and where it puts the result. */
export class Kit {
	readonly n: number;
	/** Clusters 1.. in their lasting order. */
	readonly order: number[];
	/** Side notes of each cluster, oldest first: a new note goes to the end. */
	readonly members: number[][];
	readonly centre: number;
	/** Size of the picture: ~270 for 450 notes. */
	readonly R: number;
	readonly targets: Float32Array;
	readonly out: Sculpture;
	readonly f: Strokes;
	readonly links: readonly { source: number; target: number }[];

	constructor(
		readonly input: FormInput,
		readonly plan: ClusterPlan,
	) {
		const { ids, born, degree } = input;
		this.n = ids.length;
		this.centre = plan.hubs[0]!;
		this.links = input.links ?? [];
		this.targets = new Float32Array(this.n * 3);
		this.members = Array.from(plan.hubs, () => []);
		for (let i = 0; i < this.n; i++) if (plan.hubs[plan.cluster[i]!] !== i) this.members[plan.cluster[i]!]!.push(i);
		const age = (i: number): number => born?.[i] || Infinity;
		for (const m of this.members) m.sort((a, b) => (age(a) === age(b) ? 0 : age(a) - age(b)) || degree[b]! - degree[a]! || (ids[a]! < ids[b]! ? -1 : 1));
		this.order = Array.from(plan.order);
		this.R = 35 * Math.cbrt(Math.max(this.n, 30));
		this.out = {
			form: input.form, fibres: new Strokes(), decor: new Strokes(), dots: new Strokes(), spin: [], ripple: 0, dial: 0, axis: [0, 1, 0],
			stems: Array.from(plan.hubs, () => new Float32Array(6)), twigs: new Float32Array(this.n * TWIG_POINTS * 3), accents: Array.from(plan.hubs, () => new Float32Array(0)),
		};
		this.f = this.out.fibres;
	}

	rnd(i: number, salt: string): number {
		return rand(`${this.input.ids[i] ?? i}:${salt}`);
	}

	hub(k: number): number {
		return this.plan.hubs[k]!;
	}

	at(i: number): V3 {
		return [this.targets[i * 3]!, this.targets[i * 3 + 1]!, this.targets[i * 3 + 2]!];
	}

	put(i: number, p: V3): void {
		this.targets.set(p, i * 3);
	}

	/** Clusters by their lasting place number. */
	get bySlot(): number[] {
		return [...this.order].sort((a, b) => this.plan.slot[a]! - this.plan.slot[b]!);
	}

	/** Direction of a cluster from the plan (remembered between sessions). */
	dir(k: number): V3 {
		const a = this.plan.anchors;
		const d: V3 = [a[k * 3]!, a[k * 3 + 1]!, a[k * 3 + 2]!];
		return len(d) > 0 ? norm(d) : [1, 0, 0];
	}

	/** The way a signal takes from the centre to a main note. */
	stem(k: number, at: (t: number) => V3, steps = 20): void {
		this.out.stems[k] = sample(at, steps);
	}

	/** The way from a main note to one of its notes. */
	twig(i: number, at: (t: number) => V3): void {
		this.out.twigs.set(sample(at, TWIG_POINTS - 1), i * TWIG_POINTS * 3);
	}

	accent(k: number, at: (t: number) => V3, steps = 40): void {
		this.out.accents[k] = sample(at, steps);
	}

	/** The centre's own notes stay close around it. */
	nest(radius: number): void {
		const own = this.members[0]!;
		this.put(this.centre, [0, 0, 0]);
		own.forEach((i, j) => {
			const y = 1 - (2 * (j + 0.5)) / own.length;
			const r = Math.sqrt(1 - y * y);
			this.put(i, mul([Math.cos(GOLDEN * j) * r, y, Math.sin(GOLDEN * j) * r], radius * (0.75 + 0.5 * this.rnd(i, 'n'))));
			const e = this.at(i);
			this.twig(i, (t) => mul(e, t));
			thread(this.f, [0, 0, 0], mul(e, 0.4), mul(e, 0.7), e, 6, 2, { from: this.centre, to: i, fade: [0.3, 0.2], seed: this.rnd(i, 's'), node: i });
		});
	}

	/** Loose specks of the topics' colours. */
	dust(count: number, where: (q: number) => V3): void {
		for (let q = 0; q < count; q++) {
			const i = Math.floor(rand(`dust${q}`) * this.n) % this.n;
			this.out.dots.vertex(where(q), i, i, 0, 0.15, 0.12 + 0.4 * rand(`dusta${q}`), rand(`dustt${q}`), rand(`dusts${q}`), 0.8 + 1.4 * Math.pow(rand(`dustz${q}`), 3));
		}
	}

	/** Specks spread through a ball. */
	haze(count: number, radius: number): void {
		this.dust(count, (q) => mul(norm([rand(`hx${q}`) - 0.5, rand(`hy${q}`) - 0.5, rand(`hz${q}`) - 0.5]), radius * Math.cbrt(rand(`hw${q}`))));
	}
}

function sample(at: (t: number) => V3, steps: number): Float32Array {
	const pts = new Float32Array((steps + 1) * 3);
	for (let i = 0; i <= steps; i++) pts.set(at(i / steps), i * 3);
	return pts;
}

/** Cells across the picture that share the light. */
const LIGHT_CELLS = 22;

/**
 * Automatic exposure. Lines are added on top of each other: where many meet, the picture would burn out and hide
 * the notes, and the more a vault grows the worse it gets. Measure how much line lies in each part of the space
 * and turn down only the crowded parts. `limit` = how many full-strength lines may cross one cell.
 */
export function balance(bags: readonly Strokes[], radius: number, limit: number): void {
	const half = radius * 1.8;
	const v = (half * 2) / LIGHT_CELLS;
	const N = LIGHT_CELLS + 2;
	const grid = new Float32Array(N * N * N);
	const corner = new Int32Array(8);
	const share = new Float32Array(8);
	const locate = (x: number, y: number, z: number): void => {
		const g = [x, y, z].map((c) => Math.min(Math.max((c + half) / v, 0), N - 1.001));
		const b = g.map(Math.floor);
		for (let c = 0; c < 8; c++) {
			const [i, j, k] = [c & 1, (c >> 1) & 1, (c >> 2) & 1];
			corner[c] = b[0]! + i + N * (b[1]! + j + N * (b[2]! + k));
			share[c] = (i ? g[0]! - b[0]! : 1 - g[0]! + b[0]!) * (j ? g[1]! - b[1]! : 1 - g[1]! + b[1]!) * (k ? g[2]! - b[2]! : 1 - g[2]! + b[2]!);
		}
	};
	for (const { pos, mix } of bags) {
		for (let a = 0; a + 5 < pos.length; a += 6) {
			const l = Math.hypot(pos[a]! - pos[a + 3]!, pos[a + 1]! - pos[a + 4]!, pos[a + 2]! - pos[a + 5]!);
			const s = (mix[a + 2]! + mix[a + 5]!) / 2;
			locate((pos[a]! + pos[a + 3]!) / 2, (pos[a + 1]! + pos[a + 4]!) / 2, (pos[a + 2]! + pos[a + 5]!) / 2);
			for (let c = 0; c < 8; c++) grid[corner[c]!]! += s * l * share[c]!;
		}
	}
	const most = limit * v;
	for (const { pos, mix } of bags) {
		for (let a = 0; a < pos.length; a += 3) {
			locate(pos[a]!, pos[a + 1]!, pos[a + 2]!);
			let sum = 0;
			for (let c = 0; c < 8; c++) sum += grid[corner[c]!]! * share[c]!;
			if (sum > most) mix[a + 2]! *= Math.pow(most / sum, 0.85);
		}
	}
}
