import { rand } from '../../data/seed';
import { add, bezier, cross, frame, GOLDEN, lerp, mixV, mul, stroke, sub, TAU, thread, wander, type Kit, type V3 } from './kit';

/** A board: the centre is the processor, every topic a chip, signals run on traces with bevelled corners. */
export function circuit(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	const d = out.decor;
	const most = Math.max(...order.map((k) => kit.plan.slot[k]!)) + 1;
	const rings = most <= 8 ? 1 : most <= 24 ? 2 : most <= 48 ? 3 : Math.ceil((Math.sqrt(most + 1) - 1) / 2);
	const G = (2.15 * R) / (2 * rings + 1);
	// places around the processor, nearest first: a new topic takes the next free one
	const slots: { x: number; y: number }[] = [];
	for (let ring = 1; ring <= rings; ring++) {
		const side: { x: number; y: number }[] = [];
		for (let x = -ring; x <= ring; x++) for (let y = -ring; y <= ring; y++) if (Math.max(Math.abs(x), Math.abs(y)) === ring) side.push({ x, y });
		side.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y) || rand(`${a.x},${a.y}`) - rand(`${b.x},${b.y}`));
		slots.push(...side);
	}
	const box = (bag: typeof f, c: V3, half: number, cut: number, ref: number, glow: number, z = 0): void => {
		const h = half;
		const p: [number, number][] = [[-h + cut, -h], [h - cut, -h], [h, -h + cut], [h, h - cut], [h - cut, h], [-h + cut, h], [-h, h - cut], [-h, -h + cut]];
		p.forEach((a, i) => {
			const b = p[(i + 1) % 8]!;
			stroke(bag, (t) => [c[0] + lerp(a[0], b[0], t), c[1] + lerp(a[1], b[1], t), c[2] + z], 2, { from: ref, to: ref, fade: [glow, glow], white: [0.1, 0.1], seed: i / 8, span: [0.5, 0.7] });
		});
	};
	const own = members[0]!;
	const pads = (list: readonly number[], c: V3, half: number, skip: number): void => {
		// two sides of pins around the body, then rows behind them
		const cols = Math.max(Math.ceil(Math.sqrt((list.length + skip) * 1.05)), 3);
		const step = (half * 2) / (cols - 1);
		const cells: V3[] = [];
		for (let x = 0; x < cols; x++) for (let y = 0; y < cols; y++) {
			const [px, py] = [(x - (cols - 1) / 2) * step, (y - (cols - 1) / 2) * step];
			if (Math.hypot(px, py) > step * 0.8) cells.push([c[0] + px, c[1] + py, c[2]]);
		}
		cells.sort((a, b) => Math.hypot(a[0] - c[0], a[1] - c[1]) - Math.hypot(b[0] - c[0], b[1] - c[1]) || a[0] - b[0] || a[1] - b[1]);
		list.forEach((i, m) => {
			const e = cells[m % cells.length]!;
			kit.put(i, [e[0], e[1], e[2] + Math.floor(m / cells.length) * 12]);
		});
	};
	/** Straight, then at 45°, then straight again. */
	const route = (a: V3, b: V3, off: number): ((t: number) => V3) => {
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const wide = Math.abs(dx) >= Math.abs(dy);
		const minor = wide ? Math.abs(dy) : Math.abs(dx);
		const major = wide ? Math.abs(dx) : Math.abs(dy);
		const first = (major - minor) * 0.42;
		const shape = [0, first, first + minor, major];
		const total = first + minor * Math.SQRT2 + (major - first - minor);
		const at = (s: number): V3 => {
			let q = s * total;
			let along = Math.min(q, first);
			q -= along;
			const across = Math.min(q / Math.SQRT2, minor);
			q -= across * Math.SQRT2;
			along += across + Math.max(q, 0);
			const side = Math.min(along, shape[3]!);
			const [sx, sy] = [Math.sign(dx) || 1, Math.sign(dy) || 1];
			const o = off * Math.sin(Math.PI * s) ** 0.5;
			return wide ? [a[0] + sx * side, a[1] + sy * across + o, lerp(a[2], b[2], s)] : [a[0] + sx * across + o, a[1] + sy * side, lerp(a[2], b[2], s)];
		};
		return at;
	};
	kit.put(centre, [0, 0, 0]);
	pads(own, [0, 0, 0], G * 0.24, 1);
	for (const i of own) {
		const e = kit.at(i);
		kit.twig(i, route([0, 0, 0], e, 0));
	}
	for (const [h, glow] of [[0.3, 0.5], [0.335, 0.2]] as const) box(f, [0, 0, 0], G * h, G * 0.05, centre, glow);
	order.forEach((k) => {
		const hub = kit.hub(k);
		const slot = slots[kit.plan.slot[k]! % slots.length]!;
		const list = members[k]!;
		const c: V3 = [slot.x * G, slot.y * G, (kit.rnd(hub, 'z') - 0.5) * R * 0.16];
		const half = Math.min(G * (0.13 + 0.026 * Math.sqrt(list.length)), G * 0.38);
		kit.put(hub, c);
		pads(list, c, half * 0.82, 1);
		box(f, c, half, half * 0.22, hub, 0.5);
		box(d, c, half * 1.12, half * 0.24, hub, 0.18, -5);
		box(d, c, half * 0.3, half * 0.05, hub, 0.5);
		const lanes = Math.min(2 + Math.round(Math.sqrt(list.length) / 1.6), 6);
		for (let q = 0; q < lanes; q++) {
			const at = route([0, 0, 0], c, (q - (lanes - 1) / 2) * 5.2);
			stroke(f, (t) => at(lerp(0.12, 1, t)), 40, { from: centre, to: hub, fade: [0.12, 0.42], white: [0.05, 0], seed: kit.rnd(hub, `l${q}`), span: [0, 0.55] });
		}
		kit.stem(k, route([0, 0, 0], c, 0), 36);
		kit.accent(k, (t) => {
			const a = ((t * 4) % 1) * 2 - 1;
			const s = Math.min(Math.floor(t * 4), 3);
			const p = s === 0 ? [a, -1] : s === 1 ? [1, a] : s === 2 ? [-a, 1] : [-1, -a];
			return [c[0] + p[0]! * half, c[1] + p[1]! * half, c[2]];
		});
		for (const i of list) {
			const e = kit.at(i);
			const w = route(c, e, 0);
			stroke(f, w, 6, { from: hub, to: i, fade: [0.3, 0.16], seed: kit.rnd(i, 's'), node: i, span: [0.55, 0.9] });
			kit.twig(i, w);
		}
	});
	// the bare board: a grid of vias and a few unused traces
	const w = R * 1.12;
	for (let q = 0; q < 1500; q++) {
		const g = R * 0.045;
		const [x, y] = [Math.round(((rand(`vx${q}`) * 2 - 1) * w) / g) * g, Math.round(((rand(`vy${q}`) * 2 - 1) * w) / g) * g];
		const near = order[Math.floor(rand(`vr${q}`) * order.length)]!;
		out.dots.vertex([x, y, -R * 0.1], kit.hub(near), kit.hub(near), 0, 0.2, 0.1 + 0.2 * rand(`va${q}`), 0.4 + 0.6 * (Math.hypot(x, y) / (w * 1.5)), rand(`vs${q}`), 0.9);
	}
	for (let q = 0; q < 46; q++) {
		const k = order[q % order.length]!;
		const a: V3 = [(rand(`ax${q}`) * 2 - 1) * w, (rand(`ay${q}`) * 2 - 1) * w, -R * 0.1];
		const b: V3 = [a[0] + (rand(`bx${q}`) - 0.5) * R * 0.9, a[1] + (rand(`by${q}`) - 0.5) * R * 0.9, -R * 0.1];
		stroke(d, route(a, b, 0), 16, { from: kit.hub(k), to: kit.hub(k), fade: [0.12, 0.05], seed: rand(`cs${q}`), span: [0.5, 1] });
	}
	out.axis = [0, 0, 1];
}

