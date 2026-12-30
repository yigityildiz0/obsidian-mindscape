import { rand } from '../../data/seed';
import { add, bezier, cross, frame, GOLDEN, lerp, mixV, mul, norm, stroke, sub, TAU, thread, wander, type Kit, type V3 } from './kit';

const frac = (x: number): number => x - Math.floor(x);
const clamp = (x: number, a: number, b: number): number => Math.min(Math.max(x, a), b);

/** Directions that fill a sphere evenly however many are taken: number `s` never moves when others join. */
function openDir(s: number, low = -1): V3 {
	const y = low + (1 - low) * frac(0.5 + s * 0.7548776662);
	const a = TAU * frac(s * 0.5698402910);
	const r = Math.sqrt(Math.max(1 - y * y, 0));
	return [Math.cos(a) * r, y, Math.sin(a) * r];
}

/** `d` tilted by `angle` towards the direction `turn` around it. */
function tilt(d: V3, angle: number, turn: number): V3 {
	const [u, v] = frame(d);
	return add(mul(d, Math.cos(angle)), mul(add(mul(u, Math.cos(turn)), mul(v, Math.sin(turn))), Math.sin(angle)));
}

/** Consecutive shares of 0..1 for the clusters, by size but never vanishing. */
function shares(kit: Kit): Map<number, [number, number]> {
	const w = kit.order.map((k) => Math.pow(kit.members[k]!.length + 1, 0.64) + 0.7);
	const all = w.reduce((a, b) => a + b, 0);
	const out = new Map<number, [number, number]>();
	let at = 0;
	kit.order.forEach((k, i) => {
		out.set(k, [at / all, (at + w[i]!) / all]);
		at += w[i]!;
	});
	return out;
}

/** A brain: two folded halves, every topic a region of the cortex, its fibres running through the middle. */
export function cortex(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	out.axis = [0, 1, 0];
	const skin = (d: V3, side: number, lift = 1): V3 => {
		const [x, y, z] = d;
		// flat below, fuller behind, a temporal lobe that hangs forward
		const lobe = Math.exp(-(((x - 0.35) / 0.4) ** 2) - ((y + 0.62) / 0.38) ** 2) * 0.2 * Math.abs(z);
		const fold = 1 + 0.022 * Math.sin(x * 21 + Math.sin(y * 13) * 2) + 0.016 * Math.sin(y * 24 + Math.sin(x * 11 + z * 5) * 2.4);
		const k = R * fold * lift;
		return [x * 1.18 * k - 0.04 * R, y * (y < 0 ? 0.62 : 0.86) * k - lobe * R + 0.08 * R, side * (0.045 * R + Math.abs(z) * 0.76 * k)];
	};
	const dirs = new Map<number, { d: V3; side: number }>();
	for (const k of order) {
		const s = kit.plan.slot[k]!;
		const u = frac(0.35 + (s >> 1) * 0.7548776662 + (s & 1) * 0.21);
		const a = TAU * frac(0.12 + (s >> 1) * 0.5698402910 + (s & 1) * 0.37);
		const z = 0.25 + 0.72 * u;
		const r = Math.sqrt(1 - z * z);
		dirs.set(k, { d: [Math.cos(a) * r, Math.sin(a) * r * 0.9 + 0.1, z], side: s & 1 ? -1 : 1 });
	}
	kit.nest(R * 0.1);
	const reach = 1.75 / Math.sqrt(Math.max(n, 40));
	const owner = (d: V3, side: number): number => {
		let best = centre;
		let near = -2;
		for (const k of order) {
			const o = dirs.get(k)!;
			if (o.side !== side) continue;
			const c = o.d[0] * d[0] + o.d[1] * d[1] + o.d[2] * d[2] + Math.sqrt(members[k]!.length) * 0.02;
			if (c > near) [near, best] = [c, kit.hub(k)];
		}
		return best;
	};
	order.forEach((k) => {
		const hub = kit.hub(k);
		const { d, side } = dirs.get(k)!;
		const place = (dir: V3): V3 => skin(norm([dir[0], dir[1], Math.max(dir[2], 0.04)]), side);
		const h = place(d);
		kit.put(hub, h);
		const inner: V3 = [h[0] * 0.3, h[1] * 0.35 + R * 0.12, side * R * 0.07];
		const way = (t: number): V3 => bezier([0, 0, 0], inner, mixV(inner, h, 0.55), h, t);
		kit.stem(k, way);
		for (let q = 0; q < 5; q++) thread(f, [0, 0, 0], inner, mixV(inner, h, 0.55), h, 16, R * 0.05, { from: centre, to: hub, fade: [0.14, 0.26], white: [0.15, 0], seed: kit.rnd(hub, `c${q}`), sway: 1.5, node: hub, span: [0, 0.5] });
		const spot = (i: number, j: number): V3 => norm(tilt(d, reach * Math.sqrt(j + 1.2), GOLDEN * j + kit.rnd(hub, 'g') * TAU));
		members[k]!.forEach((i, j) => {
			const e = spot(i, j);
			kit.put(i, place(e));
			const over = (t: number): V3 => place(norm(mixV(d, e, t)));
			kit.twig(i, over);
			stroke(f, over, 7, { from: hub, to: i, fade: [0.24, 0.42], seed: kit.rnd(i, 's'), sway: 0.6, node: i, span: [0.5, 1] });
		});
		const edge = reach * Math.sqrt(members[k]!.length + 2.2);
		kit.accent(k, (t) => place(tilt(d, edge, TAU * t)));
	});
	// the folds: long meandering ridges, coloured by the region they cross
	const ridges = 17;
	for (const side of [-1, 1]) for (let q = 0; q < ridges; q++) {
		const b = -1.25 + (2.5 * (q + 0.5)) / ridges;
		const at = (t: number): V3 => {
			const a = Math.PI * (0.02 + 0.96 * t);
			const w = b + 0.11 * Math.sin(a * 13 + q * 2.1) + 0.07 * Math.sin(a * 23 + q * 4.7) + 0.05 * wander(t, q / ridges, 3);
			return [Math.cos(w) * Math.cos(a), Math.sin(w), Math.cos(w) * Math.sin(a)];
		};
		for (let s = 0; s < 14; s++) {
			const o = owner(at((s + 0.5) / 14), side);
			stroke(f, (t) => skin(at((s + t) / 14), side, 0.985), 6, { from: o, to: o, fade: [0.52, 0.52], seed: rand(`rg${q}${s}`), sway: 0.5, span: [0.45, 0.9] });
		}
	}
	// cerebellum and brain stem
	for (let q = 0; q < 11; q++) {
		const v = -1 + (2 * (q + 0.5)) / 11;
		const r = Math.sqrt(1 - v * v);
		stroke(out.decor, (t) => [-0.72 * R + Math.cos(TAU * t) * r * 0.26 * R, -0.5 * R + v * 0.17 * R, Math.sin(TAU * t) * r * 0.4 * R], 30, { from: centre, to: centre, fade: [0.2, 0.2], seed: q / 11, span: [0.6, 1] });
	}
	for (let q = 0; q < 12; q++) {
		const a = (TAU * q) / 12;
		stroke(out.decor, (t) => [-0.12 * R - 0.32 * R * t * t + Math.cos(a) * R * lerp(0.1, 0.055, t), -0.1 * R - 0.95 * R * t, Math.sin(a) * R * lerp(0.1, 0.055, t)], 14, { from: centre, to: centre, fade: [0.3, 0], seed: q / 12, sway: 1, span: [0.3, 0.8] });
	}
	kit.haze(90, R * 1.5);
}

