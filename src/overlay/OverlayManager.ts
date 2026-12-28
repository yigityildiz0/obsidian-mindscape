import { placeCard } from './paneLayout';
import type { App } from 'obsidian';
import { TFile, getAllTags } from 'obsidian';
import type { GraphData, GraphNode } from '../types';
import type { AggregateRenderer } from '../render/AggregateRenderer';
import { getLang, t } from '../i18n';
import type { LabelMode } from '../settings';
import { isMarkdownFile } from '../data/graphFiles';
import {
	ADAPTIVE_TIER_PX,
	MAX_ADAPTIVE_SCAN,
	adaptiveLabelBudget,
	adaptiveLabelTier,
	estimateLabelWidth,
	labelBox,
	labelBoxesOverlap,
	type LabelBox,
} from './adaptiveLabels';



/** Font sizes (px) of the fixed label kinds; keep in sync with styles.css. */
const LABEL_PX = { hub: 12.5, neighbor: 12, hover: 13.5 } as const;
/** Length of the thin line between a main note and its name (px); keep in sync with styles.css. */
const CALLOUT_LINE = 18;
/** A visible label keeps its place until another label overlaps it by more than this (px). */
const LABEL_KEEP_MARGIN_X = 6;
const LABEL_KEEP_MARGIN_Y = 3;

export interface OverlayCallbacks {
	openNote: (id: string) => void;
	focusNode: (index: number) => void;
	/** 卡片上的关联深度（默认一度，不起眼地切二度） */
	getSelectionDepth: () => 1 | 2;
	onSelectionDepth: (depth: 1 | 2) => void;
}

/**
 * DOM 浮层（NASA 模式：标签和卡片不进画布）。
 * 默认模式保持固定枢纽硬预算；缩放标签模式（可选，默认关闭）低频节流重选可见标签、
 * 限制单轮扫描上限并复用 DOM 节点池，聚焦/Tag Lens 下自动跳过被调暗的背景节点。
 */
export class OverlayManager {
	private root: HTMLElement;
	/** px = font size used for collision boxes (matches styles.css). */
	private hubEls: { index: number; el: HTMLElement; px: number; callout?: boolean }[] = [];
	private mainNotes: readonly number[] = [];
	private labelMode: LabelMode = 'main';
	private labelPool: HTMLElement[] = [];
	private neighborEls: { index: number; el: HTMLElement }[] = [];
	/** Per-frame label boxes, reused (length reset each frame) so update() allocates nothing. */
	private boxPool: LabelBox[] = [];
	private boxCount = 0;
	/** Notes that already carry a name this frame: a main note next to the selected one is named once. */
	private named = new Set<number>();
	/** Last opacity written per label element: skip unchanged writes, and know who was visible. */
	private opacityOf = new WeakMap<HTMLElement, string>();
	private fadedAt = new WeakMap<HTMLElement, number>();
	private hoverEl: HTMLElement;
	private hoverIndex = -1;
	private card: HTMLElement;
	private cardIndex = -1;
	private cardCollapsed = false;
	private cardPos: { x: number; y: number } | null = null; // 手动拖动后的位置（null=跟随节点）
	private data: GraphData = { nodes: [], links: [] };
	private graphRadius = 200;
	private snippetToken = 0;
	private hubBudget = 14;
	private neighborBudget = 20;
	private mobileCard = false;
	private insetLeft = 8;
	private insetRight = 8;
	private labelScale = 1;
	private adaptiveLabels = false;
	private rankedLabels: { index: number; node: GraphNode }[] = [];
	private lastAdaptiveRefresh = -Infinity;
	private focusFilter: ((index: number) => boolean) | null = null;

	constructor(
		parent: HTMLElement,
		private app: App,
		private renderer: AggregateRenderer,
		private cb: OverlayCallbacks,
	) {
		this.root = parent.createDiv({ cls: 'gx-overlay' });
		this.hoverEl = this.root.createDiv({ cls: 'gx-label gx-label-hover' });
		this.hoverEl.hide();
		this.card = this.root.createDiv({ cls: 'gx-card' });
		this.card.hide();
	}

	/** 质量档位预算；卡片切底部抽屉模式（移动端） */
	setBudgets(hub: number, neighbor: number): void {
		this.hubBudget = hub;
		this.neighborBudget = neighbor;
		this.rebuildHubLabels();
	}

