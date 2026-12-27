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
import { SIGNATURES, type PulseStyle, type Signature } from '../integrations/agentPulse';
import { alongPath, lengths } from '../layout/forms/routes';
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
	/** Way along the threads of the open form (x,y,z …), null = follow the link. */
	route?(from: number, to: number): Float32Array | null;
	/** Signature line of the note's topic (its arc, coast, petal edge …). */
	accent?(node: number): Float32Array | null;
	/** World size that looks the same from any distance: signals must be found from afar too. */
	unit?(): number;
	/** Axis the open form turns around, through its middle. */
	axis?(): { centre: Vector3; axis: Vector3 };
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

type EffectKind = 'halo' | 'ring' | 'comet' | 'jump' | 'flash' | 'lock' | 'beam' | 'spark' | 'orbit' | Signature;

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
	path: Float32Array | null;
	run: Float32Array | null;
	accent: Float32Array | null;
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
const MAX_POINTS = MAX_EFFECTS * 64; // the richest effect (orbit, sparks) + heat glows
const MAX_SEGMENTS = MAX_EFFECTS * 64 + MAX_LANES * LANE_MEMORY;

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

const UP = new Vector3(0, 1, 0);
const GOLDEN = 2.399963;

function easeOut(t: number): number {
	return 1 - (1 - t) * (1 - t);
}

