import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useRef, useSyncExternalStore } from 'react';

import { purgeTombstones } from '../domain/merge';
import type { Meal, WeightEntry } from '../domain/types';
import { INITIAL_STATE, type AppState } from './types';

/**
 * A tiny observable store.
 *
 * The app's data is small and mostly written in bursts (log a meal, log a
 * weight), so a hand-rolled store keeps the dependency surface small while still
 * giving selector-level subscriptions through `useSyncExternalStore`.
 * Persistence is debounced so a slider drag doesn't hammer AsyncStorage.
 */

const STORAGE_KEY = 'wnb.state.v1';
const PERSIST_DEBOUNCE_MS = 300;

/**
 * Bumped whenever persisted records change shape. v2 added the sync fields
 * (`updatedAt`, `deletedAt`) to meals and weigh-ins.
 */
const SCHEMA_VERSION = 2;

/**
 * Anything read back off disk is untrusted: a partial write, a downgrade, or a
 * hand-edited debug build can leave a field the wrong shape entirely. Losing
 * one malformed collection beats failing to boot.
 */
function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/**
 * Forward-migrates whatever is on disk.
 *
 * Records written before sync existed have no `updatedAt`. Stamping them from
 * `loggedAt` — the time the user actually recorded them — gives every record a
 * sensible clock without inventing "everything changed just now", which would
 * make a first sync push the entire history as fresh edits.
 */
function migrate(restored: Partial<PersistedState>): Partial<PersistedState> {
  const meals = asArray<Meal>(restored.meals);
  const weights = asArray<WeightEntry>(restored.weights);

  if (restored.schemaVersion === SCHEMA_VERSION) {
    return { ...restored, meals: purgeTombstones(meals), weights: purgeTombstones(weights) };
  }

  const stamp = <T extends { loggedAt?: string; updatedAt?: string }>(record: T): T =>
    record?.updatedAt
      ? record
      : { ...record, updatedAt: record?.loggedAt ?? new Date(0).toISOString() };

  return {
    ...restored,
    schemaVersion: SCHEMA_VERSION,
    meals: purgeTombstones(meals.filter(isRecord).map(stamp)),
    weights: purgeTombstones(weights.filter(isRecord).map(stamp)),
  };
}

function isRecord(value: unknown): boolean {
  return Boolean(value) && typeof value === 'object';
}

type Listener = () => void;

/** Everything except transient flags is written to disk. */
type PersistedState = Omit<AppState, 'hydrated'>;

class Store {
  private state: AppState = INITIAL_STATE;
  private listeners = new Set<Listener>();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  getState = (): AppState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set = (updater: (state: AppState) => AppState, options?: { persist?: boolean }): void => {
    const next = updater(this.state);
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) listener();
    if (options?.persist !== false) this.schedulePersist();
  };

  private schedulePersist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => void this.persist(), PERSIST_DEBOUNCE_MS);
  }

  async persist(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    const { hydrated: _hydrated, ...persisted } = this.state;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch (error) {
      // Losing a write is recoverable; crashing the app over it is not.
      if (__DEV__) console.warn('[store] persist failed', error);
    }
  }

  async hydrate(): Promise<void> {
    let restored: Partial<PersistedState> = {};
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) restored = JSON.parse(raw) as Partial<PersistedState>;
    } catch (error) {
      if (__DEV__) console.warn('[store] hydrate failed', error);
    }

    // A migration that throws would leave the app stuck on the splash screen
    // forever, which is worse than starting empty.
    let migrated: Partial<PersistedState>;
    try {
      migrated = migrate(restored);
    } catch (error) {
      if (__DEV__) console.warn('[store] migration failed, starting fresh', error);
      migrated = {};
    }

    this.set(
      (state) => ({
        ...state,
        ...migrated,
        settings: { ...state.settings, ...(migrated.settings ?? {}) },
        usage: { ...state.usage, ...(migrated.usage ?? {}) },
        hydrated: true,
      }),
      { persist: false },
    );

    // Migrations and tombstone purging both change what's on disk; write once.
    if (restored.schemaVersion !== SCHEMA_VERSION) void this.persist();
  }

  /** Wipes everything — used by Settings → "Start over". */
  async reset(): Promise<void> {
    await AsyncStorage.removeItem(STORAGE_KEY);
    this.set(() => ({ ...INITIAL_STATE, hydrated: true }), { persist: false });
  }
}

export const store = new Store();

/** Shallow equality so selectors may return small objects/tuples safely. */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const keysA = Object.keys(a as object);
  const keysB = Object.keys(b as object);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) =>
    Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

/**
 * Subscribe to a slice of state.
 *
 * The snapshot is memoised behind an equality check, so a selector that builds
 * a fresh object each call still returns a stable reference and won't spin
 * `useSyncExternalStore`.
 */
export function useAppState<T>(
  selector: (state: AppState) => T,
  isEqual: (a: T, b: T) => boolean = shallowEqual,
): T {
  const cache = useRef<{ value: T } | null>(null);

  const getSnapshot = useCallback(() => {
    const next = selector(store.getState());
    if (cache.current && isEqual(cache.current.value, next)) return cache.current.value;
    cache.current = { value: next };
    return next;
    // Selector/comparator identity is allowed to change between renders; the
    // cache makes that harmless.
  }, [selector, isEqual]);

  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

export function getState(): AppState {
  return store.getState();
}