	/** Phones and narrow panes: the card is a sheet at the bottom instead of following its node. */
	setDocked(docked: boolean): void {
		if (this.mobileCard === docked) return;
		this.mobileCard = docked;
		this.cardPos = null;
		const node = this.data?.nodes[this.cardIndex];
		if (!node) return;
		if (docked) {
			this.refreshBottomInset();
			this.card.style.removeProperty('transform');
		}
		this.buildCard(node, this.cardIndex); // dragging differs between the two
	}

	/** Pixels the panel (left) and the navigation cluster (right) take from the card. */
	setInsets(left: number, right: number): void {
		this.insetLeft = left;
		this.insetRight = right;
	}

	/** `selected` = index of the still selected node in the new data (-1 = none): its card keeps the place it was dragged to. */
	setData(data: GraphData, graphRadius: number, selected = -1): void {
		this.data = data;
		this.graphRadius = graphRadius;
		this.rankedLabels = [...data.nodes.entries()]
			.filter(([, n]) => !n.unresolved)
			.sort((a, b) => b[1].degree - a[1].degree || a[1].name.localeCompare(b[1].name))
			.map(([index, node]) => ({ index, node }));
		this.rebuildHubLabels();
		// 数据重建后旧索引失效，清掉依赖索引的状态
		this.setHover(-1);
		const cardPos = this.cardPos;
		this.setSelection(-1, new Set());
		if (selected >= 0) {
			this.cardIndex = selected;
			this.cardPos = cardPos;
		}
	}

	/** User text size: CSS scales the glyphs, the collision boxes use the same factor. */
	setLabelScale(scale: number): void {
		if (scale === this.labelScale) return;
		this.labelScale = scale;
		this.root.setCssProps({ '--gx-label-scale': String(scale) });
		this.lastAdaptiveRefresh = -Infinity;
	}

	setLabelMode(mode: LabelMode): void {
		if (this.labelMode === mode) return;
		this.labelMode = mode;
		this.adaptiveLabels = mode === 'zoom';
		this.rebuildHubLabels();
	}

	/** Main notes of the constellation layout, centre first: they carry a name in the overview. */
	setMainNotes(indices: readonly number[]): void {
		this.mainNotes = indices;
		this.rebuildHubLabels();
	}

	/** 聚焦模式或 Tag Lens 激活时传入可见性谓词，避免被调暗的背景节点标签干扰焦点。 */
	setFocusFilter(predicate: ((index: number) => boolean) | null): void {
		this.focusFilter = predicate;
		this.lastAdaptiveRefresh = -Infinity;
	}

	private clearLabelTiers(el: HTMLElement): void {
		el.removeClass('gx-label-major', 'gx-label-t0', 'gx-label-t1', 'gx-label-t2', 'gx-label-t3', 'gx-label-t4', 'gx-label-main', 'is-centre');
	}

	private acquireHubEl(text: string): HTMLElement {
		const el = this.labelPool.pop() ?? this.root.createDiv({ cls: 'gx-label gx-label-hub' });
		el.setText(text);
		el.show();
		return el;
	}

	private releaseHubEl(el: HTMLElement): void {
		this.clearLabelTiers(el);
		el.hide();
		this.labelPool.push(el);
	}

	private rebuildHubLabels(): void {
		for (const h of this.hubEls) this.releaseHubEl(h.el);
		this.hubEls = [];
		this.lastAdaptiveRefresh = -Infinity;
		if (this.adaptiveLabels || this.labelMode === 'off') return;
		if (this.mainNotes.length > 0) {
			this.hubEls = this.mainNotes.flatMap((index, k) => {
				const node = this.data.nodes[index];
				if (!node) return [];
				const el = this.acquireHubEl(node.name);
				el.addClass('gx-label-main');
				el.toggleClass('is-centre', k === 0);
				el.setCssProps({ '--gx-tick': this.renderer.nodeColorHex(index) });
				return [{ index, el, px: LABEL_PX.hub, callout: true }];
			});
			return;
		}
		this.hubEls = this.rankedLabels.slice(0, this.hubBudget).map(({ index, node }) => ({
			index,
			el: this.acquireHubEl(node.name),
			px: LABEL_PX.hub,
		}));
	}

