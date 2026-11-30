import { formatDuration } from './eventFormatter';

/** How long until the event quota resets, at the start of the next UTC month. */
export function quotaResetLabel(now: Date): string {
	const nextReset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
	return 'Resets in ' + formatDuration(nextReset - now.getTime());
}

/** Names a passkey, falling back to the device it was registered on. */
export function passkeyLabel(p: { name?: string; user_agent?: string }): string {
	return p.name || passkeyDevice(p.user_agent) || 'Passkey';
}

function passkeyDevice(ua: string | undefined): string | null {
	if (!ua) return null;
	if (/iPhone/i.test(ua)) return 'iPhone';
	if (/iPad/i.test(ua)) return 'iPad';
	if (/Android/i.test(ua)) return 'Android';
	if (/Mac OS X/i.test(ua)) return 'Mac';
	if (/Windows/i.test(ua)) return 'Windows';
	if (/Linux/i.test(ua)) return 'Linux';
	return null;
}

export function readableBucketsLabel(n: number): string {
	if (n === 0) return 'No buckets granted';
	return n === 1 ? '1 bucket' : `${n} buckets`;
}
