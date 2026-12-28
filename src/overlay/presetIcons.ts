// 每个预设的手绘小图标（用 createSvg 现画，避免 innerHTML；颜色跟随预设主题色）。
type Attr = Record<string, string | number>;
interface Shape {
	tag: 'circle' | 'ellipse' | 'path' | 'line';
	attr: Attr;
}

const DOT = (cx: number, cy: number, r: number): Shape => ({ tag: 'circle', attr: { cx, cy, r, fill: 'currentColor', stroke: 'none' } });
const P = (d: string): Shape => ({ tag: 'path', attr: { d } });

const ICONS: Record<string, Shape[]> = {
	galaxy: [DOT(12, 12, 2.6), { tag: 'ellipse', attr: { cx: 12, cy: 12, rx: 9.5, ry: 4, transform: 'rotate(-20 12 12)' } }, DOT(20.4, 8, 1.5), DOT(5.2, 16.6, 1.1)],
	minimal: [DOT(6, 16, 1.6), DOT(13, 8, 1.6), DOT(18, 16, 1.6), P('M6 16 L13 8 L18 16')],
	supernova: [
		DOT(12, 12, 3),
		P('M12 3 L12 6'), P('M12 18 L12 21'), P('M3 12 L6 12'), P('M18 12 L21 12'),
		P('M6 6 L8 8'), P('M16 16 L18 18'), P('M18 6 L16 8'), P('M8 16 L6 18'),
	],
	// —— Mindscape additions ——
	cortex: [
		P('M11.2 5.5 C 7 4.5 3.8 7.5 4.4 11 C 3.6 14.5 6.5 18.5 11.2 17.5 Z'),
		P('M12.8 5.5 C 17 4.5 20.2 7.5 19.6 11 C 20.4 14.5 17.5 18.5 12.8 17.5 Z'),
		P('M7 9.5 C 8.5 10.5 8.5 12 7 13'),
		P('M17 9.5 C 15.5 10.5 15.5 12 17 13'),
	],
	web: [P('M12 2 V22'), P('M3.3 7 L20.7 17'), P('M20.7 7 L3.3 17'), P('M12 5 Q14 8.5 18 8.5 Q16 12 18 15.5 Q14 15.5 12 19 Q10 15.5 6 15.5 Q8 12 6 8.5 Q10 8.5 12 5 Z'), P('M12 8.8 Q13 10.5 14.8 10.4 Q13.8 12 14.8 13.6 Q13 13.5 12 15.2 Q11 13.5 9.2 13.6 Q10.2 12 9.2 10.4 Q11 10.5 12 8.8 Z')],
	nerve: [DOT(12, 12, 2), P('M12 12 C 15 10 15 6 18 4'), P('M12 12 C 16 12 18 14 21 13'), P('M12 12 C 12 16 9 17 9 21'), P('M12 12 C 8 12 6 9 3 10'), P('M12 12 C 10 8 8 6 8 3'), P('M12 12 C 15 15 16 18 19 19')],
	stream: [P('M2 13 C 7 11 11 15 22 11.5'), P('M7 12.4 C 10 10 11 7 15 5'), P('M12 13 C 15 14 16 17 20 18.5'), P('M11.5 8.5 C 13 8 14 9 17 8.5')],
	wave: [P('M2 9 C 6 5 9 5 12 9 C 15 13 18 13 22 9'), P('M2 13 C 6 9 9 9 12 13 C 15 17 18 17 22 13'), P('M2 17 C 6 13 9 13 12 17 C 15 21 18 21 22 17')],
	compass: [{ tag: 'circle', attr: { cx: 12, cy: 12, r: 9 } }, P('M12 1.5 L12 4.5'), P('M12 19.5 L12 22.5'), P('M1.5 12 L4.5 12'), P('M19.5 12 L22.5 12'), DOT(12, 12, 1.3), DOT(9, 9, 0.9), DOT(15, 10, 0.9), DOT(14, 15, 0.9), DOT(9, 14.5, 0.9)],
	ribbon: [P('M2 18 C 6 14 9 21 13 17 C 16 14 19 18 22 15'), P('M4 16 V5'), P('M8 17.4 V7'), P('M12 17.6 V4'), P('M16 15.6 V6'), P('M20 16 V4.5')],
	petals: [DOT(12, 12, 1.5), P('M12 12 C 8 8 9 4 12 2.5 C 15 4 16 8 12 12'), P('M12 12 C 16 8 20 9 21.5 12 C 20 15 16 16 12 12'), P('M12 12 C 16 16 15 20 12 21.5 C 9 20 8 16 12 12'), P('M12 12 C 8 16 4 15 2.5 12 C 4 9 8 8 12 12')],
	reactor: [DOT(12, 12, 2.2), P('M12 5 A 7 7 0 0 1 19 12'), P('M12 19 A 7 7 0 0 1 5 12'), P('M3 12 A 9 9 0 0 1 7 4.6'), P('M21 12 A 9 9 0 0 1 17 19.4')],
	circuit: [P('M8.5 8.5 H15.5 V15.5 H8.5 Z'), P('M10.5 8.5 V5 L8 2.5'), P('M13.5 15.5 V19 L16 21.5'), P('M15.5 10.5 H19 L21.5 8'), P('M8.5 13.5 H5 L2.5 16'), DOT(12, 12, 1.3)],
	isles: [P('M4 12 C 4 7 9 6 11 8 C 14 10 11 15 8 15.5 C 5.5 15.5 4 14 4 12 Z'), P('M6.3 11.8 C 6.5 9.8 8.6 9.2 9.4 10.4 C 10 12 8.6 13.4 7.6 13.4 C 6.7 13.4 6.2 12.7 6.3 11.8 Z'), P('M15 16 C 15 13.5 18.5 12.5 20 14.5 C 21 17 18.5 19.5 16.8 19 C 15.6 18.6 15 17.4 15 16 Z'), DOT(17, 6, 1.1)],
	vortex: [P('M12 13 C 13 11 16 12 15.5 14.5 C 14.5 17.5 9 17.5 8 13.5 C 7 8.5 14 5.5 18 9.5 C 21.5 13.5 18.5 20 13 21'), P('M4 15 C 2.5 9 6 4 11.5 3.5'), DOT(12, 13, 1.1)],
	bridges: [P('M2 18 H22'), P('M4 18 C 5 10 12 10 13 18'), P('M8 18 C 9 4 19 4 20 18'), DOT(4, 18, 1.1), DOT(8, 18, 1.1), DOT(13, 18, 1.1), DOT(20, 18, 1.1)],
	mandala: [{ tag: 'circle', attr: { cx: 12, cy: 12, r: 9.5 } }, P('M12 2.5 C 11 9 9 11 2.5 12 C 9 13 11 15 12 21.5 C 13 15 15 13 21.5 12 C 15 11 13 9 12 2.5'), DOT(12, 12, 1.2)],
	crystal: [P('M12 2 L16 7 L14.5 16 H9.5 L8 7 Z'), P('M8 7 H16'), P('M12 2 V16'), P('M8.6 11 L4 9 L3.5 14 L9.5 16'), P('M15.4 11 L20 10 L20.5 15 L14.5 16'), P('M9.5 16 L12 21.5 L14.5 16')],
	helix: [P('M7 2 C 7 8 17 9 17 15 C 17 19 14 20 13 22'), P('M17 2 C 17 8 7 9 7 15 C 7 19 10 20 11 22'), P('M8.5 5.5 H15.5'), P('M8 15 H16'), P('M9 18.4 H15')],
	tree: [P('M12 22 V11'), P('M12 14 C 9 13 8 11 7 9'), P('M12 12 C 15 11 16 9 17 7'), DOT(7, 7, 2.4), DOT(12, 5, 2.8), DOT(17.4, 6.4, 2.3), P('M12 20 C 10 20 8 21 7 22'), P('M12 20 C 14 20 16 21 17 22')],
	jelly: [P('M4 11 C 4 5 8 2.5 12 2.5 C 16 2.5 20 5 20 11 C 17 9.6 15 12 12 10.6 C 9 12 7 9.6 4 11 Z'), P('M7 12 C 6 15 8.5 17 7 21'), P('M12 12.5 C 10.8 16 13.2 18 12 22'), P('M17 12 C 18 15 15.5 17 17 21')],
	custom: [{ tag: 'path', attr: { d: 'M12 4 L14.2 9.2 L20 9.7 L15.6 13.5 L17 19 L12 16 L7 19 L8.4 13.5 L4 9.7 L9.8 9.2 Z', fill: 'currentColor', 'fill-opacity': 0.28 } }],
};

/** 在 parent 里画出某预设的图标（color = 预设主题色，通过 currentColor 生效） */
export function drawPresetIcon(parent: HTMLElement, id: string, color: string): void {
	const svg = parent.createSvg('svg', {
		attr: { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
	});
	svg.style.setProperty('color', color);
	for (const s of ICONS[id] ?? ICONS['custom'] ?? []) svg.createSvg(s.tag, { attr: s.attr });
}
