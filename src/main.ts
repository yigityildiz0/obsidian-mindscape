import { Notice, Plugin, normalizePath } from 'obsidian';
import { VIEW_TYPE_MINDSCAPE } from './constants';
import type { GalaxySettings } from './settings';
import { DEFAULT_SETTINGS, mergeSettings } from './settings';
import { resolveLang, setLang, t } from './i18n';
import { GalaxySettingTab } from './settings/SettingsTab';
import { GalaxyView } from './view/GalaxyView';
import { heapUsed, sleep, writeBenchResult } from './bench/bench';

export type MindscapeEventType = 'select' | 'hover';
export type MindscapeListener = (path: string | null) => void;

/** Public API for other plugins: `app.plugins.plugins['mindscape'].api`. */
export interface MindscapeApi {
	version: 1;
	/** Screen position (px, relative to the view canvas) of a note's node, or null. */
	projectNode(path: string): { x: number; y: number; behind: boolean } | null;
	/** World position of a note's node, or null. */
	nodePosition(path: string): { x: number; y: number; z: number } | null;
	/** Listen to selection / hover changes (path or null); returns an unsubscribe function. */
	on(type: MindscapeEventType, cb: MindscapeListener): () => void;
}

/** Mindscape: a fork of Galaxy View by Rick (MIT). */
export default class MindscapePlugin extends Plugin {
	settings: GalaxySettings = DEFAULT_SETTINGS;
	private listeners: Record<MindscapeEventType, Set<MindscapeListener>> = { select: new Set(), hover: new Set() };

	readonly api: MindscapeApi = {
		version: 1,
		projectNode: (path) => this.firstController()?.projectPath(path) ?? null,
		nodePosition: (path) => this.firstController()?.positionOfPath(path) ?? null,
		on: (type, cb) => {
			const set = this.listeners[type];
			if (!set) return () => undefined;
			set.add(cb);
			return () => {
				set.delete(cb);
			};
		},
	};

	/** Called by views; one bad listener must not break the others. */
	emitNodeEvent(type: MindscapeEventType, path: string | null): void {
		for (const cb of this.listeners[type]) {
			try {
				cb(path);
			} catch (err) {
				console.error('Mindscape: api listener failed', err);
			}
		}
	}

