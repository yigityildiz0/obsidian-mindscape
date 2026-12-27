// 双视觉方向的全部 token 集中在此（按 Rick 协议：跑起来看着选，G2 门定默认）

export interface PanelCssTokens {
	panelBg: string;
	panelBorder: string;
	panelCardBg: string;
	panelInputBg: string;
	panelAccent: string;
	panelAccentSoft: string;
	panelText: string;
	panelMuted: string;
	panelShadow: string;
	cardBg: string;
	cardBorder: string;
	labelColor: string;
	labelShadow: string;
}

export interface VisualTokens {
	id: 'deep-space' | 'daylight' | 'paper' | 'ink' | 'soft-dark' | 'oled' | 'light' | 'tinted-light';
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
	panelClass: 'gx-theme-dark' | 'gx-theme-oled' | 'gx-theme-light' | 'gx-theme-tinted'; // 面板风格 class
	panelCss?: PanelCssTokens;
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

function clamp01(v: number): number {
	return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 0xRRGGBB → HSL with h in [0, 360), s and l in [0, 1]. */
export function hexToHsl(hex: number): { h: number; s: number; l: number } {
	const r = ((hex >> 16) & 255) / 255;
	const g = ((hex >> 8) & 255) / 255;
	const b = (hex & 255) / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const d = max - min;
	const l = (max + min) / 2;
	if (d === 0) return { h: 0, s: 0, l };
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let h = 0;
	if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
	else if (max === g) h = ((b - r) / d + 2) * 60;
	else h = ((r - g) / d + 4) * 60;
	return { h, s, l };
}

/** HSL (h 0..360, s/l 0..1) → 0xRRGGBB integer. */
export function hslToHex(h: number, s: number, l: number): number {
	const H = ((h % 360) + 360) % 360;
	const S = clamp01(s);
	const L = clamp01(l);
	const c = (1 - Math.abs(2 * L - 1)) * S;
	const x = c * (1 - Math.abs(((H / 60) % 2) - 1));
	const m = L - c / 2;
	let r = 0, g = 0, b = 0;
	if (H < 60) [r, g, b] = [c, x, 0];
	else if (H < 120) [r, g, b] = [x, c, 0];
	else if (H < 180) [r, g, b] = [0, c, x];
	else if (H < 240) [r, g, b] = [0, x, c];
	else if (H < 300) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return (Math.round((r + m) * 255) << 16) | (Math.round((g + m) * 255) << 8) | Math.round((b + m) * 255);
}

function hexStr(hex: number): string {
	return `#${hex.toString(16).padStart(6, '0')}`;
}

/** Soft bluish-dark theme with optional subtle tint hue. */
export function softDarkTokens(tintHex: string): VisualTokens {
	const raw = cssColorToHex(tintHex) ?? 0x5b84c4;
	const { h, s } = hexToHsl(raw);
	const hR = Math.round(h);
	const softS = Math.round(Math.min(Math.max(s, 0.16), 0.34) * 100);
	const bgHex = hslToHex(h, Math.min(Math.max(s * 0.48, 0.16), 0.34), 0.082);
	const accentHex = hslToHex(h, Math.min(Math.max(s * 0.95, 0.45), 0.78), 0.72);
	return {
		id: 'soft-dark',
		background: bgHex,
		starfield: true,
		space: true,
		motes: false,
		bloomEnabled: true,
		lightMode: false,
		nodeLightness: null,
		linkInk: null,
		linkOpacityScale: 1,
		panelClass: 'gx-theme-dark',
		panelCss: {
			panelBg: `hsla(${hR}, ${softS}%, 10%, 0.88)`,
			panelBorder: `hsla(${hR}, ${softS + 6}%, 72%, 0.13)`,
			panelCardBg: `hsla(${hR}, ${softS}%, 68%, 0.075)`,
			panelInputBg: `hsla(${hR}, ${softS}%, 4%, 0.38)`,
			panelAccent: hexStr(accentHex),
			panelAccentSoft: `hsla(${hR}, ${Math.min(softS + 30, 82)}%, 68%, 0.19)`,
			panelText: '#eaf0fb',
			panelMuted: `hsla(${hR}, ${Math.max(softS - 4, 10)}%, 76%, 0.74)`,
			panelShadow: '0 14px 36px rgba(0, 0, 0, 0.45)',
			cardBg: `hsla(${hR}, ${softS}%, 10%, 0.90)`,
			cardBorder: `hsla(${hR}, ${softS + 6}%, 72%, 0.15)`,
			labelColor: '#e2e9f8',
			labelShadow: `0 1px 6px hsla(${hR}, ${softS}%, 4%, 0.92)`,
		},
	};
}

/** True OLED pure black background with crisp ultra-dark bluish-black panel. */
export const OLED_VISUALS: VisualTokens = {
	id: 'oled',
	background: 0x000000,
	starfield: true,
	space: true,
	motes: false,
	bloomEnabled: true,
	lightMode: false,
	nodeLightness: null,
	linkInk: null,
	linkOpacityScale: 1,
	panelClass: 'gx-theme-oled',
	panelCss: {
		panelBg: 'rgba(2, 4, 10, 0.94)',
		panelBorder: 'rgba(130, 155, 210, 0.16)',
		panelCardBg: 'rgba(120, 145, 200, 0.065)',
		panelInputBg: 'rgba(0, 0, 0, 0.7)',
		panelAccent: '#86a5ff',
		panelAccentSoft: 'rgba(134, 165, 255, 0.18)',
		panelText: '#eef2fb',
		panelMuted: 'rgba(170, 182, 210, 0.72)',
		panelShadow: '0 16px 40px rgba(0, 0, 0, 0.85)',
		cardBg: 'rgba(3, 5, 11, 0.95)',
		cardBorder: 'rgba(130, 155, 210, 0.18)',
		labelColor: '#e6ecf8',
		labelShadow: '0 1px 6px rgba(0, 0, 0, 0.98)',
	},
};

/** Clean white light theme (white panel, crisp airy canvas, no bloom haze). */
export const LIGHT_VISUALS: VisualTokens = {
	id: 'light',
	background: 0xf7f8fb,
	starfield: false,
	space: false,
	motes: false,
	bloomEnabled: false,
	lightMode: true,
	nodeLightness: 0.38,
	linkInk: '#334155',
	linkOpacityScale: 0.9,
	panelClass: 'gx-theme-light',
	panelCss: {
		panelBg: 'rgba(255, 255, 255, 0.94)',
		panelBorder: 'rgba(15, 23, 42, 0.11)',
		panelCardBg: 'rgba(15, 23, 42, 0.035)',
		panelInputBg: 'rgba(15, 23, 42, 0.04)',
		panelAccent: '#2f55cc',
		panelAccentSoft: 'rgba(47, 85, 204, 0.12)',
		panelText: '#141c2b',
		panelMuted: 'rgba(45, 58, 82, 0.76)',
		panelShadow: '0 10px 28px rgba(15, 23, 42, 0.10)',
		cardBg: 'rgba(255, 255, 255, 0.95)',
		cardBorder: 'rgba(15, 23, 42, 0.12)',
		labelColor: '#141c2b',
		labelShadow: '0 0 6px rgba(247, 248, 251, 0.96)',
	},
};

/** Softly tinted light theme driven by the user's tint color. */
export function tintedLightTokens(tintHex: string): VisualTokens {
	const raw = cssColorToHex(tintHex) ?? 0x5b84c4;
	const { h, s } = hexToHsl(raw);
	const hR = Math.round(h);
	const softS = Math.round(Math.min(Math.max(s, 0.22), 0.56) * 100);
	const bgHex = hslToHex(h, Math.min(Math.max(s * 0.58, 0.24), 0.52), 0.935);
	const inkHex = hslToHex(h, Math.min(Math.max(s * 0.42, 0.14), 0.30), 0.28);
	const accentHex = hslToHex(h, Math.min(Math.max(s * 0.92, 0.42), 0.72), 0.39);
	return {
		id: 'tinted-light',
		background: bgHex,
		starfield: false,
		space: false,
		motes: false,
		bloomEnabled: false,
		lightMode: true,
		nodeLightness: 0.36,
		linkInk: hexStr(inkHex),
		linkOpacityScale: 0.9,
		panelClass: 'gx-theme-tinted',
		panelCss: {
			panelBg: `hsla(${hR}, ${Math.round(softS * 0.92)}%, 97%, 0.93)`,
			panelBorder: `hsla(${hR}, ${softS}%, 30%, 0.14)`,
			panelCardBg: `hsla(${hR}, ${softS}%, 40%, 0.06)`,
			panelInputBg: `hsla(${hR}, ${softS}%, 35%, 0.055)`,
			panelAccent: hexStr(accentHex),
			panelAccentSoft: `hsla(${hR}, ${Math.min(softS + 18, 72)}%, 42%, 0.14)`,
			panelText: `hsl(${hR}, 24%, 14%)`,
			panelMuted: `hsla(${hR}, 18%, 26%, 0.78)`,
			panelShadow: `0 12px 30px hsla(${hR}, 30%, 18%, 0.12)`,
			cardBg: `hsla(${hR}, ${Math.round(softS * 0.9)}%, 98%, 0.95)`,
			cardBorder: `hsla(${hR}, ${softS}%, 30%, 0.16)`,
			labelColor: `hsl(${hR}, 26%, 15%)`,
			labelShadow: `0 0 6px hsla(${hR}, ${Math.round(softS * 0.8)}%, 94%, 0.96)`,
		},
	};
}

/** Resolve global theme mode into visual tokens (shared across all style presets). */
export function tokensForThemeMode(mode: import('../settings').ThemeMode, tintHex: string): VisualTokens {
	switch (mode) {
		case 'oled':
			return OLED_VISUALS;
		case 'light':
			return LIGHT_VISUALS;
		case 'tinted-light':
			return tintedLightTokens(tintHex);
		default:
			return softDarkTokens(tintHex);
	}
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
