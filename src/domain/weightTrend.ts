import { addDays, daysBetween, todayKey, type DayKey } from './date';
import type { WeightEntry } from './types';

/**
 * Weight trend.
 *
 * Scale weight swings a few pounds a day on water alone. Projections run off an
 * exponentially weighted trend line instead of the last reading, so a salty
 * dinner never rewrites someone's goal date.
 */

/** Days for the trend to close half the gap to a new reading. */
export const TREND_HALF_LIFE_DAYS = 10;

export interface TrendPoint {
  dayKey: DayKey;
  /** Raw scale reading, when one exists for this day. */
  actualLb: number | null;
  /** Smoothed trend value. */
  trendLb: number;
}

export function sortEntries(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : 0));
}

/** One reading per day — the latest logged wins. */
export function dedupeByDay(entries: WeightEntry[]): WeightEntry[] {
  const byDay = new Map<DayKey, WeightEntry>();
  for (const entry of sortEntries(entries)) {
    const existing = byDay.get(entry.dayKey);
    if (!existing || entry.loggedAt >= existing.loggedAt) byDay.set(entry.dayKey, entry);
  }
  return sortEntries([...byDay.values()]);
}

/**
 * Daily trend series from the first weigh-in through `today`.
 * Gaps are handled by decaying the smoothing factor with the gap length, so a
 * two-week gap lets the new reading count for much more than a daily one.
 */
export function buildTrendSeries(entries: WeightEntry[], today: DayKey = todayKey()): TrendPoint[] {
  const clean = dedupeByDay(entries);
  if (clean.length === 0) return [];

  const byDay = new Map(clean.map((e) => [e.dayKey, e.weightLb]));
  const start = clean[0].dayKey;
  const end = today >= clean[clean.length - 1].dayKey ? today : clean[clean.length - 1].dayKey;
  const span = Math.max(0, daysBetween(start, end));

  const points: TrendPoint[] = [];
  let trend = clean[0].weightLb;
  let daysSinceReading = 0;

  for (let i = 0; i <= span; i++) {
    const dayKey = addDays(start, i);
    const actual = byDay.get(dayKey) ?? null;
    if (actual !== null) {
      const gap = Math.max(1, daysSinceReading || 1);
      const alpha = i === 0 ? 1 : 1 - Math.pow(0.5, gap / TREND_HALF_LIFE_DAYS);
      trend = trend + alpha * (actual - trend);
      daysSinceReading = 0;
    }
    daysSinceReading += 1;
    points.push({ dayKey, actualLb: actual, trendLb: trend });
  }

  return points;
}

export interface WeightSummary {
  startWeightLb: number;
  latestWeightLb: number;
  /** Smoothed "where you actually are" number the forecast starts from. */
  trendWeightLb: number;
  totalChangeLb: number;
  /** Average weekly change over the trailing window, null when too little data. */
  weeklyChangeLb: number | null;
  entryCount: number;
  lastEntryDay: DayKey | null;
  daysSinceLastEntry: number | null;
}

export function summarizeWeight(
  entries: WeightEntry[],
  fallbackWeightLb: number,
  today: DayKey = todayKey(),
): WeightSummary {
  const clean = dedupeByDay(entries);
  if (clean.length === 0) {
    return {
      startWeightLb: fallbackWeightLb,
      latestWeightLb: fallbackWeightLb,
      trendWeightLb: fallbackWeightLb,
      totalChangeLb: 0,
      weeklyChangeLb: null,
      entryCount: 0,
      lastEntryDay: null,
      daysSinceLastEntry: null,
    };
  }

  const series = buildTrendSeries(clean, today);
  const trendWeightLb = series[series.length - 1].trendLb;
  const startWeightLb = clean[0].weightLb;
  const latest = clean[clean.length - 1];

  return {
    startWeightLb,
    latestWeightLb: latest.weightLb,
    trendWeightLb,
    totalChangeLb: trendWeightLb - startWeightLb,
    weeklyChangeLb: averageWeeklyChange(series),
    entryCount: clean.length,
    lastEntryDay: latest.dayKey,
    daysSinceLastEntry: daysBetween(latest.dayKey, today),
  };
}

/**
 * Average weekly change from the trend line over the last 28 days (or the whole
 * history when shorter). Needs at least a week of span to mean anything.
 */
export function averageWeeklyChange(series: TrendPoint[], windowDays = 28): number | null {
  if (series.length < 2) return null;
  const window = series.slice(Math.max(0, series.length - windowDays - 1));
  const first = window[0];
  const last = window[window.length - 1];
  const days = daysBetween(first.dayKey, last.dayKey);
  if (days < 7) return null;
  return ((last.trendLb - first.trendLb) / days) * 7;
}