/** A spider's web with dew on it: topics are sectors, notes the crossings of radial and catching threads. */
export function orbweb(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	out.axis = [0, 0, 1];
	const [r0, r1] = [0.2 * R, 1.22 * R];
	const sag = (r: number, a: number): number => -0.2 * R * (r / r1) ** 2 + 0.03 * R * Math.sin(a * 3 + 1) * (r / r1);
	const at = (r: number, a: number): V3 => [Math.sin(a) * r, Math.cos(a) * r, sag(r, a)];
	kit.nest(R * 0.1);
	const cut = shares(kit);
	const spokes = Math.max(26, order.length);
	const turns = 13;
	for (const k of order) {
		const hub = kit.hub(k);
		const [s0, s1] = cut.get(k)!;
		const [a0, a1] = [s0 * TAU, s1 * TAU];
		const wide = a1 - a0;
		const mid = (a0 + a1) / 2;
		const list = members[k]!;
		const count = Math.max(Math.round(wide / (TAU / spokes)), 1);
		// cells between the threads, from the hub ring outwards and inwards
		const cells: { p: V3; far: number }[] = [];
		// Keep the grid local to its sector. A change in angle only stretches the cells.
		const rows = Math.max(turns, Math.ceil(Math.sqrt(list.length)));
		const hubRow = rows * 0.52;
		const rh = lerp(r0, r1, hubRow / rows);
		for (let y = 0; y < rows; y++) {
			const r = lerp(r0, r1, (y + 0.5) / rows);
			// rounded up, so the web always has a cell of its own for every note
			const m = Math.max(Math.ceil((2 * r * (list.length + 2)) / ((r0 + r1) * rows)), 1);
			for (let x = 0; x < m; x++) {
				const a = a0 + (wide * (x + 0.5)) / m;
				cells.push({ p: at(r, a), far: Math.hypot(y + 0.5 - hubRow, x - (m - 1) / 2) });
			}
		}
		cells.sort((a, b) => a.far - b.far);
		const h = at(rh, mid);
		kit.put(hub, h);
		const taut = (a: number) => (t: number): V3 => at(lerp(R * 0.06, r1 * 1.05, t), a);
		kit.stem(k, (t) => at(rh * t, mid));
		stroke(f, taut(mid), 16, { from: centre, to: hub, fade: [0.75, 0.3], white: [0.35, 0], seed: kit.rnd(hub, 'm'), sway: 1.2 });
		for (let q = 0; q < count; q++) stroke(f, taut(a0 + (wide * q) / count), 12, { from: centre, to: hub, fade: [0.36, 0.24], seed: kit.rnd(hub, `q${q}`), sway: 1.2 });
		list.forEach((i, j) => {
			const e = (cells[(j + 1) % cells.length] ?? cells[0]!).p;
			const lift = Math.floor((j + 1) / cells.length) * 8;
			const p: V3 = [e[0], e[1], e[2] + lift];
			kit.put(i, p);
			const c = mul(mixV(h, p, 0.5), 0.94);
			const way = (t: number): V3 => bezier(h, c, c, p, t);
			kit.twig(i, way);
			stroke(f, way, 6, { from: hub, to: i, fade: [0.16, 0.22], seed: kit.rnd(i, 's'), node: i, span: [0.45, 1] });
		});
		// the catching spiral: hangs a little between two spokes
		const span = Math.max(Math.round(wide / (TAU / spokes)), 1);
		for (let y = 0; y < turns; y++) for (let q = 0; q < span; q++) {
			const [b0, b1] = [a0 + (wide * q) / span, a0 + (wide * (q + 1)) / span];
			const rad = (a: number): number => r0 + ((r1 - r0) * (y + a / TAU)) / turns;
			stroke(f, (t) => at(rad(lerp(b0, b1, t)) * (1 - 0.055 * Math.min(b1 - b0, 0.6) * 4 * t * (1 - t) * 3), lerp(b0, b1, t)), 5, { from: hub, to: hub, fade: [0.36, 0.36], seed: y / turns, sway: 0.8, span: [(y / turns) * 0.8, 1] });
		}
		kit.accent(k, (t) => at(r1 * 1.05, lerp(a0 + 0.01, a1 - 0.01, t)));
		stroke(f, (t) => at(r1 * 1.05, lerp(a0, a1, t)), Math.max(Math.round(wide * 12), 4), { from: hub, to: hub, fade: [0.5, 0.5], seed: 0.5, span: [0.8, 1] });
	}
	// threads that hold the web
	for (let q = 0; q < 9; q++) {
		const a = (TAU * (q + 0.5 * rand(`an${q}`))) / 9;
		stroke(out.decor, (t) => at(lerp(r1 * 1.05, R * 1.9, t), a + 0.06 * t), 8, { from: centre, to: centre, fade: [0.3, 0], seed: q / 9 });
	}
	kit.dust(140, (q) => at(lerp(r0, r1, Math.sqrt(rand(`dw${q}`))), TAU * rand(`da${q}`)));
}

