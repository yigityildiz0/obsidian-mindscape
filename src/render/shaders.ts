// 节点 = 单次 draw call 的 THREE.Points + 发光球 shader（NASA「luminous orb」配方）
// 深空模式：白热核心 + 软边缘；浅色「晨昼」模式：实心墨水圆盘 + 深色 rim（bloom 关）
// aDim: 聚焦模式下非邻居淡出（0.12..1）

import { NODE_BASE_RADIUS, NODE_MAX_RADIUS } from '../constants';
import { CURVE_BOW } from './linkCurves';
import { REVEAL_ACTIVE_SPAN, REVEAL_DELAY_SPAN } from './reveal';

const REVEAL_POSITION_GLSL = /* glsl */ `
vec3 revealPosition(vec3 targetPosition) {
	if (uRevealActive < 0.5) return targetPosition;
	float delay = (length(targetPosition) / max(uRevealMaxRadius, 0.0001)) * ${REVEAL_DELAY_SPAN.toFixed(2)};
	float localProgress = clamp((uRevealProgress - delay) / ${REVEAL_ACTIVE_SPAN.toFixed(2)}, 0.0, 1.0);
	float scale = 1.0 - pow(1.0 - localProgress, 3.0);
	return targetPosition * scale;
}
`;

export const NODE_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aGhost;
attribute float aDim;
attribute float aMain;
varying vec3 vColor;
varying float vGhost;
varying float vDim;
varying float vHub;
varying float vCoverage;
varying float vMain;
varying float vPx;
varying float vFade;
uniform float uDepth; // 0 = off; how much the far side of the graph recedes
uniform float uDepthNear;
uniform float uDepthFar;
uniform float uPixelScale; // drawingBufferHeight / (2·tan(fov/2))
uniform float uSizeMul; // 控制面板「节点大小」倍率
uniform float uMaxPoint; // 设备像素钳制：穿行星团时防满屏大精灵打爆填充率（M3）
uniform float uSpriteScale; // sprite grows by this so the halo fits outside the disk (1 = no halo)
uniform float uMinPoint; // device px floor: sub-pixel nodes stay round and fade instead of shimmering
uniform float uRevealActive;
uniform float uRevealProgress;
uniform float uRevealMaxRadius;

${REVEAL_POSITION_GLSL}

void main() {
	vColor = color;
	vGhost = aGhost;
	vDim = aDim;
	vHub = smoothstep(${(NODE_BASE_RADIUS * 2.5).toFixed(2)}, ${NODE_MAX_RADIUS.toFixed(2)}, aSize);
	vec4 mv = modelViewMatrix * vec4(revealPosition(position), 1.0);
	float px = min(aSize * uSizeMul * uPixelScale / max(-mv.z, 1.0), uMaxPoint);
	// keep the disk's energy when clamping tiny points up to the floor
	vCoverage = clamp((px * px) / max(uMinPoint * uMinPoint, 0.0001), 0.12, 1.0);
	gl_PointSize = max(px, uMinPoint) * uSpriteScale;
	vMain = aMain;
	vPx = max(px, uMinPoint);
	vFade = 1.0 - uDepth * clamp((-mv.z - uDepthNear) / max(uDepthFar - uDepthNear, 1.0), 0.0, 1.0);
	gl_Position = projectionMatrix * mv;
}
`;

export const NODE_FRAGMENT_SHADER = /* glsl */ `
varying vec3 vColor;
varying float vGhost;
varying float vDim;
varying float vHub;
varying float vCoverage;
varying float vMain;
varying float vPx;
varying float vFade;
uniform float uNodeStyle; // 0 = glowing orb, 1 = core + ring, 2 = flat dot
uniform float uTime;
uniform float uLightMode; // 0 = 深空（白热核心），1 = 晨昼（墨水圆盘 + rim）
uniform float uDiskR; // disk radius in sprite space (0.5 = no halo room)
uniform float uHalo; // soft outer halo strength (dark mode, quality tiers with halo)
uniform float uGain; // overall brightness of the notes
uniform float uHubGlow; // HDR lift of hub cores so bloom picks hubs over small nodes

