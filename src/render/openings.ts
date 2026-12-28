import { alongPath, lengths } from '../layout/forms/routes';

/**
 * How a look comes to life: a pure function gives every note its place at every moment u = 0..1.
 * At 1 each note is exactly where it belongs, so an opening can be cut short at any time without a jump.
 */
export interface OpeningStage {
	/** Final places on screen (x,y,z per note). */
	target: Float32Array;
	count: number;
	/** Middle of the picture and its radius. */
	centre: readonly [number, number, number];
	radius: number;
	/** The look's own axis (unit vector). */
	axis: readonly [number, number, number];
	/** Main note each note hangs from (-1 = none), and whether the note is a main note itself. */
	parent: ArrayLike<number>;
	isHub: (i: number) => boolean;
	/** Turn of the note's topic, 0..1, and of the note inside it. */
	turn: Float32Array;
	rank: Float32Array;
	/** Way from the middle to the note along the threads, null = straight. */
	way: (i: number) => Float32Array | null;
	rnd: (i: number, salt: string) => number;
}

type Out = { x: number; y: number; z: number };
type Place = (i: number, u: number, s: OpeningStage, o: Out) => void;

const TAU = Math.PI * 2;
const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const out3 = (t: number): number => 1 - (1 - t) ** 3;
/** A little past the goal and back. */
const settle = (t: number): number => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
/** Own time of a note that starts at `delay` and needs `span` of the whole. */
const own = (u: number, delay: number, span: number): number => clamp((u - delay * (1 - span)) / span);

function rotate(o: Out, s: OpeningStage, angle: number, k = 1): void {
	const [ax, ay, az] = s.axis;
	const [cx, cy, cz] = s.centre;
	const [x, y, z] = [(o.x - cx) * k, (o.y - cy) * k, (o.z - cz) * k];
	const c = Math.cos(angle);
	const n = Math.sin(angle);
	const d = (ax * x + ay * y + az * z) * (1 - c);
	o.x = cx + x * c + (ay * z - az * y) * n + ax * d;
	o.y = cy + y * c + (az * x - ax * z) * n + ay * d;
	o.z = cz + z * c + (ax * y - ay * x) * n + az * d;
}

const far = (i: number, s: OpeningStage): number =>
	clamp(Math.hypot(s.target[i * 3]! - s.centre[0], s.target[i * 3 + 1]! - s.centre[1], s.target[i * 3 + 2]! - s.centre[2]) / (s.radius * 1.2));
/** Straight towards the goal from the middle. */
function fromCentre(s: OpeningStage, o: Out, k: number): void {
	o.x = s.centre[0] + (o.x - s.centre[0]) * k;
	o.y = s.centre[1] + (o.y - s.centre[1]) * k;
	o.z = s.centre[2] + (o.z - s.centre[2]) * k;
}

/** Growing: every note travels along its own thread. */
const grow = (delay: (i: number, s: OpeningStage) => number, span: number): Place => {
	const run = new WeakMap<Float32Array, Float32Array>();
	return (i, u, s, o) => {
		const t = smooth(own(u, delay(i, s), span));
		const way = s.way(i);
		if (!way || t >= 1) {
			if (t < 1) fromCentre(s, o, t);
			return;
		}
		let l = run.get(way);
		if (!l) run.set(way, (l = lengths(way)));
		const goal = { x: o.x, y: o.y, z: o.z };
		alongPath(way, l, t, o);
		// the thread ends a hair beside the note: close the gap on the way
		const e = way.length - 3;
		o.x += (goal.x - way[e]!) * t;
		o.y += (goal.y - way[e + 1]!) * t;
		o.z += (goal.z - way[e + 2]!) * t;
	};
};

/** Main notes shoot out first, then each bursts into its own notes. */
const burst: Place = (i, u, s, o) => {
	const p = s.isHub(i) ? -1 : s.parent[i]!;
	if (p < 0) return fromCentre(s, o, settle(own(u, s.turn[i]! * 0.7, 0.45)));
	const t = settle(own(u, 0.45 + 0.55 * s.turn[i]!, 0.42));
	const h = { x: s.target[p * 3]!, y: s.target[p * 3 + 1]!, z: s.target[p * 3 + 2]! };
	fromCentre(s, h, settle(own(u, s.turn[i]! * 0.7, 0.45)));
	o.x = h.x + (o.x - s.target[p * 3]!) * t;
	o.y = h.y + (o.y - s.target[p * 3 + 1]!) * t;
	o.z = h.z + (o.z - s.target[p * 3 + 2]!) * t;
};

