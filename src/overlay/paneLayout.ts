/** Room the note card, the navigation buttons and the open help card need, including their margins. */
const CARD_ROOM = 288;
const BUTTONS_ROOM = 64;
const HELP_ROOM = 352;

const CARD_GAP = 16;
const EDGE = 8;
const EDGE_Y = 12;

/** Panel, note card and buttons do not fit side by side: show one at a time. */
export function isDocked(paneWidth: number, panelWidth: number, mobile: boolean): boolean {
	return mobile || (paneWidth > 0 && paneWidth < panelWidth + CARD_ROOM + BUTTONS_ROOM);
}

/** They do, but not together with the open help card. */
export function isTight(paneWidth: number, panelWidth: number): boolean {
	return paneWidth < panelWidth + CARD_ROOM + HELP_ROOM;
}

/** Below this share of the pane the panel covers nearly everything, so the scene keeps the whole pane. */
const MIN_FREE_SHARE = 0.35;

/** Where the scene belongs beside the panel: pixels to move its middle to the right, and the share of the width it can use. */
export function freeArea(paneW: number, left: number, right: number): { shift: number; share: number } {
	const share = paneW > 0 ? (paneW - left - right) / paneW : 0;
	return share < MIN_FREE_SHARE ? { shift: 0, share: 1 } : { shift: (left - right) / 2, share };
}

export interface CardBox {
	/** Projected node position. */
	x: number;
	y: number;
	paneW: number;
	paneH: number;
	cardW: number;
	cardH: number;
	/** Space taken by the panel on the left and the navigation cluster on the right. */
	left: number;
	right: number;
}

/** Top-left corner of the note card: beside its node, but never under the panel or the navigation cluster. */
export function placeCard(b: CardBox): { x: number; y: number } {
	const min = b.left + b.cardW + EDGE <= b.paneW ? b.left : EDGE;
	const max = Math.max(b.paneW - Math.max(b.right, EDGE) - b.cardW, min);
	const beside = b.x + CARD_GAP + b.cardW > max + b.cardW ? b.x - CARD_GAP - b.cardW : b.x + CARD_GAP;
	return {
		x: Math.min(Math.max(beside, min), max),
		y: Math.min(Math.max(b.y - 40, EDGE_Y), Math.max(b.paneH - b.cardH - EDGE_Y, EDGE_Y)),
	};
}
