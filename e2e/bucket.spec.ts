import { expect, sentBody, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

test('creates a bucket from the navigation drawer', async ({ page, backend }) => {
	backend.on('POST', '/buckets/', { status: 201, headers: { Location: '/buckets/b3/' } });
	backend.on('GET', '/buckets/b3', { body: { ...bucket, '@id': 'b3', label: 'Mood', widgets: [] } });
	backend.on('GET', '/buckets/b3/', { body: { total: 0 } });

	await page.goto('/');
	await page.locator('.v-app-bar-nav-icon').click();
	await page.getByTitle('Create...').click();
	await page.getByRole('listitem').filter({ hasText: 'Bucket...' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Label' }).fill('Mood');

	expect(await sentBody(page, 'POST', () => dialog.getByRole('button', { name: 'Create' }).click())).toEqual({ label: 'Mood', widgets: [] });
	await expect(page).toHaveURL(/#\/buckets\/b3\/$/);
	await expect(page.locator('#page-toolbar')).toContainText('Mood');
});

test.describe('bucket settings', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		await page.getByTitle('More...').click();
		await page.getByRole('listitem').filter({ hasText: 'Settings...' }).click();
	});

	test('renames the bucket', async ({ page, backend }) => {
		backend.on('PUT', '/buckets/b1', { headers: { 'X-Command-ID': 'c1' } });
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('textbox', { name: 'Label' }).fill('Rest');
		const body = await sentBody(page, 'PUT', () => dialog.getByRole('button', { name: 'Update' }).click());
		expect(body).toMatchObject({ '@id': 'b1', label: 'Rest', widgets: bucket.widgets });
		await expect(page.locator('#page-toolbar')).toContainText('Rest');
	});

	test('archives the bucket', async ({ page, backend }) => {
		backend.on('PUT', '/buckets/b1', {});
		const body = await sentBody(page, 'PUT', () => page.getByRole('dialog').getByText('Archive', { exact: true }).click());
		expect(body).toMatchObject({ '@id': 'b1', archived: true });
		await expect(page).toHaveURL(/#\/$/);
	});

	test('deletes the bucket and reloads the bucket list', async ({ page, backend }) => {
		backend.on('DELETE', '/buckets/b1', {});
		const reload = page.waitForRequest((r) => r.url().includes('/users/u1/buckets/'));
		await sentBody(page, 'DELETE', () => page.getByRole('dialog').getByText('delete', { exact: true }).click());
		await expect(page).toHaveURL(/#\/$/);
		await reload;
	});
});
