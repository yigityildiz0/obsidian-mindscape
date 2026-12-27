import { describe, expect, it } from 'vitest';
import { isNeutral, labDistance, hexToLab, labToHex, minDistance, pickColor, spreadColors } from '../src/render/colorSpace';

describe('colour separation', () => {
	const near = ['#e69f00', '#e6a820', '#56b4e9', '#5ab0f0', '#f1f5f9'];
	it('round trip', () => expect(labToHex(hexToLab('#56b4e9'))).toBe('#56b4e9'));
	it('pulls similar colours apart, keeps them recognisable and leaves neutrals alone', () => {
		const m = spreadColors(near, 1);
		expect(minDistance([...m.values()])).toBeGreaterThan(minDistance(near) * 3);
		for (const [a, b] of m) expect(labDistance(hexToLab(a), hexToLab(b))).toBeLessThan(0.3);
		expect(m.get('#f1f5f9')).toBe('#f1f5f9');
		expect([...spreadColors(near, 0).values()]).toEqual(near);
		expect(isNeutral('#9aa4b2')).toBe(true);
	});
	it('the red-green mode helps red-green blind eyes', () => {
		const list = ['#d55e00', '#7f9a00', '#c2a300', '#0072b2', '#cc79a7'];
		expect(minDistance([...spreadColors(list, 1, true).values()], 'deutan')).toBeGreaterThan(minDistance(list, 'deutan'));
	});
	it('theme colours go first while they are clear enough', () => {
		expect(pickColor([], ['#46d4dc'])).toBe('#46d4dc');
		expect(pickColor(['#46d4dc'], ['#46d4dc'])).not.toBe('#46d4dc');
	});
});
