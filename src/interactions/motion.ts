import { Vector3 } from 'three';

/**
 * Camera movement as pure functions of time. A pose is the difference to the framing the user chose:
 * all zeros is exactly that framing, every movement starts there and comes back to it, so nothing ever jumps.
 */
export interface Pose {
	/** Turn in place around the look's own axis: the picture spins, the point of view stays (radians). */
	spin: number;
	/** Way around the vertical, and up (+) or down (radians). */
	yaw: number;
	pitch: number;
	/** Tilt of the horizon (radians). */
	roll: number;
	/** Distance as a multiple of the framing distance. */
	zoom: number;
	/** What the camera looks at, moved by this many graph radii: along the picture's width and height, and into it. */
	x: number;
	y: number;
	z: number;
}

export const REST: Readonly<Pose> = { spin: 0, yaw: 0, pitch: 0, roll: 0, zoom: 1, x: 0, y: 0, z: 0 };
const CHANNELS = ['spin', 'yaw', 'pitch', 'roll', 'zoom', 'x', 'y', 'z'] as const;
const DEG = Math.PI / 180;

/** One moment of a sequence: seconds since the last one, and what differs from it (degrees for angles). */
export type Key = readonly [seconds: number, change: Partial<Pose>];

export interface Sequence {
	keys: readonly Key[];
}

interface Track {
	at: Float64Array;
	value: Float64Array;
	slope: Float64Array;
	/** What one round adds (full turns). */
	gain: number;
}

export interface Reel {
	seconds: number;
	tracks: Record<(typeof CHANNELS)[number], Track>;
}

/**
 * Keys → smooth curves. Fritsch–Carlson slopes: the camera never overshoots a key, stands truly still where two
 * keys are equal, and the end of a round runs into its beginning without a seam.
 */
export function compile(sequence: Sequence): Reel {
	const at = [0];
	const rows: Pose[] = [{ ...REST }];
	for (const [s, change] of sequence.keys) {
		at.push(at[at.length - 1]! + s);
		const pose = { ...rows[rows.length - 1]! };
		for (const c of CHANNELS) {
			const v = change[c];
			if (v !== undefined) pose[c] = c === 'spin' || c === 'yaw' || c === 'pitch' || c === 'roll' ? v * DEG : v;
		}
		rows.push(pose);
	}
	const n = at.length - 1;
	const tracks = {} as Reel['tracks'];
	for (const c of CHANNELS) {
		const value = Float64Array.from(rows, (r) => r[c]);
		const step = (i: number): number => (value[i + 1]! - value[i]!) / (at[i + 1]! - at[i]!);
		const slope = new Float64Array(n + 1);
		for (let i = 0; i <= n; i++) {
			const before = step((i - 1 + n) % n);
			const after = step(i % n);
			if (before * after <= 0) continue;
			const h0 = at[((i - 1 + n) % n) + 1]! - at[(i - 1 + n) % n]!;
			const h1 = at[(i % n) + 1]! - at[i % n]!;
			slope[i] = (3 * (h0 + h1)) / ((2 * h1 + h0) / before + (h1 + 2 * h0) / after);
		}
		tracks[c] = { at: Float64Array.from(at), value, slope, gain: value[n]! - value[0]! };
	}
	return { seconds: at[n]!, tracks };
}

export function sampleReel(reel: Reel, seconds: number, out: Pose): Pose {
	const round = Math.floor(seconds / reel.seconds);
	const t = seconds - round * reel.seconds;
	const at = reel.tracks.yaw.at;
	let i = 0;
	while (i < at.length - 2 && t >= at[i + 1]!) i++;
	const h = at[i + 1]! - at[i]!;
	const u = (t - at[i]!) / h;
	const [u2, u3] = [u * u, u * u * u];
	for (const c of CHANNELS) {
		const { value, slope, gain } = reel.tracks[c];
		out[c] = gain * round + value[i]! * (2 * u3 - 3 * u2 + 1) + slope[i]! * h * (u3 - 2 * u2 + u) + value[i + 1]! * (3 * u2 - 2 * u3) + slope[i + 1]! * h * (u3 - u2);
	}
	return out;
}

