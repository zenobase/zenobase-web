import { describe, expect, it } from 'vitest';
import PolarSettingsDialog from '../PolarSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('PolarSettingsDialog', () => {
	it('updates the unit and statistic for a new field', async () => {
		const { edit, saved } = await mountSettingsForm(PolarSettingsDialog, { value_field: 'timestamp', statistic: 'count' });

		await edit({ value_field: 'weight' });

		expect(saved()).toMatchObject({ unit: 'lb', statistic: 'sum' });
	});
});
