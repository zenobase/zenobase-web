import { mount } from '@vue/test-utils';
import { type Component, h, nextTick } from 'vue';
import type { WidgetSettings } from '../../../types';
import { vuetify } from '../../__tests__/mount';
import WidgetSettingsDialog from '../../components/WidgetSettingsDialog.vue';

interface WidgetSettingsDialogState {
	draft: WidgetSettings;
	canSubmit: boolean;
	save(): void;
}

/** Mounts a widget's settings form inside the real settings dialog. */
export async function mountSettingsForm(form: Component, settings: Partial<WidgetSettings>) {
	const wrapper = mount(WidgetSettingsDialog, {
		props: { modelValue: true, settings: { id: 'w1', type: 'x', ...settings } as WidgetSettings, title: 'Settings' },
		slots: { default: () => h(form) },
		global: { plugins: [vuetify] },
	});
	await nextTick();
	const vm = wrapper.vm as unknown as WidgetSettingsDialogState;
	return {
		vm,
		form: wrapper.findComponent(form),
		async edit(changes: Partial<WidgetSettings>) {
			Object.assign(vm.draft, changes);
			await nextTick();
		},
		saved: () => {
			vm.save();
			return (wrapper.emitted('save') as [[WidgetSettings]])[0][0];
		},
	};
}