/** A planetary system: every topic a planet with its notes as lights on the surface, some with rings. */
export function planets(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	out.axis = [0, 1, 0];
	const caps = (o: number): number => 4 + o * 3;
	const most = Math.max(...order.map((k) => kit.plan.slot[k]!)) + 1;
	let orbits = 0;
	for (let c = 0; c < most; orbits++) c += caps(orbits);
	const ball = (0.5 * R) / Math.sqrt(Math.max(n, 40)) * Math.min(1, 3.4 / orbits + 0.25);
	const incline = (o: number): V3 => norm([0.1 * Math.sin(o * 2.4), 1, 0.1 * Math.cos(o * 1.7)]);
	kit.nest(R * 0.13);
	order.forEach((k) => {
		const hub = kit.hub(k);
		const s = kit.plan.slot[k]!;
		let o = 0;
		let at = s;
		while (at >= caps(o)) at -= caps(o++);
		const radius = R * lerp(0.46, 1.35, orbits === 1 ? 0.45 : o / (orbits - 1));
		const start = (TAU * at) / caps(o) + o * 2.1 + 0.25 * (kit.rnd(hub, 'o') - 0.5);
		const [u, v] = frame(incline(o));
		const round = (a: number, r = radius): V3 => add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r));
		const c = round(start);
		const size = clamp(ball * Math.sqrt(members[k]!.length + 3), R * 0.05, R * 0.3);
		kit.put(hub, c);
		const pole = norm([kit.rnd(hub, 'px') - 0.5, 1.6, kit.rnd(hub, 'pz') - 0.5]);
		const [pu, pv] = frame(pole);
		const onBall = (y: number, a: number, k2 = 1): V3 => {
			const r = Math.sqrt(Math.max(1 - y * y, 0));
			return add(c, mul(add(mul(pole, y), add(mul(pu, Math.cos(a) * r), mul(pv, Math.sin(a) * r))), size * k2));
		};
		// out of the sun on a widening curve that ends on the planet's orbit
		const way = (t: number): V3 => round(start - 1.1 * (1 - t) ** 1.5, radius * t);
		kit.stem(k, way);
		for (let q = 0; q < 3; q++) stroke(f, (t) => add(way(t), [0, (q - 1) * R * 0.012 * Math.sin(Math.PI * t), 0]), 24, { from: centre, to: hub, fade: [0.22, 0.2], white: [0.1, 0], seed: kit.rnd(hub, `w${q}`), sway: 1.2, node: hub });
		// the orbit: brightest right behind the planet
		stroke(out.decor, (t) => round(start - (TAU / caps(o)) * 0.94 * t), Math.max(Math.round(90 / caps(o)), 8), { from: hub, to: hub, fade: [0.6, 0.05], seed: kit.rnd(hub, 'orb'), span: [0.2, 1] });
		const list = members[k]!;
		list.forEach((i, j) => {
			const y = 1 - (2 * (j + 0.5)) / Math.max(list.length, 6);
			const p = onBall(y, GOLDEN * j);
			kit.put(i, p);
			const way2 = (t: number): V3 => add(mixV(c, p, t), mul(cross(pole, sub(p, c)), 0.35 * Math.sin(Math.PI * t)));
			kit.twig(i, way2);
			stroke(f, way2, 5, { from: hub, to: i, fade: [0.3, 0.12], seed: kit.rnd(i, 's'), node: i, span: [0.6, 1] });
		});
		for (const y of [-0.72, -0.38, 0, 0.38, 0.72]) stroke(f, (t) => onBall(y, TAU * t), 26, { from: hub, to: hub, fade: [0.4, 0.4], seed: 0.5 + y / 3, span: [0.6, 1] });
		if (kit.rnd(hub, 'ring') < 0.4 && list.length > 3) for (let q = 0; q < 4; q++) stroke(out.decor, (t) => onBall(0, TAU * t, 1.5 + q * 0.13), 44, { from: hub, to: hub, fade: [0.5 - q * 0.08, 0.5 - q * 0.08], white: [0.15, 0.15], seed: q / 4, span: [0.7, 1] });
		kit.accent(k, (t) => onBall(0, TAU * t, 1.28));
	});
	// the corona of the sun
	for (let q = 0; q < 46; q++) {
		const d = openDir(q);
		stroke(out.decor, (t) => mul(d, R * lerp(0.15, 0.2 + 0.09 * rand(`co${q}`), t)), 3, { from: centre, to: centre, fade: [0.6, 0], white: [0.5, 0.2], seed: rand(`cs${q}`), sway: 1.5 });
	}
	kit.dust(260, (q) => {
		const a = TAU * rand(`ba${q}`);
		const r = R * lerp(1.42, 1.62, rand(`br${q}`));
		return [Math.cos(a) * r, (rand(`bh${q}`) - 0.5) * R * 0.06, Math.sin(a) * r];
	});
}

