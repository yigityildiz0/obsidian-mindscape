import type { Force, SimNode } from 'd3-force-3d';

// 单一来源：Worker（forceWorker.ts）与主线程回退（MainThreadForceLayout.ts）都从这里
// 引入，避免两处实现漂移。两个力都是 d3-force-3d 形状的自定义力（force(alpha) + initialize）。

/** 归一化半径（约星系盘半径量级），把强度缩放到合理区间 */
const CORE_R = 200;
const SPIRAL_R = 160;

/**
 * 径向核心引力：在柱面半径 r=hypot(x,z) 上把节点拉向中轴，外圈更强（线性于 r），
 * 并按度数加权（hub 沉核，度权钳 [0.3,3]）→ 致密亮核 + 径向密度梯度。
 * 全程 alpha 缩放 → 沉降后趋零、不炸暖图。
 * 无 .strength() setter：改强度请用 sim.force('core', forceRadialCore(v, degrees)) 重建。
 */
export function forceRadialCore(strength: number, degrees: ArrayLike<number>): Force<SimNode> {
	let nodes: SimNode[] = [];
	let meanDeg = 1;
	const force: Force<SimNode> = (alpha: number) => {
		if (strength === 0) return;
		for (const n of nodes) {
			const x = n.x ?? 0;
			const z = n.z ?? 0;
			const r = Math.hypot(x, z);
			if (r < 1e-4) continue;
			const degW = Math.min(Math.max((degrees[n.index ?? 0] || 1) / meanDeg, 0.3), 3);
			const pull = (strength * degW * alpha * r) / CORE_R; // 线性于 r
			n.vx = (n.vx ?? 0) - (x / r) * pull;
			n.vz = (n.vz ?? 0) - (z / r) * pull;
		}
	};
	force.initialize = (ns: SimNode[]) => {
		nodes = ns;
		let sum = 0;
		for (const n of ns) sum += degrees[n.index ?? 0] || 1;
		meanDeg = ns.length ? sum / ns.length : 1;
	};
	return force;
}

/**
 * 旋臂切向力：内快外慢 swirl=1/(1+r/R) 的微弱切向推力，冷却期把盘梳成对数旋臂。
 * alpha 缩放 + swirl 衰减 → 防止「永远转」。
 */
export function forceSpiral(strength: number): Force<SimNode> {
	let nodes: SimNode[] = [];
	const force: Force<SimNode> = (alpha: number) => {
		if (strength === 0) return;
		for (const n of nodes) {
			const x = n.x ?? 0;
			const z = n.z ?? 0;
			const r = Math.hypot(x, z);
			if (r < 1e-3) continue;
			const swirl = 1 / (1 + r / SPIRAL_R);
			const k = strength * alpha * swirl;
			// 切向 (-z, x)/r，乘 r 抵消 → 稳定的切向线速度推进
			n.vx = (n.vx ?? 0) + (-z / r) * k * r;
			n.vz = (n.vz ?? 0) + (x / r) * k * r;
		}
	};
	force.initialize = (ns: SimNode[]) => {
		nodes = ns;
	};
	return force;
}

// ---------- Cortex (brain-shaped layout, Mindscape) ----------

/** Brain size for n nodes: keeps average node spacing near a typical link distance. */
export function cortexRadius(nodeCount: number): number {
	return Math.max(80, 60 * Math.cbrt(Math.max(nodeCount, 1)));
}

/**
 * Brain geometry relative to R. World axes: x = front-back (occipital at +x, frontal at -x), y = up,
 * z = left-right (longitudinal fissure at z = 0). The Cortex camera frames from +x and above, so the
 * fissure runs away from the viewer between the two hemispheres and the cerebellum sits below, nearest.
 * ax lateral / by vertical / cz front-back semi-axes of one hemisphere, cx = hemisphere centre offset on z,
 * gap = fissure width, floor = flattened base (y), cb* = cerebellum ellipsoid (centre + semi-axes).
 */
