import { expect, test, user } from './fixtures';

test.describe('signed out', () => {
	test.use({ loggedIn: false });

	test('signs in and lists buckets', async ({ page }) => {
		await page.goto('/');
		const tokenRequest = page.waitForRequest('**/localauth0/oauth/token');
		await page.getByText('sign in', { exact: true }).click();

		expect((await tokenRequest).postDataJSON()).toMatchObject({ grant_type: 'authorization_code', code: 'e2e-code' });
		await expect(page.getByRole('button', { name: user.name })).toBeVisible();
		expect(new URL(page.url()).search).toBe('');

		await page.locator('.v-app-bar-nav-icon').click();
		const drawer = page.locator('.v-navigation-drawer');
		await expect(drawer.getByRole('link', { name: /Sleep/ })).toBeVisible();
		await expect(drawer.getByRole('link', { name: /Workouts/ })).toBeVisible();
	});
});

test('signs out', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: user.name }).click();
	await page.getByText('Sign out').click();
	await expect(page.getByText('sign in', { exact: true })).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
});

test('signs in again when the session has expired', async ({ page, backend }) => {
	backend.expectedErrors.push(/status of 401/);
	let expired = true;
	backend.on('GET', '/who', () => {
		if (!expired) return { body: user };
		expired = false;
		return { status: 401 };
	});
	const tokenRequest = page.waitForRequest('**/localauth0/oauth/token');
	await page.goto('/');
	await tokenRequest;
	await expect(page.getByRole('button', { name: user.name })).toBeVisible();
});
