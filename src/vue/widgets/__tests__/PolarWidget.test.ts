import { flushPromises } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { Constraint } from '../../../utils/constraint';
import { spyDownload } from '../../__tests__/download';
import PolarWidget from '../PolarWidget.vue';
import { feedData, mountChartWidget } from './helpers';

describe('PolarWidget', () => {
	const settings = { id: 'w1', value_field: 'duration', interval: 'hour_of_day' };

	const mockData = Array.from({ length: 24 }, (_, i) => ({
		label: `${i}h`,
		value: String(i),
		count: (i + 1) * 2,
	}));

	function mountWithStub(settingsOverride?: Record<string, unknown>) {
		return mountChartWidget(PolarWidget, settingsOverride ?? settings);
	}

	it('shows loading state initially', () => {
		const { wrapper } = mountWithStub();
		expect(wrapper.find('.loading-state').text()).toContain('Loading');
	});

	it('builds chart with correct angle axis labels', async () => {
		const { dashboard, capturedOptions } = mountWithStub();
		await feedData(dashboard, 'w1', mockData);
		await flushPromises();

		const angleAxis = (capturedOptions.value as Record<string, unknown>).angleAxis as { data: string[] };
		expect(angleAxis.data).toHaveLength(24);
		expect(angleAxis.data[0]).toBe('0h');
		expect(angleAxis.data[23]).toBe('23h');
	});

	it('builds chart with correct series data', async () => {
		const { dashboard, capturedOptions } = mountWithStub();
		await feedData(dashboard, 'w1', mockData);
		await flushPromises();

		const series = (capturedOptions.value as Record<string, unknown>).series as Array<{ data: number[] }>;
		expect(series).toHaveLength(1);
		expect(series[0].data).toEqual(mockData.map((d) => d.count));
	});

	it('adds second series for A/B comparison', async () => {
		const { dashboard, capturedOptions } = mountWithStub();
		dashboard.constraintsB.value = [new Constraint('tag', 'x')];
		const dataBSlice = mockData.map((d) => ({ ...d, count: d.count + 5 }));
		await feedData(dashboard, 'w1', mockData, dataBSlice);
		await flushPromises();

		const series = (capturedOptions.value as Record<string, unknown>).series as Array<{ name: string }>;
		expect(series).toHaveLength(2);
		expect(series[1].name).toContain('-B');
	});

	describe('average line', () => {
		type Series = { type: string; renderItem?: (params: unknown) => { shape: { x2: number; y2: number } } };
		const peakAt = (...indexes: number[]) => mockData.map((d, i) => ({ ...d, count: indexes.includes(i) ? 10 : 0 }));

		function avgLines(options: unknown): Series[] {
			return ((options as Record<string, unknown>).series as Series[]).filter((s) => s.type === 'custom');
		}

		function lineEnd(series: Series) {
			const { shape } = series.renderItem!({ coordSys: { cx: 0, cy: 0, r: 1 } });
			return [shape.x2, shape.y2];
		}

		it('is absent unless enabled', async () => {
			const { dashboard, capturedOptions } = mountWithStub();
			await feedData(dashboard, 'w1', peakAt(0));
			await flushPromises();

			expect(avgLines(capturedOptions.value)).toHaveLength(0);
		});

		it('points A and B lines at their means, across the wraparound', async () => {
			const { dashboard, capturedOptions } = mountWithStub({ ...settings, mark: 'avg' });
			await feedData(dashboard, 'w1', peakAt(23, 0), peakAt(6));
			await flushPromises();

			const [a, b] = avgLines(capturedOptions.value).map(lineEnd);
			const between23And0 = -Math.PI / 2 - Math.PI / 24;
			expect(a[0]).toBeCloseTo(Math.cos(between23And0));
			expect(a[1]).toBeCloseTo(Math.sin(between23And0));
			expect(b[0]).toBeCloseTo(1);
			expect(b[1]).toBeCloseTo(0);
		});
	});

	it('shows "None" for empty data', async () => {
		const { wrapper, dashboard } = mountWithStub();
		await feedData(dashboard, 'w1', []);

		expect(wrapper.text()).toContain('No data');
	});

	it('matches snapshot', async () => {
		const { dashboard, capturedOptions } = mountWithStub();
		await feedData(dashboard, 'w1', mockData);
		await flushPromises();

		expect(capturedOptions.value).toMatchSnapshot();
	});

	it.each([
		[0, '3'],
		[1, '5'],
	])('filters by the clicked interval of series %d', async (seriesIndex, value) => {
		const { dashboard, handlers } = mountWithStub();
		dashboard.constraintsB.value = [new Constraint('tag', 'x')];
		await feedData(dashboard, 'w1', mockData, mockData.slice(2));

		handlers['click']!({ seriesIndex, dataIndex: 3 });

		expect(dashboard.addConstraint).toHaveBeenCalledWith('timestamp.hour_of_day', value, true, undefined);
	});

	it.each([
		[{ id: 'w1', interval: 'hour_of_day' }, 'count'],
		[{ ...settings, statistic: 'avg', unit: 'min' }, 'avg_duration_min'],
	])('downloads the intervals as CSV with %j', async (widgetSettings, header) => {
		const { wrapper, dashboard } = mountWithStub(widgetSettings);
		await feedData(
			dashboard,
			'w1',
			mockData.slice(0, 2).map((d) => ({ ...d, avg: d.count })),
		);
		const download = spyDownload();

		await wrapper.find('button[title="Download"]').trigger('click');

		expect(await download.text()).toBe(`hour_of_day,${header}\n0,2\n1,4`);
		expect(download.link().download).toBe('w1.csv');
	});
});
