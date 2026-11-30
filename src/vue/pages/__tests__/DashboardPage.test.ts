import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { vuetify } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { alertKey, useAlert } from '../../composables/useAlert';
import { authKey } from '../../composables/useAuth';
import DashboardPage from '../DashboardPage.vue';

describe('DashboardPage', () => {
	it.each([
		[404, "Couldn't refresh this bucket's tasks."],
		[503, "Couldn't refresh this bucket's tasks. Try again later or contact support."],
	])('shows an alert when listing tasks fails with %i', async (status, message) => {
		vi.spyOn(api, 'get').mockRejectedValue(new ApiError(status, null));
		const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/buckets/:bucketId/', component: DashboardPage }] });
		await router.push('/buckets/b1/');
		const alertApi = useAlert();
		const wrapper = mount(DashboardPage, {
			global: { plugins: [router, vuetify], provide: { [alertKey as symbol]: alertApi, [authKey as symbol]: { user: { value: null } } } },
		});
		await flushPromises();

		await (wrapper.vm as unknown as { run: () => Promise<void> }).run();

		expect(alertApi.alert.value).toMatchObject({ message, level: 'error' });
		expect((wrapper.vm as unknown as { loading: boolean }).loading).toBe(false);
	});
});
