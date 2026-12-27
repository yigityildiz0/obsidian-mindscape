import { describe, expect, it } from 'vitest';
import {
	colorGroupsNeedTags,
	makeNodeColorFn,
	makeTagColorFn,
	NEUTRAL,
	type NodeColorFn,
} from '../src/render/palette';
import { Color } from 'three';
import type { GraphNode } from '../src/types';

const plain: NodeColorFn = () => NEUTRAL;

describe('makeTagColorFn', () => {
	const note = (id: string, tags: string[]): GraphNode => ({
		id,
		name: id,
		folderTop: 'Folder',
		degree: 0,
		inDegree: 0,
		outDegree: 0,
		fileSize: 0,
		tags,
		unresolved: false,
		tag: false,
	});

	it('按第一个标签稳定着色；同标签同色，不同标签不同色', () => {
		const color = makeTagColorFn(plain);
		expect(color(note('a.md', ['#shared', '#other'])).getHex()).toBe(color(note('b.md', ['#shared'])).getHex());
		expect(color(note('a.md', ['#shared'])).getHex()).not.toBe(color(note('c.md', ['#different'])).getHex());
	});

	it('无标签笔记回落既有文件夹配色', () => {
		const node = note('plain.md', []);
		expect(makeTagColorFn(plain)(node).getHex()).toBe(plain(node).getHex());
	});
});

describe('makeNodeColorFn (#23 2D 图谱配色导入修复)', () => {
	const mk = (id: string, name: string, folderTop: string, tags: string[] = []): GraphNode => ({
		id,
		name,
		folderTop,
		degree: 1,
		inDegree: 1,
		outDegree: 0,
		fileSize: 100,
		tags,
		unresolved: false,
		tag: false,
	});

	it('支持带引号的含空格路径 path:"Daily Notes" 与大小写不敏感匹配', () => {
		const groups = [
			{ query: 'path:"Daily Notes"', color: '#ff5500' },
			{ query: 'path:projects/active', color: '#00cc88' },
		];
		const fn = makeNodeColorFn(groups);
		expect(`#${fn(mk('Daily Notes/2026-12-09.md', '2026-12-09', 'Daily Notes')).getHexString()}`).toBe('#ff5500');
		expect(`#${fn(mk('Projects/Active/Spec.md', 'Spec', 'Projects')).getHexString()}`).toBe('#00cc88');
	});

	it('支持 tag:/#tag（含子标签）、file: 与 -取反复合查询', () => {
		const groups = [
			{ query: 'tag:#work', color: '#3366ff' },
			{ query: 'file:"Index"', color: '#ffcc00' },
			{ query: 'path:Notes -file:Draft', color: '#aa44ff' },
		];
		const fn = makeNodeColorFn(groups);
		expect(`#${fn(mk('Other/Task.md', 'Task', 'Other', ['#work/q4'])).getHexString()}`).toBe('#3366ff');
		expect(`#${fn(mk('Other/Index.md', 'Index', 'Other')).getHexString()}`).toBe('#ffcc00');
		expect(`#${fn(mk('Notes/Final.md', 'Final', 'Notes')).getHexString()}`).toBe('#aa44ff');
		expect(`#${fn(mk('Notes/Draft.md', 'Draft', 'Notes')).getHexString()}`).not.toBe('#aa44ff');
		expect(colorGroupsNeedTags(groups)).toBe(true);
		expect(colorGroupsNeedTags([{ query: 'path:"Daily Notes"', color: '#ff5500' }])).toBe(false);
	});
});

describe('notes outside every group', () => {
	it('get the colour of their topic', () => {
		const own = new Color('#123456');
		const fn = makeNodeColorFn([{ query: 'path:A', color: '#ff0000' }], () => own);
		const node = (id: string): GraphNode => ({ id, name: id, folderTop: id[0]!, degree: 0, inDegree: 0, outDegree: 0, fileSize: 0, tags: [], unresolved: false, tag: false });
		expect(fn(node('B/x.md'))).toBe(own);
		expect(fn(node('A/x.md')).getHexString()).toBe('ff0000');
	});
});