/** The moment after the blast: every topic a plume, notes at the ends of its streaks, shock fronts around it. */
export function supernova(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	out.axis = [0.2, 1, 0.1];
	kit.nest(R * 0.1);
	const reach = 1.55 / Math.sqrt(Math.max(n, 40));
	order.forEach((k) => {
		const hub = kit.hub(k);
		const d = norm(openDir(kit.plan.slot[k]!));
		const h = mul(d, R * 0.46);
		kit.put(hub, h);
		const [u, v] = frame(d);
		const way = (t: number): V3 => add(mul(h, t), mul(u, R * 0.03 * Math.sin(TAU * t)));
		kit.stem(k, way);
		for (let q = 0; q < 7; q++) {
			const a = (TAU * q) / 7;
			stroke(f, (t) => add(mul(h, t), mul(add(mul(u, Math.cos(a + 3 * t)), mul(v, Math.sin(a + 3 * t))), R * 0.05 * Math.sin(Math.PI * t))), 14, { from: centre, to: hub, fade: [0.45, 0.35], white: [0.45, 0], seed: kit.rnd(hub, `f${q}`), sway: 1, node: hub, span: [0, 0.4] });
		}
		const list = members[k]!;
		list.forEach((i, j) => {
			const e = tilt(d, reach * Math.sqrt(j + 1) * 1.05, GOLDEN * j);
			const far = R * (0.68 + 0.5 * Math.pow(kit.rnd(i, 'far'), 0.7));
			const p = mul(e, far);
			kit.put(i, p);
			const c1 = mul(d, R * 0.6);
			const c2 = mul(e, far * 0.82);
			const w = (t: number): V3 => bezier(h, c1, c2, p, t);
			kit.twig(i, w);
			stroke(f, w, 9, { from: hub, to: i, fade: [0.12, 0.42], seed: kit.rnd(i, 's'), node: i, span: [0.4, 0.8] });
			// the streak flies on past the note
			stroke(f, (t) => mul(e, far + R * (0.06 + 0.16 * kit.rnd(i, 'tail')) * t), 3, { from: i, to: i, fade: [0.5, 0], seed: kit.rnd(i, 't'), span: [0.8, 1] });
		});
		const rim = reach * Math.sqrt(list.length + 2) * 1.05;
		kit.accent(k, (t) => mul(tilt(d, rim, TAU * t), R * 1.05));
		// torn shell in front of the plume
		for (let q = 0; q < 4; q++) {
			const a = TAU * kit.rnd(hub, `sh${q}`);
			stroke(out.decor, (t) => mul(tilt(d, rim * (0.55 + 0.2 * q), a + 1.7 * t), R * (1.26 + 0.035 * q)), 16, { from: hub, to: hub, fade: [0, 0.34], seed: q / 4, sway: 2, span: [0.6, 1] });
		}
	});
	const ringAt = out.decor.count;
	for (const [r, a, g] of [[1.42, 0, 0.26], [1.45, 2.2, 0.18], [1.5, 4.1, 0.1]] as const) stroke(out.decor, (t) => [Math.cos(a + 5 * t) * r * R, 0.05 * R * Math.sin(3 * TAU * t), Math.sin(a + 5 * t) * r * R], 110, { from: centre, to: centre, fade: [0, g], white: [0.2, 0.2], seed: r - 1.5, span: [0.7, 1] });
	out.spin.push({ start: ringAt, count: out.decor.count - ringAt, axis: [0, 1, 0], speed: 0.12 });
	kit.dust(320, (q) => mul(openDir(q * 3 + 1), R * (0.5 + 1.1 * Math.sqrt(rand(`ej${q}`)))));
}

