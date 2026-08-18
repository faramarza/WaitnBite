/**
 * Boot resilience.
 *
 * Persisted data is untrusted input. A partial write, an app downgrade, or a
 * hand-edited debug build can leave any field the wrong shape — and none of
 * those may stop the app from starting. These tests drive `store.hydrate()`
 * against deliberately hostile storage.
 */

let mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage[key] = value;
    }),
    removeItem: jest.fn(async (key: string) => {
      delete mockStorage[key];
    }),
  },
}));

import { store } from '../src/state/store';

const KEY = 'wnb.state.v1';

function write(value: unknown): void {
  mockStorage[KEY] = typeof value === 'string' ? value : JSON.stringify(value);
}

describe('hydrating from hostile storage', () => {
  beforeEach(() => {
    mockStorage = {};
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts cleanly with nothing stored', async () => {
    await store.hydrate();
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().meals).toEqual([]);
  });

  it('survives unparseable JSON', async () => {
    write('{not json at all');
    await store.hydrate();
    expect(store.getState().hydrated).toBe(true);
  });

  it('survives meals being the wrong type entirely', async () => {
    write({ schemaVersion: 2, meals: 'corrupted', weights: null });
    await store.hydrate();

    const state = store.getState();
    expect(state.hydrated).toBe(true);
    expect(state.meals).toEqual([]);
    expect(state.weights).toEqual([]);
  });

  it('drops null entries inside an otherwise valid collection', async () => {
    write({
      meals: [null, { id: 'm1', loggedAt: '2026-08-01T12:00:00Z', items: [] }],
      weights: [],
    });
    await store.hydrate();

    const meals = store.getState().meals;
    expect(meals).toHaveLength(1);
    expect(meals[0].id).toBe('m1');
  });

  it('stamps pre-sync records from loggedAt rather than "now"', async () => {
    write({
      // No schemaVersion — this is v1 data, written before sync existed.
      meals: [{ id: 'm1', loggedAt: '2026-08-01T12:00:00Z', items: [], dayKey: '2026-08-01' }],
      weights: [{ id: 'w1', loggedAt: '2026-08-01T07:00:00Z', dayKey: '2026-08-01', weightLb: 240 }],
    });
    await store.hydrate();

    const state = store.getState();
    expect(state.meals[0].updatedAt).toBe('2026-08-01T12:00:00Z');
    expect(state.weights[0].updatedAt).toBe('2026-08-01T07:00:00Z');
    expect(state.schemaVersion).toBe(2);
  });

  it('keeps a record with no timestamps at all, at the epoch', async () => {
    write({ meals: [{ id: 'm1', items: [] }] });
    await store.hydrate();

    const meal = store.getState().meals[0];
    expect(meal.id).toBe('m1');
    expect(new Date(meal.updatedAt).getTime()).toBe(0);
  });

  it('purges tombstones older than the retention window on load', async () => {
    const old = new Date(Date.now() - 90 * 86_400_000).toISOString();
    const recent = new Date(Date.now() - 2 * 86_400_000).toISOString();
    write({
      schemaVersion: 2,
      meals: [
        { id: 'stale', items: [], updatedAt: old, deletedAt: old },
        { id: 'fresh', items: [], updatedAt: recent, deletedAt: recent },
        { id: 'live', items: [], updatedAt: recent },
      ],
    });
    await store.hydrate();

    expect(store.getState().meals.map((m) => m.id).sort()).toEqual(['fresh', 'live']);
  });

  it('merges stored settings over defaults instead of replacing them', async () => {
    write({ schemaVersion: 2, settings: { appearance: 'light' } });
    await store.hydrate();

    const settings = store.getState().settings;
    expect(settings.appearance).toBe('light');
    // Untouched keys must survive, or a partial write erases preferences.
    expect(settings.notifications).toBeDefined();
    expect(settings.haptics).toBe(true);
  });
});
