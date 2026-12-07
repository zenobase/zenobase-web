import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { apiResponse, mountDialog } from '../../__tests__/mount';
import api, { ApiError } from '../../api';
import CreateTaskDialog from '../CreateTaskDialog.vue';

interface CreateTaskDialogState {
	types: Array<{ id: string }>;
	selectedType: { id: string; disclosure?: string };
	settings: Record<string, unknown>;
	message: string;
	create(): Promise<void>;
}

function open(initialType?: string) {
	return mountDialog<CreateTaskDialogState>(CreateTaskDialog, { bucketId: 'b1', initialType });
}

describe('CreateTaskDialog', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: new Date('2026-05-15T12:00:00Z'), toFake: ['Date'] });
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('resolves the defaults of the initial task type', async () => {
		const { vm } = await open('google-health-activities');

		expect(vm.selectedType.id).toBe('google-health-activities');
		expect(vm.settings).toEqual({ timezone: 'America/Los_Angeles', metric: true, marker: '2025-05-01' });
	});

	it.each([
		['wakatime', '2026-02-14'],
		['foursquare', '2025-02-01'],
	])('resolves the %s start date from the local date, not the UTC one', async (type, marker) => {
		vi.setSystemTime(new Date('2026-02-28T23:30:00-08:00'));
		const { vm } = await open(type);

		expect(vm.settings['marker']).toBe(marker);
	});

	it('discloses how Google Health data is used, but not for other types', async () => {
		const { vm } = await open('google-health-steps');
		expect(vm.selectedType.disclosure).toContain('step count data from Google Health');

		vm.selectedType = vm.types.find((t) => t.id === 'goodreads')!;
		expect(vm.selectedType.disclosure).toBeUndefined();
	});

	it('defaults timezones to the local one', async () => {
		const { vm } = await open('withings-weight');

		expect(vm.settings).toMatchObject({ unit: 'lb', timezone: 'America/Los_Angeles' });
	});

	it('falls back to the first type and resets the settings on a type change', async () => {
		const { vm } = await open('no-such-task');
		expect(vm.selectedType.id).toBe(vm.types[0].id);

		vm.settings['tag'] = 'custom';
		vm.selectedType = vm.types.find((t) => t.id === 'goodreads')!;
		await nextTick();

		expect(vm.settings).toEqual({ tag: 'Book', shelf: 'read', marker: '2007-01-01' });
	});

	it.each([
		['rescuetime-productivity', { kind: 'overview' }, { kind: 'overview', timezone: 'America/Los_Angeles', marker: '2026-02-01' }],
		['netatmo', { modules: false }, { modules: false, hourly: true, marker: '2026-02-01' }],
		['trakt', { marker: '' }, undefined],
	])('creates a %s task, dropping blank settings but keeping false ones', async (type, edits, settings) => {
		const post = vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ '@id': 't1' }));
		const { wrapper, vm } = await open(type);

		Object.assign(vm.settings, edits);
		await vm.create();

		expect(post).toHaveBeenCalledWith('/tasks/', { type, bucket: 'b1', settings });
		expect(wrapper.emitted('created')).toEqual([['t1']]);
	});

	it('stays open when the task cannot be created', async () => {
		vi.spyOn(api, 'post').mockRejectedValue(new ApiError(500, null));
		const { wrapper, vm } = await open();

		await vm.create();

		expect(vm.message).toBe("Couldn't create task. Try again later or contact support.");
		expect(wrapper.emitted('update:modelValue')).toBeUndefined();
	});
});
