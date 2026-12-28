import { describe, expect, it } from 'vitest';
import { planTopics } from '../src/data/topicPlan';
import { emptyAtlas, readAtlas, renameInAtlas } from '../src/layout/atlas';
import { FORMS } from '../src/layout/forms';
import { TWIG_POINTS } from '../src/layout/forms/kit';
import { routeBetween } from '../src/layout/forms/routes';
import { isNeutral, minDistance } from '../src/render/colorSpace';
import { build, copyAtlas, grow, moved, type VNote, type VaultShape } from './vaults';

const forms = FORMS.filter((f) => f !== 'none');
const finite = (a: ArrayLike<number>) => Array.from(a).every(Number.isFinite);

const shapes: [string, VaultShape][] = [
	['1 note', { notes: 1, topics: 1 }],
	['2 notes', { notes: 2, topics: 1 }],
	['5 notes', { notes: 5, topics: 2 }],
	['12 notes without links', { notes: 12, topics: 1, linked: false }],
	['50 notes', { notes: 50, topics: 4 }],
	['200 notes without links or dates', { notes: 200, topics: 7, linked: false, dated: false }],
	['one giant topic', { notes: 300, topics: 1 }],
	['40 topics', { notes: 450, topics: 40 }],
	['150 topics', { notes: 900, topics: 150 }],
	['deep folders', { notes: 160, topics: 6, name: (q) => `Vault/Everything/${q % 2}/Level/Topic ${q}` }],
	['other alphabets', { notes: 120, topics: 6, name: (q) => ['Öğrenme Şeması', 'Живопись', '数学', 'العلوم', 'Ελληνικά', '한국어'][q]! }],
];

describe('every vault gets a picture', () => {
	it('an empty one simply has none', () => expect(build([], 'nerve').plan).toBeNull());

	it.each(shapes)('%s: all forms are finite, complete and not piled up', (_, shape) => {
		const vault = grow(shape);
		for (const form of forms) {
			const b = build(vault, form);
			const p = b.plan!.targets!;
			expect(p.length, form).toBe(vault.length * 3);
			expect(finite(p) && finite(b.sculpture!.fibres.pos) && finite(b.sculpture!.fibres.mix) && finite(b.sculpture!.decor.pos) && finite(b.sculpture!.twigs), form).toBe(true);
			const places = new Set(Array.from({ length: vault.length }, (_, i) => [0, 1, 2].map((c) => Math.round(p[i * 3 + c]!)).join()));
			expect(places.size / vault.length, `${form}: notes on top of each other`).toBeGreaterThan(0.85);
		}
	}, 30000);

	it('a hundred topics are a hundred topics, also when one folder wraps them all', () => {
		for (const name of [(q: number) => `Topic ${q}`, (q: number) => `Notes/Topic ${q}`]) {
			const b = build(grow({ notes: 1200, topics: 100, name }), 'web');
			expect(b.color.size).toBeGreaterThanOrEqual(100);
			expect(b.plan!.hubs.length).toBeGreaterThanOrEqual(80); // topics of one to three notes join their neighbour
		}
	});

	it('5000 notes are planned in a moment', () => {
		const vault = grow({ notes: 5000, topics: 30 });
		const from = performance.now();
		const b = build(vault, 'crystal');
		expect(performance.now() - from).toBeLessThan(4000);
		expect(finite(b.plan!.targets!)).toBe(true);
	});
});

