import type { Page } from '@playwright/test';
import { expect, sentBody, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };
import searchResults from './fixtures/search.json' with { type: 'json' };

const ECHARTS_WIDGETS = new Set(['histogram', 'timeline', 'polar', 'scatterplot']);

/** Opens a widget's tab and returns the tab and the widget's content. */
async function openWidget(page: Page, label: string) {
	const tab = page.getByRole('tab').filter({ hasText: label });
	await tab.click();
	return { tab, content: page.locator('.widget-panel').filter({ has: tab }).locator('.v-window-item--active') };
}

test('renders every widget type', async ({ page }) => {
	await page.goto('/#/buckets/b1/');

	for (const widget of bucket.widgets) {
		const { content } = await openWidget(page, widget.label);
		await expect(content.locator('.loading-state'), widget.type).toHaveCount(0);
		if (ECHARTS_WIDGETS.has(widget.type)) {
			await expect(content.locator('canvas').first(), widget.type).toBeVisible();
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