/** Where the camera stands for a pose. */
export interface Stage {
	/** Camera seen from its target, in the framing the movement started from. */
	offset: Vector3;
	/** The look's own axis. */
	axis: Vector3;
	/** Radius of the picture. */
	radius: number;
}

const Y = new Vector3(0, 1, 0);
const right = new Vector3();
const view = new Vector3();
/** Closest the camera may come to straight above or below. */
const POLE = 0.12;

/** Pose → camera offset, up and shift of the target. Writes into the vectors it is given. */
export function applyPose(stage: Stage, p: Pose, offset: Vector3, up: Vector3, shift: Vector3): void {
	offset.copy(stage.offset).multiplyScalar(p.zoom).applyAxisAngle(Y, p.yaw);
	up.copy(Y);
	view.copy(offset).normalize();
	right.crossVectors(Y, view);
	if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
	right.normalize();
	const phi = Math.acos(Math.min(Math.max(view.y, -1), 1));
	const start = Math.min(phi, POLE);
	const lift = phi - Math.min(Math.max(phi - p.pitch, start), Math.PI - POLE);
	offset.applyAxisAngle(right, -lift);
	view.copy(offset).normalize();
	shift.copy(right).multiplyScalar(p.x * stage.radius);
	shift.y += p.y * stage.radius;
	shift.addScaledVector(view, -p.z * stage.radius);
	if (p.roll !== 0) up.applyAxisAngle(view, p.roll);
	if (p.spin !== 0) {
		offset.applyAxisAngle(stage.axis, p.spin);
		up.applyAxisAngle(stage.axis, p.spin);
		shift.applyAxisAngle(stage.axis, p.spin);
	}
}

/**
 * The sequence of each look, told in shots: an opening, a close look at what is special about it, and the way back.
 * Seconds are for speed 1. The last key repeats the first (plus full turns).
 */
