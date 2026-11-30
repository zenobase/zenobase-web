/** JWT payloads are base64url, which `atob` rejects until `-`/`_` are mapped back. */
export function decodeJwtExp(token: string): Date | null {
	try {
		const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
		const payload = JSON.parse(atob(base64));
		return typeof payload.exp === 'number' ? new Date(payload.exp * 1000) : null;
	} catch {
		return null;
	}
}
