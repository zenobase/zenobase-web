import { describe, expect, it } from 'vitest';
import { spyDownload } from '../../__tests__/download';
import { downloadCsv, toFilename, toHeader, toNumber, unwrapValue } from '../csv';

describe('unwrapValue', () => {
	it.each([
		[
			{ '@value': 70.5, unit: 'kg' },
			{ value: '70.5', unit: 'kg' },
		],
		[{ '@value': 3 }, { value: '3', unit: '' }],
		[42, { value: '42', unit: '' }],
		[null, { value: '', unit: '' }],
	])('unwraps %j', (input, expected) => {
		expect(unwrapValue(input)).toEqual(expected);
	});
});

describe('toNumber', () => {
	it.each([
		[42, 42],
		[{ '@value': 70.5, unit: 'kg' }, 70.5],
		[{ '@value': '3' }, 3],
		['12.5', 12.5],
		[null, 0],
		[undefined, Number.NaN],
		['abc', Number.NaN],
	])('converts %j', (input, expected) => {
		expect(toNumber(input)).toBe(expected);
	});
});

describe('toHeader', () => {
	it.each([
		['avg', 'duration', 'min', 'avg_duration_min'],
		['count', undefined, undefined, 'count'],
		['sum', undefined, 'min', 'sum_min'],
	])('joins %s, %s and %s', (statistic, field, unit, expected) => {
		expect(toHeader(statistic, field, unit)).toBe(expected);
	});
});

describe('toFilename', () => {
	it.each([
		['Weight (kg) / day', 'Weight_kg_day'],
		['step-count_2026', 'step-count_2026'],
		['???', 'export'],
	])('turns %j into %j', (label, expected) => {
		expect(toFilename(label)).toBe(expected);
	});
});

describe('downloadCsv', () => {
	it('downloads the rows as a CSV file', async () => {
		const download = spyDownload();

		downloadCsv(
			[
				['date', 'count'],
				['2026-01-01', '3'],
			],
			'steps.csv',
		);

		expect(await download.text()).toBe('date,count\n2026-01-01,3');
		expect(download.link().download).toBe('steps.csv');
		expect(download.revokeObjectURL).toHaveBeenCalledWith('blob:1');
		expect(document.querySelector('a')).toBeNull();
	});
});
