/**
 * Render-on-demand decision. 'continuous' = something moves (render every frame),
 * 'ambient' = only background twinkle/drift (may be capped to ~30 fps on cheap tiers),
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
	/** Benchmark run drives frames itself. */
	bench: boolean;
}

export function frameDemand(s: FrameDemandInput): FrameDemand {
	if (s.bench || s.layoutActive || s.cameraMoving || s.directorAnimating || s.effectsAnimating || s.pulsesAlive) {
		return 'continuous';
	}
	return s.ambient ? 'ambient' : 'idle';
}

/** Minimum frame interval for a demand (0 = every display frame). */
export function demandIntervalMs(demand: FrameDemand, ambientFps: number | null): number {
	return demand === 'ambient' && ambientFps !== null && ambientFps > 0 ? 1000 / ambientFps : 0;
}
