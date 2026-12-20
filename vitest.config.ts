import { defineConfig } from 'vitest/config';

// The `obsidian` package ships types only; tests get a tiny runtime stand-in.
export default defineConfig({
	test: {
		alias: { obsidian: '/tests/stubs/obsidian.ts' },
	},
});
