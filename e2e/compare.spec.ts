import type { Locator, Page } from '@playwright/test';
import { expect, openWidget, search, test } from './fixtures';
import searchResults from './fixtures/search.json' with { type: 'json' };

const BLUE = [59, 134, 198];
const ORANGE = [204, 102, 0];

// Widgets that draw a B series; map and heatmap also do, but need Google Maps.
const COMPARE_WIDGETS = ['Histogram', 'Timeline', 'Polar', 'Scatter Plot'];

// B (tag:nap) is lower than A in the first bin and higher elsewhere, so each series shows on its own somewhere.
const resultsB = {
	total: 1,
	histogram: searchResults.histogram.map((h, i) => ({ ...h, count: i ? h.count + 2 : 0 })),
	timeline: searchResults.timeline.map((t, i) => ({ ...t, count: i ? t.count + 5 : 0 })),
	polar: searchResults.polar.map((p, i) => ({ ...p, count: i ? p.count + 2 : 0 })),
	scatterplot: searchResults.scatterplot.map(([x, y]) => [x / 2, y - 30]),
};

test.beforeEach(async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1/', (_request, url) => search(url, url.searchParams.getAll('q').includes('tag:nap') ? resultsB : searchResults));
	await page.goto('/#/buckets/b1/');
});

/** Filters A by the "nap" term, compares A/B, then removes A's filter: A is everything, B is tag:nap. */
async function compareNapToAll(page: Page) {
	const { content } = await openWidget(page, 'Count');
	await content.locator('a', { hasText: /^nap$/ }).click();
	await page.getByTitle('Compare A/B').click();
	await page.locator('.dashboard-summary__group').first().locator('.v-chip .mdi-close').click();
	await expect(page).toHaveURL(/[?&]r=tag:nap/);
}

/** Number of canvas pixels in the given colour (any alpha, so translucent bars count too). */
async function pixelsOf(content: Locator, [r, g, b]: number[]): Promise<number> {
	return content
		.locator('canvas')
		.first()
		.evaluate(
			(el: HTMLCanvasElement, [r, g, b]) => {
				const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
				let n = 0;
				for (let i = 0; i < data.length; i += 4) {
					if (data[i + 3] > 0 && Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) <= 60) n++;
				}
				return n;
			},
			[r, g, b],
		);
}

test('applies, compares, edits and swaps A/B constraints', async ({ page }) => {
	const summary = page.locator('.dashboard-summary');
	const { content } = await openWidget(page, 'Count');
	await content.locator('a', { hasText: /^nap$/ }).click();
	await expect(page).toHaveURL(/[?&]q=tag:nap/);
	await expect(page).not.toHaveURL(/[?&]r=/);

	// Comparing with only A filtered copies A's constraint to B.
	await page.getByTitle('Compare A/B').click();
	await expect(page).toHaveURL(/[?&]q=tag:nap/);
	await expect(page).toHaveURL(/[?&]r=tag:nap/);
	await expect(summary.getByLabel('Events (A): 1')).toBeVisible();
	await expect(summary.getByLabel('Events (B): 1')).toBeVisible();

	// Removing A's constraint leaves A unfiltered and B on tag:nap, each with its own search.
	const searchA = page.waitForRequest((r) => r.url().includes('/buckets/b1/?') && !new URL(r.url()).searchParams.has('q'));
	await summary.locator('.dashboard-summary__group').first().locator('.v-chip .mdi-close').click();
	await searchA;
	await expect(page).not.toHaveURL(/[?&]q=/);
	await expect(summary.getByLabel(`Events (A): ${searchResults.total}`)).toBeVisible();
	await expect(summary.getByLabel('Events (B): 1')).toBeVisible();

	// Swapping moves B's constraint to A and ends the comparison.
	await page.getByTitle('Compare A/B').click();
	await expect(page).toHaveURL(/[?&]q=tag:nap/);
	await expect(page).not.toHaveURL(/[?&]r=/);
	await expect(summary.getByLabel(/Events \(B\)/)).toHaveCount(0);
});

test('draws a B series in every widget that supports comparisons', async ({ page }) => {
	for (const label of COMPARE_WIDGETS) {
		const { content } = await openWidget(page, label);
		await expect.poll(() => pixelsOf(content, BLUE), label).toBeGreaterThan(0);
		expect(await pixelsOf(content, ORANGE), `${label} without B`).toBe(0);
	}

	await compareNapToAll(page);

	for (const label of COMPARE_WIDGETS) {
		const { content } = await openWidget(page, label);
		await expect.poll(() => pixelsOf(content, ORANGE), label).toBeGreaterThan(0);
		expect(await pixelsOf(content, BLUE), `${label} A series`).toBeGreaterThan(0);
	}
});
