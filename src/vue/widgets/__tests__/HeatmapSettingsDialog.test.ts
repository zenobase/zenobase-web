import { describe, expect, it } from 'vitest';
import HeatmapSettingsDialog from '../HeatmapSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('HeatmapSettingsDialog', () => {
	it('clears the unit for a field without units', async () => {
		const { edit, saved } = await mountSettingsForm(HeatmapSettingsDialog, { value_field: 'weight', unit: 'kg' });

		await edit({ value_field: 'count' });

		expect(saved()).toMatchObject({ unit: '' });
	});
});
