import { describe, expect, it } from 'vitest';
import { moveWidget } from '../moveWidget';

const widgets = () => [
	{ id: 'a', type: 'list', placement: 'left' },
	{ id: 'b', type: 'list', placement: 'left' },
	{ id: 'c', type: 'list', placement: 'right' },
];

const layout = (w: ReturnType<typeof widgets>) => w.map((x) => `${x.id}:${x.placement}`);

describe('moveWidget', () => {
	it.each([
		['before another tab', 'b', 'a', 'left', ['b:left', 'a:left', 'c:right']],
		['to another placement', 'a', 'c', 'right', ['b:left', 'a:right', 'c:right']],
		['to the end via the "+" tab', 'a', '+left', 'left', ['b:left', 'c:right', 'a:left']],
		['to the end for an unknown target', 'a', 'x', 'top', ['b:left', 'c:right', 'a:top']],
	])('moves a widget %s', (_, source, target, placement, expected) => {
		const w = widgets();

		expect(moveWidget(w, source, target, placement)).toBe(true);
		expect(layout(w)).toEqual(expected);
	});

	it.each([
		['onto itself', 'a', 'a'],
		['that is unknown', 'x', 'a'],
	])('ignores a widget dropped %s', (_, source, target) => {
		const w = widgets();

		expect(moveWidget(w, source, target, 'left')).toBe(false);
		expect(layout(w)).toEqual(layout(widgets()));
	});
});
