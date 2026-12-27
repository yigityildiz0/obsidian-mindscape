import { rand } from '../../data/seed';
import { bezier, frame, GOLDEN, TAU, add, cross, len, lerp, mixV, mul, norm, stroke, thread, wander, type Kit, type V3 } from './kit';

export function core(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	// broken rings around a core, each with its own tilt; every main note owns an arc
	kit.nest(R * 0.14);
	const rings = [0.36, 0.55, 0.76, 1].map((r, j) => {
		const tilt = [0.42, -0.3, 0.2, -0.12][j]!;
		const turn = [0.4, 2.2, 4.1, 5.6][j]!;
		const axis = norm([Math.sin(tilt) * Math.cos(turn), Math.sin(tilt) * Math.sin(turn), Math.cos(tilt)]);
		const [u, v] = frame(axis);
		return { r: r * R, axis, u, v, used: 0.3 * j };
	});
	const on = (g: (typeof rings)[number], a: number, r: number, h = 0): V3 => add(add(mul(g.u, Math.cos(a) * r), mul(g.v, Math.sin(a) * r)), mul(g.axis, h));
	const need = order.map((k) => (Math.ceil((members[k]!.length + 1) / 3) + 2) * 11);
	// each main note takes the ring with the most room at its turn: a newcomer never sends an earlier one elsewhere
	const load = rings.map(() => 0);
	const ringOf = order.map(() => 0);
	for (const k of kit.bySlot) {
		const x = order.indexOf(k);
		let j = 0;
		for (let y = 1; y < rings.length; y++) if ((load[y]! + need[x]!) / rings[y]!.r < (load[j]! + need[x]!) / rings[j]!.r) j = y;
		load[j]! += need[x]!;
		ringOf[x] = j;
	}
	const count = rings.map((_, j) => ringOf.filter((x) => x === j).length);
	const squeeze = Math.min(1.5, ...rings.map((g, j) => (load[j]! > 0 ? (g.r * (TAU * 0.94 - 0.1 * count[j]!)) / load[j]! : 1.5)));
	order.forEach((k, x) => {
		const g = rings[ringOf[x]!]!;
		const w = Math.max((need[x]! * squeeze) / g.r, 0.06);
		const a0 = g.used;
		g.used += w + 0.1;
		const hub = kit.hub(k);
		kit.put(hub, on(g, a0 + w * 0.5, g.r));
		const list = members[k]!;
		const cols = Math.ceil(list.length / 3);
		list.forEach((i, m) => {
			const col = Math.floor(m / 3);
			const lane = (m % 3) - 1;
			const side = col % 2 ? 1 : -1;
			const a = a0 + w * 0.5 + (side * (Math.floor(col / 2) + 0.8) * w * 0.94) / Math.max(cols, 1);
			kit.put(i, on(g, a, g.r + lane * 9.5 + (kit.rnd(i, 'r') - 0.5) * 4, (kit.rnd(i, 'h') - 0.5) * 11));
		});
		// the arc itself: several close tracks, brighter at the main note
		for (let q = 0; q < 9; q++) {
			const s = kit.rnd(hub, `q${q}`);
			const r = g.r + (q - 4) * 3.4;
			const from = a0 + w * (0.02 + 0.1 * s);
			const to = a0 + w * (0.98 - 0.12 * kit.rnd(hub, `p${q}`));
			stroke(f, (t) => on(g, lerp(from, to, t), r + wander(t, s, 1) * 1.3, wander(t, s, 2) * 2.5), Math.max(Math.round(w * 26), 10), { from: hub, to: hub, fade: [0.36, 0.36], white: [0.08, 0.08], seed: s, sway: 0.6 });
		}
		// one bent spoke from the core
		const h = kit.at(hub);
		for (let q = 0; q < 3; q++) {
			const s = kit.rnd(hub, `c${q}`);
			thread(f, [0, 0, 0], add(mul(h, 0.3), mul(g.axis, (s - 0.5) * 60)), on(g, a0 + w * 0.5 - 0.5 - q * 0.1, g.r * 0.92), h, 20, 5, { from: centre, to: hub, fade: [0.14, 0.3], white: [0.1, 0], seed: s, sway: 1.2 });
		}
		kit.stem(k, (t) => bezier([0, 0, 0], mul(h, 0.3), on(g, a0 + w * 0.5 - 0.55, g.r * 0.92), h, t));
		kit.accent(k, (t) => on(g, a0 + w * t, g.r));
		for (const i of list) {
			const e = kit.at(i);
			const flat = Math.atan2(e[0] * g.v[0] + e[1] * g.v[1] + e[2] * g.v[2], e[0] * g.u[0] + e[1] * g.u[1] + e[2] * g.u[2]);
			const turn = ((flat - (a0 + w * 0.5) + TAU * 5.5) % TAU) - Math.PI;
			kit.twig(i, (t) => mixV(on(g, a0 + w * 0.5 + turn * t, g.r), e, t * t * t));
		}
	});
	out.axis = [0, 0, 1];
	// scenery: thin full circles, ticks and loose arcs that turn slowly against each other
	const d = out.decor;
	rings.forEach((g, j) => {
		const start = d.count;
		const refs = order.map((k) => kit.hub(k));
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
	kit.haze(700, R * 1.25);
}

export function nerve(kit: Kit): void {
	const { R, members, order, f, out } = kit;
	// light runs from the core into the main notes and frays into finer and finer threads
	kit.nest(R * 0.12);
	for (const k of order) {
		const hub = kit.hub(k);
		const dir = kit.dir(k);
		const [u, v] = frame(dir);
		const list = members[k]!;
		const far = R * (0.46 + 0.34 * kit.rnd(hub, 'r'));
		kit.put(hub, mul(dir, far));
		const h = kit.at(hub);
		const bend = add(mul(u, (kit.rnd(hub, 'bu') - 0.5) * R * 0.5), mul(v, (kit.rnd(hub, 'bv') - 0.5) * R * 0.5));
		const strands = 7 + Math.round(Math.sqrt(list.length) * 2.4);
		for (let q = 0; q < strands; q++) {
			const s = kit.rnd(hub, `n${q}`);
			const spread = add(mul(u, (kit.rnd(hub, `u${q}`) - 0.5) * 46), mul(v, (kit.rnd(hub, `v${q}`) - 0.5) * 46));
			thread(f, [0, 0, 0], add(mul(dir, far * 0.3), add(mul(bend, 0.55), spread)), add(mul(dir, far * 0.72), add(mul(bend, 0.4), mul(spread, 0.8))), h, 24, 7, { from: hub, to: hub, fade: [0.05, 0.3], white: [0.12, 0], seed: s, sway: 3, span: [0, 0.5] });
		}
		kit.stem(k, (t) => bezier([0, 0, 0], add(mul(dir, far * 0.3), mul(bend, 0.55)), add(mul(dir, far * 0.72), mul(bend, 0.4)), h, t));
		const open = 0.75 + 0.014 * list.length;
		list.forEach((i, m) => {
			const a = GOLDEN * m + kit.rnd(hub, 'a') * TAU;
			const wide = Math.sqrt((m + 0.5) / list.length) * open;
			const ray = norm(add(dir, add(mul(u, Math.cos(a) * wide), mul(v, Math.sin(a) * wide))));
			const reach = R * (0.17 + 0.36 * kit.rnd(i, 'l'));
			kit.put(i, add(h, mul(ray, reach)));
			for (let q = 0; q < 2; q++) thread(f, h, add(h, mul(norm(add(dir, mul(ray, 0.6))), reach * 0.4)), add(h, mul(ray, reach * (0.7 + 0.1 * q))), kit.at(i), 14, 5, { from: hub, to: i, fade: [0.34, 0.24], white: [0.1, 0], seed: kit.rnd(i, `s${q}`), sway: 2.2, node: i, span: [0.5, 0.85] });
			const e = kit.at(i);
			kit.twig(i, (t) => bezier(h, add(h, mul(norm(add(dir, mul(ray, 0.6))), reach * 0.4)), add(h, mul(ray, reach * 0.75)), e, t));
		});
		// the crown of the bundle, as one line around it
		kit.accent(k, (t) => add(h, add(mul(dir, R * 0.2), add(mul(u, Math.cos(t * TAU) * R * 0.17), mul(v, Math.sin(t * TAU) * R * 0.17)))));
		// loose ends: threads that run out into the dark
		for (let q = 0; q < 16 + list.length * 0.7; q++) {
			const a = kit.rnd(hub, `ea${q}`) * TAU;
			const wide = 0.25 + 1.1 * kit.rnd(hub, `ew${q}`);
			const ray = norm(add(dir, add(mul(u, Math.cos(a) * wide), mul(v, Math.sin(a) * wide))));
			const reach = R * (0.35 + 0.5 * kit.rnd(hub, `el${q}`));
			thread(out.decor, h, add(h, mul(dir, reach * 0.3)), add(h, mul(ray, reach * 0.6)), add(h, mul(ray, reach)), 16, 13, { from: hub, to: hub, fade: [0.22, 0], seed: kit.rnd(hub, `es${q}`), sway: 4, span: [0.5, 1] });
		}
	}
	kit.haze(420, R * 1.35);
}

export function timeline(kit: Kit): void {
	const { R, centre, members, order, f, out, plan } = kit;
	// one body of light lies across the view; topics split off it, bend away and split again
	const L = R * 1.45;
	const body = (x: number): V3 => [x, Math.sin(x / (R * 0.46)) * R * 0.13 + Math.sin(x / (R * 0.19) + 1) * R * 0.03, Math.cos(x / (R * 0.5)) * R * 0.1 - R * 0.1];
	kit.put(centre, body(0));
	members[0]!.forEach((i, j) => kit.put(i, add(body((j % 2 ? -1 : 1) * Math.ceil((j + 1) / 2) * Math.min(13, (L * 1.6) / members[0]!.length)), [0, (kit.rnd(i, 'y') - 0.5) * 30, (kit.rnd(i, 'z') - 0.5) * 34])));
	for (const i of members[0]!) {
		const e = kit.at(i);
		kit.twig(i, (t) => mixV(body(e[0] * t), e, t * t));
	}
	const near = (x: number): number => kit.hub(order[Math.min(Math.max(Math.floor(((x / L + 1) / 2) * order.length), 0), order.length - 1)]!);
	for (let q = 0; q < 46; q++) {
		const s = kit.rnd(centre, `t${q}`);
		const off = Math.pow(kit.rnd(centre, `o${q}`), 1.6) * R * 0.085;
		const ph = s * TAU;
		const pieces = 7;
		for (let p = 0; p < pieces; p++) {
			const [x0, x1] = [lerp(-L * 1.12, L * 1.12, p / pieces), lerp(-L * 1.12, L * 1.12, (p + 1) / pieces)];
			const edge = (x: number): number => 1 - Math.pow(Math.min(Math.abs(x) / (L * 1.12), 1), 3);
			stroke(f, (t) => {
				const x = lerp(x0, x1, t);
				const a = ph + x / (R * 0.32) + wander(x / R, s, 3);
				return add(body(x), [0, Math.cos(a) * off + wander((x / R) * 1.6, s, 1) * 5, Math.sin(a) * off + wander((x / R) * 1.6, s, 2) * 5]);
			}, 14, { from: near(x0), to: near(x1), fade: [0.2 * edge(x0), 0.2 * edge(x1)], white: [0.16, 0.16], seed: s, sway: 1.5, span: [p / pieces, (p + 1) / pieces] });
		}
	}
	// topics leave the body at their own angle and split again: a stem, then limbs, then twigs to the notes
	order.forEach((k, j) => {
		const hub = kit.hub(k);
		const list = members[k]!;
		const x0 = lerp(-L * 0.9, L * 0.82, (j + 0.5 + (kit.rnd(hub, 'x0') - 0.5) * 0.9) / order.length);
		const side = (plan.slot[k]! % 2 ? -1 : 1) * (kit.rnd(hub, 'flip') < 0.12 ? -1 : 1);
		const around = (kit.rnd(hub, 'swing') - 0.5) * 2.1;
		const lift = norm([0, side * Math.cos(around), Math.sin(around)]);
		const run = (kit.rnd(hub, 'run') < 0.3 ? -1 : 1) * (0.35 + 1.1 * kit.rnd(hub, 'lean')) * (x0 > L * 0.6 ? 0.6 : 1);
		const dir = norm([run, lift[1], lift[2]]);
		const start = body(x0);
		const stem = R * (0.2 + 0.24 * kit.rnd(hub, 'stem') + 0.012 * Math.sqrt(list.length));
		const crook = mul(norm(cross(dir, [kit.rnd(hub, 'c1') - 0.5, 0.3, kit.rnd(hub, 'c2') - 0.5])), stem * (kit.rnd(hub, 'c3') - 0.5) * 0.9);
		const end = add(start, mul(dir, stem));
		kit.put(hub, end);
		const back = Math.sign(run) * R;
		const strands = 6 + Math.round(Math.sqrt(list.length) * 1.8);
		for (let q = 0; q < strands; q++) {
			const s = kit.rnd(hub, `b${q}`);
			const root = body(x0 - back * (0.2 + 0.3 * s));
			const loose = 3 + 6 * kit.rnd(hub, `bw${q}`);
			thread(f, root, body(x0 - back * 0.04), add(mixV(start, end, 0.45), crook), end, 24, loose, { from: near(x0), to: hub, fade: [0.02, 0.34], white: [0.14, 0], seed: s, sway: 1.6, span: [0.3, 0.6] });
		}
		const from0 = Math.sign(x0) * Math.min(Math.abs(x0), L);
		kit.stem(k, (t) => {
			const s = t / 0.62;
			if (s < 1) return body(from0 * s * (1 - 0.12 * s));
			const e = (s - 1) / (1 / 0.62 - 1);
			return bezier(body(from0 * 0.88), body(from0 * 0.97), add(mixV(start, end, 0.45), crook), end, e);
		}, 30);
		kit.accent(k, (t) => mixV(start, end, t));
		const limbs = Math.min(1 + Math.floor(Math.sqrt(list.length) / 1.7), 5);
		const [u, v] = frame(dir);
		for (let b = 0; b < limbs; b++) {
			const own = list.filter((_, m) => m % limbs === b);
			const a = (b / limbs) * TAU + kit.rnd(hub, 'la') * TAU;
			const open = limbs === 1 ? 0.15 : 0.45 + 0.5 * kit.rnd(hub, `lo${b}`);
			const ray = norm(add(dir, add(mul(u, Math.cos(a) * open), mul(v, Math.sin(a) * open))));
			const reach = R * (0.16 + 0.05 * Math.sqrt(own.length) + 0.14 * kit.rnd(hub, `ll${b}`));
			const tip = add(add(end, mul(ray, reach)), mul(lift, reach * 0.35 * kit.rnd(hub, `lt${b}`)));
			const c1 = add(end, mul(dir, reach * 0.4));
			const c2 = add(end, mul(ray, reach * 0.7));
			const limb = (t: number): V3 => bezier(end, c1, c2, tip, t);
			for (let q = 0; q < 4; q++) thread(f, end, c1, c2, tip, 16, 3 + 2.5 * q, { from: hub, to: hub, fade: [0.34, 0.12], white: [0.05, 0], seed: kit.rnd(hub, `l${b}${q}`), sway: 1.4, span: [0.6, 0.85] });
			const [lu, lv] = frame(ray);
			own.forEach((i, m) => {
				const t = 0.18 + 0.82 * ((m + 0.8) / (own.length + 0.3));
				const w = kit.rnd(i, 'fa') * TAU;
				const fork = R * (0.035 + 0.12 * kit.rnd(i, 'f')) * (1.15 - 0.45 * t);
				const from = limb(Math.max(t - 0.22, 0));
				const away = add(mul(lu, Math.cos(w) * fork), mul(lv, Math.sin(w) * fork));
				kit.put(i, add(limb(t), add(away, mul(ray, fork * 0.5))));
				thread(f, from, limb(t), add(limb(t), mul(away, 0.4)), kit.at(i), 9, 3, { from: hub, to: i, fade: [0.36, 0.2], seed: kit.rnd(i, 's'), sway: 1.2, node: i, span: [0.7, 0.96] });
				const e = kit.at(i);
				kit.twig(i, (q) => (q < 0.7 ? limb((q / 0.7) * Math.max(t - 0.1, 0.02)) : mixV(limb(Math.max(t - 0.1, 0.02)), e, (q - 0.7) / 0.3)));
				// hair-thin ends that run on past the note
				for (let q = 0; q < 2; q++) {
					const past = add(kit.at(i), add(mul(ray, fork * (0.5 + kit.rnd(i, `g${q}`))), mul([kit.rnd(i, `gx${q}`) - 0.5, kit.rnd(i, `gy${q}`) - 0.5, kit.rnd(i, `gz${q}`) - 0.5], fork * 1.5)));
					thread(out.decor, kit.at(i), mixV(kit.at(i), past, 0.35), mixV(kit.at(i), past, 0.7), past, 7, 4, { from: i, to: i, fade: [0.24, 0], seed: kit.rnd(i, `h${q}`), sway: 1.5, span: [0.9, 1] });
				}
			});
		}
	});
	kit.dust(520, (q) => add(body((rand(`tx${q}`) * 2 - 1) * L * 1.1), mul(norm([0, rand(`ty${q}`) - 0.5, rand(`tz${q}`) - 0.5]), R * 0.62 * Math.pow(rand(`tw${q}`), 2))));
}

export function wave(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	// a sheet of dots under slow swell; each topic is a sector, the centre is its still point
	const cell = 27;
	const swell = (x: number, z: number): number => {
		const r = Math.hypot(x, z) / R;
		return R * (0.17 * Math.sin((x / R) * 3.1 + 0.6) * Math.cos((z / R) * 2.3) + 0.09 * Math.sin((x * 0.7 + z) / (R * 0.19)) * r) * Math.min(r * 1.6, 1);
	};
	const cells: { x: number; z: number; r: number; free: boolean }[] = [];
	const span = Math.ceil(Math.sqrt(n) * 0.75) + 3;
	for (let q = -span; q <= span; q++) for (let w = -span; w <= span; w++) {
		const x = (q + (w & 1) * 0.5) * cell;
		const z = w * cell * 0.866;
		cells.push({ x, z, r: Math.hypot(x, z), free: true });
	}
	cells.sort((a, b) => a.r - b.r);
	const used = cells.slice(0, Math.ceil(n * 1.04) + 1);
	const rim = Math.max(used[used.length - 1]!.r, cell);
	/** The free place nearest to where a note would like to be. */
	const settle = (i: number, x: number, z: number): void => {
		let best = used[0]!;
		let bd = Infinity;
		for (const c of used) {
			if (!c.free) continue;
			const d = (c.x - x) ** 2 + (c.z - z) ** 2;
			if (d < bd) [bd, best] = [d, c];
		}
		best.free = false;
		kit.put(i, [best.x, swell(best.x, best.z), best.z]);
	};
	[centre, ...members[0]!].forEach((i, j) => settle(i, Math.cos(GOLDEN * j) * Math.sqrt(j) * cell * 0.6, Math.sin(GOLDEN * j) * Math.sqrt(j) * cell * 0.6));
	const inner = Math.sqrt((members[0]!.length + 1) / n) * rim;
	const outside = Math.max(n - members[0]!.length - 1, 1);
	let cursor = 0;
	for (const k of order) {
		const hub = kit.hub(k);
		const list = members[k]!;
		const [a0, a1] = [cursor / outside, (cursor + list.length + 1) / outside].map((x) => x * TAU - Math.PI) as [number, number];
		cursor += list.length + 1;
		// the main note takes the middle of its sector, the others fill the sector evenly from there
		const mid = (a0 + a1) / 2;
		const mr = Math.sqrt((inner * inner + rim * rim) / 2);
		const [mx, mz] = [Math.cos(mid) * mr, Math.sin(mid) * mr];
		settle(hub, mx, mz);
		list.forEach((i, m) => {
			const a = lerp(a0, a1, (0.5 + (m + 1) * 0.618034) % 1);
			const r = Math.sqrt(lerp(inner * inner, rim * rim, (0.5 + (m + 1) * 0.754878) % 1));
			settle(i, Math.cos(a) * r, Math.sin(a) * r);
		});
		const surf = (a: V3, b: V3, lift: number) => (t: number): V3 => {
			const x = lerp(a[0], b[0], t);
			const z = lerp(a[2], b[2], t);
			return [x, swell(x, z) + Math.sin(Math.PI * t) * lift, z];
		};
		for (const i of list) stroke(f, surf(kit.at(hub), kit.at(i), 3), 6, { from: hub, to: i, fade: [0.34, 0.14], seed: kit.rnd(i, 's'), node: i, span: [0.45, 0.9] });
		const far = Math.hypot(mx, mz);
		for (let q = 0; q < 3; q++) stroke(f, surf([0, 0, 0], kit.at(hub), far * (0.1 + 0.07 * q)), 22, { from: centre, to: hub, fade: [0.4, 0.3], white: [0.15, 0], seed: kit.rnd(hub, `c${q}`), span: [0, 0.5] });
		const h = kit.at(hub);
		kit.stem(k, surf([0, 0, 0], h, far * 0.17));
		for (const i of list) kit.twig(i, surf(h, kit.at(i), 5));
		const ring = Math.max(Math.min((a1 - a0) * mr * 0.4, (rim - inner) * 0.42), cell);
		kit.accent(k, (t) => {
			const [x, z] = [h[0] + Math.cos(t * TAU) * ring, h[2] + Math.sin(t * TAU) * ring];
			return [x, swell(x, z) + 2, z];
		});
	}
	for (const i of members[0]!) kit.twig(i, (t) => mul(kit.at(i), t));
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
			const dx = kit.targets[i * 3]! - x;
			const dz = kit.targets[i * 3 + 2]! - z;
			if (dx * dx + dz * dz < bd) [bd, best] = [dx * dx + dz * dz, i];
		}
		out.dots.vertex([x, swell(x, z) - 2, z], best, best, 0, 0.1, 0.5 * (1 - 0.6 * Math.pow(r / edge, 4)), r / edge, 0, 2.6);
	}
	out.ripple = 1;
}

