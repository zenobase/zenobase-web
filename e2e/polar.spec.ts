import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

const BLUE = [59, 134, 198];
const ORANGE = [204, 102, 0];

/** 24 hourly bins with equal counts in three adjacent bins, so the circular mean falls on the middle one. */
function hours(peak: number) {
	return Array.from({ length: 24 }, (_, i) => ({ label: String(i), value: String(i), count: Math.abs(i - peak) <= 1 ? 5 : 0 }));
}

test.beforeEach(async ({ backend }) => {
	const polar = { ...bucket.widgets.find((w) => w.type === 'polar')!, mark: 'avg' };
	backend.on('GET', '/buckets/b1', { body: { ...bucket, widgets: [polar] } });
	// Category 0 is at 12 o'clock and categories run clockwise: hour 6 is at 3 o'clock, hour 18 at 9 o'clock.
	// Searches for the B constraint (r=tag:nap) get the evening data.
	backend.on('GET', '/buckets/b1/', (_request, url) => ({
		body: { total: 15, polar: hours(url.searchParams.getAll('q').includes('tag:nap') ? 18 : 6) },
	}));
});

/**
 * Samples the chart canvas along a ray from the centre of the polar chart (the default 50%/50%), at `angle` degrees
 * clockwise from 12 o'clock and each of `distances` CSS pixels out, returning the RGBA values found.
 */
async function sample(canvas: Locator, angle: number, distances: number[]): Promise<number[][]> {
	return canvas.evaluate(
		(el: HTMLCanvasElement, { angle, distances }) => {
			const ratio = el.width / el.clientWidth;
			const ctx = el.getContext('2d')!;
			const rad = (angle * Math.PI) / 180;
			return distances.map((d) => {
				const x = Math.round((el.clientWidth / 2 + d * Math.sin(rad)) * ratio);
				const y = Math.round((el.clientHeight / 2 - d * Math.cos(rad)) * ratio);
				return Array.from(ctx.getImageData(x, y, 1, 1).data);
			});
		},
		{ angle, distances },
	);
}

// The canvas is transparent: bars are drawn at 40% alpha, the average line is opaque.
const hasColor = ([r, g, b, a]: number[], [tr, tg, tb]: number[], minAlpha: number) => a >= minAlpha && Math.abs(r - tr) + Math.abs(g - tg) + Math.abs(b - tb) <= 60;
const isLine = (rgba: number[], color: number[]) => hasColor(rgba, color, 200);
const isBar = (rgba: number[], color: number[]) => hasColor(rgba, color, 1) && rgba[3] < 200;

/** Length of the average line: the furthest distance along the ray that still has the line colour. */
async function lineLength(canvas: Locator, angle: number, color: number[]): Promise<number> {
	const distances = Array.from({ length: 200 }, (_, i) => i * 2);
	const pixels = await sample(canvas, angle, distances);
	return Math.max(0, ...distances.filter((_, i) => isLine(pixels[i], color)));
}

async function polarCanvas(page: Page, path: string): Promise<Locator> {
	await page.goto(path);
	const canvas = page.locator('.v-window-item--active canvas').first();
	await expect(canvas).toBeVisible();
	return canvas;
}

test('draws the average line above the bars without shrinking them', async ({ page }) => {
	const canvas = await polarCanvas(page, '/#/buckets/b1/');

	// The line runs from the centre to the outer ring at 3 o'clock, through the hour 6 bar, in solid blue.
	await expect.poll(() => lineLength(canvas, 90, BLUE)).toBeGreaterThan(50);
	const radius = await lineLength(canvas, 90, BLUE);
	const [onBar] = await sample(canvas, 90 + 3, [radius / 2]);
	const [onLine] = await sample(canvas, 90, [radius / 2]);
	expect(isLine(onLine, BLUE), `line pixel ${onLine}`).toBe(true);
	expect(isBar(onBar, BLUE), `bar pixel ${onBar}`).toBe(true);

	// The tallest bars (hours 5 and 7) still reach the outer ring the line ends at.
	const [inside, outside] = await sample(canvas, 75, [radius * 0.9, radius * 1.1]);
	expect(isBar(inside, BLUE), `bar pixel ${inside} near the outer ring`).toBe(true);
	expect(isBar(outside, BLUE), `pixel ${outside} beyond the outer ring`).toBe(false);
});

test('draws a second average line for the B constraint', async ({ page }) => {
	const canvas = await polarCanvas(page, '/#/buckets/b1/?r=tag:nap');

	await expect.poll(() => lineLength(canvas, 90, BLUE)).toBeGreaterThan(50);
	await expect.poll(() => lineLength(canvas, 270, ORANGE)).toBeGreaterThan(50);
});
