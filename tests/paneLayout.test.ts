import { describe, expect, it } from 'vitest';
import { freeArea, isDocked, isTight, placeCard } from '../src/overlay/paneLayout';

const base = { y: 300, paneW: 1280, paneH: 800, cardW: 280, cardH: 250, left: 318, right: 64 };

describe('pane layout', () => {
	it('centers the scene in the space the panel and the buttons leave free', () => {
		expect(freeArea(1280, 318, 64)).toEqual({ shift: 127, share: (1280 - 382) / 1280 });
		expect(freeArea(1280, 0, 0)).toEqual({ shift: 0, share: 1 });
	});

	it('uses the whole pane when almost nothing would be left, or the size is unknown', () => {
		expect([freeArea(500, 318, 64), freeArea(0, 318, 64)]).toEqual([{ shift: 0, share: 1 }, { shift: 0, share: 1 }]);
	});

	it('docks on phones and in narrow panes, not while the size is unknown', () => {
		expect([isDocked(1200, 300, true), isDocked(560, 300, false), isDocked(900, 300, false), isDocked(0, 300, false)]).toEqual([true, true, false, false]);
		expect(isDocked(800, 480, false)).toBe(true); // a wide panel needs more room
		expect([isTight(900, 300), isTight(1280, 300)]).toEqual([true, false]);
	});

	it('puts the card beside its node', () => {
		expect(placeCard({ ...base, x: 500 })).toEqual({ x: 516, y: 260 });
		expect(placeCard({ ...base, x: 1100 }).x).toBe(1100 - 16 - 280);
	});

	it('keeps the card out from under the panel and the navigation cluster', () => {
		for (let x = -200; x <= 1500; x += 25) {
			const p = placeCard({ ...base, x });
			expect(p.x).toBeGreaterThanOrEqual(base.left);
			expect(p.x + base.cardW).toBeLessThanOrEqual(base.paneW - base.right);
		}
	});

	it('stays inside the pane when there is no room beside the panel', () => {
		const p = placeCard({ ...base, x: 300, paneW: 570, paneH: 200, left: 318 });
		expect(p.x).toBeGreaterThanOrEqual(8);
		expect(p.x + base.cardW).toBeLessThanOrEqual(570);
		expect(p.y).toBe(12);
	});
});
