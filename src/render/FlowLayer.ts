import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { GraphLink } from '../types';
import { alongPath, lengths } from '../layout/forms/routes';
import { arcPoint, CURVE_BOW } from './linkCurves';

/** What the layer needs from the renderer. */
export interface FlowHost {
	addObject(obj: Object3D): void;
	removeObject(obj: Object3D): void;
	nodePosition(i: number, out: Vector3): Vector3;
	linkCurvature(): number;
	/** Way along the threads of a form; null = the plain link. */
	route?(from: number, to: number): Float32Array | null;
	pixelScale(): number;
}

/** A hub with thousands of links would turn into a white blob: keep the effect readable and its cost constant. */
export const MAX_FLOW_LINKS = 120;
const PER_LINK = 2;
/** Seconds a light needs from one end of a link to the other. */
const TRAVEL_S = 3.2;
const LIGHT_SIZE = 5;

const VERTEX = /* glsl */ `
attribute float aFade;
uniform float uPixelScale;
uniform float uSize;
varying float vFade;
void main() {
	vec4 mv = modelViewMatrix * vec4(position, 1.0);
	vFade = aFade;
	gl_PointSize = clamp(uSize * uPixelScale / max(-mv.z, 0.001), 2.5, 16.0);
	gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vFade;
void main() {
	float d = length(gl_PointCoord - 0.5) * 2.0;
	float a = smoothstep(1.0, 0.0, d);
	gl_FragColor = vec4(uColor, a * a * vFade);
}`;

/**
 * Small lights that run along the links of the selected note, from the linking note to the linked one.
 * One draw call, at most MAX_FLOW_LINKS × 2 points, nothing at all while no note is selected.
 */
export class FlowLayer {
	private links: GraphLink[] = [];
	private points: Points<BufferGeometry, ShaderMaterial> | null = null;
	private enabled = true;
	private light = false;
	private readonly color = new Color('#ffffff');
	private time = 0;
	private readonly a = new Vector3();
	private readonly b = new Vector3();
	private readonly p = { x: 0, y: 0, z: 0 };

	constructor(private readonly host: FlowHost) {}

	/** Lights are on screen, so frames are needed. */
	get alive(): boolean {
		return this.enabled && this.links.length > 0;
	}

	setEnabled(on: boolean): void {
		if (on === this.enabled) return;
		this.enabled = on;
		this.rebuild();
	}

	/** Normal blending on light surfaces: additive light would vanish on paper. */
	setLightMode(on: boolean): void {
		if (on === this.light) return;
		this.light = on;
		this.rebuild();
	}

	private ways: ({ path: Float32Array; run: Float32Array } | null | undefined)[] = [];

	setLinks(links: readonly GraphLink[], colorHex: string): void {
		this.links = links.slice(0, MAX_FLOW_LINKS);
		this.ways = [];
		this.color.set(colorHex);
		this.rebuild();
	}

	update(deltaS: number): void {
		const pts = this.points;
		if (!pts) return;
		this.time = (this.time + deltaS / TRAVEL_S) % 1;
		const pos = pts.geometry.getAttribute('position') as BufferAttribute;
		const fade = pts.geometry.getAttribute('aFade') as BufferAttribute;
		const bow = this.host.linkCurvature() * CURVE_BOW;
		let v = 0;
		this.links.forEach((l, li) => {
			const a = this.host.nodePosition(l.source, this.a);
			const b = this.host.nodePosition(l.target, this.b);
			let way = this.ways[li];
			if (way === undefined) {
				const path = this.host.route?.(l.source, l.target) ?? null;
				this.ways[li] = way = path ? { path, run: lengths(path) } : null;
			}
			for (let k = 0; k < PER_LINK; k++, v++) {
				// golden-ratio offsets: neighbouring links never pulse in step
				const u = (this.time + k / PER_LINK + li * 0.618034) % 1;
				const q = this.p;
				if (way) alongPath(way.path, way.run, u, q);
				else arcPoint(a.x, a.y, a.z, b.x, b.y, b.z, bow, u, q);
				pos.setXYZ(v, q.x, q.y, q.z);
				fade.setX(v, Math.sin(Math.PI * u) * (this.light ? 0.75 : 0.9));
			}
		});
		pos.needsUpdate = true;
		fade.needsUpdate = true;
		pts.material.uniforms['uPixelScale']!.value = this.host.pixelScale();
	}

	private rebuild(): void {
		this.clearPoints();
		if (!this.alive) return;
		const n = this.links.length * PER_LINK;
		const geo = new BufferGeometry();
		geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
		geo.setAttribute('aFade', new BufferAttribute(new Float32Array(n), 1).setUsage(DynamicDrawUsage));
		const color = this.light ? this.color.clone().multiplyScalar(0.55) : this.color.clone().lerp(new Color('#ffffff'), 0.45);
		const mat = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			transparent: true,
			depthWrite: false,
			blending: this.light ? NormalBlending : AdditiveBlending,
			uniforms: { uColor: { value: color }, uSize: { value: LIGHT_SIZE }, uPixelScale: { value: this.host.pixelScale() } },
		});
		this.points = new Points(geo, mat);
		this.points.frustumCulled = false;
		this.points.renderOrder = 2;
		this.host.addObject(this.points);
		this.update(0);
	}

	private clearPoints(): void {
		if (!this.points) return;
		this.host.removeObject(this.points);
		this.points.geometry.dispose();
		this.points.material.dispose();
		this.points = null;
	}

	dispose(): void {
		this.links = [];
		this.clearPoints();
	}
}