function easeInOut(t: number): number {
	return t * t * (3 - 2 * t);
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
	private p2 = { x: 0, y: 0, z: 0 };
	private side = new Vector3();
	private lift = new Vector3();
	private white = new Color('#ffffff');
	private tint = new Color();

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
		if ((SIGNATURES as readonly string[]).includes(name)) {
			this.add(name as Signature, node, prev >= 0 ? prev : node, color, dur * 1.25, I, false, input.writes === true);
			return;
		}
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
		const e: Effect = recycled ?? { kind, node, from, color, age: 0, dur, intensity, still, inward, path: null, run: null, accent: null };
		e.kind = kind;
		e.node = node;
		e.from = from;
		e.color = color;
		e.age = 0;
		e.dur = Math.max(dur, 0.3);
		e.intensity = intensity;
		e.still = still;
		e.inward = inward;
		const travels = kind === 'comet' || kind === 'jump' || kind === 'beam' || kind === 'flash';
		const signature = (SIGNATURES as readonly string[]).includes(kind);
		e.path = (travels || signature) && from !== node ? (this.host.route?.(from, node) ?? null) : null;
		e.run = e.path && lengths(e.path);
		e.accent = signature ? (this.host.accent?.(node) ?? null) : null;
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
		const unit = this.host.unit?.() ?? 0;
		const r = Math.max(this.host.nodeRadius(e.node), unit * 0.75);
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
				const u = easeInOut(clamp01(t / travel));
				const tail = 1 - clamp01((t - travel) / (1 - travel));
				for (let k = 0; k <= TRAIL; k++) {
					const uk = u - k * 0.035;
					if (uk < 0) break;
					this.along(e, bow, uk);
					const fall = 1 - k / (TRAIL + 1);
					this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (k === 0 ? 3.6 : 2.2 * fall) * (0.8 + 0.2 * I), Math.min(1, I) * fall * tail, k === 0 ? KIND_GLOW : KIND_DOT);
					if (k === 0) this.pointXYZ(this.q.x, this.q.y, this.q.z, this.white, r * 1.3, Math.min(1, I) * tail, KIND_DOT);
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
					this.along(e, 0.35, uk);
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
					this.along(e, bow, tail + ((head - tail) * k) / FLASH_SEGS);
					if (k > 0 && head > tail) this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, Math.min(1, I) * flicker);
					px = this.q.x;
					py = this.q.y;
					pz = this.q.z;
				}
				for (let k = 0; k <= BEAM_GLOWS; k++) {
					this.along(e, bow, tail + ((head - tail) * k) / BEAM_GLOWS);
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
					this.along(e, bow, k / FLASH_SEGS);
					this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, alpha);
					px = this.q.x;
					py = this.q.y;
					pz = this.q.z;
				}
				return;
			}
			default:
				this.drawSignature(e, bow, t, I, Math.max(r, unit));
		}
	}

	/** Point of the way from the last note: along the form's threads if there are any. */
	private along(e: Effect, bow: number, u: number): void {
		if (e.path && e.run) alongPath(e.path, e.run, u, this.q);
		else arcPoint(this.a.x, this.a.y, this.a.z, this.b.x, this.b.y, this.b.z, bow, u, this.q);
	}

	/** Part of the topic's own line, u0..u1, with a bright head. */
	private trace(e: Effect, u0: number, u1: number, alpha: number, beads: number, color = e.color): void {
		if (!e.accent || u1 <= u0 || alpha <= 0.002) return;
		const n = e.accent.length / 3 - 1;
		const steps = Math.min(Math.max(Math.ceil(n * (u1 - u0)), 2), 40);
		const at = (u: number): void => {
			const f = Math.min(u * n, n - 1e-4);
			const i = Math.floor(f);
			const k = f - i;
			const p = e.accent!;
			this.q.x = p[i * 3]! + (p[i * 3 + 3]! - p[i * 3]!) * k;
			this.q.y = p[i * 3 + 1]! + (p[i * 3 + 4]! - p[i * 3 + 1]!) * k;
			this.q.z = p[i * 3 + 2]! + (p[i * 3 + 5]! - p[i * 3 + 2]!) * k;
		};
		at(u0);
		let [px, py, pz] = [this.q.x, this.q.y, this.q.z];
		for (let s = 1; s <= steps; s++) {
			at(u0 + ((u1 - u0) * s) / steps);
			this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, color, alpha);
			[px, py, pz] = [this.q.x, this.q.y, this.q.z];
		}
		const r = Math.max(this.host.nodeRadius(e.node), this.host.unit?.() ?? 0);
		const dots = beads * 3; // a line of light, not a hairline
		for (let b = 0; b < dots; b++) {
			at(u0 + ((u1 - u0) * (b + 0.5)) / dots);
			this.pointXYZ(this.q.x, this.q.y, this.q.z, color, r * 2.2, alpha * 0.5, KIND_GLOW);
		}
	}

	/** Lit part of the way, tail..head. */
	private lit(e: Effect, bow: number, tail: number, head: number, alpha: number, beads: number, size: number): void {
		if (head <= tail || e.from === e.node) return;
		const steps = e.path ? 28 : FLASH_SEGS;
		this.along(e, bow, tail);
		let [px, py, pz] = [this.q.x, this.q.y, this.q.z];
		for (let s = 1; s <= steps; s++) {
			this.along(e, bow, tail + ((head - tail) * s) / steps);
			this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, (alpha * s) / steps);
			[px, py, pz] = [this.q.x, this.q.y, this.q.z];
		}
		const dots = beads * 2;
		for (let b = 1; b <= dots; b++) {
			this.along(e, bow, tail + ((head - tail) * b) / dots);
			this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, size * (0.5 + (0.5 * b) / dots), (alpha * 0.6 * b) / dots, KIND_GLOW);
		}
	}

	/** White-hot head of a signal: nothing else in the scene is white, so it is always the agent. */
	private head(color: Color, size: number, alpha: number): void {
		this.pointXYZ(this.q.x, this.q.y, this.q.z, color, size, alpha, KIND_GLOW);
		this.pointXYZ(this.q.x, this.q.y, this.q.z, this.white, size * 0.36, alpha, KIND_DOT);
	}

	/** The signal reached its note: one clear ring and a short flash (closing in when the note was changed). */
	private arrival(e: Effect, since: number, r: number, I: number): void {
		if (since <= 0 || since >= 1) return;
		const open = e.inward ? 1 - easeOut(since) : easeOut(since);
		this.point(this.b, e.color, r * (3 + 11 * open), Math.min(1, 0.9 * I) * (1 - since) * clamp01(since / 0.1), KIND_RING);
		this.point(this.b, e.color, r * 6.5, Math.min(1, I) * Math.pow(1 - since, 2), KIND_GLOW);
		this.point(this.b, this.white, r * 2, Math.min(1, I) * Math.pow(1 - since, 3), KIND_DOT);
	}

	/** Effects made for one look: they use its threads, its topic lines and its axis. */
	private drawSignature(e: Effect, bow: number, t: number, I: number, r: number): void {
		this.host.nodePosition(e.from, this.a);
		this.host.nodePosition(e.node, this.b);
		const moves = e.from !== e.node;
		const land = moves ? 0.46 : 0.04; // when the signal reaches the note
		const u = clamp01(t / land);
		const since = (t - land) / (1 - land);
		const s = clamp01(since);
		const out = Math.min(1, I) * (1 - s);
		const go = Math.min(1, I);
		switch (e.kind) {
			case 'relay': {
				// saltatory: it leaps from station to station, each flares up and dies away
				if (moves) {
					const stations = 7;
					const hop = easeInOut((u * stations) % 1);
					const at = Math.min((Math.floor(u * stations) + hop) / stations, 1);
					for (let k = 1; k < stations; k++) {
						const age = u * stations - k + Math.max(since, 0) * 4;
						if (age < 0) break;
						this.along(e, bow, k / stations);
						this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (3 + age * 0.7), go * Math.exp(-age * 0.8), KIND_GLOW);
						this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (2 + age * 2.2), go * 0.6 * Math.exp(-age * 1.1), KIND_RING);
					}
					if (u < 1) {
						this.lit(e, bow, Math.max(at - 0.12, 0), at, go, 0, 0);
						this.along(e, bow, at);
						this.head(e.color, r * 4.2, go);
					}
				}
				this.trace(e, 0, clamp01(s * 2.4), out * 0.9, 6);
				break;
			}
			case 'current': {
				// a shoal of lights drifts along the body, then the whole branch glows from its root
				for (let k = 0; k < 16 && moves; k++) {
					const own = clamp01(u * 1.35 - (k / 16) * 0.35);
					if (own <= 0 || s > 0.35) continue;
					this.along(e, bow, easeInOut(own));
					const wide = r * 1.6 * Math.sin(Math.PI * own);
					this.q.y += Math.sin(k * 2.4 + e.age * 3) * wide;
					this.q.z += Math.cos(k * 1.7 + e.age * 2.6) * wide;
					if (k === 0) this.head(e.color, r * 4, go * (1 - s));
					else this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * (2.2 - k * 0.07), go * (1 - k / 20), KIND_DOT);
				}
				this.trace(e, 0, easeOut(clamp01(s * 1.8)), out, 9);
				break;
			}
			case 'charge': {
				// the spoke fires, the arc of the topic fills from both ends and discharges
				const tail = clamp01(u * 1.6 - 0.6);
				if (moves && s === 0) {
					this.lit(e, bow, tail, easeOut(u), go, 8, r * 3.2);
					this.along(e, bow, easeOut(u));
					this.head(e.color, r * 4.6, go);
				}
				const fill = easeInOut(clamp01(s * 2.2));
				const drain = Math.min(1, I) * (s < 0.5 ? 1 : 1 - (s - 0.5) * 2) * (s > 0 ? 1 : 0);
				this.trace(e, 0, fill * 0.5, drain, 6);
				this.trace(e, 1 - fill * 0.5, 1, drain, 6);
				if (s > 0.42) this.arrival(e, (s - 0.42) / 0.5, r * 1.3, I);
				break;
			}
			case 'sweep': {
				// a bearing from the middle swings onto the note and holds it
				const about = this.host.axis?.();
				const c = about?.centre ?? this.a;
				const settle = easeOut(clamp01(t / 0.4));
				this.side.copy(this.b).sub(c);
				for (let k = 0; k < 7; k++) {
					const angle = (1 - settle) * (e.inward ? 1.5 : -1.5) + k * (e.inward ? 0.055 : -0.055) * (1 - settle * 0.8);
					this.lift.copy(this.side).applyAxisAngle(about?.axis ?? UP, angle);
					this.segment(c.x, c.y, c.z, c.x + this.lift.x, c.y + this.lift.y, c.z + this.lift.z, e.color, go * (1 - k / 7) * (1 - Math.pow(t, 3)) * (k === 0 ? 1 : 0.4));
				}
				if (t > 0.3) {
					const hold = clamp01((t - 0.3) / 0.7);
					this.point(this.b, e.color, r * (9 - 4 * easeOut(clamp01(hold * 3))), go * (1 - Math.pow(hold, 3)), KIND_LOCK);
					this.trace(e, 0, clamp01(hold * 2), go * (1 - hold), 0);
				}
				if (moves && s === 0) {
					this.along(e, bow, easeInOut(u));
					this.head(e.color, r * 3.4, go);
				}
				break;
			}
			case 'drop': {
				// a drop falls, flat rings run over the water
				const fall = clamp01(t / 0.22);
				if (fall < 1) {
					this.q.x = this.b.x;
					this.q.y = this.b.y + r * 26 * (1 - fall * fall);
					this.q.z = this.b.z;
					this.head(e.color, r * 3.6, go);
					this.segment(this.q.x, this.q.y, this.q.z, this.q.x, this.q.y + r * 7, this.q.z, e.color, go * 0.7);
				}
				for (let k = 0; k < 3; k++) {
					const w = clamp01((t - 0.2 - k * 0.12) / (0.8 - k * 0.12));
					if (w <= 0) continue;
					this.flatRing(this.b, UP, r * (3 + 30 * (e.inward ? 1 - easeOut(w) : easeOut(w))), e.color, go * (1 - w) * (1 - k * 0.25), 20);
				}
				if (moves && t > 0.2) this.lit(e, bow, clamp01((t - 0.5) / 0.4), clamp01((t - 0.2) / 0.35), go * 0.8 * (1 - s), 5, r * 2.4);
				break;
			}
			case 'veil': {
				// light runs along the hem of the sheet and rains down on it
				const run = easeInOut(clamp01(t / 0.7));
				this.trace(e, clamp01(run - 0.35), run, go * (1 - Math.pow(t, 4)), 7);
				for (let k = 0; k < 14; k++) {
					const drop = (t * 1.6 + k * 0.618) % 1;
					const wide = ((k * 0.618) % 1) * 2 - 1;
					this.pointXYZ(this.b.x + wide * r * 6, this.b.y + r * 13 * (e.inward ? drop - 0.5 : 0.5 - drop), this.b.z + Math.sin(k * 4.1) * r * 3, e.color, r * 1.5, go * Math.sin(Math.PI * drop) * (1 - t), KIND_DOT);
				}
				if (moves && s === 0) {
					this.lit(e, bow, clamp01(u * 1.4 - 0.4), u, go * 0.8, 6, r * 2.6);
					this.along(e, bow, u);
					this.head(e.color, r * 3.6, go);
				}
				break;
			}
			case 'pollen': {
				// the edge of the petal lights up on both sides, pollen rises from the note
				const run = easeOut(clamp01(t / 0.6));
				this.trace(e, 0, run * 0.5, go * (1 - t), 5);
				this.trace(e, 1 - run * 0.5, 1, go * (1 - t), 5);
				for (let k = 0; k < 18; k++) {
					const own = clamp01(s * 1.4 - (k / 18) * 0.4);
					if (own <= 0) continue;
					const w = k * GOLDEN + own * 2.4;
					const wide = r * (1.5 + 6 * (e.inward ? 1 - own : own));
					this.pointXYZ(this.b.x + Math.cos(w) * wide, this.b.y + r * 13 * (e.inward ? 1 - own : own) * (0.6 + 0.4 * Math.sin(k * 3.3)), this.b.z + Math.sin(w) * wide, e.color, r * 1.6 * (1 - own * 0.5), go * Math.sin(Math.PI * Math.min(own + 0.12, 1)), KIND_DOT);
				}
				if (moves && s === 0) {
					this.along(e, bow, easeInOut(u));
					this.head(e.color, r * 3.8, go);
				}
				break;
			}
			case 'packet': {
				// evenly spaced packets on the trace; the chip blinks when they arrive
				for (let k = 0; k < 6 && moves; k++) {
					const own = u * 1.45 - k * 0.09;
					if (own <= 0 || own >= 1) continue;
					this.along(e, bow, own);
					this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * 2.6, go, KIND_LOCK);
					if (k === 0) this.head(e.color, r * 3.4, go);
					else this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * 1.7, go * 0.9, KIND_DOT);
				}
				if (moves && s === 0) this.lit(e, bow, 0, clamp01(u * 1.45), go * 0.35, 0, 0);
				const blink = s > 0 && Math.floor(s * 8) % 2 === 0 ? 1 : 0.25;
				if (s > 0) this.trace(e, 0, 1, out * blink, 0);
				break;
			}
			case 'beacon': {
				// a beam from the light finds the island, the coast answers
				const about = this.host.axis?.();
				const c = about?.centre ?? this.a;
				for (let k = -2; k <= 2; k++) {
					this.side.copy(this.b).sub(c).applyAxisAngle(UP, (1 - easeOut(clamp01(t / 0.35))) * -1.1 + k * 0.022);
					this.segment(c.x, c.y, c.z, c.x + this.side.x, c.y + this.side.y, c.z + this.side.z, e.color, go * (k === 0 ? 0.9 : 0.35) * (1 - clamp01((t - 0.55) / 0.35)));
				}
				if (moves && s === 0) {
					this.along(e, bow, easeInOut(u));
					this.head(e.color, r * 3.6, go);
				}
				if (t > 0.3) this.trace(e, 0, clamp01((t - 0.3) / 0.3), go * (1 - clamp01((t - 0.3) / 0.7)), 10);
				break;
			}
			case 'pull': {
				// caught by the whirl: lights circle the way and tighten towards its end
				for (let k = 0; k < 18 && moves; k++) {
					const own = clamp01(u * 1.3 - (k / 18) * 0.3);
					if (own <= 0 || own >= 1) continue;
					const fast = own * own * (3 - 2 * own);
					this.along(e, bow, fast);
					const w = own * 16 + k * 2.1;
					const wide = r * 3.4 * (1 - own);
					this.q.x += Math.cos(w) * wide;
					this.q.y += Math.sin(w) * wide * 0.7;
					this.q.z += Math.sin(w) * wide;
					if (k === 0) this.head(e.color, r * 3.8, go);
					else this.pointXYZ(this.q.x, this.q.y, this.q.z, e.color, r * 1.7, go * (1 - k / 22), KIND_DOT);
				}
				this.trace(e, clamp01(s * 1.6 - 0.5), clamp01(s * 2.4), out, 7);
				break;
			}
			case 'span': {
				// a bridge grows from both notes, meets at the top and carries the light over
				if (moves) {
					const build = easeOut(clamp01(t / 0.34));
					const reach = this.side.copy(this.b).sub(this.a).length();
					const arch = (x: number): void => {
						this.q.x = this.a.x + (this.b.x - this.a.x) * x;
						this.q.y = this.a.y + (this.b.y - this.a.y) * x + Math.sin(Math.PI * x) * reach * 0.6;
						this.q.z = this.a.z + (this.b.z - this.a.z) * x;
					};
					const half = (x0: number, dir: number): void => {
						arch(x0);
						let [px, py, pz] = [this.q.x, this.q.y, this.q.z];
						for (let k = 1; k <= 14; k++) {
							arch(x0 + (dir * build * 0.5 * k) / 14);
							this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, go * (1 - clamp01((t - 0.75) / 0.25)));
							[px, py, pz] = [this.q.x, this.q.y, this.q.z];
						}
						this.pointXYZ(px, py, pz, e.color, r * 2.6, go * (1 - s) * (build < 1 ? 1 : 0), KIND_GLOW);
					};
					half(0, 1);
					half(1, -1);
					const ride = easeInOut(clamp01((t - 0.32) / 0.4));
					if (ride > 0 && ride < 1) {
						arch(ride);
						this.head(e.color, r * 4.2, go);
					}
				}
				if (t > 0.7 || !moves) this.arrival(e, moves ? (t - 0.7) / 0.3 : t, r, I);
				return;
			}
			case 'weave': {
				// the thread is drawn once, and the pattern repeats it all the way round
				const about = this.host.axis?.();
				const copies = about ? 6 : 1;
				const head = easeInOut(u);
				for (let m = 0; m < copies; m++) {
					let [px, py, pz] = [0, 0, 0];
					const steps = 9;
					for (let k = 0; k <= steps && moves; k++) {
						this.along(e, bow, Math.max(head - 0.45, 0) + ((head - Math.max(head - 0.45, 0)) * k) / steps);
						if (m > 0 && about) {
							this.lift.set(this.q.x, this.q.y, this.q.z).sub(about.centre).applyAxisAngle(about.axis, (m * Math.PI * 2) / copies).add(about.centre);
							[this.q.x, this.q.y, this.q.z] = [this.lift.x, this.lift.y, this.lift.z];
						}
						if (k > 0) this.segment(px, py, pz, this.q.x, this.q.y, this.q.z, e.color, go * (m === 0 ? 1 : 0.4) * (1 - s) * (k / steps));
						[px, py, pz] = [this.q.x, this.q.y, this.q.z];
					}
					if (moves && s === 0) {
						if (m === 0) this.head(e.color, r * 4, go);
						else this.pointXYZ(px, py, pz, e.color, r * 2, go * 0.45, KIND_GLOW);
					}
				}
				this.trace(e, 0.5 - 0.5 * easeOut(s), 0.5 + 0.5 * easeOut(s), s > 0 ? out : 0, 8);
				break;
			}
			case 'refract': {
				// one ray in, three colours out along the edges
				if (moves && s === 0) {
					this.lit(e, bow, clamp01(u - 0.4), u, go, 6, r * 2.8);
					this.along(e, bow, u);
					this.head(e.color, r * 4, go);
				}
				for (let k = 0; k < 3 && s > 0; k++) {
					e.color.getHSL(this.hsl);
					this.tint.setHSL((this.hsl.h + (k - 1) * 0.09 + 1) % 1, Math.max(this.hsl.s, 0.4), Math.max(this.hsl.l, 0.6));
					const run = easeOut(clamp01(s * 1.5 - k * 0.12));
					this.trace(e, clamp01(run - 0.45 + k * 0.08), run, out, 4, this.tint);
					const w = k * 2.09 + e.node;
					const reach = r * 14 * easeOut(s);
					this.segment(this.b.x, this.b.y, this.b.z, this.b.x + Math.cos(w) * reach, this.b.y + (k - 1) * reach * 0.6, this.b.z + Math.sin(w) * reach, this.tint, out);
				}
				break;
			}
			default:
				return;
		}
		if (e.kind !== 'charge') this.arrival(e, since, r, I);
	}

	private hsl = { h: 0, s: 0, l: 0 };

	private flatRing(c: Vector3, axis: Vector3, radius: number, color: Color, alpha: number, steps: number): void {
		this.side.set(axis.y, axis.z, axis.x).cross(axis).normalize();
		this.lift.crossVectors(axis, this.side);
		for (let k = 0; k <= steps; k++) {
			const w = (k / steps) * Math.PI * 2;
			this.p2.x = c.x + (this.side.x * Math.cos(w) + this.lift.x * Math.sin(w)) * radius;
			this.p2.y = c.y + (this.side.y * Math.cos(w) + this.lift.y * Math.sin(w)) * radius;
			this.p2.z = c.z + (this.side.z * Math.cos(w) + this.lift.z * Math.sin(w)) * radius;
			if (k > 0) this.segment(this.q.x, this.q.y, this.q.z, this.p2.x, this.p2.y, this.p2.z, color, alpha);
			this.q.x = this.p2.x;
			this.q.y = this.p2.y;
			this.q.z = this.p2.z;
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
		const send = (geo: BufferGeometry, name: string, vertices: number): void => {
			const at = geo.getAttribute(name) as BufferAttribute;
			at.clearUpdateRanges();
			at.addUpdateRange(0, vertices * at.itemSize);
			at.needsUpdate = true;
		};
		for (const name of ['position', 'aColor', 'aSize', 'aAlpha', 'aKind']) send(this.pointGeo, name, this.pCount);
		for (const name of ['position', 'color']) send(this.lineGeo, name, this.lCount * 2);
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
