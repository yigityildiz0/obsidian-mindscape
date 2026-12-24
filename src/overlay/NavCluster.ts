import { setIcon } from 'obsidian';
import { t } from '../i18n';
import type { ControlScheme } from '../interactions/controlScheme';

type HelpKey = Parameters<typeof t>[0];

/** Cheat-sheet lines for a control scheme (shared by the nav cluster card and the panel help). */
export function helpLines(scheme: ControlScheme): HelpKey[] {
	const mouse: HelpKey[] =
		scheme === 'graph'
			? ['help.graph.pan', 'help.graph.orbit', 'help.zoom', 'help.graph.touch']
			: ['help.orbit.orbit', 'help.orbit.pan', 'help.zoom', 'help.orbit.touch'];
	return [...mouse, 'help.keysNav', 'help.wasd', 'help.select', 'help.keys', 'help.open'];
}

export function firstRunHint(scheme: ControlScheme): string {
	return t(scheme === 'graph' ? 'hint.graph' : 'hint.orbit');
}

export interface NavClusterCallbacks {
	onZoomIn(): void;
	onZoomOut(): void;
	onHome(): void;
	onFullscreen?(): void;
	/** The first-run card was dismissed (persist hintsSeen). */
	/** The cluster changed its size. */
	onLayout: () => void;
	onHintSeen(): void;
}

/**
 * Bottom-right navigation cluster: zoom in, zoom out, reset view, help.
 * Help toggles a compact cheat-sheet card for the active scheme; on first run the card opens
 * with a one-line hint. Bottom-center stays free for Agent Pulse captions.
 */
export class NavCluster {
	private root: HTMLElement;
	private card: HTMLElement | null = null;
	private helpBtn: HTMLButtonElement;
	private fsBtn: HTMLButtonElement | null = null;
	private onFsChange: (() => void) | null = null;

	constructor(
		parent: HTMLElement,
		private getScheme: () => ControlScheme,
		private cb: NavClusterCallbacks,
		firstRun: boolean,
	) {
		this.root = parent.createDiv({ cls: 'ms-nav' });
		const col = this.root.createDiv({ cls: 'ms-nav-buttons' });
		this.button(col, 'zoom-in', t('nav.zoomIn'), () => cb.onZoomIn());
		this.button(col, 'zoom-out', t('nav.zoomOut'), () => cb.onZoomOut());
		this.button(col, 'house', t('nav.home'), () => cb.onHome());
		if (cb.onFullscreen) {
			const doc = parent.ownerDocument;
			this.fsBtn = this.button(col, 'maximize-2', t('nav.fullscreen'), () => cb.onFullscreen?.());
			const syncFs = () => {
				if (!this.fsBtn) return;
				const active = doc.fullscreenElement === parent;
				setIcon(this.fsBtn, active ? 'minimize-2' : 'maximize-2');
				const label = t(active ? 'nav.exitFullscreen' : 'nav.fullscreen');
				this.fsBtn.setAttribute('aria-label', label);
				this.fsBtn.setAttribute('aria-pressed', String(active));
			};
			this.onFsChange = syncFs;
			doc.addEventListener('fullscreenchange', syncFs);
			syncFs();
		}
		this.helpBtn = this.button(col, 'circle-help', t('nav.help'), () => this.toggleCard(false));
		this.helpBtn.setAttribute('aria-expanded', 'false');
		if (firstRun) this.toggleCard(true);
	}

	private button(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLButtonElement {
		const b = parent.createEl('button', {
			cls: 'clickable-icon ms-nav-btn',
			attr: { type: 'button', 'aria-label': label, 'data-tooltip-position': 'left' },
		});
		setIcon(b, icon);
		b.addEventListener('click', onClick);
		return b;
	}

	private toggleCard(firstRun: boolean): void {
		if (this.card) {
			this.closeCard();
			return;
		}
		const card = this.root.createDiv({ cls: 'ms-nav-card', attr: { role: 'dialog', 'aria-label': t('help.title') } });
		const head = card.createDiv({ cls: 'ms-nav-card-head' });
		head.createDiv({ cls: 'ms-nav-card-title', text: t('help.title') });
		const close = head.createEl('button', { cls: 'clickable-icon ms-nav-card-close', attr: { type: 'button', 'aria-label': t('nav.close') } });
		setIcon(close, 'x');
		close.addEventListener('click', () => this.closeCard());
		const scheme = this.getScheme();
		if (firstRun) card.createDiv({ cls: 'ms-nav-card-hint', text: firstRunHint(scheme) });
		card.createDiv({ cls: 'ms-nav-card-scheme', text: t(scheme === 'graph' ? 'scheme.graph' : 'scheme.orbit') });
		const list = card.createEl('ul', { cls: 'ms-nav-card-lines' });
		for (const key of helpLines(scheme)) list.createEl('li', { text: t(key) });
		this.card = card;
		this.syncOpen();
		this.helpBtn.setAttribute('aria-expanded', 'true');
	}

	/** Lets the other overlays make room for the help card. */
	private syncOpen(): void {
		this.root.parentElement?.toggleClass('gx-help-open', this.card !== null);
		this.cb.onLayout();
	}

	get width(): number {
		return this.root.offsetWidth;
	}

	closeCard(): void {
		if (!this.card) return;
		this.card.remove();
		this.card = null;
		this.syncOpen();
		this.helpBtn.setAttribute('aria-expanded', 'false');
		this.cb.onHintSeen();
	}

	/** Re-render the open card (scheme or language changed). */
	refresh(): void {
		if (!this.card) return;
		this.card.remove();
		this.card = null;
		this.toggleCard(false);
	}

	dispose(): void {
		if (this.onFsChange) {
			this.root.ownerDocument.removeEventListener('fullscreenchange', this.onFsChange);
			this.onFsChange = null;
		}
		this.root.parentElement?.removeClass('gx-help-open');
		this.root.remove();
		this.card = null;
		this.fsBtn = null;
	}
}
