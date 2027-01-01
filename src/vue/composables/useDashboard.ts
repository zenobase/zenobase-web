import { type InjectionKey, type MaybeRefOrGetter, onScopeDispose, type Ref, ref, toValue } from 'vue';
import type { BaseWidgetParams, SearchResult } from '../../types/search';
import { Constraint } from '../../utils/constraint';
import { param } from '../../utils/helpers';

export interface DashboardApi {
	constraints: Ref<Constraint[]>;
	constraintsB: Ref<Constraint[]>;
	total: Ref<number>;
	totalB: Ref<number | null>;
	generation: Ref<number>;
	search: (params: BaseWidgetParams[]) => Promise<SearchResult>;
	searchB: (params: BaseWidgetParams[]) => Promise<SearchResult>;
	refresh: () => void;
	addConstraint: (field: string, value: string, replace?: boolean, negated?: boolean) => void;
	addConstraintB: (field: string, value: string, replace?: boolean, negated?: boolean) => void;
	addConstraints: (constraints: Constraint[]) => void;
	swapAB: () => void;
	removeConstraint: (constraint: Constraint) => void;
	removeConstraintB: (constraint: Constraint) => void;
	invertConstraint: (constraint: Constraint) => void;
	invertConstraintB: (constraint: Constraint) => void;
	getConstraints: (field: string) => Constraint[];
	getConstraintsB: (field: string) => Constraint[];
}

export const dashboardKey: InjectionKey<DashboardApi> = Symbol('dashboard');

function escapeCommas(s: unknown): unknown {
	// Strip backslashes before escaping commas as \, — the backend treats backslash
	// only as the comma-escape character (values carry no other escapes), so a stray
	// backslash never adds meaning and could only corrupt the escaping.
	return typeof s === 'string' ? s.replace(/\\/g, '').replace(/,/g, '\\,') : s;
}