	private firstController(): import('./view/GraphController').GraphController | null {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDSCAPE)) {
			if (leaf.view instanceof GalaxyView && leaf.view.controller) return leaf.view.controller;
		}
		return null;
	}

	/** Path of the Galaxy View plugin's settings (keys are compatible). */
	get galaxyDataPath(): string {
		return normalizePath(`${this.app.vault.configDir}/plugins/galaxy-view/data.json`);
	}

	async hasGalaxyData(): Promise<boolean> {
		try {
			return await this.app.vault.adapter.exists(this.galaxyDataPath);
		} catch {
			return false;
		}
	}

	/** Read Galaxy View's data.json and merge it into our settings. The old file is never touched. */
	async importGalaxySettings(): Promise<boolean> {
		try {
			const raw = await this.app.vault.adapter.read(this.galaxyDataPath);
			const merged = mergeSettings(JSON.parse(raw) as unknown);
			merged.galaxyImportOffered = true;
			Object.assign(this.settings, merged);
			setLang(resolveLang(this.settings.language));
			await this.saveSettings();
			for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDSCAPE)) {
				if (!(leaf.view instanceof GalaxyView)) continue;
				leaf.view.controller?.reloadSettings();
			}
			new Notice(t('notice.import.done'));
			return true;
		} catch (err) {
			console.error('Mindscape: Galaxy View settings import failed', err);
			new Notice(t('notice.import.fail'));
			return false;
		}
	}

	/** First run with no saved data: offer a one-time import if Galaxy View settings exist. */
	private async offerGalaxyImport(hadData: boolean): Promise<void> {
		if (hadData || this.settings.galaxyImportOffered || !(await this.hasGalaxyData())) return;
		this.settings.galaxyImportOffered = true;
		await this.saveSettings();
		const notice = new Notice(
			createFragment((frag) => {
				frag.createDiv({ text: t('notice.import.offer') });
				const btn = frag.createEl('button', { cls: 'mod-cta ms-notice-btn', text: t('notice.import.cta') });
				btn.addEventListener('click', () => {
					notice.hide();
					void this.importGalaxySettings();
				});
			}),
			0,
		);
	}

	async onload(): Promise<void> {
		const saved: unknown = await this.loadData();
		this.settings = mergeSettings(saved);
		setLang(resolveLang(this.settings.language)); // 命令名/ribbon 需要在注册前定语言
		this.registerView(VIEW_TYPE_MINDSCAPE, (leaf) => new GalaxyView(leaf, this));
		this.addSettingTab(new GalaxySettingTab(this.app, this));
		this.app.workspace.onLayoutReady(() => void this.offerGalaxyImport(saved !== null && saved !== undefined));

		this.addRibbonIcon('brain', t('cmd.open'), () => {
			void this.activateView();
		});

		this.addCommand({
			id: 'open',
			name: t('cmd.open'),
			callback: () => void this.activateView(),
		});

		this.addCommand({
			id: 'search',
			name: t('cmd.search'),
			callback: () => {
				void this.withController((c) => c.openSearch());
			},
		});

		this.addCommand({
			id: 'tour',
			name: t('cmd.tour'),
			callback: () => {
				void this.withController((c) => c.toggleTour());
			},
		});

		this.addCommand({
			id: 'show-active-note',
			name: t('cmd.locate'),
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file) return false;
				if (!checking) {
					void this.withController((c) => {
						if (!c.showNote(file.path)) new Notice(t('notice.notInGraph'));
					});
				}
				return true;
			},
		});

		const quick: [string, Parameters<typeof t>[0], (c: import('./view/GraphController').GraphController) => void][] = [
			['replay-opening', 'nav.replay', (c) => c.playRevealManually()],
			['toggle-motion', 'cmd.motion', (c) => c.toggleMotion()],
			['next-look', 'cmd.nextLook', (c) => c.nextLook()],
			['brighter', 'cmd.brighter', (c) => c.stepBrightness(1)],
			['darker', 'cmd.darker', (c) => c.stepBrightness(-1)],
		];
		for (const [id, name, run] of quick) this.addCommand({ id, name: t(name), callback: () => void this.withController(run) });

		if (!__GALAXY_DEV__) return; // 以下为开发期基准命令，商店构建剔除

		this.addCommand({
			id: 'bench-suite',
			name: '基准：环绕、冷布局、含未解析',
			callback: () => void this.runBenchSuite(),
		});

		this.addCommand({
			id: 'bench-leak',
			name: '基准：泄漏检测（反复开关视图）',
			callback: () => void this.runLeakCanary(),
		});
	}

	/** Obsidian Sync wrote another device's settings: take them over instead of overwriting them with the next save. */
	async onExternalSettingsChange(): Promise<void> {
		Object.assign(this.settings, mergeSettings(await this.loadData()));
		setLang(resolveLang(this.settings.language));
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDSCAPE)) {
			if (leaf.view instanceof GalaxyView) leaf.view.controller?.reloadSettings();
		}
	}

	/** Open the view and act once the graph is there: a command on a cold start must not run on an empty scene. */
	private async withController(fn: (c: import('./view/GraphController').GraphController) => void): Promise<void> {
		const view = await this.activateView();
		const controller = await view?.whenReady();
		if (controller) fn(controller);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	async activateView(): Promise<GalaxyView | null> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_MINDSCAPE)[0] ?? null;
		if (!leaf) {
			leaf = workspace.getLeaf(true);
			await leaf.setViewState({ type: VIEW_TYPE_MINDSCAPE, active: true });
		}
		if (leaf.isDeferred) await leaf.loadIfDeferred();
		await workspace.revealLeaf(leaf);
		return leaf.view instanceof GalaxyView ? leaf.view : null;
	}

	private async runBenchSuite(): Promise<void> {
		const view = await this.activateView();
		if (!view) {
			new Notice(t('notice.openFail'));
			return;
		}
		// 等控制器完成异步启动
		for (let i = 0; i < 100 && !view.controller; i++) await sleep(100);
		const c = view.controller;
		if (!c) {
			new Notice(t('notice.initTimeout'));
			return;
		}
		await c.runScenario('S1');
		await c.runScenario('S2');
		await c.runScenario('S3');
		new Notice('基准完成，结果在 _galaxy_bench/ 目录');
	}

	/** S4：开关视图×10，看堆增量与 WebGL 上下文告警（后者看控制台） */
	private async runLeakCanary(): Promise<void> {
		this.app.workspace.detachLeavesOfType(VIEW_TYPE_MINDSCAPE);
		await sleep(500);
		const before = heapUsed();
		let counts = { nodes: 0, links: 0 };
		const cycles = 10;
		for (let i = 0; i < cycles; i++) {
			const view = await this.activateView();
			await sleep(2000);
			if (view) counts = view.counts;
			this.app.workspace.detachLeavesOfType(VIEW_TYPE_MINDSCAPE);
			await sleep(400);
			new Notice(`S4：${i + 1}/${cycles}`);
		}
		// 布局 tick 产生大量短命垃圾（d3 每 tick 重建八叉树），忙循环期间整堆回收
		// 不一定跑——等空闲回收收尾后再读数，否则把回收滞后误判成泄漏（2026-06-12 实测）
		new Notice('基准：等待内存回收…');
		await sleep(20_000);
		const after = heapUsed();
		const result = {
			scenario: 'S4',
			timestamp: new Date().toISOString(),
			nodes: counts.nodes,
			links: counts.links,
			bloom: true,
			renderer: 'aggregate',
			cycles,
			heapBeforeMB: before / 1048576,
			heapAfterMB: after / 1048576,
			heapDeltaMB: (after - before) / 1048576,
			note: 'WebGL context 告警需看开发者控制台；真泄漏判据=连续两轮 before 持续抬升',
		};
		await writeBenchResult(this.app, result);
		new Notice(`S4 完成：堆增量 ${result.heapDeltaMB.toFixed(1)} MB（通过线 <20MB）`);
	}
}