/** Every topic is an island drawn with contour lines; the centre is the lighthouse in the open water. */
export function isles(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	const d = out.decor;
	const unit = R * 0.052;
	kit.put(centre, [0, R * 0.1, 0]);
	const placed: { x: number; z: number; r: number }[] = [];
	const lagoon = unit * (1.6 + Math.sqrt(members[0]!.length));
	placed.push({ x: 0, z: 0, r: lagoon });
	members[0]!.forEach((i, m) => {
		const r = lagoon * 0.85 * Math.sqrt((m + 0.8) / members[0]!.length);
		const e: V3 = [Math.cos(GOLDEN * m) * r, R * 0.015, Math.sin(GOLDEN * m) * r];
		kit.put(i, e);
		kit.twig(i, (t) => mixV([0, R * 0.1, 0], e, t));
	});
	// every island has its bearing for good; they only make room for each other, so growth never reshuffles the map
	const area = order.reduce((s, k) => s + (1.7 + 1.15 * Math.sqrt(members[k]!.length)) ** 2, 0);
	const pitch = unit * Math.sqrt(area / order.length) * 1.75;
	for (const k of order) {
		const s = kit.plan.slot[k]!;
		const far = lagoon + pitch * Math.sqrt(s + 0.9);
		placed.push({ x: Math.cos(GOLDEN * s) * far, z: Math.sin(GOLDEN * s) * far, r: unit * (1.7 + 1.15 * Math.sqrt(members[k]!.length)) });
	}
	const home = placed.map((p) => ({ ...p }));
	for (let step = 0; step < 240; step++) {
		for (let a = 0; a < placed.length; a++) for (let b = a + 1; b < placed.length; b++) {
			const [p, q] = [placed[a]!, placed[b]!];
			const [dx, dz] = [q.x - p.x, q.z - p.z];
			const l = Math.hypot(dx, dz) || 1;
			const over = p.r + q.r + unit * 0.9 - l;
			if (over <= 0) continue;
			const share = a === 0 ? 0 : q.r / (p.r + q.r); // the light stands still, big islands give way less
			p.x -= (dx / l) * over * share * 0.5;
			p.z -= (dz / l) * over * share * 0.5;
			q.x += (dx / l) * over * (1 - share) * 0.5;
			q.z += (dz / l) * over * (1 - share) * 0.5;
		}
		if (step < 200) placed.forEach((p, i) => { p.x += (home[i]!.x - p.x) * 0.02; p.z += (home[i]!.z - p.z) * 0.02; });
	}
	order.forEach((k, j) => {
		const hub = kit.hub(k);
		const list = members[k]!;
		const { x, z, r } = placed[j + 1]!;
		const high = R * (0.05 + 0.016 * Math.sqrt(list.length)) * (0.8 + 0.5 * kit.rnd(hub, 'h'));
		const [p1, p2, p3] = [1, 2, 3].map((q) => kit.rnd(hub, `p${q}`) * TAU) as [number, number, number];
		const coast = (a: number): number => 1 + 0.12 * Math.sin(a * 2 + p1) + 0.09 * Math.sin(a * 3 + p2) + 0.05 * Math.sin(a * 5 + p3);
		/** s: 0 at the summit, 1 at the shore. */
		const land = (a: number, s: number): V3 => [x + Math.cos(a) * r * s * coast(a), high * Math.pow(1 - Math.min(s, 1), 1.35), z + Math.sin(a) * r * s * coast(a)];
		kit.put(hub, land(0, 0));
		const levels = 4 + Math.min(Math.round(Math.sqrt(list.length)), 7);
		for (let q = 1; q <= levels; q++) {
			const s = q / levels;
			const shore = q === levels;
			stroke(f, (t) => land(t * TAU, s), 54, { from: hub, to: hub, fade: [shore ? 0.62 : 0.24, shore ? 0.62 : 0.24], white: [shore ? 0.12 : 0, shore ? 0.12 : 0], seed: s, span: [0.35, 0.8] });
		}
		for (let q = 1; q <= 3; q++) stroke(d, (t) => { const p = land(t * TAU, 1 + 0.13 * q); return [p[0], -1.5 * q, p[2]]; }, 48, { from: hub, to: hub, fade: [0.2 / q, 0.2 / q], seed: q / 3, sway: 1.5 });
		list.forEach((i, m) => {
			const a = GOLDEN * (m + 1) + p1;
			const s = 0.14 + 0.8 * Math.sqrt((m + 0.8) / list.length);
			const e = land(a, s);
			kit.put(i, [e[0], e[1] + 1.5, e[2]]);
			kit.twig(i, (t) => land(a, s * t));
			stroke(f, (t) => land(a, s * t), 5, { from: hub, to: i, fade: [0.2, 0.08], seed: kit.rnd(i, 's'), node: i, span: [0.6, 0.95] });
		});
		kit.accent(k, (t) => land(t * TAU, 1), 60);
		const top = kit.at(hub);
		const arc = (lift: number) => (t: number): V3 => { const p = mixV([0, R * 0.1, 0], top, t); return [p[0], p[1] + Math.sin(Math.PI * t) * Math.hypot(x, z) * lift, p[2]]; };
		kit.stem(k, arc(0.2), 24);
		for (let q = 0; q < 2; q++) stroke(f, arc(0.18 + 0.04 * q), 26, { from: centre, to: hub, fade: [0.16, 0.3], seed: kit.rnd(hub, `c${q}`), span: [0, 0.45] });
	});
	const shore = Math.max(...placed.map((p) => Math.hypot(p.x, p.z) + p.r)) + unit * 2;
	// the chart below: rings of distance, bearings, and moving water
	for (let q = 1; q <= 6; q++) stroke(d, (t) => [Math.cos(t * TAU) * shore * (q / 6), -R * 0.03, Math.sin(t * TAU) * shore * (q / 6)], 72, { from: centre, to: centre, fade: [0.07, 0.07], seed: q / 6, span: [0, 0.7] });
	for (let q = 0; q < 12; q++) stroke(d, (t) => mul([Math.cos((q / 12) * TAU), 0, Math.sin((q / 12) * TAU)], lerp(lagoon, shore * 1.04, t)), 12, { from: centre, to: centre, fade: [0.03, 0.09], seed: q / 12 });
	for (let q = 0; q < 2200; q++) {
		const a = GOLDEN * q;
		const far = shore * 1.05 * Math.sqrt((q + 0.5) / 2200);
		const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
		let best = 0;
		let bd = Infinity;
		placed.forEach((p, i) => { const g = Math.hypot(p.x - x, p.z - z) - p.r; if (g < bd) [bd, best] = [g, i]; });
		if (bd < unit * 0.3) continue;
		const ref = best === 0 ? centre : kit.hub(order[best - 1]!);
		out.dots.vertex([x, -R * 0.02, z], ref, ref, 0, 0.1, 0.32 * Math.exp(-bd / (unit * 4)) + 0.05, far / shore, 0, 1.5);
	}
	out.ripple = 1;
}

