import { todayKey } from '../domain/date';
import {
  beforeDinnerNotification,
  driftNotification,
  nearBudgetNotification,
  onTargetStreakNotification,
  weighInNotification,
} from '../domain/copy';
import type { Forecast } from '../domain/forecast';
import { services } from '../services';
import { markDriftNotice } from '../state/actions';
import { getState } from '../state/store';
import type { AppState } from '../state/types';

/**
 * Notification planner.
 *
 * Turns current state into the small set of daily reminders the user opted in
 * to, plus at most one "your projection moved" nudge per day. Everything is
 * derived from state rather than fired ad hoc, so we can't end up with stale
 * duplicates after a settings change.
 */

const DRIFT_NOTICE_THRESHOLD_DAYS = 3;

/**
 * Every function here is a best-effort side effect fired from a UI callback.
 * Notification APIs reject for entirely ordinary reasons — permission revoked
 * mid-session, the module missing on a platform, a scheduling limit — and none
 * of that should surface as an unhandled rejection while someone is logging a
 * meal. Each entry point therefore swallows its own failures.
 */
export async function syncScheduledNotifications(
  state: AppState,
  forecast: Forecast | null,
): Promise<void> {
  try {
    await syncScheduledNotificationsUnsafe(state, forecast);
  } catch (error) {
    if (__DEV__) console.warn('[notifications] scheduling failed', error);
  }
}

async function syncScheduledNotificationsUnsafe(
  state: AppState,
  forecast: Forecast | null,
): Promise<void> {
  const { notifications } = services();
  const prefs = state.settings.notifications;

  if (!prefs.enabled) {
    await notifications.cancelAll();
    return;
  }

  const granted = await notifications.hasPermission();
  if (!granted) return;

  const target = state.dailyTargetKcal ?? 2000;
  const remaining = forecast ? Math.max(0, target - forecast.consumedTodayKcal) : target;

  if (prefs.beforeDinner) {
    const copy = beforeDinnerNotification(remaining);
    await notifications.schedule({ ...copy, hour: prefs.dinnerHour, minute: 0 });
  } else {
    await notifications.cancel('before-dinner');
  }

  if (prefs.weeklyProgress && forecast) {
    const { daysWithinTargetLast7, loggedDaysLast7 } = forecast.intake;
    const copy = onTargetStreakNotification(daysWithinTargetLast7, Math.max(7, loggedDaysLast7));
    // Sunday evening recap.
    await notifications.schedule({ ...copy, hour: 19, minute: 30 });
  } else {
    await notifications.cancel('on-target-streak');
  }

  if (prefs.weighInReminder) {
    await notifications.schedule({ ...weighInNotification(), hour: 8, minute: 0 });
  } else {
    await notifications.cancel('weigh-in');
  }
}

/**
 * Fires the "you're close to today's budget" nudge, at most once per crossing.
 * Called after a meal is logged rather than on a timer.
 */
export async function maybeNotifyNearBudget(consumedKcal: number, targetKcal: number): Promise<void> {
  try {
    await notifyNearBudget(consumedKcal, targetKcal);
  } catch (error) {
    if (__DEV__) console.warn('[notifications] near-budget nudge failed', error);
  }
}

async function notifyNearBudget(consumedKcal: number, targetKcal: number): Promise<void> {
  const state = getState();
  if (!state.settings.notifications.enabled || !state.settings.notifications.nearBudget) return;

  const ratio = targetKcal > 0 ? consumedKcal / targetKcal : 0;
  if (ratio < 0.9 || ratio >= 1.05) return;

  const copy = nearBudgetNotification(ratio * 100, targetKcal - consumedKcal);
  await services().notifications.notifyNow(copy.title, copy.body);
}

/** Fires at most one projection-drift notice per day. */
export async function maybeNotifyDrift(forecast: Forecast | null): Promise<void> {
  try {
    await notifyDrift(forecast);
  } catch (error) {
    if (__DEV__) console.warn('[notifications] drift nudge failed', error);
  }
}

async function notifyDrift(forecast: Forecast | null): Promise<void> {
  if (!forecast || forecast.driftDays === null) return;

  const state = getState();
  const today = todayKey();
  if (state.lastDriftNoticeDay === today) return;
  if (Math.abs(forecast.driftDays) < DRIFT_NOTICE_THRESHOLD_DAYS) return;
  if (!state.settings.notifications.enabled) return;

  const copy = driftNotification(forecast.driftDays);
  await services().notifications.notifyNow(copy.title, copy.body);
  markDriftNotice(today);
}
