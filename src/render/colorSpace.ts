/** Colour maths without THREE: OKLab distances, colour-vision simulation, picking and spreading palettes. */

export type Lab = [number, number, number];
type Rgb = [number, number, number];

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toGamma = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

function hexToLinear(hex: string): Rgb {
	const n = parseInt(hex.slice(1), 16);
	return [toLinear(((n >> 16) & 255) / 255), toLinear(((n >> 8) & 255) / 255), toLinear((n & 255) / 255)];
}

function linearToLab([r, g, b]: Rgb): Lab {
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function labToLinear([L, a, b]: Lab): Rgb {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

export const hexToLab = (hex: string): Lab => linearToLab(hexToLinear(hex));

const inGamut = (c: Rgb): boolean => c.every((x) => x >= -0.0005 && x <= 1.0005);

/** Nearest displayable colour: chroma gives way, lightness and hue stay. */
export function labToHex(lab: Lab): string {
	let k = 1;
	let rgb = labToLinear(lab);
	while (!inGamut(rgb) && k > 0.02) {
		k -= 0.03;
		rgb = labToLinear([lab[0], lab[1] * k, lab[2] * k]);
	}
	const byte = (c: number) => Math.round(Math.min(Math.max(toGamma(Math.min(Math.max(c, 0), 1)), 0), 1) * 255).toString(16).padStart(2, '0');
	return `#${byte(rgb[0])}${byte(rgb[1])}${byte(rgb[2])}`;
}

export type Vision = 'normal' | 'protan' | 'deutan' | 'tritan';

/** Full dichromacy, linear RGB (Machado, Oliveira and Fernandes 2009). */
const VISION: Record<Exclude<Vision, 'normal'>, readonly number[]> = {
	protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
	deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
	tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

export function seenAs(hex: string, vision: Vision): Lab {
	const c = hexToLinear(hex);
	if (vision === 'normal') return linearToLab(c);
	const m = VISION[vision];
	const row = (i: number) => Math.min(Math.max(m[i]! * c[0] + m[i + 1]! * c[1] + m[i + 2]! * c[2], 0), 1);
	return linearToLab([row(0), row(3), row(6)]);
}

export const labDistance = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Smallest difference between two colours of the list, as seen with the given vision. */
export function minDistance(colors: readonly string[], vision: Vision = 'normal'): number {
	const labs = colors.map((c) => seenAs(c, vision));
	let min = Infinity;
	for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) min = Math.min(min, labDistance(labs[i]!, labs[j]!));
	return min;
}

interface Candidate {
	hex: string;
	labs: Lab[];
}
const VISIONS: readonly Vision[] = ['normal', 'deutan', 'protan'];
/** Red-green blindness counts, but a colour must first of all be clear to everybody else. */
const VISION_WEIGHT = [1, 1.7, 1.7];

let candidates: Candidate[] | null = null;
function candidateColors(): Candidate[] {
	if (candidates) return candidates;
	const out = new Map<string, Candidate>();
	for (const [L, C] of [[0.78, 0.14], [0.7, 0.17], [0.86, 0.11], [0.62, 0.19], [0.56, 0.14], [0.9, 0.07]] as const) {
		for (let h = 0; h < 360; h += 12) {
			const a = ((h + 25) * Math.PI) / 180;
			const hex = labToHex([L, Math.cos(a) * C, Math.sin(a) * C]);
			if (!out.has(hex)) out.set(hex, { hex, labs: VISIONS.map((v) => seenAs(hex, v)) });
		}
	}
	return (candidates = [...out.values()]);
}

/** The colour that stands furthest from everything already in use; colours of `palette` go first while they are clear enough. */
export function pickColor(used: readonly string[], palette: readonly string[] = []): string {
	const own = palette.find((c) => used.every((u) => labDistance(hexToLab(c), hexToLab(u)) > 0.09));
	if (own) return own.toLowerCase();
	const taken = used.map((c) => VISIONS.map((v) => seenAs(c, v)));
	// with hundreds of topics every colour is taken: then the one used least comes round again
	const uses = new Map<string, number>();
	for (const c of used) uses.set(c.toLowerCase(), (uses.get(c.toLowerCase()) ?? 0) + 1);
	let best = '';
	let bestScore = -Infinity;
	const all = candidateColors();
	// the last two rows are darker and paler: only for vaults that have used up the clear ones
	const clear = all.length - 60;
	(used.length < clear ? all.slice(0, clear) : all).forEach((c, i) => {
		let near = 0.42; // far enough is enough: order of the list decides then
		for (const u of taken) for (let v = 0; v < VISIONS.length; v++) near = Math.min(near, labDistance(c.labs[v]!, u[v]!) * VISION_WEIGHT[v]!);
		const score = near - i * 0.0004 - (uses.get(c.hex.toLowerCase()) ?? 0);
		if (score > bestScore) [best, bestScore] = [c.hex, score];
	});
	return best;
}

/** Colours with little chroma mean "no topic": they never move. */
export const isNeutral = (hex: string): boolean => {
	const [, a, b] = hexToLab(hex);
	return Math.hypot(a, b) < 0.045;
};

/**
 * Pull colours apart while each stays recognisable. `amount` 0..1; `blind` counts red-green blindness too.
 * Returns old → new. Deterministic; neutrals stay as they are.
 */
export function spreadColors(colors: readonly string[], amount: number, blind = false): Map<string, string> {
	const list = [...new Set(colors)];
	const out = new Map(list.map((c) => [c, c]));
	const move = list.filter((c) => !isNeutral(c));
	if (amount <= 0 || move.length < 2) return out;
	const start = move.map(hexToLab);
	const lab = start.map((l) => [...l] as Lab);
	const wanted = 0.1 + 0.14 * amount;
	const reach = 0.05 + 0.13 * amount;
	const others = list.filter(isNeutral).map(hexToLab);
	for (let step = 0; step < 60; step++) {
		for (let i = 0; i < lab.length; i++) {
			const p = lab[i]!;
			const push: Lab = [0, 0, 0];
			const from = (q: Lab, seed: number) => {
				// red-green blind eyes lose most of the a axis: then lightness and blue-yellow must carry the difference
				const d: Lab = [p[0] - q[0], (p[1] - q[1]) * (blind ? 0.35 : 1), p[2] - q[2]];
				const l = Math.hypot(d[0], d[1], d[2]);
				if (l >= wanted) return;
				const f = (wanted - l) * 0.35;
				if (l < 1e-4) push[0] += f * (seed % 2 ? 1 : -1);
				else for (let c = 0; c < 3; c++) push[c]! += (d[c]! / l) * f * (c === 0 ? 1.2 : 1);
			};
			lab.forEach((q, j) => j !== i && from(q, i + j));
			for (const q of others) from(q, i);
			for (let c = 0; c < 3; c++) p[c]! += push[c]!;
			const s = start[i]!;
			const away = labDistance(p, s);
			if (away > reach) for (let c = 0; c < 3; c++) p[c] = s[c]! + ((p[c]! - s[c]!) * reach) / away;
			p[0] = Math.min(Math.max(p[0], 0.5), 0.93);
		}
	}
	move.forEach((c, i) => {
		const l = lab[i]!;
		const k = 1 + 0.25 * amount;
		out.set(c, labToHex([l[0], l[1] * k, l[2] * k]));
	});
	return out;
}