export const SEQUENCES: Readonly<Record<string, Sequence>> = {
	// calm walk around the constellation with two quiet approaches
	minimal: { keys: [[16, { yaw: 60 }], [12, { yaw: 100, zoom: 0.68, pitch: -8 }], [8, { yaw: 122, zoom: 0.68, pitch: -8 }], [16, { yaw: 200, zoom: 1.02, pitch: 12 }], [12, { yaw: 262, zoom: 0.74, pitch: 4 }], [8, { yaw: 285, zoom: 0.74 }], [16, { yaw: 360, zoom: 1, pitch: 0 }]] },
	// the rings turn like a machine; the camera dips to their edge and slides through
	reactor: { keys: [[14, { spin: 60 }], [12, { spin: 120, yaw: 34, pitch: 10, zoom: 0.72 }], [9, { spin: 160, yaw: 46, pitch: 14, zoom: 0.6 }], [14, { spin: 230, yaw: -20, pitch: -10, zoom: 0.8 }], [11, { spin: 290, yaw: -40, pitch: -12, zoom: 0.92 }], [14, { spin: 360, yaw: 0, pitch: 0, zoom: 1 }]] },
	// breathing: in along a nerve, a held look at the core, out on another side
	nerve: { keys: [[13, { yaw: 48, zoom: 0.8, pitch: 6 }], [9, { yaw: 78, zoom: 0.5, pitch: 10, roll: 5 }], [7, { yaw: 94, zoom: 0.48, roll: 5 }], [14, { yaw: 168, zoom: 1.05, pitch: -12, roll: 0 }], [11, { yaw: 224, zoom: 0.62, pitch: -6, roll: -5 }], [7, { yaw: 242, zoom: 0.6 }], [17, { yaw: 360, zoom: 1, pitch: 0, roll: 0 }]] },
	// from the oldest to the newest: travel along the body, then stand back and see all of it
	stream: { keys: [[10, { x: -0.72, zoom: 0.56, yaw: 14 }], [5, { x: -0.8, zoom: 0.52, yaw: 20 }], [26, { x: 0.8, zoom: 0.52, yaw: -20, pitch: 6 }], [5, { x: 0.84, zoom: 0.54, yaw: -24 }], [13, { x: 0, zoom: 1.02, yaw: 0, pitch: 16 }], [9, { zoom: 1, pitch: 0 }]] },
	// low over the water, up above it, and round
	wave: { keys: [[12, { pitch: -20, zoom: 0.72, yaw: 24 }], [16, { pitch: -24, zoom: 0.56, yaw: 82 }], [12, { pitch: 4, zoom: 0.85, yaw: 128 }], [12, { pitch: 38, zoom: 1.02, yaw: 180 }], [12, { pitch: 14, zoom: 0.92, yaw: 236 }], [12, { pitch: -14, zoom: 0.7, yaw: 292 }], [14, { pitch: 0, zoom: 1, yaw: 360 }]] },
	// an instrument: a quarter turn, stand still, read the next bearing
	compass: { keys: [[7, { yaw: 90 }], [6, { yaw: 90, zoom: 0.84 }], [7, { yaw: 180, zoom: 1, pitch: 16 }], [6, { yaw: 180, zoom: 0.84 }], [7, { yaw: 270, zoom: 1, pitch: -8 }], [6, { yaw: 270, zoom: 0.84 }], [7, { yaw: 360, zoom: 1, pitch: 0 }], [6, { yaw: 360 }]] },
	// under the lights: a slow walk along the curtain, eyes up
	ribbon: { keys: [[14, { x: -0.6, zoom: 0.62, yaw: 16, pitch: -8 }], [26, { x: 0.6, zoom: 0.58, yaw: -16, pitch: -12 }], [8, { x: 0.62, zoom: 0.6, yaw: -20, pitch: -10 }], [16, { x: 0, zoom: 1, yaw: 0, pitch: 8 }], [12, { pitch: 0, zoom: 1 }]] },
	// straight above the flower, then a spiral down to its petals
	petals: { keys: [[11, { pitch: 42, yaw: 40, zoom: 1.02 }], [7, { pitch: 44, yaw: 76 }], [16, { pitch: -2, yaw: 190, zoom: 0.7 }], [12, { pitch: -26, yaw: 262, zoom: 0.62 }], [16, { pitch: 0, yaw: 360, zoom: 1 }]] },
	// inspecting a board: along the traces, chip by chip, tilted
	circuit: { keys: [[9, { x: -0.5, y: 0.42, zoom: 0.5, pitch: -14 }], [5, { x: -0.5, y: 0.42 }], [10, { x: 0.5, y: 0.42, yaw: -12 }], [5, { x: 0.5, y: 0.42 }], [10, { x: 0.5, y: -0.42, yaw: 10, pitch: 10 }], [5, { x: 0.5, y: -0.42 }], [10, { x: -0.45, y: -0.4, yaw: 20 }], [13, { x: 0, y: 0, zoom: 1, yaw: 0, pitch: 0 }], [6, {}]] },
	// a flight around the archipelago: coast, lagoon, high above
	isles: { keys: [[12, { pitch: -18, yaw: 44, zoom: 0.66 }], [16, { pitch: -22, yaw: 118, zoom: 0.55 }], [13, { pitch: 8, yaw: 182, zoom: 0.8 }], [11, { pitch: 34, yaw: 232, zoom: 1.02 }], [15, { pitch: -10, yaw: 306, zoom: 0.72 }], [13, { pitch: 0, yaw: 360, zoom: 1 }]] },
	// drawn in: over the rim, down the throat, thrown out again
	vortex: { keys: [[11, { spin: 50, pitch: 26, zoom: 0.92 }], [12, { spin: 150, pitch: 44, zoom: 0.52, y: -0.12 }], [6, { spin: 215, pitch: 45, zoom: 0.46, y: -0.18 }], [10, { spin: 280, pitch: -6, zoom: 0.84, y: 0 }], [13, { spin: 360, pitch: 0, zoom: 1 }]] },
	// a slow dolly along the shore, under the arches
	bridges: { keys: [[10, { x: -0.7, zoom: 0.54, yaw: 18, pitch: -5 }], [26, { x: 0.7, zoom: 0.52, yaw: -18, pitch: -5 }], [9, { x: 0.6, zoom: 0.7, yaw: -36, pitch: 10 }], [13, { x: 0, zoom: 1.02, yaw: 0, pitch: 18 }], [9, { zoom: 1, pitch: 0 }]] },
	// a wheel that turns while the view sinks into its middle
	mandala: { keys: [[16, { spin: 70, zoom: 0.8 }], [13, { spin: 130, zoom: 0.5, yaw: 10, pitch: 8 }], [8, { spin: 165, zoom: 0.46 }], [15, { spin: 235, zoom: 0.82, yaw: -26, pitch: -10 }], [11, { spin: 290, zoom: 1, yaw: -20 }], [15, { spin: 360, yaw: 0, pitch: 0 }]] },
	// light on facets: small turns, one crystal at a time
	crystal: { keys: [[11, { yaw: 52, zoom: 0.72, roll: 4 }], [6, { yaw: 66, zoom: 0.62 }], [13, { yaw: 140, zoom: 0.84, pitch: 20, roll: 0 }], [11, { yaw: 208, zoom: 0.62, pitch: 6, roll: -4 }], [6, { yaw: 222, zoom: 0.6 }], [17, { yaw: 360, zoom: 1, pitch: 0, roll: 0 }]] },
	// the camera hangs on a thread: close along the dew, a slow swing, back to the whole web
	web: { keys: [[12, { yaw: 26, zoom: 0.62, x: -0.35, pitch: 6 }], [16, { yaw: 38, zoom: 0.5, x: 0.3, y: 0.3 }], [9, { yaw: 12, zoom: 0.55, x: 0.4, y: -0.2, roll: 6 }], [15, { yaw: -34, zoom: 0.8, x: 0, y: 0, pitch: -10, roll: 0 }], [14, { yaw: 0, zoom: 1, pitch: 0, spin: 0 }]] },
	// low over the orbits, past a few planets, then from high above
	galaxy: { keys: [[16, { yaw: 60, pitch: -20, zoom: 0.62 }], [15, { yaw: 120, pitch: -24, zoom: 0.46, x: 0.3 }], [9, { yaw: 150, pitch: -22, zoom: 0.44, x: 0.2 }], [18, { yaw: 230, pitch: 22, zoom: 1.05, x: 0 }], [12, { yaw: 290, pitch: 26, zoom: 0.95 }], [14, { yaw: 360, pitch: 0, zoom: 1 }]] },
	// back with the blast, then through the debris towards the core
	supernova: { keys: [[8, { yaw: 30, zoom: 1.18 }], [14, { yaw: 95, zoom: 0.6, pitch: 10, roll: 6 }], [8, { yaw: 120, zoom: 0.42, roll: 6 }], [14, { yaw: 200, zoom: 0.95, pitch: -14, roll: 0 }], [12, { yaw: 280, zoom: 0.66, pitch: -6, roll: -5 }], [15, { yaw: 360, zoom: 1, pitch: 0, roll: 0 }]] },
	// around the brain, a look into the gap between the halves, over the folds and out again
	cortex: { keys: [[16, { yaw: 55 }], [13, { yaw: 88, zoom: 0.62, pitch: 6 }], [8, { yaw: 96, zoom: 0.55, pitch: 10 }], [17, { yaw: 170, zoom: 0.9, pitch: 24 }], [13, { yaw: 230, zoom: 0.62, pitch: -4, roll: 4 }], [9, { yaw: 256, zoom: 0.6, roll: 4 }], [18, { yaw: 360, zoom: 1, pitch: 0, roll: 0 }]] },
	// along the axis while the ladder turns, a close look at a few rungs
	helix: { keys: [[14, { spin: 90, x: -0.5, zoom: 0.62 }], [22, { spin: 220, x: 0.5, zoom: 0.5, yaw: 12 }], [9, { spin: 270, x: 0.45, zoom: 0.48, yaw: 18 }], [16, { spin: 360, x: 0, zoom: 0.95, yaw: 0, pitch: 12 }], [16, { spin: 360, yaw: 0, pitch: 0, zoom: 1 }]] },
	// up the trunk, around the crown, then stand back under the open sky
	tree: { keys: [[13, { yaw: 40, y: -0.55, zoom: 0.55, pitch: -10 }], [16, { yaw: 110, y: 0.25, zoom: 0.5, pitch: -14 }], [17, { yaw: 200, y: 0.4, zoom: 0.62, pitch: 14 }], [14, { yaw: 280, y: 0, zoom: 1.02, pitch: 18 }], [16, { yaw: 360, zoom: 1, pitch: 0 }]] },
	// drifting with it: from below into the bell, down along the arms
	jelly: { keys: [[16, { yaw: 50, pitch: -26, zoom: 0.72, y: 0.1 }], [14, { yaw: 95, pitch: -32, zoom: 0.55, y: 0.35 }], [18, { yaw: 170, pitch: -6, zoom: 0.55, y: -0.5 }], [16, { yaw: 250, pitch: 14, zoom: 0.9, y: 0 }], [16, { yaw: 360, pitch: 0, zoom: 1 }]] },
};

