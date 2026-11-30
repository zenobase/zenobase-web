import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { CountParams } from '../../../types/search';
import CountWidget from '../CountWidget.vue';
import { feedData, mountWidget } from './helpers';

describe('CountWidget', () => {
	const settings = { id: 'w1', field: 'tag', limit: 10, order: 'count' };

	it('shows loading state initially', () => {
		const { wrapper } = mountWidget(CountWidget, settings);
		expect(wrapper.find('.loading-state').text()).toContain('Loading');
	});

	it('renders terms after update', async () => {
		const { wrapper, dashboard } = mountWidget(CountWidget, settings);
		await feedData(dashboard, 'w1', [{ label: 'sleep', count: 42 }]);

		expect(wrapper.find('table').isVisible()).toBe(true);
		expect(wrapper.text()).toContain('sleep');
		expect(wrapper.text()).toContain('42');
	});

	it('calls addConstraint when clicking a term', async () => {
		const { wrapper, dashboard } = mountWidget(CountWidget, settings);
		await feedData(dashboard, 'w1', [{ label: 'sleep', count: 42 }]);

		await wrapper.find('a').trigger('click');
		expect(dashboard.addConstraint).toHaveBeenCalledWith('tag', 'sleep');
	});

	it('shows "None" when terms is empty array', async () => {
		const { wrapper, dashboard } = mountWidget(CountWidget, settings);
		await feedData(dashboard, 'w1', []);

		expect(wrapper.text()).toContain('No data');
	});

	it('pages through the terms, fetching one extra to detect more', async () => {
		const { wrapper, dashboard } = mountWidget(CountWidget, { ...settings, limit: 2 });
		const terms = (...labels: string[]) => labels.map((label) => ({ label, count: 1 }));
		await feedData(dashboard, 'w1', terms('a', 'b', 'c'));
		const button = (title: string) => wrapper.find(`button[title="${title}"]`);
		const offsets = () => vi.mocked(dashboard.search).mock.calls.map(([[p]]) => (p as CountParams).offset);

		expect(wrapper.findAll('tbody tr')).toHaveLength(2);
		expect(button('Previous').attributes('disabled')).toBeDefined();

		vi.mocked(dashboard.search).mockResolvedValue({ w1: terms('c') });
		await button('Next').trigger('click');
		await flushPromises();

		expect(wrapper.text()).toContain('3–3');
		expect(button('Next').attributes('disabled')).toBeDefined();

		await button('Previous').trigger('click');

		expect(offsets()).toEqual([0, 2, 0]);
	});
});