export function compass(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	// a cloud of points inside an instrument dial; topics keep their own side of the cloud
	kit.put(centre, [0, 0, 0]);
	const ball = R * 0.82;
	for (const k of [0, ...order]) {
		const dir = k === 0 ? ([0, 0, 0] as V3) : kit.dir(k);
		const mid = mul(dir, ball * (k === 0 ? 0 : 0.6));
		const hub = kit.hub(k);
		if (k > 0) kit.put(hub, mid);
		const size = ball * (0.2 + 0.055 * Math.sqrt(members[k]!.length));
		members[k]!.forEach((i, m) => {
			const y = 1 - (2 * (m + 0.5)) / members[k]!.length;
			const r = Math.sqrt(1 - y * y);
			const a = GOLDEN * m + kit.rnd(hub, 'turn') * TAU;
			let p = add(mid, mul([Math.cos(a) * r, y, Math.sin(a) * r], size * (0.35 + 0.95 * Math.cbrt(kit.rnd(i, 'r')))));
			const l = len(p);
			if (l > ball) p = mul(p, (ball * (0.9 + 0.1 * kit.rnd(i, 'e'))) / l);
			kit.put(i, p);
			stroke(f, (t) => mixV(kit.at(hub), kit.at(i), t), 3, { from: hub, to: i, fade: [0.16, 0.04], seed: kit.rnd(i, 's'), node: i });
		});
		for (const i of members[k]!) {
			const [h, e] = [kit.at(hub), kit.at(i)];
			kit.twig(i, (t) => mixV(h, e, t));
		}
		const [u, v] = frame(k > 0 ? dir : [0, 0, 1]);
		kit.accent(k, (t) => add(mid, add(mul(u, Math.cos(t * TAU) * size), mul(v, Math.sin(t * TAU) * size))));
		kit.stem(k, (t) => mul(mid, t));
		if (k > 0) stroke(f, (t) => mixV([0, 0, 0], mid, t), 8, { from: centre, to: hub, fade: [0.3, 0.16], white: [0.3, 0], seed: kit.rnd(hub, 's') });
	}
	for (let q = 0; q < 2600; q++) {
		const i = Math.floor(rand(`d${q}`) * n) % n;
		const p = add(kit.at(i), mul([rand(`x${q}`) - 0.5, rand(`y${q}`) - 0.5, rand(`z${q}`) - 0.5], 74));
		if (len(p) > ball * 1.02) continue;
		out.dots.vertex(p, i, i, 0, 0.12, 0.25 + 0.5 * rand(`b${q}`), 0.3 + 0.7 * rand(`t${q}`), rand(`s${q}`), 0.9 + 1.7 * Math.pow(rand(`v${q}`), 3));
	}
	out.dial = ball * 1.2;
}