export const OPENINGS: Readonly<Record<string, { seconds: number; place: Place }>> = {
	minimal: { seconds: 2.6, place: burst },
	// the machine spins up: rings unwind outwards, one after another
	reactor: { seconds: 3, place: (i, u, s, o) => {
		const t = own(u, far(i, s), 0.62);
		rotate(o, s, -2.6 * (1 - out3(t)) * (0.6 + far(i, s)), 0.04 + 0.96 * settle(t));
	} },
	nerve: { seconds: 3, place: grow((i, s) => s.turn[i]! * 0.35 + s.rank[i]! * 0.5, 0.6) },
	// time runs from the oldest end to the newest
	stream: { seconds: 3.4, place: grow((i, s) => clamp((s.target[i * 3]! - s.centre[0]) / (s.radius * 2.4) + 0.5), 0.5) },
	// rain that becomes a sea
	wave: { seconds: 2.9, place: (i, u, s, o) => {
		const t = own(u, 0.65 * far(i, s) + 0.35 * s.rnd(i, 'rain'), 0.4);
		const fall = 1 - t * t;
		o.y += t < 1 ? s.radius * 0.9 * fall : 0;
		const since = clamp((u - 0.4) / 0.6);
		o.y += s.radius * 0.09 * Math.sin(far(i, s) * 11 - since * 14) * since * (1 - since) * 4 * t;
	} },
	// the needle settles: everything swings in from the rim of the dial
	compass: { seconds: 2.8, place: (i, u, s, o) => {
		const t = own(u, s.rnd(i, 'in') * 0.7, 0.55);
		const k = 1 + (1.15 / Math.max(far(i, s), 0.12) - 1) * (1 - smooth(t));
		rotate(o, s, 2.2 * (1 - out3(clamp(u * 1.05))), Math.min(k, 9));
	} },
	// the lights are lit from one end of the sky to the other
	ribbon: { seconds: 3.4, place: (i, u, s, o) => {
		const x = clamp((o.x - s.centre[0]) / (s.radius * 2.6) + 0.5);
		const t = own(u, x * 0.8 + 0.2 * s.rnd(i, 'lit'), 0.45);
		const k = settle(t);
		o.y = s.centre[1] + (o.y - s.centre[1]) * (0.35 + 0.65 * k);
		o.z += s.radius * 0.35 * Math.sin(t * TAU) * (1 - t);
		o.x += s.radius * 0.5 * (1 - smooth(t)) * (x - 1);
	} },
	// a bud that opens
	petals: { seconds: 3.2, place: (i, u, s, o) => {
		const t = settle(own(u, s.turn[i]! * 0.75, 0.55));
		const [x, y, z] = [o.x - s.centre[0], o.y - s.centre[1], o.z - s.centre[2]];
		const reach = Math.hypot(x, z);
		const lift = (1 - t) * 1.45; // folded upwards around the middle
		const wide = reach * Math.cos(lift);
		const k = reach > 1e-6 ? wide / reach : 1;
		const size = 0.25 + 0.75 * clamp(u * 2.2);
		o.x = s.centre[0] + x * k * size;
		o.z = s.centre[2] + z * k * size;
		o.y = s.centre[1] + (y + reach * Math.sin(lift)) * size;
	} },
	// power reaches one chip after the other
	circuit: { seconds: 3, place: grow((i, s) => s.turn[i]! * 0.65 + s.rank[i]! * 0.35, 0.42) },
	// islands rise out of the sea
	isles: { seconds: 3, place: (i, u, s, o) => {
		const t = own(u, 0.75 * far(i, s) + 0.25 * s.rank[i]!, 0.45);
		o.y -= s.radius * 0.9 * (1 - settle(t));
	} },
	// thrown in at the rim, caught by the whirl
	vortex: { seconds: 3.2, place: (i, u, s, o) => {
		const t = own(u, 1 - far(i, s), 0.6);
		rotate(o, s, -4.4 * (1 - out3(t)), 1 + (1 - smooth(t)) * 0.4);
		o.y += s.radius * 0.5 * (1 - smooth(t));
	} },
	// the shore line runs out to both sides
	bridges: { seconds: 3, place: (i, u, s, o) => {
		const x = (o.x - s.centre[0]) / s.radius;
		const t = own(u, clamp(Math.abs(x) / 1.7) * 0.8, 0.45);
		o.x = s.centre[0] + (o.x - s.centre[0]) * out3(t);
		o.y += Math.sin(Math.PI * smooth(t)) * s.radius * 0.45;
	} },
	// the loom is strung: notes run along the rim to their places
	mandala: { seconds: 3, place: (i, u, s, o) => {
		const [x, y] = [o.x - s.centre[0], o.y - s.centre[1]];
		const angle = (Math.atan2(x, y) + TAU) % TAU;
		const t = smooth(own(u, (angle / TAU) * 0.6, 0.55));
		const r = Math.hypot(x, y) * (0.25 + 0.75 * t);
		o.x = s.centre[0] + Math.sin(angle * t) * r;
		o.y = s.centre[1] + Math.cos(angle * t) * r;
	} },
	// crystals shoot out of the core
	crystal: { seconds: 2.8, place: grow((i, s) => s.turn[i]! * 0.7 + s.rank[i]! * 0.3, 0.45) },
	// spun from the middle outwards, turn by turn
	web: { seconds: 3.4, place: (i, u, s, o) => {
		const t = smooth(own(u, far(i, s) * 0.75, 0.5));
		rotate(o, s, -2.4 * (1 - t), 0.02 + 0.98 * t);
	} },
	// dust gathers into planets while they swing onto their orbits
	galaxy: { seconds: 3.6, place: (i, u, s, o) => {
		const p = s.isHub(i) ? -1 : s.parent[i]!;
		const t = smooth(own(u, s.turn[i]! * 0.4, 0.7));
		if (p >= 0) {
			const w = 1 + 3.4 * (1 - t) * (0.5 + s.rnd(i, 'dust'));
			o.x = s.target[p * 3]! + (o.x - s.target[p * 3]!) * w;
			o.y = s.target[p * 3 + 1]! + (o.y - s.target[p * 3 + 1]!) * w;
			o.z = s.target[p * 3 + 2]! + (o.z - s.target[p * 3 + 2]!) * w;
		}
		rotate(o, s, -3.2 * (1 - out3(clamp(u * 1.02))), 0.5 + 0.5 * t);
	} },
	// everything falls into one point, then the blast
	supernova: { seconds: 3, place: (i, u, s, o) => {
		if (u < 0.34) return fromCentre(s, o, 1.25 * (1 - smooth(u / 0.34)) + 0.02);
		fromCentre(s, o, 0.02 + 0.98 * settle(own((u - 0.34) / 0.66, s.rnd(i, 'blast') * 0.35, 0.65)));
	} },
	// thoughts run along the fibres and unfold into the cortex
	cortex: { seconds: 3.2, place: grow((i, s) => s.rank[i]! * 0.55 + s.turn[i]! * 0.25, 0.55) },
	// a flat ladder that winds itself up
	helix: { seconds: 3.4, place: (i, u, s, o) => {
		const [ax, ay, az] = s.axis;
		const along = (o.x - s.centre[0]) * ax + (o.y - s.centre[1]) * ay + (o.z - s.centre[2]) * az;
		const t = smooth(clamp(u * 1.04));
		rotate(o, s, (-along / (s.radius * 1.4)) * Math.PI * 3 * (1 - t));
		const k = 1 - 0.75 * (1 - smooth(own(u, clamp(Math.abs(along) / (s.radius * 1.8)) * 0.6, 0.5)));
		o.x = s.centre[0] + (o.x - s.centre[0]) * k;
		o.y = s.centre[1] + (o.y - s.centre[1]) * k;
		o.z = s.centre[2] + (o.z - s.centre[2]) * k;
	} },
	// it grows: boughs first, then the leaves unfold
	tree: { seconds: 3.8, place: grow((i, s) => (s.isHub(i) ? 0.1 * s.turn[i]! : 0.35 + 0.65 * s.rank[i]!), 0.5) },
	// it rises out of the deep and lets its arms down
	jelly: { seconds: 3.6, place: (i, u, s, o) => {
		const deep = clamp((s.centre[1] + s.radius - o.y) / (s.radius * 2.4));
		const t = own(u, deep * 0.55, 0.55);
		o.y = s.centre[1] + (o.y - s.centre[1]) * (0.12 + 0.88 * settle(t)) - s.radius * 0.9 * (1 - out3(clamp(u * 1.15)));
		const w = 0.55 + 0.45 * smooth(t) + 0.12 * Math.sin(u * TAU * 1.5) * (1 - u);
		o.x = s.centre[0] + (o.x - s.centre[0]) * w;
		o.z = s.centre[2] + (o.z - s.centre[2]) * w;
	} },
};

/** Places of all notes at moment u, written into `out`. */
export function placeOpening(look: string, u: number, s: OpeningStage, out: Float32Array): void {
	const place = (OPENINGS[look] ?? OPENINGS['minimal']!).place;
	const o = { x: 0, y: 0, z: 0 };
	for (let i = 0; i < s.count; i++) {
		o.x = s.target[i * 3]!;
		o.y = s.target[i * 3 + 1]!;
		o.z = s.target[i * 3 + 2]!;
		if (u < 1) place(i, u, s, o);
		out[i * 3] = o.x;
		out[i * 3 + 1] = o.y;
		out[i * 3 + 2] = o.z;
	}
}

/** Plain glide from where the notes are now (previews). */
export function placeGlide(from: Float32Array, target: Float32Array, u: number, out: Float32Array): void {
	const k = smooth(clamp(u));
	for (let i = 0; i < target.length; i++) out[i] = from[i]! + (target[i]! - from[i]!) * k;
}
