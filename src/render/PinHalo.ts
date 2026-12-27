import { BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial } from 'three';
import type { Vector3 } from 'three';

/**
 * Instrument ring around the pinned centre note: three thin arcs that turn against each other.
 * One sprite, one draw call; it only turns while the view is drawing anyway.
 */
const VERT = /* glsl */ `
uniform float uSize;
uniform float uPixelScale;
varying float vPx;
void main() {
	vec4 mv = modelViewMatrix * vec4(position, 1.0);
	gl_Position = projectionMatrix * mv;
	vPx = clamp(uSize * uPixelScale / max(-mv.z, 0.001), 24.0, 900.0);
	gl_PointSize = vPx;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uAlpha;
varying float vPx;
const float TAU = 6.2831853;
float arc(float d, float r, float w) {
	float aa = 1.5 / vPx;
	return smoothstep(w + aa, w, abs(d - r));
}
float gaps(float a, float n, float fill) {
	float f = fract(a / TAU * n);
	float e = 0.02;
	return smoothstep(0.0, e, f) * smoothstep(fill, fill - e, f);
}
void main() {
	vec2 p = gl_PointCoord - 0.5;
	float d = length(p) * 2.0;
	if (d > 1.0) discard;
	float a = atan(p.y, p.x) + TAU;
	float px = 1.0 / vPx;
	float s = arc(d, 0.62, 1.6 * px) * 0.55;
	s += arc(d, 0.76, 2.6 * px) * gaps(a + uTime * 0.22, 3.0, 0.62) * 0.95;
	s += arc(d, 0.90, 1.4 * px) * gaps(a - uTime * 0.13, 2.0, 0.80) * 0.6;
	s += arc(d, 0.96, 3.2 * px) * gaps(a - uTime * 0.13 + 0.05, 48.0, 0.16) * 0.45;
	float alpha = clamp(s, 0.0, 1.0) * uAlpha;
	if (alpha < 0.004) discard;
	gl_FragColor = vec4(uColor, alpha);
	#include <colorspace_fragment>
}`;

export class PinHalo {
	readonly object: Points;
	private geo = new BufferGeometry();
	private mat: ShaderMaterial;

	constructor() {
		this.geo.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
		this.mat = new ShaderMaterial({
			vertexShader: VERT,
			fragmentShader: FRAG,
			uniforms: { uSize: { value: 60 }, uPixelScale: { value: 1 }, uColor: { value: new Color('#9fdcff') }, uTime: { value: 0 }, uAlpha: { value: 0.75 } },
			transparent: true,
			depthTest: false,
			depthWrite: false,
			blending: NormalBlending,
		});
		this.object = new Points(this.geo, this.mat);
		this.object.frustumCulled = false;
		this.object.renderOrder = 3;
		this.object.visible = false;
	}

	/** Place the ring; size in world units (diameter). */
	place(at: Vector3, size: number): void {
		this.object.position.copy(at);
		this.mat.uniforms['uSize']!.value = size;
	}

	setColor(hex: string): void {
		(this.mat.uniforms['uColor']!.value as Color).set(hex);
	}

	setPixelScale(v: number): void {
		this.mat.uniforms['uPixelScale']!.value = v;
	}

	setAlpha(v: number): void {
		this.mat.uniforms['uAlpha']!.value = v;
	}

	advance(dt: number): void {
		this.mat.uniforms['uTime']!.value = ((this.mat.uniforms['uTime']!.value as number) + dt) % 10_000;
	}

	dispose(): void {
		this.geo.dispose();
		this.mat.dispose();
	}
}