/** Topics are arms of one whirl that opens upwards from the centre. */
export function vortex(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	const wide = (t: number): number => R * (0.05 + 1.12 * Math.pow(t, 1.45));
	const high = (t: number): number => R * (-0.4 + 0.88 * Math.pow(t, 0.62));
	const spin = 1.35 * TAU;
	const arm = (a: number, t: number, off = 0, lift = 0): V3 => {
		const w = a + spin * Math.pow(t, 0.72);
		const r = wide(t) + off;
		return [Math.cos(w) * r, high(t) + lift, Math.sin(w) * r];
	};
	kit.put(centre, [0, 0, 0]); // the eye of the storm, above the throat
	members[0]!.forEach((i, m) => {
		const e: V3 = [Math.cos(GOLDEN * m) * R * 0.07, high(0) - R * 0.03 - (m / members[0]!.length) * R * 0.22, Math.sin(GOLDEN * m) * R * 0.07];
		kit.put(i, e);
		kit.twig(i, (t) => mixV([0, 0, 0], e, t));
		stroke(f, (t) => mixV([0, 0, 0], e, t), 4, { from: centre, to: i, fade: [0.25, 0.15], seed: kit.rnd(i, 's'), node: i });
	});
	order.forEach((k) => {
		const hub = kit.hub(k);
		const list = members[k]!;
		// the golden angle: every new arm falls into the widest gap
		const a = GOLDEN * kit.plan.slot[k]!;
		const end = 0.62 + 0.38 * Math.min(Math.sqrt(list.length / 40), 1);
		const head = end * (0.45 + 0.1 * kit.rnd(hub, 'h'));
		kit.put(hub, arm(a, head));
		kit.stem(k, (t) => mixV([0, 0, 0], arm(a, head * t), Math.min(t * 5, 1)), 30);
		kit.accent(k, (t) => arm(a, lerp(head * 0.6, end, t)), 40);
		list.forEach((i, m) => {
			const t = 0.2 + (end - 0.2) * Math.sqrt((m + 0.6) / list.length);
			const swing = (kit.rnd(i, 'a') - 0.5) * 0.34;
			const e = arm(a + swing, t, (kit.rnd(i, 'o') - 0.5) * R * 0.05, (kit.rnd(i, 'y') - 0.5) * R * 0.09);
			kit.put(i, e);
			const way = (q: number): V3 => mixV(arm(a + swing * q, lerp(head, t, q)), e, q * q * q);
			kit.twig(i, way);
			stroke(f, (q) => way(0.55 + 0.45 * q), 6, { from: hub, to: i, fade: [0.05, 0.3], seed: kit.rnd(i, 's'), node: i, span: [0.6, 0.95] });
		});
		const strands = 5 + Math.round(Math.sqrt(list.length));
		for (let q = 0; q < strands; q++) {
			const s = kit.rnd(hub, `q${q}`);
			const off = (kit.rnd(hub, `o${q}`) - 0.5) * 0.3;
			stroke(f, (t) => add(arm(a + off * t, t * end * (0.9 + 0.12 * s)), [0, wander(t, s, 1) * 5, 0]), 56, { from: hub, to: hub, fade: [0.08, 0.26], seed: s, sway: 1.6, span: [0, 0.8] });
		}
	});
	// wind: thin rounds that turn against each other, and dust drawn in
	const d = out.decor;
	for (let q = 0; q < 7; q++) {
		const t = 0.16 + q * 0.14;
		const start = d.count;
		const ref = kit.hub(order[q % order.length]!);
		for (let p = 0; p < 3; p++) stroke(d, (x) => arm((p / 3) * TAU + x * 1.5 - spin * Math.pow(t, 0.72), t, R * 0.03), 26, { from: ref, to: ref, fade: [0.22, 0.02], seed: p / 3 });
		out.spin.push({ start, count: d.count - start, axis: [0, 1, 0], speed: 0.16 / (0.5 + t) });
	}
	kit.dust(900, (q) => { const t = Math.pow(rand(`wt${q}`), 0.7); return arm(rand(`wa${q}`) * TAU, t, (rand(`wo${q}`) - 0.5) * R * 0.16, (rand(`wy${q}`) - 0.5) * R * 0.14); });
}

