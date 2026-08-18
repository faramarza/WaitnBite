import { changedSince, mergeRecords, purgeTombstones } from '../src/domain/merge';
import type { Meal, WeightEntry } from '../src/domain/types';
import { liveOnly } from '../src/domain/types';

interface Row {
  id: string;
  value: string;
  updatedAt: string;
  deletedAt?: string;
}

const row = (id: string, value: string, updatedAt: string, deletedAt?: string): Row => ({
  id,
  value,
  updatedAt,
  ...(deletedAt ? { deletedAt } : {}),
});

describe('last-write-wins merge', () => {
  it('takes records the device has never seen', () => {
    const result = mergeRecords<Row>([], [row('a', 'remote', '2026-08-01T00:00:00Z')]);
    expect(result.merged).toHaveLength(1);
    expect(result.merged[0].value).toBe('remote');
    expect(result.stats.added).toBe(1);
  });

  it('keeps the newer copy when both sides have edited', () => {
    const local = [row('a', 'local', '2026-08-02T00:00:00Z')];
    const remote = [row('a', 'remote', '2026-08-01T00:00:00Z')];

    const result = mergeRecords(local, remote);
    expect(result.merged[0].value).toBe('local');
    // Ours is newer, so it has to go back up or the server stays stale.
    expect(result.toPush.map((r) => r.value)).toContain('local');
  });

  it('accepts the remote copy when it is newer', () => {
    const result = mergeRecords(
      [row('a', 'local', '2026-08-01T00:00:00Z')],
      [row('a', 'remote', '2026-08-02T00:00:00Z')],
    );
    expect(result.merged[0].value).toBe('remote');
    expect(result.toPush).toHaveLength(0);
  });

  it('breaks ties toward remote so every device converges', () => {
    const stamp = '2026-08-01T00:00:00Z';
    const a = mergeRecords([row('x', 'phone', stamp)], [row('x', 'server', stamp)]);
    const b = mergeRecords([row('x', 'tablet', stamp)], [row('x', 'server', stamp)]);
    expect(a.merged[0].value).toBe('server');
    expect(b.merged[0].value).toBe(a.merged[0].value);
  });

  it('lets a newer delete win over an older edit', () => {
    const result = mergeRecords(
      [row('a', 'edited', '2026-08-01T00:00:00Z')],
      [row('a', 'gone', '2026-08-02T00:00:00Z', '2026-08-02T00:00:00Z')],
    );
    expect(result.merged[0].deletedAt).toBeDefined();
    expect(liveOnly(result.merged)).toHaveLength(0);
  });

  it('does not resurrect a record deleted locally after the server copy', () => {
    const result = mergeRecords(
      [row('a', 'gone', '2026-08-03T00:00:00Z', '2026-08-03T00:00:00Z')],
      [row('a', 'stale', '2026-08-01T00:00:00Z')],
    );
    expect(liveOnly(result.merged)).toHaveLength(0);
    expect(result.toPush).toHaveLength(1);
  });

  it('queues local-only records for pushing', () => {
    const result = mergeRecords([row('new', 'mine', '2026-08-05T00:00:00Z')], []);
    expect(result.toPush).toHaveLength(1);
    expect(result.merged).toHaveLength(1);
  });

  it('is idempotent — merging twice changes nothing', () => {
    const local = [row('a', 'one', '2026-08-01T00:00:00Z')];
    const remote = [row('a', 'two', '2026-08-02T00:00:00Z'), row('b', 'three', '2026-08-02T00:00:00Z')];

    const once = mergeRecords(local, remote);
    const twice = mergeRecords(once.merged, remote);
    expect(twice.merged).toEqual(once.merged);
  });
});

describe('tombstone retention', () => {
  const now = new Date('2026-08-17T00:00:00Z');

  it('keeps recent tombstones so offline devices still learn about the delete', () => {
    const records = [row('a', 'gone', '2026-08-10T00:00:00Z', '2026-08-10T00:00:00Z')];
    expect(purgeTombstones(records, now)).toHaveLength(1);
  });

  it('drops tombstones older than the retention window', () => {
    const records = [row('a', 'gone', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')];
    expect(purgeTombstones(records, now)).toHaveLength(0);
  });

  it('never drops live records', () => {
    const records = [row('a', 'here', '2020-01-01T00:00:00Z')];
    expect(purgeTombstones(records, now)).toHaveLength(1);
  });
});

describe('change detection', () => {
  it('returns everything on a first sync', () => {
    const records = [row('a', 'x', '2026-08-01T00:00:00Z')];
    expect(changedSince(records, null)).toHaveLength(1);
  });

  it('returns only records touched since the last sync', () => {
    const records = [
      row('old', 'x', '2026-08-01T00:00:00Z'),
      row('new', 'y', '2026-08-10T00:00:00Z'),
    ];
    const changed = changedSince(records, '2026-08-05T00:00:00Z');
    expect(changed.map((r) => r.id)).toEqual(['new']);
  });
});

describe('domain records are syncable', () => {
  it('filters tombstoned meals and weigh-ins out of live reads', () => {
    const meals: Meal[] = [
      {
        id: 'm1',
        dayKey: '2026-08-17',
        slot: 'lunch',
        items: [],
        loggedAt: '2026-08-17T12:00:00Z',
        source: 'manual',
        updatedAt: '2026-08-17T12:00:00Z',
      },
      {
        id: 'm2',
        dayKey: '2026-08-17',
        slot: 'dinner',
        items: [],
        loggedAt: '2026-08-17T19:00:00Z',
        source: 'manual',
        updatedAt: '2026-08-17T20:00:00Z',
        deletedAt: '2026-08-17T20:00:00Z',
      },
    ];
    const weights: WeightEntry[] = [
      {
        id: 'w1',
        dayKey: '2026-08-17',
        weightLb: 240,
        loggedAt: '2026-08-17T07:00:00Z',
        updatedAt: '2026-08-17T07:00:00Z',
        deletedAt: '2026-08-17T08:00:00Z',
      },
    ];

    expect(liveOnly(meals).map((m) => m.id)).toEqual(['m1']);
    expect(liveOnly(weights)).toHaveLength(0);
  });
});