	/** 低频（120ms）节流重选可见标签；单轮扫描有硬上限且复用 DOM 节点池，位置仍每帧更新。 */
	private refreshAdaptiveLabels(w: number, h: number, cameraDistance: number, now: number): void {
		if (!this.adaptiveLabels || now - this.lastAdaptiveRefresh < 120) return;
		this.lastAdaptiveRefresh = now;
		const overviewDistance = Math.max(this.graphRadius * 2.6, 1);
		const zoom = overviewDistance / Math.max(cameraDistance, 1);
		const budget = adaptiveLabelBudget(this.rankedLabels.length, this.hubBudget, zoom);
		const excluded = new Set(this.neighborEls.map((e) => e.index));
		if (this.hoverIndex >= 0) excluded.add(this.hoverIndex);
		if (this.cardIndex >= 0) excluded.add(this.cardIndex);

		const occupied: LabelBox[] = [];
		const selected: { index: number; node: GraphNode; major: boolean; tier: 0 | 1 | 2 | 3 | 4 }[] = [];
		const maxDegree = this.rankedLabels[0]?.node.degree ?? 1;
		const scanCap = Math.min(this.rankedLabels.length, MAX_ADAPTIVE_SCAN);
		for (let rank = 0; rank < scanCap && selected.length < budget; rank++) {
			const candidate = this.rankedLabels[rank];
			if (!candidate || excluded.has(candidate.index)) continue;
			if (this.focusFilter && !this.focusFilter(candidate.index)) continue;
			const p = this.renderer.projectNode(candidate.index, w, h);
			if (p.behind || p.x < 4 || p.x > w - 4 || p.y < 30 || p.y > h - 4) continue;
			const tier = adaptiveLabelTier(candidate.node.degree, maxDegree);
			const box = labelBox(candidate.node.name, p.x, p.y, ADAPTIVE_TIER_PX[tier] * this.labelScale);
			if (occupied.some((other) => labelBoxesOverlap(box, other))) continue;
			occupied.push(box);
			selected.push({ ...candidate, major: rank < this.hubBudget, tier });
		}

		const previous = new Map(this.hubEls.map((item) => [item.index, item.el]));
		this.hubEls = selected.map(({ index, node, major, tier }) => {
			const el = previous.get(index) ?? this.acquireHubEl(node.name);
			previous.delete(index);
			this.clearLabelTiers(el);
			el.addClass(`gx-label-t${tier}`);
			if (major) el.addClass('gx-label-major');
			return { index, el, px: ADAPTIVE_TIER_PX[tier] };
		});
		for (const el of previous.values()) this.releaseHubEl(el);
	}

	setHover(index: number): void {
		this.hoverIndex = index;
		if (index < 0) {
			this.hoverEl.hide();
			return;
		}
		const node = this.data.nodes[index];
		if (!node) return;
		this.hoverEl.setText(node.name);
		this.hoverEl.show();
	}

	/**
	 * 自适应底部留白（M4.1）：实测 .mobile-navbar 与画布的重叠像素。
	 * 官方未暴露 navbar 高度变量，且平板/隐藏设置/安卓变体下可能不存在——
	 * 运行时测量在所有形态下自适应：无 navbar 时为 0，不会多出空白。
	 */
	private refreshBottomInset(): void {
		let inset = 0;
		const navbar = this.root.ownerDocument.querySelector('.mobile-navbar');
		if (navbar) {
			const nb = navbar.getBoundingClientRect();
			const ce = this.root.getBoundingClientRect();
			inset = Math.max(0, Math.round(ce.bottom - nb.top));
		}
		this.root.setCssProps({ '--gx-bottom-inset': `${inset}px` });
	}

	/** 选中：邻居标签 + 卡片；index<0 清空 */
	setSelection(index: number, neighbors: Set<number>): void {
		for (const e of this.neighborEls) e.el.remove();
		this.neighborEls = [];
		if (index !== this.cardIndex) this.cardPos = null; // 选了新节点 → 卡片重新跟随；同节点（改深度）保留拖动位置
		this.cardIndex = index;
		if (index < 0) {
			this.card.hide();
			return;
		}
		const byDegree = [...neighbors]
			.filter((i) => i !== index)
			.sort((a, b) => (this.data.nodes[b]?.degree ?? 0) - (this.data.nodes[a]?.degree ?? 0))
			.slice(0, this.neighborBudget);
		this.neighborEls = byDegree.map((i) => ({
			index: i,
			el: this.root.createDiv({ cls: 'gx-label gx-label-neighbor', text: this.data.nodes[i]?.name ?? '' }),
		}));
		const node = this.data.nodes[index];
		if (node) {
			if (this.mobileCard) {
				this.refreshBottomInset();
				// 移除桌面定位残留的内联 transform → CSS 底部抽屉定位靠选择器特异性接管（免 !important）
				this.card.style.removeProperty('transform');
			}
			this.buildCard(node, index);
		}
	}