/** Northern lights: one long curtain in the night, topics follow each other along it, notes hang in its rays. */
export function aurora(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	out.axis = [0, 1, 0];
	const hem = (u: number, back = 0): V3 => {
		const x = (u - 0.5) * 2;
		return [x * 1.55 * R, R * (-0.52 + 0.12 * Math.sin(x * 3.1 + 0.6) + 0.05 * Math.sin(x * 9)) + back * 0.2 * R, R * (0.42 * Math.sin(x * 3.9 + 0.4) + 0.13 * Math.sin(x * 10.5)) - back * 0.42 * R];
	};
	const tall = (u: number): number => R * (0.98 + 0.18 * Math.sin(u * 17) + 0.12 * Math.sin(u * 41 + 1) + 0.06 * Math.sin(u * 97));
	const lean = (h: number): V3 => [h * 0.1, h, h * 0.05];
	const star: V3 = [0, -0.02 * R, 0.62 * R]; // hangs in front of the lights, in the middle of the picture
	kit.nest(R * 0.09);
	for (const i of [centre, ...members[0]!]) kit.put(i, add(kit.at(i), star));
	// the nest was drawn around the origin: move its threads along
	for (let q = 0; q < f.pos.length; q++) f.pos[q]! += star[q % 3]!;
	for (const i of members[0]!) {
		const e = kit.at(i);
		kit.twig(i, (t) => mixV(star, e, t));
	}
	const cut = shares(kit);
	for (const k of order) {
		const hub = kit.hub(k);
		const [a, b] = cut.get(k)!;
		const mid = (a + b) / 2;
		const list = members[k]!;
		const h = hem(mid);
		kit.put(hub, h);
		const low: V3 = [h[0] * 0.3, star[1] - R * 0.5, star[2] * 0.9];
		const way = (t: number): V3 => bezier(star, low, [h[0], h[1] - R * 0.22, h[2]], h, t);
		kit.stem(k, way);
		for (let q = 0; q < 3; q++) thread(f, star, low, [h[0], h[1] - R * 0.22, h[2]], h, 18, R * 0.035, { from: centre, to: hub, fade: [0.26, 0.24], white: [0.25, 0], seed: kit.rnd(hub, `s${q}`), sway: 2, node: hub, span: [0, 0.45] });
		// the bright hem, then the rays
		stroke(f, (t) => hem(lerp(a, b, t)), Math.max(Math.round((b - a) * 130), 3), { from: hub, to: hub, fade: [0.95, 0.95], white: [0.25, 0.25], seed: 0.5, sway: 1.5, span: [0.4, 0.6] });
		kit.accent(k, (t) => hem(lerp(a, b, t)));
		const rays = Math.max(Math.round((b - a) * 260), 4);
		for (let q = 0; q < rays; q++) {
			const u = lerp(a, b, (q + 0.5) / rays);
			const foot = hem(u);
			const top = lean(tall(u));
			stroke(f, (t) => add(foot, mul(top, t)), 5, { from: hub, to: hub, fade: [0.56, 0], seed: rand(`ry${k}${q}`), sway: 3, span: [0.5, 1] });
		}
		const behind = Math.max(Math.round((b - a) * 110), 2);
		for (let q = 0; q < behind; q++) {
			const u = lerp(a, b, (q + 0.5) / behind);
			const foot = hem(u, 1);
			stroke(out.decor, (t) => add(foot, mul(lean(tall(u + 0.3) * 0.8), t)), 4, { from: hub, to: hub, fade: [0.2, 0], seed: rand(`rb${k}${q}`), sway: 4, span: [0.6, 1] });
		}
		list.forEach((i, j) => {
			const u = lerp(a, b, 0.04 + 0.92 * frac(0.5 + (j + 1) * 0.6180339887));
			const foot = hem(u);
			const p = add(foot, mul(lean(tall(u)), 0.07 + 0.8 * frac(0.21 + (j + 1) * 0.7548776662) ** 1.35));
			kit.put(i, p);
			const w = (t: number): V3 => bezier(h, mixV(h, foot, 0.8), foot, p, t);
			kit.twig(i, w);
			stroke(f, w, 6, { from: hub, to: i, fade: [0.1, 0.3], seed: kit.rnd(i, 's'), sway: 1.5, node: i, span: [0.5, 1] });
		});
	}
	// a still lake under it
	for (let q = 0; q < 16; q++) {
		const w = R * (0.5 + 1.2 * rand(`lk${q}`));
		const x = (rand(`lx${q}`) - 0.5) * 1.6 * R;
		const z = R * (0.9 - 1.5 * rand(`lz${q}`));
		stroke(out.decor, (t) => [x + (t - 0.5) * w, -0.98 * R, z], 10, { from: centre, to: centre, fade: [0, 0.16], seed: q / 16, sway: 1 });
	}
	kit.dust(170, (q) => [(rand(`ax${q}`) - 0.5) * 3.8 * R, R * (-0.5 + 1.7 * rand(`ay${q}`)), -R * (0.6 + rand(`az${q}`))]);
}

