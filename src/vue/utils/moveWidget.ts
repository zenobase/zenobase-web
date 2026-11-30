import type { WidgetSettings } from '../../types';

/**
 * Moves a widget in place to just before `targetId`, or to the end of `placement`
 * when dropped on that placement's "+" tab or an unknown target. Returns whether anything moved.
 */
export function moveWidget(widgets: WidgetSettings[], sourceId: string, targetId: string, placement: string): boolean {
	if (sourceId === targetId) return false;
	const sourceIdx = widgets.findIndex((w) => w.id === sourceId);
	if (sourceIdx === -1) return false;

	const [source] = widgets.splice(sourceIdx, 1);
	source.placement = placement;
	const targetIdx = targetId === `+${placement}` ? -1 : widgets.findIndex((w) => w.id === targetId);
	if (targetIdx === -1) {
		widgets.push(source);
	} else {
		widgets.splice(targetIdx, 0, source);
	}
	return true;
}
