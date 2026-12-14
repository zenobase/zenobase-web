import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chunkLoadOutcome, isChunkLoadError, isRecoveredChunkLoadError, recoverFromChunkLoadError } from '../chunkLoadError';

const cssError = () => new Error('Unable to preload CSS for https://zenobase.com/assets/DashboardPage-2RUETth4.css');

describe('chunkLoadError', () => {
	let reload: ReturnType<typeof vi.fn<() => void>>;
	let onLine: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		sessionStorage.clear();
		window.history.replaceState(null, '', '/#/');
		reload = vi.fn<() => void>();
		onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('recognizes chunk load errors from each browser and Vite', () => {
		expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://zenobase.com/assets/A.js'))).toBe(true);
		expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://zenobase.com/assets/A.js'))).toBe(true);
		expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
		expect(isChunkLoadError(cssError())).toBe(true);
		expect(isChunkLoadError(new Error('Something else'))).toBe(false);
		expect(isChunkLoadError('Unable to preload CSS')).toBe(false);
	});

	it('loads the target page from scratch and marks the error as recovered', () => {
		const pushState = vi.spyOn(window.history, 'pushState');
		const error = cssError();

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('reloading');

		expect(pushState).toHaveBeenCalledWith(null, '', 'http://localhost:3000/#/buckets/b1/');
		expect(reload).toHaveBeenCalledOnce();
		expect(chunkLoadOutcome(error)).toBe('reloading');
		expect(isRecoveredChunkLoadError(error)).toBe(true);
	});

	it("doesn't push a history entry when already on the target page", () => {
		const pushState = vi.spyOn(window.history, 'pushState');

		expect(recoverFromChunkLoadError(cssError(), '#/', reload)).toBe('reloading');

		expect(pushState).not.toHaveBeenCalled();
		expect(reload).toHaveBeenCalledOnce();
	});

	it('reports a second failure within the cooldown instead of reloading again', () => {
		recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload);
		const error = cssError();

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('failed');

		expect(reload).toHaveBeenCalledOnce();
		expect(isRecoveredChunkLoadError(error)).toBe(false);
	});

	it('reloads again once the cooldown has passed', () => {
		sessionStorage.setItem('chunkReloadAt', String(Date.now() - 31_000));

		expect(recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload)).toBe('reloading');
	});

	it("doesn't reload without sessionStorage, since nothing would stop a loop", () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('QuotaExceededError');
		});

		expect(recoverFromChunkLoadError(cssError(), '#/buckets/b1/', reload)).toBe('failed');
		expect(reload).not.toHaveBeenCalled();
	});

	it('neither reloads nor reports while offline', () => {
		onLine.mockReturnValue(false);
		const error = cssError();

		expect(recoverFromChunkLoadError(error, '#/buckets/b1/', reload)).toBe('offline');

		expect(reload).not.toHaveBeenCalled();
		expect(isRecoveredChunkLoadError(error)).toBe(true);
	});

	it('knows nothing about errors it never handled', () => {
		expect(chunkLoadOutcome(cssError())).toBeUndefined();
		expect(isRecoveredChunkLoadError(null)).toBe(false);
	});
});
