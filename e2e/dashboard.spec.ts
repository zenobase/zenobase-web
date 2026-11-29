import { expect, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };
import searchResults from './fixtures/search.json' with { type: 'json' };

const ECHARTS_WIDGETS = new Set(['histogram', 'timeline', 'polar', 'scatterplot']);

test('renders every widget type', async ({ page }) => {
	await page.goto('/#/buckets/b1/');

	for (const widget of bucket.widgets) {
		const tab = page.getByRole('tab').filter({ hasText: widget.label });
		const panel = page.locator('.widget-panel').filter({ has: tab });
		await tab.click();
		const content = panel.locator('.v-window-item--active');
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
	const tab = page.getByRole('tab').filter({ hasText: 'Count' });
	await tab.click();

	const filtered = page.waitForRequest((r) => new URL(r.url()).searchParams.getAll('q').includes('tag:nap'));
	await page.locator('.widget-panel').filter({ has: tab }).locator('.v-window-item--active a', { hasText: /^nap$/ }).click();
	await filtered;
	await expect(page).toHaveURL(/[?&]q=tag:nap/);
	await expect(page.locator('.dashboard-summary')).toContainText('nap');
});

test('saves changed widget settings', async ({ page, backend }) => {
	backend.on('PUT', '/buckets/b1', { headers: { 'X-Command-ID': 'c1' } });
	await page.goto('/#/buckets/b1/');
	await page.getByRole('tab').filter({ hasText: 'Count' }).click();
	await page.getByRole('tab').filter({ hasText: 'Count' }).getByTitle('Settings...').click();

	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Title' }).fill('Tags');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('tab').filter({ hasText: 'Tags' })).toBeVisible();

	const request = page.waitForRequest((r) => r.method() === 'PUT');
	await page.getByRole('alert').getByText('Save', { exact: true }).click();
	const saved = (await request).postDataJSON();
	expect(saved.widgets.find((w: { id: string }) => w.id === 'count')).toMatchObject({ label: 'Tags', field: 'tag' });
	await expect(page.getByText('Saved settings.')).toBeVisible();
});
