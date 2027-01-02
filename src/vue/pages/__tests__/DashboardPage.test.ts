import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import type { Bucket } from '../../../types';
import { apiResponse, vuetify } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import { alertKey, useAlert } from '../../composables/useAlert';
import { authKey } from '../../composables/useAuth';
import DashboardPage from '../DashboardPage.vue';

interface DashboardPageState {
	run(): Promise<void>;
	runTask(id: string): Promise<boolean>;
	saveBucket(): Promise<void>;
	removeEvent(id: string): Promise<void>;
	onWidgetRemoved(): void;
	editingWidgetSettings: { id: string } | null;
	editingWidgetType: string;
	bucket: Bucket | null;
	dirty: boolean;
	message: string;
	loading: boolean;
	canManage: boolean;
	editable: boolean;
}

const bucket = (overrides: Partial<Bucket> = {}): Bucket => ({
	'@id': 'b1',
	roles: [{ principal: 'u1', role: 'owner' }],
	widgets: [{ id: 'w1', type: 'list', placement: 'top' }],
	...overrides,
});

const bucketWith = (b: Bucket) => (url: string) => Promise.resolve(apiResponse(url === '/buckets/b1' ? b : {}));

function deferred() {
	let resolve!: (value: unknown) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

async function mountPage(get: (url: string) => Promise<unknown> = bucketWith(bucket()), userId: string | null = 'u1') {
	vi.spyOn(api, 'get').mockImplementation(get as never);
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: '/', component: { render: () => null } },
			{ path: '/buckets/:bucketId/', component: DashboardPage },
		],
	});
	await router.push('/buckets/b1/');
	const alertApi = useAlert();
	const auth = { user: ref(userId ? { '@id': userId } : null) };
	const wrapper = mount(RouterView, {
		global: { plugins: [router, vuetify], provide: { [alertKey as symbol]: alertApi, [authKey as symbol]: auth }, stubs: { teleport: true } },
	});
	await flushPromises();
	return { wrapper, vm: wrapper.findComponent(DashboardPage).vm as unknown as DashboardPageState, alertApi, router };
}