describe('makeNodeColorFn: OR and parenthesised groups (Mindscape)', () => {
	const mk = (id: string, tags: string[] = []): GraphNode => ({
		id,
		name: id.split('/').pop()!.replace(/\.md$/, ''),
		folderTop: id.includes('/') ? id.split('/')[0]! : '',
		degree: 1,
		inDegree: 1,
		outDegree: 0,
		fileSize: 100,
		tags,
		unresolved: false,
		tag: false,
	});
	const hexOf = (fn: ReturnType<typeof makeNodeColorFn>, n: GraphNode) => `#${fn(n).getHexString()}`;

	it('top-level OR: path:"a" OR path:"b" matches either folder', () => {
		const fn = makeNodeColorFn([{ query: 'path:"Alpha" OR path:"Beta Notes"', color: '#ff0000' }]);
		expect(hexOf(fn, mk('Alpha/x.md'))).toBe('#ff0000');
		expect(hexOf(fn, mk('Beta Notes/y.md'))).toBe('#ff0000');
		expect(hexOf(fn, mk('Gamma/z.md'))).not.toBe('#ff0000');
	});

	it('OR is an operator, not a bare word "or" (upstream bug)', () => {
		const fn = makeNodeColorFn([{ query: 'path:Alpha OR path:Beta', color: '#ff0000' }]);
		// a note whose name contains "or" but lives elsewhere must not match
		expect(hexOf(fn, mk('Other/Doctor.md'))).not.toBe('#ff0000');
	});

	it('OR of AND groups: (path:a tag:x) OR path:b', () => {
		const fn = makeNodeColorFn([{ query: '(path:Alpha tag:#work) OR path:Beta', color: '#00ff00' }]);
		expect(hexOf(fn, mk('Alpha/x.md', ['#work']))).toBe('#00ff00');
		expect(hexOf(fn, mk('Alpha/x.md', ['#home']))).not.toBe('#00ff00');
		expect(hexOf(fn, mk('Beta/y.md'))).toBe('#00ff00');
	});

	it('implicit AND binds tighter than OR, and -( … ) negates a group', () => {
		const fn = makeNodeColorFn([
			{ query: 'path:Alpha -(tag:#draft OR tag:#old)', color: '#0000ff' },
			{ query: 'tag:#a tag:#b OR tag:#c', color: '#ffff00' },
		]);
		expect(hexOf(fn, mk('Alpha/x.md'))).toBe('#0000ff');
		expect(hexOf(fn, mk('Alpha/x.md', ['#old']))).not.toBe('#0000ff');
		expect(hexOf(fn, mk('Other/q.md', ['#a', '#b']))).toBe('#ffff00');
		expect(hexOf(fn, mk('Other/q.md', ['#a']))).not.toBe('#ffff00');
		expect(hexOf(fn, mk('Other/q.md', ['#c']))).toBe('#ffff00');
	});

	it('keeps first-matching-group semantics', () => {
		const fn = makeNodeColorFn([
			{ query: 'path:Alpha OR path:Beta', color: '#111111' },
			{ query: 'path:Beta', color: '#222222' },
		]);
		expect(hexOf(fn, mk('Beta/y.md'))).toBe('#111111');
	});

	it('quoted parentheses stay part of the value; unbalanced parens do not throw', () => {
		const fn = makeNodeColorFn([
			{ query: 'path:"Work (2026)"', color: '#123456' },
			{ query: '(path:Gamma', color: '#654321' },
			{ query: 'path:Delta)', color: '#abcdef' },
		]);
		expect(hexOf(fn, mk('Work (2026)/x.md'))).toBe('#123456');
		expect(hexOf(fn, mk('Gamma/x.md'))).toBe('#654321');
		expect(hexOf(fn, mk('Delta/x.md'))).toBe('#abcdef');
	});

	it('tag detection understands the new syntax', () => {
		expect(colorGroupsNeedTags([{ query: 'path:a OR (tag:#x path:b)', color: '#000000' }])).toBe(true);
		expect(colorGroupsNeedTags([{ query: 'path:a OR path:b', color: '#000000' }])).toBe(false);
	});
});
