// 双视觉方向的全部 token 集中在此（按 Rick 协议：跑起来看着选，G2 门定默认）

export interface VisualTokens {
	id: 'deep-space' | 'daylight' | 'paper' | 'ink';
	background: number;
	starfield: boolean;
	space: boolean; // 深空背景形态层总闸（星云天幕/浮星/集群云雾）；晨昼强制关
	motes: boolean; // 晨昼的尘埃微粒（替代星空）
	bloomEnabled: boolean; // 亮底辉光=雾霾，晨昼强制关
	lightMode: boolean; // 节点 shader 变体：墨水圆盘 + rim
	/** 晨昼把 9 色相重定向到纸面对比度（保色相、压亮度） */
	nodeLightness: number | null;
	linkInk: string | null; // 晨昼链接 = 铅笔线（统一墨色，不用端点混色）
	linkOpacityScale: number;
	panelClass: string; // 面板风格 class
}

export const DEEP_SPACE: VisualTokens = {
	id: 'deep-space',
	background: 0x000003,
	starfield: true,
	space: true,
	motes: false,
	bloomEnabled: true,
	lightMode: false,
	nodeLightness: null,
	linkInk: null,
	linkOpacityScale: 1,
	panelClass: 'gx-theme-dark',
};

export const DAYLIGHT: VisualTokens = {
	id: 'daylight',
	background: 0xf6f4ef, // 暖纸底
	starfield: false,
	space: false,
	motes: true,
	bloomEnabled: false,
	lightMode: true,
	nodeLightness: 0.44,
	linkInk: '#2e2a24',
	linkOpacityScale: 0.65,
	panelClass: 'gx-theme-light',
};

/** CSS color string → 0xRRGGBB (null when unparsable). Accepts #rgb, #rrggbb and rgb()/rgba(). */
export function cssColorToHex(css: string): number | null {
	const v = css.trim();
	let m = /^#([0-9a-f]{3})$/i.exec(v);
	if (m) {
		const [r, g, b] = m[1]!.split('').map((c) => parseInt(c + c, 16));
		return ((r ?? 0) << 16) | ((g ?? 0) << 8) | (b ?? 0);
	}
	m = /^#([0-9a-f]{6})/i.exec(v);
	if (m) return parseInt(m[1]!, 16);
	m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
	if (m) {
		const c = (x: string | undefined) => Math.max(0, Math.min(255, Math.round(Number(x))));
		return (c(m[1]) << 16) | (c(m[2]) << 8) | c(m[3]);
	}
	return null;
}

/** Relative luminance 0..1 of 0xRRGGBB (sRGB approximation, enough to pick light vs dark). */
export function hexLuminance(hex: number): number {
	const r = ((hex >> 16) & 255) / 255;
	const g = ((hex >> 8) & 255) / 255;
	const b = (hex & 255) / 255;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const PAPER_FALLBACK = 0xf4f1ea;

/**
 * Paper: a light page. On a light Obsidian theme it uses the theme's own --background-primary;
 * on a dark theme it stays a warm light page (the preset is meant for light reading).
 */
export function paperTokens(themeBackground: string, themeText: string): VisualTokens {
	const bg = cssColorToHex(themeBackground);
	const useTheme = bg !== null && hexLuminance(bg) > 0.6;
	const text = cssColorToHex(themeText);
	const ink = useTheme && text !== null && hexLuminance(text) < 0.45 ? `#${text.toString(16).padStart(6, '0')}` : '#2e2a24';
	return {
		...DAYLIGHT,
		id: 'paper',
		background: useTheme && bg !== null ? bg : PAPER_FALLBACK,
		motes: false,
		nodeLightness: 0.36,
		linkInk: ink,
		linkOpacityScale: 0.8,
	};
}

/** Ink: monochrome on the theme's own background; lightMode follows the background's luminance. */
export function inkTokens(themeBackground: string, themeText: string): VisualTokens {
	const bg = cssColorToHex(themeBackground) ?? 0x1e1e1e;
	const light = hexLuminance(bg) > 0.5;
	const text = cssColorToHex(themeText);
	const ink = text !== null ? `#${text.toString(16).padStart(6, '0')}` : light ? '#222222' : '#dcdcdc';
	return {
		id: 'ink',
		background: bg,
		starfield: false,
		space: false,
		motes: false,
		bloomEnabled: false,
		lightMode: light,
		nodeLightness: null,
		linkInk: ink,
		linkOpacityScale: light ? 0.8 : 1,
		panelClass: light ? 'gx-theme-light' : 'gx-theme-dark',
	};
}
