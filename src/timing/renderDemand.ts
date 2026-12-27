/**
 * Render-on-demand decision. 'continuous' = something moves (render every frame),
 * 'ambient' = only background twinkle/drift (capped on cheap tiers, and on every tier once calm),
 * 'idle' = nothing changes on screen, stop requesting frames until woken.
 */
export type FrameDemand = 'continuous' | 'ambient' | 'idle';

export interface FrameDemandInput {
	/** Layout still simulating, or new positions arrived this frame. */
	layoutActive: boolean;
	/** Camera position/orientation changed since the previous frame (includes damping). */
	cameraMoving: boolean;
	/** Tween, path, WASD fly, cruise or auto-orbit in progress (or pending). */
	directorAnimating: boolean;
	/** Reveal, focus fade or opening shot. */
	effectsAnimating: boolean;
	pulsesAlive: boolean;
	/** Starfield twinkle / sky, nebula or mote drift visible. */
	ambient: boolean;
	/** prefers-reduced-motion: ambient drift is frozen, so it never keeps frames coming. */
	reducedMotion: boolean;
	/** Benchmark run drives frames itself. */
	bench: boolean;
}

/** No input or wake-up for this long → ambient-only frames drop to the calm rate. */
export const AMBIENT_CALM_AFTER_MS = 5000;

export function frameDemand(s: FrameDemandInput): FrameDemand {
	if (s.bench || s.layoutActive || s.cameraMoving || s.directorAnimating || s.effectsAnimating || s.pulsesAlive) {
		return 'continuous';
	}
	return s.ambient && !s.reducedMotion ? 'ambient' : 'idle';
}

/** Your own movement keeps the display rate for this long before the slow rotation settles to its own rate. */
export const CRUISE_CALM_AFTER_MS = 1200;

/** Slow idle rotation needs no 180 fps: its own rate while the window is in use, half of it (30 at most) behind another one. */
export function cruiseIntervalMs(fps: number, focused: boolean): number {
	if (!focused) return 1000 / 30;
	return fps > 0 ? 1000 / fps : 0;
}

/**
 * Minimum frame interval for a demand (0 = every display frame). Ambient frames follow the tier
 * cap while the user is active; once calm they halve it (uncapped tiers drop to 30 fps), since
 * slow sky drift does not need the display rate.
 */
export function demandIntervalMs(demand: FrameDemand, ambientFps: number | null, calm = false): number {
	if (demand !== 'ambient') return 0;
	const fps = calm ? (ambientFps !== null && ambientFps > 0 ? ambientFps / 2 : 30) : ambientFps;
	return fps !== null && fps > 0 ? 1000 / fps : 0;
}
