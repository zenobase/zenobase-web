import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createVuetify } from 'vuetify';
import type { User } from '../../types';
import App from '../App.vue';
import api from '../api';
import { recoverFromChunkLoadError } from '../chunkLoadError';
import type { AlertApi } from '../composables/useAlert';
import type { AuthApi } from '../composables/useAuth';
import productionRouter from '../router';
import { apiResponse } from './mount';

const vuetify = createVuetify();

// Mock the fetch API for whoami
globalThis.fetch = vi.fn().mockResolvedValue({
	ok: true,
	headers: new Headers({ 'content-type': 'application/json' }),
	json: () => Promise.resolve(null),
});

describe('App', () => {
	it('mounts without error', () => {
		const router = createRouter({
			history: createMemoryHistory(),
			routes: productionRouter.getRoutes(),
		});
		const wrapper = mount(App, {
			global: {
				plugins: [router, vuetify],
			},
		});
		expect(wrapper.exists()).toBe(true);
	});

	it('replaces rather than appends the list when reloading after "Load more"', async () => {
		const page = (offset: number) => Array.from({ length: offset ? 5 : 10 }, (_, i) => ({ '@id': `b${offset + i}`, label: `B${offset + i}` }));
		const get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
			const offset = Number(new URLSearchParams(url.split('?')[1]).get('offset'));
			return apiResponse({ total: 15, buckets: page(offset) });
		});
		const stub = { render: () => null };
		const router = createRouter({
			history: createMemoryHistory(),
			routes: [
				{ path: '/', component: stub },
				{ path: '/other', component: stub },
			],
		});
		await router.push('/other');
		const wrapper = mount(App, { global: { plugins: [router, vuetify] } });
		const vm = wrapper.vm as unknown as { auth: AuthApi; buckets: unknown[]; loadMore: () => void };
		await flushPromises();
		vm.auth.user.value = { '@id': 'u1' } as User;
		await flushPromises();
		vm.loadMore();
		vm.loadMore(); // a double click must not fetch the same page twice
		await flushPromises();
		expect(vm.buckets).toHaveLength(15);

		await router.push('/');
		await flushPromises();
		expect(get).toHaveBeenLastCalledWith(expect.stringContaining('offset=0'));
		expect(vm.buckets).toHaveLength(10);
	});

	it('validates the view filter', () => {
		const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] });
		const wrapper = mount(App, { global: { plugins: [router, vuetify] } });
		const vm = wrapper.vm as unknown as { createViewFilter: string; createViewFilterValid: boolean };
		const valid = (filter: string) => {
			vm.createViewFilter = filter;
			return vm.createViewFilterValid;
		};

		expect([valid(''), valid('tag:sleep|rating:[3..5]'), valid('tag:sleep|sleep')]).toEqual([true, true, false]);
	});

	it.each([
		[false, "Couldn't load the page. Check your connection and try again."],
		[true, "Couldn't load the page. Please reload and try again."],
	])('tells the user when a page fails to load and is not reloaded (online: %s)', async (online, message) => {
		vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
		sessionStorage.setItem('chunkReloadAt', String(Date.now())); // already reloaded, so don't again
		const router = createRouter({
			history: createMemoryHistory(),
			routes: [
				{ path: '/', component: { render: () => null } },
				{ path: '/broken', component: () => Promise.reject(new Error('Unable to preload CSS for /assets/Broken.css')) },
			],
		});
		// stands in for the production router's handler
		router.onError((error) => recoverFromChunkLoadError(error, '#/broken', vi.fn()));
		const wrapper = mount(App, { global: { plugins: [router, vuetify] } });
		const vm = wrapper.vm as unknown as { alertApi: AlertApi };

		await router.push('/broken').catch(() => {});
		await flushPromises();

		expect(vm.alertApi.alert.value).toMatchObject({ message, level: 'error' });
		vi.restoreAllMocks();
		sessionStorage.clear();
	});
});
