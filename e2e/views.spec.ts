import { expect, sentBody, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

const view = { ...bucket, '@id': 'v1', label: 'Naps', aliases: [{ '@id': 'b1', filter: 'tag:nap' }] };

test('creates a view from the navigation drawer', async ({ page, backend }) => {
	backend.on('POST', '/buckets/', { status: 201, headers: { Location: '/buckets/v1/' } });
	backend.on('GET', '/buckets/v1', { body: view });
	backend.on('GET', '/buckets/v1/', { body: { total: 0 } });

	await page.goto('/');
	await page.locator('.v-app-bar-nav-icon').click();
	await page.getByTitle('Create...').click();
	await page.getByRole('listitem').filter({ hasText: 'View...' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Label' }).fill('Naps');
	await dialog.getByRole('combobox').filter({ hasText: 'Bucket' }).click();
	await page.getByRole('option', { name: 'Sleep' }).click();
	await dialog.getByRole('textbox', { name: 'Filter' }).fill('tag:nap');
	await dialog.getByRole('button', { name: 'Add' }).click();

	const body = await sentBody(page, 'POST', () => dialog.getByRole('button', { name: 'Create' }).click());
	expect(body).toEqual({ label: 'Naps', aliases: [{ '@id': 'b1', filter: 'tag:nap' }] });
	await expect(page).toHaveURL(/#\/buckets\/v1\/$/);
});

test('saves the filtered dashboard as a view', async ({ page, backend }) => {
	backend.on('POST', '/buckets/', { status: 201, headers: { Location: '/buckets/v1/' } });
	backend.on('GET', '/buckets/v1', { body: view });
	backend.on('GET', '/buckets/v1/', { body: { total: 0 } });

	await page.goto('/#/buckets/b1/?q=tag:nap');
	await page.getByTitle('More...').click();
	await page.getByRole('listitem').filter({ hasText: 'Save View...' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('textbox', { name: 'Label' }).fill('Naps');

	const body = await sentBody(page, 'POST', () => dialog.getByRole('button', { name: 'Create' }).click());
	expect(body).toMatchObject({ label: 'Naps', aliases: [{ '@id': 'b1', filter: 'tag:nap' }], widgets: bucket.widgets });
	await expect(page).toHaveURL(/#\/buckets\/v1\/$/);
});

test('hides event, import and task controls on a view', async ({ page, backend }) => {
	backend.on('GET', '/buckets/v1', { body: view });
	backend.on('GET', '/buckets/v1/', { body: { total: 3, list: [] } });

	await page.goto('/#/buckets/v1/');
	await expect(page.locator('#page-toolbar')).toContainText('Naps');
	await expect(page.getByTitle('Create Event...')).toHaveCount(0);
	await page.getByTitle('More...').click();
	const menu = page.getByRole('list').filter({ hasText: 'Settings...' });
	await expect(menu).toBeVisible();
	for (const item of ['Save View...', 'Tasks...', 'Import...']) {
		await expect(menu.getByText(item)).toHaveCount(0);
	}
});
