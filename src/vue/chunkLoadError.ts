// A lazy route whose chunk fails to load aborts the navigation. That happens on flaky networks and in tabs left
// open across a deploy (each deploy serves a new build, so old chunks are gone). Reloading the target page recovers.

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

export function chunkLoadOutcome(error: unknown): ChunkLoadOutcome | undefined {
	return error instanceof Object ? outcomes.get(error) : undefined;
}

/** Reloading or offline: nothing to report. */
export function isRecoveredChunkLoadError(error: unknown): boolean {
	const outcome = chunkLoadOutcome(error);
	return outcome === 'reloading' || outcome === 'offline';
}

// Allows one reload per cooldown so a persistent failure can't loop; none without sessionStorage.
function claimReload(): boolean {
	try {
		const now = Date.now();
		if (now - Number(sessionStorage.getItem(RELOAD_KEY)) < RELOAD_COOLDOWN_MS) return false;
		sessionStorage.setItem(RELOAD_KEY, String(now));
		return true;
	} catch {
		return false;
	}
}

/** Loads the target page from scratch if the error is a chunk load error, and records the outcome. */
export function recoverFromChunkLoadError(error: unknown, targetHref: string, reload = () => window.location.reload()): ChunkLoadOutcome | undefined {
	if (!(error instanceof Error && CHUNK_ERROR_PATTERNS.some((pattern) => error.message.includes(pattern)))) return undefined;
	let outcome: ChunkLoadOutcome;
	if (!navigator.onLine) {
		outcome = 'offline';
	} else if (!claimReload()) {
		outcome = 'failed';
	} else {
		const url = new URL(targetHref, window.location.href).href;
		if (url !== window.location.href) {
			window.history.pushState(null, '', url);
		}
		reload();
		outcome = 'reloading';
	}
	outcomes.set(error, outcome);
	return outcome;
}