/** The strongest real links of a form that draws them, at most `max`, each once. */
function strongest(kit: Kit, max: number): { a: number; b: number }[] {
	const deg = kit.input.degree;
	const once = new Set<number>();
	const all: { a: number; b: number; w: number }[] = [];
	for (const l of kit.links) {
		const [a, b] = l.source < l.target ? [l.source, l.target] : [l.target, l.source];
		const key = a * kit.n + b;
		if (a === b || once.has(key)) continue;
		once.add(key);
		all.push({ a, b, w: 1 / Math.sqrt(Math.max(deg[a]!, 1) * Math.max(deg[b]!, 1)) });
	}
	return all.sort((x, y) => y.w - x.w || x.a - y.a || x.b - y.b).slice(0, max);
}

/** All notes stand on one shore line, topic beside topic, and the real links leap over it as bridges. */
export function bridges(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	const L = R * 1.5;
	const shore = (x: number): V3 => [x, (Math.cos((x / L) * 1.5) - 1) * R * 0.12, Math.sin((x / L) * 2.4) * R * 0.22];
	const gap = 2.2;
	const width = n - 1 - members[0]!.length + order.length * gap;
	const scale = (2 * L) / Math.max(width, 1);
	let cursor = 0;
	kit.put(centre, [0, 0, R * 0.07]);
	const c = kit.at(centre);
	members[0]!.forEach((i, m) => {
		const e = add(c, [((m % 2 ? -1 : 1) * Math.ceil((m + 1) / 2) * R * 0.5) / Math.max(members[0]!.length, 8), -R * 0.02, R * 0.04]);
		kit.put(i, e);
		kit.twig(i, (t) => mixV(c, e, t));
	});
	for (const k of order) {
		const hub = kit.hub(k);
		const list = members[k]!;
		const x0 = -L + cursor * scale;
		const w = (list.length + 1) * scale;
		cursor += list.length + 1 + gap;
		const mid = x0 + w / 2;
		kit.put(hub, shore(mid));
		const h = kit.at(hub);
		// oldest next to the main note, newer ones further out to both sides
		list.forEach((i, m) => {
			const side = m % 2 ? -1 : 1;
			const e = add(shore(mid + (side * Math.ceil((m + 1) / 2) * w) / (list.length + 1)), [0, 0, (kit.rnd(i, 'z') - 0.5) * 7]);
			kit.put(i, e);
			const reach = Math.abs(e[0] - h[0]);
			kit.twig(i, (t) => add(mixV(h, e, t), [0, Math.sin(Math.PI * t) * reach * 0.8, 0]));
		});
		kit.stem(k, (t) => bezier(c, add(c, [0, -R * 0.14, R * 0.1]), add(h, [0, -R * 0.3, R * 0.06]), h, t), 24);
		for (let q = 0; q < 3; q++) thread(f, c, add(c, [0, -R * 0.14, R * 0.1]), add(h, [0, -R * (0.26 + 0.05 * q), R * 0.06]), h, 24, 4, { from: centre, to: hub, fade: [0.1, 0.34], seed: kit.rnd(hub, `c${q}`), sway: 1.4, span: [0, 0.45] });
		kit.accent(k, (t) => add(mixV(shore(x0), shore(x0 + w), t), [0, Math.sin(Math.PI * t) * w * 0.55, 0]), 44);
		stroke(f, (t) => add(shore(lerp(x0, x0 + w, t)), [0, -4, 0]), 20, { from: hub, to: hub, fade: [0.6, 0.6], white: [0.1, 0.1], seed: 0, span: [0.3, 0.6] });
	}
	const topic = kit.plan.cluster;
	for (const { a, b } of strongest(kit, 1500)) {
		if (a === centre || b === centre) continue;
		const [p, q] = [kit.at(a), kit.at(b)];
		const reach = Math.hypot(q[0] - p[0], q[2] - p[2]);
		const same = topic[a] === topic[b];
		const lean = (rand(`${a}:${b}`) - 0.5) * (same ? 0.7 : 1.25);
		const tall = Math.min(reach * 0.55, R * 0.92);
		stroke(f, (t) => add(mixV(p, q, t), mul([0, Math.cos(lean), Math.sin(lean)], Math.sin(Math.PI * t) * tall)), Math.min(8 + Math.round((reach / R) * 26), 34), {
			from: a, to: b, fade: same ? [0.3, 0.3] : [0.16, 0.16], seed: rand(`${b}:${a}`), sway: 0.8, span: [0.35, 0.95],
		});
	}
	kit.dust(420, (q) => add(shore((rand(`sx${q}`) * 2 - 1) * L * 1.05), [0, rand(`sy${q}`) ** 2 * R * 0.95, (rand(`sz${q}`) - 0.5) * R * 0.9]));
	out.ripple = 0;
}

