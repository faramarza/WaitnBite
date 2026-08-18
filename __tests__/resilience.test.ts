import {
  daysBetween,
  formatClockTime,
  formatLongDate,
  formatRelativeDay,
  formatShortDate,
  formatWeekday,
  isValidDayKey,
} from '../src/domain/date';
import { aggregateConfidence, itemsOf, mealKcal, mealKcalRange } from '../src/domain/types';

/**
 * Malformed-input resilience.
 *
 * Day keys and meal items both arrive from persisted storage and from synced
 * rows, neither of which is guaranteed well-formed. Before these guards a bad
 * day key rendered as the literal string "undefined NaN", and a meal whose
 * items weren't an array threw out of `mealKcal` — which every screen that
 * totals a day calls.
 */

describe('day key validation', () => {
  it('accepts well-formed keys', () => {
    expect(isValidDayKey('2026-08-17')).toBe(true);
    expect(isValidDayKey('2026-02-29')).toBe(true); // 2026 isn't a leap year; JS rolls it to Mar 1
  });

  it('rejects anything else', () => {
    for (const bad of ['garbage', '', '2026-8-17', '17/08/2026', null, undefined, 42, {}]) {
      expect(isValidDayKey(bad)).toBe(false);
    }
  });
});

describe('date formatting with bad input', () => {
  const bad = 'garbage';

  it('never renders "undefined NaN"', () => {
    for (const rendered of [
      formatLongDate(bad),
      formatShortDate(bad),
      formatWeekday(bad),
      formatRelativeDay(bad),
    ]) {
      expect(rendered).toBe('—');
      expect(rendered).not.toMatch(/undefined|NaN/);
    }
  });

  it('does not claim a malformed date is "Today"', () => {
    // daysBetween returns 0 for an unparseable key, which would otherwise read
    // as today.
    expect(formatRelativeDay(bad)).not.toBe('Today');
  });

  it('returns 0 rather than NaN from daysBetween', () => {
    expect(daysBetween(bad, '2026-08-17')).toBe(0);
    expect(Number.isNaN(daysBetween(bad, bad))).toBe(false);
  });

  it('handles an unparseable timestamp', () => {
    expect(formatClockTime('not a date')).toBe('—');
    expect(formatClockTime('2026-08-17T13:05:00Z')).toMatch(/\d{1,2}:\d{2} (AM|PM)/);
  });

  it('still formats good values normally', () => {
    expect(formatLongDate('2026-10-14')).toBe('October 14');
  });
});

describe('meal totals with malformed records', () => {
  const item = (kcal: number, quantity = 1) => ({
    id: 'i',
    name: 'Food',
    kcal,
    quantity,
    source: 'manual' as const,
  });

  it('totals a well-formed meal', () => {
    expect(mealKcal({ items: [item(300), item(200, 2)] })).toBe(700);
  });

  it('treats a non-array items field as empty instead of throwing', () => {
    // @ts-expect-error deliberately malformed, mimicking a corrupt synced row
    expect(() => mealKcal({ items: 'not-an-array' })).not.toThrow();
    // @ts-expect-error deliberately malformed
    expect(mealKcal({ items: 'not-an-array' })).toBe(0);
    // @ts-expect-error deliberately malformed
    expect(mealKcal({ items: null })).toBe(0);
    // @ts-expect-error deliberately malformed
    expect(mealKcal({})).toBe(0);
  });

  it('skips items with non-numeric values rather than producing NaN', () => {
    // @ts-expect-error deliberately malformed
    const total = mealKcal({ items: [item(300), { kcal: 'lots', quantity: 1 }, item(100)] });
    expect(total).toBe(400);
    expect(Number.isNaN(total)).toBe(false);
  });

  it('applies the same guard to the estimate range', () => {
    // @ts-expect-error deliberately malformed
    expect(() => mealKcalRange({ items: undefined })).not.toThrow();
    // @ts-expect-error deliberately malformed
    expect(mealKcalRange({ items: undefined })).toEqual({ low: 0, high: 0 });
  });

  it('normalises items access for callers', () => {
    expect(itemsOf({ items: [item(1)] })).toHaveLength(1);
    expect(itemsOf({ items: 'nope' })).toEqual([]);
    expect(itemsOf({})).toEqual([]);
  });

  it('survives null entries when aggregating confidence', () => {
    // @ts-expect-error deliberately malformed
    expect(() => aggregateConfidence([null, item(100)])).not.toThrow();
    // @ts-expect-error deliberately malformed
    expect(aggregateConfidence('nope')).toBeUndefined();
  });
});