/** Where the camera starts when a look opens (degrees); it flies from there to the framing. */
export const ENTRANCES: Readonly<Record<string, Partial<Pose>>> = {
	minimal: { zoom: 0.3, yaw: -50, pitch: 10 },
	reactor: { zoom: 0.26, spin: -110, pitch: 34 },
	nerve: { zoom: 0.18, yaw: -80, roll: 10 },
	stream: { zoom: 0.62, x: -0.3, yaw: 32 },
	wave: { zoom: 1.25, pitch: -14, yaw: -50 },
	compass: { zoom: 1.7, yaw: -90 },
	ribbon: { zoom: 0.6, yaw: -46, pitch: -18 },
	petals: { zoom: 0.55, pitch: 46, yaw: -90 },
	circuit: { zoom: 0.24, pitch: -30, yaw: 24 },
	isles: { zoom: 0.55, pitch: -34, yaw: -60 },
	vortex: { zoom: 1.25, pitch: 50, spin: -120 },
	bridges: { zoom: 0.4, yaw: 34, pitch: -4 },
	mandala: { zoom: 0.3, spin: -90 },
	crystal: { zoom: 0.2, yaw: -70, roll: -8 },
	web: { zoom: 0.25, yaw: -60 },
	galaxy: { zoom: 1.8, pitch: 34, yaw: -100 },
	supernova: { zoom: 0.35, yaw: -50, roll: 8 },
	cortex: { zoom: 0.45, yaw: -90 },
	helix: { zoom: 0.35, spin: -140, x: -0.5 },
	tree: { zoom: 0.5, y: -0.7, yaw: -60, pitch: -16 },
	jelly: { zoom: 0.55, y: -0.6, pitch: -34, yaw: -50 },
};

