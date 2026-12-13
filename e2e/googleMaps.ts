import type { BrowserContext, Locator, Page } from '@playwright/test';

interface LatLngLiteral {
	lat: number;
	lng: number;
}

/** What the fake records, as seen from `page.evaluate`. */
interface Recorded {
	maps: Array<{
		fitted: { toJSON(): object };
		getDiv(): HTMLElement;
		getBounds(): { toUrlValue(precision: number): string };
		toPixel(p: unknown): { x: number; y: number };
		trigger(name: string): void;
	}>;
	markers: Array<{ map: unknown; position: LatLngLiteral; content: HTMLElement }>;
	rectangles: Array<{ map: unknown }>;
	LatLng: new (lat: number, lng: number) => unknown;
}

declare global {
	interface Window {
		mapsStub?: Recorded;
	}
}

/**
 * A minimal Maps JavaScript API: enough for the map and heatmap widgets, and for deck.gl's raster overlay to
 * draw the heatmap. Runs in the page as the script the loader requests, so it can't use anything outside its body.
 */
function fakeGoogleMaps() {
	const TILE = 256;

	class Point {
		constructor(
			readonly x: number,
			readonly y: number,
		) {}
	}

	class LatLng {
		constructor(
			private readonly y: number,
			private readonly x: number,
		) {}
		lat() {
			return this.y;
		}
		lng() {
			return this.x;
		}
	}

	class LatLngBounds {
		south = Number.POSITIVE_INFINITY;
		west = Number.POSITIVE_INFINITY;
		north = Number.NEGATIVE_INFINITY;
		east = Number.NEGATIVE_INFINITY;
		constructor(sw?: LatLng, ne?: LatLng) {
			if (sw && ne) this.extend(sw).extend(ne);
		}
		extend(p: LatLng) {
			this.south = Math.min(this.south, p.lat());
			this.west = Math.min(this.west, p.lng());
			this.north = Math.max(this.north, p.lat());
			this.east = Math.max(this.east, p.lng());
			return this;
		}
		union(other: LatLngBounds) {
			return other.isEmpty() ? this : this.extend(other.getSouthWest()).extend(other.getNorthEast());
		}
		isEmpty() {
			return this.south > this.north;
		}
		getSouthWest() {
			return new LatLng(this.south, this.west);
		}
		getNorthEast() {
			return new LatLng(this.north, this.east);
		}
		toSpan() {
			return new LatLng(this.north - this.south, this.east - this.west);
		}
		toUrlValue(precision = 6) {
			return [this.south, this.west, this.north, this.east].map((v) => +v.toFixed(precision)).join(',');
		}
		toJSON() {
			return { south: this.south, west: this.west, north: this.north, east: this.east };
		}
	}

	// Web Mercator, in world coordinates (0..TILE) at zoom 0.
	const toWorld = (p: LatLng) => {
		const sin = Math.sin((p.lat() * Math.PI) / 180);
		return { x: (TILE * (p.lng() + 180)) / 360, y: TILE * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) };
	};
	const fromWorld = (x: number, y: number) => new LatLng((360 / Math.PI) * Math.atan(Math.exp(Math.PI * (1 - (2 * y) / TILE))) - 90, (x * 360) / TILE - 180);

	type Listener = (...args: unknown[]) => void;

	class MVCObject {
		private listeners: Record<string, Listener[]> = {};
		addListener(name: string, listener: Listener) {
			this.listeners[name] ??= [];
			this.listeners[name].push(listener);
			return { remove: () => this.listeners[name].splice(this.listeners[name].indexOf(listener), 1) };
		}
		trigger(name: string) {
			for (const listener of this.listeners[name] ?? []) listener();
		}
	}

	class GoogleMap extends MVCObject {
		fitted = new LatLngBounds();
		overlays = new Set<OverlayView>();
		markers = new Set<AdvancedMarkerElement>();
		overlayLayer = document.createElement('div');
		controls: Array<{ push(el: HTMLElement): void }>;
		private inner = document.createElement('div');
		private zoom = 1;
		private center = { x: TILE / 2, y: TILE / 2 };

		constructor(private readonly div: HTMLElement) {
			super();
			this.inner.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden';
			this.overlayLayer.style.cssText = 'position:absolute;left:0;top:0';
			this.inner.append(this.overlayLayer);
			div.replaceChildren(this.inner);
			// Only TOP_RIGHT (0) is used.
			this.controls = [
				{
					push: (el) => {
						el.style.cssText += ';position:absolute;top:0;right:0';
						this.inner.append(el);
					},
				},
			];
			recorded.maps.push(this);
		}
		getDiv() {
			return this.div;
		}
		getRenderingType() {
			return 'RASTER';
		}
		getZoom() {
			return this.zoom;
		}
		getHeading() {
			return 0;
		}
		getTilt() {
			return 0;
		}
		fitBounds(bounds: LatLngBounds) {
			this.fitted = new LatLngBounds().union(bounds);
			const sw = toWorld(bounds.getSouthWest());
			const ne = toWorld(bounds.getNorthEast());
			const scale = Math.min(this.inner.offsetWidth / (ne.x - sw.x), this.inner.offsetHeight / (sw.y - ne.y));
			this.zoom = Number.isNaN(scale) ? 20 : Math.min(20, Math.max(1, Math.floor(Math.log2(scale))));
			this.center = { x: (sw.x + ne.x) / 2, y: (sw.y + ne.y) / 2 };
			setTimeout(() => {
				for (const overlay of this.overlays) overlay.draw();
				for (const marker of this.markers) marker.draw();
				this.trigger('bounds_changed');
			});
		}
		toPixel(p: LatLng) {
			const world = toWorld(p);
			const scale = 2 ** this.zoom;
			return new Point((world.x - this.center.x) * scale + this.inner.offsetWidth / 2, (world.y - this.center.y) * scale + this.inner.offsetHeight / 2);
		}
		fromPixel(p: Point) {
			const scale = 2 ** this.zoom;
			return fromWorld(this.center.x + (p.x - this.inner.offsetWidth / 2) / scale, this.center.y + (p.y - this.inner.offsetHeight / 2) / scale);
		}
		getBounds() {
			return new LatLngBounds(this.fromPixel(new Point(0, this.inner.offsetHeight)), this.fromPixel(new Point(this.inner.offsetWidth, 0)));
		}
	}

	class OverlayView extends MVCObject {
		private map: GoogleMap | null = null;
		onAdd() {}
		draw() {}
		onRemove() {}
		setMap(map: GoogleMap | null) {
			if (this.map) {
				this.map.overlays.delete(this);
				this.onRemove();
			}
			this.map = map;
			if (map) {
				map.overlays.add(this);
				this.onAdd();
				this.draw();
			}
		}
		getMap() {
			return this.map;
		}
		getPanes() {
			return this.map && { overlayLayer: this.map.overlayLayer };
		}
		getProjection() {
			const map = this.map!;
			return { fromLatLngToDivPixel: (p: LatLng) => map.toPixel(p), fromLatLngToContainerPixel: (p: LatLng) => map.toPixel(p), fromContainerPixelToLatLng: (p: Point) => map.fromPixel(p) };
		}
	}

	class Rectangle extends MVCObject {
		map: GoogleMap | null;
		constructor(options: { map: GoogleMap | null }) {
			super();
			this.map = options.map;
			recorded.rectangles.push(this);
		}
		setOptions() {}
		setMap(map: GoogleMap | null) {
			this.map = map;
		}
	}

	// Draws its content at its position, anchored bottom centre like the real marker.
	class AdvancedMarkerElement {
		position!: { lat: number; lng: number };
		content!: HTMLElement;
		private current: GoogleMap | null = null;
		constructor({ map, ...options }: { map: GoogleMap | null }) {
			Object.assign(this, options);
			recorded.markers.push(this);
			this.map = map;
		}
		get map() {
			return this.current;
		}
		set map(map: GoogleMap | null) {
			this.current?.markers.delete(this);
			this.content?.remove();
			this.current = map;
			map?.markers.add(this);
			this.draw();
		}
		draw() {
			if (!this.current) return;
			const { x, y } = this.current.toPixel(new LatLng(this.position.lat, this.position.lng));
			this.content.style.cssText += `;position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%)`;
			this.current.overlayLayer.append(this.content);
		}
	}

	const recorded = { maps: [] as GoogleMap[], markers: [] as AdvancedMarkerElement[], rectangles: [] as Rectangle[], LatLng };
	const namespace = {
		LatLng,
		LatLngBounds,
		Map: GoogleMap,
		OverlayView,
		Point,
		Rectangle,
		marker: { AdvancedMarkerElement },
		event: { addListener: (target: MVCObject, name: string, listener: Listener) => target.addListener(name, listener) },
		MapTypeId: { ROADMAP: 'roadmap' },
		MapTypeControlStyle: { DROPDOWN_MENU: 2 },
		ControlPosition: { TOP_RIGHT: 0 },
		RenderingType: { RASTER: 'RASTER', VECTOR: 'VECTOR', UNINITIALIZED: 'UNINITIALIZED' },
		importLibrary: async () => namespace,
	};
	(window as unknown as { mapsStub: typeof recorded }).mapsStub = recorded;
	// The loader's bootstrap waits for the API to call back.
	Object.assign((window as unknown as { google: { maps: { __ib__(): void } } }).google.maps, namespace).__ib__();
}

