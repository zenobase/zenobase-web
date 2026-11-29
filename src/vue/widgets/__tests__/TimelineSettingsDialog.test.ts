import { describe, expect, it } from 'vitest';
import TimelineSettingsDialog from '../TimelineSettingsDialog.vue';
import { mountSettingsForm } from './settingsForm';

describe('TimelineSettingsDialog', () => {
	it.each([
		[{ field: 'weight', unit: 'kg', statistic: 'avg' }, 'timestamp', { unit: null, statistic: 'count' }],
		[{ field: 'timestamp', unit: null, statistic: 'count' }, 'weight', { unit: 'lb', statistic: 'sum' }],
	])('updates the unit and statistic when the field changes from %o to %s', async (settings, field, expected) => {
		const { edit, saved } = await mountSettingsForm(TimelineSettingsDialog, settings);

		await edit({ field });

		expect(saved()).toMatchObject(expected);
	});
});
