import { describe, expect, it } from 'vitest';
import type { RouteLocationNormalized } from 'vue-router';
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
});
