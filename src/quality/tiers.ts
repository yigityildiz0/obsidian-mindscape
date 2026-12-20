/**
 * Quality tiers: Low | Balanced | High | Ultra (+ Mobile as a hard cap on phones/tablets).
 * Auto (default) picks a start tier from the GPU string and device caps, then a frame-time
 * governor adapts at runtime: render scale first, tier second. A manual choice always wins.
 */
export type TierId = 'low' | 'balanced' | 'high' | 'ultra' | 'mobile';
export type QualityPref = 'auto' | TierId;

export const QUALITY_PREFS: readonly QualityPref[] = ['auto', 'low', 'balanced', 'high', 'ultra', 'mobile'];
/** Desktop tiers in ascending cost; the governor walks this ladder. */
export const TIER_LADDER: readonly TierId[] = ['low', 'balanced', 'high', 'ultra'];

export interface QualityTier {
	id: TierId;
	pixelRatioCap: number;
	/** Supersample up to pixelRatioCap while the drawing buffer stays within ULTRA_PIXEL_BUDGET. */
	supersample: boolean;
	/** false = render straight to the canvas (no EffectComposer, no bloom). */
	composer: boolean;
	bloomAllowed: boolean;
	/** Bloom render-target scale relative to the drawing buffer (0.5 = half resolution). */
	bloomScale: number;
	/** MSAA samples for the composer target (clamped to gl.MAX_SAMPLES); 0 = off. */
	msaa: number;
	nebulaAllowed: boolean;
	clusterCloudsAllowed: boolean;
	starScale: number; // star count scale (sky shell + field stars)
	linkSegments: number; // polyline segments per curved link (curvature > 0 only)
	/** Soft halo + hub glow in the node sprite (off = cheaper fragment path). */
	nodeHalo: boolean;
	/** Cap for ambient-only animation (twinkle/drift); null = uncapped. */
	ambientFps: number | null;
	nodeCap: number | null; // top-N nodes by degree
	linkCap: number | null; // top-N links by min endpoint degree
	hubLabels: number;
	neighborLabels: number;
	hoverThrottleMs: number | null; // null = tap only (touch has no hover)
}

/** Drawing-buffer pixel budget for supersampling / auto Ultra (about one 4K frame). */
export const ULTRA_PIXEL_BUDGET = 3840 * 2160;

/** Effective device pixel ratio shared by the main pass and the post chain of one tier. */
export function effectivePixelRatio(devicePixelRatio: number, cap: number): number {
	return Math.min(devicePixelRatio, cap);
}

/**
 * Pixel ratio for a tier at a given CSS viewport, times the governor's render scale.
 * Supersampling tiers render above the device ratio when the budget allows and below it on
 * huge viewports so the buffer never exceeds the budget; never below 1 (or the device ratio if lower).
 */
export function tierPixelRatio(tier: QualityTier, devicePixelRatio: number, cssW: number, cssH: number, renderScale = 1): number {
	const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
	let pr = effectivePixelRatio(dpr, tier.pixelRatioCap);
	if (tier.supersample) {
		const area = Math.max(cssW, 1) * Math.max(cssH, 1);
		pr = Math.min(tier.pixelRatioCap, Math.max(Math.sqrt(ULTRA_PIXEL_BUDGET / area), Math.min(dpr, 1)));
	}
	return Math.max(pr * renderScale, 0.5);
}