/** A double helix: topics follow each other along the axis, notes are the pairs between the two strands. */
export function helix(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	const axis = norm([1, 0.3, 0]);
	out.axis = axis;
	const [u, v] = frame(axis);
	const half = 1.7 * R;
	const wide = 0.36 * R;
	const turns = 3.2;
	const gap = 0.13 * R;
	const x = (s: number): number => (s - 0.5) * 2 * (half - gap) + Math.sign(s - 0.5 || 1) * gap;
	const at = (along: number, side: number): V3 => {
		const a = (along / half) * Math.PI * turns;
		return add(mul(axis, along), mul(add(mul(u, Math.cos(a)), mul(v, Math.sin(a))), wide * side));
	};
	kit.nest(R * 0.09);
	const cut = shares(kit);
	for (const k of order) {
		const hub = kit.hub(k);
		const [s0, s1] = cut.get(k)!;
		const list = members[k]!;
		const mid = x((s0 + s1) / 2);
		const top = at(mid, 1.32);
		kit.put(hub, top);
		const way = (t: number): V3 => bezier([0, 0, 0], mul(axis, mid * 0.35), at(mid * 0.9, 0.1), top, t);
		kit.stem(k, way);
		for (let q = 0; q < 2; q++) thread(f, [0, 0, 0], mul(axis, mid * 0.35), at(mid * 0.9, 0.1), top, 18, R * 0.025, { from: centre, to: hub, fade: [0.2, 0.22], white: [0.2, 0], seed: kit.rnd(hub, `s${q}`), sway: 1.5, node: hub, span: [0, 0.5] });
		// strands: three close lines each, coloured by the topic they pass
		for (const side of [1, -1]) for (const o of [-0.05, 0, 0.05]) stroke(f, (t) => at(x(lerp(s0, s1, t)) + o * wide, side * (1 + o)), Math.max(Math.round((s1 - s0) * 200), 4), { from: hub, to: hub, fade: [0.55, 0.55], white: [0.12, 0.12], seed: 0.5 + o, sway: 0.8, span: [0.4, 0.6] });
		kit.accent(k, (t) => at(x(lerp(s0, s1, t)), 1.05));
		const per = clamp(Math.ceil(n / 130), 2, 8);
		const rungs = Math.max(Math.ceil(list.length / per), 1);
		list.forEach((i, j) => {
			const rung = Math.floor(j / per);
			const along = x(lerp(s0, s1, (rung + 0.5) / rungs));
			const slot = j % per;
			// outer places first, then towards the middle of the pair
			const side = (slot & 1 ? -1 : 1) * (1 - Math.floor(slot / 2) * (1.7 / per));
			const p = at(along, side);
			kit.put(i, p);
			const way2 = (t: number): V3 => (t < 0.5 ? mixV(top, at(lerp(mid, along, 0.7), 1), t * 2) : mixV(at(lerp(mid, along, 0.7), 1), p, t * 2 - 1));
			kit.twig(i, way2);
		});
		for (let r = 0; r < rungs; r++) {
			const along = x(lerp(s0, s1, (r + 0.5) / rungs));
			stroke(f, (t) => at(along, lerp(-1, 1, t)), 6, { from: hub, to: list[r * per] ?? hub, fade: [0.48, 0.48], seed: r / rungs, span: [0.5, 1] });
		}
	}
	for (const e of [-1, 1]) for (const side of [-1, 1]) stroke(out.decor, (t) => at(e * (half + 0.55 * R * t), side * (1 - 0.7 * t)), 26, { from: centre, to: centre, fade: [0.4, 0], seed: 0.3, sway: 2 });
	kit.dust(150, (q) => add(mul(axis, (rand(`hx${q}`) - 0.5) * 3.8 * R), mul(openDir(q), R * (0.45 + 0.6 * rand(`hr${q}`)))));
}