describe('growth never reshuffles', () => {
	const vault = grow({ notes: 450, topics: 9 });
	const topic: VNote[] = Array.from({ length: 14 }, (_, i) => ({ path: `Bambaşka/N${i}.md`, born: 1.7e12 + i, links: i ? ['Bambaşka/N0.md'] : [vault[0]!.path] }));

	it.each(forms)('%s: a note comes, a topic comes, a note goes', (form) => {
		const before = build(vault, form);
		const note = build([...vault, { path: 'Topic 2/New.md', born: 1.7e12, links: [vault[2]!.path] }], form, copyAtlas(before.atlas));
		expect(moved(before, note).median).toBeLessThan(0.02);
		expect(moved(before, note).p90).toBeLessThan(0.2);
		const more = build([...vault, ...topic], form, copyAtlas(before.atlas));
		expect(moved(before, more).median).toBeLessThan(0.165);
		const less = build(vault.filter((_, i) => i !== 200), form, copyAtlas(before.atlas));
		expect(moved(before, less).median).toBeLessThan(0.02);
	});

	it('old topics keep their colour, the new one gets its own', () => {
		const before = build(vault, 'none');
		const after = build([...vault, ...topic], 'none', copyAtlas(before.atlas));
		for (const [k, c] of before.color) expect(after.color.get(k)).toBe(c);
		expect(after.color.get('f:Bambaşka')).toBeDefined();
		expect(new Set(after.color.values()).size).toBe(after.color.size);
	});

	it('a tool that paints unknown files grey does not keep a new topic grey, but a grey note among coloured ones stays', () => {
		const ids = [...Array.from({ length: 8 }, (_, i) => `Old/${i}.md`), ...Array.from({ length: 8 }, (_, i) => `New/${i}.md`)];
		const grey = '#94a3b8';
		expect(isNeutral(grey)).toBe(true);
		const run = (unsorted: boolean) => planTopics({
			nodes: ids.map((id) => ({ id, degree: 1, unresolved: false, tag: false })),
			links: ids.map((_, i) => ({ source: i, target: i < 8 ? 0 : 8 })).filter((l) => l.source !== l.target),
			centre: -1, atlas: emptyAtlas(), tagsOf: () => [],
			groupColor: (i) => (i < 7 ? '#ff8800' : grey),
			unsorted: (i) => unsorted && i >= 7,
		});
		const p = run(true);
		expect([...p.freed]).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
		expect(p.key[7]).toBe(`h:${grey}`);
		expect(p.color.get(p.key[8]!)).toMatch(/^#/);
		expect(isNeutral(p.color.get(p.key[8]!)!)).toBe(false);
		expect(run(false).freed.size).toBe(0);
	});

	it('a vault that starts with nothing and grows note by note keeps its colours all the way', () => {
		const full = grow({ notes: 240, topics: 12 });
		let atlas = build([], 'none').atlas;
		const seen = new Map<string, string>();
		for (let n = 1; n <= full.length; n += 7) {
			const b = build(full.slice(0, n), 'none', atlas);
			atlas = b.atlas;
			for (const [k, c] of b.color) {
				if (seen.has(k)) expect(c).toBe(seen.get(k));
				seen.set(k, c);
			}
		}
		expect([...seen.keys()].filter((k) => k.startsWith('f:')).length).toBe(12);
	});

	it('a renamed topic is still the same topic', () => {
		const before = build(vault, 'nerve');
		const atlas = copyAtlas(before.atlas);
		const to = (id: string) => id.replace(/^Topic 3\//, 'Yeni Ad/');
		expect(renameInAtlas(atlas, 'Topic 3', 'Yeni Ad', true)).toBe(true);
		const after = build(vault.map((v) => ({ ...v, path: to(v.path), links: v.links.map(to) })), 'nerve', atlas);
		expect(after.color.get('f:Yeni Ad')).toBe(before.color.get('f:Topic 3'));
		expect(moved(before, after, to).median).toBeLessThan(0.02);
	});

	it('survives saving and a broken settings file', () => {
		const atlas = build(vault, 'none').atlas;
		expect(readAtlas(JSON.parse(JSON.stringify(atlas)))).toEqual(atlas);
		expect(readAtlas({ topics: { 'f:A': { n: 'x' }, 'f:B': { n: 3, c: 'red' } }, hubs: [1], next: NaN })).toEqual({ v: 1, next: 4, topics: { 'f:B': { n: 3 } }, hubs: {} });
	});
});

describe('topics without folders', () => {
	const flat = (tags: (i: number) => string[]): VNote[] => Array.from({ length: 60 }, (_, i) => ({ path: `N${i}.md`, born: i + 1, tags: tags(i), links: i % 10 ? [`N${i - (i % 10)}.md`] : [] }));
	it('uses tags when there are some', () => {
		const b = build(flat((i) => [`#${['a', 'b', 'c'][i % 3]}`]), 'nerve');
		expect(b.source).toBe('tag');
		expect(b.color.size).toBe(3);
	});
	it('uses groups of linked notes when there is nothing else', () => {
		const b = build(flat(() => []), 'nerve');
		expect(b.source).toBe('links');
		expect(b.color.size).toBeGreaterThan(2);
	});
	it('opens a folder that wraps everything', () => {
		const b = build(grow({ notes: 160, topics: 6, name: (q) => `All/Topic ${q}` }), 'none');
		expect(b.color.size).toBe(6);
	});
});

describe('topic colours', () => {
	it('12 topics are clear to everybody, 24 still differ', () => {
		const colors = (topics: number) => [...build(grow({ notes: 400, topics }), 'none').color.values()];
		const twelve = colors(12);
		expect(minDistance(twelve)).toBeGreaterThan(0.09);
		expect(minDistance(twelve, 'deutan')).toBeGreaterThan(0.045);
		expect(minDistance(twelve, 'protan')).toBeGreaterThan(0.045);
		expect(minDistance(colors(24))).toBeGreaterThan(0.045);
	});
});

describe('signals follow the form', () => {
	const vault = grow({ notes: 200, topics: 7 });
	it.each(forms)('%s: a way starts and ends at the notes without a gap', (form) => {
		const { plan, sculpture } = build(vault, form);
		const at = (i: number) => plan!.targets!.subarray(i * 3, i * 3 + 3);
		const far = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
		const size = 35 * Math.cbrt(200);
		expect(sculpture!.twigs.length).toBe(200 * TWIG_POINTS * 3);
		for (let i = 0; i < 199; i += 13) {
			const r = routeBetween(sculpture!, plan!, i, i + 1)!;
			expect(far(r, at(i)), `start ${i}`).toBeLessThan(size * 0.02);
			expect(far(r.subarray(r.length - 3), at(i + 1)), `end ${i}`).toBeLessThan(size * 0.02);
			for (let k = 3; k < r.length; k += 3) expect(far(r.subarray(k - 3), r.subarray(k)), `gap ${i}`).toBeLessThan(size * 0.6);
		}
		for (let k = 1; k < plan!.hubs.length; k++) expect(sculpture!.accents[k]!.length, 'topic line').toBeGreaterThan(5);
	});
});
