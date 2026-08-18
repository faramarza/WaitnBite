import { AppState as RNAppState, type AppStateStatus } from 'react-native';

import { services } from '../services';
import type { SyncOutcome } from '../services/types';
import { getState, store } from '../state/store';

/**
 * When to sync.
 *
 * Syncing on every keystroke would be wasteful and syncing only on launch would
 * lose a day's logging if the app is never restarted. The middle ground:
 *
 *  - on launch and whenever the app returns to the foreground
 *  - a debounced pass after data changes, so a burst of edits costs one round trip
 *  - never more often than the floor below
 *
 * Everything funnels through `syncNow`, which refuses to run two syncs at once —
 * concurrent passes would race on the merge and could push stale records.
 */

const DEBOUNCE_MS = 4_000;
const MIN_INTERVAL_MS = 30_000;

let inFlight: Promise<SyncOutcome> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastRunAt = 0;

export async function syncNow(options?: { force?: boolean }): Promise<SyncOutcome> {
  if (inFlight) return inFlight;

  const since = Date.now() - lastRunAt;
  if (!options?.force && since < MIN_INTERVAL_MS) {
    return { ok: true, pulled: 0, pushed: 0 };
  }

  const sync = services().sync;

  // Availability hits the network, so it can reject. Sync is best-effort: an
  // unreachable backend must never surface as an unhandled rejection.
  try {
    if (!(await sync.isAvailable())) {
      return { ok: false, pulled: 0, pushed: 0, error: 'Not signed in' };
    }
  } catch (error) {
    return {
      ok: false,
      pulled: 0,
      pushed: 0,
      error: error instanceof Error ? error.message : 'Sync unavailable',
    };
  }

  inFlight = sync
    .sync()
    .catch((error: unknown) => ({
      ok: false as const,
      pulled: 0,
      pushed: 0,
      error: error instanceof Error ? error.message : 'Sync failed',
    }))
    .finally(() => {
      inFlight = null;
      lastRunAt = Date.now();
    });

  return inFlight;
}

/** Coalesces a burst of edits into one sync. */
export function scheduleSync(): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncNow();
  }, DEBOUNCE_MS);
}

/**
 * Starts background syncing. Returns a teardown so the app's root can clean up.
 */
export function startSyncController(): () => void {
  void syncNow({ force: true });

  const onAppStateChange = (status: AppStateStatus) => {
    if (status === 'active') void syncNow();
  };
  const subscription = RNAppState.addEventListener('change', onAppStateChange);

  // Any change to the records we sync schedules a pass.
  let previousMeals = getState().meals;
  let previousWeights = getState().weights;
  const unsubscribe = store.subscribe(() => {
    const state = getState();
    if (state.meals !== previousMeals || state.weights !== previousWeights) {
      previousMeals = state.meals;
      previousWeights = state.weights;
      scheduleSync();
    }
  });

  return () => {
    subscription.remove();
    unsubscribe();
    if (debounceTimer) clearTimeout(debounceTimer);
  };
}