/** The tree of life: every topic one fibre from the root through the trunk into its own bough. */
export function tree(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	out.axis = [0, 1, 0];
	kit.nest(R * 0.08);
	const leaf = (0.62 * R) / Math.cbrt(Math.max(n, 60));
	order.forEach((k) => {
		const hub = kit.hub(k);
		const d = openDir(kit.plan.slot[k]! + 1, 0.12);
		const list = members[k]!;
		const h: V3 = [d[0] * R * 1.02, R * (0.16 + 0.82 * d[1]), d[2] * R * 1.02];
		kit.put(hub, h);
		const c1: V3 = [h[0] * 0.08, R * 0.34, h[2] * 0.08];
		const c2: V3 = [h[0] * 0.72, h[1] * 0.72, h[2] * 0.72];
		kit.stem(k, (t) => bezier([0, 0, 0], c1, c2, h, t));
		const weight = clamp(Math.round(3 + Math.sqrt(list.length)), 4, 12);
		for (let q = 0; q < weight; q++) {
			const s = kit.rnd(hub, `b${q}`);
			thread(f, [0, 0, 0], c1, c2, h, 20, R * 0.045, { from: hub, to: hub, fade: [0.34, 0.42], white: [0.12, 0], seed: s, sway: 1.6, node: hub, span: [0.25, 0.6] });
			// the same fibre below: down the trunk, out into the root
			const a = Math.atan2(h[2], h[0]) + (s - 0.5) * 0.7;
			const w = R * (0.035 + 0.035 * s);
			const foot: V3 = [Math.cos(a) * R * (0.42 + 0.4 * s), -R * (0.98 + 0.12 * kit.rnd(hub, `d${q}`)), Math.sin(a) * R * (0.42 + 0.4 * s)];
			stroke(f, (t) => {
				const p = bezier([0, 0, 0], [Math.cos(a) * w, -R * 0.4, Math.sin(a) * w], [Math.cos(a) * w * 1.6, -R * 0.94, Math.sin(a) * w * 1.6], foot, t);
				const turn = a + t * 2.2;
				return add(p, [Math.cos(turn) * w * 0.6 * Math.sin(Math.PI * t), 0, Math.sin(turn) * w * 0.6 * Math.sin(Math.PI * t)]);
			}, 20, { from: hub, to: hub, fade: [0.34, 0.06], white: [0.12, 0], seed: s, sway: 0.4, span: [0.25, 0] });
		}
		const out1 = norm([h[0], h[1] * 0.6, h[2]]);
		list.forEach((i, j) => {
			// a flattened crown of leaves around the end of the bough
			const e = openDir(j + 1);
			const r = leaf * Math.cbrt(j + 2);
			const p = add(h, [e[0] * r * 1.25 + out1[0] * r * 0.3, e[1] * r * 0.72 + r * 0.2, e[2] * r * 1.25 + out1[2] * r * 0.3]);
			kit.put(i, p);
			const b = add(h, mul(out1, r * 0.35));
			const c: V3 = [lerp(h[0], p[0], 0.7), Math.max(h[1], p[1]) + r * 0.22, lerp(h[2], p[2], 0.7)];
			const w = (t: number): V3 => bezier(h, b, c, p, t);
			kit.twig(i, w);
			thread(f, h, b, c, p, 7, r * 0.04, { from: hub, to: i, fade: [0.44, 0.44], seed: kit.rnd(i, 's'), sway: 1.8, node: i, span: [0.6, 1] });
		});
		const rim = leaf * Math.cbrt(list.length + 3) * 1.3;
		kit.accent(k, (t) => add(h, [Math.cos(TAU * t) * rim, 0, Math.sin(TAU * t) * rim]));
	});
	for (let q = 0; q < 5; q++) stroke(out.decor, (t) => [Math.cos(TAU * t) * R * (0.5 + q * 0.2), -1.08 * R, Math.sin(TAU * t) * R * (0.5 + q * 0.2)], 60, { from: centre, to: centre, fade: [0.2 - q * 0.035, 0.2 - q * 0.035], seed: q / 5, sway: 0.5 });
	kit.dust(150, (q) => {
		const a = TAU * rand(`tl${q}`);
		const r = R * 1.5 * Math.sqrt(rand(`tr${q}`));
		return [Math.cos(a) * r, R * (-1.05 + 2.3 * rand(`ty${q}`)), Math.sin(a) * r];
	});
}