export function curtains(kit: Kit): void {
	const { R, n, centre, members, order, f, out, plan } = kit;
	// every topic is a curtain of light; curtains cross in front of and behind each other
	kit.put(centre, [0, 0, 0]);
	members[0]!.forEach((i, j) => kit.put(i, [Math.cos(GOLDEN * j) * 34, (kit.rnd(i, 'y') - 0.5) * 46, Math.sin(GOLDEN * j) * 34]));
	const groups = [...new Set(order.map((k) => plan.topic[k]!))];
	groups.forEach((g, j) => {
		const ks = order.filter((k) => plan.topic[k] === g);
		const hub = plan.hubs[ks[0]!]!;
		const total = ks.reduce((s, k) => s + members[k]!.length + 1, 0);
		const half = R * (0.55 + 0.75 * Math.sqrt(total / n));
		const turn = ((j * 0.618034) % 1) * Math.PI + 0.25; // a new topic hangs in the widest gap, the others stay
		const level = ((j * 0.754878 + 0.5) % 1) * 2 - 1;
		const tall = R * (0.12 + 0.02 * Math.sqrt(total));
		const [p1, p2] = [kit.rnd(hub, 'p1') * TAU, kit.rnd(hub, 'p2') * TAU];
		const surface = (s: number, h: number): V3 => {
			const along = s * half;
			const fold = Math.sin(s * 3.4 + p1 + h * 0.5) * R * 0.2 + Math.sin(s * 7.9 + p2) * R * 0.055;
			const y = level * R * 0.5 + Math.sin(s * 2.6 + p2) * R * 0.16 + h * tall * (1 - 0.35 * s * s);
			return [Math.cos(turn) * along - Math.sin(turn) * fold, y, Math.sin(turn) * along + Math.cos(turn) * fold];
		};
		let c = 0;
		for (const k of ks) {
			const list = [kit.hub(k), ...members[k]!];
			const [s0, s1] = [(c / total) * 1.9 - 0.95, ((c + list.length) / total) * 1.9 - 0.95];
			c += list.length;
			list.forEach((i, m) => {
				const s = m === 0 ? (s0 + s1) / 2 : lerp(s0, s1, (m - 0.5) / Math.max(list.length - 1, 1));
				const level2 = m === 0 ? 0 : (((m * 0.618034) % 1) * 2 - 1) * 0.9;
				kit.put(i, surface(s, level2));
				if (m > 0) kit.twig(i, (t) => surface(lerp((s0 + s1) / 2, s, t), level2 * t));
			});
			kit.accent(k, (t) => surface(lerp(s0, s1, t), 1));
			const h = kit.at(kit.hub(k));
			for (let q = 0; q < 2; q++) thread(f, [0, 0, 0], mul(h, 0.3), add(mul(h, 0.75), [0, 24 - 48 * q, 0]), h, 18, 4, { from: centre, to: kit.hub(k), fade: [0.16, 0.3], white: [0.15, 0], seed: kit.rnd(kit.hub(k), `c${q}`), sway: 1 });
			kit.stem(k, (t) => bezier([0, 0, 0], mul(h, 0.3), mul(h, 0.75), h, t));
		}
		// long threads make the hem, short ones hang across
		for (let q = 0; q < 11; q++) {
			const h = Math.sign(q - 5) * Math.pow(Math.abs(q - 5) / 5, 0.6);
			const s = kit.rnd(hub, `l${q}`);
			const glow = q === 0 || q === 10 ? 0.55 : 0.1;
			stroke(f, (t) => surface(lerp(-1.08, 1.08, t), h + wander(t, s, 1) * (q === 0 || q === 10 ? 0.02 : 0.16)), 60, { from: hub, to: hub, fade: [glow, glow], white: [q === 10 ? 0.2 : 0, q === 10 ? 0.2 : 0], seed: s, sway: 2.4 });
		}
		for (let q = 0; q < 170; q++) {
			const s = ((q + 0.8 * kit.rnd(hub, `j${q}`)) / 170) * 2.16 - 1.08;
			const top = 1.05 + 0.75 * Math.pow(kit.rnd(hub, `h${q}`), 2);
			stroke(out.decor, (t) => surface(s, lerp(-1, top, t)), 5, { from: hub, to: hub, fade: [0.3, 0], seed: kit.rnd(hub, `v${q}`), sway: 2 });
		}
	});
	kit.haze(300, R * 1.4);
	for (const i of members[0]!) kit.twig(i, (t) => mul(kit.at(i), t));
}