export function useDashboard(
	bucketId: MaybeRefOrGetter<string>,
	httpGet: (url: string) => Promise<{ data: SearchResult }>,
	onLocationChange: (params: Record<string, string[] | null>) => void,
	getLocationParams: () => Record<string, string | string[] | undefined>,
) {
	const constraints = ref<Constraint[]>([]);
	const constraintsB = ref<Constraint[]>([]);
	const total = ref(0);
	const totalB = ref<number | null>(null);
	const generation = ref(0);
	let pendingRefresh = 0;
	let disposed = false;
	onScopeDispose(() => {
		disposed = true;
	});

	function parseConstraints(value: string | string[] | undefined): Constraint[] {
		if (!value) return [];
		const values = Array.isArray(value) ? value : value.split('|');
		const result: Constraint[] = [];
		for (const s of values) {
			try {
				result.push(Constraint.parse(s));
			} catch (e) {
				console.warn(`Dropping malformed constraint: ${s}`, e);
			}
		}
		return result;
	}

	function updateConstraints() {
		const params = getLocationParams();
		constraints.value = parseConstraints(params['q']);
		constraintsB.value = parseConstraints(params['r']);
	}

	function mapToString(values: Constraint[]): string[] | null {
		return values.length > 0 ? values.map((v) => v.toString()) : null;
	}

	function locationParams(): Record<string, string[] | null> {
		const value: Record<string, string[] | null> = {};
		if (constraints.value.length > 0) {
			value['q'] = mapToString(constraints.value);
		} else {
			value['q'] = null;
		}
		if (constraintsB.value.length > 0) {
			value['r'] = mapToString(constraintsB.value);
		} else {
			value['r'] = null;
		}
		return value;
	}

	async function doSearch(q: Constraint[], facets: string[]): Promise<SearchResult> {
		const url = `/buckets/${toValue(bucketId)}/?${param({ q: q.map((c) => c.toString()), facet: facets }, true)}`;
		const response = await httpGet(url);
		return response.data;
	}

	function buildFacets(params: BaseWidgetParams[]): string[] {
		return params
			.filter((p) => p != null)
			.map((p) =>
				Object.entries(p)
					.filter(([, value]) => value != null)
					.map(([key, value]) => `${key}:${escapeCommas(value)}`)
					.join(','),
			);
	}

	async function search(params: BaseWidgetParams[]): Promise<SearchResult> {
		return doSearch(constraints.value, buildFacets(params));
	}

	async function searchB(params: BaseWidgetParams[]): Promise<SearchResult> {
		return doSearch(constraintsB.value, buildFacets(params));
	}

	function refresh() {
		// Callers refresh after a delay or a request, when the user may have left and the route no longer has a bucket.
		if (disposed) return;
		updateConstraints();
		pendingRefresh++;
		const current = pendingRefresh;
		const countFacet = ['id:_count,type:list,offset:0,limit:0'];
		const requests: Promise<SearchResult>[] = [doSearch(constraints.value, countFacet)];
		if (constraintsB.value.length > 0) {
			requests.push(doSearch(constraintsB.value, countFacet));
		}
		Promise.all(requests).then(
			(responses) => {
				if (current !== pendingRefresh) return;
				if (typeof responses[0]['total'] === 'number') {
					total.value = responses[0]['total'];
				}
				if (responses.length > 1 && typeof responses[1]['total'] === 'number') {
					totalB.value = responses[1]['total'];
				} else {
					totalB.value = null;
				}
				generation.value++;
			},
			() => {
				if (current !== pendingRefresh) return;
				total.value = -1;
				totalB.value = null;
			},
		);
	}

	function reset() {
		pendingRefresh++;
		generation.value = 0;
		constraints.value = [];
		constraintsB.value = [];
		total.value = 0;
		totalB.value = null;
	}

	function addTo(target: Ref<Constraint[]>, field: string, value: string, replace: boolean, negated: boolean) {
		let subfield: string | null = null;
		const p = field.indexOf('$');
		if (p > 0) {
			subfield = field.substring(p + 1);
			field = field.substring(0, p);
		}
		const constraint = new Constraint(field, value, negated, subfield);
		if (target.value.some((c) => c.equals(constraint))) return;
		if (replace) {
			target.value = target.value.filter((c) => c.field !== constraint.field);
		}
		target.value = [...target.value, constraint];
		onLocationChange(locationParams());
	}

	function removeFrom(target: Ref<Constraint[]>, constraint: Constraint) {
		target.value = target.value.filter((c) => !c.equals(constraint));
		onLocationChange(locationParams());
	}

	function invertIn(target: Ref<Constraint[]>, constraint: Constraint) {
		target.value = target.value.map((c) => (c.equals(constraint) ? c.invert() : c));
		onLocationChange(locationParams());
	}

	const addConstraint = (field: string, value: string, replace = false, negated = false) => addTo(constraints, field, value, replace, negated);
	const addConstraintB = (field: string, value: string, replace = false, negated = false) => addTo(constraintsB, field, value, replace, negated);
	const removeConstraint = (constraint: Constraint) => removeFrom(constraints, constraint);
	const removeConstraintB = (constraint: Constraint) => removeFrom(constraintsB, constraint);
	const invertConstraint = (constraint: Constraint) => invertIn(constraints, constraint);
	const invertConstraintB = (constraint: Constraint) => invertIn(constraintsB, constraint);

	function swapAB() {
		const tmp = constraints.value;
		constraints.value = constraintsB.value.length ? constraintsB.value : [...constraints.value];
		constraintsB.value = tmp;
		onLocationChange(locationParams());
	}

	function addConstraints(newConstraints: Constraint[]) {
		constraints.value = [...constraints.value, ...newConstraints];
		onLocationChange(locationParams());
	}

	function getConstraints(field: string): Constraint[] {
		return constraints.value.filter((c) => c.field === field);
	}

	function getConstraintsB(field: string): Constraint[] {
		return constraintsB.value.filter((c) => c.field === field);
	}

	const api: DashboardApi = {
		constraints,
		constraintsB,
		total,
		totalB,
		generation,
		search,
		searchB,
		refresh,
		addConstraint,
		addConstraintB,
		addConstraints,
		swapAB,
		removeConstraint,
		removeConstraintB,
		invertConstraint,
		invertConstraintB,
		getConstraints,
		getConstraintsB,
	};

	return { ...api, reset };
}