/** Answers the loader's Maps API request with the fake. */
export async function stubGoogleMaps(context: BrowserContext): Promise<void> {
	await context.route('https://maps.googleapis.com/maps/api/js?*', (route) => route.fulfill({ contentType: 'text/javascript', body: `(${fakeGoogleMaps})();` }));
}

/** The bounds the latest map was fitted to. */
export function fittedBounds(page: Page) {
	return page.evaluate(() => window.mapsStub!.maps.at(-1)!.fitted.toJSON());
}

/** The latest map's visible bounds, as the widgets' filter control writes them. */
export function visibleBounds(page: Page) {
	return page.evaluate(() => window.mapsStub!.maps.at(-1)!.getBounds().toUrlValue(3));
}

/** Fires `bounds_changed` on the latest map, as panning would, so the widget reloads its points. */
export function pan(page: Page) {
	return page.evaluate(() => window.mapsStub!.maps.at(-1)!.trigger('bounds_changed'));
}

/** How many maps exist, and how many rectangles are still attached to a map other than the latest. */
export function mapState(page: Page) {
	return page.evaluate(() => {
		const { maps, rectangles } = window.mapsStub ?? { maps: [], rectangles: [] };
		return { maps: maps.length, stray: rectangles.filter((r) => r.map && r.map !== maps.at(-1)).length };
	});
}

