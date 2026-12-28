import { rand } from '../data/seed';

/**
 * Short, soft sound for the opening of a look. Everything is synthesised when it plays: no files, no download.
 * The audio device is released again a few seconds after the last tone.
 */
interface Recipe {
	/** Notes of the pad (Hz). */
	chord: readonly number[];
	wave: OscillatorType;
	/** The air that rushes by: filter from → to (Hz), strength. */
	air: readonly [number, number, number];
	/** Little tones: how many, from (Hz), spread over the opening 0..1, length in seconds. */
	bells: readonly [number, number, number, number];
	/** Deep tone at the moment the picture is complete; 0 = none. */
	drop: number;
}

const D = 146.83;
const chord = (root: number, ...steps: number[]): number[] => steps.map((s) => root * 2 ** (s / 12));

export const SOUNDS: Readonly<Record<string, Recipe>> = {
	minimal: { chord: chord(D, 0, 7, 14), wave: 'sine', air: [500, 1400, 0.1], bells: [5, 587, 0.7, 1.4], drop: 0 },
	reactor: { chord: chord(D / 2, 0, 7, 12), wave: 'sawtooth', air: [120, 2600, 0.3], bells: [3, 440, 0.4, 1], drop: 55 },
	nerve: { chord: chord(D, 0, 3, 10), wave: 'triangle', air: [700, 2400, 0.14], bells: [16, 880, 0.9, 0.35], drop: 73 },
	stream: { chord: chord(D, 0, 5, 9), wave: 'sine', air: [300, 1800, 0.26], bells: [9, 523, 1, 0.9], drop: 0 },
	wave: { chord: chord(D / 2, 0, 7, 16), wave: 'sine', air: [220, 900, 0.42], bells: [12, 988, 0.6, 0.5], drop: 49 },
	compass: { chord: chord(D, 0, 7, 12), wave: 'triangle', air: [900, 500, 0.12], bells: [8, 1174, 0.8, 0.25], drop: 98 },
	ribbon: { chord: chord(D, 0, 4, 11), wave: 'sine', air: [1600, 3600, 0.16], bells: [10, 1318, 1, 1.8], drop: 0 },
	petals: { chord: chord(D, 0, 4, 7), wave: 'sine', air: [500, 1500, 0.12], bells: [7, 659, 0.9, 1.6], drop: 0 },
	circuit: { chord: chord(D / 2, 0, 12, 19), wave: 'square', air: [2000, 5000, 0.08], bells: [18, 1046, 0.9, 0.12], drop: 65 },
	isles: { chord: chord(D / 2, 0, 7, 14), wave: 'sine', air: [180, 700, 0.4], bells: [5, 392, 0.8, 1.6], drop: 41 },
	vortex: { chord: chord(D / 2, 0, 6, 12), wave: 'sawtooth', air: [2600, 160, 0.36], bells: [6, 523, 0.7, 0.8], drop: 37 },
	bridges: { chord: chord(D, 0, 5, 12), wave: 'triangle', air: [400, 1200, 0.14], bells: [11, 440, 1, 0.8], drop: 73 },
	mandala: { chord: chord(D, 0, 7, 9), wave: 'sine', air: [600, 1200, 0.08], bells: [12, 528, 1, 2.2], drop: 0 },
	crystal: { chord: chord(D, 0, 7, 11), wave: 'triangle', air: [3000, 6000, 0.09], bells: [14, 1567, 0.8, 1.1], drop: 0 },
	web: { chord: chord(D, 0, 3, 7), wave: 'triangle', air: [800, 1600, 0.09], bells: [15, 784, 1, 0.45], drop: 0 },
	galaxy: { chord: chord(D / 2, 0, 7, 14), wave: 'sine', air: [150, 1100, 0.24], bells: [8, 698, 0.9, 1.8], drop: 46 },
	supernova: { chord: chord(D / 2, 0, 3, 7), wave: 'sawtooth', air: [90, 4200, 0.5], bells: [10, 880, 0.5, 0.9], drop: 34 },
	cortex: { chord: chord(D / 2, 0, 5, 10), wave: 'sine', air: [300, 900, 0.14], bells: [12, 622, 0.9, 0.5], drop: 55 },
	helix: { chord: chord(D, 0, 5, 7), wave: 'triangle', air: [500, 2200, 0.16], bells: [16, 587, 1, 0.5], drop: 0 },
	tree: { chord: chord(D / 2, 0, 7, 16), wave: 'triangle', air: [350, 1300, 0.26], bells: [9, 494, 1, 1.2], drop: 55 },
	jelly: { chord: chord(D / 2, 0, 4, 11), wave: 'sine', air: [140, 520, 0.36], bells: [7, 466, 0.9, 2], drop: 39 },
};

/** Loudness limits of the slider, and how loud 100 % really is: background, never foreground. */
const FULL = 0.34;

export class OpeningSound {
	private ctx: AudioContext | null = null;
	private out: GainNode | null = null;
	private closing = 0;

	constructor(private readonly win: () => Window & { AudioContext?: typeof AudioContext }) {}

