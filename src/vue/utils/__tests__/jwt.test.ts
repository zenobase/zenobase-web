import { describe, expect, it } from 'vitest';
import { decodeJwtExp } from '../jwt';

function jwt(payload: string): string {
	const base64url = btoa(payload).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	return `header.${base64url}.signature`;
}

describe('decodeJwtExp', () => {
	it('decodes base64url payloads containing - and _', () => {
		const token = jwt('{"exp":1700000000,"sub":"??>>"}');
		expect(token).toMatch(/[-_]/);
		expect(decodeJwtExp(token)).toEqual(new Date(1700000000 * 1000));
	});

	it('returns null without a numeric exp or for malformed tokens', () => {
		expect(decodeJwtExp(jwt('{"sub":"x"}'))).toBeNull();
		expect(decodeJwtExp(jwt('{"exp":"soon"}'))).toBeNull();
		expect(decodeJwtExp('not-a-jwt')).toBeNull();
	});
});
