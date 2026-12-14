import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chunkLoadOutcome, isRecoveredChunkLoadError, recoverFromChunkLoadError } from '../chunkLoadError';

const cssError = () => new Error('Unable to preload CSS for https://zenobase.com/assets/DashboardPage-2RUETth4.css');

describe('recoverFromChunkLoadError', () => {
	const reload = vi.fn<() => void>();

	beforeEach(() => {
		sessionStorage.clear();
		window.history.replaceState(null, '', '/#/');
		reload.mockClear();
	});

	it.each([
		'Failed to fetch dynamically imported module: https://zenobase.com/assets/A.js',
		'error loading dynamically imported module: https://zenobase.com/assets/A.js',
		'Importing a module script failed.',
	])('reloads into the target page on "%s"', (message) => {
		const error = new TypeError(message);

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('reloading');

		expect(window.location.hash).toBe('#/buckets/b1/');
		expect(reload).toHaveBeenCalledOnce();
		expect(isRecoveredChunkLoadError(error)).toBe(true);
	});

	it('ignores other errors', () => {
		const error = new Error('Something else');

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBeUndefined();
		expect(chunkLoadOutcome(error)).toBeUndefined();
		expect(reload).not.toHaveBeenCalled();
	});

	it("doesn't push a history entry when already on the target page", () => {
		const length = window.history.length;

		recoverFromChunkLoadError(cssError(), '#/', reload);

		expect(window.history.length).toBe(length);
		expect(reload).toHaveBeenCalledOnce();
	});

	it('reloads at most once per cooldown, and reports the failures in between', () => {
		recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload);
		const error = cssError();

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('failed');
		expect(isRecoveredChunkLoadError(error)).toBe(false);

		sessionStorage.setItem('chunkReloadAt', String(Date.now() - 31_000));
		expect(recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload)).toBe('reloading');
		expect(reload).toHaveBeenCalledTimes(2);
	});

	it("doesn't reload without sessionStorage, since nothing would stop a loop", () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
			throw new DOMException('QuotaExceededError');
		});

		expect(recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload)).toBe('failed');
		expect(reload).not.toHaveBeenCalled();
	});

	it('neither reloads nor reports while offline', () => {
		vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
		const error = cssError();

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('offline');
		expect(reload).not.toHaveBeenCalled();
		expect(isRecoveredChunkLoadError(error)).toBe(true);
	});
});
