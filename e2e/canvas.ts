import type { Locator } from '@playwright/test';

export const BLUE = [59, 134, 198];
export const ORANGE = [204, 102, 0];

/**
 * CSS-pixel positions of up to `limit` pixels in the given colour on a chart canvas. Any alpha counts, so
 * translucent bars match too.
 */
export async function findPixels(canvas: Locator, color: number[], limit = Number.POSITIVE_INFINITY): Promise<Array<{ x: number; y: number }>> {
	return canvas.evaluate(
		(el: HTMLCanvasElement, { color: [r, g, b], limit }) => {
			const ratio = el.width / el.clientWidth;
			const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
			const found: Array<{ x: number; y: number }> = [];
			for (let i = 0; i < data.length && found.length < limit; i += 4) {
				if (data[i + 3] > 0 && Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) <= 60) {
					const p = i / 4;
					found.push({ x: (p % el.width) / ratio, y: Math.floor(p / el.width) / ratio });
				}
			}
			return found;
		},
		{ color, limit },
	);
}