export const TIERS: Record<TierId, QualityTier> = {
	low: {
		id: 'low',
		pixelRatioCap: 1,
		supersample: false,
		composer: false,
		bloomAllowed: false,
		bloomScale: 0,
		msaa: 0,
		nebulaAllowed: false,
		clusterCloudsAllowed: false,
		starScale: 0.35,
		linkSegments: 4,
		nodeHalo: false,
		ambientFps: 30,
		nodeCap: null,
		linkCap: null,
		hubLabels: 6,
		neighborLabels: 10,
		hoverThrottleMs: 80,
	},
	balanced: {
		id: 'balanced',
		pixelRatioCap: 1.5,
		supersample: false,
		composer: true,
		bloomAllowed: true,
		bloomScale: 0.5,
		msaa: 0,
		nebulaAllowed: true,
		clusterCloudsAllowed: true,
		starScale: 0.6,
		linkSegments: 6,
		nodeHalo: true,
		ambientFps: 30,
		nodeCap: null,
		linkCap: null,
		hubLabels: 10,
		neighborLabels: 14,
		hoverThrottleMs: 50,
	},
	high: {
		id: 'high',
		pixelRatioCap: 2,
		supersample: false,
		composer: true,
		bloomAllowed: true,
		bloomScale: 1,
		msaa: 4,
		nebulaAllowed: true,
		clusterCloudsAllowed: true,
		starScale: 1,
		linkSegments: 8,
		nodeHalo: true,
		ambientFps: null,
		nodeCap: null,
		linkCap: null,
		hubLabels: 14,
		neighborLabels: 20,
		hoverThrottleMs: 30,
	},
	ultra: {
		id: 'ultra',
		pixelRatioCap: 2,
		supersample: true,
		composer: true,
		bloomAllowed: true,
		bloomScale: 1,
		msaa: 8,
		nebulaAllowed: true,
		clusterCloudsAllowed: true,
		starScale: 1.35,
		linkSegments: 12,
		nodeHalo: true,
		ambientFps: null,
		nodeCap: null,
		linkCap: null,
		hubLabels: 14,
		neighborLabels: 20,
		hoverThrottleMs: 30,
	},
	mobile: {
		id: 'mobile',
		pixelRatioCap: 1.5,
		supersample: false,
		composer: true, // bloom stays off; OutputPass keeps the nebula's color pipeline as before
		bloomAllowed: false,
		bloomScale: 0,
		msaa: 0,
		nebulaAllowed: true,
		clusterCloudsAllowed: false,
		starScale: 0.32,
		linkSegments: 4,
		nodeHalo: false,
		ambientFps: 30,
		nodeCap: 1500,
		linkCap: 12_000,
		hubLabels: 6,
		neighborLabels: 8,
		hoverThrottleMs: null,
	},
};

// ---------- Auto start tier ----------

export interface DeviceInfo {
	/** UNMASKED_RENDERER_WEBGL (or RENDERER when the debug extension is missing); null if unknown. */
	gpu: string | null;
	devicePixelRatio: number;
	viewportW: number;
	viewportH: number;
	hardwareConcurrency?: number;
	deviceMemory?: number;
}

const LOW_GPU = /intel|\buhd\b|iris|mali|adreno|powervr|llvmpipe|swiftshader|microsoft basic|software/i;
const INTEGRATED_RADEON = /radeon\s*(\(tm\))?\s*graphics|radeon\s+vega\s+\d+\s+graphics/i;
const HIGH_GPU = [
	/\brtx\b/i, // GeForce / Quadro RTX
	/\bgtx\s*1[6-9]\d\d/i, // GTX 16xx
	/\brx\s*[6-9]\d{3}/i, // Radeon RX 6000 / 7000 / 9000
	/apple\s+m\d/i, // Apple M-series
];

/** GPU string → hardware class, before device caps (exported for tests). */
export function classifyGpu(gpu: string | null): TierId {
	if (!gpu) return 'balanced';
	if (HIGH_GPU.some((re) => re.test(gpu))) return 'high';
	if (INTEGRATED_RADEON.test(gpu)) return 'balanced';
	if (LOW_GPU.test(gpu)) return 'low';
	return 'balanced'; // unknown discrete GPU: safe middle, the governor can climb
}

function rank(id: TierId): number {
	return Math.max(TIER_LADDER.indexOf(id), 0);
}

/** Start tier for Auto plus the highest tier the governor may climb to. */
export function pickAutoTier(d: DeviceInfo): { start: TierId; ceiling: TierId } {
	let start = classifyGpu(d.gpu);
	const nativePixels = d.viewportW * d.viewportH * d.devicePixelRatio * d.devicePixelRatio;
	if (start === 'high' && nativePixels > 0 && nativePixels <= ULTRA_PIXEL_BUDGET) start = 'ultra';
	const weakHost =
		(d.hardwareConcurrency !== undefined && d.hardwareConcurrency > 0 && d.hardwareConcurrency <= 4) ||
		(d.deviceMemory !== undefined && d.deviceMemory > 0 && d.deviceMemory <= 4);
	let ceiling: TierId = TIER_LADDER[Math.min(rank(start) + 1, TIER_LADDER.length - 1)] ?? 'ultra';
	if (weakHost) {
		if (rank(start) > rank('balanced')) start = 'balanced';
		if (rank(ceiling) > rank('balanced')) ceiling = 'balanced';
	}
	return { start, ceiling };
}

