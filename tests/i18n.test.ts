import { describe, expect, it } from 'vitest';
import { host } from './stubs/obsidian';
import { DICTS, LANGS, presetNameKey, resolveLang, type Lang } from '../src/i18n';
import { STYLE_PRESETS } from '../src/render/stylePresets';
import { EN } from '../src/i18n/en';

const enKeys = Object.keys(EN).sort();
const others = (Object.keys(DICTS) as Lang[]).filter((l) => l !== 'en');

/** `{name}` placeholders in a string, sorted so order changes between languages are fine. */
function placeholders(s: string): string[] {
	return (s.match(/\{[^{}]*\}/g) ?? []).sort();
}

/** Brand names and endonyms that stay identical to English in every language. */
const ALWAYS_SAME = new Set([
	'preset.name.mandala',
	'set.language.en',
	'set.language.zh',
	'set.heading.import',
	'set.related.agentPulse',
	'set.related.orkestra',
	'theme.short.oled',
	'centre.resume.value', // "{n} s": the unit is international
]);

/** Genuine cognates / loanwords that a language really writes the same way as English. */
const SAME_OK: Partial<Record<Lang, string[]>> = {
	de: [
		'preset.name.helix',
		'panel.selDepth',
		'panel.sec.bloom',
		'panel.sec.cruise',
		'panel.sec.tour',
		'panel.sec.filter',
		'panel.sec.tags',
		'q.auto',
		'card.tag',
		'set.language.auto',
		'preset.name.synapse',
		'preset.name.supernova',
		'cruise.mode.diagonal',
		'cruise.mode.horizontal',
		'cruise.mode.horizontal-rev',
	],
	it: ['quick.volume', 'panel.sec.tour', 'q.auto', 'card.tag', 'set.language.auto', 'preset.name.supernova'],
	es: ['q.auto', 'set.language.auto', 'preset.name.supernova', 'cruise.mode.diagonal', 'cruise.mode.horizontal', 'cruise.mode.horizontal-rev', 'cruise.mode.vertical'],
	pt: ['quick.volume', 'card.tag', 'preset.name.supernova', 'cruise.mode.diagonal', 'cruise.mode.horizontal', 'cruise.mode.horizontal-rev', 'cruise.mode.vertical'],
	fr: ['quick.volume', 'preset.name.circuit', 'preset.name.vortex', 'preset.name.cortex', 'preset.name.synapse', 'preset.name.supernova', 'preset.name.minimal', 'q.auto', 'set.language.auto', 'card.tagNotes', 'hud.notes', 'panel.group.galaxies', 'cruise.mode.diagonal', 'cruise.mode.horizontal', 'cruise.mode.horizontal-rev', 'cruise.mode.vertical'],
	tr: ['preset.name.hologram'],
	pl: ['preset.name.hologram', 'q.auto', 'set.language.auto', 'card.tag', 'tour.stop'],
};

describe('i18n dictionaries', () => {
	it('registers 12 languages with unique endonyms and a dictionary each', () => {
		expect(LANGS).toHaveLength(12);
		expect(new Set(LANGS.map((l) => l.code)).size).toBe(12);
		expect(new Set(LANGS.map((l) => l.name)).size).toBe(12);
		expect(LANGS.map((l) => l.code).sort()).toEqual(Object.keys(DICTS).sort());
		for (const l of LANGS) expect(l.name.trim()).not.toBe('');
	});

	it('English has no empty values', () => {
		for (const k of enKeys) expect(EN[k as keyof typeof EN].trim(), k).not.toBe('');
	});

	describe.each(others)('%s', (code) => {
		const dict: Record<string, string> = DICTS[code];
		const val = (k: string): string => dict[k] ?? '';

		it('has exactly the English key set', () => {
			expect(Object.keys(dict).sort()).toEqual(enKeys);
		});

		it('has no empty or padded values', () => {
			for (const k of enKeys) {
				expect(val(k).trim(), k).not.toBe('');
				expect(val(k), k).toBe(val(k).trim());
			}
		});

		it('keeps the same {placeholders} as English', () => {
			for (const k of enKeys) {
				expect(placeholders(val(k)), `${code}: ${k}`).toEqual(placeholders(EN[k as keyof typeof EN]));
			}
		});

		it('leaves nothing untranslated except brands and genuine cognates', () => {
			const allowed = new Set([...ALWAYS_SAME, ...(SAME_OK[code] ?? [])]);
			const untranslated = enKeys.filter((k) => val(k) === EN[k as keyof typeof EN] && !allowed.has(k));
			expect(untranslated).toEqual([]);
		});
	});

	it('detects every supported Obsidian locale and falls back to English', () => {
		const cases: Record<string, Lang> = {
			zh: 'zh', 'zh-TW': 'zh', de: 'de', it: 'it', es: 'es', pt: 'pt', 'pt-BR': 'pt', tr: 'tr',
			fr: 'fr', ja: 'ja', ko: 'ko', ru: 'ru', pl: 'pl', en: 'en', 'en-GB': 'en', nl: 'en',
		};
		for (const [locale, lang] of Object.entries(cases)) {
			host.locale = locale;
			expect(resolveLang('auto'), locale).toBe(lang);
		}
		host.locale = 'en';
		expect(resolveLang('ru')).toBe('ru');
	});
});

describe('look names', () => {
	it('every built-in look has a name in every language', () => {
		for (const p of STYLE_PRESETS) for (const l of LANGS) expect(DICTS[l.code][presetNameKey(p.id)], `${p.id} ${l.code}`).toBeTruthy();
	});
});
