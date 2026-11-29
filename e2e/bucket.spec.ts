import { expect, test } from './fixtures';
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

	const request = page.waitForRequest((r) => r.method() === 'POST');
	await dialog.getByRole('button', { name: 'Create' }).click();
	expect((await request).postDataJSON()).toEqual({ label: 'Mood', widgets: [] });
	await expect(page).toHaveURL(/#\/buckets\/b3\/$/);
	await expect(page.locator('#page-toolbar')).toContainText('Mood');
});
