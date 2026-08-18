import type { Syncable } from './types';

/**
 * Last-write-wins merge.
 *
 * Deliberately the simplest correct policy for this data. Meals and weigh-ins
 * are edited by one person on one device at a time; the pathological case for
 * LWW (two devices editing the same record concurrently) is rare here, and the
 * cost of getting it wrong is one meal entry, not a corrupted ledger. Anything
 * fancier — CRDTs, operational transforms — would be a lot of machinery for a
 * problem this app doesn't have.
 *
 * Two rules make it behave:
 *  - Ties go to the *remote* copy, so every device converges on the same answer
 *    instead of each stubbornly keeping its own.
 *  - A tombstone is a normal write. It wins if it is newer, which is what stops
 *    a delete on one phone from being resurrected by another phone's stale copy.
 */

export interface MergeResult<T> {
  merged: T[];
  /** Records whose local copy is newer — these are what we push back up. */
  toPush: T[];
  stats: { added: number; updated: number; unchanged: number; localWins: number };
}

type WithId = { id: string };

export function mergeRecords<T extends Syncable & WithId>(local: T[], remote: T[]): MergeResult<T> {
  const byId = new Map<string, T>(local.map((record) => [record.id, record]));
  const stats = { added: 0, updated: 0, unchanged: 0, localWins: 0 };
  const toPush: T[] = [];

  for (const incoming of remote) {
    const current = byId.get(incoming.id);

    if (!current) {
      byId.set(incoming.id, incoming);
      stats.added += 1;
      continue;
    }

    if (current.updatedAt > incoming.updatedAt) {
      // Our copy is newer — keep it and send it up.
      stats.localWins += 1;
      toPush.push(current);
    } else if (current.updatedAt < incoming.updatedAt) {
      byId.set(incoming.id, incoming);
      stats.updated += 1;
    } else {
      // Equal stamps: take the remote copy so every device lands in the same
      // place rather than each keeping its own version forever.
      byId.set(incoming.id, incoming);
      stats.unchanged += 1;
    }
  }

  // Anything the server didn't send back that we've touched since the last sync
  // is new or newly-edited locally, and needs pushing.
  const remoteIds = new Set(remote.map((r) => r.id));
  for (const record of local) {
    if (!remoteIds.has(record.id)) toPush.push(record);
  }

  return { merged: [...byId.values()], toPush, stats };
}

/**
 * Drops tombstones that are old enough that every device will have seen them.
 * Keeping them forever would grow storage without bound; dropping them too soon
 * lets a device that was offline resurrect a deleted record.
 */
export const TOMBSTONE_RETENTION_DAYS = 60;

export function purgeTombstones<T extends Syncable>(
  records: T[],
  now: Date = new Date(),
  retentionDays: number = TOMBSTONE_RETENTION_DAYS,
): T[] {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000).toISOString();
  return records.filter((record) => !record.deletedAt || record.deletedAt > cutoff);
}

/** Records changed since the last successful sync — the push set. */
export function changedSince<T extends Syncable>(records: T[], since: string | null): T[] {
  if (!since) return records;
  return records.filter((record) => record.updatedAt > since);
}
