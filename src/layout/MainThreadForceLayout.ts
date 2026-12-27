import { forceLink, forceSimulation, forceX, forceY, forceZ } from 'd3-force-3d';
import type { SimLink, SimNode, Simulation } from 'd3-force-3d';
import type { GraphData, LayoutParams } from '../types';
import type { LayoutEngine } from './LayoutEngine';
import { CHARGE_DISTANCE_MAX, forceCharge, type ChargeForce } from './chargeForce';
import { cortexGroups, cortexRadius, forceCortex, forceRadialCore, forceSpiral } from './galaxyForces';
import { clusterLinkFactor, forceClusters, type ClusterPlan } from './clusters';

interface LNode extends SimNode {
	x: number;
	y: number;
	z: number;
}

export class MainThreadForceLayout implements LayoutEngine {
	positions: Float32Array = new Float32Array(0);

	private sim: Simulation<LNode> | null = null;
	private simNodes: LNode[] = [];
	private degrees: number[] = [];
	private groups: Int32Array = new Int32Array(0);
	private clusters: ClusterPlan | null = null;
	private pinnedIdx = -1;
	private settled = true;
	private _ticks = 0;

	get ticks(): number {
		return this._ticks;
	}

	init(data: GraphData, positions: Float32Array, params: LayoutParams, initialAlpha = 1): void {
		this.dispose();
		this.positions = positions;
		this.degrees = data.nodes.map((n) => Math.max(n.degree, 1));
		this.groups = cortexGroups(data.nodes);
		this.clusters = data.clusters ?? null;
		this.simNodes = data.nodes.map((_, i) => ({
			x: positions[i * 3] ?? 0,
			y: positions[i * 3 + 1] ?? 0,
			z: positions[i * 3 + 2] ?? 0,
		}));
		const links: SimLink<LNode>[] = data.links.map((l) => ({ source: l.source, target: l.target }));
		this.pinnedIdx = -1;
		this.applyPin(params.pinnedIndex);

		// forceSimulation 创建即自启动内部 timer——立刻 stop，改由渲染循环逐帧驱动
		this.sim = forceSimulation(this.simNodes, 3)
			.alphaDecay(1 - Math.pow(0.001, 1 / 300))
			.velocityDecay(params.velocityDecay)
			.force('link', forceLink<LNode>(links).distance(params.linkDistance).strength(this.linkStrengthFn(params.linkStrength, params.cluster)))
			.force('charge', forceCharge(params.charge, CHARGE_DISTANCE_MAX))
			.force('x', forceX<LNode>(0).strength(params.centerPull))
			.force('y', forceY<LNode>(0).strength(params.centerPull + params.flatten))
			.force('z', forceZ<LNode>(0).strength(params.centerPull))
			.force('core', forceRadialCore(params.coreGravity, this.degrees))
			.force('spiral', forceSpiral(params.spiral))
			.force('cortex', forceCortex(params.cortex, this.groups, this.degrees, cortexRadius(this.simNodes.length)))
			.force('clusters', forceClusters(params.cluster ?? 0, this.clusters))
			.stop();
		this.sim.alpha(initialAlpha);
		this._ticks = 0;
		this.settled = false;
	}

	/** d3 默认 strength = 1/min(端点连接数)，倍率叠加其上（保持枢纽不被拉爆的特性） */
	private linkStrengthFn(mult: number, cluster = 0): (link: SimLink<LNode>) => number {
		const factor = clusterLinkFactor(cluster, this.clusters);
		const degrees = this.degrees;
		return (link) => {
			const s = typeof link.source === 'number' ? link.source : (link.source.index ?? 0);
			const t = typeof link.target === 'number' ? link.target : (link.target.index ?? 0);
			const base = 1 / Math.min(degrees[s] ?? 1, degrees[t] ?? 1);
			return Math.min(base * mult, 1) * factor(link);
		};
	}

	private applyPin(index?: number): void {
		const next = index !== undefined && index >= 0 && index < this.simNodes.length ? index : -1;
		if (next === this.pinnedIdx) return;
		if (this.pinnedIdx >= 0) {
			const prev = this.simNodes[this.pinnedIdx];
			if (prev) {
				prev.fx = undefined;
				prev.fy = undefined;
				prev.fz = undefined;
			}
		}
		this.pinnedIdx = next;
		if (next >= 0) {
			const n = this.simNodes[next];
			if (n) {
				n.x = 0;
				n.y = 0;
				n.z = 0;
				n.vx = 0;
				n.vy = 0;
				n.vz = 0;
				n.fx = 0;
				n.fy = 0;
				n.fz = 0;
			}
		}
	}

	updateParams(params: LayoutParams): void {
		const sim = this.sim;
		if (!sim) return;
		this.applyPin(params.pinnedIndex);
		(sim.force('charge') as ChargeForce | undefined)?.strength(params.charge);
		const link = sim.force('link') as import('d3-force-3d').LinkForce<LNode> | undefined;
		link?.distance(params.linkDistance);
		link?.strength(this.linkStrengthFn(params.linkStrength, params.cluster));
		(sim.force('x') as import('d3-force-3d').PositionForce<LNode> | undefined)?.strength(params.centerPull);
		(sim.force('y') as import('d3-force-3d').PositionForce<LNode> | undefined)?.strength(params.centerPull + params.flatten);
		(sim.force('z') as import('d3-force-3d').PositionForce<LNode> | undefined)?.strength(params.centerPull);
		sim.force('core', forceRadialCore(params.coreGravity, this.degrees));
		sim.force('spiral', forceSpiral(params.spiral));
		sim.force('cortex', forceCortex(params.cortex, this.groups, this.degrees, cortexRadius(this.simNodes.length)));
		sim.force('clusters', forceClusters(params.cluster ?? 0, this.clusters));
		this.reheat(0.5);
	}

	step(): boolean {
		const sim = this.sim;
		if (!sim || this.settled) return false;
		sim.tick();
		this._ticks++;
		const pos = this.positions;
		const nodes = this.simNodes;
		for (let i = 0; i < nodes.length; i++) {
			const n = nodes[i];
			if (!n) continue;
			pos[i * 3] = n.x;
			pos[i * 3 + 1] = n.y;
			pos[i * 3 + 2] = n.z;
		}
		if (sim.alpha() < sim.alphaMin()) this.settled = true;
		return !this.settled;
	}

	isSettled(): boolean {
		return this.settled;
	}

	reheat(alpha = 0.3): void {
		if (!this.sim) return;
		this.sim.alpha(Math.max(this.sim.alpha(), alpha));
		this.settled = false;
	}

	dispose(): void {
		this.sim?.stop();
		this.sim = null;
		this.simNodes = [];
		this.settled = true;
	}
}
