import type { App, TAbstractFile } from 'obsidian';
import { Component, TFile, TFolder, debounce, getAllTags } from 'obsidian';
import type { GraphData } from '../types';
import { buildGraph } from './buildGraph';
import { applyFilter, folderStats, isFilterActive, parseFilterQuery, type FilterQuery, type NoteFilter } from './noteFilter';
import { buildAdjacency } from './Adjacency';
import type { Adjacency } from './Adjacency';
import { seedPosition, seedRadius } from './seed';
import { readGhostEdges } from '../settings/ghostEdgeImport';
import type { GhostEdgeRecord } from '../settings/ghostEdgeImport';
import { isMarkdownFile, selectGraphFiles, noteBirth } from './graphFiles';
import { CanvasLinkCache, mergeResolvedLinks, parseCanvasFileLinks } from './canvasLinks';
import { boundedTagHubLimit } from './tagLens';

/** 幽灵边（Constellation 待定建议）：节点下标 + 强度。不计 degree、不进邻接、不参与布局力。 */
export interface GhostLink {
	source: number;
	target: number;
	score: number;
}

/**
 * What a rebuild changed: `structure` = nodes or links (new layout needed), `attributes` = only sizes or tags,
 * `ghosts` = only the suggested links that float over the graph.
 */
export type GraphChange = 'structure' | 'attributes' | 'ghosts';

/** A new note starts this far from its linked neighbours: close, but never on the same spot. */
const NEIGHBOUR_SEED_OFFSET = 24;

/**
 * 唯一读 metadataCache 的模块。
 * 持有 GraphData + 坐标数组；重建时按 id 保留旧坐标（身份保持合并），
 * 布局只需低温重热，星系不爆炸。
 */
export class GraphStore extends Component {
	data: GraphData = { nodes: [], links: [] };
	/** x,y,z × nodes.length，布局引擎原地写，渲染器只读 */
	positions = new Float32Array(0);
	/** CSR 邻接：选中/巡游按邻域 O(邻域) 而非 O(全边)；随数据每次重建 */
	adjacency: Adjacency = { offset: new Int32Array(1), neighbor: new Int32Array(0), linkOf: new Int32Array(0) };

	private includeUnresolved = false;
	private includeOrphans = true;
	private includeTags = false;
	private includeColorTags = false;
	private showTagHubs = false;
	private tagHubLimit = 20;
	/** 笔记过滤（#11）：文件夹显隐（图例，主）＋ 文本查询（逃生口，次） */
	private filter: NoteFilter = { hiddenFolders: new Set(), query: [] };
	/**
	 * 图例数据：顶层文件夹 → 笔记数，按数量降序。**由未过滤的全量文件算**——
	 * 否则点灭一个文件夹会让其他 chip 的数字跟着跳。也是配色色相的分配依据。
	 */
	folders: { folder: string; count: number }[] = [];
	/** A note or folder changed its name or place (called before the rebuild). */
	onRenamed: ((from: string, to: string, folder: boolean) => void) | null = null;
	private nodeCap: number | null = null;
	private linkCap: number | null = null;
	private onChanged: ((kind: GraphChange) => void) | null = null;

	/** 幽灵边：未确认数据不移动星系——虚线浮在既有结构之上本身就是「这里缺一条链接」的视觉论证 */
	ghostLinks: GhostLink[] = [];
	private showGhostEdges = true;
	private ghostRaw: GhostEdgeRecord[] = [];
	private ghostKey = '';
	/** Core Obsidian 1.13 does not index Canvas metadata; cache file-card links separately. */
	private readonly canvasLinks = new CanvasLinkCache();
	private dirtyCanvasPaths = new Set<string>();
	private structuralCanvasPaths = new Set<string>();
	private active = false;
	/** New path → path at the last rebuild, collected from rename events. */
	private pendingRenames = new Map<string, string>();
	/** Path before → after the last structural rebuild (see currentId). */
	private lastRenames = new Map<string, string>();
	/** While held (hidden view, option batch) rebuilds are only remembered and run once afterwards. */
	private holds = 0;
	private suspended = false;
	private rebuildPending = false;

	constructor(private app: App) {
		super();
	}

