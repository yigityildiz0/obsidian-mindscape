import { Color } from 'three';
import { hash32 } from '../data/seed';
import type { GraphNode } from '../types';
import type { ColorGroup } from '../settings/graphJsonImport';
import { primaryTag } from '../data/tagLens';

export type NodeColorFn = (node: GraphNode) => Color;

interface ColorTerm {
	negated: boolean;
	kind: 'path' | 'file' | 'tag' | 'any';
	value: string; // 已去引号、转小写
}

/**
 * Query expression: an OR of AND-groups; parentheses nest, `-( … )` negates a group.
 * A plain term list (`path:a tag:x`) is a single AND-group, which keeps the upstream semantics.
 */
type ColorExpr =
	| { op: 'or' | 'and'; items: ColorExpr[] }
	| { op: 'not'; item: ColorExpr }
	| { op: 'term'; term: ColorTerm };

interface ParsedColorGroup {
	expr: ColorExpr;
	color: Color;
}

function unquote(s: string): string {
	const t = s.trim();
	if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
		return t.slice(1, -1);
	}
	return t;
}

/** Split on whitespace outside quotes; `(`, `-(` and `)` become their own tokens. */
function tokenize(raw: string): string[] {
	const tokens: string[] = [];
	let cur = '';
	let quote: '"' | "'" | null = null;
	const flush = () => {
		if (cur) tokens.push(cur);
		cur = '';
	};
	for (let i = 0; i < raw.length; i++) {
		const ch = raw[i]!;
		if (quote) {
			cur += ch;
			if (ch === quote) quote = null;
		} else if (ch === '"' || ch === "'") {
			quote = ch;
			cur += ch;
		} else if (ch === '(') {
			if (cur === '-') {
				cur = '';
				tokens.push('-(');
			} else {
				flush();
				tokens.push('(');
			}
		} else if (ch === ')') {
			flush();
			tokens.push(')');
		} else if (/\s/.test(ch)) {
			flush();
		} else {
			cur += ch;
		}
	}
	flush();
	return tokens;
}

/** One search term (path:/file:/tag:/#tag/bare word, optional leading `-`); null when empty. */
function parseTerm(tok: string): ColorTerm | null {
	const negated = tok.startsWith('-') && tok.length > 1;
	const body = unquote(negated ? tok.slice(1) : tok).trim();
	if (!body) return null;
	const lower = body.toLowerCase();
	if (lower.startsWith('path:')) {
		const val = unquote(body.slice(5)).trim().replace(/^\/+/, '').toLowerCase();
		return val ? { negated, kind: 'path', value: val } : null;
	}
	if (lower.startsWith('file:')) {
		const val = unquote(body.slice(5)).trim().toLowerCase();
		return val ? { negated, kind: 'file', value: val } : null;
	}
	if (lower.startsWith('tag:')) {
		const rawTag = unquote(body.slice(4)).trim().toLowerCase();
		const val = rawTag.startsWith('#') ? rawTag : `#${rawTag}`;
		return val.length > 1 ? { negated, kind: 'tag', value: val } : null;
	}
	if (body.startsWith('#') && body.length > 1) return { negated, kind: 'tag', value: body.toLowerCase() };
	return { negated, kind: 'any', value: lower };
}

/**
 * Parse an Obsidian graph color-group query (issue #23 + Mindscape):
 * quoted paths with spaces, case-insensitive, file:, tag:/#tag, `-` negation, implicit AND,
 * top-level `OR` (uppercase, as in Obsidian search) and parenthesised groups.
 */
function parseColorQuery(raw: string): ColorExpr {
	const tokens = tokenize(raw);
	let pos = 0;
	const parseOr = (): ColorExpr => {
		const items = [parseAnd()];
		while (tokens[pos] === 'OR') {
			pos++;
			items.push(parseAnd());
		}
		return items.length === 1 ? items[0]! : { op: 'or', items };
	};
	const parseAnd = (): ColorExpr => {
		const items: ColorExpr[] = [];
		while (pos < tokens.length && tokens[pos] !== 'OR' && tokens[pos] !== ')') {
			const tok = tokens[pos++]!;
			if (tok === '(' || tok === '-(') {
				const inner = parseOr();
				if (tokens[pos] === ')') pos++;
				items.push(tok === '-(' ? { op: 'not', item: inner } : inner);
			} else {
				const term = parseTerm(tok);
				if (term) items.push({ op: 'term', term });
			}
		}
		return items.length === 1 ? items[0]! : { op: 'and', items };
	};
	const parts: ColorExpr[] = [];
	while (pos < tokens.length) {
		parts.push(parseOr());
		if (tokens[pos] === ')') pos++; // stray closing paren: skip it and keep ANDing
	}
	return parts.length === 1 ? parts[0]! : { op: 'and', items: parts };
}

