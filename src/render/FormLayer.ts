import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Color,
	Group,
	LineSegments,
	Mesh,
	NormalBlending,
	PlaneGeometry,
	Points,
	ShaderMaterial,
	Vector3,
} from 'three';
import type { Sculpture, Strokes } from '../layout/forms';

/** Dial segments: one per topic, biggest first. */
const DIAL_TOPICS = 8;
const GROW_S = 1.7;

const COMMON = /* glsl */ `
uniform float uTime;
uniform float uGrow;
uniform float uOpacity;
uniform float uDim;
uniform float uDepth;
uniform float uDepthNear;
uniform float uDepthFar;
float farFade(float dist) {
	return 1.0 - uDepth * smoothstep(uDepthNear, uDepthFar, dist);
}
`;

const LINE_VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec3 aAnim;
varying vec4 vColor;
varying vec2 vRun;
${COMMON}
void main() {
	vec3 p = position;
	float s = aAnim.y * 40.0;
	p += aAnim.z * vec3(sin(uTime * 0.7 + s + aAnim.x * 6.0), sin(uTime * 0.6 + s * 1.7 + aAnim.x * 5.0), sin(uTime * 0.8 + s * 2.3 + aAnim.x * 7.0));
	vec4 mv = modelViewMatrix * vec4(p, 1.0);
	vColor = aColor;
	vColor.a *= farFade(length(mv.xyz)) * smoothstep(uGrow, uGrow - 0.16, aAnim.x) * uOpacity * uDim;
	vRun = aAnim.xy;
	gl_Position = projectionMatrix * mv;
}`;

const LINE_FRAG = /* glsl */ `
varying vec4 vColor;
varying vec2 vRun;
uniform float uTime;
uniform float uGrow;
uniform float uLight;
uniform float uCalm;
void main() {
	// the strand breathes: a wide, slow swell in its own colour. White and sharp belongs to the agents alone.
	float f = 0.5 + 0.5 * cos(6.2831853 * (vRun.x * 0.8 - uTime * (0.035 + 0.025 * vRun.y) + vRun.y * 7.0));
	float swell = f * f * f;
	float tip = smoothstep(uGrow - 0.22, uGrow, vRun.x) * step(uGrow, 1.1);
	float a = vColor.a * (1.0 + (1.0 - uLight) * (0.55 * swell * uCalm + 1.2 * tip));
	if (a < 0.003) discard;
	vec3 c = mix(vColor.rgb, vec3(1.0), (1.0 - uLight) * 0.25 * tip);
	gl_FragColor = vec4(c, min(a, 1.0));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

const DOT_VERT = /* glsl */ `
attribute vec4 aColor;
attribute vec3 aAnim;
varying vec4 vColor;
uniform float uPixelScale;
uniform float uMinPoint;
uniform float uRipple;
${COMMON}
void main() {
	vec3 p = position;
	float a = aColor.a;
	if (uRipple > 0.5) {
		float w = sin(aAnim.x * 15.0 - uTime * 0.9) * 0.6 + sin(p.x * 0.021 + p.z * 0.013 + uTime * 0.5) * 0.4;
		p.y += w * 5.0 * smoothstep(0.05, 0.4, aAnim.x);
		a *= 0.55 + 0.75 * smoothstep(-0.4, 1.0, w);
	} else {
		float s = aAnim.y * 40.0;
		p += 5.0 * vec3(sin(uTime * 0.23 + s), sin(uTime * 0.19 + s * 1.7), sin(uTime * 0.21 + s * 2.3));
		a *= 0.65 + 0.35 * sin(uTime * (0.5 + aAnim.y) + s * 3.0);
	}
	vec4 mv = modelViewMatrix * vec4(p, 1.0);
	float dist = length(mv.xyz);
	float size = aAnim.z * uPixelScale / max(-mv.z, 1.0);
	vColor = vec4(aColor.rgb, a * farFade(dist) * smoothstep(uGrow, uGrow - 0.3, aAnim.x) * uOpacity * uDim * min(size / uMinPoint, 1.0));
	gl_PointSize = max(size, uMinPoint);
	gl_Position = projectionMatrix * mv;
}`;

const DOT_FRAG = /* glsl */ `
varying vec4 vColor;
void main() {
	float d = length(gl_PointCoord - 0.5) * 2.0;
	float a = vColor.a * smoothstep(1.0, 0.55, d);
	if (a < 0.004) discard;
	gl_FragColor = vec4(vColor.rgb, a);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

const DIAL_VERT = /* glsl */ `
uniform float uRadius;
varying vec2 vP;
void main() {
	vP = position.xy * 1.12;
	vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
	mv.xy += position.xy * 1.12 * uRadius;
	gl_Position = projectionMatrix * mv;
}`;

const DIAL_FRAG = /* glsl */ `
varying vec2 vP;
uniform float uTime;
uniform float uGrow;
uniform float uOpacity;
uniform float uDim;
uniform vec3 uInk;
uniform vec3 uCol[${DIAL_TOPICS}];
uniform float uEnd[${DIAL_TOPICS}];
const float TAU = 6.2831853;
float line(float d, float r, float w, float aa) { return smoothstep(w + aa, w, abs(d - r)); }
void main() {
	float d = length(vP);
	if (d > 1.12 || d < 0.8) discard;
	float aa = fwidth(d) * 1.2;
	float a = atan(vP.x, vP.y) / TAU + 0.5;
	float shown = step(a, uGrow);
	float w = aa * 0.6;
	// steady scale: fine ticks, longer every tenth, four marks
	float deg = a * 120.0;
	float px = fwidth(deg);
	float near = abs(fract(deg + 0.5) - 0.5);
	float tick = smoothstep(px * 1.4, px * 0.4, near);
	float ten = step(abs(mod(floor(deg + 0.5), 10.0)), 0.5);
	float s = tick * step(0.965, d) * step(d, mix(0.985, 1.005, ten)) * mix(0.35, 0.8, ten);
	s += line(d, 0.962, w, aa) * 0.4;
	float quarter = abs(fract(a * 4.0 + 0.5) - 0.5) / 4.0 * TAU;
	s += smoothstep(0.012, 0.004, quarter - (1.06 - d) * 0.18) * step(1.02, d) * step(d, 1.06) * 0.9;
	// a sweep that travels around once in a while
	float sweep = fract(a - uTime * 0.03);
	s += line(d, 0.9, w, aa) * pow(sweep, 5.0) * 0.9;
	vec3 c = uInk * s;
	float alpha = s;
	// share of each topic, in its own colour
	float from = 0.0;
	for (int i = 0; i < ${DIAL_TOPICS}; i++) {
		float inside = step(from + 0.004, a) * step(a, uEnd[i] - 0.004);
		float band = line(d, 0.935, 0.007, aa) * inside;
		c += uCol[i] * band;
		alpha += band;
		from = uEnd[i];
	}
	alpha *= uOpacity * uDim * shown;
	if (alpha < 0.004) discard;
	gl_FragColor = vec4(c / max(s + 0.0001, max(alpha, 1.0)), min(alpha, 1.0));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export interface FormPalette {
	/** Colour of a note. */
	color: (i: number) => Color;
	/** Topics with their share of the notes, biggest first. */
	shares: { color: string; share: number }[];
	light: boolean;
}

export interface DisplayFit {
	center: readonly number[];
	scale: number;
}

/**
 * The drawn part of a form look: threads between the notes, and scenery (rings, dust, lattice, dial).
 * Everything is uploaded once when the notes have reached their places; movement happens in the shaders.
 */
export class FormLayer {
	readonly object = new Group();
	private scenery = new Group();
	private lineMat: ShaderMaterial;
	private dotMat: ShaderMaterial;
	private dialMat: ShaderMaterial;
	private spins: { object: LineSegments; axis: Vector3; speed: number }[] = [];
	private built: { strokes: Strokes; color: BufferAttribute; start: number }[] = [];
	private geometries: BufferGeometry[] = [];
	private uniforms = {
		uTime: { value: 0 },
		uGrow: { value: 0 },
		uOpacity: { value: 1 },
		uDim: { value: 1 },
		uLight: { value: 0 },
		uCalm: { value: 1 },
		uPixelScale: { value: 1 },
		uMinPoint: { value: 1.5 },
		uRipple: { value: 0 },
		uRadius: { value: 1 },
		uInk: { value: new Color('#a9dcff') },
		uCol: { value: Array.from({ length: DIAL_TOPICS }, () => new Color(0)) },
		uEnd: { value: new Array<number>(DIAL_TOPICS).fill(0) },
	};
	private growth = 0;
	private dimTarget = 1;
	private speed = 1;
	private signals = false;
	private focused = false;
	private sceneryOn = true;
	private ready = false;

	constructor(depth: { near: { value: number }; far: { value: number }; amount: { value: number } }) {
		const uniforms = { ...this.uniforms, uDepth: depth.amount, uDepthNear: depth.near, uDepthFar: depth.far };
		const base = { transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms };
		this.lineMat = new ShaderMaterial({ ...base, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG });
		this.dotMat = new ShaderMaterial({ ...base, vertexShader: DOT_VERT, fragmentShader: DOT_FRAG });
		this.dialMat = new ShaderMaterial({ ...base, vertexShader: DIAL_VERT, fragmentShader: DIAL_FRAG });
		this.object.add(this.scenery);
		this.object.visible = false;
	}

	/** Notes are on the move: the drawing waits until they arrive. */
	hide(): void {
		this.ready = false;
		this.object.visible = false;
		this.growth = 0;
	}

	/** Drawn and in place (the object itself may be hidden for a moment, e.g. during the opening animation). */
	get visible(): boolean {
		return this.ready;
	}

	/** Sparks run and rings turn (slow background motion). */
	get moving(): boolean {
		return this.object.visible && this.speed > 0;
	}

	/** Still growing or fading: keep the frames coming. */
	get animating(): boolean {
		return this.object.visible && (this.growth < 1 || Math.abs(this.uniforms.uDim.value - this.dimTarget) > 0.01);
	}

	build(form: Sculpture, targets: ArrayLike<number>, shown: Float32Array, fit: DisplayFit, palette: FormPalette, grow: boolean): void {
		this.clear();
		const place = (strokes: Strokes, from: number, count: number): BufferGeometry => {
			const pos = new Float32Array(count * 3);
			for (let v = 0; v < count; v++) {
				const s = from + v;
				const node = strokes.bind[s * 2]!;
				const follow = strokes.bind[s * 2 + 1]!;
				for (let c = 0; c < 3; c++) {
					let x = (strokes.pos[s * 3 + c]! - fit.center[c]!) * fit.scale;
					// the last bit of the way: a note may have settled slightly beside its place
					if (node >= 0) x += (shown[node * 3 + c]! - (targets[node * 3 + c]! - fit.center[c]!) * fit.scale) * follow;
					pos[v * 3 + c] = x;
				}
			}
			const g = new BufferGeometry();
			g.setAttribute('position', new BufferAttribute(pos, 3));
			g.setAttribute('aAnim', new BufferAttribute(Float32Array.from(strokes.anim.slice(from * 3, (from + count) * 3)), 3));
			const color = new BufferAttribute(new Float32Array(count * 4), 4);
			g.setAttribute('aColor', color);
			this.built.push({ strokes, color, start: from });
			this.geometries.push(g);
			return g;
		};
		const lines = (strokes: Strokes, from: number, count: number, parent: Group): LineSegments | null => {
			if (count <= 0) return null;
			const o = new LineSegments(place(strokes, from, count), this.lineMat);
			o.frustumCulled = false;
			o.renderOrder = 0;
			parent.add(o);
			return o;
		};
		lines(form.fibres, 0, form.fibres.count, this.object);
		let next = 0;
		for (const s of form.spin) {
			lines(form.decor, next, s.start - next, this.scenery);
			const o = lines(form.decor, s.start, s.count, this.scenery);
			if (o) this.spins.push({ object: o, axis: new Vector3(...s.axis), speed: s.speed });
			next = s.start + s.count;
		}
		lines(form.decor, next, form.decor.count - next, this.scenery);
		if (form.dots.count) {
			const p = new Points(place(form.dots, 0, form.dots.count), this.dotMat);
			p.frustumCulled = false;
			this.scenery.add(p);
		}
		if (form.dial > 0) {
			const g = new PlaneGeometry(2, 2);
			this.geometries.push(g);
			const m = new Mesh(g, this.dialMat);
			m.frustumCulled = false;
			this.uniforms.uRadius.value = form.dial * fit.scale;
			this.scenery.add(m);
		}
		this.uniforms.uRipple.value = form.ripple;
		this.recolor(palette);
		this.ready = true;
		this.object.visible = true;
		this.growth = grow ? 0 : 1;
		this.uniforms.uGrow.value = grow ? 0 : 1.3;
	}

	recolor(p: FormPalette): void {
		const [a, b, c] = [new Color(), new Color(), new Color()];
		const white = new Color(p.light ? '#1b2a3d' : '#e8f3ff');
		const hsl = { h: 0, s: 0, l: 0 };
		for (const { strokes, color, start } of this.built) {
			for (let v = 0; v < color.count; v++) {
				const s = start + v;
				a.copy(p.color(strokes.ref[s * 2]!));
				b.copy(p.color(strokes.ref[s * 2 + 1]!));
				c.copy(a).lerp(b, strokes.mix[s * 3]!).lerp(white, strokes.mix[s * 3 + 1]!);
				if (p.light) {
					c.getHSL(hsl);
					c.setHSL(hsl.h, hsl.s, Math.min(hsl.l, 0.4));
				}
				color.setXYZW(v, c.r, c.g, c.b, strokes.mix[s * 3 + 2]!);
			}
			color.needsUpdate = true;
		}
		let end = 0;
		for (let i = 0; i < DIAL_TOPICS; i++) {
			const t = p.shares[i];
			end += t?.share ?? 0;
			this.uniforms.uEnd.value[i] = end;
			this.uniforms.uCol.value[i]!.set(t?.color ?? '#000000');
		}
		this.uniforms.uInk.value.set(p.light ? '#2b5d86' : '#a9dcff');
		this.uniforms.uLight.value = p.light ? 1 : 0;
		for (const m of [this.lineMat, this.dotMat, this.dialMat]) m.blending = p.light ? NormalBlending : AdditiveBlending;
	}

	setScenery(on: boolean): void {
		this.sceneryOn = on;
		this.scenery.visible = on;
	}

	get sceneryVisible(): boolean {
		return this.object.visible && this.sceneryOn;
	}

	setStrength(v: number): void {
		this.uniforms.uOpacity.value = v;
	}

	/** Movement 0..2; 0 holds everything still. */
	setSpeed(v: number): void {
		this.speed = v;
	}

	setFocus(on: boolean): void {
		this.focused = on;
		this.syncDim();
	}

	/** An agent is at work: the form steps back and holds its breath, so the only thing that moves is the signal. */
	setSignals(on: boolean): void {
		if (on === this.signals) return;
		this.signals = on;
		this.syncDim();
	}

	private syncDim(): void {
		this.dimTarget = this.focused ? 0.16 : this.signals ? 0.4 : 1;
	}

	setPixelScale(v: number, pixelRatio: number): void {
		this.uniforms.uPixelScale.value = v;
		this.uniforms.uMinPoint.value = 1.25 * pixelRatio;
	}

	advance(dt: number, still: boolean): void {
		if (!this.object.visible) return;
		const u = this.uniforms;
		if (this.growth < 1) {
			this.growth = still ? 1 : Math.min(this.growth + dt / GROW_S, 1);
			const e = 1 - Math.pow(1 - this.growth, 2.2);
			u.uGrow.value = e * 1.3;
		}
		const k = Math.min(dt * 7, 1);
		u.uDim.value += (this.dimTarget - u.uDim.value) * k;
		u.uCalm.value += ((this.signals ? 0 : 1) - u.uCalm.value) * Math.min(dt * 2.5, 1);
		if (still || this.speed <= 0) return;
		u.uTime.value = (u.uTime.value + dt * this.speed * (0.25 + 0.75 * u.uCalm.value)) % 10_000;
		for (const s of this.spins) s.object.quaternion.setFromAxisAngle(s.axis, u.uTime.value * s.speed);
	}

	clear(): void {
		for (const g of this.geometries) g.dispose();
		this.geometries = [];
		this.built = [];
		this.spins = [];
		this.scenery.clear();
		this.object.clear();
		this.object.add(this.scenery);
		this.ready = false;
		this.object.visible = false;
	}

	dispose(): void {
		this.clear();
		this.lineMat.dispose();
		this.dotMat.dispose();
		this.dialMat.dispose();
	}
}
