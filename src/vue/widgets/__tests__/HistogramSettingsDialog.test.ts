import { describe, expect, it } from 'vitest';
import HistogramSettingsDialog from '../HistogramSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('HistogramSettingsDialog', () => {
	it('edits a duration interval in hours but saves milliseconds', async () => {
		const { vm, edit, saved } = await mountSettingsForm(HistogramSettingsDialog, { field: 'duration', interval: '7200000' });
		expect(vm.draft.interval).toBe('2');

		await edit({ interval: '0' });
		expect(vm.canSubmit).toBe(false);
		await edit({ interval: '1.5' });

		expect(saved().interval).toBe('5400000');
	});

	it('updates the unit for a new field and keeps a non-duration interval as is', async () => {
		const { edit, saved } = await mountSettingsForm(HistogramSettingsDialog, { field: 'distance', unit: 'mi', interval: '10' });

		await edit({ field: 'weight' });

		expect(saved()).toMatchObject({ field: 'weight', unit: 'lb', interval: '10' });
	});
});
