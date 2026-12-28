import { describe, expect, it } from 'vitest';
import { OLED_VISUALS, LIGHT_VISUALS, softDarkTokens, tintedLightTokens, tokensForThemeMode } from '../src/render/presets';
import { makeNodeColorFn } from '../src/render/palette';
import { DEFAULT_SETTINGS, formatBytes, mergeSettings } from '../src/settings';
import type { GraphNode } from '../src/types';

describe('4 global theme modes', () => {
	it('OLED is pure #000000, light disables bloom/starfield, tinted-light tracks tint hue', () => {
		expect(OLED_VISUALS.background).toBe(0x000000);
		expect(OLED_VISUALS.panelClass).toBe('gx-theme-oled');
		expect(LIGHT_VISUALS.lightMode).toBe(true);
		expect(LIGHT_VISUALS.bloomEnabled).toBe(false);
		expect(LIGHT_VISUALS.starfield).toBe(false);
		const softBlue = softDarkTokens('#5b84c4');
		expect(softBlue.lightMode).toBe(false);
		expect(softBlue.background).not.toBe(0x000000);
		const tintA = tintedLightTokens('#3a82f6');
		const tintB = tintedLightTokens('#d97706');
		expect(tintA.lightMode).toBe(true);
		expect(tintA.bloomEnabled).toBe(false);
		expect(tintA.background).not.toBe(tintB.background);
		expect(tokensForThemeMode('oled', '#ffffff').background).toBe(0x000000);
	});

	it('merges themeMode, themeTint, cruiseMode, cruiseSpeed safely', () => {
		const s = mergeSettings({ themeMode: 'tinted-light', themeTint: '#aabbcc', cruiseMode: 'diagonal', cruiseSpeed: 3.5, speeds: { nerve: 2, wave: 99 } });
		expect(s.themeMode).toBe('tinted-light');
		expect(s.themeTint).toBe('#aabbcc');
		expect(s.cruiseMode).toBe('diagonal');
		expect(s.cruiseSpeed).toBe(3.5);
		expect(s.speeds).toEqual({ nerve: 2 });
		expect(mergeSettings({ cruiseSpeed: 2.6 }).cruiseSpeed).toBe(1); // one speed for all looks is over
		const bad = mergeSettings({ themeMode: 'neon', themeTint: 'not-a-hex', cruiseMode: 'somersault', cruiseSpeed: 99, speeds: {} });
		expect(bad.themeMode).toBe(DEFAULT_SETTINGS.themeMode);
		expect(bad.themeTint).toBe(DEFAULT_SETTINGS.themeTint);
		expect(bad.cruiseMode).toBe(DEFAULT_SETTINGS.cruiseMode);
		expect(bad.cruiseSpeed).toBe(4);
	});

	it('formats byte counts cleanly', () => {
		expect(formatBytes(0)).toBe('0 B');
		expect(formatBytes(1536)).toBe('1.5 KB');
		expect(formatBytes(3 * 1024 * 1024)).toBe('3.00 MB');
	});
});

describe('palette exact-path fast path precedence', () => {
	const mk = (id: string): GraphNode => ({
		id,
		name: id.split('/').pop() ?? id,
		folderTop: id.includes('/') ? id.split('/')[0]! : '',
		degree: 0,
		inDegree: 0,
		outDegree: 0,
		fileSize: 0,
		tags: [],
		unresolved: false,
		tag: false,
	});

	it('keeps strict top-to-bottom precedence between substring and exact path rules', () => {
		const fn = makeNodeColorFn([
			{ query: 'path:"Folder/A.md"', color: '#111111' },
			{ query: 'path:"Folder/"', color: '#222222' },
			{ query: 'path:"Folder/B.md"', color: '#333333' },
		]);
		expect(fn(mk('Folder/A.md')).getHexString()).toBe('111111');
		expect(fn(mk('Folder/B.md')).getHexString()).toBe('222222'); // earlier folder rule wins!
		expect(fn(mk('Folder/C.md')).getHexString()).toBe('222222');
	});
});
