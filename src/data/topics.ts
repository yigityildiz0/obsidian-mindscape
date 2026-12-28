/**
 * Topics of a vault, found in its own structure: folders first, then tags, then groups of linked notes.
 * No name is known in advance. A topic that was recognised once stays recognised (see `known`), so growth
 * never recolours what is already there.
 */
export interface TopicNote {
	path: string;
	/** Tag hubs and links without a note belong to no topic. */
	plain: boolean;
}

export type TopicSource = 'folder' | 'tag' | 'links';

export interface TopicMap {
	source: TopicSource;
	/** Topic key per note, '' = none. */
	key: string[];
}

/** More folder topics than this are not split any further. */
const MAX_SPLIT = 14;
const SPLIT_SHARE = 0.45;
const KEEP_SHARE = 0.65;

export const folderKey = (folder: string): string => `f:${folder}`;
export const tagKey = (tag: string): string => `t:${tag}`;
export const linkKey = (id: string): string => `c:${id}`;

/** Readable name of a topic key. */
export function topicLabel(key: string): string {
	const body = key.slice(2);
	if (key.startsWith('t:')) return body;
	const last = body.slice(body.lastIndexOf('/') + 1);
	return key.startsWith('c:') ? last.replace(/\.md$/i, '') : last;
}

const parentOf = (path: string): string => {
	const i = path.lastIndexOf('/');
	return i < 0 ? '' : path.slice(0, i);
};

/** `tagsOf` is only asked when the folders do not tell the notes apart. */
export function detectTopics(notes: readonly TopicNote[], known: ReadonlySet<string> = new Set(), tagsOf: (i: number) => readonly string[] = () => []): TopicMap {
	const folders = notes.map((n) => (n.plain ? parentOf(n.path) : ''));
	// notes in each folder, subfolders included, and who lies directly below whom
	const count = new Map<string, number>();
	const below = new Map<string, Set<string>>();
	let total = 0;
	notes.forEach((n, i) => {
		if (!n.plain) return;
		total++;
		let f = folders[i]!;
		while (f) {
			count.set(f, (count.get(f) ?? 0) + 1);
			const up = parentOf(f);
			(below.get(up) ?? below.set(up, new Set()).get(up)!).add(f);
			f = up;
		}
	});
	const open = new Set(below.get('') ?? []);
	for (let round = 0; round < 40; round++) {
		let pick: string | null = null;
		for (const f of open) {
			const subs = [...(below.get(f) ?? [])];
			if (subs.length === 0) continue;
			const before = subs.some((s) => known.has(folderKey(s)));
			const big = subs.filter((s) => count.get(s)! >= Math.max(3, total * 0.03));
			const share = count.get(f)! / total;
			const chain = subs.length === 1 && count.get(subs[0]!)! >= count.get(f)! * 0.8 && open.size === 1; // "Notes/…" wrapping everything
			const wants = share > (known.has(folderKey(f)) ? KEEP_SHARE : SPLIT_SHARE) && (big.length >= 2 || chain) && open.size + big.length - 1 <= MAX_SPLIT;
			// a folder around most of the vault says little itself: what is inside are the topics, a hundred small ones too
			const filled = subs.filter((s) => count.get(s)! >= 2);
			const wrap = share >= (known.has(folderKey(f)) ? 0.75 : 0.6) && filled.length >= 2 && filled.reduce((sum, s) => sum + count.get(s)!, 0) >= count.get(f)! * 0.5;
			if ((before || wants || wrap) && (pick === null || count.get(f)! > count.get(pick)! || (count.get(f) === count.get(pick) && f < pick))) pick = f;
		}
		if (pick === null) break;
		open.delete(pick);
		for (const s of below.get(pick)!) open.add(s);
	}
	const topicOf = (folder: string): string => {
		let f = folder;
		while (f && !open.has(f)) f = parentOf(f);
		// a note directly inside a folder that was split belongs to that folder itself
		return f || folder;
	};
	const key = notes.map((n, i) => (n.plain && folders[i] ? folderKey(topicOf(folders[i])) : ''));
	const sizes = new Map<string, number>();
	for (const k of key) if (k) sizes.set(k, (sizes.get(k) ?? 0) + 1);
	const largest = Math.max(0, ...sizes.values());
	const placed = [...sizes.values()].reduce((a, b) => a + b, 0);
	const knownTags = [...known].some((k) => k.startsWith('t:'));
	const folderly = sizes.size >= 2 && placed >= total * 0.5 && largest < total * 0.93;
	if (folderly && !knownTags) return { source: 'folder', key };

	// folders say nothing: the tag a note shares with most others
	const uses = new Map<string, number>();
	const rootTag = (t: string): string => t.replace(/^#/, '').split('/')[0]!.toLowerCase();
	const own = notes.map((n, i) => (n.plain ? [...new Set(tagsOf(i).map(rootTag).filter(Boolean))] : []));
	for (const tags of own) for (const t of tags) uses.set(t, (uses.get(t) ?? 0) + 1);
	const tagged = own.filter((t) => t.some((x) => uses.get(x)! >= 2)).length;
	const useful = [...uses].filter(([, c]) => c >= 2 && c < total * 0.9).length;
	if ((knownTags && tagged > 0) || (tagged >= total * 0.4 && useful >= 2)) {
		return {
			source: 'tag',
			key: own.map((tags, i) => {
				const best = tags.filter((t) => uses.get(t)! < total * 0.9 || uses.size === 1).sort((a, b) => uses.get(b)! - uses.get(a)! || (a < b ? -1 : 1))[0];
				return best ? tagKey(best) : key[i]!;
			}),
		};
	}
	return { source: folderly ? 'folder' : 'links', key };
}
