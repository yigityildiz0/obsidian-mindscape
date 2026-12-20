import { MOUSE, TOUCH } from 'three';

/**
 * Camera control schemes.
 * - 'graph': like the core Graph view. Left-drag pans; right-drag, Alt+left or Shift+left orbits;
 *   middle-drag dollies; one finger pans, two fingers pinch-zoom and rotate.
 * - 'orbit': the upstream Galaxy View feel. Left-drag orbits; right-drag, Shift/Ctrl/Cmd+left pans.
 *
 * Mouse left/right drags are resolved per pointer move by {@link dragMode}, so modifiers are read live.
 * OrbitControls keeps wheel, middle-drag dolly and touch, configured by {@link orbitControlsMapping}.
 */
export type ControlScheme = 'graph' | 'orbit';

export const CONTROL_SCHEMES: readonly ControlScheme[] = ['graph', 'orbit'];

export type DragMode = 'pan' | 'orbit' | null;

export interface DragModifiers {
	shift: boolean;
	alt: boolean;
	ctrl: boolean;
	meta: boolean;
}

export interface OrbitControlsMapping {
	/** null disables a button inside OrbitControls (its switch falls through to NONE). */
	mouseButtons: { LEFT: MOUSE | null; MIDDLE: MOUSE | null; RIGHT: MOUSE | null };
	touches: { ONE: TOUCH; TWO: TOUCH };
}

/** What OrbitControls itself handles for a scheme (left/right mouse drags are ours). */
export function orbitControlsMapping(scheme: ControlScheme): OrbitControlsMapping {
	return {
		mouseButtons: { LEFT: null, MIDDLE: MOUSE.DOLLY, RIGHT: null },
		touches:
			scheme === 'graph'
				? { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE }
				: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
	};
}

/**
 * Which camera action a mouse drag performs right now.
 * @param button the button that started the drag (0 left, 1 middle, 2 right)
 */
export function dragMode(scheme: ControlScheme, button: number, mods: DragModifiers): DragMode {
	if (button === 2) return scheme === 'graph' ? 'orbit' : 'pan';
	if (button !== 0) return null; // middle = OrbitControls dolly
	if (scheme === 'graph') return mods.alt || mods.shift ? 'orbit' : 'pan';
	return mods.shift || mods.ctrl || mods.meta ? 'pan' : 'orbit';
}

export function isControlScheme(v: unknown): v is ControlScheme {
	return v === 'graph' || v === 'orbit';
}
