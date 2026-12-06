import type { Page } from '@playwright/test';
import { expect, openWidget, search, test } from './fixtures';
import searchResults from './fixtures/search.json' with { type: 'json' };
import { fittedBounds, mapState, markers, pan, seriesAt, stubGoogleMaps, visibleBounds } from './googleMaps';

const BLUE = 'rgb(47, 126, 216)';
const ORANGE = 'rgb(204, 102, 0)';

// B (r=tag:nap) is a single location south of A's.
const pointB = { lat: 37.77, lon: -122.42, count: 1 };
const resultsB = {
	total: 1,
	map: { lat_min: pointB.lat, lon_min: pointB.lon, lat_max: pointB.lat, lon_max: pointB.lon },
	'map:map': [{ ...pointB, lat_min: pointB.lat, lat_max: pointB.lat, lon_min: pointB.lon, lon_max: pointB.lon }],
	heatmap: { lat_min: pointB.lat, lon_min: pointB.lon, lat_max: pointB.lat, lon_max: pointB.lon },
	'heatmap:heatmap': [pointB],
};

const locationsA = searchResults['map:map'].map((p) => ({ lat: p.lat, lng: p.lon }));
const locationB = { lat: pointB.lat, lng: pointB.lon };
const boundsA = { south: searchResults.map.lat_min, west: searchResults.map.lon_min, north: searchResults.map.lat_max, east: searchResults.map.lon_max };
const boundsAB = { ...boundsA, south: pointB.lat };

test.beforeEach(async ({ context, backend }) => {
	await stubGoogleMaps(context);
	backend.on('GET', '/buckets/b1/', (_request, url) => search(url, url.searchParams.getAll('q').includes('tag:nap') ? resultsB : searchResults));
});

test('map draws a marker per location and filters by the visible area', async ({ page }) => {
	await page.goto('/#/buckets/b1/');
	const { content } = await openWidget(page, 'Map');
	await expect.poll(() => markers(page)).toEqual(locationsA.map((l) => ({ ...l, color: BLUE })));
	expect(await fittedBounds(page)).toEqual(boundsA);

	const bounds = await visibleBounds(page);
	await content.getByTitle('Filter bucket for events in this area').click();
	await expect(page).toHaveURL(new RegExp(`[?&]q=location:${bounds.replaceAll('.', '\\.')}`));
});

test('map draws a B series', async ({ page }) => {
	await page.goto('/#/buckets/b1/?r=tag:nap');
	await openWidget(page, 'Map');
	await expect.poll(() => markers(page)).toEqual([...locationsA.map((l) => ({ ...l, color: BLUE })), { ...locationB, color: ORANGE }]);
	expect(await fittedBounds(page)).toEqual(boundsAB);
});

test('heatmap draws each location, and a B series', async ({ page, backend }) => {
	await page.goto('/#/buckets/b1/');
	await openWidget(page, 'Heatmap');
	const map = page.locator('#heatmap-map');
	await expect.poll(() => seriesAt(page, map, [...locationsA, locationB])).toEqual(['A', 'A', 'A', null]);
	expect(await fittedBounds(page)).toEqual(boundsA);

	await page.goto('/#/buckets/b1/?r=tag:nap');
	await openWidget(page, 'Heatmap');
	await expect.poll(() => seriesAt(page, map, [...locationsA, locationB])).toEqual(['A', 'A', 'A', 'B']);
	expect(await fittedBounds(page)).toEqual(boundsAB);

	// Panning to an area without points clears both series.
	backend.on('GET', '/buckets/b1/', (_request, url) => search(url, { total: 0, 'heatmap:heatmap': [] }));
	await pan(page);
	await expect.poll(() => seriesAt(page, map, [...locationsA, locationB])).toEqual([null, null, null, null]);
});

for (const label of ['Map', 'Heatmap']) {
	test(`${label.toLowerCase()} removes a location filter's outline along with the old map`, async ({ page }) => {
		await page.goto('/#/buckets/b1/?q=location:47,-123,48,-122');
		await openWidget(page, label);
		await expect.poll(() => mapState(page)).toEqual({ maps: 1, stray: 0 });

		await page.locator('.dashboard-summary__group').first().locator('.v-chip .mdi-close').click();
		await expect.poll(() => mapState(page)).toEqual({ maps: 2, stray: 0 });
	});
}

const pointChecks: Array<{ label: string; check: (page: Page) => Promise<unknown>; expected: unknown }> = [
	{ label: 'Map', check: markers, expected: locationsA.map((l) => ({ ...l, color: BLUE })) },
	{ label: 'Heatmap', check: (page) => seriesAt(page, page.locator('#heatmap-map'), [...locationsA, locationB]), expected: ['A', 'A', 'A', null] },
];

for (const { label, check, expected } of pointChecks) {
	test(`${label.toLowerCase()} ignores points requested before a reload`, async ({ page }) => {
		await page.goto('/#/buckets/b1/');
		await openWidget(page, label);
		await expect.poll(() => check(page)).toEqual(expected);

		// Hold the first points request after a pan, and answer it with B's location only once the dashboard has reloaded.
		const isPoints = (url: URL) => url.searchParams.getAll('facet').some((f) => /^id:[^,]+,type:(map|heatmap),/.test(f));
		let release!: () => void;
		const released = new Promise<void>((resolve) => (release = resolve));
		let answered!: Promise<void>;
		let held = false;
		await page.route(isPoints, (route) => {
			if (held) return route.fallback();
			held = true;
			answered = released.then(() => route.fulfill({ json: search(new URL(route.request().url()), resultsB).body }));
			return answered;
		});
		const requested = page.waitForRequest((r) => isPoints(new URL(r.url())));
		await pan(page);
		await requested;

		const { content } = await openWidget(page, 'Count');
		await content.locator('a', { hasText: /^sleep$/ }).click();
		await expect.poll(() => mapState(page).then((r) => r.maps)).toBe(2);
		await expect.poll(() => check(page)).toEqual(expected);

		release();
		await answered;
		await page.waitForTimeout(500);
		expect(await check(page)).toEqual(expected);
	});
}
