import { rand } from '../data/seed';
import type { ClusterPlan } from './clusters';

/**
 * Forms: looks that arrange the notes as one composition instead of letting forces decide.
 * Each form gives every note a place and draws the lines and dots that carry it. Everything grows
 * from the plan of the constellation layout (centre → main notes → side notes), so the structure of
 * the vault stays readable. Colours are references to notes: the art always wears the topics' colours.
 */
export type FormId = 'none' | 'reactor' | 'nerve' | 'stream' | 'wave' | 'compass' | 'ribbon' | 'bloom';
export const FORMS: readonly FormId[] = ['none', 'reactor', 'nerve', 'stream', 'wave', 'compass', 'ribbon', 'bloom'];

type V3 = [number, number, number];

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
	form: FormId;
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
}

export interface FormInput {
	form: FormId;
	ids: readonly string[];
	degree: ArrayLike<number>;
	/** Colour key of each note. */
	groupOf: (i: number) => string;
}

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixV = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Two directions across `d`. */
function frame(d: V3): [V3, V3] {
	const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
	const u = norm(cross(d, up));
	return [u, cross(d, u)];
}

function bezier(a: V3, b: V3, c: V3, d: V3, t: number): V3 {
	const s = 1 - t;
	const [w0, w1, w2, w3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
	return [0, 1, 2].map((k) => w0 * a[k]! + w1 * b[k]! + w2 * c[k]! + w3 * d[k]!) as V3;
}

/** Smooth wandering 0-centred noise along a stroke: a few sines with the stroke's own phases. */
function wander(t: number, seed: number, k: number): number {
	const s = seed * 97.13 + k * 11.7;
	return Math.sin(t * 5.1 + s) * 0.55 + Math.sin(t * 11.3 + s * 1.7) * 0.3 + Math.sin(t * 23.9 + s * 2.3) * 0.15;
}

function stroke(out: Strokes, at: (t: number) => V3, steps: number, s: StrokeStyle): void {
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
function thread(out: Strokes, a: V3, b: V3, c: V3, d: V3, steps: number, rough: number, s: StrokeStyle): void {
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

/**
 * Places for every note (written into `plan.targets` and `plan.anchors`) and the strokes around them.
 * Pure and deterministic: the same vault always gives the same picture.
 */
export function buildForm(input: FormInput, plan: ClusterPlan): Sculpture {
	const { form, ids, degree, groupOf } = input;
	const n = ids.length;
	const K = plan.hubs.length;
	const centre = plan.hubs[0]!;
	const rnd = (i: number, salt: string): number => rand(`${ids[i] ?? i}:${salt}`);
	const at = (i: number): V3 => [targets[i * 3]!, targets[i * 3 + 1]!, targets[i * 3 + 2]!];
	const put = (i: number, p: V3): void => {
		targets[i * 3] = p[0];
		targets[i * 3 + 1] = p[1];
		targets[i * 3 + 2] = p[2];
	};
	const targets = new Float32Array(n * 3);
	const out: Sculpture = { form, fibres: new Strokes(), decor: new Strokes(), dots: new Strokes(), spin: [], ripple: 0, dial: 0 };

	// notes without a cluster join the main note of their colour, so nothing is left outside the picture
	const members: number[][] = Array.from({ length: K }, () => []);
	const byGroup = new Map<string, number[]>();
	for (let k = 1; k < K; k++) byGroup.set(groupOf(plan.hubs[k]!), [...(byGroup.get(groupOf(plan.hubs[k]!)) ?? []), k]);
	const owner = new Int32Array(n);
	for (let i = 0; i < n; i++) {
		let k = plan.cluster[i]!;
		if (k < 0) {
			const same = byGroup.get(groupOf(i));
			k = same ? same[Math.floor(rnd(i, 'k') * same.length)]! : 1 + Math.floor(rnd(i, 'k') * (K - 1));
		}
		owner[i] = k;
		if (i !== plan.hubs[k]) members[k]!.push(i);
	}
	for (const m of members) m.sort((a, b) => degree[b]! - degree[a]! || (ids[a]! < ids[b]! ? -1 : 1));
	const R = 26 * Math.cbrt(Math.max(n, 30)) * 1.35; // ~270 for 450 notes
	/** Main notes with the same colours side by side. */
	const order = Array.from({ length: K - 1 }, (_, i) => i + 1).sort((a, b) => {
		const [ga, gb] = [groupOf(plan.hubs[a]!), groupOf(plan.hubs[b]!)];
		return ga === gb ? members[b]!.length - members[a]!.length : ga < gb ? -1 : 1;
	});
	const hubDir = (k: number): V3 => norm([plan.anchors[k * 3]!, plan.anchors[k * 3 + 1]!, plan.anchors[k * 3 + 2]!]);
	const f = out.fibres;

	// the centre's own notes stay close around it in every form
	const nest = (radius: number): void => {
		put(centre, [0, 0, 0]);
		members[0]!.forEach((i, j) => {
			const y = 1 - (2 * (j + 0.5)) / members[0]!.length;
			const r = Math.sqrt(1 - y * y);
			put(i, mul([Math.cos(GOLDEN * j) * r, y, Math.sin(GOLDEN * j) * r], radius * (0.75 + 0.5 * rnd(i, 'n'))));
			thread(f, [0, 0, 0], mul(at(i), 0.4), mul(at(i), 0.7), at(i), 6, 2, { from: centre, to: i, fade: [0.5, 0.2], seed: rnd(i, 's'), node: i });
		});
	};

	if (form === 'reactor') {
		// broken rings around a core, each with its own tilt; every main note owns an arc
		nest(R * 0.14);
		const rings = [0.36, 0.55, 0.76, 1].map((r, j) => {
			const tilt = [0.42, -0.3, 0.2, -0.12][j]!;
			const turn = [0.4, 2.2, 4.1, 5.6][j]!;
			const axis = norm([Math.sin(tilt) * Math.cos(turn), Math.sin(tilt) * Math.sin(turn), Math.cos(tilt)]);
			const [u, v] = frame(axis);
			return { r: r * R, axis, u, v, used: 0.3 * j };
		});
		const on = (g: (typeof rings)[number], a: number, r: number, h = 0): V3 => add(add(mul(g.u, Math.cos(a) * r), mul(g.v, Math.sin(a) * r)), mul(g.axis, h));
		const need = order.map((k) => (Math.ceil((members[k]!.length + 1) / 3) + 2) * 11);
		const total = need.reduce((s, x) => s + x, 0);
		const room = rings.reduce((s, g) => s + g.r * TAU * 0.86, 0);
		const squeeze = Math.min(room / total, 1.5);
		// biggest arcs first, always on the ring with the most room left
		const left = rings.map((g) => g.r * TAU * 0.92);
		const place = order.map((k, j) => ({ k, arc: need[j]! * squeeze })).sort((a, b) => b.arc - a.arc);
		for (const { k, arc } of place) {
			let j = 0;
			for (let x = 1; x < rings.length; x++) if (left[x]! / rings[x]!.r > left[j]! / rings[j]!.r) j = x;
			const g = rings[j]!;
			const w = Math.min(arc / g.r, Math.max(left[j]! / g.r, 0.35));
			left[j]! -= w * g.r + 8;
			const a0 = g.used;
			g.used += w + 0.1;
			const hub = plan.hubs[k]!;
			put(hub, on(g, a0 + w * 0.5, g.r));
			const list = members[k]!;
			const cols = Math.ceil(list.length / 3);
			list.forEach((i, m) => {
				const col = Math.floor(m / 3);
				const lane = (m % 3) - 1;
				const side = col % 2 ? 1 : -1;
				const a = a0 + w * 0.5 + (side * (Math.floor(col / 2) + 0.8) * w * 0.94) / Math.max(cols, 1);
				put(i, on(g, a, g.r + lane * 9.5 + (rnd(i, 'r') - 0.5) * 4, (rnd(i, 'h') - 0.5) * 11));
			});
			// the arc itself: several close tracks, brighter at the main note
			for (let q = 0; q < 9; q++) {
				const s = rnd(hub, `q${q}`);
				const r = g.r + (q - 4) * 3.4;
				const from = a0 + w * (0.02 + 0.1 * s);
				const to = a0 + w * (0.98 - 0.12 * rnd(hub, `p${q}`));
				stroke(f, (t) => on(g, lerp(from, to, t), r + wander(t, s, 1) * 1.3, wander(t, s, 2) * 2.5), Math.max(Math.round(w * 26), 10), { from: hub, to: hub, fade: [0.36, 0.36], white: [0.08, 0.08], seed: s, sway: 0.6 });
			}
			// one bent spoke from the core
			const h = at(hub);
			for (let q = 0; q < 3; q++) {
				const s = rnd(hub, `c${q}`);
				thread(f, [0, 0, 0], add(mul(h, 0.3), mul(g.axis, (s - 0.5) * 60)), on(g, a0 + w * 0.5 - 0.5 - q * 0.1, g.r * 0.92), h, 20, 5, { from: centre, to: hub, fade: [0.14, 0.3], white: [0.15, 0], seed: s, sway: 1.2 });
			}
		}
		// scenery: thin full circles, ticks and loose arcs that turn slowly against each other
		const d = out.decor;
		rings.forEach((g, j) => {
			const start = d.count;
			const refs = order.map((k) => plan.hubs[k]!);
			const pick = (a: number): number => refs[Math.floor(((((a / TAU) % 1) + 1) % 1) * refs.length)]!;
			for (const [dr, n0, fill, alpha] of [[17, 5, 0.7, 0.3], [21, 3, 0.45, 0.42], [-17, 7, 0.55, 0.2]] as const) {
				for (let q = 0; q < n0; q++) {
					const a = (q / n0) * TAU + j;
					const c = pick(a);
					stroke(d, (t) => on(g, a + (t * fill * TAU) / n0, g.r + dr), 26, { from: c, to: c, fade: [alpha, alpha * 0.4], white: [0.25, 0.1], seed: q / n0 });
				}
			}
			for (let q = 0; q < 120; q++) {
				const a = (q / 120) * TAU;
				const long = q % 10 === 0;
				const c = pick(a);
				stroke(d, (t) => on(g, a, g.r + 23 + t * (long ? 9 : 3.5)), 1, { from: c, to: c, fade: [long ? 0.4 : 0.16, 0.1], white: [0.2, 0.2], seed: 0 });
			}
			out.spin.push({ start, count: d.count - start, axis: g.axis, speed: [0.09, -0.06, 0.04, -0.028][j]! });
		});
		dust(out.dots, 700, (q) => mul(norm([rnd(q, 'x') - 0.5, rnd(q, 'y') - 0.5, rnd(q, 'z') - 0.5]), R * (0.2 + 1.05 * rnd(q, 'w'))));
	} else if (form === 'nerve') {
		// light runs from the core into the main notes and frays into finer and finer threads
		nest(R * 0.12);
		for (const k of order) {
			const hub = plan.hubs[k]!;
			const dir = hubDir(k);
			const [u, v] = frame(dir);
			const list = members[k]!;
			const far = R * (0.46 + 0.34 * rnd(hub, 'r'));
			put(hub, mul(dir, far));
			const h = at(hub);
			const bend = add(mul(u, (rnd(hub, 'bu') - 0.5) * R * 0.5), mul(v, (rnd(hub, 'bv') - 0.5) * R * 0.5));
			const strands = 7 + Math.round(Math.sqrt(list.length) * 2.4);
			for (let q = 0; q < strands; q++) {
				const s = rnd(hub, `n${q}`);
				const spread = add(mul(u, (rnd(hub, `u${q}`) - 0.5) * 46), mul(v, (rnd(hub, `v${q}`) - 0.5) * 46));
				thread(f, [0, 0, 0], add(mul(dir, far * 0.3), add(mul(bend, 0.55), spread)), add(mul(dir, far * 0.72), add(mul(bend, 0.4), mul(spread, 0.8))), h, 24, 7, { from: hub, to: hub, fade: [0.1, 0.34], white: [0.3, 0], seed: s, sway: 3, span: [0, 0.5] });
			}
			const open = 0.75 + 0.014 * list.length;
			list.forEach((i, m) => {
				const a = GOLDEN * m + rnd(hub, 'a') * TAU;
				const wide = Math.sqrt((m + 0.5) / list.length) * open;
				const ray = norm(add(dir, add(mul(u, Math.cos(a) * wide), mul(v, Math.sin(a) * wide))));
				const reach = R * (0.17 + 0.36 * rnd(i, 'l'));
				put(i, add(h, mul(ray, reach)));
				for (let q = 0; q < 2; q++) thread(f, h, add(h, mul(norm(add(dir, mul(ray, 0.6))), reach * 0.4)), add(h, mul(ray, reach * (0.7 + 0.1 * q))), at(i), 14, 5, { from: hub, to: i, fade: [0.34, 0.24], white: [0.1, 0], seed: rnd(i, `s${q}`), sway: 2.2, node: i, span: [0.5, 0.85] });
			});
			// loose ends: threads that run out into the dark
			for (let q = 0; q < 16 + list.length * 0.7; q++) {
				const a = rnd(hub, `ea${q}`) * TAU;
				const wide = 0.25 + 1.1 * rnd(hub, `ew${q}`);
				const ray = norm(add(dir, add(mul(u, Math.cos(a) * wide), mul(v, Math.sin(a) * wide))));
				const reach = R * (0.35 + 0.5 * rnd(hub, `el${q}`));
				thread(out.decor, h, add(h, mul(dir, reach * 0.3)), add(h, mul(ray, reach * 0.6)), add(h, mul(ray, reach)), 16, 13, { from: hub, to: hub, fade: [0.22, 0], seed: rnd(hub, `es${q}`), sway: 4, span: [0.5, 1] });
			}
		}
		dust(out.dots, 420, (q) => mul(norm([rnd(q, 'x') - 0.5, rnd(q, 'y') - 0.5, rnd(q, 'z') - 0.5]), R * 1.35 * Math.cbrt(rnd(q, 'w'))));
	} else if (form === 'stream') {
		// one body of light lies across the view; topics split off it, bend away and split again
		const L = R * 1.45;
		const body = (x: number): V3 => [x, Math.sin(x / (R * 0.46)) * R * 0.13 + Math.sin(x / (R * 0.19) + 1) * R * 0.03, Math.cos(x / (R * 0.5)) * R * 0.1 - R * 0.1];
		put(centre, body(0));
		members[0]!.forEach((i, j) => put(i, add(body((j - members[0]!.length / 2) * 13), [0, (rnd(i, 'y') - 0.5) * 30, (rnd(i, 'z') - 0.5) * 34])));
		const near = (x: number): number => plan.hubs[order[Math.min(Math.max(Math.floor(((x / L + 1) / 2) * order.length), 0), order.length - 1)]!]!;
		for (let q = 0; q < 46; q++) {
			const s = rnd(centre, `t${q}`);
			const off = Math.pow(rnd(centre, `o${q}`), 1.6) * R * 0.085;
			const ph = s * TAU;
			const pieces = 7;
			for (let p = 0; p < pieces; p++) {
				const [x0, x1] = [lerp(-L * 1.12, L * 1.12, p / pieces), lerp(-L * 1.12, L * 1.12, (p + 1) / pieces)];
				const edge = (x: number): number => 1 - Math.pow(Math.min(Math.abs(x) / (L * 1.12), 1), 3);
				stroke(f, (t) => {
					const x = lerp(x0, x1, t);
					const a = ph + x / (R * 0.32) + wander(x / R, s, 3);
					return add(body(x), [0, Math.cos(a) * off + wander((x / R) * 1.6, s, 1) * 5, Math.sin(a) * off + wander((x / R) * 1.6, s, 2) * 5]);
				}, 14, { from: near(x0), to: near(x1), fade: [0.22 * edge(x0), 0.22 * edge(x1)], white: [0.4, 0.4], seed: s, sway: 1.5, span: [p / pieces, (p + 1) / pieces] });
			}
		}
		// topics leave the body at their own angle and split again: a stem, then limbs, then twigs to the notes
		order.forEach((k, j) => {
			const hub = plan.hubs[k]!;
			const list = members[k]!;
			const x0 = lerp(-L * 0.9, L * 0.82, (j + 0.5 + (rnd(hub, 'x0') - 0.5) * 0.9) / order.length);
			const side = (j % 2 ? -1 : 1) * (rnd(hub, 'flip') < 0.12 ? -1 : 1);
			const around = (rnd(hub, 'swing') - 0.5) * 2.1;
			const lift = norm([0, side * Math.cos(around), Math.sin(around)]);
			const run = (rnd(hub, 'run') < 0.3 ? -1 : 1) * (0.35 + 1.1 * rnd(hub, 'lean')) * (x0 > L * 0.6 ? 0.6 : 1);
			const dir = norm([run, lift[1], lift[2]]);
			const start = body(x0);
			const stem = R * (0.2 + 0.24 * rnd(hub, 'stem') + 0.012 * Math.sqrt(list.length));
			const crook = mul(norm(cross(dir, [rnd(hub, 'c1') - 0.5, 0.3, rnd(hub, 'c2') - 0.5])), stem * (rnd(hub, 'c3') - 0.5) * 0.9);
			const end = add(start, mul(dir, stem));
			put(hub, end);
			const back = Math.sign(run) * R;
			const strands = 6 + Math.round(Math.sqrt(list.length) * 1.8);
			for (let q = 0; q < strands; q++) {
				const s = rnd(hub, `b${q}`);
				const root = body(x0 - back * (0.2 + 0.3 * s));
				const loose = 3 + 6 * rnd(hub, `bw${q}`);
				thread(f, root, body(x0 - back * 0.04), add(mixV(start, end, 0.45), crook), end, 24, loose, { from: near(x0), to: hub, fade: [0.02, 0.36], white: [0.4, 0.05], seed: s, sway: 1.6, span: [0.3, 0.6] });
			}
			const limbs = Math.min(1 + Math.floor(Math.sqrt(list.length) / 1.7), 5);
			const [u, v] = frame(dir);
			for (let b = 0; b < limbs; b++) {
				const own = list.filter((_, m) => m % limbs === b);
				const a = (b / limbs) * TAU + rnd(hub, 'la') * TAU;
				const open = limbs === 1 ? 0.15 : 0.45 + 0.5 * rnd(hub, `lo${b}`);
				const ray = norm(add(dir, add(mul(u, Math.cos(a) * open), mul(v, Math.sin(a) * open))));
				const reach = R * (0.16 + 0.05 * Math.sqrt(own.length) + 0.14 * rnd(hub, `ll${b}`));
				const tip = add(add(end, mul(ray, reach)), mul(lift, reach * 0.35 * rnd(hub, `lt${b}`)));
				const c1 = add(end, mul(dir, reach * 0.4));
				const c2 = add(end, mul(ray, reach * 0.7));
				const limb = (t: number): V3 => bezier(end, c1, c2, tip, t);
				for (let q = 0; q < 4; q++) thread(f, end, c1, c2, tip, 16, 3 + 2.5 * q, { from: hub, to: hub, fade: [0.34, 0.12], white: [0.05, 0], seed: rnd(hub, `l${b}${q}`), sway: 1.4, span: [0.6, 0.85] });
				const [lu, lv] = frame(ray);
				own.forEach((i, m) => {
					const t = 0.18 + 0.82 * ((m + 0.8) / (own.length + 0.3));
					const w = rnd(i, 'fa') * TAU;
					const fork = R * (0.035 + 0.12 * rnd(i, 'f')) * (1.15 - 0.45 * t);
					const from = limb(Math.max(t - 0.22, 0));
					const away = add(mul(lu, Math.cos(w) * fork), mul(lv, Math.sin(w) * fork));
					put(i, add(limb(t), add(away, mul(ray, fork * 0.5))));
					thread(f, from, limb(t), add(limb(t), mul(away, 0.4)), at(i), 9, 3, { from: hub, to: i, fade: [0.36, 0.2], seed: rnd(i, 's'), sway: 1.2, node: i, span: [0.7, 0.96] });
					// hair-thin ends that run on past the note
					for (let q = 0; q < 2; q++) {
						const past = add(at(i), add(mul(ray, fork * (0.5 + rnd(i, `g${q}`))), mul([rnd(i, `gx${q}`) - 0.5, rnd(i, `gy${q}`) - 0.5, rnd(i, `gz${q}`) - 0.5], fork * 1.5)));
						thread(out.decor, at(i), mixV(at(i), past, 0.35), mixV(at(i), past, 0.7), past, 7, 4, { from: i, to: i, fade: [0.24, 0], seed: rnd(i, `h${q}`), sway: 1.5, span: [0.9, 1] });
					}
				});
			}
		});
		dust(out.dots, 520, (q) => add(body((rnd(q, 'x') * 2 - 1) * L * 1.1), mul(norm([0, rnd(q, 'y') - 0.5, rnd(q, 'z') - 0.5]), R * 0.62 * Math.pow(rnd(q, 'w'), 2))));
	} else if (form === 'wave') {
		// a sheet of dots under slow swell; each topic is a sector, the centre is its still point
		const cell = 27;
		const swell = (x: number, z: number): number => {
			const r = Math.hypot(x, z) / R;
			return R * (0.17 * Math.sin((x / R) * 3.1 + 0.6) * Math.cos((z / R) * 2.3) + 0.09 * Math.sin((x * 0.7 + z) / (R * 0.19)) * r) * Math.min(r * 1.6, 1);
		};
		const cells: { x: number; z: number; r: number; a: number }[] = [];
		const span = Math.ceil(Math.sqrt(n) * 0.75) + 3;
		for (let q = -span; q <= span; q++) for (let w = -span; w <= span; w++) {
			const x = (q + (w & 1) * 0.5) * cell;
			const z = w * cell * 0.866;
			cells.push({ x, z, r: Math.hypot(x, z), a: Math.atan2(z, x) });
		}
		cells.sort((a, b) => a.r - b.r);
		const used = cells.slice(0, n);
		const inner = used.splice(0, members[0]!.length + 1);
		const own = [centre, ...members[0]!];
		inner.forEach((c, j) => put(own[j]!, [c.x, swell(c.x, c.z), c.z]));
		used.sort((a, b) => a.a - b.a);
		let cursor = 0;
		for (const k of order) {
			const hub = plan.hubs[k]!;
			const list = members[k]!;
			const part = used.slice(cursor, cursor + list.length + 1);
			cursor += list.length + 1;
			// the main note takes the middle of its sector
			const mx = part.reduce((s, c) => s + c.x, 0) / part.length;
			const mz = part.reduce((s, c) => s + c.z, 0) / part.length;
			part.sort((a, b) => Math.hypot(a.x - mx, a.z - mz) - Math.hypot(b.x - mx, b.z - mz));
			[hub, ...list].forEach((i, j) => put(i, [part[j]!.x, swell(part[j]!.x, part[j]!.z), part[j]!.z]));
			const surf = (a: V3, b: V3, lift: number) => (t: number): V3 => {
				const x = lerp(a[0], b[0], t);
				const z = lerp(a[2], b[2], t);
				return [x, swell(x, z) + Math.sin(Math.PI * t) * lift, z];
			};
			for (const i of list) stroke(f, surf(at(hub), at(i), 3), 6, { from: hub, to: i, fade: [0.34, 0.14], seed: rnd(i, 's'), node: i, span: [0.45, 0.9] });
			const far = Math.hypot(mx, mz);
			for (let q = 0; q < 3; q++) stroke(f, surf([0, 0, 0], at(hub), far * (0.1 + 0.07 * q)), 22, { from: centre, to: hub, fade: [0.45, 0.3], white: [0.3, 0], seed: rnd(hub, `c${q}`), span: [0, 0.5] });
		}
		const edge = Math.sqrt((n * cell * cell * 0.866) / Math.PI) + cell * 1.2;
		const step = Math.max(9.5, (edge * 2) / 78);
		const rows = Math.ceil(edge / step);
		for (let q = -rows; q <= rows; q++) for (let w = -rows; w <= rows; w++) {
			const x = (q + (w & 1) * 0.5) * step;
			const z = w * step * 0.866;
			const r = Math.hypot(x, z);
			if (r > edge * (1 + 0.05 * Math.sin(Math.atan2(z, x) * 7))) continue;
			let best = centre;
			let bd = Infinity;
			for (let i = 0; i < n; i++) {
				const dx = targets[i * 3]! - x;
				const dz = targets[i * 3 + 2]! - z;
				if (dx * dx + dz * dz < bd) [bd, best] = [dx * dx + dz * dz, i];
			}
			out.dots.vertex([x, swell(x, z) - 2, z], best, best, 0, 0.1, 0.5 * (1 - 0.6 * Math.pow(r / edge, 4)), r / edge, 0, 2.6);
		}
		out.ripple = 1;
	} else if (form === 'compass') {
		// a cloud of points inside an instrument dial; topics keep their own side of the cloud
		put(centre, [0, 0, 0]);
		const ball = R * 0.82;
		for (const k of [0, ...order]) {
			const dir = k === 0 ? ([0, 0, 0] as V3) : hubDir(k);
			const mid = mul(dir, ball * (k === 0 ? 0 : 0.6));
			const hub = plan.hubs[k]!;
			if (k > 0) put(hub, mid);
			const size = ball * (0.2 + 0.055 * Math.sqrt(members[k]!.length));
			members[k]!.forEach((i, m) => {
				const y = 1 - (2 * (m + 0.5)) / members[k]!.length;
				const r = Math.sqrt(1 - y * y);
				const a = GOLDEN * m + k;
				let p = add(mid, mul([Math.cos(a) * r, y, Math.sin(a) * r], size * (0.35 + 0.95 * Math.cbrt(rnd(i, 'r')))));
				const l = len(p);
				if (l > ball) p = mul(p, (ball * (0.9 + 0.1 * rnd(i, 'e'))) / l);
				put(i, p);
				stroke(f, (t) => mixV(at(hub), at(i), t), 3, { from: hub, to: i, fade: [0.16, 0.04], seed: rnd(i, 's'), node: i });
			});
			if (k > 0) stroke(f, (t) => mixV([0, 0, 0], mid, t), 8, { from: centre, to: hub, fade: [0.3, 0.16], white: [0.3, 0], seed: rnd(hub, 's') });
		}
		for (let q = 0; q < 2600; q++) {
			const i = Math.floor(rnd(q, `d${q}`) * n) % n;
			const p = add(at(i), mul([rnd(q, `x${q}`) - 0.5, rnd(q, `y${q}`) - 0.5, rnd(q, `z${q}`) - 0.5], 74));
			if (len(p) > ball * 1.02) continue;
			out.dots.vertex(p, i, i, 0, 0.12, 0.25 + 0.5 * rnd(q, `b${q}`), 0.3 + 0.7 * rnd(q, `t${q}`), rnd(q, `s${q}`), 0.9 + 1.7 * Math.pow(rnd(q, `v${q}`), 3));
		}
		out.dial = ball * 1.2;
	} else if (form === 'ribbon') {
		// every topic is a curtain of light; curtains cross in front of and behind each other
		put(centre, [0, 0, 0]);
		members[0]!.forEach((i, j) => put(i, [Math.cos(GOLDEN * j) * 34, (rnd(i, 'y') - 0.5) * 46, Math.sin(GOLDEN * j) * 34]));
		const groups = [...new Set(order.map((k) => groupOf(plan.hubs[k]!)))];
		groups.forEach((g, j) => {
			const ks = order.filter((k) => groupOf(plan.hubs[k]!) === g);
			const hub = plan.hubs[ks[0]!]!;
			const total = ks.reduce((s, k) => s + members[k]!.length + 1, 0);
			const half = R * (0.55 + 0.75 * Math.sqrt(total / n));
			const turn = (j / groups.length) * Math.PI + 0.25;
			const level = ((j * 0.618034) % 1) * 2 - 1;
			const tall = R * (0.12 + 0.02 * Math.sqrt(total));
			const [p1, p2] = [rnd(hub, 'p1') * TAU, rnd(hub, 'p2') * TAU];
			const surface = (s: number, h: number): V3 => {
				const along = s * half;
				const fold = Math.sin(s * 3.4 + p1 + h * 0.5) * R * 0.2 + Math.sin(s * 7.9 + p2) * R * 0.055;
				const y = level * R * 0.5 + Math.sin(s * 2.6 + p2) * R * 0.16 + h * tall * (1 - 0.35 * s * s);
				return [Math.cos(turn) * along - Math.sin(turn) * fold, y, Math.sin(turn) * along + Math.cos(turn) * fold];
			};
			let c = 0;
			for (const k of ks) {
				const list = [plan.hubs[k]!, ...members[k]!];
				const [s0, s1] = [(c / total) * 1.9 - 0.95, ((c + list.length) / total) * 1.9 - 0.95];
				c += list.length;
				list.forEach((i, m) => {
					const s = m === 0 ? (s0 + s1) / 2 : lerp(s0, s1, (m - 0.5) / Math.max(list.length - 1, 1));
					put(i, surface(s, m === 0 ? 0 : (((m * 0.618034) % 1) * 2 - 1) * 0.9));
				});
				const h = at(plan.hubs[k]!);
				for (let q = 0; q < 2; q++) thread(f, [0, 0, 0], mul(h, 0.3), add(mul(h, 0.75), [0, 24 - 48 * q, 0]), h, 18, 4, { from: centre, to: plan.hubs[k]!, fade: [0.3, 0.3], white: [0.4, 0], seed: rnd(plan.hubs[k]!, `c${q}`), sway: 1 });
			}
			// long threads make the hem, short ones hang across
			for (let q = 0; q < 11; q++) {
				const h = Math.sign(q - 5) * Math.pow(Math.abs(q - 5) / 5, 0.6);
				const s = rnd(hub, `l${q}`);
				const glow = q === 0 || q === 10 ? 0.55 : 0.1;
				stroke(f, (t) => surface(lerp(-1.08, 1.08, t), h + wander(t, s, 1) * (q === 0 || q === 10 ? 0.02 : 0.16)), 60, { from: hub, to: hub, fade: [glow, glow], white: [q === 10 ? 0.2 : 0, q === 10 ? 0.2 : 0], seed: s, sway: 2.4 });
			}
			for (let q = 0; q < 170; q++) {
				const s = ((q + 0.8 * rnd(hub, `j${q}`)) / 170) * 2.16 - 1.08;
				const top = 1.05 + 0.75 * Math.pow(rnd(hub, `h${q}`), 2);
				stroke(out.decor, (t) => surface(s, lerp(-1, top, t)), 5, { from: hub, to: hub, fade: [0.3, 0], seed: rnd(hub, `v${q}`), sway: 2 });
			}
		});
		dust(out.dots, 300, (q) => mul([rnd(q, 'x') - 0.5, rnd(q, 'y') - 0.5, rnd(q, 'z') - 0.5], R * 2.3));
	} else if (form === 'bloom') {
		// petals open around the centre in three tiers; notes sit on their rims and veins
		nest(R * 0.13);
		const tiers = 3;
		order.forEach((k, j) => {
			const hub = plan.hubs[k]!;
			const list = members[k]!;
			const tier = j % tiers;
			const a = (j / order.length) * TAU;
			const lift = [0.1, 0.42, 0.86][tier]!;
			const size = R * [1.02, 0.86, 0.66][tier]! * (0.86 + 0.02 * Math.sqrt(list.length));
			const width = Math.min((TAU / order.length) * 1.5 + 0.02 * Math.sqrt(list.length), 0.62);
			/** s along the petal 0..1, w across -1..1 */
			const petal = (s: number, w: number): V3 => {
				const r = size * s;
				const open = Math.sin(Math.PI * Math.pow(Math.min(s, 1), 0.72)) * width;
				const b = a + w * open;
				const up = lift * size * (0.25 * s + 0.75 * s * s) - R * 0.24 + w * w * open * size * 0.18;
				return [Math.cos(b) * r, up * 0.9 + R * 0.12 * (1 - s), Math.sin(b) * r];
			};
			put(hub, petal(0.6, 0));
			list.forEach((i, m) => {
				const rim = m % 3 !== 2;
				const s = 0.3 + 0.68 * ((m + 0.7) / (list.length + 0.4));
				const w = rim ? (m % 2 ? 1 : -1) : (rnd(i, 'w') - 0.5) * 1.1;
				put(i, petal(s, w));
				const vein = petal(s * 0.72, 0);
				thread(f, vein, petal(s * 0.85, w * 0.4), petal(s * 0.95, w * 0.8), at(i), 8, 1.5, { from: hub, to: i, fade: [0.3, 0.2], seed: rnd(i, 's'), sway: 1, node: i, span: [0.55, 0.95] });
			});
			for (let q = 0; q <= 14; q++) {
				const w = (q / 14) * 2 - 1;
				const rim = q === 0 || q === 14;
				stroke(f, (t) => petal(t, w), 26, { from: centre, to: hub, fade: rim ? [0.12, 0.6] : [0.07, 0.14], white: [0.2, rim ? 0.1 : 0], seed: rnd(hub, `p${q}`), sway: 1.4, span: [0, 0.8] });
			}
			for (let q = 1; q < 4; q++) stroke(out.decor, (t) => mul(petal(t, 0), 1 + q * 0.05), 20, { from: hub, to: hub, fade: [0, 0.12], seed: rnd(hub, `x${q}`), sway: 1.5 });
		});
		dust(out.dots, 380, (q) => mul([rnd(q, 'x') - 0.5, (rnd(q, 'y') - 0.35) * 0.7, rnd(q, 'z') - 0.5], R * 2.1));
	}

	/** Loose specks of the topics' colours. */
	function dust(bag: Strokes, count: number, where: (q: number) => V3): void {
		for (let q = 0; q < count; q++) {
			const i = Math.floor(rand(`dust${q}`) * n) % n;
			const p = where(q + n); // ids run out at n: the index itself seeds the place
			bag.vertex(p, i, i, 0, 0.2, 0.12 + 0.4 * rand(`dusta${q}`), rand(`dustt${q}`), rand(`dusts${q}`), 0.8 + 1.4 * Math.pow(rand(`dustz${q}`), 3));
		}
	}

	plan.targets = targets;
	for (let k = 0; k < K; k++) {
		const h = plan.hubs[k]!;
		for (let c = 0; c < 3; c++) plan.anchors[k * 3 + c] = targets[h * 3 + c]!;
	}
	return out;
}
