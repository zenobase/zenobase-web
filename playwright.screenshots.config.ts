import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Run via scripts/screenshots.sh, which starts the browser in Docker.
export default defineConfig({
	...base,
	testDir: './e2e/screenshots',
	testIgnore: undefined,
	retries: 0,
	snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
	// A fixed pixel budget rather than a ratio: 1% of a page would hide a missing map marker.
	expect: { toHaveScreenshot: { maxDiffPixels: 20, animations: 'disabled', caret: 'hide' } },
	use: {
		...base.use,
		// '<loopback>' tunnels the browser's localhost to this host's, where vite preview runs.
		connectOptions: { wsEndpoint: `ws://127.0.0.1:${process.env.PLAYWRIGHT_SERVER_PORT ?? 3333}/`, exposeNetwork: '<loopback>' },
	},
});
