import { describe, expect, it } from 'vitest';
import { buildClusterPlan, threadNote } from '../src/layout/clusters';
import { buildForm, FORMS } from '../src/layout/forms';
import { DEFAULT_SETTINGS, lookStateOf, mergeSettings, parseLooks, sameLook } from '../src/settings';
import { STYLE_PRESETS } from '../src/render/stylePresets';

function vault(n = 160) {
	const nodes = Array.from({ length: n }, (_, i) => ({ id: `n${i}.md`, degree: 0, unresolved: false, tag: false }));
	const links: { source: number; target: number }[] = [];
	for (let i = 1; i < n; i++) {
		const hub = i <= 10 ? 0 : 1 + (i % 10);
		links.push({ source: hub, target: i });
		if (i % 13 === 0) links.push({ source: i, target: (i * 7) % n });
	}
	for (const l of links) {
		nodes[l.source]!.degree++;
		nodes[l.target]!.degree++;
	}
	nodes.push({ id: 'lonely.md', degree: 0, unresolved: false, tag: false });
	const groupOf = (i: number) => `g${(i <= 10 ? i : 1 + (i % 10)) % 4}`;
	return { nodes, links, groupOf };
}

describe('form looks', () => {
	const v = vault();
	const plan = () => buildClusterPlan({ ...v, centre: 0 })!;
	const input = (form: (typeof FORMS)[number]) => ({ form, ids: v.nodes.map((x) => x.id), degree: v.nodes.map((x) => x.degree), groupOf: v.groupOf });

	it.each(FORMS.filter((f) => f !== 'none'))('%s gives every note its own place and draws only finite strokes', (form) => {
		const p = plan();
		const s = buildForm(input(form), p);
		const t = p.targets!;
		expect(t.length).toBe(v.nodes.length * 3);
		const seen = new Set<string>();
		for (let i = 0; i < v.nodes.length; i++) {
			const at = [t[i * 3]!, t[i * 3 + 1]!, t[i * 3 + 2]!];
			expect(at.every(Number.isFinite)).toBe(true);
			seen.add(at.map((x) => x.toFixed(2)).join());
		}
		expect(seen.size).toBe(v.nodes.length);
		for (const bag of [s.fibres, s.decor, s.dots]) {
			expect(bag.pos.every(Number.isFinite)).toBe(true);
			expect(bag.ref.every((r) => r >= 0 && r < v.nodes.length)).toBe(true);
			expect([bag.mix.length, bag.anim.length, bag.bind.length, bag.ref.length]).toEqual([bag.count * 3, bag.count * 3, bag.count * 2, bag.count * 2]);
		}
		expect(s.fibres.count).toBeGreaterThan(v.nodes.length);
		expect(s.fibres.count % 2).toBe(0);
		expect(s.decor.count % 2).toBe(0);
	});

	it('the same vault gives the same picture, forms differ from each other', () => {
		const [a, b] = [plan(), plan()];
		buildForm(input('stream'), a);
		buildForm(input('stream'), b);
		expect(a.targets).toEqual(b.targets);
		buildForm(input('wave'), b);
		expect(a.targets).not.toEqual(b.targets);
	});
});

describe('saved looks', () => {
	it('every built-in look survives an export and an import', () => {
		const back = parseLooks(JSON.stringify({ mindscapeLooks: STYLE_PRESETS }));
		expect(back.map((p) => p.id)).toEqual(STYLE_PRESETS.map((p) => p.id));
		back.forEach((p, i) => expect(sameLook(p, STYLE_PRESETS[i]!)).toBe(true));
		expect(back.find((p) => p.id === 'stream')!.swingDeg).toBeGreaterThan(0);
	});

	it('broken files and values do no harm', () => {
		for (const bad of ['', '{', '[]', '{"mindscapeLooks":5}', '[1,null,{"id":"x"}]']) expect(parseLooks(bad)).toEqual([]);
		const [p] = parseLooks(JSON.stringify([{ id: 'a', name: 'A', bloom: { strength: 'NaN' }, physics: {}, look: { form: 'evil', fibres: 9, nodeStyle: 3 } }]));
		expect(p!.bloom.strength).toBe(0);
		expect([p!.look.form, p!.look.fibres, p!.look.nodeStyle]).toEqual(['none', 1, 'orb']);
	});

	it('changes per look and the background switch survive a restart', () => {
		const s = mergeSettings({});
		s.backdrop = false;
		s.look.nodeSize = 2;
		s.lookOverrides['wave'] = lookStateOf(s);
		const again = mergeSettings(JSON.parse(JSON.stringify(s)));
		expect(again.backdrop).toBe(false);
		expect(sameLook(again.lookOverrides['wave']!, s.lookOverrides['wave'])).toBe(true);
	});

	it('Minimal is the default and removed looks leave no trace', () => {
		const minimal = STYLE_PRESETS.find((p) => p.id === 'minimal')!;
		expect(DEFAULT_SETTINGS.activePreset).toBe('minimal');
		expect(sameLook(lookStateOf(DEFAULT_SETTINGS), minimal)).toBe(true);
		expect(mergeSettings({ activePreset: 'hologram' }).activePreset).toBe('');
		const moved = mergeSettings({ activePreset: 'spiral', physics: { spiral: 0.09, repel: 333 } });
		expect([moved.activePreset, moved.physics.spiral, moved.physics.repel]).toEqual(['galaxy', 0.09, 333]);
		expect(mergeSettings({ activePreset: 'nebula' }).activePreset).toBe('supernova');
	});
});

describe('branches', () => {
	const v = vault();
	const plan = () => buildClusterPlan({ ...v, centre: 0 })!;

	it('threads take the colour of their branch, notes of the middle keep their own', () => {
		const p = plan();
		for (let i = 0; i < v.nodes.length; i++) {
			const k = p.cluster[i]!;
			expect(threadNote(p, i)).toBe(k ? p.hubs[k] : i);
		}
		expect(threadNote(null, 5)).toBe(5);
	});

	it('the loose ends of the nerve look stay among the notes of their branch', () => {
		const p = plan();
		const s = buildForm({ form: 'nerve', ids: v.nodes.map((x) => x.id), degree: v.nodes.map((x) => x.degree) }, p);
		const t = p.targets!;
		const from = (q: ArrayLike<number>, i: number) => Math.hypot(q[0]! - t[i * 3]!, q[1]! - t[i * 3 + 1]!, q[2]! - t[i * 3 + 2]!);
		for (let k = 1; k < p.hubs.length; k++) {
			const hub = p.hubs[k]!;
			const reach = Math.max(...v.nodes.map((_, i) => (p.cluster[i] === k ? from(t.subarray(i * 3, i * 3 + 3), hub) : 0)));
			let far = 0;
			for (let q = 0; q < s.decor.count; q++) {
				if (s.decor.ref[q * 2] !== hub || s.decor.ref[q * 2 + 1] !== hub) continue;
				far = Math.max(far, from(s.decor.pos.slice(q * 3, q * 3 + 3), hub));
			}
			expect(far).toBeGreaterThan(0);
			expect(far).toBeLessThan(reach);
		}
	});
});