describe('DashboardPage', () => {
	it.each([
		['listing tasks', () => Promise.reject(new ApiError(503, null)), "Couldn't refresh this bucket's tasks. Try again later or contact support."],
		['refreshing a task', () => Promise.resolve(apiResponse({ tasks: [{ '@id': 't1' }] })), "Couldn't refresh a task. Try again later or contact support."],
	])('shows an alert when %s fails', async (_, get, message) => {
		const { vm, alertApi } = await mountPage();
		vi.mocked(api.get).mockImplementation(get as never);
		vi.spyOn(api, 'post').mockRejectedValue(new TypeError('Failed to fetch'));

		await vm.run();

		expect(alertApi.alert.value).toMatchObject({ message, level: 'error' });
		expect(vm.loading).toBe(false);
	});

	it('offers to authorize a task, and stops there', async () => {
		const { vm, alertApi } = await mountPage();
		vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 'r1', type: 'lastfm-tracks', state: 'failed', error: 'incomplete-credentials', authorizationUrl: 'https://last.example/auth' }));

		expect(await vm.runTask('t1')).toBe(true);
		expect(alertApi.alert.value).toMatchObject({ message: 'lastfm-tracks requires authorization', action: { label: 'Authorize', url: 'https://last.example/auth' } });
	});

	it.each([
		['an owner', 'u1', {}, true, true],
		['a contributor', 'u1', { roles: [{ principal: 'u1', role: 'contributor' }] }, true, true],
		['a viewer', 'u1', { roles: [{ principal: 'u1', role: 'viewer' }] }, false, false],
		['another user', 'u2', {}, false, false],
		['an owner of an archived bucket', 'u1', { archived: true }, true, false],
		['a signed out user', null, {}, false, false],
	])('lets %s manage (%s) and edit', async (_, userId, overrides, canManage, editable) => {
		const { vm } = await mountPage(bucketWith(bucket(overrides as Partial<Bucket>)), userId);

		expect([vm.canManage, vm.editable]).toEqual([canManage, editable]);
	});

	it('leaves out widgets of an unknown type', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { vm } = await mountPage(
			bucketWith(
				bucket({
					widgets: [
						{ id: 'w1', type: 'list' },
						{ id: 'w2', type: 'bogus' },
					],
				}),
			),
		);

		expect(vm.bucket?.widgets?.map((w) => w.id)).toEqual(['w1']);
		expect(warn).toHaveBeenCalledWith('Unknown widget type: bogus');
	});

	it('keeps the last widget', async () => {
		const { vm, alertApi } = await mountPage();
		vm.editingWidgetSettings = { id: 'w1' };
		vm.editingWidgetType = 'list';

		vm.onWidgetRemoved();

		expect(vm.bucket?.widgets).toHaveLength(1);
		expect(alertApi.alert.value).toMatchObject({ message: 'Cannot remove the last widget.', level: 'error' });
	});

	it('holds the tab height while a newly selected widget loads', async () => {
		let respond: (value: unknown) => void = () => {};
		const b = bucket({
			widgets: [
				{ id: 'w1', type: 'list', placement: 'top', label: 'One' },
				{ id: 'w2', type: 'list', placement: 'top', label: 'Two' },
			],
		});
		const { wrapper } = await mountPage((url) => {
			if (url === '/buckets/b1') return Promise.resolve(apiResponse(b));
			if (decodeURIComponent(url).includes('id:w2'))
				return new Promise((resolve) => {
					respond = resolve;
				});
			return Promise.resolve(apiResponse({ total: 1 }));
		});
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
		const win = () => wrapper.find<HTMLElement>('.widget-window').element;

		await wrapper
			.findAll('.v-tab')
			.find((t) => t.text() === 'Two')!
			.trigger('click');
		await flushPromises();
		expect(win().style.minHeight).toBe('300px');

		respond(apiResponse({ total: 1 }));
		await flushPromises();
		expect(win().style.minHeight).toBe('');
	});

	it('requests nothing more once the user has left before the bucket loaded', async () => {
		const loading = deferred();
		const { router } = await mountPage(() => loading.promise);

		await router.push('/');
		loading.resolve(apiResponse(bucket()));
		await flushPromises();

		expect(vi.mocked(api.get).mock.calls).toEqual([['/buckets/b1']]);
	});

	it.each([
		['response', (b1: ReturnType<typeof deferred>) => b1.resolve(apiResponse(bucket()))],
		['error', (b1: ReturnType<typeof deferred>) => b1.reject(new ApiError(404, null))],
	])('ignores a late %s for the previous bucket', async (_, settle) => {
		const b1 = deferred();
		const { vm, router } = await mountPage((url) => (url === '/buckets/b1' ? b1.promise : Promise.resolve(apiResponse(url === '/buckets/b2' ? bucket({ '@id': 'b2' }) : {}))));

		await router.push('/buckets/b2/');
		await flushPromises();
		settle(b1);
		await flushPromises();

		expect(vm.bucket?.['@id']).toBe('b2');
		expect(vm.message).toBe('');
	});

	it('keeps unsaved changes when a save of the previous bucket completes', async () => {
		const put = deferred();
		vi.spyOn(api, 'put').mockReturnValue(put.promise as never);
		const { vm, router } = await mountPage((url) => Promise.resolve(apiResponse(bucket({ '@id': url.split('/')[2], version: 1 }))));
		const saved = vm.saveBucket();

		await router.push('/buckets/b2/');
		await flushPromises();
		vm.dirty = true;
		put.resolve(apiResponse(null));
		await saved;

		expect(vm.bucket).toMatchObject({ '@id': 'b2', version: 1 });
		expect(vm.dirty).toBe(true);
	});

	it.each([
		[404, "Can't retrieve this bucket."],
		[500, "Couldn't retrieve this bucket. Try again later or contact support."],
	])('explains a bucket that cannot be loaded (%d)', async (status, message) => {
		const { vm } = await mountPage(() => Promise.reject(new ApiError(status, null)));

		expect(vm.message).toBe(message);
	});

	it.each([
		[409, "Can't save this bucket."],
		[500, "Couldn't save this bucket. Try again later or contact support."],
	])('explains a bucket that cannot be saved (%d)', async (status, message) => {
		const { vm, alertApi } = await mountPage();
		vi.spyOn(api, 'put').mockRejectedValue(new ApiError(status, null));

		await vm.saveBucket();

		expect(alertApi.alert.value).toMatchObject({ message, level: 'error' });
	});

	it.each([
		[404, "Can't delete the event."],
		[500, "Couldn't delete the event. Try again later or contact support."],
	])('explains an event that cannot be deleted (%d)', async (status, message) => {
		const { vm, alertApi } = await mountPage();
		vi.spyOn(api, 'del').mockRejectedValue(new ApiError(status, null));

		await vm.removeEvent('e1');

		expect(alertApi.alert.value).toMatchObject({ message, level: 'error' });
	});
});
