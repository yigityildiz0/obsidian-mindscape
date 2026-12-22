import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from 'obsidian';
import { TFile } from 'obsidian';
import { GraphStore, type GraphChange } from '../src/data/GraphStore';

type Listener = (...args: unknown[]) => void;

/** A tiny vault: files, links and the events the store listens to. */
class FakeVault {
	files: TFile[] = [];
	resolvedLinks: Record<string, Record<string, number>> = {};
	tags: Record<string, string[]> = {};
	private listeners: Record<string, Set<Listener>> = {};

	private on = (name: string, cb: Listener) => {
		(this.listeners[name] ??= new Set()).add(cb);
		return { off: () => this.listeners[name]?.delete(cb) };
	};

	emit(name: string, ...args: unknown[]): void {
		for (const cb of [...(this.listeners[name] ?? [])]) cb(...args);
	}

	get listenerCount(): number {
		return Object.values(this.listeners).reduce((n, set) => n + set.size, 0);
	}

	add(path: string, size = 100): TFile {
		const f = new (TFile as unknown as new () => TFile)();
		f.path = path;
		f.name = path.split('/').pop() ?? path;
		f.extension = f.name.split('.').pop() ?? '';
		f.basename = f.name.slice(0, -(f.extension.length + 1));
		f.stat = { size, mtime: 0, ctime: 0 };
		this.files.push(f);
		return f;
	}

	rename(from: string, to: string): void {
		const f = this.files.find((x) => x.path === from)!;
		f.path = to;
		f.name = to.split('/').pop() ?? to;
		f.basename = f.name.replace(/\.[^.]+$/, '');
		const links: typeof this.resolvedLinks = {};
		for (const [src, targets] of Object.entries(this.resolvedLinks)) {
			links[src === from ? to : src] = Object.fromEntries(Object.entries(targets).map(([k, v]) => [k === from ? to : k, v]));
		}
		this.resolvedLinks = links;
		this.emit('rename', f, from);
	}

	get app(): App {
		return {
			vault: {
				on: this.on,
				getFiles: () => this.files,
				getAbstractFileByPath: (p: string) => this.files.find((f) => f.path === p) ?? null,
				cachedRead: () => Promise.resolve('{}'),
				adapter: { exists: () => Promise.resolve(false), read: () => Promise.reject(new Error('none')) },
			},
			metadataCache: {
				on: this.on,
				resolvedLinks: this.resolvedLinks,
				unresolvedLinks: {},
				getFileCache: (f: TFile) => ({ tags: this.tags[f.path] ?? [] }),
			},
		} as unknown as App;
	}
}

function setup(vault: FakeVault, opts: { tags?: boolean } = {}) {
	const app = vault.app;
	// links are replaced as a whole on rename: read them live
	Object.defineProperty(app.metadataCache, 'resolvedLinks', { get: () => vault.resolvedLinks });
	const store = new GraphStore(app);
	const changes: GraphChange[] = [];
	store.init(false, true, opts.tags ?? false, false, 20, { hiddenFolders: [], query: '' }, (kind) => changes.push(kind));
	store.rebuild(false);
	changes.length = 0;
	return { store, changes };
}

const indexOf = (s: GraphStore, id: string) => s.data.nodes.findIndex((n) => n.id === id);
const posOf = (s: GraphStore, id: string) => {
	const i = indexOf(s, id);
	return [...s.positions.slice(i * 3, i * 3 + 3)];
};

