import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import type { AuthClient } from '../authClient';

const auth0 = {
	isLoading: ref(false),
	isAuthenticated: ref(true),
	loginWithRedirect: vi.fn(),
	getAccessTokenSilently: vi.fn(),
	logout: vi.fn(),
};

vi.mock('@auth0/auth0-vue', () => ({ useAuth0: () => auth0 }));

let c: AuthClient;

beforeAll(async () => {
	// The Auth0 domain is read when the module loads, so import it fresh with a non-local one.
	vi.stubEnv('VITE_AUTH0_DOMAIN', 'example.auth0.com');
	vi.resetModules();
	const { useAuthClient } = await import('../authClient');
	c = useAuthClient();
});

beforeEach(() => {
	auth0.isLoading.value = false;
	auth0.getAccessTokenSilently.mockResolvedValue('t1');
});

describe('Auth0 adapter', () => {
	it('waits for Auth0 to finish loading', async () => {
		auth0.isLoading.value = true;
		let done = false;
		const result = c.isAuthenticated().then((v) => {
			done = true;
			return v;
		});
		await nextTick();
		expect(done).toBe(false);

		auth0.isLoading.value = false;

		expect(await result).toBe(true);
	});

	it('maps ignoreCache to cacheMode off', async () => {
		expect(await c.getTokenSilently()).toBe('t1');
		await c.getTokenSilently({ ignoreCache: true });

		expect(auth0.getAccessTokenSilently.mock.calls).toEqual([[{ cacheMode: 'on' }], [{ cacheMode: 'off' }]]);
	});

	it('rejects an empty token', async () => {
		auth0.getAccessTokenSilently.mockResolvedValue('');

		await expect(c.getTokenSilently()).rejects.toThrow('No access token');
	});

	it('passes screen_hint only when given', async () => {
		await c.loginWithRedirect();
		await c.loginWithRedirect({ screen_hint: 'signup' });

		expect(auth0.loginWithRedirect.mock.calls).toEqual([[{ authorizationParams: {} }], [{ authorizationParams: { screen_hint: 'signup' } }]]);
	});
});