/** Every term in an expression (for tag detection). */
function termsOf(expr: ColorExpr, out: ColorTerm[] = []): ColorTerm[] {
	if (expr.op === 'term') out.push(expr.term);
	else if (expr.op === 'not') termsOf(expr.item, out);
	else for (const e of expr.items) termsOf(e, out);
	return out;
}

/** The single term an expression reduces to, or null when it has structure (OR, groups, several terms). */
function singleTerm(expr: ColorExpr): ColorTerm | null {
	return expr.op === 'term' ? expr.term : null;
}

function matchesTerm(node: GraphNode, term: ColorTerm): boolean {
	let hit = false;
	if (term.kind === 'path') {
		hit = node.id.toLowerCase().includes(term.value);
	} else if (term.kind === 'file') {
		const id = node.id.toLowerCase();
		const slash = id.lastIndexOf('/');
		const basename = slash >= 0 ? id.slice(slash + 1) : id;
		hit = node.name.toLowerCase().includes(term.value) || basename.includes(term.value);
	} else if (term.kind === 'tag') {
		hit = node.tags.some((tg) => {
			const low = tg.toLowerCase();
			return low === term.value || low.startsWith(`${term.value}/`);
		});
	} else {
		hit = node.id.toLowerCase().includes(term.value) || node.name.toLowerCase().includes(term.value);
	}
	return term.negated ? !hit : hit;
}

function matchesExpr(node: GraphNode, expr: ColorExpr): boolean {
	switch (expr.op) {
		case 'term':
			return matchesTerm(node, expr.term);
		case 'not':
			return !matchesExpr(node, expr.item);
		case 'and':
			return expr.items.length > 0 && expr.items.every((e) => matchesExpr(node, e));
		case 'or':
			return expr.items.some((e) => matchesExpr(node, e));
	}
}

function matchesGroup(node: GraphNode, group: ParsedColorGroup): boolean {
	return matchesExpr(node, group.expr);
}

const parsedExprCache = new Map<string, ColorExpr>();
const PARSED_CACHE_MAX = 2048;

function getParsedColorQuery(raw: string): ColorExpr {
	let expr = parsedExprCache.get(raw);
	if (expr) return expr;
	expr = parseColorQuery(raw);
	if (parsedExprCache.size >= PARSED_CACHE_MAX) parsedExprCache.clear();
	parsedExprCache.set(raw, expr);
	return expr;
}

/** 判断颜色组里是否含 tag:/# 规则（用于按需读取标签元数据，无规则时保持零标签读取成本） */
export function colorGroupsNeedTags(groups: readonly ColorGroup[]): boolean {
	return groups.some((g) => termsOf(getParsedColorQuery(g.query)).some((t) => t.kind === 'tag'));
}

/**
 * 用户的 2D 图谱配色 → 节点调色函数。
 * 语义对齐自带图谱：自上而下首个命中生效，大小写不敏感，支持 path:"带空格目录" / file: / tag: / -取反 / OR / (分组)；无命中走回退调色板。
 * Fast path: exact `path:"..."` entries are indexed into a Map so large per-note colorGroup lists
 * (e.g. 300+ notes) resolve in O(1) while strictly preserving top-to-bottom rule precedence.
 */
export function makeNodeColorFn(groups: ColorGroup[]): NodeColorFn {
	const parsed: ParsedColorGroup[] = [];
	const exactPath = new Map<string, { idx: number; color: Color }>();
	const fallbackRules: { idx: number; group: ParsedColorGroup }[] = [];
	for (let i = 0; i < groups.length; i++) {
		const g = groups[i]!;
		const expr = getParsedColorQuery(g.query);
		const color = new Color(g.color);
		const pg: ParsedColorGroup = { expr, color };
		parsed.push(pg);
		const st = singleTerm(expr);
		if (st && !st.negated && st.kind === 'path' && !st.value.endsWith('/') && st.value.includes('.')) {
			if (!exactPath.has(st.value)) exactPath.set(st.value, { idx: i, color });
			continue;
		}
		fallbackRules.push({ idx: i, group: pg });
	}
	const useFastPath = exactPath.size > 0;
	const firstFallbackIdx = fallbackRules[0]?.idx ?? Infinity;
	return (node) => {
		if (node.tag) return TAG;
		if (node.unresolved) return UNRESOLVED;
		if (useFastPath) {
			const low = node.id.toLowerCase();
			const exact = exactPath.get(low);
			if (exact && exact.idx < firstFallbackIdx) return exact.color;
			if (fallbackRules.length === 0) {
				return exact ? exact.color : folderColor(node.folderTop, false);
			}
			const limit = exact ? exact.idx : Infinity;
			for (let i = 0; i < fallbackRules.length; i++) {
				const r = fallbackRules[i]!;
				if (r.idx >= limit) break;
				if (matchesGroup(node, r.group)) return r.group.color;
			}
			return exact ? exact.color : folderColor(node.folderTop, false);
		}
		for (let i = 0; i < parsed.length; i++) {
			const g = parsed[i]!;
			if (matchesGroup(node, g)) return g.color;
		}
		return folderColor(node.folderTop, false);
	};
}

