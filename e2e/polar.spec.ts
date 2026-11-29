import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import bucket from './fixtures/bucket.json' with { type: 'json' };

const BLUE = [59, 134, 198];
const ORANGE = [204, 102, 0];

/** 24 hourly bins, equal counts in the three around `peak`, so the circular mean is `peak`. */
function hours(peak: number) {
	return Array.from({ length: 24 }, (_, i) => ({ label: String(i), value: String(i), count: Math.abs(i - peak) <= 1 ? 5 : 0 }));
}

test.beforeEach(async ({ backend }) => {
	const polar = { ...bucket.widgets.find((w) => w.type === 'polar')!, mark: 'avg' };
	backend.on('GET', '/buckets/b1', { body: { ...bucket, widgets: [polar] } });
	// Hour 0 is at 12 o'clock, clockwise: A peaks at 3 o'clock, B (r=tag:nap) at 9 o'clock.
	backend.on('GET', '/buckets/b1/', (_request, url) => ({
		body: { total: 15, polar: hours(url.searchParams.getAll('q').includes('tag:nap') ? 18 : 6) },
	}));
});

/** RGBA pixels at `distances` (CSS px) from the chart centre, `angle` degrees clockwise from 12 o'clock. */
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

/** Furthest distance along the ray with the line colour. */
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

	// The opaque line runs out to the outer ring at 3 o'clock, over the translucent hour-6 bar beside it.
	await expect.poll(() => lineLength(canvas, 90, BLUE)).toBeGreaterThan(50);
	const radius = await lineLength(canvas, 90, BLUE);
	const [onBar] = await sample(canvas, 93, [radius / 2]);
	expect(isBar(onBar, BLUE), `bar pixel ${onBar}`).toBe(true);

	// The hour-5 bar, one of the tallest, still reaches that ring.
	const [inside, outside] = await sample(canvas, 75, [radius * 0.9, radius * 1.1]);
	expect(isBar(inside, BLUE), `bar pixel ${inside} near the outer ring`).toBe(true);
	expect(isBar(outside, BLUE), `pixel ${outside} beyond the outer ring`).toBe(false);
});

test('draws a second average line for the B constraint', async ({ page }) => {
	const canvas = await polarCanvas(page, '/#/buckets/b1/?r=tag:nap');

	await expect.poll(() => lineLength(canvas, 90, BLUE)).toBeGreaterThan(50);
	await expect.poll(() => lineLength(canvas, 270, ORANGE)).toBeGreaterThan(50);
});