/** Markers currently on a map, with the colour of their dot. */
export function markers(page: Page) {
	return page.evaluate(() => window.mapsStub?.markers.filter((m) => m.map).map((m) => ({ ...m.position, color: m.content.style.backgroundColor })));
}

/** Classifies the colour drawn at each location on the latest map: A's heatmap, B's or neither. */
export async function seriesAt(page: Page, map: Locator, locations: LatLngLiteral[]): Promise<Array<'A' | 'B' | null>> {
	const png = (await map.screenshot()).toString('base64');
	return page.evaluate(
		async ({ png, locations }) => {
			const image = new Image();
			image.src = `data:image/png;base64,${png}`;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = image.width;
			canvas.height = image.height;
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(image, 0, 0);
			const { maps, LatLng } = window.mapsStub!;
			const map = maps.at(-1)!;
			const ratio = image.width / map.getDiv().offsetWidth;
			return locations.map(({ lat, lng }) => {
				const { x, y } = map.toPixel(new LatLng(lat, lng));
				const [r, g, b] = ctx.getImageData(Math.round(x * ratio), Math.round(y * ratio), 1, 1).data;
				// A's colour range keeps blue above green, B's keeps red above blue; the blank map is grey.
				return b - g > 25 ? 'A' : r - b > 60 ? 'B' : null;
			});
		},
		{ png, locations },
	);
}
