import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { apiResponse, vuetify } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { alertKey, useAlert } from '../../composables/useAlert';
import { authKey } from '../../composables/useAuth';
import DashboardPage from '../DashboardPage.vue';

describe('DashboardPage', () => {
	it.each([
		['listing tasks', () => Promise.reject(new ApiError(503, null)), "Couldn't refresh this bucket's tasks. Try again later or contact support."],
		[
			'fetching a task',
			(url: string) => (url.endsWith('/tasks/') ? Promise.resolve(apiResponse({ tasks: [{ '@id': 't1' }] })) : Promise.reject(new TypeError('Failed to fetch'))),
			"Couldn't refresh a task. Try again later or contact support.",
		],
	])('shows an alert when %s fails', async (_, get, message) => {
		vi.spyOn(api, 'get').mockImplementation(get as never);
		const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/buckets/:bucketId/', component: DashboardPage }] });
		await router.push('/buckets/b1/');
		const alertApi = useAlert();
		const wrapper = mount(DashboardPage, {
			global: { plugins: [router, vuetify], provide: { [alertKey as symbol]: alertApi, [authKey as symbol]: { user: { value: null } } } },
		});
		await flushPromises();

		const vm = wrapper.vm as unknown as { run: () => Promise<void>; loading: boolean };
		await vm.run();

		expect(alertApi.alert.value).toMatchObject({ message, level: 'error' });
		expect(vm.loading).toBe(false);
	});
});
