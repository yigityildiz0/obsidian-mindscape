// Minimal runtime stand-in for the `obsidian` package (it ships types only), wired in by vitest.config.ts.
export const host = { locale: 'en' };

export function getLanguage(): string {
	return host.locale;
}

export const moment = { locale: (): string => host.locale };
