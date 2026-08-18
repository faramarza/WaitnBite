import { changedSince, mergeRecords, purgeTombstones } from '../domain/merge';
import type { Meal, Profile, WeightEntry } from '../domain/types';
import {
  adoptRemoteProfile,
  applyMergedRecords,
  setSyncState,
} from '../state/actions';
import { getState } from '../state/store';
import { supabase } from './supabase';
import type { AuthService, SyncOutcome, SyncService } from './types';

/**
 * Cloud sync.
 *
 * Offline-first: the device is always the working copy, and sync reconciles it
 * with the server rather than the other way round. Every step is safe to repeat,
 * because the merge is idempotent — a sync that dies halfway leaves the device
 * usable and the next attempt picks up cleanly.
 *
 * Settings are deliberately *not* synced. Appearance, haptics and notification
 * times are properties of a device, not of a person; copying them across would
 * be surprising rather than helpful.
 */

interface MealRow {
  id: string;
  user_id: string;
  day_key: string;
  slot: string;
  name: string | null;
  items: unknown;
  logged_at: string;
  photo_uri: string | null;
  note: string | null;
  source: string;
  confidence: string | null;
  updated_at: string;
  deleted_at: string | null;
}

interface WeightRow {
  id: string;
  user_id: string;
  day_key: string;
  weight_lb: number;
  logged_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ProfileRow {
  user_id: string;
  profile: Profile;
  daily_target_kcal: number | null;
  updated_at: string;
}

export class SupabaseSyncService implements SyncService {
  constructor(private readonly auth: AuthService) {}

  async isAvailable(): Promise<boolean> {
    const client = supabase();
    if (!client) return false;
    const user = await this.auth.currentUser();
    return Boolean(user && !user.isAnonymous);
  }

