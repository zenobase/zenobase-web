import { sentryVitePlugin } from '@sentry/vite-plugin';
/// <reference types="vitest/config" />

import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import vuetify from 'vite-plugin-vuetify';

export default defineConfig({
	plugins: [
		vue(),
		vuetify({ autoImport: true }),
		sentryVitePlugin({
			org: 'zenobase',
			project: 'zenobase-web',
			telemetry: false,
		}),
	],
	optimizeDeps: {
		// Auto-imported, so the dep scanner misses them, and a lazy page's first visit would reload the app.
		include: ['vuetify/components/*'],
	},
	test: {
		globals: true,
		environment: 'jsdom',
		// reuses one jsdom per worker while keeping per-file isolation
		pool: 'vmThreads',
		setupFiles: ['./src/vue/__tests__/setup.ts'],
		restoreMocks: true,
		exclude: ['**/node_modules/**', '**/.git/**', '.claude/**', 'e2e/**'],
		server: {
			deps: {
				inline: ['vuetify'],
			},
		},
		coverage: {
			provider: 'v8',
			reporter: ['text', 'lcov'],
			include: ['src/**'],
			// static pages, type declarations and entry points carry no testable logic
			exclude: ['src/**/__tests__/**', 'src/types/**', 'src/**/main.ts', 'src/vue/pages/{ApiDocs,Terms,Privacy,NotFound}Page.vue'],
		},
	},
	build: {
		cssMinify: false,

		// @ts-expect-error codeSplitting types not yet in vite's RolldownOptions
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						{ name: 'preload-helper', test: /preload-helper/, priority: 100 },
						{ name: 'echarts', test: /node_modules\/echarts/, priority: 10 },
						{ name: 'deckgl', test: /node_modules\/@(deck|luma)\.gl/, priority: 10 },
						{ name: 'gmaps', test: /node_modules\/@googlemaps/, priority: 10 },
						{ name: 'moment', test: /node_modules\/moment(-timezone)?\//, priority: 10 },
						{ name: 'vendor', test: /node_modules/, priority: 0 },
					],
				},
			},
		},

		sourcemap: true,
	},
	server: {
		port: 5173,
		proxy: {
			'/localauth0': {
				target: 'http://localhost:3000',
				rewrite: (path) => path.replace(/^\/localauth0/, ''),
			},
			'/who': 'http://localhost:9000',
			'/status': 'http://localhost:9000',
			'/users': 'http://localhost:9000',
			'/buckets': 'http://localhost:9000',
			'/events': 'http://localhost:9000',
			'/credentials': 'http://localhost:9000',
			'/external-clients': 'http://localhost:9000',
			'/tasks': 'http://localhost:9000',
			'/refreshes': 'http://localhost:9000',
			'/jobs': 'http://localhost:9000',
			'/journal': 'http://localhost:9000',
			'/payments': 'http://localhost:9000',
			'/oauth': 'http://localhost:9000',
			'/snapshots': 'http://localhost:9000',
			'/to': 'http://localhost:9000',
			'/og': 'http://localhost:9000',
			'/mcp': 'http://localhost:9000',
			'/.well-known': 'http://localhost:9000',
		},
	},
	css: {},
});
