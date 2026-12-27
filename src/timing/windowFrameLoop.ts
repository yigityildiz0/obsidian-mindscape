export interface AnimationFrameOwner {
	requestAnimationFrame(callback: FrameRequestCallback): number;
	cancelAnimationFrame(id: number): void;
	setTimeout?(callback: () => void, ms: number): number;
	clearTimeout?(id: number): void;
}

export type WindowFrameCallback = (now: number, previousNow: number | null) => void;

/**
 * 一个循环只保留一个带 owner 的 rAF 槽位。
 *
 * Electron 弹出窗口各自拥有 rAF 队列和 timestamp time origin；因此窗口切换必须在原
 * owner 上取消旧请求、清空上一帧时间，再立即从新 owner 起第一帧。
 */
export class WindowFrameLoop {
	private owner: AnimationFrameOwner | null = null;
	private frameId: number | null = null;
	private previousNow: number | null = null;
	private generation = 0;
	private disposed = false;
	/** Render on demand: no rAF is requested while asleep; wake() resumes on the next frame. */
	private sleeping = false;
	/** Frame cap: rAF ticks closer than this to the last delivered frame are skipped. */
	private minIntervalMs = 0;
	/** Capped loops wait on a timer first: every requested frame wakes the browser at the display rate, even a skipped one. */
	private timerId: number | null = null;

	constructor(private onFrame: WindowFrameCallback) {}

	setOwner(owner: AnimationFrameOwner): void {
		if (this.disposed) return;
		if (this.owner === owner && this.frameId !== null) return;
		this.cancelScheduled();
		this.owner = owner;
		this.previousNow = null;
		this.sleeping = false;
		this.schedule();
	}

	get isSleeping(): boolean {
		return this.sleeping;
	}

	/** Stop requesting frames after the current one (render on demand). */
	sleep(): void {
		if (this.disposed || this.sleeping) return;
		this.sleeping = true;
		this.cancelScheduled();
	}

	/** Resume after sleep(); the first frame after waking reports no previous timestamp. */
	wake(): void {
		if (this.disposed || !this.owner) return;
		if (this.sleeping) {
			this.sleeping = false;
			this.previousNow = null;
		}
		this.dropTimer(); // input should not wait for the cap
		this.schedule();
	}

	/** Deliver at most one frame per `ms` (0 = every display frame). */
	setMinInterval(ms: number): void {
		this.minIntervalMs = Number.isFinite(ms) && ms > 0 ? ms : 0;
	}

	/** 可见性暂停/恢复时丢弃跨暂停时段的 elapsed，下一帧从 0 重新计时。 */
	resetClock(): void {
		this.previousNow = null;
	}

	private schedule(): void {
		const owner = this.owner;
		if (this.disposed || this.sleeping || !owner || this.frameId !== null || this.timerId !== null) return;
		const generation = ++this.generation;
		let frameId = 0;
		frameId = owner.requestAnimationFrame((now) => {
			// cancelAnimationFrame 后浏览器仍可能交付已经进入任务队列的 callback。
			if (
				this.disposed ||
				this.owner !== owner ||
				this.generation !== generation ||
				this.frameId !== frameId
			) return;

			this.frameId = null;
			// 1 ms slack: rAF timestamps jitter around the display period
			if (this.minIntervalMs > 0 && this.previousNow !== null && now - this.previousNow < this.minIntervalMs - 1) {
				this.schedule();
				return;
			}
			const previousNow = this.previousNow;
			this.previousNow = now;
			this.onFrame(now, previousNow);

			// onFrame 可能同步触发换窗或 dispose；两种情况都不能在旧 owner 上复活。
			if (!this.disposed && this.owner === owner && this.generation === generation && this.frameId === null) {
				this.scheduleCapped();
			}
		});
		this.frameId = frameId;
	}

	/** Sleep through most of the interval, then ask for a frame (the margin covers timer and display jitter). */
	private scheduleCapped(): void {
		const owner = this.owner;
		const wait = this.minIntervalMs - 8;
		if (!owner?.setTimeout || wait < 4 || this.sleeping) {
			this.schedule();
			return;
		}
		if (this.timerId !== null) return;
		this.timerId = owner.setTimeout(() => {
			this.timerId = null;
			this.schedule();
		}, wait);
	}

	private dropTimer(): void {
		if (this.timerId !== null) this.owner?.clearTimeout?.(this.timerId);
		this.timerId = null;
	}

	private cancelScheduled(): void {
		this.generation++;
		this.dropTimer();
		if (this.owner && this.frameId !== null) this.owner.cancelAnimationFrame(this.frameId);
		this.frameId = null;
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.cancelScheduled();
		this.owner = null;
		this.previousNow = null;
	}
}