let cachedGpu: string | null | undefined;

/** Read the GPU renderer string once per session from a throwaway context (null if unavailable). */
export function probeGpu(doc: Document): string | null {
	if (cachedGpu !== undefined) return cachedGpu;
	cachedGpu = null;
	try {
		const canvas = doc.defaultView ? createEl('canvas') : null;
		if (!canvas) return cachedGpu;
		const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
		if (gl) {
			const ext = gl.getExtension('WEBGL_debug_renderer_info');
			const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
			cachedGpu = typeof name === 'string' && name.trim() ? name : null;
			gl.getExtension('WEBGL_lose_context')?.loseContext();
		}
	} catch {
		cachedGpu = null;
	}
	return cachedGpu;
}

// ---------- Frame-time governor ----------

export const RENDER_SCALES = [1, 0.85, 0.7] as const;

export interface GovernorOptions {
	budgetMs?: number; // step down above this (smoothed frame time)
	calmMs?: number; // count as calm below this
	overHoldMs?: number; // time above budget before stepping down
	calmHoldMs?: number; // first calm period before stepping up
	maxCalmHoldMs?: number; // backoff ceiling
	settleMs?: number; // ignore samples right after a change (shader compile, resize)
}

/** Samples after a step-down's settle window before judging whether it helped. */
const PROBE_SAMPLES = 20;
/** A step-down must cut the smoothed frame time by at least this share to count as helping. */
const PROBE_MIN_GAIN = 0.08;
/** A learned floor expires after this long and is re-probed (the cap may have been lifted). */
const FLOOR_TTL_MS = 120_000;

/**
 * Hysteresis governor: lowers render scale (1 → 0.85 → 0.7) before dropping a tier,
 * steps down after ~1.5 s above the 20 ms budget, steps up only after a sustained calm period.
 * Each step-down that undoes a step-up doubles the calm period required next time.
 *
 * Every step-down is a probe: if the frame time does not drop, the GPU was not the limit
 * (50 Hz display, power-saver or 30 fps cap, CPU-bound), so the step is undone and that frame
 * time becomes the floor: budget = max(20, 1.25 × floor), calm = max(17.5, 1.05 × floor).
 * The floor clears as soon as frames run clearly faster than it again, or after FLOOR_TTL_MS.
 */
export class QualityGovernor {
	tier: TierId;
	private scaleIdx = 0;
	private ceiling: TierId;
	private ema: number | null = null;
	private overSince: number | null = null;
	private calmSince: number | null = null;
	private lastChangeAt = -Infinity;
	private lastStepUp = false;
	private calmHold: number;
	/** Frame time that cheaper rendering could not beat (refresh period / cap); 0 = unknown. */
	private floorMs = 0;
	private floorAt = 0;
	private samplesSinceChange = 0;
	private probe: { ema: number; tier: TierId; scaleIdx: number; calmHold: number; lastStepUp: boolean } | null = null;
	private readonly o: Required<GovernorOptions>;
	/** Manual quality: the governor never moves. */
	enabled = true;

	constructor(start: TierId, ceiling: TierId = start, opts: GovernorOptions = {}) {
		this.o = { budgetMs: 20, calmMs: 17.5, overHoldMs: 1500, calmHoldMs: 10_000, maxCalmHoldMs: 160_000, settleMs: 1000, ...opts };
		this.tier = start;
		this.ceiling = rank(ceiling) < rank(start) ? start : ceiling;
		this.calmHold = this.o.calmHoldMs;
	}

	get renderScale(): number {
		return RENDER_SCALES[this.scaleIdx] ?? 1;
	}

	get requiredCalmMs(): number {
		return this.calmHold;
	}

	/** Current step-down threshold (raised above 20 ms on slower displays or capped frame rates). */
	get budgetMs(): number {
		return Math.max(this.o.budgetMs, this.floorMs * 1.25);
	}

