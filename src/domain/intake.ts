import { addDays, daysBetween, todayKey, type DayKey } from './date';
import { mealKcal, type Meal } from './types';

/**
 * Rolling intake statistics.
 *
 * The forecast must not lurch because of one big lunch. Everything here is an
 * exponentially weighted average over *completed, logged* days, so a single day
 * moves the pace a little and a repeated pattern moves it a lot.
 */

/** Days after which an observation carries half its original weight. */
const HALF_LIFE_DAYS = 7;
/** How far back we look at all. */
export const INTAKE_WINDOW_DAYS = 21;
/** Days of history before we fully trust the observed pattern. */
const FULL_CONFIDENCE_DAYS = 10;

export function dailyTotals(meals: Meal[]): Record<DayKey, number> {
  const totals: Record<DayKey, number> = {};
  for (const meal of meals) {
    totals[meal.dayKey] = (totals[meal.dayKey] ?? 0) + mealKcal(meal);
  }
  return totals;
}

export function consumedOn(meals: Meal[], day: DayKey): number {
  return meals.reduce((sum, m) => (m.dayKey === day ? sum + mealKcal(m) : sum), 0);
}

export interface IntakeStats {
  /** Completed days (excluding today) that have at least one logged meal. */
  loggedDays: number;
  /** EWMA of daily intake across those days, or null when there is no history. */
  averageKcal: number | null;
  /** EWMA of (actual − target). Positive means eating above plan. */
  driftKcal: number;
  /** 0–1, how much we let history override the plan. */
  confidence: number;
  /** What we expect the user to eat on a *future* day. */
  expectedDailyKcal: number;
  daysWithinTargetLast7: number;
  loggedDaysLast7: number;
  /** Days in the window whose logged total exceeded the target. */
  daysOverTarget: number;
}

/**
 * Days with no logged food are treated as *unknown*, not as zero-calorie days —
 * assuming a fast because someone forgot to log would wildly skew the forecast.
 */
export function computeIntakeStats(
  meals: Meal[],
  dailyTargetKcal: number,
  today: DayKey = todayKey(),
): IntakeStats {
  const totals = dailyTotals(meals);

  let weightSum = 0;
  let valueSum = 0;
  let driftSum = 0;
  let loggedDays = 0;
  let daysOverTarget = 0;
  let loggedDaysLast7 = 0;
  let daysWithinTargetLast7 = 0;

  for (let back = 1; back <= INTAKE_WINDOW_DAYS; back++) {
    const day = addDays(today, -back);
    const total = totals[day];
    if (total === undefined) continue;

    const weight = Math.pow(0.5, back / HALF_LIFE_DAYS);
    weightSum += weight;
    valueSum += total * weight;
    driftSum += (total - dailyTargetKcal) * weight;
    loggedDays += 1;
    if (total > dailyTargetKcal) daysOverTarget += 1;
    if (back <= 7) {
      loggedDaysLast7 += 1;
      if (total <= dailyTargetKcal) daysWithinTargetLast7 += 1;
    }
  }

  const averageKcal = weightSum > 0 ? valueSum / weightSum : null;
  const rawDrift = weightSum > 0 ? driftSum / weightSum : 0;
  const confidence = Math.min(1, loggedDays / FULL_CONFIDENCE_DAYS);

  // Blend the observed pattern toward the plan: with little history we mostly
  // trust the plan, with three solid weeks we mostly trust the behaviour.
  const dampedDrift = rawDrift * confidence;
  const expectedDailyKcal = clamp(
    dailyTargetKcal + dampedDrift,
    dailyTargetKcal - 600,
    dailyTargetKcal + 1200,
  );

  return {
    loggedDays,
    averageKcal,
    driftKcal: rawDrift,
    confidence,
    expectedDailyKcal,
    daysWithinTargetLast7,
    loggedDaysLast7,
    daysOverTarget,
  };
}

/**
 * What today will most likely end at.
 *
 * Below target we assume the user eats up to their budget — logging a 300 kcal
 * breakfast should not make the app promise a faster goal date. Above target we
 * take what is actually on the books.
 */
export function projectedTodayKcal(consumedKcal: number, dailyTargetKcal: number): number {
  return Math.max(consumedKcal, dailyTargetKcal);
}

/** Totals for the last `days` days, oldest first, `null` for unlogged days. */
export function recentDailyTotals(
  meals: Meal[],
  days: number,
  today: DayKey = todayKey(),
): { dayKey: DayKey; kcal: number | null }[] {
  const totals = dailyTotals(meals);
  const out: { dayKey: DayKey; kcal: number | null }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dayKey = addDays(today, -i);
    out.push({ dayKey, kcal: totals[dayKey] ?? null });
  }
  return out;
}

/** Consecutive completed days at or under target, ending yesterday. */
export function currentOnTargetStreak(
  meals: Meal[],
  dailyTargetKcal: number,
  today: DayKey = todayKey(),
): number {
  const totals = dailyTotals(meals);
  let streak = 0;
  for (let back = 1; back <= 60; back++) {
    const total = totals[addDays(today, -back)];
    if (total === undefined || total > dailyTargetKcal) break;
    streak += 1;
  }
  return streak;
}

export function daysSince(day: DayKey, today: DayKey = todayKey()): number {
  return daysBetween(day, today);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
