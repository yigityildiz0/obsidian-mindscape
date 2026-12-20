import { describe, expect, it } from 'vitest';
import { MOUSE, TOUCH } from 'three';
import { dragMode, isControlScheme, orbitControlsMapping } from '../src/interactions/controlScheme';

const none = { shift: false, alt: false, ctrl: false, meta: false };

describe('control scheme → OrbitControls mapping', () => {
	it('graph: touch pans with one finger, pinch zooms and rotates with two', () => {
		const m = orbitControlsMapping('graph');
		expect(m.touches).toEqual({ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE });
	});

	it('orbit: upstream touch (one finger rotates, two dolly + pan)', () => {
		expect(orbitControlsMapping('orbit').touches).toEqual({ ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN });
	});

	it('both schemes leave left/right mouse to the live drag resolver and keep middle = dolly', () => {
		for (const scheme of ['graph', 'orbit'] as const) {
			expect(orbitControlsMapping(scheme).mouseButtons).toEqual({ LEFT: null, MIDDLE: MOUSE.DOLLY, RIGHT: null });
		}
	});
});

describe('dragMode (modifiers are read live per pointer move)', () => {
	it('graph: left pans; right, Alt+left and Shift+left orbit', () => {
		expect(dragMode('graph', 0, none)).toBe('pan');
		expect(dragMode('graph', 2, none)).toBe('orbit');
		expect(dragMode('graph', 0, { ...none, alt: true })).toBe('orbit');
		expect(dragMode('graph', 0, { ...none, shift: true })).toBe('orbit');
	});

	it('orbit: left orbits; right and Shift/Ctrl/Cmd+left pan', () => {
		expect(dragMode('orbit', 0, none)).toBe('orbit');
		expect(dragMode('orbit', 2, none)).toBe('pan');
		expect(dragMode('orbit', 0, { ...none, shift: true })).toBe('pan');
		expect(dragMode('orbit', 0, { ...none, ctrl: true })).toBe('pan');
		expect(dragMode('orbit', 0, { ...none, meta: true })).toBe('pan');
	});

	it('releasing a modifier mid-drag switches the mode back', () => {
		expect(dragMode('graph', 0, { ...none, shift: true })).toBe('orbit');
		expect(dragMode('graph', 0, none)).toBe('pan');
	});

	it('middle button is left to OrbitControls', () => {
		expect(dragMode('graph', 1, none)).toBeNull();
		expect(dragMode('orbit', 1, none)).toBeNull();
	});

	it('validates stored values', () => {
		expect(isControlScheme('graph')).toBe(true);
		expect(isControlScheme('orbit')).toBe(true);
		expect(isControlScheme('trackball')).toBe(false);
		expect(isControlScheme(undefined)).toBe(false);
	});
});