  async sync(): Promise<SyncOutcome> {
    const client = supabase();
    if (!client) return { ok: false, pulled: 0, pushed: 0, error: 'No backend configured' };

    const user = await this.auth.currentUser();
    if (!user || user.isAnonymous) {
      return { ok: false, pulled: 0, pushed: 0, error: 'Not signed in' };
    }

    setSyncState('syncing');
    const state = getState();
    const since = state.lastSyncedAt;

    try {
      // Pull everything the server has changed since our last successful sync.
      // Tombstones come down too — that's how deletes travel.
      const [remoteMeals, remoteWeights] = await Promise.all([
        this.pull<MealRow>('meals', user.id, since),
        this.pull<WeightRow>('weight_entries', user.id, since),
      ]);

      const mealMerge = mergeRecords(state.meals, remoteMeals.map(toMeal));
      const weightMerge = mergeRecords(state.weights, remoteWeights.map(toWeightEntry));

      applyMergedRecords({
        meals: purgeTombstones(mealMerge.merged),
        weights: purgeTombstones(weightMerge.merged),
      });

      // Push our local changes: anything edited since the cursor, plus anything
      // the merge decided our copy won.
      const mealsToPush = dedupeById([
        ...changedSince(state.meals, since),
        ...mealMerge.toPush,
      ]);
      const weightsToPush = dedupeById([
        ...changedSince(state.weights, since),
        ...weightMerge.toPush,
      ]);

      if (mealsToPush.length > 0) {
        const { error } = await client
          .from('meals')
          .upsert(mealsToPush.map((meal) => toMealRow(meal, user.id)));
        if (error) throw error;
      }

      if (weightsToPush.length > 0) {
        const { error } = await client
          .from('weight_entries')
          .upsert(weightsToPush.map((entry) => toWeightRow(entry, user.id)));
        if (error) throw error;
      }

      await this.syncProfile(user.id);

      // Stamp the cursor only after every step succeeded, so a partial failure
      // is retried rather than silently skipped next time.
      const syncedAt = new Date().toISOString();
      setSyncState('idle', { lastSyncedAt: syncedAt, syncError: null });

      return {
        ok: true,
        syncedAt,
        pulled: remoteMeals.length + remoteWeights.length,
        pushed: mealsToPush.length + weightsToPush.length,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sync failed';
      setSyncState('error', { syncError: message });
      return { ok: false, pulled: 0, pushed: 0, error: message };
    }
  }

  private async pull<T>(table: string, userId: string, since: string | null): Promise<T[]> {
    const client = supabase();
    if (!client) return [];

    let query = client.from(table).select('*').eq('user_id', userId);
    if (since) query = query.gt('updated_at', since);

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as T[];
  }

  /**
   * The profile is a single row, so last-write-wins is decided by comparing the
   * server's stamp with the device's. A fresh device with no profile adopts the
   * server's, which is what makes "sign in on a new phone" work.
   */
  private async syncProfile(userId: string): Promise<void> {
    const client = supabase();
    if (!client) return;

    const state = getState();
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;

    const remote = data as ProfileRow | null;

    if (!state.profile) {
      if (remote) adoptRemoteProfile(remote.profile, remote.daily_target_kcal);
      return;
    }

    const localStamp = state.onboardedAt ?? new Date(0).toISOString();
    if (remote && remote.updated_at > localStamp) {
      // The server's copy is newer, but we never yank someone's plan out from
      // under them mid-session — adopt only when there's nothing local.
      return;
    }

    const { error: upsertError } = await client.from('profiles').upsert({
      user_id: userId,
      profile: state.profile,
      daily_target_kcal: state.dailyTargetKcal,
      updated_at: new Date().toISOString(),
    });
    if (upsertError) throw upsertError;
  }
}

function dedupeById<T extends { id: string }>(records: T[]): T[] {
  return [...new Map(records.map((r) => [r.id, r])).values()];
}

/**
 * Server rows are untrusted input, even though it's our own data: a row edited
 * by hand, written by an older client, or half-migrated must not be able to
 * crash the app on the next pull.
 */
function toMeal(row: MealRow): Meal {
  return {
    id: row.id,
    dayKey: row.day_key,
    slot: row.slot as Meal['slot'],
    name: row.name ?? undefined,
    items: Array.isArray(row.items) ? (row.items as Meal['items']) : [],
    loggedAt: row.logged_at,
    photoUri: row.photo_uri ?? undefined,
    note: row.note ?? undefined,
    source: row.source as Meal['source'],
    confidence: (row.confidence as Meal['confidence']) ?? undefined,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  };
}

function toMealRow(meal: Meal, userId: string): Omit<MealRow, 'user_id'> & { user_id: string } {
  return {
    id: meal.id,
    user_id: userId,
    day_key: meal.dayKey,
    slot: meal.slot,
    name: meal.name ?? null,
    items: meal.items,
    logged_at: meal.loggedAt,
    // Photos stay on the device: uploading every meal picture would balloon
    // storage costs and the estimate doesn't need them after the fact.
    photo_uri: null,
    note: meal.note ?? null,
    source: meal.source,
    confidence: meal.confidence ?? null,
    updated_at: meal.updatedAt,
    deleted_at: meal.deletedAt ?? null,
  };
}

function toWeightEntry(row: WeightRow): WeightEntry {
  return {
    id: row.id,
    dayKey: row.day_key,
    weightLb: Number.isFinite(row.weight_lb) ? row.weight_lb : 0,
    loggedAt: row.logged_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  };
}

function toWeightRow(entry: WeightEntry, userId: string): WeightRow {
  return {
    id: entry.id,
    user_id: userId,
    day_key: entry.dayKey,
    weight_lb: entry.weightLb,
    logged_at: entry.loggedAt,
    updated_at: entry.updatedAt,
    deleted_at: entry.deletedAt ?? null,
  };
}

/** Used when no backend is configured — sync is simply unavailable. */
export class NoopSyncService implements SyncService {
  async isAvailable(): Promise<boolean> {
    return false;
  }
  async sync(): Promise<SyncOutcome> {
    return { ok: false, pulled: 0, pushed: 0, error: 'Sync is not configured' };
  }
}