export function cortexShape(R: number): {
	ax: number; by: number; cz: number; cx: number; gap: number; floor: number;
	cbx: number; cby: number; cbA: number; cbB: number; cbC: number;
} {
	const ax = 0.4 * R;
	const gap = 0.1 * R;
	return {
		ax, by: 0.6 * R, cz: 0.95 * R, cx: 0.5 * ax + gap / 2, gap, floor: -0.34 * R,
		cbx: 0.6 * R, cby: -0.36 * R, cbA: 0.46 * R, cbB: 0.18 * R, cbC: 0.28 * R,
	};
}

/**
 * Point on (or just under) the surface of one hemisphere, nearest along the ray from its centre.
 * side = -1 left (z < 0), +1 right. depth 1 = surface, <1 = deeper into the cortex.
 * The medial face is flat at z = ±gap/2 (longitudinal fissure) and the base is flat at y = floor.
 */
export function cortexTarget(x: number, y: number, z: number, side: -1 | 1, R: number, depth = 1): [number, number, number] {
	const { ax, by, cz, cx, gap, floor } = cortexShape(R);
	const c = side * cx;
	let dx = x;
	let dy = y;
	let dz = z - c;
	if (dx * dx + dy * dy + dz * dz < 1e-9) {
		dx = 0;
		dy = 0;
		dz = side;
	}
	const k = depth / Math.sqrt((dz / ax) ** 2 + (dy / by) ** 2 + (dx / cz) ** 2);
	let tz = c + dz * k;
	if (tz * side < gap / 2) tz = (side * gap) / 2; // flat medial wall
	return [dx * k, Math.max(dy * k, floor * depth), tz];
}

/** Point on the cerebellum (small flattened lobe under the occipital poles) nearest along the ray from its centre. */
export function cerebellumTarget(x: number, y: number, z: number, R: number): [number, number, number] {
	const { cbx, cby, cbA, cbB, cbC } = cortexShape(R);
	let dx = x - cbx;
	let dy = y - cby;
	let dz = z;
	if (dx * dx + dy * dy + dz * dz < 1e-9) dz = 1;
	const k = 1 / Math.sqrt((dz / cbA) ** 2 + (dy / cbB) ** 2 + (dx / cbC) ** 2);
	return [cbx + dx * k, cby + dy * k, dz * k];
}

/** Medial push per tick, as a fraction of R (see forceCortex). */
export const MEDIAL_PUSH = 0.008;

/** Lobe anchor k of perSide on one hemisphere: lobes laid out front to back, alternating crown and flank. */
export function lobeAnchor(side: -1 | 1, k: number, perSide: number, R: number): [number, number, number] {
	const u = (k + 0.5) / Math.max(1, perSide);
	const { cx, ax, by, cz } = cortexShape(R);
	const crown = k % 2 === 0;
	return cortexTarget((2 * u - 1) * 0.8 * cz, (crown ? 0.6 : 0) * by, side * (cx + (crown ? 0.5 : 0.95) * ax), side, R, 1);
}

/** Hemisphere per group: biggest groups first, each onto the lighter side, so both halves fill evenly. */
export function lobeSides(groups: ArrayLike<number>, n: number): { side: (-1 | 1)[]; k: number[]; perSide: [number, number] } {
	let G = 0;
	for (let i = 0; i < n; i++) G = Math.max(G, (groups[i] ?? -1) + 1);
	const size = new Array<number>(G).fill(0);
	for (let i = 0; i < n; i++) {
		const g = groups[i] ?? -1;
		if (g >= 0) size[g] = (size[g] ?? 0) + 1;
	}
	const side = new Array<-1 | 1>(G).fill(-1);
	const load = [0, 0];
	const order = [...size.keys()].sort((a, b) => (size[b] ?? 0) - (size[a] ?? 0) || a - b);
	for (const g of order) {
		const s = (load[0] ?? 0) <= (load[1] ?? 0) ? 0 : 1;
		side[g] = s === 0 ? -1 : 1;
		load[s] = (load[s] ?? 0) + (size[g] ?? 0);
	}
	const k = new Array<number>(G).fill(0);
	const perSide: [number, number] = [0, 0];
	for (let g = 0; g < G; g++) {
		const s = side[g] === -1 ? 0 : 1;
		k[g] = perSide[s];
		perSide[s]++;
	}
	return { side, k, perSide };
}