	/** dataChanged 在防抖重建完成后触发（调用方负责 reheat + 重建渲染缓冲） */
	init(
		includeUnresolved: boolean,
		includeOrphans: boolean,
		includeTags: boolean,
		showTagHubs: boolean,
		tagHubLimit: number,
		filter: { hiddenFolders: string[]; query: string },
		onChanged: (kind: GraphChange) => void,
	): void {
		this.includeUnresolved = includeUnresolved;
		this.includeOrphans = includeOrphans;
		this.includeTags = includeTags;
		this.showTagHubs = showTagHubs;
		this.tagHubLimit = boundedTagHubLimit(tagHubLimit);
		// 走字段而非 setter：后者会自己触发一次重建，而调用方紧接着就要 rebuild(false)
		this.filter = { hiddenFolders: new Set(filter.hiddenFolders), query: parseFilterQuery(filter.query) };
		this.onChanged = onChanged;
		this.active = true;
		const rebuildSoon = debounce(() => this.rebuild(true), 800, true);
		const refreshCanvasSoon = debounce(() => {
			const paths = [...this.dirtyCanvasPaths];
			const structuralPaths = new Set(this.structuralCanvasPaths);
			this.dirtyCanvasPaths.clear();
			this.structuralCanvasPaths.clear();
			void this.refreshCanvasFiles(paths, structuralPaths);
		}, 800, true);
		const markCanvasDirty = (path: string, structural = false) => {
			this.canvasLinks.mark(path);
			this.dirtyCanvasPaths.add(path);
			if (structural) this.structuralCanvasPaths.add(path);
			refreshCanvasSoon();
		};
		this.register(() => {
			this.active = false;
			rebuildSoon.cancel();
			refreshCanvasSoon.cancel();
			this.dirtyCanvasPaths.clear();
			this.structuralCanvasPaths.clear();
		});
		this.registerEvent(this.app.metadataCache.on('resolved', rebuildSoon));
		this.registerEvent(this.app.vault.on('create', (file) => {
			if (isCanvasFile(file)) markCanvasDirty(file.path, true);
			else if (file instanceof TFile && isMarkdownFile(file)) rebuildSoon();
		}));
		this.registerEvent(this.app.vault.on('modify', (file) => {
			if (isCanvasFile(file)) markCanvasDirty(file.path);
		}));
		this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
			this.onRenamed?.(oldPath, file.path, file instanceof TFolder);
			if (file instanceof TFolder) {
				this.canvasLinks.renameTree(oldPath, file.path);
				const canvases = this.app.vault.getFiles().filter((child) => isCanvasFile(child) && isPathInside(child.path, file.path));
				if (canvases.length === 0) rebuildSoon();
				else canvases.forEach((child) => markCanvasDirty(child.path, true));
				return;
			}
			const origin = this.pendingRenames.get(oldPath) ?? oldPath;
			this.pendingRenames.delete(oldPath);
			this.pendingRenames.set(file.path, origin);
			const wasCanvas = isCanvasPath(oldPath);
			const isCanvas = isCanvasFile(file);
			if (wasCanvas && isCanvas) {
				this.canvasLinks.renameFile(oldPath, file.path, true);
				markCanvasDirty(file.path, true);
			} else if (wasCanvas) {
				this.canvasLinks.remove(oldPath);
				rebuildSoon();
			} else if (isCanvas) {
				this.canvasLinks.renameFile(oldPath, file.path, false);
				markCanvasDirty(file.path, true);
			} else if (isMarkdownPath(oldPath) || (file instanceof TFile && isMarkdownFile(file))) {
				this.canvasLinks.renameFile(oldPath, file.path, false);
				rebuildSoon();
			}
		}));
		this.registerEvent(this.app.vault.on('delete', (file) => {
			if (file instanceof TFolder) this.canvasLinks.removeTree(file.path);
			else if (isCanvasFile(file) || isCanvasPath(file.path)) this.canvasLinks.remove(file.path);
			if (file instanceof TFolder || isCanvasPath(file.path) || isMarkdownPath(file.path)) rebuildSoon();
		}));
	}

	/** Hidden views keep the graph as it is and catch up with one rebuild when they are shown again. */
	setSuspended(on: boolean): void {
		if (on === this.suspended) return;
		this.suspended = on;
		if (on) this.holds++;
		else this.release();
	}

	/** Run several option setters with at most one rebuild at the end. */
	batch(fn: () => void): void {
		this.holds++;
		try {
			fn();
		} finally {
			this.release();
		}
	}

	private release(): void {
		this.holds--;
		if (this.holds > 0 || !this.rebuildPending) return;
		this.rebuild(true);
	}

	/** Id of a node after the last rebuild; differs from `id` only when the note was renamed. */
	currentId(id: string): string {
		return this.lastRenames.get(id) ?? id;
	}

	async ensureCacheReady(): Promise<void> {
		await this.loadCanvasLinks();
	}

	/** Initial O(total Canvas bytes) read, once before the first graph build. */
	private async loadCanvasLinks(): Promise<void> {
		const canvases = this.app.vault.getFiles().filter(isCanvasFile);
		for (let offset = 0; offset < canvases.length; offset += 8) {
			await Promise.all(canvases.slice(offset, offset + 8).map(async (file) => {
				const path = file.path;
				const revision = this.canvasLinks.capture(path);
				try {
					const parsed = parseCanvasFileLinks(await this.app.vault.cachedRead(file));
					if (this.active && parsed !== null) this.canvasLinks.apply(path, revision, parsed);
				} catch {
					// A later modify event retries; an initial failure simply contributes no Canvas edges.
				}
			}));
			if (!this.active) return;
		}
	}

	/** Debounced incremental refresh: reread only changed Canvas files, then rebuild once. */
	private async refreshCanvasFiles(paths: readonly string[], structuralPaths: ReadonlySet<string>): Promise<void> {
		if (paths.length === 0) return;
		let shouldRebuild = paths.some((path) => structuralPaths.has(path));
		for (const path of new Set(paths)) {
			const revision = this.canvasLinks.capture(path);
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile) || !isCanvasFile(file)) {
				shouldRebuild = this.canvasLinks.remove(path) || shouldRebuild;
				continue;
			}
			try {
				const parsed = parseCanvasFileLinks(await this.app.vault.cachedRead(file));
				if (!this.active) return;
				if (parsed === null) continue; // Obsidian may emit modify while JSON is mid-write.
				const applied = this.canvasLinks.apply(path, revision, parsed);
				// Even unchanged links need one rebuild so file size/date-derived data stays current.
				shouldRebuild = applied.accepted || shouldRebuild;
			} catch {
				// Preserve the last good cache on transient read errors.
			}
		}
		if (shouldRebuild && this.active) this.rebuild(true);
	}

	setIncludeUnresolved(v: boolean): void {
		if (v === this.includeUnresolved) return;
		this.includeUnresolved = v;
		this.rebuild(true);
	}

	getIncludeUnresolved(): boolean {
		return this.includeUnresolved;
	}

	/** 质量档位的节点/链接帽；变化时重建（保坐标） */
	setCaps(nodeCap: number | null, linkCap: number | null): void {
		if (nodeCap === this.nodeCap && linkCap === this.linkCap) return;
		this.nodeCap = nodeCap;
		this.linkCap = linkCap;
		this.rebuild(true);
	}

	setIncludeOrphans(v: boolean): void {
		if (v === this.includeOrphans) return;
		this.includeOrphans = v;
		this.rebuild(true);
	}

	setIncludeTags(v: boolean): void {
		if (v === this.includeTags) return;
		this.includeTags = v;
		this.rebuild(true);
	}

	/** 仅当导入的 2D 颜色组里包含 tag:/# 查询时按需读取标签，不影响标签枢纽与总闸默认零成本。 */
	setColorGroupsNeedTags(v: boolean, rebuildNow = true): void {
		if (v === this.includeColorTags) return;
		this.includeColorTags = v;
		if (rebuildNow && !this.includeTags) this.rebuild(true);
	}

	/** showTags 是数据总闸；总闸关闭时只记设置，不为无效 hubs 白重建。 */
	setTagHubs(show: boolean, limit: number): void {
		const bounded = boundedTagHubLimit(limit);
		if (show === this.showTagHubs && bounded === this.tagHubLimit) return;
		this.showTagHubs = show;
		this.tagHubLimit = bounded;
		if (this.includeTags) this.rebuild(true);
	}

	/**
	 * 文本查询（#11 的逃生口）。调用方负责防抖——每次重建都要重跑布局，不能逐键触发。
	 * 解析后比较词表而非原串：`file:a` 与 `file:  a` 语义相同就不该白重建一次。
	 */
	setFilterQuery(raw: string): void {
		const next = parseFilterQuery(raw);
		if (sameQuery(next, this.filter.query)) return;
		this.filter = { hiddenFolders: this.filter.hiddenFolders, query: next };
		this.rebuild(true);
	}

	/** 文件夹显隐（#11 的主交互：可点图例）。点一下就重建，无需防抖 */
	setHiddenFolders(hidden: readonly string[]): void {
		const next = new Set(hidden);
		const cur = this.filter.hiddenFolders;
		if (next.size === cur.size && [...next].every((f) => cur.has(f))) return;
		this.filter = { hiddenFolders: next, query: this.filter.query };
		this.rebuild(true);
	}

	/** Tags of a note as Obsidian knows them; [] for anything else. */
	tagsOf(path: string): string[] {
		const f = this.app.vault.getFileByPath(path);
		const cache = f && isMarkdownFile(f) ? this.app.metadataCache.getFileCache(f) : null;
		return cache ? (getAllTags(cache) ?? []) : [];
	}

	/** Fewer notes than the vault has: what is seen now must not be remembered as its shape. */
	isPartial(): boolean {
		return this.isFiltered() || (this.nodeCap !== null && this.data.nodes.length >= this.nodeCap);
	}

	isFiltered(): boolean {
		return isFilterActive(this.filter);
	}

	setShowGhostEdges(v: boolean): void {
		if (v === this.showGhostEdges) return;
		this.showGhostEdges = v;
		this.resolveGhost();
		this.onChanged?.('ghosts');
	}

	/** 路径 → 当前节点下标；任一端不在图中的边丢弃 */
	private resolveGhost(): void {
		if (!this.showGhostEdges || this.ghostRaw.length === 0) {
			this.ghostLinks = [];
			return;
		}
		const idxById = new Map<string, number>();
		this.data.nodes.forEach((n, i) => idxById.set(n.id, i));
		const out: GhostLink[] = [];
		for (const r of this.ghostRaw) {
			const s = idxById.get(r.source);
			const t = idxById.get(r.target);
			if (s === undefined || t === undefined || s === t) continue;
			out.push({ source: s, target: t, score: r.state === 'deferred' ? r.score * 0.6 : r.score });
		}
		this.ghostLinks = out;
	}

	/** 异步重读协议文件；内容未变不惊动渲染（防 rebuild→refresh 循环） */
	async refreshGhost(): Promise<void> {
		const raw = (await readGhostEdges(this.app)) ?? [];
		const key = JSON.stringify(raw);
		if (key === this.ghostKey) return;
		if (!this.active) return;
		this.ghostKey = key;
		this.ghostRaw = raw;
		const had = this.ghostLinks.length > 0;
		this.resolveGhost();
		if (had || this.ghostLinks.length > 0) this.onChanged?.('ghosts');
	}

	/** preservePositions=false 用于基准（全新确定性种子 → 完整冷布局） */
	rebuild(preservePositions: boolean): void {
		if (!this.active) return;
		if (preservePositions && this.holds > 0) {
			this.rebuildPending = true;
			return;
		}
		this.rebuildPending = false;
		const withTags = this.includeTags || this.includeColorTags; // 仅开启标签或 2D 颜色组含 tag: 时才读 cache
		const all = selectGraphFiles(this.app.vault.getFiles());
		this.folders = folderStats(all); // 图例：全量算，不受过滤影响（否则 chip 数字会互相跳）
		// TFile 自带 path/basename，结构上就满足 FilterableRecord —— 先过滤再 map，
		// 被滤掉的笔记既不付 getFileCache 的钱，也不进对象分配
		const files = applyFilter(all, this.filter).map((f) => {
			const rec: { path: string; basename: string; size: number; born: number; tags?: string[] } = {
				path: f.path,
				basename: f.basename,
				size: f.stat.size,
				born: noteBirth(isMarkdownFile(f) ? this.app.metadataCache.getFileCache(f)?.frontmatter : undefined, f.stat.ctime),
			};
			if (withTags && isMarkdownFile(f)) {
				const cache = this.app.metadataCache.getFileCache(f);
				rec.tags = cache ? (getAllTags(cache) ?? []) : [];
			}
			return rec;
		});
		const resolvedLinks = mergeResolvedLinks(this.app.metadataCache.resolvedLinks, this.canvasLinks.asLinkTable());
		const next = buildGraph(files, resolvedLinks, this.app.metadataCache.unresolvedLinks, {
			includeUnresolved: this.includeUnresolved,
			includeOrphans: this.includeOrphans,
			includeTags: withTags,
			includeTagHubs: this.includeTags && this.showTagHubs,
			tagHubLimit: this.tagHubLimit,
			nodeCap: this.nodeCap,
			linkCap: this.linkCap,
		});

		// Obsidian reports `resolved` after every edit. Most edits do not touch the graph: no new layout, no new buffers.
		if (preservePositions && sameStructure(this.data, next)) {
			this.pendingRenames.clear();
			const changed = !sameAttributes(this.data, next);
			// keep the link order the adjacency and the render buffers were built with
			this.data = { nodes: next.nodes, links: this.data.links };
			if (changed) this.onChanged?.('attributes');
			void this.refreshGhost();
			return;
		}

		const oldIndexById = new Map<string, number>();
		if (preservePositions) {
			this.data.nodes.forEach((n, i) => oldIndexById.set(n.id, i));
		}
		const renames = this.pendingRenames;
		this.pendingRenames = new Map();
		this.lastRenames = new Map([...renames].map(([to, from]) => [from, to]));
		const oldPositions = this.positions;

		const radius = seedRadius(next.nodes.length);
		const positions = new Float32Array(next.nodes.length * 3);
		const placed = new Uint8Array(next.nodes.length);
		next.nodes.forEach((n, i) => {
			const oi = oldIndexById.get(n.id) ?? oldIndexById.get(renames.get(n.id) ?? '');
			if (oi !== undefined && oi * 3 + 2 < oldPositions.length) {
				positions[i * 3] = oldPositions[oi * 3] ?? 0;
				positions[i * 3 + 1] = oldPositions[oi * 3 + 1] ?? 0;
				positions[i * 3 + 2] = oldPositions[oi * 3 + 2] ?? 0;
				placed[i] = 1;
			} else {
				const [x, y, z] = seedPosition(n.id, radius);
				positions[i * 3] = x;
				positions[i * 3 + 1] = y;
				positions[i * 3 + 2] = z;
			}
		});
		const adjacency = buildAdjacency(next); // 派生数据，键于新（可能重排）索引
		if (oldIndexById.size > 0) seedNearNeighbours(positions, placed, adjacency, radius);

		this.data = next;
		this.positions = positions;
		this.adjacency = adjacency;
		this.resolveGhost(); // 幽灵边随索引重排重新解析（用缓存的 ghostRaw，同步）
		this.onChanged?.('structure');
		void this.refreshGhost(); // 顺带异步重读文件：接受建议→真实链接落盘→重建时虚线自然消失
	}
}

