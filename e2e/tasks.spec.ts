import { expect, sentBody, test } from './fixtures';

const task = { '@id': 't1', type: 'fitbit', status: 'ok', completed: '2026-11-20T07:00:00.000Z' };

test.beforeEach(async ({ backend }) => {
	backend.on('GET', '/buckets/b1/tasks/', { body: { total: 1, tasks: [task] } });
});

test('authorizes a task in a popup and reruns it', async ({ page, backend, baseURL }) => {
	// The first run needs credentials; once authorized, the task runs without asking again.
	let authorized = false;
	backend.on('GET', '/tasks/t1', () => (authorized ? { body: task } : { body: task, headers: { 'X-Credentials': 'fitbit' } }));
	// The provider would redirect to the app's credentials callback; skip straight to it.
	backend.on('POST', '/credentials/', { body: { '@id': 'c1', authorizationUrl: `${baseURL}/#/credentials/c1?code=abc` } });
	backend.on('POST', '/credentials/c1', () => {
		authorized = true;
		return {};
	});

	await page.goto('/#/buckets/b1/');
	expect(await sentBody(page, 'POST', () => page.getByTitle('Refresh').click())).toEqual({ type: 'fitbit' });
	await expect(page.getByText('fitbit requires authorization')).toBeVisible();

	const popup = page.waitForEvent('popup');
	await page.getByRole('button', { name: 'Authorize' }).click();
	const callback = await popup;
	const rerun = page.waitForRequest((r) => r.url().endsWith('/tasks/t1'));
	await callback.waitForEvent('close');
	await rerun;
	expect(authorized).toBe(true);
});

test('lists, runs, deletes and creates tasks', async ({ page, backend }) => {
	backend.on('GET', '/tasks/t1', { body: task });
	backend.on('DELETE', '/tasks/t1', {});
	backend.on('POST', '/tasks/', { status: 201, body: { '@id': 't2' } });
	backend.on('GET', '/tasks/t2', { body: { '@id': 't2', type: 'demo' } });

	await page.goto('/#/buckets/b1/');
	await page.getByTitle('More...').click();
	await page.getByRole('listitem').filter({ hasText: 'Tasks...' }).click();
	const dialog = page.getByRole('dialog');
	const row = dialog.getByRole('row').filter({ hasText: 'fitbit' });
	await expect(row).toContainText('ran');

	const run = page.waitForRequest((r) => r.url().endsWith('/tasks/t1'));
	await row.hover();
	await row.getByTitle('Run').click();
	await run;
	await row.hover();
	await sentBody(page, 'DELETE', () => row.getByTitle('Delete').click());

	await dialog.getByTitle('Create Task...').click();
	const create = page.getByRole('dialog').filter({ hasText: 'Type' });
	// A new task runs right away.
	const ranNew = page.waitForRequest((r) => r.url().endsWith('/tasks/t2'));
	const body = await sentBody(page, 'POST', () => create.getByRole('button', { name: 'Save' }).click());
	expect(body).toEqual({ type: 'demo', bucket: 'b1', settings: { tag: 'demo' } });
	await ranNew;
});
