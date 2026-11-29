import { describe, expect, it } from 'vitest';
import ScoreboardSettingsDialog from '../ScoreboardSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('ScoreboardSettingsDialog', () => {
	it('updates the unit for a new field', async () => {
		const { edit, saved } = await mountSettingsForm(ScoreboardSettingsDialog, { value_field: 'count' });

		await edit({ value_field: 'weight' });

		expect(saved()).toMatchObject({ unit: 'lb' });
	});
});
