import api, { ApiError } from '../api';
import type { AlertApi } from '../composables/useAlert';

export type TaskRunResult =
	/** The task ran without needing authorization. */
	| { outcome: 'ran' }
	/** The task's data source needs the user to authorize access at `url`. */
	| { outcome: 'authorize'; type: string; url: string }
	/** Credentials were created, but there is nothing to authorize. */
	| { outcome: 'credentials' }
	| { outcome: 'failed'; message: string };

/**
 * Runs a task, creating credentials when the server asks for them via `X-Credentials`.
 * The id of new credentials is kept in localStorage when the authorization URL doesn't carry it,
 * so the OAuth callback can find them.
 */
export async function runTask(taskId: string): Promise<TaskRunResult> {
	try {
		const response = await api.get<{ type: string }>(`/tasks/${taskId}`);
		const credentialsType = response.headers('X-Credentials');
		if (credentialsType) {
			return await createCredentials(credentialsType);
		}
		const url = response.headers('Link')?.match(/<(.+?)>/)?.[1];
		return url ? { outcome: 'authorize', type: response.data.type, url } : { outcome: 'ran' };
	} catch (e) {
		const status = e instanceof ApiError ? e.status : undefined;
		if (status === 403) return { outcome: 'failed', message: "Couldn't refresh a task. Insufficient quota?" };
		// The data source refused access; the server says why.
		if (status === 424) return { outcome: 'failed', message: `Couldn't refresh a task. ${((e as ApiError).data as { message: string }).message}` };
		if (status && status < 500) return { outcome: 'failed', message: "Couldn't refresh a task." };
		return { outcome: 'failed', message: "Couldn't refresh a task. Try again later or contact support." };
	}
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
