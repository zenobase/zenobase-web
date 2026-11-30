import { CoverageReport, type CoverageReportOptions } from 'monocart-coverage-reports';

// Maps Chromium's V8 coverage of the built bundles back to `src/` through their source maps.
export const coverageOptions: CoverageReportOptions = {
	name: 'E2E coverage',
	outputDir: 'coverage-e2e',
	reports: ['lcovonly', 'text-summary'],
	entryFilter: (entry) => new URL(entry.url).pathname.startsWith('/assets/'),
	// Same exclusions as the unit-test coverage in vite.config.js.
	outputFilter: {
		'src/types/**': false,
		'src/**/main.ts': false,
		'src/vue/pages/{ApiDocs,Terms,Privacy,NotFound}Page.vue': false,
		'src/**': true,
	},
};

/** Global setup: clears coverage from earlier runs, and returns the teardown that writes the report. */
export default function globalSetup() {
	new CoverageReport(coverageOptions).cleanCache();
	return async () => {
		await new CoverageReport(coverageOptions).generate();
	};
}