/** A round loom: notes on the rim, real links strung across as threads that bend towards the centre. */
export function mandala(kit: Kit): void {
	const { R, n, centre, members, order, f, out } = kit;
	const r = R * 0.98;
	const on = (a: number, q: number, z = 0): V3 => [Math.sin(a) * q, Math.cos(a) * q, z];
	const own = members[0]!;
	kit.put(centre, [0, 0, R * 0.05]);
	own.forEach((i, m) => {
		const e = on(GOLDEN * m, R * 0.17 * Math.sqrt((m + 1) / own.length), R * 0.03);
		kit.put(i, e);
		kit.twig(i, (t) => mul(e, t));
	});
	const gap = 2.5;
	const step = TAU / Math.max(n - 1 - own.length + order.length * gap, 1);
	const angle = new Float32Array(n);
	const d = out.decor;
	let cursor = 0;
	for (const k of order) {
		const hub = kit.hub(k);
		const list = members[k]!;
		const a0 = cursor * step;
		const w = (list.length + 1) * step;
		cursor += list.length + 1 + gap;
		const mid = a0 + w / 2;
		angle[hub] = mid;
		kit.put(hub, on(mid, r * 0.86, R * 0.02));
		const h = kit.at(hub);
		list.forEach((i, m) => {
			const side = m % 2 ? -1 : 1;
			angle[i] = mid + (side * Math.ceil((m + 1) / 2) * w) / (list.length + 1);
			const lane = [0, 0.045, 0.09][m % 3]!;
			const e = on(angle[i], r * (1 + lane), (kit.rnd(i, 'z') - 0.5) * 8);
			kit.put(i, e);
			const a = angle[i];
			kit.twig(i, (t) => mixV(on(lerp(mid, a, t), r * lerp(0.86, 1 + lane, t)), e, t));
			stroke(f, (t) => on(lerp(mid, a, t * t), r * lerp(0.86, 1 + lane, t)), 7, { from: hub, to: i, fade: [0.3, 0.12], seed: kit.rnd(i, 's'), node: i, span: [0.5, 0.9] });
		});
		kit.stem(k, (t) => mul(h, t));
		for (let q = 0; q < 3; q++) stroke(f, (t) => on(mid + (q - 1) * 0.1 * Math.sin(Math.PI * t), r * 0.86 * t), 18, { from: centre, to: hub, fade: [0.06, 0.32], seed: kit.rnd(hub, `c${q}`), span: [0, 0.5] });
		kit.accent(k, (t) => on(a0 + w * t, r * 1.15), 44);
		stroke(f, (t) => on(a0 + w * t, r * 1.15), Math.max(Math.round(w * 30), 8), { from: hub, to: hub, fade: [0.6, 0.6], white: [0.08, 0.08], seed: 0.5, span: [0.6, 0.9] });
		// a pointed arch over every topic, repeated smaller inside
		const tall = Math.min(0.2, 0.05 + w * 0.32);
		for (const [q, glow] of [[1, 0.34], [0.6, 0.18]] as const) {
			for (const side of [-1, 1]) stroke(d, (t) => on(mid + side * (w / 2) * q * (1 - t * t), r * (1.18 + tall * q * Math.sin((t * Math.PI) / 2))), 16, { from: hub, to: hub, fade: [glow, glow], seed: q, span: [0.7, 1] });
		}
	}
	for (const { a, b } of strongest(kit, 1600)) {
		if (a === centre || b === centre) continue;
		const [p, q] = [kit.at(a), kit.at(b)];
		let turn = Math.abs(angle[a]! - angle[b]!) % TAU;
		if (turn > Math.PI) turn = TAU - turn;
		const pull = 1 - 0.92 * Math.sin(Math.min(turn, Math.PI) / 2);
		const lift = R * 0.22 * Math.sin(turn / 2) * (rand(`${a}|${b}`) - 0.5);
		stroke(f, (t) => add(bezier(p, mul(p, pull), mul(q, pull), q, t), [0, 0, Math.sin(Math.PI * t) * lift]), 9 + Math.round(turn * 6), { from: a, to: b, fade: [0.24, 0.24], seed: rand(`${b}|${a}`), sway: 0.7, span: [0.3, 0.95] });
	}
	const ref = (q: number, of: number): number => kit.hub(order[Math.floor((q / of) * order.length) % order.length]!);
	for (const [q, count, inner, speed] of [[0.24, 36, 0.2, 0.05], [0.3, 60, 0.28, -0.04]] as const) {
		const start = d.count;
		for (let i = 0; i < count; i++) stroke(d, (t) => on((i / count) * TAU + t * 0.12, r * lerp(inner, q, t)), 3, { from: ref(i, count), to: ref(i, count), fade: [0.05, 0.3], seed: i / count });
		out.spin.push({ start, count: d.count - start, axis: [0, 0, 1], speed });
	}
	kit.haze(260, R * 1.35);
	out.axis = [0, 0, 1];
}

