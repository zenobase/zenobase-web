import { readFile, writeFile } from 'node:fs/promises';
import { CoverageReport, type CoverageReportOptions } from 'monocart-coverage-reports';

const outputDir = 'coverage-e2e';

// Maps Chromium's V8 coverage of the built bundles back to `src/` through their source maps.
export const coverageOptions: CoverageReportOptions = {
	name: 'E2E coverage',
	outputDir,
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

/**
 * Drops the declaration lines of functions the e2e tests never call. Vitest's report often omits these lines,
 * so Codecov, which merges both reports, would count them as uncovered even when unit tests cover the function.
 */
function dropUncalledDeclarations(lcov: string): string {
	return lcov
		.split('end_of_record\n')
		.map((record) => {
			const declarations = new Set([...record.matchAll(/^FN:(\d+),/gm)].map((m) => m[1]));
			const lines = record.split('\n').filter((line) => !declarations.has(/^DA:(\d+),0$/.exec(line)?.[1] ?? ''));
			const hits = lines.filter((line) => line.startsWith('DA:'));
			const covered = hits.filter((line) => !line.endsWith(',0'));
			return lines
				.join('\n')
				.replace(/^LF:\d+$/m, `LF:${hits.length}`)
				.replace(/^LH:\d+$/m, `LH:${covered.length}`);
		})
		.join('end_of_record\n');
}

/** Global setup: clears coverage from earlier runs, and returns the teardown that writes the report. */
export default function globalSetup() {
	new CoverageReport(coverageOptions).cleanCache();
	return async () => {
		await new CoverageReport(coverageOptions).generate();
		const lcov = `${outputDir}/lcov.info`;
		await writeFile(lcov, dropUncalledDeclarations(await readFile(lcov, 'utf8')));
	};
}