export function entranceOf(look: string): Pose {
	const e = ENTRANCES[look] ?? ENTRANCES['minimal']!;
	const p: Pose = { ...REST };
	for (const c of CHANNELS) if (e[c] !== undefined) p[c] = c === 'spin' || c === 'yaw' || c === 'pitch' || c === 'roll' ? e[c] * DEG : e[c];
	return p;
}

/** Natural tempo of a look: machines turn briskly, water and curtains take their time. */
const PACE: Readonly<Record<string, number>> = {
	minimal: 1, reactor: 1.2, nerve: 1, stream: 0.95, wave: 0.8, compass: 0.85, ribbon: 0.75, petals: 0.85, circuit: 1.15, isles: 0.85, vortex: 1.25,
	bridges: 0.95, mandala: 0.9, crystal: 1, web: 0.85, galaxy: 0.9, supernova: 1.2, cortex: 0.85, helix: 1.1, tree: 0.75, jelly: 0.7,
};
export const paceOf = (look: string): number => PACE[look] ?? 1;

/** Movements that suit every look. */
export const MOVES: Readonly<Record<'spin' | 'pendulum' | 'breathe' | 'spiral' | 'figure8' | 'drone' | 'dolly' | 'crane', Sequence>> = {
	spin: { keys: [[90, { spin: 360 }]] },
	pendulum: { keys: [[14, { yaw: 30, pitch: 3 }], [28, { yaw: -30, pitch: -3 }], [14, { yaw: 0, pitch: 0 }]] },
	spiral: { keys: [[18, { yaw: 100, pitch: 34, zoom: 0.92 }], [20, { yaw: 230, pitch: 8, zoom: 0.62 }], [18, { yaw: 350, pitch: -22, zoom: 0.55 }], [20, { yaw: 480, pitch: -8, zoom: 0.8 }], [18, { yaw: 720, pitch: 0, zoom: 1 }]] },
	figure8: { keys: [[12, { yaw: 38, pitch: 14 }], [12, { yaw: 0, pitch: 0, zoom: 0.8 }], [12, { yaw: -38, pitch: 14, zoom: 1 }], [12, { yaw: 0, pitch: 0, zoom: 0.8 }], [12, { yaw: 38, pitch: -12, zoom: 0.95 }], [12, { yaw: 0, pitch: 0, zoom: 1 }]] },
	drone: { keys: [[14, { yaw: 40, zoom: 0.5, pitch: -14, roll: 6 }], [16, { yaw: 120, zoom: 0.42, x: 0.2, roll: 8 }], [14, { yaw: 190, zoom: 0.55, x: -0.2, pitch: 4, roll: -6 }], [12, { yaw: 250, zoom: 0.9, x: 0, pitch: 26, roll: 0 }], [16, { yaw: 360, zoom: 1, pitch: 0 }]] },
	dolly: { keys: [[16, { zoom: 0.5 }], [6, { zoom: 0.48, yaw: 4 }], [18, { zoom: 0.7, x: 0.4, yaw: -10 }], [18, { x: -0.4, yaw: 14 }], [16, { zoom: 1, x: 0, yaw: 0 }]] },
	crane: { keys: [[14, { pitch: 48, yaw: 20 }], [6, { pitch: 50, yaw: 30 }], [18, { pitch: -26, yaw: 90, zoom: 0.72 }], [14, { pitch: 10, yaw: 190, zoom: 0.85 }], [18, { pitch: 0, yaw: 360, zoom: 1 }]] },
	breathe: { keys: [[20, { yaw: 60, zoom: 0.6, pitch: 7 }], [22, { yaw: 180, zoom: 1.08, pitch: -7 }], [20, { yaw: 240, zoom: 0.62, pitch: 5 }], [22, { yaw: 360, zoom: 1, pitch: 0 }]] },
};

const FALLBACK = 'minimal';
const reels = new Map<string, Reel>();

/** The sequence of a look; a look without its own (user presets) borrows the calm one. */
export function reelOf(look: string): Reel {
	const id = look in SEQUENCES ? look : FALLBACK;
	return cached(id, SEQUENCES[id]!);
}

/** The reel of a mode, or null for the plain orbits. */
export function reelFor(mode: string, look: string): Reel | null {
	if (mode === 'cinema') return reelOf(look);
	return mode in MOVES ? cached(`move:${mode}`, MOVES[mode as keyof typeof MOVES]) : null;
}

function cached(id: string, sequence: Sequence): Reel {
	let r = reels.get(id);
	if (!r) reels.set(id, (r = compile(sequence)));
	return r;
}