function isCanvasPath(path: string): boolean {
	return path.toLowerCase().endsWith('.canvas');
}

function isMarkdownPath(path: string): boolean {
	return path.toLowerCase().endsWith('.md');
}

function isCanvasFile(file: TAbstractFile): file is TFile {
	return file instanceof TFile && file.extension.toLowerCase() === 'canvas';
}

function isPathInside(path: string, folderPath: string): boolean {
	const prefix = folderPath.endsWith('/') ? folderPath : `${folderPath}/`;
	return path.startsWith(prefix);
}

/** 词表等价判断：语义相同的两次输入（`file:a` / `file:  a`）不该白触发一次重建 */
function sameQuery(a: FilterQuery, b: FilterQuery): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		const x = a[i];
		const y = b[i];
		if (!x || !y || x.field !== y.field || x.value !== y.value || x.negate !== y.negate) return false;
	}
	return true;
}

/** Same nodes in the same order and the same set of links (their order inside a note does not matter). */
function sameStructure(a: GraphData, b: GraphData): boolean {
	const n = a.nodes.length;
	if (n !== b.nodes.length || a.links.length !== b.links.length) return false;
	for (let i = 0; i < n; i++) if (a.nodes[i]?.id !== b.nodes[i]?.id) return false;
	const keys = (d: GraphData) => Float64Array.from(d.links, (l) => l.source * n + l.target).sort();
	const ka = keys(a);
	const kb = keys(b);
	return ka.every((k, i) => k === kb[i]);
}

