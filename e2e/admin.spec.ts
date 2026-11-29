import { expect, test, user } from './fixtures';

test('lists and undoes journal commands, and lists users', async ({ page, backend }) => {
	backend.on('GET', '/status', { body: { nodes: 1, health: 'GREEN' } });
	backend.on('GET', '/journal/', { body: { total: 1, commands: [{ '@id': 'c1', principal: user['@id'], label: 'Created an event', timestamp: '2026-11-20T07:00:00.000Z' }] } });
	backend.on('GET', `/users/${user['@id']}`, { body: user });
	backend.on('POST', '/journal/', {});
	backend.on('GET', '/users/', { body: { total: 1, users: [user] } });

	await page.goto('/admin/');
	const row = page.getByRole('row').filter({ hasText: 'Created an event' });
	await expect(row).toContainText(user.name);

	await row.hover();
	await row.getByTitle('Undo').click();
	const request = page.waitForRequest((r) => r.method() === 'POST');
	await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
	expect((await request).postDataJSON()).toEqual({ undo: 'c1' });

	await page.getByRole('navigation').getByRole('listitem').filter({ hasText: 'Users' }).click();
	await expect(page.getByRole('row').filter({ hasText: user.email })).toContainText(user.name);
});