describe('GraphStore', () => {
	let vault: FakeVault;
	beforeEach(() => {
		vi.useFakeTimers();
		vault = new FakeVault();
		for (const name of ['a', 'b', 'c', 'd']) vault.add(`Notes/${name}.md`);
		vault.resolvedLinks = { 'Notes/a.md': { 'Notes/b.md': 1, 'Notes/c.md': 1 } };
	});
	afterEach(() => vi.useRealTimers());

	it('typing in a note does not rebuild an unchanged graph', () => {
		const { store, changes } = setup(vault);
		const { positions, adjacency } = store;
		vault.emit('resolved');
		vi.advanceTimersByTime(1000);
		expect(changes).toEqual([]);
		expect(store.positions).toBe(positions);
		expect(store.adjacency).toBe(adjacency);
	});

	it('reports a changed file size as an attribute change and keeps the layout', () => {
		const { store, changes } = setup(vault);
		const { positions } = store;
		vault.files[0]!.stat.size = 9000;
		vault.emit('resolved');
		vi.advanceTimersByTime(1000);
		expect(changes).toEqual(['attributes']);
		expect(store.positions).toBe(positions);
		expect(store.data.nodes[indexOf(store, 'Notes/a.md')]!.fileSize).toBe(9000);
	});

	it('ignores the order of links inside a note', () => {
		const { store, changes } = setup(vault);
		vault.resolvedLinks['Notes/a.md'] = { 'Notes/c.md': 1, 'Notes/b.md': 1 };
		store.rebuild(true);
		expect(changes).toEqual([]);
	});

	it('reports new links and notes as a structure change', () => {
		const { store, changes } = setup(vault);
		vault.resolvedLinks['Notes/d.md'] = { 'Notes/a.md': 1 };
		store.rebuild(true);
		expect(changes).toEqual(['structure']);
		vault.add('Notes/e.md');
		store.rebuild(true);
		expect(changes).toEqual(['structure', 'structure']);
		expect(store.data.nodes).toHaveLength(5);
	});

	it('keeps the position of a renamed note and reports where it went', () => {
		const { store } = setup(vault);
		const before = posOf(store, 'Notes/a.md');
		vault.rename('Notes/a.md', 'Notes/first.md');
		vault.rename('Notes/first.md', 'Archive/second.md');
		vi.advanceTimersByTime(1000);
		expect(indexOf(store, 'Notes/a.md')).toBe(-1);
		expect(posOf(store, 'Archive/second.md')).toEqual(before);
		expect(store.currentId('Notes/a.md')).toBe('Archive/second.md');
		expect(store.currentId('Notes/b.md')).toBe('Notes/b.md');
	});

	it('places a new linked note next to its neighbours instead of flinging it across the graph', () => {
		const { store } = setup(vault);
		store.positions.fill(500);
		vault.add('Notes/new.md');
		vault.resolvedLinks['Notes/new.md'] = { 'Notes/a.md': 1 };
		store.rebuild(true);
		const [x, y, z] = posOf(store, 'Notes/new.md');
		expect(Math.hypot(x! - 500, y! - 500, z! - 500)).toBeLessThan(60);
		expect([x, y, z]).not.toEqual([500, 500, 500]); // coincident nodes have no repulsion direction
	});

	it('drops a deleted note', () => {
		const { store, changes } = setup(vault);
		const gone = vault.files.pop()!;
		vault.emit('delete', gone);
		vi.advanceTimersByTime(1000);
		expect(changes).toEqual(['structure']);
		expect(indexOf(store, 'Notes/d.md')).toBe(-1);
	});

	it('waits while suspended and rebuilds once when resumed', () => {
		const { store, changes } = setup(vault);
		store.setSuspended(true);
		vault.add('Notes/e.md');
		store.rebuild(true);
		vault.add('Notes/f.md');
		store.rebuild(true);
		expect(changes).toEqual([]);
		store.setSuspended(false);
		expect(changes).toEqual(['structure']);
		expect(store.data.nodes).toHaveLength(6);
		store.setSuspended(false);
		expect(changes).toHaveLength(1);
	});

	it('applies a batch of option changes with one rebuild', () => {
		vault.tags['Notes/a.md'] = ['#x'];
		const { store, changes } = setup(vault);
		store.batch(() => {
			store.setIncludeOrphans(false);
			store.setIncludeTags(true);
			store.setTagHubs(true, 5);
			store.setHiddenFolders(['Archive']);
			store.setFilterQuery('Notes');
		});
		expect(changes).toEqual(['structure']);
		expect(indexOf(store, 'Notes/d.md')).toBe(-1);
	});

	it('handles an empty vault', () => {
		vault.files = [];
		vault.resolvedLinks = {};
		const { store, changes } = setup(vault);
		expect(store.data.nodes).toEqual([]);
		vault.emit('resolved');
		vi.advanceTimersByTime(1000);
		expect(changes).toEqual([]);
		vault.add('First.md');
		store.rebuild(true);
		expect(changes).toEqual(['structure']);
		expect([...store.positions].every(Number.isFinite)).toBe(true);
	});

	it('stops listening and never fires again after unload', () => {
		const { store, changes } = setup(vault);
		vault.add('Notes/e.md');
		vault.emit('resolved');
		store.unload();
		vi.advanceTimersByTime(2000);
		store.setFilterQuery('b');
		expect(changes).toEqual([]);
		expect(vault.listenerCount).toBe(0);
	});
});
