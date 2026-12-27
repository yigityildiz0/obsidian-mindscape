import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	LineBasicMaterial,
	LineSegments,
	NormalBlending,
	Points,
	ShaderMaterial,
	Vector3,
} from 'three';
import type { Object3D } from 'three';
import type { PulseStyle } from '../integrations/agentPulse';
import { arcPoint, CURVE_BOW } from './linkCurves';

/**
 * Native Agent Pulse effects (Mindscape): halos, expanding rings, comets along links with a trail,
 * dashed "jump" arcs, constellation lines, heat glow and synapse edge flashes.
 * Two pooled draw calls (one Points, one LineSegments) with preallocated buffers; no per-effect
 * THREE objects. update() returns immediately while nothing is alive.
 */

export interface PulseHost {
	addObject(obj: Object3D): void;
	removeObject(obj: Object3D): void;
	nodePosition(i: number, out: Vector3): Vector3;
	nodeRadius(i: number): number;
	/** Current link curvature slider (0..1); comets follow the rendered arc. */
	linkCurvature(): number;
	/** Physical pixels per world unit at distance 1 (same scale the node shader uses). */
	pixelScale(): number;
}

export interface PulseInput {
	node: number;
	lane: string;
	color: string;
	linkedToPrev: boolean;
	/** The agent changed the note: rings and sparks close in on it instead of opening. */
	writes?: boolean;
	style: PulseStyle;
}

type EffectKind = 'halo' | 'ring' | 'comet' | 'jump' | 'flash' | 'lock' | 'beam' | 'spark' | 'orbit';

interface Effect {
	kind: EffectKind;
	node: number;
	from: number;
	color: Color;
	age: number;
	dur: number;
	intensity: number;
	still: boolean;
	inward: boolean;
}

interface Lane {
	nodes: number[];
	color: Color;
	/** performance.now() of the last event; a lane forgets its trail after 3 × duration. */
	last: number;
	dur: number;
	intensity: number;
	lines: boolean;
}

export const MAX_EFFECTS = 96;
const MAX_LANES = 16;
const LANE_MEMORY = 6;
const TRAIL = 10;
const JUMP_DOTS = 14;
const FLASH_SEGS = 12;
const SPARKS = 18;
const BEAM_GLOWS = 16;
const MOONS = 3;
const MOON_TRAIL = 6;
const MAX_POINTS = MAX_EFFECTS * 20 + MAX_EFFECTS; // the richest effect (orbit, sparks) + heat glows
const MAX_SEGMENTS = MAX_EFFECTS * FLASH_SEGS + MAX_LANES * LANE_MEMORY;

const KIND_GLOW = 0;
const KIND_RING = 1;
const KIND_DOT = 2;
const KIND_LOCK = 3;

const VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute float aKind;
attribute vec3 aColor;
uniform float uPixelScale;
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vPx;
void main() {
	vec4 mv = modelViewMatrix * vec4(position, 1.0);
	gl_Position = projectionMatrix * mv;
	gl_PointSize = clamp(aSize * uPixelScale / max(-mv.z, 0.001), 1.0, 640.0);
	vColor = aColor;
	vAlpha = aAlpha;
	vKind = aKind;
	vPx = gl_PointSize;
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vPx;
void main() {
	vec2 p = gl_PointCoord * 2.0 - 1.0;
	float d = length(p);
	if (d > 1.0 && vKind < 2.5) discard;
	float px = 2.0 / vPx;
	float a;
	if (vKind < 0.5) a = exp(-d * d * 3.5) * (1.0 - smoothstep(0.85, 1.0, d));
	else if (vKind < 1.5) {
		// a crisp line with a soft skirt
		float e = abs(d - 0.86);
		a = smoothstep(px * 2.2, px * 0.8, e) + 0.35 * smoothstep(0.13, 0.0, e);
	} else if (vKind < 2.5) a = exp(-d * d * 6.0);
	else {
		// target lock: four corner brackets, the fraction of vKind turns them
		float r = (vKind - 3.0) * 6.2831853;
		vec2 q = abs(mat2(cos(r), -sin(r), sin(r), cos(r)) * p);
		float side = abs(max(q.x, q.y) - 0.66);
		a = smoothstep(px * 2.4, px * 1.0, side) * step(0.38, min(q.x, q.y));
	}
	gl_FragColor = vec4(vColor, vAlpha * a);
	// no-ops inside the composer; color-correct when the Low tier renders straight to the canvas
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

function easeOut(t: number): number {
	return 1 - (1 - t) * (1 - t);
}

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class PulseLayer {
	private effects: Effect[] = [];
	private heat = new Map<number, { heat: number; color: Color; tau: number }>();
	private lanes = new Map<string, Lane>();
	private reducedMotion = false;
	private visible = false;

	private points: Points;
	private pointGeo: BufferGeometry;
	private pointMat: ShaderMaterial;
	private pPos = new Float32Array(MAX_POINTS * 3);
	private pCol = new Float32Array(MAX_POINTS * 3);
	private pSize = new Float32Array(MAX_POINTS);
	private pAlpha = new Float32Array(MAX_POINTS);
	private pKind = new Float32Array(MAX_POINTS);
	private pCount = 0;

	private lines: LineSegments;
	private lineGeo: BufferGeometry;
	private lineMat: LineBasicMaterial;
	private lPos = new Float32Array(MAX_SEGMENTS * 2 * 3);
	private lCol = new Float32Array(MAX_SEGMENTS * 2 * 4);
	private lCount = 0;

	private a = new Vector3();
	private b = new Vector3();
	private q = { x: 0, y: 0, z: 0 };

	constructor(private host: PulseHost) {
		this.pointGeo = new BufferGeometry();
		this.pointGeo.setAttribute('position', new BufferAttribute(this.pPos, 3).setUsage(DynamicDrawUsage));
		this.pointGeo.setAttribute('aColor', new BufferAttribute(this.pCol, 3).setUsage(DynamicDrawUsage));
		this.pointGeo.setAttribute('aSize', new BufferAttribute(this.pSize, 1).setUsage(DynamicDrawUsage));
		this.pointGeo.setAttribute('aAlpha', new BufferAttribute(this.pAlpha, 1).setUsage(DynamicDrawUsage));
		this.pointGeo.setAttribute('aKind', new BufferAttribute(this.pKind, 1).setUsage(DynamicDrawUsage));
		this.pointMat = new ShaderMaterial({
			vertexShader: VERT,
			fragmentShader: FRAG,
			uniforms: { uPixelScale: { value: 1 } },
			transparent: true,
			depthTest: false,
			depthWrite: false,
			blending: AdditiveBlending,
		});
		this.points = new Points(this.pointGeo, this.pointMat);
		this.points.frustumCulled = false;
		this.points.renderOrder = 20;
		this.points.visible = false;

		this.lineGeo = new BufferGeometry();
		this.lineGeo.setAttribute('position', new BufferAttribute(this.lPos, 3).setUsage(DynamicDrawUsage));
		this.lineGeo.setAttribute('color', new BufferAttribute(this.lCol, 4).setUsage(DynamicDrawUsage));
		this.lineMat = new LineBasicMaterial({
			fog: false,
			vertexColors: true,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			blending: AdditiveBlending,
		});
		this.lines = new LineSegments(this.lineGeo, this.lineMat);
		this.lines.frustumCulled = false;
		this.lines.renderOrder = 19;
		this.lines.visible = false;

		host.addObject(this.lines);
		host.addObject(this.points);
	}

	/** Light backgrounds (paper, light ink) need normal blending: additive light vanishes on white. */
	setLightMode(light: boolean): void {
		const blending = light ? NormalBlending : AdditiveBlending;
		if (this.pointMat.blending === blending) return;
		this.pointMat.blending = blending;
		this.lineMat.blending = blending;
		this.pointMat.needsUpdate = true;
		this.lineMat.needsUpdate = true;
	}

	setReducedMotion(on: boolean): void {
		this.reducedMotion = on;
	}

	get alive(): boolean {
		if (this.effects.length > 0 || this.heat.size > 0) return true;
		const now = performance.now();
		for (const lane of this.lanes.values()) {
			if (lane.lines && lane.nodes.length > 1 && now - lane.last < lane.dur * 3000) return true;
		}
		return false;
	}

	/** Live effects + heat glows (never above MAX_EFFECTS). */
	get liveCount(): number {
		return this.effects.length + this.heat.size;
	}

	/** Node indices change on data rebuild: drop everything that refers to them. */
	clear(): void {
		this.effects.length = 0;
		this.heat.clear();
		this.lanes.clear();
		this.hide();
	}

	push(input: PulseInput): void {
		const { node, style } = input;
		const color = new Color(input.color);
		const dur = style.durationMs / 1000;
		const I = style.intensity;
		const lane = this.touchLane(input.lane, color, dur, I, style.name === 'constellation' && !this.reducedMotion);
		const prev = lane.nodes.length > 0 ? lane.nodes[lane.nodes.length - 1]! : -1;
		if (prev !== node) {
			lane.nodes.push(node);
			if (lane.nodes.length > LANE_MEMORY) lane.nodes.shift();
		}

		if (this.reducedMotion) {
			this.add('halo', node, node, color, dur, I, true);
			return;
		}
		const name = style.name;
		const hasPrev = prev >= 0 && prev !== node;
		const inward = input.writes === true;
		if (name === 'minimal' || name === 'comet' || name === 'synapse' || name === 'constellation' || name === 'beam') this.add('halo', node, node, color, dur, I, false);
		if (name === 'comet' || name === 'ripple') this.add('ring', node, node, color, dur, I, false, inward);
		if (name === 'ripple') this.add('ring', node, node, color, dur * 1.45, I * 0.7, false, inward);
		if (name === 'target') this.add('lock', node, node, color, dur, I, false, inward);
		if (name === 'spark') this.add('spark', node, node, color, dur, I, false, inward);
		if (name === 'orbit') this.add('orbit', node, node, color, dur * 1.6, I, false, inward);
		if (name === 'heat') {
			const h = this.heat.get(node);
			if (h) {
				h.heat = Math.min(h.heat + 0.45 * I, 2.5);
				h.color.lerp(color, 0.5);
			} else {
				this.heat.set(node, { heat: 0.55 * I, color: color.clone(), tau: dur * 1.5 });
				if (this.heat.size > MAX_EFFECTS / 2) this.dropCoolest();
			}
		}
		if (hasPrev && name === 'beam') this.add('beam', node, prev, color, dur, I, false, inward);
		else if (hasPrev && name !== 'minimal' && name !== 'ripple' && name !== 'orbit') {
			if (input.linkedToPrev) {
				this.add('comet', node, prev, color, dur, I, false);
				if (name === 'synapse') this.add('flash', node, prev, color, dur, I, false);
			} else {
				this.add('jump', node, prev, color, dur, I, false);
			}
		}
	}

	private touchLane(key: string, color: Color, dur: number, intensity: number, lines: boolean): Lane {
		const now = performance.now();
		let lane = this.lanes.get(key);
		if (lane && now - lane.last > lane.dur * 3000) lane.nodes.length = 0; // stale trail: no comet across the graph
		if (!lane) {
			if (this.lanes.size >= MAX_LANES) {
				let oldest: string | null = null;
				let last = Infinity;
				for (const [k, l] of this.lanes) if (l.last < last) [oldest, last] = [k, l.last];
				if (oldest !== null) this.lanes.delete(oldest);
			}
			lane = { nodes: [], color, last: now, dur, intensity, lines };
			this.lanes.set(key, lane);
		}
		lane.color = color;
		lane.last = now;
		lane.dur = dur;
		lane.intensity = intensity;
		lane.lines = lines;
		return lane;
	}

	private add(kind: EffectKind, node: number, from: number, color: Color, dur: number, intensity: number, still: boolean, inward = false): void {
		// heat glows share the live-effect budget (MAX_EFFECTS in total)
		let recycled: Effect | undefined;
		while (this.effects.length > 0 && this.effects.length >= MAX_EFFECTS - this.heat.size) recycled = this.effects.shift();
		const e: Effect = recycled ?? { kind, node, from, color, age: 0, dur, intensity, still, inward };
		e.kind = kind;
		e.node = node;
		e.from = from;
		e.color = color;
		e.age = 0;
		e.dur = Math.max(dur, 0.3);
		e.intensity = intensity;
		e.still = still;
		e.inward = inward;
		this.effects.push(e);
	}

	private dropCoolest(): void {
		let key = -1;
		let min = Infinity;
		for (const [k, h] of this.heat) if (h.heat < min) [key, min] = [k, h.heat];
		this.heat.delete(key);
	}

	/** Advance and rebuild buffers; zero work while nothing is alive. */
	update(deltaS: number): void {
		if (!this.alive) {
			if (this.visible) this.hide();
			return;
		}
		const dt = Math.min(Math.max(deltaS, 0), 0.1);
		this.pCount = 0;
		this.lCount = 0;
		this.pointMat.uniforms['uPixelScale']!.value = this.host.pixelScale();
		const bow = this.host.linkCurvature() * CURVE_BOW;

		let w = 0;
		for (let i = 0; i < this.effects.length; i++) {
			const e = this.effects[i]!;
			e.age += dt;
			if (e.age >= e.dur) continue;
			this.effects[w++] = e;
			this.draw(e, bow);
		}
		this.effects.length = w;

		for (const [k, h] of this.heat) {
			h.heat *= Math.exp(-dt / h.tau);
			if (h.heat < 0.03) {
				this.heat.delete(k);
				continue;
			}
			const r = this.host.nodeRadius(k);
			this.host.nodePosition(k, this.a);
			this.point(this.a, h.color, r * (5 + 4 * Math.min(h.heat, 2)), Math.min(h.heat, 1) * 0.85, KIND_GLOW);
		}

		const now = performance.now();
		for (const lane of this.lanes.values()) {
			const life = lane.dur * 3000;
			const idle = now - lane.last;
			if (!lane.lines || lane.nodes.length < 2 || idle >= life) continue;
			const alpha = 0.45 * lane.intensity * (1 - idle / life);
			for (let j = 1; j < lane.nodes.length; j++) {
				this.host.nodePosition(lane.nodes[j - 1]!, this.a);
				this.host.nodePosition(lane.nodes[j]!, this.b);
				this.segment(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, lane.color, alpha);
			}
		}

		this.flush();
	}

	private draw(e: Effect, bow: number): void {
		const t = e.age / e.dur;
		const I = e.intensity;
		const r = this.host.nodeRadius(e.node);
		const fadeIn = clamp01(t / 0.08);
		switch (e.kind) {
			case 'halo': {
				this.host.nodePosition(e.node, this.a);
				const grow = e.still ? 1 : 0.85 + 0.3 * easeOut(t);
				this.point(this.a, e.color, r * 7 * (0.7 + 0.3 * Math.min(I, 1.5)) * grow, Math.min(1, 0.9 * I) * fadeIn * Math.pow(1 - t, 1.5), KIND_GLOW);
				return;
			}
			case 'ring': {
				this.host.nodePosition(e.node, this.a);
				const open = e.inward ? 1 - easeOut(t) : easeOut(t);
				this.point(this.a, e.color, r * (3 + 14 * open) * (0.8 + 0.2 * I), Math.min(1, 0.8 * I) * (1 - t) * fadeIn, KIND_RING);
				return;
			}
			case 'comet': {
				this.host.nodePosition(e.from, this.a);
				this.host.nodePosition(e.node, this.b);
				const travel = 0.55;
				const u = clamp01(t / travel);
				const tail = 1 - clamp01((t - travel) / (1 - travel));
				for (let k = 0; k <= TRAIL; k++) {
					const uk = u - k * 0.035;
					if (uk < 0) break;
					arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, bow, uk, this.q);
					const fall = 1 - k / (TRAIL + 1);
					this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (k === 0 ? 3.6 : 2.2 * fall) * (0.8 + 0.2 * I), Math.min(1, I) * fall * tail, k === 0 ? KIND_GLOW : KIND_DOT);
				}
				return;
			}
			case 'jump': {
				this.host.nodePosition(e.from, this.a);
				this.host.nodePosition(e.node, this.b);
				const reveal = clamp01(t / 0.35);
				const alpha = 0.35 * Math.min(I, 1.5) * (1 - t);
				for (let k = 0; k <= JUMP_DOTS; k++) {
					const uk = k / JUMP_DOTS;
					if (uk > reveal) break;
					arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, 0.35, uk, this.q);
					this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * 1.3, alpha, KIND_DOT);
				}
				return;
			}
			case 'lock': {
				// brackets close in from outside, snap at a third of the time, hold, let go
				this.host.nodePosition(e.node, this.a);
				const snap = easeOut(clamp01(t / 0.34));
				const go = clamp01((t - 0.7) / 0.3);
				const alpha = Math.min(1, I) * fadeIn * (1 - go);
				this.point(this.a, e.color, r * (16 - 10.5 * snap + 3 * go), alpha, KIND_LOCK + 0.125 * (1 - snap));
				this.point(this.a, e.color, r * (4.2 + (e.inward ? 2.4 : 1.2) * Math.sin(Math.PI * clamp01((t - 0.3) / 0.4))), alpha * snap * 0.8, KIND_RING);
				if (t > 0.3) this.point(this.a, e.color, r * 6, 0.7 * alpha * Math.pow(1 - clamp01((t - 0.3) / 0.5), 2), KIND_GLOW);
				return;
			}
			case 'beam': {
				// the whole way charges up from the last note, holds as one bright line, then drains into the new one
				this.host.nodePosition(e.from, this.a);
				this.host.nodePosition(e.node, this.b);
				const head = easeOut(clamp01(t / 0.32));
				const tail = Math.pow(clamp01((t - 0.55) / 0.45), 1.6);
				const flicker = 0.88 + 0.12 * Math.sin(e.age * 34);
				let px = 0;
				let py = 0;
				let pz = 0;
				for (let k = 0; k <= FLASH_SEGS; k++) {
					arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, bow, tail + ((head - tail) * k) / FLASH_SEGS, this.q);
					if (k > 0 && head > tail) this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, Math.min(1, I) * flicker);
					px = this.q.x;
					py = this.q.y;
					pz = this.q.z;
				}
				for (let k = 0; k <= BEAM_GLOWS; k++) {
					arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, bow, tail + ((head - tail) * k) / BEAM_GLOWS, this.q);
					this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (k === BEAM_GLOWS ? 4.4 : 2.4), Math.min(1, I) * (k === BEAM_GLOWS ? 0.95 : 0.3) * flicker * (1 - tail * tail), KIND_GLOW);
				}
				return;
			}
			case 'spark': {
				// reading throws sparks out in every direction, writing pulls them in
				this.host.nodePosition(e.node, this.a);
				const u = e.inward ? 1 - easeOut(clamp01(t / 0.7)) : easeOut(t);
				this.point(this.a, e.color, r * 6, Math.min(1, 0.9 * I) * (e.inward ? clamp01((t - 0.45) / 0.2) * (1 - t) * 1.6 : Math.pow(1 - t, 3)), KIND_GLOW);
				for (let k = 0; k < SPARKS; k++) {
					const y = 1 - (2 * (k + 0.5)) / SPARKS;
					const ring = Math.sqrt(1 - y * y);
					const turn = k * 2.399963 + e.node;
					const reach = r * (3 + 8 * u) * (0.6 + 0.4 * Math.abs(Math.sin(k * 7.3 + e.node)));
					this.pointXYZ(this.a.x + Math.cos(turn) * ring * reach, this.a.y + y * reach, this.a.z + Math.sin(turn) * ring * reach, e.color, r * 1.5 * (1 - 0.5 * t), Math.min(1, I) * fadeIn * (1 - t), KIND_DOT);
				}
				return;
			}
			case 'orbit': {
				// small moons on tilted tracks around the note
				this.host.nodePosition(e.node, this.a);
				const alpha = Math.min(1, I) * fadeIn * (1 - Math.pow(t, 3));
				const reach = r * (e.inward ? 5.5 - 3 * easeOut(t) : 2.8 + 1.6 * easeOut(t));
				this.point(this.a, e.color, r * 5, 0.4 * alpha, KIND_GLOW);
				for (let m = 0; m < MOONS; m++) {
					const tilt = (m * Math.PI) / MOONS + 0.35;
					for (let k = 0; k < MOON_TRAIL; k++) {
						const w = e.age * (3.4 + 0.5 * m) - k * 0.17 + m * 2.1;
						const c = Math.cos(w) * reach;
						const s = Math.sin(w) * reach;
						const fall = 1 - k / MOON_TRAIL;
						this.pointXYZ(this.a.x + c * Math.cos(tilt), this.a.y + s * 0.92, this.a.z + c * Math.sin(tilt), e.color, r * (k === 0 ? 2 : 1.3 * fall), alpha * fall, KIND_DOT);
					}
				}
				return;
			}
			case 'flash': {
				this.host.nodePosition(e.from, this.a);
				this.host.nodePosition(e.node, this.b);
				const alpha = Math.min(1, I) * Math.pow(1 - t, 2) * clamp01(t / 0.05);
				let px = this.a.x;
				let py = this.a.y;
				let pz = this.a.z;
				for (let k = 1; k <= FLASH_SEGS; k++) {
					arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, bow, k / FLASH_SEGS, this.q);
					this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, alpha);
					px = this.q.x;
					py = this.q.y;
					pz = this.q.z;
				}
				return;
			}
		}
	}

	private point(p: Vector3, c: Color, size: number, alpha: number, kind: number): void {
		this.pointXYZ(p.x, p.y, p.z, c, size, alpha, kind);
	}

	private pointXYZ(x: number, y: number, z: number, c: Color, size: number, alpha: number, kind: number): void {
		if (this.pCount >= MAX_POINTS || alpha <= 0.002) return;
		const i = this.pCount++;
		this.pPos[i * 3] = x;
		this.pPos[i * 3 + 1] = y;
		this.pPos[i * 3 + 2] = z;
		this.pCol[i * 3] = c.r;
		this.pCol[i * 3 + 1] = c.g;
		this.pCol[i * 3 + 2] = c.b;
		this.pSize[i] = size;
		this.pAlpha[i] = alpha;
		this.pKind[i] = kind;
	}

	private segment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: Color, alpha: number): void {
		if (this.lCount >= MAX_SEGMENTS || alpha <= 0.002) return;
		const v = this.lCount++ * 2;
		this.lPos.set([ax, ay, az, bx, by, bz], v * 3);
		this.lCol.set([c.r, c.g, c.b, alpha, c.r, c.g, c.b, alpha], v * 4);
	}

	private flush(): void {
		for (const name of ['position', 'aColor', 'aSize', 'aAlpha', 'aKind']) {
			(this.pointGeo.getAttribute(name) as BufferAttribute).needsUpdate = true;
		}
		(this.lineGeo.getAttribute('position') as BufferAttribute).needsUpdate = true;
		(this.lineGeo.getAttribute('color') as BufferAttribute).needsUpdate = true;
		this.pointGeo.setDrawRange(0, this.pCount);
		this.lineGeo.setDrawRange(0, this.lCount * 2);
		this.points.visible = this.pCount > 0;
		this.lines.visible = this.lCount > 0;
		this.visible = this.points.visible || this.lines.visible;
	}

	private hide(): void {
		this.points.visible = false;
		this.lines.visible = false;
		this.visible = false;
	}

	dispose(): void {
		this.clear();
		this.host.removeObject(this.points);
		this.host.removeObject(this.lines);
		this.pointGeo.dispose();
		this.pointMat.dispose();
		this.lineGeo.dispose();
		this.lineMat.dispose();
	}
}