	play(look: string, seconds: number, volume: number): void {
		const win = this.win();
		// browsers allow sound only after the first click; a late start would come out of nowhere
		if (volume <= 0 || !win.AudioContext || !win.navigator.userActivation?.hasBeenActive) return;
		const r = SOUNDS[look] ?? SOUNDS['minimal']!;
		try {
			this.ctx ??= new win.AudioContext({ latencyHint: 'playback' });
			void this.ctx.resume();
			this.fade(0.18);
			this.compose(this.ctx, r, look, seconds, Math.min(volume, 1) * FULL);
		} catch (err) {
			console.warn('Mindscape: no sound', err);
			this.dispose();
			return;
		}
		win.clearTimeout(this.closing);
		this.closing = win.setTimeout(() => this.dispose(), (seconds + 8) * 1000);
	}

	/** Let the running sound die away. */
	fade(seconds: number): void {
		const { ctx, out } = this;
		if (!ctx || !out) return;
		out.gain.cancelScheduledValues(ctx.currentTime);
		out.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3);
		this.out = null;
		this.win().setTimeout(() => out.disconnect(), seconds * 2500 + 200);
	}

	dispose(): void {
		this.win().clearTimeout(this.closing);
		const ctx = this.ctx;
		this.ctx = null;
		this.out = null;
		if (ctx) void ctx.close().catch(() => {});
	}

	private compose(ctx: AudioContext, r: Recipe, look: string, seconds: number, level: number): void {
		const t0 = ctx.currentTime + 0.03;
		const end = t0 + seconds;
		const out = ctx.createGain();
		out.gain.value = level;
		const soft = ctx.createDynamicsCompressor();
		out.connect(soft).connect(ctx.destination);
		this.out = out;

		// a room: two seconds of decaying noise
		const room = ctx.createConvolver();
		const n = Math.floor(ctx.sampleRate * 2.2);
		const tail = ctx.createBuffer(2, n, ctx.sampleRate);
		for (let c = 0; c < 2; c++) {
			const d = tail.getChannelData(c);
			for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
		}
		room.buffer = tail;
		const wet = ctx.createGain();
		wet.gain.value = 0.5;
		room.connect(wet).connect(out);
		const send = (node: AudioNode): void => {
			node.connect(out);
			node.connect(room);
		};

		// pad: opens with the picture and leaves slowly
		const lid = ctx.createBiquadFilter();
		lid.type = 'lowpass';
		lid.frequency.setValueAtTime(180, t0);
		lid.frequency.exponentialRampToValueAtTime(r.wave === 'sine' ? 2400 : 1100, end);
		lid.frequency.exponentialRampToValueAtTime(260, end + 2.4);
		const pad = ctx.createGain();
		const loud = (r.wave === 'sine' ? 0.2 : r.wave === 'triangle' ? 0.16 : 0.06) / Math.sqrt(r.chord.length / 3);
		pad.gain.setValueAtTime(0.0001, t0);
		pad.gain.exponentialRampToValueAtTime(loud, t0 + seconds * 0.7);
		pad.gain.setTargetAtTime(0, end, 0.8);
		lid.connect(pad);
		send(pad);
		for (const f of r.chord) for (const cents of [-5, 5]) {
			const o = ctx.createOscillator();
			o.type = r.wave;
			o.frequency.value = f;
			o.detune.value = cents;
			o.connect(lid);
			o.start(t0);
			o.stop(end + 4);
		}

		// air
		const [from, to, wind] = r.air;
		const noise = ctx.createBufferSource();
		noise.buffer = tail;
		noise.loop = true;
		noise.loopEnd = 0.6; // the loud part of the room noise is enough
		const band = ctx.createBiquadFilter();
		band.type = 'bandpass';
		band.Q.value = 0.9;
		band.frequency.setValueAtTime(from, t0);
		band.frequency.exponentialRampToValueAtTime(to, end);
		const blow = ctx.createGain();
		blow.gain.setValueAtTime(0.0001, t0);
		blow.gain.exponentialRampToValueAtTime(wind, t0 + seconds * 0.55);
		blow.gain.setTargetAtTime(0, t0 + seconds * 0.6, seconds * 0.16);
		noise.connect(band).connect(blow);
		send(blow);
		noise.start(t0);
		noise.stop(end + 2);

		// small tones on a pentatonic scale, always the same ones for a look
		const [count, base, spread, ring] = r.bells;
		const scale = [0, 2, 4, 7, 9, 12, 14, 16];
		for (let q = 0; q < count; q++) {
			const at = t0 + seconds * spread * ((q + rand(`${look}t${q}`)) / count);
			const f = base * 2 ** (scale[Math.floor(rand(`${look}n${q}`) * scale.length)]! / 12);
			const o = ctx.createOscillator();
			o.type = 'sine';
			o.frequency.value = f;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0, at);
			g.gain.linearRampToValueAtTime(0.05, at + 0.012);
			g.gain.exponentialRampToValueAtTime(0.0002, at + ring);
			const pan = ctx.createStereoPanner();
			pan.pan.value = rand(`${look}p${q}`) * 1.4 - 0.7;
			o.connect(g).connect(pan);
			send(pan);
			o.start(at);
			o.stop(at + ring + 0.05);
		}

		if (r.drop > 0) {
			const o = ctx.createOscillator();
			const g = ctx.createGain();
			const at = t0 + seconds * 0.55;
			o.frequency.setValueAtTime(r.drop * 1.8, at);
			o.frequency.exponentialRampToValueAtTime(r.drop, at + 0.5);
			g.gain.setValueAtTime(0.0001, at);
			g.gain.exponentialRampToValueAtTime(0.42, at + 0.09);
			g.gain.exponentialRampToValueAtTime(0.0002, at + 1.9);
			o.connect(g);
			send(g);
			o.start(at);
			o.stop(at + 2);
		}
	}
}
