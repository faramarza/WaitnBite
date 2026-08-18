import type { DayKey } from '../domain/date';
import type { Plan } from '../domain/safety';
import type { CandidateMeal, Meal, Profile, WeightEntry } from '../domain/types';
import type { AuthUser, Entitlement } from '../services/types';

export interface NotificationPreferences {
  enabled: boolean;
  beforeDinner: boolean;
  nearBudget: boolean;
  weeklyProgress: boolean;
  weighInReminder: boolean;
  /** 24h local time for the pre-dinner nudge. */
  dinnerHour: number;
}

export interface Settings {
  notifications: NotificationPreferences;
  /** Overrides the system colour scheme when set. */
  appearance: 'system' | 'light' | 'dark';
  haptics: boolean;
}

export interface UsageCounters {
  /** `YYYY-MM` bucket the counts belong to. */
  periodKey: string;
  aiScans: number;
  voiceLogs: number;
  barcodeScans: number;
}

export interface AppState {
  hydrated: boolean;
  /** Persisted-record shape version; see `migrate` in store.ts. */
  schemaVersion?: number;
  onboardedAt: string | null;
  profile: Profile | null;
  plan: Plan | null;
  /** The daily calorie target actually in force (user may nudge it in Settings). */
  dailyTargetKcal: number | null;
  meals: Meal[];
  weights: WeightEntry[];
  /** The meal being considered in "Can I afford this?" — never auto-logged. */
  candidate: CandidateMeal | null;
  settings: Settings;
  entitlement: Entitlement;
  usage: UsageCounters;
  /** Signed-in account, or an anonymous device identity, or nothing yet. */
  user: AuthUser | null;
  /** ISO timestamp of the last successful sync; the pull cursor. */
  lastSyncedAt: string | null;
  syncState: 'idle' | 'syncing' | 'error';
  syncError: string | null;
  /** Day keys we've already fired a "projection moved" nudge for. */
  lastDriftNoticeDay: DayKey | null;
}

export const DEFAULT_SETTINGS: Settings = {
  notifications: {
    enabled: false,
    beforeDinner: true,
    nearBudget: true,
    weeklyProgress: true,
    weighInReminder: true,
    dinnerHour: 17,
  },
  appearance: 'system',
  haptics: true,
};

export function emptyUsage(periodKey: string): UsageCounters {
  return { periodKey, aiScans: 0, voiceLogs: 0, barcodeScans: 0 };
}

export const INITIAL_STATE: AppState = {
  hydrated: false,
  schemaVersion: 2,
  onboardedAt: null,
  profile: null,
  plan: null,
  dailyTargetKcal: null,
  meals: [],
  weights: [],
  candidate: null,
  settings: DEFAULT_SETTINGS,
  entitlement: 'free',
  usage: emptyUsage(''),
  user: null,
  lastSyncedAt: null,
  syncState: 'idle',
  syncError: null,
  lastDriftNoticeDay: null,
};
