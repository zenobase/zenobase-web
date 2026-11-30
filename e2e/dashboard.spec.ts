import { BLUE, findPixels } from './canvas';
import { expect, openWidget, sentBody, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };
import searchResults from './fixtures/search.json' with { type: 'json' };
import { stubGoogleMaps } from './googleMaps';

const ECHARTS_WIDGETS = new Set(['histogram', 'timeline', 'polar', 'scatterplot']);
const MAP_WIDGETS = new Set(['map', 'heatmap']);

test('renders every widget type', async ({ page, context }) => {
	await stubGoogleMaps(context);
	await page.goto('/#/buckets/b1/');

	for (const widget of bucket.widgets) {
		const { content } = await openWidget(page, widget.label);
		await expect(content.locator('.loading-state'), widget.type).toHaveCount(0);
		if (ECHARTS_WIDGETS.has(widget.type)) {
			await expect(content.locator('canvas').first(), widget.type).toBeVisible();
		} else if (MAP_WIDGETS.has(widget.type)) {
			await expect(content.locator(`[id="${widget.id}-map"]`), widget.type).toBeVisible();
		} else {
			// Table widgets render one row per fixture entry.
			const entries = searchResults[widget.id as keyof typeof searchResults] as unknown[];
			await expect(content.locator('tbody tr'), widget.type).toHaveCount(entries.length);
		}
	}
});

test('filters the dashboard by clicking a term', async ({ page }) => {
	await page.goto('/#/buckets/b1/');
	const { content } = await openWidget(page, 'Count');

	const filtered = page.waitForRequest((r) => new URL(r.url()).searchParams.getAll('q').includes('tag:nap'));
	await content.locator('a', { hasText: /^nap$/ }).click();
	await filtered;
	await expect(page).toHaveURL(/[?&]q=tag:nap/);
	await expect(page.locator('.dashboard-summary')).toContainText('nap');
});

test('filters the dashboard by clicking a chart bar', async ({ page }) => {
	await page.goto('/#/buckets/b1/');
	const { content } = await openWidget(page, 'Histogram');
	const canvas = content.locator('canvas').first();
	await expect.poll(() => findPixels(canvas, BLUE, 1)).toHaveLength(1);
	const bar = await findPixels(canvas, BLUE);
	await canvas.click({ position: bar[Math.floor(bar.length / 2)] });
	await expect(page).toHaveURL(/[?&]q=duration:/);
});

test('saves changed widget settings', async ({ page, backend }) => {
	backend.on('PUT', '/buckets/b1', { headers: { 'X-Command-ID': 'c1' } });
	await page.goto('/#/buckets/b1/');
	const { tab } = await openWidget(page, 'Count');
	await tab.getByTitle('Settings...').click();

	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Title' }).fill('Tags');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('tab').filter({ hasText: 'Tags' })).toBeVisible();

	const saved = await sentBody(page, 'PUT', () => page.getByRole('alert').getByText('Save', { exact: true }).click());
	expect(saved.widgets.find((w: { id: string }) => w.id === 'count')).toMatchObject({ label: 'Tags', field: 'tag' });
	await expect(page.getByText('Saved settings.')).toBeVisible();
});

test.describe('editing widgets', () => {
	test.beforeEach(async ({ backend }) => {
		backend.on('PUT', '/buckets/b1', { headers: { 'X-Command-ID': 'c1' } });
	});

	test('adds a widget', async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		await page.locator('.widget-panel').first().getByRole('tab', { name: 'Add widget...' }).click();
		await page.getByRole('dialog').getByText('Ratings', { exact: true }).click();
		const settings = page.getByRole('dialog').filter({ hasText: 'Ratings Settings' });
		await settings.getByRole('textbox', { name: 'Title' }).fill('Quality');
		await settings.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('tab').filter({ hasText: 'Quality' })).toBeVisible();

		const saved = await sentBody(page, 'PUT', () => page.getByRole('alert').getByText('Save', { exact: true }).click());
		expect(saved.widgets).toHaveLength(bucket.widgets.length + 1);
		expect(saved.widgets.at(-1)).toMatchObject({ type: 'ratings', label: 'Quality', placement: 'top' });
	});

	test('removes a widget', async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		const { tab } = await openWidget(page, 'Polar');
		await tab.getByTitle('Settings...').click();
		await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
		await expect(page.getByRole('tab').filter({ hasText: 'Polar' })).toHaveCount(0);

		const saved = await sentBody(page, 'PUT', () => page.getByRole('alert').getByText('Save', { exact: true }).click());
		expect(saved.widgets.map((w: { id: string }) => w.id)).not.toContain('polar');
	});

	test('reverts unsaved changes', async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		const { tab } = await openWidget(page, 'Polar');
		await tab.getByTitle('Settings...').click();
		await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
		await page.getByRole('alert').getByText('revert', { exact: true }).click();
		await expect(page.getByRole('tab').filter({ hasText: 'Polar' })).toBeVisible();
		await expect(page.getByRole('alert')).toHaveCount(0);
	});

	test('moves a widget by dragging its tab', async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		const scoreboard = page.getByRole('tab').filter({ hasText: 'Scoreboard' });
		await page.getByRole('tab').filter({ hasText: 'Count' }).dragTo(scoreboard);
		const right = page.locator('.widget-panel').filter({ has: scoreboard });
		await expect(right.getByRole('tab').filter({ hasText: 'Count' })).toBeVisible();

		const saved = await sentBody(page, 'PUT', () => page.getByRole('alert').getByText('Save', { exact: true }).click());
		const placedRight = saved.widgets.filter((w: { placement: string }) => w.placement === 'right').map((w: { id: string }) => w.id);
		expect(placedRight).toEqual(['count', 'scoreboard', 'scatterplot', 'ratings', 'map', 'heatmap']);
	});

	test("doesn't remove the last widget", async ({ page, backend }) => {
		backend.on('GET', '/buckets/b1', { body: { ...bucket, widgets: bucket.widgets.slice(0, 1) } });
		await page.goto('/#/buckets/b1/');
		const { tab } = await openWidget(page, 'List');
		await tab.getByTitle('Settings...').click();
		await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
		await expect(page.getByText('Cannot remove the last widget.')).toBeVisible();
		await expect(page.getByRole('tab').filter({ hasText: 'List' })).toBeVisible();
	});
});
