// 每个预设的手绘小图标（用 createSvg 现画，避免 innerHTML；颜色跟随预设主题色）。
type Attr = Record<string, string | number>;
interface Shape {
	tag: 'circle' | 'ellipse' | 'path' | 'line';
	attr: Attr;
}

const DOT = (cx: number, cy: number, r: number): Shape => ({ tag: 'circle', attr: { cx, cy, r, fill: 'currentColor', stroke: 'none' } });
const P = (d: string): Shape => ({ tag: 'path', attr: { d } });

const ICONS: Record<string, Shape[]> = {
	galaxy: [DOT(12, 12, 1.7), P('M12 12 C 17 9 20 13 17 17'), P('M12 12 C 7 15 4 11 7 7')],
	spiral: [DOT(12, 12, 1.5), P('M12 12 C 18.5 10 19 16.5 13 18.5'), P('M12 12 C 5.5 14 5 7.5 11 5.5')],
	orbits: [
		DOT(12, 12, 1.7),
		{ tag: 'ellipse', attr: { cx: 12, cy: 12, rx: 8, ry: 4 } },
		{ tag: 'ellipse', attr: { cx: 12, cy: 12, rx: 4.6, ry: 2.3 } },
		DOT(20, 12, 1.1),
	],
	nebula: [{ tag: 'path', attr: { d: 'M8 13 C 6 9 11 6 14 9 C 18 8 19 14 15 15 C 13 18 8 17 8 13 Z', fill: 'currentColor', 'fill-opacity': 0.22 } }],
	minimal: [DOT(6, 16, 1.6), DOT(13, 8, 1.6), DOT(18, 16, 1.6), P('M6 16 L13 8 L18 16')],
	fireworks: [
		P('M12 12 L12 5'), P('M12 12 L17.5 8'), P('M12 12 L19 13.5'), P('M12 12 L15 18.5'), P('M12 12 L8 18'), P('M12 12 L5 13.5'), P('M12 12 L7 8'),
		DOT(12, 5, 0.9), DOT(17.5, 8, 0.9), DOT(19, 13.5, 0.9), DOT(15, 18.5, 0.9), DOT(8, 18, 0.9), DOT(5, 13.5, 0.9), DOT(7, 8, 0.9),
	],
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
	web: [DOT(5, 8, 1.2), DOT(12, 5, 1.2), DOT(19, 9, 1.2), DOT(8, 17, 1.2), DOT(16, 18, 1.2), P('M5 8 L12 5 L19 9 L16 18 L8 17 Z'), P('M5 8 L16 18'), P('M12 5 L8 17'), P('M19 9 L8 17')],
	nerve: [DOT(12, 12, 2), P('M12 12 C 15 10 15 6 18 4'), P('M12 12 C 16 12 18 14 21 13'), P('M12 12 C 12 16 9 17 9 21'), P('M12 12 C 8 12 6 9 3 10'), P('M12 12 C 10 8 8 6 8 3'), P('M12 12 C 15 15 16 18 19 19')],
	stream: [P('M2 13 C 7 11 11 15 22 11.5'), P('M7 12.4 C 10 10 11 7 15 5'), P('M12 13 C 15 14 16 17 20 18.5'), P('M11.5 8.5 C 13 8 14 9 17 8.5')],
	wave: [P('M2 9 C 6 5 9 5 12 9 C 15 13 18 13 22 9'), P('M2 13 C 6 9 9 9 12 13 C 15 17 18 17 22 13'), P('M2 17 C 6 13 9 13 12 17 C 15 21 18 21 22 17')],
	compass: [{ tag: 'circle', attr: { cx: 12, cy: 12, r: 9 } }, P('M12 1.5 L12 4.5'), P('M12 19.5 L12 22.5'), P('M1.5 12 L4.5 12'), P('M19.5 12 L22.5 12'), DOT(12, 12, 1.3), DOT(9, 9, 0.9), DOT(15, 10, 0.9), DOT(14, 15, 0.9), DOT(9, 14.5, 0.9)],
	ribbon: [P('M4 4 C 7 9 2 14 5 20'), P('M9 3 C 12 9 7 14 10 21'), P('M14 3 C 17 9 12 14 15 21'), P('M19 4 C 22 9 17 14 20 20')],
	petals: [DOT(12, 12, 1.5), P('M12 12 C 8 8 9 4 12 2.5 C 15 4 16 8 12 12'), P('M12 12 C 16 8 20 9 21.5 12 C 20 15 16 16 12 12'), P('M12 12 C 16 16 15 20 12 21.5 C 9 20 8 16 12 12'), P('M12 12 C 8 16 4 15 2.5 12 C 4 9 8 8 12 12')],
	reactor: [DOT(12, 12, 2.2), P('M12 5 A 7 7 0 0 1 19 12'), P('M12 19 A 7 7 0 0 1 5 12'), P('M3 12 A 9 9 0 0 1 7 4.6'), P('M21 12 A 9 9 0 0 1 17 19.4')],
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