export function blossom(kit: Kit): void {
	const { R, centre, members, order, f, out, plan } = kit;
	// petals open around the centre in three tiers; notes sit on their rims and veins
	kit.nest(R * 0.13);
	const tiers = 3;
	order.forEach((k, j) => {
		const hub = kit.hub(k);
		const list = members[k]!;
		const tier = plan.slot[k]! % tiers;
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
		kit.put(hub, petal(0.6, 0));
		kit.stem(k, (t) => petal(0.6 * t, 0));
		kit.accent(k, (t) => (t < 0.5 ? petal(t * 2, -1) : petal(2 - t * 2, 1)), 52);
		list.forEach((i, m) => {
			const rim = m % 3 !== 2;
			const s = 0.3 + 0.68 * ((m + 0.7) / (list.length + 0.4));
			const w = rim ? (m % 2 ? 1 : -1) : (kit.rnd(i, 'w') - 0.5) * 1.1;
			kit.put(i, petal(s, w));
			const vein = petal(s * 0.72, 0);
			thread(f, vein, petal(s * 0.85, w * 0.4), petal(s * 0.95, w * 0.8), kit.at(i), 8, 1.5, { from: hub, to: i, fade: [0.3, 0.2], seed: kit.rnd(i, 's'), sway: 1, node: i, span: [0.55, 0.95] });
			kit.twig(i, (t) => petal(lerp(0.6, s, t), w * t * t));
		});
		for (let q = 0; q <= 14; q++) {
			const w = (q / 14) * 2 - 1;
			const rim = q === 0 || q === 14;
			stroke(f, (t) => petal(t, w), 26, { from: centre, to: hub, fade: rim ? [0.08, 0.55] : [0.05, 0.14], white: [0.08, rim ? 0.08 : 0], seed: kit.rnd(hub, `p${q}`), sway: 1.4, span: [0, 0.8] });
		}
		for (let q = 1; q < 4; q++) stroke(out.decor, (t) => mul(petal(t, 0), 1 + q * 0.05), 20, { from: hub, to: hub, fade: [0, 0.12], seed: kit.rnd(hub, `x${q}`), sway: 1.5 });
	});
	kit.haze(380, R * 1.3);
}