	private buildCard(node: GraphNode, index: number): void {
		this.card.empty();
		this.card.show();
		this.card.toggleClass('is-collapsed', this.cardCollapsed);

		// —— 头部：标题 + 收起（拖拽把手，可移动整张卡）——
		const head = this.card.createDiv({ cls: 'gx-card-head' });
		head.createDiv({ cls: 'gx-card-title', text: node.name });
		const collapseBtn = head.createEl('button', { cls: 'gx-card-collapse', text: this.cardCollapsed ? '+' : '–' });
		collapseBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			this.cardCollapsed = !this.cardCollapsed;
			this.card.toggleClass('is-collapsed', this.cardCollapsed);
			collapseBtn.setText(this.cardCollapsed ? '+' : '–');
		});
		if (!this.mobileCard) this.bindCardDrag(head);

		// —— 主体（可收起）——
		const body = this.card.createDiv({ cls: 'gx-card-body' });
		const meta = body.createDiv({ cls: 'gx-card-meta' });
		const dot = meta.createSpan({ cls: 'gx-card-dot' });
		dot.style.background = this.renderer.nodeColorHex(index);
		meta.createSpan({
			text: node.tag
				? t('card.tag')
				: node.unresolved
					? t('card.unresolved')
					: node.id.includes('/')
						? node.id.slice(0, node.id.lastIndexOf('/'))
						: t('card.root'),
		});

		const file = node.unresolved || node.tag ? null : this.app.vault.getAbstractFileByPath(node.id);
		const tfile = file instanceof TFile ? file : null;
		const markdownFile = tfile && isMarkdownFile(tfile) ? tfile : null;

		if (markdownFile) {
			const cache = this.app.metadataCache.getFileCache(markdownFile);
			const tags = cache ? (getAllTags(cache) ?? []) : [];
			if (tags.length > 0) {
				const tagRow = body.createDiv({ cls: 'gx-card-tags' });
				for (const t of tags.slice(0, 5)) tagRow.createSpan({ cls: 'gx-card-tag', text: t });
			}
		}

		const stats = body.createDiv({ cls: 'gx-card-stats' });
		// 用原生 Intl 而非 obsidian 的 moment（后者类型松散会触发 no-unsafe-* 告警）
		const mdate = tfile
			? ` · ${new Date(tfile.stat.mtime).toLocaleDateString(getLang(), { year: 'numeric', month: 'short', day: 'numeric' })}`
			: '';
		// 标签节点：显示「N 篇笔记」（= 带此 tag 的笔记数）而非反链/出链
		stats.setText(node.tag ? t('card.tagNotes', { n: node.degree }) : t('card.stats', { in: node.inDegree, out: node.outDegree }) + mdate);

		if (markdownFile) {
			const snippetEl = body.createDiv({ cls: 'gx-card-snippet', text: '…' });
			const token = ++this.snippetToken;
			void this.app.vault.cachedRead(markdownFile).then((text) => {
				if (token !== this.snippetToken) return; // 已切换选中，丢弃过期结果
				snippetEl.setText(stripMarkdown(text).slice(0, 120) || t('card.empty'));
			});
		}

		const actions = body.createDiv({ cls: 'gx-card-actions' });
		if (!node.unresolved && !node.tag) {
			const openBtn = actions.createEl('button', { text: t('card.open') });
			openBtn.addEventListener('click', () => this.cb.openNote(node.id));
		}
		const focusBtn = actions.createEl('button', { text: t('card.focus') });
		focusBtn.addEventListener('click', () => this.cb.focusNode(index));

		// 关联深度：低优先级，卡片底部一行不起眼的一度/二度切换
		const depthRow = body.createDiv({ cls: 'gx-card-depth' });
		depthRow.createSpan({ cls: 'gx-card-depth-label', text: t('card.links') });
		const mini = depthRow.createDiv({ cls: 'gx-card-depth-mini' });
		const cur = this.cb.getSelectionDepth();
		const mkDepth = (depth: 1 | 2, label: string) => {
			const b = mini.createEl('button', { text: label });
			b.toggleClass('is-on', cur === depth);
			b.addEventListener('click', () => this.cb.onSelectionDepth(depth));
		};
		mkDepth(1, t('card.d1'));
		mkDepth(2, t('card.d2'));
	}

	/** 卡片可拖动：拖头部把手，设手动位置；update() 不再自动跟随节点 */
	private bindCardDrag(handle: HTMLElement): void {
		handle.addEventListener('pointerdown', (e) => {
			if ((e.target as HTMLElement).closest('button')) return; // 收起按钮不触发拖动
			e.preventDefault();
			handle.setPointerCapture(e.pointerId);
			const rootRect = this.root.getBoundingClientRect();
			const cardRect = this.card.getBoundingClientRect();
			const baseX = cardRect.left - rootRect.left;
			const baseY = cardRect.top - rootRect.top;
			const startX = e.clientX;
			const startY = e.clientY;
			const move = (ev: PointerEvent) => {
				this.cardPos = { x: baseX + (ev.clientX - startX), y: baseY + (ev.clientY - startY) };
				this.card.style.transform = `translate3d(${this.cardPos.x}px, ${this.cardPos.y}px, 0)`;
			};
			const up = (ev: PointerEvent) => {
				handle.releasePointerCapture(ev.pointerId);
				handle.removeEventListener('pointermove', move);
				handle.removeEventListener('pointerup', up);
			};
			handle.addEventListener('pointermove', move);
			handle.addEventListener('pointerup', up);
		});
	}

	/**
	 * 每帧：投影所有被追踪节点，translate3d 定位（GPU 合成，无重排）。
	 * Labels never overlap: hover first, then neighbours, then hubs claim screen boxes; a label whose
	 * box is taken fades out (CSS transition) instead of stacking on top of another.
	 */
	update(w: number, h: number, cameraDistance = this.graphRadius * 2.6, now = performance.now()): void {
		this.refreshAdaptiveLabels(w, h, cameraDistance, now);
		const far = this.graphRadius * 2.6;
		const near = this.graphRadius * 1.2;
		this.boxCount = 0;
		this.named.clear();
		if (this.hoverIndex >= 0) {
			const p = this.renderer.projectNode(this.hoverIndex, w, h);
			if (!p.behind) {
				this.claim(this.hoverIndex, p.x, p.y, LABEL_PX.hover, false);
				this.hoverEl.style.transform = `translate3d(${p.x.toFixed(1)}px, ${(p.y - 18).toFixed(1)}px, 0)`;
			}
			this.setOpacity(this.hoverEl, p.behind ? '0' : '1');
		}
		for (const { index, el } of this.neighborEls) {
			const p = this.renderer.projectNode(index, w, h);
			if (p.behind || index === this.hoverIndex || !this.claim(index, p.x, p.y, LABEL_PX.neighbor, this.wasShown(el))) {
				this.setOpacity(el, '0');
				continue;
			}
			this.named.add(index);
			this.setOpacity(el, '0.88');
			el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${(p.y - 6 - this.renderer.screenRadius(index, this.renderer.cameraDistanceTo(index))).toFixed(1)}px, 0)`;
		}
		for (const { index, el, px, callout } of this.hubEls) {
			if (this.named.has(index) || (this.focusFilter && !this.focusFilter(index))) {
				this.setOpacity(el, '0');
				continue;
			}
			const p = this.renderer.projectNode(index, w, h);
			if (p.behind || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
				this.setOpacity(el, '0');
				continue;
			}
			const dist = this.renderer.cameraDistanceTo(index);
			if (callout) {
				// names on the far side step back with their notes
				const alpha = 1 - 0.74 * this.renderer.depthOf(dist);
				const x = p.x + this.renderer.screenRadius(index, dist) + 3;
				const free = index !== this.hoverIndex && index !== this.cardIndex && this.claimCallout(index, x, p.y, px, this.wasShown(el));
				this.fadeCallout(el, free ? alpha.toFixed(2) : '0', now);
				if (free) el.style.transform = `translate3d(${x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
				continue;
			}
			const a = this.adaptiveLabels
				? el.hasClass('gx-label-major')
					? 0.96
					: 0.82
				: Math.min(Math.max((far - dist) / (far - near), 0), 1);
			// near-invisible labels do not reserve space; overlapping ones yield to higher priority
			const shown = a > 0.05 && index !== this.hoverIndex && this.claim(index, p.x, p.y, px, this.wasShown(el));
			this.setOpacity(el, shown ? a.toFixed(2) : '0');
			if (shown) el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${(p.y - 14).toFixed(1)}px, 0)`;
		}
		if (this.cardIndex >= 0 && !this.mobileCard && !this.cardPos) {
			// 未手动拖动时才自动跟随节点投影
			const p = this.renderer.projectNode(this.cardIndex, w, h);
			if (!p.behind) {
				const { x, y } = placeCard({
					x: p.x,
					y: p.y,
					paneW: w,
					paneH: h,
					cardW: this.card.offsetWidth,
					cardH: this.card.offsetHeight,
					left: this.insetLeft,
					right: this.insetRight,
				});
				this.card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
			}
		}
	}

	/**
	 * Reserve a screen box for a label unless a higher-priority label already holds an overlapping one.
	 * Hysteresis: a label that is already visible only yields once the overlap exceeds a few pixels,
	 * so labels at the boundary do not flicker while the camera moves.
	 */
	private claim(index: number, x: number, y: number, px: number, wasShown: boolean): boolean {
		const box = (this.boxPool[this.boxCount] ??= { left: 0, top: 0, right: 0, bottom: 0 });
		labelBox(this.data.nodes[index]?.name ?? '', x, y, px * this.labelScale, box);
		return this.take(box, wasShown);
	}

	/** Same for a name that stands to the right of its note at the end of a thin line. */
	private claimCallout(index: number, x: number, y: number, px: number, wasShown: boolean): boolean {
		const box = (this.boxPool[this.boxCount] ??= { left: 0, top: 0, right: 0, bottom: 0 });
		const size = px * this.labelScale;
		box.left = x;
		box.right = x + CALLOUT_LINE + estimateLabelWidth(this.data.nodes[index]?.name ?? '', size);
		box.top = y - size * 0.8;
		box.bottom = y + size * 0.8;
		return this.take(box, wasShown);
	}

	private take(box: LabelBox, wasShown: boolean): boolean {
		const mx = wasShown ? LABEL_KEEP_MARGIN_X : 0;
		const my = wasShown ? LABEL_KEEP_MARGIN_Y : 0;
		for (let i = 0; i < this.boxCount; i++) {
			const o = this.boxPool[i]!;
			if (box.left + mx < o.right && box.right - mx > o.left && box.top + my < o.bottom && box.bottom - my > o.top) return false;
		}
		this.boxCount++;
		return true;
	}

	private wasShown(el: HTMLElement): boolean {
		const v = this.opacityOf.get(el);
		return v !== undefined && v !== '0';
	}

	/**
	 * Names appear and vanish with a fade, but follow the depth without one: a transition restarted on
	 * every frame would keep the whole window compositing at the display rate.
	 */
	private fadeCallout(el: HTMLElement, v: string, now: number): void {
		const old = this.opacityOf.get(el);
		if (old === v) return;
		if (v === '0' || old === undefined || old === '0') {
			el.setCssProps({ transition: '' });
			this.fadedAt.set(el, now);
		} else {
			if (now - (this.fadedAt.get(el) ?? 0) < 200) return;
			el.setCssProps({ transition: 'none' });
		}
		this.setOpacity(el, v);
	}

	private setOpacity(el: HTMLElement, v: string): void {
		if (this.opacityOf.get(el) === v) return;
		this.opacityOf.set(el, v);
		el.setCssProps({ opacity: v });
	}

	dispose(): void {
		this.root.remove();
		this.hubEls = [];
		this.labelPool = [];
		this.neighborEls = [];
		this.focusFilter = null;
	}
}

function stripMarkdown(text: string): string {
	return text
		.replace(/^---\n[\s\S]*?\n---\n?/, '') // frontmatter
		.replace(/!?\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[#*`>~_]|---/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
