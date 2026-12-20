import { ItemView, WorkspaceLeaf } from 'obsidian';
import type { Events } from 'obsidian';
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
		if (this.controller) return;
		const { clientWidth: w, clientHeight: h } = this.contentEl;
		if (w < 10 || h < 10) return;
		const controller = new GraphController(this.app, this.contentEl, this.host.settings, () => void this.host.saveSettings());
		controller.onContextLost = () => this.rebuild();
		controller.onNodeEvent = (type, path) => this.host.emitNodeEvent(type, path);
		this.controller = controller;
		this.addChild(controller.store); // Component 生命周期：registerEvent 自动清理
		void controller.start();
	}

	/** WebGL 上下文丢失后的整体重建 */
	private rebuild(): void {
		this.controller?.dispose();
		this.controller = null;
		this.contentEl.empty();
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
					this.releaseNative = api.claimNative(VIEW_TYPE_MINDSCAPE);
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
		this.controller?.dispose();
		this.controller = null;
		this.contentEl.empty();
	}
}
