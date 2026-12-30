import { describe, expect, it } from 'vitest';
import { planTopics } from '../src/data/topicPlan';
import { emptyAtlas } from '../src/layout/atlas';

/** Note 0 is the middle; `colours` are the user's own groups, null = no group covers the note. */
function keys(colours: (string | null)[], links: [number, number][]) {
	const nodes = colours.map((_, i) => ({ id: `n${i}.md`, degree: 0, unresolved: false, tag: false }));
	for (const [a, b] of links) {
		nodes[a]!.degree++;
		nodes[b]!.degree++;
	}
	return planTopics({ nodes, links: links.map(([source, target]) => ({ source, target })), centre: 0, atlas: emptyAtlas(), tagsOf: () => [], groupColor: (i) => colours[i]! }).key;
}

const RED = '#ff0000';
const BLUE = '#0000ff';

describe('a note no colour group covers', () => {
	it('takes the colour most of its linked notes have, a mutual link counting once', () => {
		// note 4 links with 1 both ways and with 2 and 3 one way: red 1, blue 2
		const key = keys([null, RED, BLUE, BLUE, null], [[4, 1], [1, 4], [4, 2], [4, 3]]);
		expect(key[4]).toBe(`h:${BLUE}`);
	});

	it('keeps a colour of its own when no colour has more than half, and the middle does not vote', () => {
		const key = keys([RED, RED, BLUE, null], [[3, 1], [3, 2], [3, 0]]);
		expect(key[3]!.startsWith('h:')).toBe(false);
	});
});