/**
 * Cortex force: pulls every node onto a cortical shell of two ellipsoid hemispheres.
 * Nodes of the same group (top folder) drift toward their lobe anchor, so folders spread into lobes;
 * hubs sit a little deeper (denser outer shell); orphans and dead ends (degree <= 1) form the cerebellum.
 * groups[i] < 0 = ungrouped (hemisphere by current z sign).
 */
export function forceCortex(
	strength: number,
	groups: ArrayLike<number>,
	degrees: ArrayLike<number>,
	R: number,
): Force<SimNode> {
	let nodes: SimNode[] = [];
	let anchors: { side: -1 | 1; p: [number, number, number] }[] = [];
	let maxDeg = 1;
	const shape = cortexShape(R);
	const wall = shape.gap / 2;
	const force: Force<SimNode> = (alpha: number) => {
		if (strength === 0) return;
		// floor on alpha: links/repulsion would otherwise melt the brain back into a blob once the layout cools
		const pull = strength * Math.max(alpha, 0.3) * 0.5;
		const lobe = strength * alpha * 0.03;
		// many-body repulsion from the other hemisphere drives nodes onto the outer flanks; push back toward the fissure
		const medial = strength * Math.max(alpha, 0.3) * MEDIAL_PUSH * R;
		for (const n of nodes) {
			const i = n.index ?? 0;
			const x = n.x ?? 0;
			const y = n.y ?? 0;
			const z = n.z ?? 0;
			const deg = degrees[i] ?? 1;
			const a = anchors[groups[i] ?? -1];
			let t: [number, number, number];
			if (deg <= 1) t = cerebellumTarget(x, y, z, R);
			else {
				const side: -1 | 1 = a ? a.side : z < 0 ? -1 : z > 0 ? 1 : i % 2 === 0 ? -1 : 1;
				const depth = 1 - 0.16 * Math.min(1, Math.log1p(deg) / Math.log1p(maxDeg));
				t = cortexTarget(x, y, z, side, R, depth);
				n.vz = (n.vz ?? 0) - side * medial * Math.min(1, Math.max(0, z * side - wall) / shape.ax); // fades to 0 at the wall
			}
			n.vx = (n.vx ?? 0) + (t[0] - x) * pull;
			n.vy = (n.vy ?? 0) + (t[1] - y) * pull;
			n.vz = (n.vz ?? 0) + (t[2] - z) * pull;
			if (a && deg > 1) {
				n.vx = (n.vx ?? 0) + (a.p[0] - x) * lobe;
				n.vy = (n.vy ?? 0) + (a.p[1] - y) * lobe;
				n.vz = (n.vz ?? 0) + (a.p[2] - z) * lobe;
			}
		}
	};
	force.initialize = (ns: SimNode[]) => {
		nodes = ns;
		const byIndex = Int32Array.from(ns, (n) => groups[n.index ?? 0] ?? -1);
		const { side, k, perSide } = lobeSides(byIndex, ns.length);
		anchors = side.map((s, g) => ({ side: s, p: lobeAnchor(s, k[g] ?? 0, perSide[s === -1 ? 0 : 1], R) }));
		maxDeg = 1;
		for (const n of ns) maxDeg = Math.max(maxDeg, degrees[n.index ?? 0] ?? 1);
	};
	return force;
}

/** Stable group index per node for lobes: top folder (sorted), -1 for root/unresolved/tag nodes. */
export function cortexGroups(nodes: readonly { folderTop: string; unresolved: boolean; tag: boolean }[]): Int32Array {
	const folders = [...new Set(nodes.filter((n) => n.folderTop && !n.unresolved && !n.tag).map((n) => n.folderTop))].sort();
	const index = new Map(folders.map((f, i) => [f, i]));
	const out = new Int32Array(nodes.length);
	nodes.forEach((n, i) => (out[i] = n.unresolved || n.tag ? -1 : (index.get(n.folderTop) ?? -1)));
	return out;
}
