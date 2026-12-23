import type { Force, SimNode } from 'd3-force-3d';

/** Nodes farther apart than this do not repel each other. */
export const CHARGE_DISTANCE_MAX = 800;

const THETA2 = 0.81;
const DISTANCE_MIN2 = 1;
/** d3-force-3d scales the summed charge of a cell with 8 children by √(4/8); kept so that layouts look the same. */
const CELL_SCALE = Math.SQRT1_2;

export interface ChargeForce extends Force<SimNode> {
	strength(v: number): ChargeForce;
}

/**
 * Drop-in for d3-force-3d's forceManyBody in 3D with one charge for all nodes: the same Barnes-Hut octree
 * and the same formula, but in flat typed arrays instead of nested objects. This was by far the most
 * expensive part of the layout; the result is identical up to floating-point rounding (see the test).
 */
export function forceCharge(charge: number, distanceMax: number): ChargeForce {
	const distanceMax2 = distanceMax * distanceMax;
	let nodes: SimNode[] = [];
	let random: () => number = Math.random;

	let px = new Float64Array(0);
	let py = new Float64Array(0);
	let pz = new Float64Array(0);
	/** Points on exactly the same spot share one leaf: linked list, -1 = end. */
	let nextPoint = new Int32Array(0);

	// Cells: 8 children each. 0 = empty, > 0 = cell index, < 0 = leaf holding point -(v + 1). Cell 0 is the root.
	let capacity = 0;
	let child = new Int32Array(0);
	let cx = new Float64Array(0);
	let cy = new Float64Array(0);
	let cz = new Float64Array(0);
	let value = new Float64Array(0);
	let cells = 0;
	let stack = new Int32Array(256);
	let stackSize = new Float64Array(256);

	const grow = (): void => {
		capacity = Math.max(capacity * 2, 256);
		const c = new Int32Array(capacity * 8);
		c.set(child);
		child = c;
		cx = new Float64Array(capacity);
		cy = new Float64Array(capacity);
		cz = new Float64Array(capacity);
		value = new Float64Array(capacity);
	};

	const newCell = (): number => {
		if (cells === capacity) grow();
		child.fill(0, cells * 8, cells * 8 + 8);
		return cells++;
	};

	/** Root cube with corner (x0, y0, z0). A point with a broken coordinate stays out, as in d3. */
	const build = (n: number, x0: number, y0: number, z0: number, size: number): void => {
		cells = 0;
		newCell();
		for (let i = 0; i < n; i++) {
			const x = px[i]!;
			const y = py[i]!;
			const z = pz[i]!;
			nextPoint[i] = -1;
			if (!Number.isFinite(x + y + z)) continue;
			let cell = 0;
			let ox = x0;
			let oy = y0;
			let oz = z0;
			let half = size / 2;
			for (;;) {
				const right = x >= ox + half ? 1 : 0;
				const bottom = y >= oy + half ? 1 : 0;
				const back = z >= oz + half ? 1 : 0;
				if (right) ox += half;
				if (bottom) oy += half;
				if (back) oz += half;
				const slot = cell * 8 + (back << 2) + (bottom << 1) + right;
				const c = child[slot]!;
				if (c === 0) {
					child[slot] = -(i + 1);
					break;
				}
				if (c > 0) {
					cell = c;
					half /= 2;
					continue;
				}
				const other = -c - 1;
				if (px[other] === x && py[other] === y && pz[other] === z) {
					nextPoint[i] = other;
					child[slot] = -(i + 1);
					break;
				}
				// split: push the resident point one level down, then retry ours there
				const split = newCell();
				child[slot] = split;
				half /= 2;
				const r = px[other]! >= ox + half ? 1 : 0;
				const b = py[other]! >= oy + half ? 1 : 0;
				const k = pz[other]! >= oz + half ? 1 : 0;
				child[split * 8 + (k << 2) + (b << 1) + r] = c;
				cell = split;
			}
		}
	};

	const leafCharge = (point: number): number => {
		let sum = 0;
		for (let p = point; p >= 0; p = nextPoint[p]!) sum += charge;
		return sum;
	};

	/** Children always have a higher index than their parent, so one backward pass is bottom-up. */
	const accumulate = (): void => {
		for (let cell = cells - 1; cell >= 0; cell--) {
			let strength = 0;
			let weight = 0;
			let x = 0;
			let y = 0;
			let z = 0;
			for (let k = cell * 8, end = k + 8; k < end; k++) {
				const c = child[k]!;
				if (c === 0) continue;
				if (c > 0) {
					const q = value[c]!;
					const w = Math.abs(q);
					strength += q;
					weight += w;
					x += w * cx[c]!;
					y += w * cy[c]!;
					z += w * cz[c]!;
				} else {
					const p = -c - 1;
					const q = leafCharge(p);
					const w = Math.abs(q);
					strength += q;
					weight += w;
					x += w * px[p]!;
					y += w * py[p]!;
					z += w * pz[p]!;
				}
			}
			cx[cell] = x / weight;
			cy[cell] = y / weight;
			cz[cell] = z / weight;
			value[cell] = strength * CELL_SCALE;
		}
	};

	const jiggle = (): number => (random() - 0.5) * 1e-6;

	const force = ((alpha: number): void => {
		const n = nodes.length;
		if (n === 0 || charge === 0) return;
		let minX = Infinity, minY = Infinity, minZ = Infinity;
		let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
		for (let i = 0; i < n; i++) {
			const node = nodes[i]!;
			const x = (px[i] = node.x ?? 0);
			const y = (py[i] = node.y ?? 0);
			const z = (pz[i] = node.z ?? 0);
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
			if (z < minZ) minZ = z;
			if (z > maxZ) maxZ = z;
		}
		if (!Number.isFinite(minX + maxX + minY + maxY + minZ + maxZ)) return;
		const x0 = Math.floor(minX);
		const y0 = Math.floor(minY);
		const z0 = Math.floor(minZ);
		let size = 1;
		while (maxX >= x0 + size || maxY >= y0 + size || maxZ >= z0 + size) size *= 2;
		build(n, x0, y0, z0, size);
		accumulate();

		for (let i = 0; i < n; i++) {
			const nx = px[i]!;
			const ny = py[i]!;
			const nz = pz[i]!;
			if (!Number.isFinite(nx + ny + nz)) continue;
			let vx = 0;
			let vy = 0;
			let vz = 0;
			let top = 0;
			stack[0] = 0;
			stackSize[0] = size;
			while (top >= 0) {
				const cell = stack[top]!;
				const w = stackSize[top]!;
				top--;
				let x = cx[cell]! - nx;
				let y = cy[cell]! - ny;
				let z = cz[cell]! - nz;
				let l = x * x + y * y + z * z;
				if ((w * w) / THETA2 < l) {
					if (l < distanceMax2) {
						if (x === 0) l += (x = jiggle()) * x;
						if (y === 0) l += (y = jiggle()) * y;
						if (z === 0) l += (z = jiggle()) * z;
						if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
						const k = (value[cell]! * alpha) / l;
						vx += x * k;
						vy += y * k;
						vz += z * k;
					}
					continue;
				}
				const half = w / 2;
				for (let s = cell * 8, end = s + 8; s < end; s++) {
					const c = child[s]!;
					if (c === 0) continue;
					if (c > 0) {
						if (++top === stack.length) {
							const a = new Int32Array(top * 2);
							a.set(stack);
							stack = a;
							const b = new Float64Array(top * 2);
							b.set(stackSize);
							stackSize = b;
						}
						stack[top] = c;
						stackSize[top] = half;
						continue;
					}
					for (let p = -c - 1; p >= 0; p = nextPoint[p]!) {
						if (p === i) continue;
						let dx = px[p]! - nx;
						let dy = py[p]! - ny;
						let dz = pz[p]! - nz;
						let d = dx * dx + dy * dy + dz * dz;
						if (d >= distanceMax2) continue;
						if (dx === 0) d += (dx = jiggle()) * dx;
						if (dy === 0) d += (dy = jiggle()) * dy;
						if (dz === 0) d += (dz = jiggle()) * dz;
						if (d < DISTANCE_MIN2) d = Math.sqrt(DISTANCE_MIN2 * d);
						const k = (charge * alpha) / d;
						vx += dx * k;
						vy += dy * k;
						vz += dz * k;
					}
				}
			}
			const node = nodes[i]!;
			node.vx = (node.vx ?? 0) + vx;
			node.vy = (node.vy ?? 0) + vy;
			node.vz = (node.vz ?? 0) + vz;
		}
	}) as ChargeForce;

	force.initialize = (ns: SimNode[], ...args: unknown[]): void => {
		nodes = ns;
		random = (args.find((a) => typeof a === 'function') as (() => number) | undefined) ?? Math.random;
		px = new Float64Array(ns.length);
		py = new Float64Array(ns.length);
		pz = new Float64Array(ns.length);
		nextPoint = new Int32Array(ns.length);
		const want = Math.max(ns.length, 256);
		if (capacity < want) {
			capacity = want;
			child = new Int32Array(capacity * 8);
			cx = new Float64Array(capacity);
			cy = new Float64Array(capacity);
			cz = new Float64Array(capacity);
			value = new Float64Array(capacity);
		}
	};
	force.strength = (v: number): ChargeForce => {
		charge = v;
		return force;
	};
	return force;
}
