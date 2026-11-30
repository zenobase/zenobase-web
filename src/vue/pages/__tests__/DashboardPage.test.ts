import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { vuetify } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { alertKey, useAlert } from '../../composables/useAlert';
import { authKey } from '../../composables/useAuth';
import DashboardPage from '../DashboardPage.vue';

describe('DashboardPage', () => {
	it('shows an alert when listing tasks fails', async () => {
		vi.spyOn(api, 'get').mockRejectedValue(new ApiError(503, null));
		const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/buckets/:bucketId/', component: DashboardPage }] });
		await router.push('/buckets/b1/');
		const alertApi = useAlert();
		const wrapper = mount(DashboardPage, {
			global: { plugins: [router, vuetify], provide: { [alertKey as symbol]: alertApi, [authKey as symbol]: { user: { value: null } } } },
		});
		await flushPromises();

		const vm = wrapper.vm as unknown as { run: () => Promise<void>; loading: boolean };
		await vm.run();

		expect(alertApi.alert.value).toMatchObject({ message: "Couldn't refresh this bucket's tasks. Try again later or contact support.", level: 'error' });
		expect(vm.loading).toBe(false);
	});
});