/** Node values that change without moving anything. Degrees follow from the links. */
function sameAttributes(a: GraphData, b: GraphData): boolean {
	return a.nodes.every((n, i) => {
		const m = b.nodes[i];
		return !!m && n.fileSize === m.fileSize && n.tags.length === m.tags.length && n.tags.every((tag, k) => tag === m.tags[k]);
	});
}

/** Move new notes next to the centre of their already placed neighbours; the hash seed keeps them apart. */
function seedNearNeighbours(positions: Float32Array, placed: Uint8Array, adjacency: Adjacency, radius: number): void {
	const k = NEIGHBOUR_SEED_OFFSET / Math.max(radius, 1);
	for (let i = 0; i < placed.length; i++) {
		if (placed[i]) continue;
		let count = 0;
		const sum = [0, 0, 0];
		for (let e = adjacency.offset[i] ?? 0; e < (adjacency.offset[i + 1] ?? 0); e++) {
			const j = adjacency.neighbor[e] ?? -1;
			if (!placed[j]) continue;
			count++;
			for (let c = 0; c < 3; c++) sum[c]! += positions[j * 3 + c] ?? 0;
		}
		if (count === 0) continue;
		for (let c = 0; c < 3; c++) positions[i * 3 + c] = sum[c]! / count + (positions[i * 3 + c] ?? 0) * k;
	}
}
