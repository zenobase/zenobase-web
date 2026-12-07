import { expect, openWidget, test, user } from '../fixtures';
import bucket from '../fixtures/bucket.json' with { type: 'json' };
import searchResults from '../fixtures/search.json' with { type: 'json' };
import { markers, seriesAt, stubGoogleMaps } from '../googleMaps';

const locations = searchResults['map:map'].map((p) => ({ lat: p.lat, lng: p.lon }));

test.beforeEach(async ({ page, context }) => {
	await page.clock.setFixedTime('2026-11-25T12:00:00-08:00');
	await stubGoogleMaps(context);
});

for (const widget of bucket.widgets) {
	test(widget.type, async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		const { tab, content } = await openWidget(page, widget.label);
		await expect(content.locator('.loading-state')).toHaveCount(0);
		if (widget.type === 'map') await expect.poll(() => markers(page)).toHaveLength(locations.length);
		if (widget.type === 'heatmap') await expect.poll(() => seriesAt(page, content.locator(`[id="${widget.id}-map"]`), locations)).toEqual(locations.map(() => 'A'));
		const panel = page.locator('.widget-panel').filter({ has: tab });
		// Focusing the tab sometimes scrolls the tab bar by 1px.
		await panel.locator('.v-slide-group__container').evaluate((el) => el.scrollTo(0, 0));
		await expect(panel).toHaveScreenshot(`${widget.type}.png`);
	});
}

for (const [name, viewport] of [
	['dashboard', undefined],
	['dashboard-mobile', { width: 390, height: 844 }],
] as const) {
	test.describe(() => {
		if (viewport) test.use({ viewport, isMobile: true, hasTouch: true });

		test(name, async ({ page }) => {
			await page.goto('/#/buckets/b1/');
			await expect(page.locator('.loading-state:visible')).toHaveCount(0);
			await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
		});
	});
}

test('bucket list', async ({ page }) => {
	await page.goto('/');
	await page.locator('.v-app-bar-nav-icon').click();
	await expect(page.getByRole('navigation').getByRole('link').filter({ hasText: 'Workouts' })).toBeVisible();
	await expect(page).toHaveScreenshot('bucket-list.png');
});

test('event dialog', async ({ page, backend }) => {
	backend.on('GET', '/buckets/b1/schema', { body: { properties: {} } });
	backend.on('GET', '/buckets/b1/tags/', { body: ['sleep', 'nap'] });
	await page.goto('/#/buckets/b1/');
	await page.getByTitle('Create Event...').click();
	await expect(page).toHaveScreenshot('event-dialog.png');
});

test('settings', async ({ page, backend }) => {
	const id = user['@id'];
	backend.on('GET', `/users/${id}/quota`, { body: { used: 120, limit: 10000 } });
	backend.on('GET', `/users/${id}/passkeys`, { body: [] });
	backend.on('GET', `/users/${id}/external-clients/`, { body: { total: 0, external_clients: [] } });
	backend.on('GET', `/users/${id}/credentials/`, { body: { total: 0, items: [] } });
	await page.goto('/#/settings');
	await expect(page.getByText('120 / 10,000 events')).toBeVisible();
	await expect(page).toHaveScreenshot('settings.png', { fullPage: true });
});

test('admin', async ({ page, backend }) => {
	backend.on('GET', '/status', { body: { nodes: 1, health: 'GREEN' } });
	backend.on('GET', '/journal/', { body: { total: 1, commands: [{ '@id': 'c1', principal: user['@id'], label: 'Created an event', timestamp: '2026-11-20T07:00:00.000Z' }] } });
	backend.on('GET', `/users/${user['@id']}`, { body: user });
	await page.goto('/admin/');
	await expect(page.getByRole('row').filter({ hasText: 'Created an event' })).toContainText(user.name);
	await expect(page).toHaveScreenshot('admin.png');
});
