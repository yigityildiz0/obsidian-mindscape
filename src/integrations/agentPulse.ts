import type { App } from 'obsidian';

/**
 * Agent Pulse integration contract (see obsidian-agent-pulse PROTOCOL.md, v1).
 * Agent Pulse re-broadcasts each accepted event as workspace event `agent-pulse:event` and exposes
 * `app.plugins.plugins['agent-pulse'].api`. Views that draw pulses natively call claimNative(viewType).
 */
export const AGENT_PULSE_EVENT = 'agent-pulse:event';

/** Effects made for one look; anywhere else they still work along the plain links. */
export const SIGNATURES = ['relay', 'current', 'charge', 'sweep', 'drop', 'veil', 'pollen', 'packet', 'beacon', 'pull', 'span', 'weave', 'refract'] as const;
export type Signature = (typeof SIGNATURES)[number];
export type PulseStyleName = 'comet' | 'synapse' | 'ripple' | 'constellation' | 'heat' | 'minimal' | 'target' | 'beam' | 'spark' | 'orbit' | Signature;

export interface PulseStyle {
	name: PulseStyleName;
	durationMs: number;
	intensity: number;
}

export interface PulseEvent {
	v?: number;
	ts?: number;
	agent?: string;
	op?: string;
	path?: string;
	id: number;
	color: string;
	lane: string;
	label?: string;
	linkedToPrev: boolean;
}

export interface AgentPulseApi {
	version: number;
	/** `look` = the look that is open: with automatic matching on, the answer is the effect made for it. */
	style(look?: string): PulseStyle;
	claimNative(viewType: string, info?: { look: () => string }): () => void;
}

const STYLE_NAMES: readonly PulseStyleName[] = ['comet', 'synapse', 'ripple', 'constellation', 'heat', 'minimal', 'target', 'beam', 'spark', 'orbit', ...SIGNATURES];

/** The Agent Pulse API if that plugin is loaded (load order varies, so call this lazily). */
export function getAgentPulseApi(app: App): AgentPulseApi | null {
	const plugins = (app as unknown as { plugins?: { plugins?: Record<string, { api?: unknown } | undefined> } }).plugins;
	const api = plugins?.plugins?.['agent-pulse']?.api as Partial<AgentPulseApi> | undefined;
	if (!api || typeof api.claimNative !== 'function' || typeof api.style !== 'function') return null;
	return api as AgentPulseApi;
}

/** Read the style defensively: unknown names fall back to 'comet', numbers are clamped. */
export function readPulseStyle(api: AgentPulseApi | null, look?: string): PulseStyle {
	let raw: Partial<PulseStyle> = {};
	try {
		raw = api?.style(look) ?? {};
	} catch {
		raw = {};
	}
	const name = STYLE_NAMES.includes(raw.name as PulseStyleName) ? (raw.name as PulseStyleName) : 'comet';
	const durationMs = typeof raw.durationMs === 'number' && isFinite(raw.durationMs) ? Math.min(Math.max(raw.durationMs, 300), 20_000) : 2600;
	const intensity = typeof raw.intensity === 'number' && isFinite(raw.intensity) ? Math.min(Math.max(raw.intensity, 0.1), 2) : 1;
	return { name, durationMs, intensity };
}

/** Validate a workspace-event payload (it comes from another plugin). */
export function asPulseEvent(raw: unknown): PulseEvent | null {
	if (!raw || typeof raw !== 'object') return null;
	const e = raw as Record<string, unknown>;
	if (typeof e['path'] !== 'string' || !e['path']) return null;
	return {
		id: typeof e['id'] === 'number' ? e['id'] : 0,
		path: e['path'],
		op: typeof e['op'] === 'string' ? e['op'] : undefined,
		agent: typeof e['agent'] === 'string' ? e['agent'] : undefined,
		color: typeof e['color'] === 'string' ? e['color'] : '#8ab4ff',
		lane: typeof e['lane'] === 'string' ? e['lane'] : 'default',
		linkedToPrev: e['linkedToPrev'] === true,
	};
}