	private get calmLimitMs(): number {
		return Math.max(this.o.calmMs, this.floorMs * 1.05);
	}

	/** Restart measuring (after an idle period, a pause or a manual change). */
	resetWindow(now: number): void {
		this.ema = null;
		this.overSince = null;
		this.calmSince = null;
		this.lastChangeAt = now;
		this.samplesSinceChange = 0;
		this.probe = null;
	}

	/** A gap in the sample stream (idle, capped or paused frames): hold timers restart, the average stays. */
	interrupt(): void {
		this.overSince = null;
		this.calmSince = null;
	}

	/** Feed one continuous frame interval; returns true when tier or scale changed. */
	sample(now: number, frameMs: number): boolean {
		if (!this.enabled || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) return false;
		if (now - this.lastChangeAt < this.o.settleMs) return false;
		this.ema = this.ema === null ? frameMs : this.ema + (frameMs - this.ema) * 0.15;
		this.samplesSinceChange++;
		if (this.floorMs > 0 && (this.ema < this.floorMs * 0.85 || now - this.floorAt > FLOOR_TTL_MS)) this.floorMs = 0; // cap lifted / re-probe
		if (this.probe && this.samplesSinceChange >= PROBE_SAMPLES) {
			const p = this.probe;
			this.probe = null;
			if (this.ema > p.ema * (1 - PROBE_MIN_GAIN)) {
				// cheaper rendering did not help: undo the step, remember the floor
				this.floorMs = Math.max(this.floorMs, Math.min(this.ema, p.ema));
				this.floorAt = now;
				this.tier = p.tier;
				this.scaleIdx = p.scaleIdx;
				this.calmHold = p.calmHold;
				this.lastStepUp = p.lastStepUp;
				this.resetWindow(now);
				return true;
			}
		}
		if (this.ema > this.budgetMs) {
			this.calmSince = null;
			this.overSince ??= now;
			if (!this.probe && now - this.overSince >= this.o.overHoldMs) return this.stepDown(now);
		} else if (this.ema < this.calmLimitMs) {
			this.overSince = null;
			this.calmSince ??= now;
			if (now - this.calmSince >= this.calmHold) return this.stepUp(now);
		} else {
			this.overSince = null;
			this.calmSince = null;
		}
		return false;
	}

	private stepDown(now: number): boolean {
		if (this.scaleIdx >= RENDER_SCALES.length - 1 && rank(this.tier) === 0) return false; // already at the bottom
		const probe = { ema: this.ema ?? 0, tier: this.tier, scaleIdx: this.scaleIdx, calmHold: this.calmHold, lastStepUp: this.lastStepUp };
		if (this.lastStepUp) this.calmHold = Math.min(this.calmHold * 2, this.o.maxCalmHoldMs);
		this.lastStepUp = false;
		this.resetWindow(now);
		this.probe = probe;
		if (this.scaleIdx < RENDER_SCALES.length - 1) {
			this.scaleIdx++;
		} else {
			this.tier = TIER_LADDER[rank(this.tier) - 1] ?? this.tier;
			this.scaleIdx = 0;
		}
		return true;
	}

	private stepUp(now: number): boolean {
		this.resetWindow(now);
		if (this.scaleIdx > 0) this.scaleIdx--;
		else if (rank(this.tier) < rank(this.ceiling)) this.tier = TIER_LADDER[rank(this.tier) + 1] ?? this.tier;
		else return false; // already at the ceiling
		this.lastStepUp = true;
		return true;
	}
}

/** Sample budget for the composer target: samples × buffer pixels (≈ 1080p×8, 1440p×4, 4K×2). */
export const MSAA_SAMPLE_BUDGET = 1920 * 1080 * 8;

/** MSAA samples for a buffer size: largest power of two ≤ tier/device limits that fits the budget. */
export function msaaSamples(tierSamples: number, bufferPixels: number, maxSamples: number): number {
	let s = Math.min(tierSamples, maxSamples);
	if (!(s >= 2) || !(bufferPixels > 0)) return 0;
	s = 2 ** Math.floor(Math.log2(s));
	while (s >= 2 && s * bufferPixels > MSAA_SAMPLE_BUDGET) s /= 2;
	return s >= 2 ? s : 0;
}
