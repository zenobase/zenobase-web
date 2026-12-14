import { describe, expect, it, vi } from 'vitest';
import type { RouteLocationNormalized } from 'vue-router';
import { chunkLoadOutcome } from '../chunkLoadError';
import router from '../router';

describe('router', () => {
	const scroll = (to: Partial<RouteLocationNormalized>, saved: { left: number; top: number } | null = null) =>
		router.options.scrollBehavior!(to as RouteLocationNormalized, {} as RouteLocationNormalized, saved);

	it('restores the saved position, else scrolls to the top unless a section handles it', () => {
		expect(scroll({ params: {} }, { left: 0, top: 120 })).toEqual({ left: 0, top: 120 });
		expect(scroll({ params: { section: 'events' } })).toBe(false);
		expect(scroll({ params: {} })).toEqual({ top: 0 });
	});

	it('titles the page after the route', async () => {
		router.addRoute({ path: '/titled', component: { render: () => null }, meta: { title: 'Titled' } });

		await router.push('/titled');
		expect(document.title).toBe('Titled | Zenobase');

		await router.push('/terms');
		expect(document.title).toBe('Zenobase');
	});

	it('handles a lazy route that fails to load', async () => {
		vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); // offline, so it doesn't reload the test page
		const error = new Error('Unable to preload CSS for /assets/Broken.css');
		router.addRoute({ path: '/broken', component: () => Promise.reject(error) });

		await expect(router.push('/broken')).rejects.toBe(error);
		expect(chunkLoadOutcome(error)).toBe('offline');
		vi.restoreAllMocks();
	});
});
