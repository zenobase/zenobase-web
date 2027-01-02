import type { Page } from '@playwright/test';
import { expect, sentBody, test, user } from './fixtures';

const created = '2026-11-20T07:00:00.000Z';

/** Confirms the pending admin action and returns the body of the request it sends. */
function confirm(page: Page, method: string) {
	return sentBody(page, method, () => page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click());
}

test.beforeEach(({ backend }) => {
	backend.on('GET', '/status', { body: { nodes: 1, health: 'GREEN' } });
	backend.on('GET', `/users/${user['@id']}`, { body: user });
});

test('lists and undoes journal commands, and lists users', async ({ page, backend }) => {
	backend.on('GET', '/journal/', { body: { total: 1, commands: [{ '@id': 'c1', principal: user['@id'], label: 'Created an event', timestamp: created }] } });
	backend.on('POST', '/journal/', {});
	backend.on('GET', '/users/', { body: { total: 1, users: [user] } });

	await page.goto('/admin/');
	const row = page.getByRole('row').filter({ hasText: 'Created an event' });
	await expect(row).toContainText(user.name);

	await row.hover();
	await row.getByTitle('Undo').click();
	expect(await confirm(page, 'POST')).toEqual({ undo: 'c1' });

	await page.getByRole('navigation').getByRole('listitem').filter({ hasText: 'Users' }).click();
	await expect(page.getByRole('row').filter({ hasText: user.email })).toContainText(user.name);
});

test('filters on a suspended user', async ({ page, backend }) => {
	const suspended = { ...user, '@id': 'u2', name: 'mallory', email: 'mallory@example.com', suspended: true };
	backend.on('GET', '/users/', { body: { total: 2, users: [user, suspended] } });
	backend.on('GET', '/users/u2', { body: suspended });

	await page.goto('/admin/#/users');
	await page.getByRole('row').filter({ hasText: suspended.email }).getByText(suspended.name, { exact: true }).click();

	await expect(page).toHaveURL(/users\?q=u2$/);
	await expect(page.getByRole('row').filter({ hasText: suspended.email })).toBeVisible();
	await expect(page.getByRole('row').filter({ hasText: user.email })).toHaveCount(0);
});

test('switches to read-only mode', async ({ page, backend }) => {
	backend.on('GET', '/journal/', { body: { total: 0, commands: [] } });
	backend.on('POST', '/status', {});
	await page.goto('/admin/');
	await page.getByTitle('in normal mode').click();
	expect(await confirm(page, 'POST')).toEqual({ read_only: true });
});

test('lists and deletes buckets', async ({ page, backend }) => {
	backend.on('GET', '/buckets/', { body: { total: 1, buckets: [{ '@id': 'b1', roles: [{ principal: user['@id'], role: 'owner' }], size: 42, created }] } });
	backend.on('GET', '/events/', { body: { total: 42 } });
	backend.on('DELETE', '/buckets/b1', {});

	await page.goto('/admin/#/buckets');
	const row = page.getByRole('row').filter({ hasText: 'b1' });
	await expect(row).toContainText(user.name);
	await expect(page.getByRole('row').filter({ hasText: 'Total' })).toContainText('42');

	await row.hover();
	await row.getByTitle('Delete').click();
	await confirm(page, 'DELETE');
});

test('lists, runs and deletes tasks', async ({ page, backend }) => {
	const task = { '@id': 't1', principal: user['@id'], bucket: 'b1', type: 'fitbit', status: 'ok', created, completed: created };
	backend.on('GET', '/tasks/', { body: { total: 1, tasks: [task] } });
	backend.on('POST', '/refreshes/', { status: 202, body: { '@id': 'r1', state: 'succeeded' } });
	backend.on('DELETE', '/tasks/t1', {});

	await page.goto('/admin/#/tasks');
	const row = page.getByRole('row').filter({ hasText: 'fitbit' });
	await expect(row).toContainText(user.name);

	const run = page.waitForRequest((r) => r.url().endsWith('/refreshes/'));
	await row.hover();
	await row.getByTitle('Run').click();
	await run;
	await row.hover();
	await row.getByTitle('Delete').click();
	await confirm(page, 'DELETE');
});

test('lists scheduler jobs and pauses the scheduler', async ({ page, backend }) => {
	backend.on('GET', '/jobs/', { body: { jobs: [{ label: 'refresh-tasks', begin: '00:00', period: '1h' }] } });
	backend.on('POST', '/status', {});

	await page.goto('/admin/#/scheduler');
	await expect(page.getByRole('row').filter({ hasText: 'refresh-tasks' })).toContainText('1h');
	await page.getByTitle('Pause').click();
	expect(await confirm(page, 'POST')).toEqual({ scheduler_disabled: true });
});

test('lists, creates and deletes snapshots', async ({ page, backend }) => {
	backend.on('GET', '/snapshots/', { body: { total: 1, snapshots: [{ '@id': 's1', state: 'SUCCESS', created, duration: 5000 }] } });
	backend.on('POST', '/snapshots/', {});
	backend.on('DELETE', '/snapshots/s1', {});

	await page.goto('/admin/#/snapshots');
	const row = page.getByRole('row').filter({ hasText: 's1' });
	await expect(row).toContainText('SUCCESS');

	await page.getByTitle('Snapshot').click();
	await confirm(page, 'POST');
	await row.hover();
	await row.getByTitle('Delete').click();
	await confirm(page, 'DELETE');
});
