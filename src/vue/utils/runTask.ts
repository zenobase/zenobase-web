import api, { ApiError } from '../api';
import type { AlertApi } from '../composables/useAlert';

export type TaskRunResult =
	/** The task ran without needing authorization. */
	| { outcome: 'ran' }
	/** The task's data source needs the user to authorize access at `url`. */
	| { outcome: 'authorize'; type: string; url: string }
	/** Credentials were created, but there is nothing to authorize. */
	| { outcome: 'credentials' }
	/** The task is still queued or running. */
	| { outcome: 'pending'; message: string }
	| { outcome: 'failed'; message: string };

interface Refresh {
	'@id': string;
	type: string;
	state: 'queued' | 'running' | 'succeeded' | 'failed';
	error?: 'missing-credentials' | 'incomplete-credentials' | 'access-refused' | 'quota' | 'unavailable' | 'error';
	credentials?: string;
	authorizationUrl?: string;
	message?: string;
}

const MAX_WAIT_MS = 60_000;
const TRY_LATER = "Couldn't refresh a task. Try again later or contact support.";

/**
 * Runs a task and waits for the outcome, creating credentials if they're missing.
 * The id of new credentials is kept in localStorage when the authorization URL doesn't carry it,
 * so the OAuth callback can find them.
 */
export async function runTask(taskId: string): Promise<TaskRunResult> {
	try {
		const refresh = await awaitRefresh(taskId);
		if (refresh.state === 'succeeded') return { outcome: 'ran' };
		if (refresh.state !== 'failed') return { outcome: 'pending', message: 'This is taking a while. New data will show up once the task is done.' };
		switch (refresh.error) {
			case 'missing-credentials':
				return await createCredentials(refresh.credentials!);
			case 'incomplete-credentials':
				return { outcome: 'authorize', type: refresh.type, url: refresh.authorizationUrl! };
			case 'access-refused':
				// The data source refused access; the server says why.
				return { outcome: 'failed', message: `Couldn't refresh a task. ${refresh.message}` };
			case 'quota':
				return { outcome: 'failed', message: "Couldn't refresh a task. Insufficient quota?" };
			default:
				return { outcome: 'failed', message: TRY_LATER };
		}
	} catch (e) {
		const status = e instanceof ApiError ? e.status : undefined;
		// A 404 means that the server restarted and forgot the refresh.
		return { outcome: 'failed', message: status && status < 500 && status !== 404 ? "Couldn't refresh a task." : TRY_LATER };
	}
}

/** Creates a refresh, and polls it until it settles or `MAX_WAIT_MS` have passed. */
async function awaitRefresh(taskId: string): Promise<Refresh> {
	const deadline = Date.now() + MAX_WAIT_MS;
	let response = await api.post<Refresh>('/refreshes/', { task: taskId });
	while ((response.data.state === 'queued' || response.data.state === 'running') && Date.now() < deadline) {
		const seconds = Number(response.headers('Retry-After') ?? 2);
		await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
		try {
			response = await api.get<Refresh>(`/refreshes/${response.data['@id']}`);
		} catch (e) {
			// The refresh goes on without us, so a dropped connection or a server error only costs a poll.
			if (e instanceof ApiError && e.status < 500) throw e;
		}
	}
	return response.data;
}

async function createCredentials(type: string): Promise<TaskRunResult> {
	try {
		const { data } = await api.post<{ '@id': string; authorizationUrl?: string }>('/credentials/', { type });
		if (!data.authorizationUrl) return { outcome: 'credentials' };
		if (data['@id'] && !data.authorizationUrl.includes(data['@id'])) {
			localStorage.setItem('credentials', data['@id']);
		}
		return { outcome: 'authorize', type, url: data.authorizationUrl };
	} catch {
		return { outcome: 'failed', message: "Can't create credentials." };
	}
}

/** Offers to authorize a task's data source from the alert bar. */
export function showAuthorization(alertApi: AlertApi, { type, url }: { type: string; url: string }) {
	alertApi.show(`${type} requires authorization`, 'error', '', { label: 'Authorize', url });
}
