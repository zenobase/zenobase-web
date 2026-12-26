import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiResponse } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { runTask } from '../runTask';

const task = (headers: Record<string, string> = {}) => vi.spyOn(api, 'get').mockResolvedValue(apiResponse({ type: 'withings-steps' }, headers));

afterEach(() => localStorage.clear());

describe('runTask', () => {
	it.each([[{}], [{ Link: 'rel="authorize"' }]])('reports a plain run with headers %j', async (headers) => {
		const get = task(headers);

		expect(await runTask('t1')).toEqual({ outcome: 'ran' });
		expect(get).toHaveBeenCalledWith('/tasks/t1');
	});

	it('links to the authorization page from the Link header', async () => {
		task({ Link: '<https://last.example/auth>; rel="authorize"' });

		expect(await runTask('t1')).toEqual({ outcome: 'authorize', type: 'withings-steps', url: 'https://last.example/auth' });
	});

	it('creates credentials and remembers their id for the callback', async () => {
		task({ 'X-Credentials': 'withings' });
		const post = vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'c1', authorizationUrl: 'https://withings.example/auth' }));

		expect(await runTask('t1')).toEqual({ outcome: 'authorize', type: 'withings', url: 'https://withings.example/auth' });
		expect(post).toHaveBeenCalledWith('/credentials/', { type: 'withings' });
		expect(localStorage.getItem('credentials')).toBe('c1');
	});

	it('does not remember credentials the authorization URL already carries', async () => {
		task({ 'X-Credentials': 'withings' });
		vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'c1', authorizationUrl: 'https://withings.example/auth?state=c1' }));

		await runTask('t1');

		expect(localStorage.getItem('credentials')).toBeNull();
	});

	it('reports credentials that need no authorization', async () => {
		task({ 'X-Credentials': 'withings' });
		vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'c1' }));

		expect(await runTask('t1')).toEqual({ outcome: 'credentials' });
	});

	it('reports failing to create credentials', async () => {
		task({ 'X-Credentials': 'withings' });
		vi.spyOn(api, 'post').mockRejectedValue(new ApiError(500, null));

		expect(await runTask('t1')).toEqual({ outcome: 'failed', message: "Can't create credentials." });
	});

	it.each([
		[new ApiError(403, null), "Couldn't refresh a task. Insufficient quota?"],
		[new ApiError(424, { message: 'Last.fm refused access: Pro Required' }), "Couldn't refresh a task. Last.fm refused access: Pro Required"],
		[new ApiError(409, null), "Couldn't refresh a task."],
		[new ApiError(502, null), "Couldn't refresh a task. Try again later or contact support."],
		[new TypeError('Failed to fetch'), "Couldn't refresh a task. Try again later or contact support."],
	])('explains a failed run (%s)', async (error, message) => {
		vi.spyOn(api, 'get').mockRejectedValue(error);

		expect(await runTask('t1')).toEqual({ outcome: 'failed', message });
	});
});
