import { ItemView, WorkspaceLeaf } from 'obsidian';
import type { Events } from 'obsidian';
import { t } from '../i18n';
import { VIEW_TYPE_MINDSCAPE } from '../constants';
import type { SettingsHost } from '../settings';
import { GraphController } from './GraphController';
import type { AgentPulseApi } from '../integrations/agentPulse';
import { AGENT_PULSE_EVENT, getAgentPulseApi } from '../integrations/agentPulse';

/** What the view needs from the plugin: settings plus the public API event sink. */
export interface MindscapeHost extends SettingsHost {
	emitNodeEvent(type: 'select' | 'hover', path: string | null): void;
}

export class GalaxyView extends ItemView {
	navigation = true;
	controller: GraphController | null = null;
	private failed = false;
	private ready: GraphController | null = null;
	private waiting: ((c: GraphController | null) => void)[] = [];
	private pulseApi: AgentPulseApi | null = null;
	private releaseNative: (() => void) | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private host: MindscapeHost,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_MINDSCAPE;
	}

	getDisplayText(): string {
		return 'Mindscape';
	}

	getIcon(): string {
		return 'brain';
	}

	get counts(): { nodes: number; links: number } {
		return this.controller?.counts ?? { nodes: 0, links: 0 };
	}

	async onOpen(): Promise<void> {
		this.contentEl.empty();
		this.contentEl.addClass('galaxy-view-content');
		this.registerEvent(this.app.workspace.on('css-change', () => this.controller?.onCssChange()));
		// Agent Pulse: claim native rendering now and lazily on each event (plugin load order varies).
		this.claimAgentPulse();
		this.registerEvent(
			(this.app.workspace as Events).on(AGENT_PULSE_EVENT, (ev: unknown) => {
				const api = this.claimAgentPulse();
				this.controller?.onAgentPulse(ev, api);
			}),
		);
		this.registerEvent(
			this.app.workspace.on('file-open', (file) => {
				if (file) this.controller?.followNote(file.path);
			}),
		);
		// WebGL 初始化推迟到首个非零尺寸（deferred/恢复布局下 onOpen 时可能 0×0）
		this.tryInit();
	}

	onResize(): void {
		if (!this.controller) {
			this.tryInit();
			return;
		}
		this.controller.resize();
	}

	private tryInit(): void {
		if (this.controller || this.failed) return;
		const { clientWidth: w, clientHeight: h } = this.contentEl;
		if (w < 10 || h < 10) return;
		const controller = new GraphController(this.app, this.contentEl, this.host.settings, () => void this.host.saveSettings());
		controller.onContextLost = () => this.rebuild();
		controller.onNodeEvent = (type, path) => this.host.emitNodeEvent(type, path);
		this.controller = controller;
		this.addChild(controller.store); // Component 生命周期：registerEvent 自动清理
		controller.start().then(() => {
			if (this.controller === controller) this.settle(controller);
		}).catch((err: unknown) => {
			console.error('Mindscape: the 3D view could not start', err);
			if (this.controller === controller) this.showStartError();
		});
	}

	/** The running controller once the graph is on screen; null when the view closed or could not start. */
	whenReady(): Promise<GraphController | null> {
		if (this.ready || this.failed) return Promise.resolve(this.ready);
		return new Promise((resolve) => this.waiting.push(resolve));
	}

	private settle(controller: GraphController | null): void {
		this.ready = controller;
		for (const resolve of this.waiting.splice(0)) resolve(controller);
	}

	/** No WebGL (disabled GPU, too many contexts) must not end in a blank tab. */
	private showStartError(): void {
		this.teardown();
		const box = this.contentEl.createDiv({ cls: 'gx-empty is-error', attr: { role: 'alert' } });
		box.createDiv({ cls: 'gx-empty-title', text: t('mask.startFailed') });
		box.createDiv({ cls: 'gx-empty-text', text: t('mask.startFailedText') });
		box.createEl('button', { cls: 'gx-mask-btn', text: t('mask.retry') }).addEventListener('click', () => this.rebuild());
		this.failed = true; // a resize must not retry in a loop
		this.settle(null);
	}

	/** removeChild also unloads the store; a plain dispose would keep every old graph alive with the view. */
	private teardown(): void {
		const old = this.controller;
		this.controller = null;
		this.ready = null;
		if (old) {
			old.dispose();
			this.removeChild(old.store);
		}
		this.contentEl.empty();
	}

	/** WebGL 上下文丢失后的整体重建 */
	private rebuild(): void {
		this.failed = false;
		this.teardown();
		this.tryInit();
	}

	/** Claim (or re-claim after an Agent Pulse reload) native pulse rendering for this view type. */
	private claimAgentPulse(): AgentPulseApi | null {
		const api = getAgentPulseApi(this.app);
		if (api !== this.pulseApi) {
			this.releaseAgentPulse();
			this.pulseApi = api;
			if (api) {
				try {
					this.releaseNative = api.claimNative(VIEW_TYPE_MINDSCAPE, { look: () => this.controller?.lookId() ?? '' });
				} catch (err) {
					console.error('Mindscape: Agent Pulse claimNative failed', err);
				}
			}
		}
		return api;
	}

	private releaseAgentPulse(): void {
		try {
			this.releaseNative?.();
		} catch {
			// the Agent Pulse instance may already be unloaded
		}
		this.releaseNative = null;
		this.pulseApi = null;
	}

	async onClose(): Promise<void> {
		this.releaseAgentPulse();
		this.teardown();
		this.settle(null);
	}
}