/** A jellyfish in deep water: topics are its tentacles, notes the lights along them. */
export function jelly(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	out.axis = [0, 1, 0];
	const top = 0.86 * R;
	const wide = 0.8 * R;
	/** Bell: u = 0 at the crown, 1 at the rim, which curls in a little. */
	const bell = (u: number, a: number, k = 1): V3 => {
		const phi = u * 1.72;
		const r = Math.sin(phi) * wide * k * (1 + 0.03 * Math.sin(a * 8) * u * u);
		return [Math.cos(a) * r, top - (1 - Math.cos(phi)) * 0.62 * R * k + 0.02 * R * Math.sin(a * 8) * u, Math.sin(a) * r];
	};
	kit.nest(R * 0.11);
	const angle = new Map<number, number>();
	order.forEach((k) => angle.set(k, frac(kit.plan.slot[k]! * 0.6180339887) * TAU));
	const near = (a: number): number => {
		let best = centre;
		let d = 9;
		for (const [k, b] of angle) {
			const e = Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);
			if (e < d) [d, best] = [e, kit.hub(k)];
		}
		return best;
	};
	order.forEach((k) => {
		const hub = kit.hub(k);
		const s = kit.plan.slot[k]!;
		const a = angle.get(k)!;
		const list = members[k]!;
		const inset = s < 12 ? 1 : 0.55 + 0.45 * frac(s * 0.7548776662);
		const h = bell(1, a, 1);
		const root: V3 = [h[0] * inset, h[1] + (1 - inset) * 0.16 * R, h[2] * inset];
		kit.put(hub, root);
		const c1: V3 = [root[0] * 0.15, top * 0.8, root[2] * 0.15];
		const c2: V3 = [root[0] * 0.95, top * 0.8, root[2] * 0.95];
		kit.stem(k, (t) => bezier([0, 0, 0], c1, c2, root, t));
		for (let q = 0; q < 3; q++) thread(f, [0, 0, 0], c1, c2, root, 18, R * 0.03, { from: centre, to: hub, fade: [0.2, 0.22], white: [0.15, 0], seed: kit.rnd(hub, `s${q}`), sway: 2, node: hub, span: [0, 0.4] });
		const length = R * clamp(0.55 + (2.1 * Math.sqrt(list.length)) / Math.sqrt(Math.max(n, 60)), 0.6, 1.75);
		const phase = kit.rnd(hub, 'ph') * TAU;
		const drift = R * 0.13;
		const arm = (t: number): V3 => {
			const w = t * t * drift;
			const pull = 1 - 0.22 * Math.sin(Math.PI * Math.min(t * 1.2, 1));
			return [root[0] * pull + Math.sin(t * 6.5 + phase) * w + Math.cos(a) * w * 0.8, root[1] - length * t, root[2] * pull + Math.cos(t * 5.3 + phase) * w + Math.sin(a) * w * 0.8];
		};
		const body = R * 0.05;
		for (let q = 0; q < 4; q++) {
			const o = (TAU * q) / 4;
			stroke(f, (t) => add(arm(t * 1.12), [Math.cos(o + t * 9) * body * 0.5 * (1 - t * 0.6), 0, Math.sin(o + t * 9) * body * 0.5 * (1 - t * 0.6)]), 34, { from: hub, to: hub, fade: [0.6, 0.04], white: [0.15, 0], seed: kit.rnd(hub, `a${q}`), sway: 5, span: [0.4, 1] });
		}
		list.forEach((i, j) => {
			// spiral around the arm, wider in the middle; new notes at the free end
			const t = (j + 0.7) / (list.length + 0.7);
			const o = j * GOLDEN + phase;
			const r = body * (0.8 + 1.1 * Math.sin(Math.PI * t)) * (0.75 + 0.5 * kit.rnd(i, 'r'));
			const c = arm(t);
			const p = add(c, [Math.cos(o) * r, 0, Math.sin(o) * r]);
			kit.put(i, p);
			kit.twig(i, (x) => (x < 0.8 ? arm((t * x) / 0.8) : mixV(c, p, (x - 0.8) / 0.2)));
			stroke(f, (x) => mixV(c, p, x), 2, { from: hub, to: i, fade: [0.5, 0.3], seed: kit.rnd(i, 's'), sway: 2, node: i, span: [0.6, 1] });
		});
		kit.accent(k, (t) => arm(t));
	});
	// the bell: ribs and rings of light in the colours of the tentacles below
	const ribs = 64;
	for (let q = 0; q < ribs; q++) {
		const a = (TAU * q) / ribs;
		stroke(f, (t) => bell(t, a), 18, { from: near(a), to: near(a), fade: [0.12, 0.42], white: [0.25, 0], seed: q / ribs, sway: 2.5, span: [0.1, 0.5] });
	}
	for (const [u, g] of [[0.3, 0.2], [0.52, 0.24], [0.74, 0.3], [0.94, 0.55], [1, 0.8]] as const) for (let s = 0; s < 32; s++) {
		const o = near((TAU * (s + 0.5)) / 32);
		stroke(f, (t) => bell(u, (TAU * (s + t)) / 32), 3, { from: o, to: o, fade: [g, g], seed: u, sway: 2.5, span: [0.3, 0.6] });
	}
	// frilled arms under the heart
	for (let q = 0; q < 10; q++) {
		const a = (TAU * q) / 10;
		stroke(out.decor, (t) => [Math.cos(a + 1.4 * t) * R * (0.07 + 0.1 * t) + Math.sin(t * 34 + q) * R * 0.02, -R * 0.95 * t, Math.sin(a + 1.4 * t) * R * (0.07 + 0.1 * t) + Math.cos(t * 31 + q) * R * 0.02], 44, { from: centre, to: centre, fade: [0.36, 0], white: [0.2, 0], seed: q / 10, sway: 5, span: [0.2, 0.9] });
	}
	kit.dust(170, (q) => [(rand(`jx${q}`) - 0.5) * 3 * R, (rand(`jy${q}`) - 0.6) * 2.8 * R, (rand(`jz${q}`) - 0.5) * 3 * R]);
}
