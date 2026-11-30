import { expect, openWidget, test } from './fixtures';

test.beforeEach(({ backend }) => {
	// The browser logs every failed response.
	backend.expectedErrors.push(/status of (404|500)/);
});

test('reports a bucket that does not exist', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1', { status: 404 });
	await page.goto('/#/buckets/b1/');
	await expect(page.getByText("Can't retrieve this bucket.")).toBeVisible();
});

test('reports a bucket that fails to load', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1', { status: 500 });
	await page.goto('/#/buckets/b1/');
	await expect(page.getByText("Couldn't retrieve this bucket. Try again later or contact support.")).toBeVisible();
});

test('reports a failed search', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1/', { status: 500 });
	await page.goto('/#/buckets/b1/');
	await expect(page.getByText("Couldn't load data")).toBeVisible();
	await expect(page.locator('.widget-panel')).toHaveCount(0);
});

test('reports a failed save', async ({ page, backend }) => {
	backend.on('PUT', '/buckets/b1', { status: 500 });
	await page.goto('/#/buckets/b1/');
	const { tab } = await openWidget(page, 'Count');
	await tab.getByTitle('Settings...').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Title' }).fill('Tags');
	await dialog.getByRole('button', { name: 'Save' }).click();
	await page.getByRole('alert').getByText('Save', { exact: true }).click();
	await expect(page.getByText("Couldn't save this bucket. Try again later or contact support.")).toBeVisible();
	// The changes stay, so they can be saved again.
	await expect(page.getByRole('alert').getByText('Save', { exact: true })).toBeVisible();
});

test('reports a failed task refresh', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1/tasks/', { status: 500 });
	await page.goto('/#/buckets/b1/');
	await page.getByTitle('Refresh').click();
	await expect(page.getByText("Couldn't refresh this bucket's tasks. Try again later or contact support.")).toBeVisible();
});
