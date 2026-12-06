import type { BaseWidgetParams, SearchResult } from '../../types/search';
import { Constraint } from '../../utils/constraint';
import type { DashboardApi } from '../composables/useDashboard';
import { toNumber } from './csv';

interface LatLng {
	lat(): number;
	lng(): number;
}

interface Bounds {
	isEmpty(): boolean;
	getSouthWest(): LatLng;
	getNorthEast(): LatLng;
}

/** Appends a location filter for the visible map area to the widget's own filter. */
export function boundsFilter(filter: string | undefined, bounds: Bounds | null): string | undefined {
	if (!bounds || bounds.isEmpty()) return filter;
	const sw = bounds.getSouthWest();
	const ne = bounds.getNorthEast();
	const location = new Constraint('location', [sw.lat(), sw.lng(), ne.lat(), ne.lng()].join(','));
	return filter ? `${filter}|${location}` : String(location);
}

/** Parses a `lat_min,lon_min,lat_max,lon_max` location constraint. */
export function parseBounds(value: string): [number, number, number, number] | null {
	const c = value.split(',').map(parseFloat);
	return c.length === 4 ? (c as [number, number, number, number]) : null;
}

/** Searches A, and B when there are B constraints, returning the widget's points from each. */
export async function searchPoints<P>(dashboard: DashboardApi, params: BaseWidgetParams): Promise<[P[], P[]]> {
	const requests: Promise<SearchResult>[] = [dashboard.search([params])];
	if (dashboard.constraintsB.value.length > 0) {
		requests.push(dashboard.searchB([params]));
	}
	const responses = await Promise.all(requests);
	return [(responses[0][params.id] as P[]) || [], (responses[1]?.[params.id] as P[]) || []];
}

/** Weighs heatmap points by their value sum, or by count when there's no value field or only one point. */
export function heatmapData(points: Array<{ lat: number; lon: number; count: number; sum?: unknown }>, valueField?: string) {
	return points.map((point) => ({
		position: [point.lon, point.lat],
		weight: valueField && points.length > 1 ? toNumber(point.sum) : point.count,
	}));
}
