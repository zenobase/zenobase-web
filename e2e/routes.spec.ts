import { expect, test } from './fixtures';

for (const [path, heading] of [
	['/#/terms', 'Terms of Service'],
	['/#/privacy', 'Privacy Policy'],
	['/#/api', 'API'],
]) {
	test(`renders ${path}`, async ({ page }) => {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
	});
}

test('shows the not-found page for unknown routes', async ({ page }) => {
	await page.goto('/#/no/such/page');
	await expect(page.getByText('Nothing here')).toBeVisible();
	await page.getByRole('button', { name: 'Go home' }).click();
	await expect(page).toHaveURL(/#\/$/);
});

test('stores credentials from an OAuth callback', async ({ page, backend }) => {
	backend.on('POST', '/credentials/c1', {});
	const request = page.waitForRequest((r) => r.method() === 'POST');
	await page.goto('/#/credentials/c1?code=abc&state=xyz');
	expect((await request).postDataJSON()).toEqual({ credentials: { code: 'abc', state: 'xyz' } });
	await expect(page.getByText('Updated credentials.')).toBeVisible();
	await expect(page).toHaveURL(/#\/$/);
});
