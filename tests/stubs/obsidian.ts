// Minimal runtime stand-in for the `obsidian` package (it ships types only), wired in by vitest.config.ts.
export const host = { locale: 'en' };

export function getLanguage(): string {
	return host.locale;
}

export const moment = { locale: (): string => host.locale };

export class Component {
	private cleanups: (() => void)[] = [];
	children: Component[] = [];
	loaded = false;
	load(): void {
		this.loaded = true;
	}
	unload(): void {
		this.loaded = false;
		for (const fn of this.cleanups.splice(0)) fn();
		for (const child of this.children.splice(0)) child.unload();
	}
	register(fn: () => void): void {
		this.cleanups.push(fn);
	}
	registerEvent(ref: { off?: () => void }): void {
		this.cleanups.push(() => ref.off?.());
	}
	addChild<T extends Component>(child: T): T {
		this.children.push(child);
		child.load();
		return child;
	}
	removeChild<T extends Component>(child: T): T {
		this.children = this.children.filter((c) => c !== child);
		child.unload();
		return child;
	}
}

export class TAbstractFile {
	path = '';
	name = '';
}

export class TFile extends TAbstractFile {
	basename = '';
	extension = '';
	stat = { size: 0, mtime: 0, ctime: 0 };
}

export class TFolder extends TAbstractFile {}

export function getAllTags(cache: { tags?: string[] }): string[] {
	return cache.tags ?? [];
}

export function normalizePath(path: string): string {
	return path;
}

/** Same contract as Obsidian's: `resetTimer` restarts the wait on every call. */
export function debounce<A extends unknown[]>(fn: (...args: A) => unknown, wait = 0, resetTimer = false): ((...args: A) => void) & { cancel(): void } {
	let timer: ReturnType<typeof setTimeout> | null = null;
	let last: A;
	const run = (...args: A): void => {
		last = args;
		if (timer !== null && !resetTimer) return;
		if (timer !== null) clearTimeout(timer);
		timer = setTimeout(() => {
			timer = null;
			fn(...last);
		}, wait);
	};
	return Object.assign(run, {
		cancel: () => {
			if (timer !== null) clearTimeout(timer);
			timer = null;
		},
	});
}

export class Notice {
	static shown: string[] = [];
	constructor(message: string) {
		Notice.shown.push(message);
	}
	hide(): void {
		// nothing to remove in tests
	}
}

export const Platform = { isMobile: false };
