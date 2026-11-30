import { describe, expect, it, vi } from 'vitest';
import { Constraint } from '../../../utils/constraint';
import { boundsFilter, heatmapData, parseBounds, searchPoints } from '../geo';
import { createMockDashboard } from './helpers';

const bounds = (empty = false) => ({
	isEmpty: () => empty,
	getSouthWest: () => ({ lat: () => 47.3, lng: () => 8.5 }),
	getNorthEast: () => ({ lat: () => 47.4, lng: () => 8.6 }),
});

describe('boundsFilter', () => {
	it.each([
		[undefined, null, undefined],
		['tag:x', bounds(true), 'tag:x'],
		[undefined, bounds(), 'location:47.3,8.5,47.4,8.6'],
		['tag:x', bounds(), 'tag:x|location:47.3,8.5,47.4,8.6'],
	])('combines %s with the visible area', (filter, b, expected) => {
		expect(boundsFilter(filter, b)).toBe(expected);
	});
});

describe('parseBounds', () => {
	it('parses four coordinates', () => {
		expect(parseBounds('47.3,8.5,47.4,8.6')).toEqual([47.3, 8.5, 47.4, 8.6]);
	});

	it('rejects anything else', () => {
		expect(parseBounds('47.3,8.5')).toBeNull();
	});
});

describe('searchPoints', () => {
	const params = { id: 'w1', type: 'map' };

	it('searches only A without B constraints', async () => {
		const dashboard = createMockDashboard();
		vi.mocked(dashboard.search).mockResolvedValue({ w1: [{ count: 1 }] });

		expect(await searchPoints(dashboard, params)).toEqual([[{ count: 1 }], []]);
		expect(dashboard.searchB).not.toHaveBeenCalled();
	});

	it('searches B too with B constraints', async () => {
		const dashboard = createMockDashboard();
		dashboard.constraintsB.value = [new Constraint('tag', 'x')];
		vi.mocked(dashboard.searchB).mockResolvedValue({ w1: [{ count: 2 }] });

		expect(await searchPoints(dashboard, params)).toEqual([[], [{ count: 2 }]]);
		expect(dashboard.searchB).toHaveBeenCalledWith([params]);
	});
});

describe('heatmapData', () => {
	const point = (sum: unknown) => ({ lat: 47, lon: 8, count: 3, sum });

	it('weighs points by their sum', () => {
		expect(heatmapData([point(10), point({ '@value': 20, unit: 'min' })], 'distance')).toEqual([
			{ position: [8, 47], weight: 10 },
			{ position: [8, 47], weight: 20 },
		]);
	});

	it('weighs points by count without a value field, or for a single point', () => {
		expect(heatmapData([point(10), point(20)]).map((d) => d.weight)).toEqual([3, 3]);
		expect(heatmapData([point(10)], 'distance').map((d) => d.weight)).toEqual([3]);
	});
});
