import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

async function expectReadOnly(page: Page) {
	await expect(page.locator('#page-toolbar')).toContainText('Sleep');
	await expect(page.locator('.event-row').first()).toBeVisible();
	await expect(page.getByTitle('Refresh')).toHaveCount(0);
	await expect(page.getByTitle('Create Event...')).toHaveCount(0);
	await expect(page.getByRole('tab', { name: 'Add widget...' })).toHaveCount(0);
	await expect(page.locator('.tab-settings-icon')).toHaveCount(0);
	await page.locator('.event-row').first().hover();
	await expect(page.locator('.event-row').first().getByTitle('Edit')).toHaveCount(0);
}

test('shows a bucket read-only to a viewer', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1', {
		body: {
			...bucket,
			roles: [
				{ principal: 'u2', role: 'owner' },
				{ principal: 'u1', role: 'viewer' },
			],
		},
	});
	await page.goto('/#/buckets/b1/');
	await expectReadOnly(page);
	await expect(page.getByTitle('More...')).toHaveCount(0);
});

test('shows an archived bucket read-only to its owner', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1', { body: { ...bucket, archived: true } });
	await page.goto('/#/buckets/b1/');
	await expectReadOnly(page);
	// The owner can still open the settings, to un-archive or delete it.
	await page.getByTitle('More...').click();
	await expect(page.getByRole('list').filter({ hasText: 'Settings...' })).not.toContainText('Import...');
});