export const fallbackColorFn: NodeColorFn = (node) =>
	node.tag ? TAG : folderColor(node.folderTop, node.unresolved);

const tagColorCache = new Map<string, Color>();

/**
 * 标签颜色只覆盖有主标签的笔记与 hub；无标签/未解析节点回落既有文件夹或导入配色。
 * hash 直接映射 360 色相，新增标签不会让已有标签因排名改变颜色。
 */
export function makeTagColorFn(base: NodeColorFn): NodeColorFn {
	return (node) => {
		if (node.unresolved) return base(node);
		const tag = primaryTag(node);
		if (!tag) return base(node);
		let color = tagColorCache.get(tag);
		if (!color) {
			color = new Color().setHSL((hash32(tag) % 360) / 360, 0.68, 0.6);
			tagColorCache.set(tag, color);
		}
		return color;
	};
}

// Obsidian 标准色族 hsl(h, 60%, 60%) 的色相轮（与 Rick 的 9 组配色同族）；
// 有 colorGroups 时那套优先，本表是无配置文件夹的回退
const HUES = [0, 40, 80, 120, 160, 200, 240, 280, 320];

const NEUTRAL = new Color('#9aa4b2'); // 未分组
const UNRESOLVED = new Color('#7a8499'); // 幽灵
const TAG = new Color('#d8a94b'); // 标签节点：暖琥珀，与文件夹色相/未解析灰区分，读作「元/结构」

const cache = new Map<string, Color>();

/**
 * 按笔记数排名给回退色相，替代原来的 `HUES[hash32(folder) % 9]`。
 *
 * 原实现的缺陷（实测 Rick 的库）：14 个顶层文件夹撞 9 个色相槽，且 hash 是乱序的 →
 * 99Archive(545 篇) / 90故纸堆(86) / Readwise(68) 拿到**同一个蓝**，共 1184 篇＝全库 37%
 * 落在读不出区别的颜色上。0.5.0 把配色图例做进面板后，这个缺陷会被直接摆到用户眼前。
 *
 * 修法两点：① 按笔记数降序发色相，大文件夹优先拿到不撞的；② **只发给真正要回退的文件夹**——
 * 已被 colorGroups 覆盖的不占槽位（Rick 的 9 个导入组占 9 个文件夹，剩 5 个正好各拿一个独立色相）。
 * 超过 9 个待发文件夹时仍会回收色相（色轮就这么大），但撞的是最小的那几个，不再是最大的。
 *
 * @param foldersByCount 顶层文件夹，**按笔记数降序**（见 noteFilter.folderStats）
 * @param covered 该文件夹是否已被 colorGroups 覆盖（覆盖的不占色相槽）
 */
export function assignFolderHues(foldersByCount: readonly string[], covered: (folder: string) => boolean): void {
	cache.clear();
	let i = 0;
	for (const f of foldersByCount) {
		if (f === '' || covered(f)) continue;
		const hue = HUES[i % HUES.length] ?? 0;
		cache.set(f, new Color().setHSL(hue / 360, 0.6, 0.6));
		i++;
	}
}

/** 判断顶层文件夹是否已被某个配色组整组吃掉（语义对齐 makeNodeColorFn；tag:/file:/取反只覆盖局部，不占文件夹色槽） */
export function folderCoveredByGroups(folder: string, groups: readonly ColorGroup[]): boolean {
	if (!folder) return false;
	const folderPrefix = `${folder.toLowerCase()}/`;
	return groups.some((g) => {
		const term = singleTerm(getParsedColorQuery(g.query));
		if (!term) return false;
		if (term.negated || (term.kind !== 'path' && term.kind !== 'any')) return false;
		return folderPrefix.includes(term.value);
	});
}

export function folderColor(folderTop: string, unresolved: boolean): Color {
	if (unresolved) return UNRESOLVED;
	if (folderTop === '') return NEUTRAL;
	let c = cache.get(folderTop);
	if (!c) {
		// assignFolderHues 之后新出现的文件夹（重建之间新建的）：回落 hash，下次重建即归位
		const hue = HUES[hash32(folderTop) % HUES.length] ?? 0;
		c = new Color().setHSL(hue / 360, 0.6, 0.6);
		cache.set(folderTop, c);
	}
	return c;
}

/** 链接色：端点色 50/50 混合 → 去饱和 60% + 压亮度（NASA 细灰线，辉光由 bloom 给） */
export function linkColor(a: Color, b: Color): Color {
	const c = a.clone().lerp(b, 0.5);
	const hsl = { h: 0, s: 0, l: 0 };
	c.getHSL(hsl);
	c.setHSL(hsl.h, hsl.s * 0.4, Math.min(hsl.l, 0.35));
	return c;
}