void main() {
	vec2 uv = gl_PointCoord - 0.5;
	float d = length(uv);
	float R = uDiskR;
	float s = R / 0.5; // keeps the original proportions when the disk shrinks for the halo
	// analytic AA: at least ~1 device px of edge, never a hard ring
	float edge = max(0.08 * s, fwidth(d) * 1.25);
	float disk = 1.0 - smoothstep(R - edge, R, d);
	float dark = 1.0 - uLightMode;

	float core = (1.0 - smoothstep(0.0, 0.18 * s, d)) * 0.55 * (1.0 - vGhost) * dark;
	vec3 col = mix(vColor, vec3(1.0), core) + vColor * core * uHubGlow * vHub;

	// 晨昼：外缘深色 rim，让节点「坐在纸上」
	float rim = smoothstep(0.80 * R, 0.92 * R, d) * (1.0 - smoothstep(0.92 * R, R, d));
	col = mix(col, col * 0.72, rim * uLightMode);

	float halo = 0.0;
	if (uHalo > 0.0 && R < 0.5) {
		float h = 1.0 - smoothstep(R - edge, 0.5, d);
		halo = h * h * uHalo * dark * (1.0 - vGhost);
	}
	float alpha = disk + halo * (1.0 - disk);
	vec3 rgb = (col * disk + vColor * halo * (1.0 - disk)) / max(alpha, 0.0001);

	if (uNodeStyle > 1.5) {
		alpha = disk;
		rgb = mix(vColor, vColor * 0.72, rim * uLightMode);
	} else if (uNodeStyle > 0.5) {
		// core + ring: too small to resolve a ring, it stays a plain bright dot
		float rf = smoothstep(7.0, 15.0, vPx);
		float px = fwidth(d);
		float coreR = R * mix(0.95, mix(0.40, 0.46, vMain), rf);
		float coreA = 1.0 - smoothstep(coreR - px, coreR + px, d);
		float ringW = max(R * 0.045, px * 0.55);
		float ringA = (1.0 - smoothstep(ringW, ringW + px, abs(d - R * 0.90))) * rf;
		float glass = (1.0 - smoothstep(R * 0.86, R * 0.90, d)) * 0.13 * rf;
		float turn = atan(uv.y, uv.x) + 6.2831853 + uTime * 0.18;
		float seg = fract(turn / 6.2831853 * 3.0);
		float arcs = smoothstep(0.0, 0.03, seg) * smoothstep(0.64, 0.61, seg);
		float outer = (1.0 - smoothstep(ringW * 0.8, ringW * 0.8 + px, abs(d - R * 1.34))) * arcs * vMain * rf;
		float glow = exp(-pow(d / (R * 0.95), 2.0) * 2.2) * 0.34 * dark * (0.55 + 0.45 * vMain) * smoothstep(0.5, 0.36, d);
		float hot = (1.0 - smoothstep(0.0, coreR, d)) * 0.8 * dark * (1.0 - vGhost);
		float lines = clamp(coreA + ringA * 0.85 + outer * 0.6, 0.0, 1.0);
		alpha = clamp(lines + (glass + glow) * (1.0 - lines), 0.0, 1.0);
		rgb = mix(vColor, vec3(1.0), hot * coreA);
	}
	alpha *= mix(1.0, 0.45, vGhost) * vDim * vCoverage * vFade;
	if (alpha < 0.003) discard;
	gl_FragColor = vec4(rgb * uGain, alpha);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <premultiplied_alpha_fragment>
}
`;

const REVEAL_LINK_VERTEX_DECLARATIONS = /* glsl */ `
attribute vec3 aSourcePosition;
attribute vec3 aTargetPosition;
attribute float aCurveT;
uniform float uLinkCurvature;
uniform float uRevealActive;
uniform float uRevealProgress;
uniform float uRevealMaxRadius;

${REVEAL_POSITION_GLSL}
`;

const REVEAL_LINK_BEGIN_VERTEX = /* glsl */ `
	vec3 source = revealPosition(aSourcePosition);
	vec3 target = revealPosition(aTargetPosition);
	vec3 midpoint = (source + target) * 0.5;
	vec3 edge = target - source;
	float edgeLength = length(edge);
	float midpointRadius = length(midpoint);
	vec3 direction;
	if (midpointRadius > 0.001) {
		direction = midpoint / midpointRadius;
	} else {
		float perpendicularLength = length(vec2(edge.z, edge.x));
		direction = perpendicularLength > 0.000001
			? vec3(edge.z / perpendicularLength, 0.0, -edge.x / perpendicularLength)
			: vec3(1.0, 0.0, 0.0);
	}
	vec3 control = midpoint + direction * (uLinkCurvature * ${CURVE_BOW.toFixed(2)} * edgeLength);
	float inverseT = 1.0 - aCurveT;
	vec3 curvePosition =
		inverseT * inverseT * source +
		2.0 * inverseT * aCurveT * control +
		aCurveT * aCurveT * target;
	vec3 transformed = curvePosition;
`;

export interface RevealLineShader {
	uniforms: Record<string, { value: unknown }>;
	vertexShader: string;
	fragmentShader: string;
}

export interface RevealLineUniforms {
	uLinkCurvature: { value: number };
	uRevealActive: { value: number };
	uRevealProgress: { value: number };
	uRevealMaxRadius: { value: number };
}

/**
 * 仅替换 Three r184 原生线材质的顶点位置入口。颜色、透明度、虚线、雾、
 * tone mapping 与 output colorspace 全部留在 LineBasic/LineDashedMaterial 原管线中，
 * 因而动画结束切回普通材质时没有色彩跳变。
 */
export function patchRevealLineShader(shader: RevealLineShader, uniforms: RevealLineUniforms): void {
	const mainAnchor = 'void main() {';
	const positionAnchor = '#include <begin_vertex>';
	if (!shader.vertexShader.includes(mainAnchor) || !shader.vertexShader.includes(positionAnchor)) {
		throw new Error('Three line shader anchors changed; reveal patch cannot be applied safely');
	}
	Object.assign(shader.uniforms, uniforms);
	shader.vertexShader = shader.vertexShader
		.replace(mainAnchor, `${REVEAL_LINK_VERTEX_DECLARATIONS}\n${mainAnchor}`)
		.replace(positionAnchor, REVEAL_LINK_BEGIN_VERTEX);
}
