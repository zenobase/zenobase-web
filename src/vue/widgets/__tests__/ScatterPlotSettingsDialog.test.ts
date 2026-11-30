import { describe, expect, it } from 'vitest';
import ScatterPlotSettingsDialog from '../ScatterPlotSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('ScatterPlotSettingsDialog', () => {
	it('swaps the axes and reverses the lag', async () => {
		const x = { label_x: 'Weight', field_x: 'weight', unit_x: 'kg', statistic_x: 'avg', filter_x: 'tag:a' };
		const y = { label_y: 'Steps', field_y: 'count', unit_y: null, statistic_y: 'sum', filter_y: 'tag:b' };
		const { form, saved } = await mountSettingsForm(ScatterPlotSettingsDialog, { ...x, ...y, lag: 2 });

		await form.find('[title="Swap X and Y"]').trigger('click');

		expect(saved()).toMatchObject({
			label_x: 'Steps',
			field_x: 'count',
			unit_x: null,
			statistic_x: 'sum',
			filter_x: 'tag:b',
			label_y: 'Weight',
			field_y: 'weight',
			unit_y: 'kg',
			statistic_y: 'avg',
			filter_y: 'tag:a',
			lag: -2,
		});
	});

	it('updates the unit for a new field', async () => {
		const { edit, saved } = await mountSettingsForm(ScatterPlotSettingsDialog, { field_x: 'count', unit_x: null });

		await edit({ field_x: 'weight' });

		expect(saved()).toMatchObject({ unit_x: 'lb' });
	});

	it('requires a field for both axes', async () => {
		const { vm, edit } = await mountSettingsForm(ScatterPlotSettingsDialog, { field_x: 'weight' });
		expect(vm.canSubmit).toBe(false);

		await edit({ field_y: 'count' });

		expect(vm.canSubmit).toBe(true);
	});
});
