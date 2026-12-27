import { pickColor } from '../render/colorSpace';

/**
 * What the graph remembers between sessions, so a growing vault keeps its shape: the order in which topics
 * and main notes appeared, the direction each main note took, and the colour each topic received.
 * Everything new is added to it; nothing old is moved. Losing it is harmless: it is built again from the vault.
 */
export interface Atlas {
	v: 1;
	/** Next free place in the order. */
	next: number;
	topics: Record<string, { n: number; c?: string }>;
	/** n = order of appearance, d = direction, s = its own place in looks that hand out numbered places. */
	hubs: Record<string, { n: number; d?: [number, number, number]; s?: number }>;
}

const MAX_TOPICS = 400;
const MAX_HUBS = 400;

export const emptyAtlas = (): Atlas => ({ v: 1, next: 0, topics: {}, hubs: {} });

/** Settings file → atlas; anything broken is left out. */
export function readAtlas(raw: unknown): Atlas {
	const out = emptyAtlas();
	if (!raw || typeof raw !== 'object') return out;
	const r = raw as Partial<Record<keyof Atlas, unknown>>;
	const each = (o: unknown, take: (key: string, v: Record<string, unknown>) => void) => {
		if (!o || typeof o !== 'object' || Array.isArray(o)) return;
		for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && Number.isFinite((v as { n?: unknown }).n)) take(k, v as Record<string, unknown>);
	};
	let top = 0;
	each(r.topics, (k, v) => {
		out.topics[k] = { n: v['n'] as number, ...(typeof v['c'] === 'string' && /^#[0-9a-f]{6}$/i.test(v['c']) ? { c: v['c'].toLowerCase() } : {}) };
		top = Math.max(top, (v['n'] as number) + 1);
	});
	each(r.hubs, (k, v) => {
		const d = v['d'];
		const ok = Array.isArray(d) && d.length === 3 && d.every((x) => Number.isFinite(x));
		const s = v['s'];
		out.hubs[k] = { n: v['n'] as number, ...(Number.isInteger(s) && (s as number) >= 0 ? { s: s as number } : {}), ...(ok ? { d: d as [number, number, number] } : {}) };
		top = Math.max(top, (v['n'] as number) + 1);
	});
	out.next = Math.max(top, Number.isFinite(r.next) ? (r.next as number) : 0);
	return out;
}

/** Give every topic a place and a colour. Known ones keep theirs; `reserved` colours are already taken by the user's own groups. */
export function placeTopics(atlas: Atlas, keys: readonly string[], reserved: readonly string[], colored: (key: string) => boolean, palette: readonly string[] = [], cycle = false): void {
	for (const k of keys) atlas.topics[k] ??= { n: atlas.next++ };
	const present = new Set(keys);
	const used = [...reserved];
	for (const k of present) if (atlas.topics[k]!.c) used.push(atlas.topics[k]!.c);
	for (const k of keys) {
		const t = atlas.topics[k]!;
		if (t.c || !colored(k)) continue;
		t.c = cycle && palette.length ? palette[Object.values(atlas.topics).filter((x) => x.c).length % palette.length]! : pickColor(used, palette);
		used.push(t.c);
	}
	prune(atlas.topics, MAX_TOPICS, present);
}

export function pruneHubs(atlas: Atlas, present: ReadonlySet<string>): void {
	prune(atlas.hubs, MAX_HUBS, present);
}

/** Forget the oldest entries that are no longer in the vault once there are too many. */
function prune(map: Record<string, { n: number }>, max: number, present: ReadonlySet<string>): void {
	const over = Object.keys(map).length - max;
	if (over <= 0) return;
	const gone = Object.keys(map).filter((k) => !present.has(k)).sort((a, b) => map[a]!.n - map[b]!.n);
	for (const k of gone.slice(0, over)) delete map[k];
}

/** A note or folder got another name or place: it keeps its colour, order and direction. */
export function renameInAtlas(atlas: Atlas, from: string, to: string, folder: boolean): boolean {
	let hit = false;
	const move = <T>(map: Record<string, T>, a: string, b: string) => {
		if (!(a in map) || a === b) return;
		if (!(b in map)) map[b] = map[a]!;
		delete map[a];
		hit = true;
	};
	if (!folder) {
		move(atlas.hubs, from, to);
		move(atlas.topics, `c:${from}`, `c:${to}`);
		return hit;
	}
	for (const id of Object.keys(atlas.hubs)) if (id.startsWith(`${from}/`)) move(atlas.hubs, id, to + id.slice(from.length));
	for (const key of Object.keys(atlas.topics)) {
		const body = key.slice(2);
		if (key.startsWith('t:') || key.startsWith('l:') || key.startsWith('h:')) continue;
		if (body === from || body.startsWith(`${from}/`)) move(atlas.topics, key, key.slice(0, 2) + to + body.slice(from.length));
	}
	return hit;
}
