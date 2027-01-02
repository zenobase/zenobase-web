import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiResponse } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { runTask } from '../runTask';

const URL = 'https://last.example/auth';

/** Settles a new refresh right away, with `credentials` answering the request for new ones, if any. */
function settled(refresh: Record<string, unknown>, credentials?: Record<string, unknown> | ApiError) {
	return vi.spyOn(api, 'post').mockImplementation((url) => {
		if (url === '/refreshes/') return Promise.resolve(apiResponse({ '@id': 'r1', ...refresh }));
		return credentials instanceof ApiError ? Promise.reject(credentials) : Promise.resolve(apiResponse(credentials));
	});
}

afterEach(() => {
	localStorage.clear();
	vi.useRealTimers();
});

describe('runTask', () => {
	it('polls a new refresh until it settles', async () => {
		vi.useFakeTimers();
		const post = vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'r1', state: 'queued' }, { 'Retry-After': '5' }));
		const get = vi
			.spyOn(api, 'get')
			.mockResolvedValueOnce(apiResponse({ '@id': 'r1', state: 'running' }))
			.mockRejectedValueOnce(new TypeError('Failed to fetch'))
			.mockResolvedValueOnce(apiResponse({ '@id': 'r1', state: 'succeeded' }));

		const result = runTask('t1');
		await vi.advanceTimersByTimeAsync(4999);
		expect(post).toHaveBeenCalledWith('/refreshes/', { task: 't1' });
		expect(get).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(get).toHaveBeenCalledExactlyOnceWith('/refreshes/r1');
		await vi.advanceTimersByTimeAsync(4000);

		expect(await result).toEqual({ outcome: 'ran' });
	});

	it('gives up on a slow refresh after a minute', async () => {
		vi.useFakeTimers();
		vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'r1', state: 'queued' }));
		const get = vi.spyOn(api, 'get').mockResolvedValue(apiResponse({ '@id': 'r1', state: 'running' }));

		const result = runTask('t1');
		await vi.advanceTimersByTimeAsync(60_000);

		expect(await result).toMatchObject({ outcome: 'pending' });
		expect(get).toHaveBeenCalledTimes(30);
	});

	it('links to the authorization page of incomplete credentials', async () => {
		settled({ type: 'withings-steps', state: 'failed', error: 'incomplete-credentials', authorizationUrl: URL });

		expect(await runTask('t1')).toEqual({ outcome: 'authorize', type: 'withings-steps', url: URL });
	});

	it.each([
		['remembers the id of new credentials for the callback', { '@id': 'c1', authorizationUrl: URL }, { outcome: 'authorize', type: 'withings', url: URL }, 'c1'],
		[
			'does not remember credentials the authorization URL already carries',
			{ '@id': 'c1', authorizationUrl: `${URL}?state=c1` },
			{ outcome: 'authorize', type: 'withings', url: `${URL}?state=c1` },
			null,
		],
		['reports credentials that need no authorization', { '@id': 'c1' }, { outcome: 'credentials' }, null],
		['reports failing to create credentials', new ApiError(500, null), { outcome: 'failed', message: "Can't create credentials." }, null],
	])('%s', async (_, credentials, result, remembered) => {
		const post = settled({ state: 'failed', error: 'missing-credentials', credentials: 'withings' }, credentials);

		expect(await runTask('t1')).toEqual(result);
		expect(post).toHaveBeenCalledWith('/credentials/', { type: 'withings' });
		expect(localStorage.getItem('credentials')).toBe(remembered);
	});

	it.each([
		[{ error: 'quota' }, "Couldn't refresh a task. Insufficient quota?"],
		[{ error: 'access-refused', message: 'Last.fm refused access: Pro Required' }, "Couldn't refresh a task. Last.fm refused access: Pro Required"],
		[{ error: 'unavailable' }, "Couldn't refresh a task. Try again later or contact support."],
	])('explains a failed refresh (%j)', async (failure, message) => {
		settled({ state: 'failed', ...failure });

		expect(await runTask('t1')).toEqual({ outcome: 'failed', message });
	});

	it.each([
		[new ApiError(409, null), "Couldn't refresh a task."],
		[new ApiError(404, null), "Couldn't refresh a task. Try again later or contact support."],
		[new ApiError(502, null), "Couldn't refresh a task. Try again later or contact support."],
		[new TypeError('Failed to fetch'), "Couldn't refresh a task. Try again later or contact support."],
	])('explains a failed request (%s)', async (error, message) => {
		vi.spyOn(api, 'post').mockRejectedValue(error);

		expect(await runTask('t1')).toEqual({ outcome: 'failed', message });
	});
});
