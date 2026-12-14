// A lazy route whose JS or CSS chunk fails to load aborts the navigation. That happens when the network drops
// (e.g. an iOS web view resuming from the background) and on every tab left open across a deploy, since each
// deploy serves a new build and the old chunks are gone. Reloading the target page usually recovers.

const RELOAD_KEY = 'chunkReloadAt';
const RELOAD_COOLDOWN_MS = 30_000;

const CHUNK_ERROR_PATTERNS = [
	'Failed to fetch dynamically imported module', // Chrome
	'error loading dynamically imported module', // Firefox
	'Importing a module script failed', // Safari
	'Unable to preload CSS', // Vite
];

export type ChunkLoadOutcome = 'reloading' | 'offline' | 'failed';

const outcomes = new WeakMap<object, ChunkLoadOutcome>();

export function isChunkLoadError(error: unknown): error is Error {
	return error instanceof Error && CHUNK_ERROR_PATTERNS.some((pattern) => error.message.includes(pattern));
}

/** How recoverFromChunkLoadError handled this error, if it did. */
export function chunkLoadOutcome(error: unknown): ChunkLoadOutcome | undefined {
	return typeof error === 'object' && error !== null ? outcomes.get(error) : undefined;
}

/** Whether the error was dealt with (reloading, or offline with nothing to fix) and needn't be reported. */
export function isRecoveredChunkLoadError(error: unknown): boolean {
	const outcome = chunkLoadOutcome(error);
	return outcome === 'reloading' || outcome === 'offline';
}

function readReloadAt(): number {
	try {
		return Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
	} catch {
		return 0;
	}
}

function writeReloadAt(time: number): boolean {
	try {
		sessionStorage.setItem(RELOAD_KEY, String(time));
		return true;
	} catch {
		return false;
	}
}

/**
 * Handles a chunk load error by loading the target page from scratch. Reloads at most once per cooldown (and not
 * at all without sessionStorage), so a persistent failure is reported instead of looping. Errors while offline
 * aren't reported either: there's nothing to fix.
 */
export function recoverFromChunkLoadError(error: Error, targetHref: string, reload = () => window.location.reload()): ChunkLoadOutcome {
	const outcome = attemptReload(targetHref, reload);
	outcomes.set(error, outcome);
	return outcome;
}

function attemptReload(targetHref: string, reload: () => void): ChunkLoadOutcome {
	if (!navigator.onLine) return 'offline';
	const now = Date.now();
	if (now - readReloadAt() < RELOAD_COOLDOWN_MS || !writeReloadAt(now)) return 'failed';
	const url = new URL(targetHref, window.location.href).href;
	if (url !== window.location.href) {
		window.history.pushState(null, '', url);
	}
	reload();
	return 'reloading';
}
