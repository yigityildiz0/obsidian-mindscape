import { placeTopics, type Atlas } from '../layout/atlas';
import { isNeutral } from '../render/colorSpace';
import { buildClusterPlan, type ClusterPlan } from '../layout/clusters';
import { detectTopics, linkKey, topicLabel, type TopicSource } from './topics';

export interface PlanNode {
	id: string;
	degree: number;
	unresolved: boolean;
	tag: boolean;
	born?: number;
}

export interface TopicPlanInput {
	nodes: readonly PlanNode[];
	links: readonly { source: number; target: number }[];
	centre: number;
	/** Memory of this vault; extended in place. Pass a copy to leave it as it is. */
	atlas: Atlas;
	tagsOf: (i: number) => readonly string[];
	/** Colour a note gets from the user's own colour groups; null = none, its topic decides. */
	groupColor?: (i: number) => string | null;
	/** The colour of this note only says "not sorted yet" (grey, given to single files). */
	unsorted?: (i: number) => boolean;
	/** Colours to use first for new topics. */
	palette?: readonly string[];
	/** Stay inside the palette even when its colours repeat (shades of one tone). */
	cycle?: boolean;
}

export interface TopicPlan {
	/** Topic per note, '' = none. `h:#rrggbb` = coloured by the user's own group. */
	key: string[];
	source: TopicSource;
	/** Colour per topic key; the user's own groups are left out. */
	color: Map<string, string>;
	plan: ClusterPlan | null;
	/** Notes whose grey gives way to the colour of their topic. */
	freed: Set<number>;
}

/** Topics → their colours → main notes and places. The one path from a vault to its picture, whatever it is about. */
export function planTopics(input: TopicPlanInput): TopicPlan {
	const { nodes, links, centre, atlas } = input;
	const own = nodes.map((n, i) => (n.unresolved || n.tag ? null : (input.groupColor?.(i) ?? null)));
	const found = detectTopics(nodes.map((n) => ({ path: n.id, plain: !n.unresolved && !n.tag })), new Set(Object.keys(atlas.topics)), input.tagsOf);
	// a topic made only of unsorted notes is a new one: it gets a colour of its own
	const settled = new Set<string>();
	own.forEach((c, i) => c && !input.unsorted?.(i) && settled.add(found.key[i]!));
	const freed = new Set<number>();
	own.forEach((c, i) => {
		if (!c || !found.key[i] || !input.unsorted?.(i) || settled.has(found.key[i])) return;
		freed.add(i);
		own[i] = null;
	});
	if (input.groupColor) followLinks(own, nodes, links, centre);
	let key = found.key.map((k, i) => (own[i] ? `h:${own[i]}` : k));
	const build = (): ClusterPlan | null => buildClusterPlan({ nodes, links, centre, atlas, remember: true, groupOf: (i) => key[i]! });
	let plan = build();
	if (found.source === 'links' && plan) {
		const { hubs, cluster } = plan;
		key = nodes.map((n, i) => (own[i] ? key[i]! : n.unresolved || n.tag ? '' : linkKey(nodes[hubs[cluster[i]!]!]!.id)));
		plan = build();
	}
	const count = new Map<string, number>();
	for (const k of key) if (k) count.set(k, (count.get(k) ?? 0) + 1);
	const topics = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || (a < b ? -1 : 1));
	const taken = topics.filter((k) => k.startsWith('h:')).map((k) => k.slice(2));
	placeTopics(atlas, topics, taken, (k) => !k.startsWith('h:'), input.palette, input.cycle);
	const color = new Map(topics.map((k) => [k, k.startsWith('h:') ? k.slice(2) : atlas.topics[k]!.c!]));
	return { key, source: found.source, color, plan, freed };
}

/**
 * A note no colour group covers yet (just written, or a new folder) follows the notes it links to, when more
 * than half of them agree. Grey and white notes do not vote, and neither does the note in the middle: everything
 * links to it. A new topic whose notes mostly link to each other therefore keeps a colour of its own.
 */
function followLinks(own: (string | null)[], nodes: readonly PlanNode[], links: TopicPlanInput['links'], centre: number): void {
	// a set: two notes that link to each other are still one neighbour
	const near = nodes.map(() => new Set<number>());
	for (const l of links) {
		if (l.source === l.target) continue;
		if (l.source !== centre) near[l.target]?.add(l.source);
		if (l.target !== centre) near[l.source]?.add(l.target);
	}
	const plain = (i: number) => !nodes[i]!.unresolved && !nodes[i]!.tag;
	const silent = (i: number) => !!own[i] && isNeutral(own[i]);
	for (let round = 0; round < 3; round++) {
		const next: [number, string][] = [];
		own.forEach((colour, i) => {
			if (colour || !plain(i)) return;
			const voters = [...near[i]!].filter((j) => plain(j) && !silent(j));
			const votes = new Map<string, number>();
			for (const j of voters) if (own[j]) votes.set(own[j], (votes.get(own[j]) ?? 0) + 1);
			const [best] = [...votes].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
			if (best && best[1] * 2 > voters.length) next.push([i, best[0]]);
		});
		if (next.length === 0) return;
		for (const [i, colour] of next) own[i] = colour;
	}
}

export { topicLabel };
