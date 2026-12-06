import { describe, expect, it } from 'vitest';
import { passkeyLabel, quotaResetLabel, readableBucketsLabel } from '../settingsLabels';

describe('quotaResetLabel', () => {
	it('counts down to the start of the next UTC month', () => {
		expect(quotaResetLabel(new Date('2026-01-30T22:30:00Z'))).toBe('Resets in 1d 1h');
		expect(quotaResetLabel(new Date('2026-12-31T23:59:30Z'))).toBe('Resets in 30s');
	});
});

describe('passkeyLabel', () => {
	it.each([
		[{ name: 'YubiKey', user_agent: 'iPhone' }, 'YubiKey'],
		[{ user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }, 'iPhone'],
		[{ user_agent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' }, 'iPad'],
		[{ user_agent: 'Mozilla/5.0 (Linux; Android 14)' }, 'Android'],
		[{ user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, 'Mac'],
		[{ user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, 'Windows'],
		[{ user_agent: 'Mozilla/5.0 (X11; Linux x86_64)' }, 'Linux'],
		[{ user_agent: 'curl/8.0' }, 'Passkey'],
		[{}, 'Passkey'],
	])('labels %j as %s', (passkey, expected) => {
		expect(passkeyLabel(passkey)).toBe(expected);
	});
});

describe('readableBucketsLabel', () => {
	it('counts the granted buckets', () => {
		expect([0, 1, 2].map(readableBucketsLabel)).toEqual(['No buckets granted', '1 bucket', '2 buckets']);
	});
});
