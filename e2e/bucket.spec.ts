import type { Page } from '@playwright/test';
import templates from '../public/dashboard/templates.json' with { type: 'json' };
import { expect, search, sentBody, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

async function openCreateBucket(page: Page) {
	await page.goto('/');
	await page.locator('.v-app-bar-nav-icon').click();
	await page.getByTitle('Create...').click();
	await page.getByRole('listitem').filter({ hasText: 'Bucket...' }).click();
	return page.getByRole('dialog');
}

test('creates a bucket from the navigation drawer', async ({ page, backend }) => {
	backend.on('POST', '/buckets/', { status: 201, headers: { Location: '/buckets/b3/' } });
	backend.on('GET', '/buckets/b3', { body: { ...bucket, '@id': 'b3', label: 'Mood', widgets: [] } });
	backend.on('GET', '/buckets/b3/', { body: { total: 0 } });

	const dialog = await openCreateBucket(page);
	await dialog.getByRole('textbox', { name: 'Label' }).fill('Mood');

	expect(await sentBody(page, 'POST', () => dialog.getByRole('button', { name: 'Create' }).click())).toEqual({ label: 'Mood', widgets: [] });
	await expect(page).toHaveURL(/#\/buckets\/b3\/$/);
	await expect(page.locator('#page-toolbar')).toContainText('Mood');
});

test('creates a bucket from a template and sets up its task', async ({ page, backend }) => {
	const template = templates.find((t) => t.source === 'Oura' && t.category === 'Sleep')!;
	backend.on('POST', '/buckets/', { status: 201, headers: { Location: '/buckets/b3/' } });
	backend.on('GET', '/buckets/b3', { body: { ...bucket, '@id': 'b3', label: 'Oura', widgets: [] } });
	backend.on('GET', '/buckets/b3/', { body: { total: 0 } });
	backend.on('POST', '/tasks/', { status: 201, body: { '@id': 't1' } });
	backend.on('GET', '/tasks/t1', { body: { '@id': 't1', type: template.task } });

	const dialog = await openCreateBucket(page);
	await dialog.getByRole('textbox', { name: 'Label' }).fill('Oura');
	await dialog.getByRole('combobox').filter({ hasText: 'Source' }).click();
	await page.getByRole('option', { name: 'Oura' }).click();
	await dialog.getByRole('combobox').filter({ hasText: 'Category' }).click();
	await page.getByRole('option', { name: 'Sleep' }).click();

	expect(await sentBody(page, 'POST', () => dialog.getByRole('button', { name: 'Create' }).click())).toEqual({ label: 'Oura', widgets: template.widgets });
	// The template's task opens in the new bucket, and the query parameter is dropped.
	const create = page.getByRole('dialog').filter({ hasText: 'Create Task' });
	await expect(create.getByRole('combobox').filter({ hasText: 'Type' })).toContainText(template.task!);
	await expect(page).toHaveURL(/#\/buckets\/b3\/$/);
	const task = await sentBody(page, 'POST', () => create.getByRole('button', { name: 'Save' }).click());
	expect(task).toMatchObject({ type: template.task, bucket: 'b3', settings: { tag: 'Sleep' } });
});

test('loads more buckets, and reloads only the first page later', async ({ page, backend }) => {
	const all = Array.from({ length: 12 }, (_, i) => ({ '@id': `x${i + 1}`, label: `Bucket ${i + 1}`, size: 1 }));
	backend.on('GET', '/users/u1/buckets/', (_request, url) => {
		const offset = Number(url.searchParams.get('offset'));
		return { body: { total: all.length, buckets: all.slice(offset, offset + 10) } };
	});
	backend.on('GET', '/buckets/x12', { body: { ...bucket, '@id': 'x12', label: 'Bucket 12' } });
	backend.on('GET', '/buckets/x12/', (_request, url) => search(url));

	await page.goto('/');
	await page.locator('.v-app-bar-nav-icon').click();
	const drawer = page.getByRole('navigation');
	const items = drawer.getByRole('link').filter({ hasText: /^Bucket \d+/ });
	await expect(items).toHaveCount(10);
	await drawer.getByText('Load more...').click();
	await expect(items).toHaveCount(12);

	// Returning home reloads the list from the first page instead of appending a page again.
	await items.filter({ hasText: 'Bucket 12' }).click();
	await expect(page).toHaveURL(/#\/buckets\/x12\/$/);
	await page.goBack();
	await expect(items).toHaveCount(10);
	await expect(drawer.getByText('Load more...')).toBeVisible();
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