/** Topics are crystals that grow out of one core; notes sit on their edges and facets. */
export function crystal(kit: Kit): void {
	const { R, centre, members, order, f, out } = kit;
	const d = out.decor;
	kit.nest(R * 0.12);
	order.forEach((k) => {
		const hub = kit.hub(k);
		const list = members[k]!;
		const dir = kit.dir(k);
		const [u0, v0] = frame(dir);
		const twist = kit.rnd(hub, 't') * TAU;
		const u = add(mul(u0, Math.cos(twist)), mul(v0, Math.sin(twist)));
		const v = cross(dir, u);
		const long = R * (0.42 + 0.075 * Math.cbrt(list.length + 1) + 0.24 * kit.rnd(hub, 'l'));
		const thick = R * (0.05 + 0.021 * Math.sqrt(list.length));
		const base = R * 0.17;
		const shoulder = 0.68 + 0.12 * kit.rnd(hub, 's');
		const size = (s: number): number => (s < shoulder ? lerp(0.5, 1, Math.pow(s / shoulder, 0.7)) : (1 - s) / (1 - shoulder)) * thick;
		/** Point on the surface: edge 0..6 (between two edges = on a facet), s along the crystal. */
		const face = (edge: number, s: number): V3 => {
			const e = Math.floor(edge);
			const corner = (q: number): V3 => add(mul(u, Math.cos((q / 6) * TAU)), mul(v, Math.sin((q / 6) * TAU)));
			return add(mul(dir, base + (long - base) * s), mul(mixV(corner(e), corner(e + 1), edge - e), size(s)));
		};
		for (let e = 0; e < 6; e++) {
			stroke(f, (t) => face(e, t), 14, { from: hub, to: hub, fade: [0.2, 0.62], white: [0, 0.12], seed: e / 6, span: [0.1, 0.8] });
			for (const [s, glow] of [[0.02, 0.18], [shoulder, 0.5]] as const) stroke(f, (t) => face(e + t * 0.9999, s), 2, { from: hub, to: hub, fade: [glow, glow], seed: e / 6, span: [0.6, 0.8] });
			// light inside the stone
			for (let q = 0; q < 3; q++) {
				const s = 0.1 + 0.8 * kit.rnd(hub, `g${e}${q}`);
				stroke(d, (t) => mixV(face(e, s), face((e + 2 + q) % 6, Math.min(s + 0.2, 0.98)), t), 3, { from: hub, to: hub, fade: [0.16, 0.05], seed: kit.rnd(hub, `f${e}${q}`), span: [0.7, 1] });
			}
		}
		const tip = face(0, 1);
		const heart = mul(dir, base + (long - base) * shoulder * 0.55);
		kit.put(hub, heart);
		list.forEach((i, m) => {
			const s = 0.06 + 0.9 * Math.sqrt((m + 0.5) / list.length);
			const edge = (m * 6 * 0.618034 + (m % 3 ? 0 : 0.5)) % 6;
			const e = face(m % 3 ? Math.round(edge) % 6 : edge, s);
			kit.put(i, e);
			kit.twig(i, (t) => mixV(heart, e, t));
			stroke(f, (t) => mixV(heart, e, t), 4, { from: hub, to: i, fade: [0.2, 0.12], seed: kit.rnd(i, 's'), node: i, span: [0.55, 0.95] });
		});
		kit.stem(k, (t) => mul(heart, t));
		kit.accent(k, (t) => (t < 0.5 ? face(1, t * 2) : mixV(tip, face(4, 0), (t - 0.5) * 2)), 44);
		for (let q = 0; q < 3; q++) thread(f, [0, 0, 0], mul(heart, 0.35), sub(mul(heart, 0.7), mul(u, 14 * (q - 1))), heart, 14, 3, { from: centre, to: hub, fade: [0.1, 0.34], seed: kit.rnd(hub, `c${q}`), span: [0, 0.5] });
	});
	kit.haze(420, R * 1.3);
}
