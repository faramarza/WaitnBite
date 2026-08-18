import { budgetTone } from '../src/domain/budget';
import { addDays, describeDayDelta, formatLongDate, daysBetween } from '../src/domain/date';
import {
  computeIntakeStats,
  consumedOn,
  currentOnTargetStreak,
  projectedTodayKcal,
} from '../src/domain/intake';
import { recommendCombo, suggestAdjustments } from '../src/domain/suggestions';
import type { CandidateMeal, FoodItem, Meal, WeightEntry } from '../src/domain/types';
import { summarizeWeight } from '../src/domain/weightTrend';
import { createId } from '../src/lib/id';

const TODAY = '2026-08-17';
const TARGET = 1850;

function meal(dayKey: string, kcal: number): Meal {
  return {
    id: createId('meal'),
    dayKey,
    slot: 'lunch',
    items: [{ id: createId('i'), name: 'Food', kcal, quantity: 1, source: 'manual' }],
    loggedAt: `${dayKey}T12:00:00.000Z`,
    source: 'manual',
    updatedAt: `${dayKey}T12:00:00.000Z`,
  };
}

describe('intake statistics', () => {
  it('weights recent days more heavily than older ones', () => {
    const recentSpike = [meal(addDays(TODAY, -1), 2600), meal(addDays(TODAY, -14), 1850)];
    const oldSpike = [meal(addDays(TODAY, -14), 2600), meal(addDays(TODAY, -1), 1850)];

    const recent = computeIntakeStats(recentSpike, TARGET, TODAY);
    const old = computeIntakeStats(oldSpike, TARGET, TODAY);

    expect(recent.driftKcal).toBeGreaterThan(old.driftKcal);
  });

  it('damps the drift when there is barely any history', () => {
    const oneDay = computeIntakeStats([meal(addDays(TODAY, -1), 2850)], TARGET, TODAY);
    const manyDays = computeIntakeStats(
      Array.from({ length: 10 }, (_, i) => meal(addDays(TODAY, -(i + 1)), 2850)),
      TARGET,
      TODAY,
    );

    expect(oneDay.confidence).toBeLessThan(manyDays.confidence);
    expect(oneDay.expectedDailyKcal).toBeLessThan(manyDays.expectedDailyKcal);
  });

  it('ignores days with no logged food rather than counting them as zero', () => {
    const stats = computeIntakeStats([meal(addDays(TODAY, -1), 1850)], TARGET, TODAY);
    expect(stats.loggedDays).toBe(1);
    expect(stats.averageKcal).toBe(1850);
  });

  it('excludes today from the completed-day window', () => {
    const stats = computeIntakeStats([meal(TODAY, 4000)], TARGET, TODAY);
    expect(stats.loggedDays).toBe(0);
    expect(stats.expectedDailyKcal).toBe(TARGET);
  });

  it('assumes an under-budget day still finishes at target', () => {
    expect(projectedTodayKcal(400, TARGET)).toBe(TARGET);
    expect(projectedTodayKcal(2200, TARGET)).toBe(2200);
  });

  it('counts an on-target streak of completed days', () => {
    const meals = [1, 2, 3].map((back) => meal(addDays(TODAY, -back), 1700));
    expect(currentOnTargetStreak(meals, TARGET, TODAY)).toBe(3);
  });

  it('sums only the requested day', () => {
    const meals = [meal(TODAY, 500), meal(TODAY, 300), meal(addDays(TODAY, -1), 900)];
    expect(consumedOn(meals, TODAY)).toBe(800);
  });
});

describe('budget tone', () => {
  it('follows the green / amber / red rule', () => {
    expect(budgetTone(900, 1850)).toBe('good');
    expect(budgetTone(1700, 1850)).toBe('caution');
    expect(budgetTone(1850, 1850)).toBe('over');
    expect(budgetTone(2100, 1850)).toBe('over');
  });
});

describe('weight trend', () => {
  function weighIn(dayKey: string, weightLb: number): WeightEntry {
    return {
      id: createId('w'),
      dayKey,
      weightLb,
      loggedAt: `${dayKey}T07:00:00.000Z`,
      updatedAt: `${dayKey}T07:00:00.000Z`,
    };
  }

  it('smooths a one-day spike', () => {
    const entries = [
      weighIn(addDays(TODAY, -3), 240),
      weighIn(addDays(TODAY, -2), 239.5),
      weighIn(addDays(TODAY, -1), 239),
      weighIn(TODAY, 244),
    ];
    const summary = summarizeWeight(entries, 240, TODAY);
    expect(summary.latestWeightLb).toBe(244);
    expect(summary.trendWeightLb).toBeLessThan(241);
  });

  it('keeps one reading per day, latest wins', () => {
    const entries = [
      { id: 'a', dayKey: TODAY, weightLb: 240, loggedAt: `${TODAY}T07:00:00.000Z`, updatedAt: `${TODAY}T07:00:00.000Z` },
      { id: 'b', dayKey: TODAY, weightLb: 238, loggedAt: `${TODAY}T19:00:00.000Z`, updatedAt: `${TODAY}T19:00:00.000Z` },
    ];
    const summary = summarizeWeight(entries, 240, TODAY);
    expect(summary.entryCount).toBe(1);
    expect(summary.latestWeightLb).toBe(238);
  });

  it('needs a week of span before reporting a weekly rate', () => {
    const short = summarizeWeight(
      [weighIn(addDays(TODAY, -2), 240), weighIn(TODAY, 239)],
      240,
      TODAY,
    );
    expect(short.weeklyChangeLb).toBeNull();

    const long = summarizeWeight(
      [weighIn(addDays(TODAY, -21), 245), weighIn(addDays(TODAY, -10), 242), weighIn(TODAY, 240)],
      245,
      TODAY,
    );
    expect(long.weeklyChangeLb).not.toBeNull();
    expect(long.weeklyChangeLb!).toBeLessThan(0);
  });

  it('falls back to the onboarding weight with no readings', () => {
    const summary = summarizeWeight([], 240, TODAY);
    expect(summary.trendWeightLb).toBe(240);
    expect(summary.entryCount).toBe(0);
  });
});

describe('meal adjustments', () => {
  function foodItem(name: string, kcal: number): FoodItem {
    return { id: createId('i'), name, kcal, quantity: 1, source: 'photo' };
  }

  const candidate: CandidateMeal = {
    id: 'c',
    slot: 'dinner',
    items: [
      foodItem('Cheeseburger', 620),
      foodItem('French fries', 420),
      foodItem('Creamy sauce', 90),
      foodItem('Rice', 280),
    ],
    source: 'photo',
    createdAt: `${TODAY}T18:00:00.000Z`,
  };

  it('offers removals and halvings, biggest saving first', () => {
    const suggestions = suggestAdjustments(candidate);
    expect(suggestions.length).toBeGreaterThan(3);
    expect(suggestions[0].deltaKcal).toBeLessThanOrEqual(suggestions[1].deltaKcal);
    expect(suggestions.every((s) => s.deltaKcal < 0)).toBe(true);
  });

  it('phrases easily-skipped items as "skip" and staples as "half"', () => {
    const labels = suggestAdjustments(candidate).map((s) => s.label);
    expect(labels).toContain('Skip the creamy sauce');
    expect(labels).toContain('Half the rice');
  });

  it('recommends a single adjustment when one closes the gap', () => {
    const combo = recommendCombo(candidate, 200);
    expect(combo).toHaveLength(1);
    expect(Math.abs(combo[0].deltaKcal)).toBeGreaterThanOrEqual(200);
  });

  it('stacks adjustments across items for a big gap', () => {
    const combo = recommendCombo(candidate, 1000);
    expect(combo.length).toBeGreaterThan(1);
    const total = combo.reduce((sum, a) => sum + Math.abs(a.deltaKcal), 0);
    expect(total).toBeGreaterThanOrEqual(1000);
    // Never two suggestions for the same item.
    expect(new Set(combo.map((a) => a.itemId)).size).toBe(combo.length);
  });

  it('suggests nothing when the meal already fits', () => {
    expect(recommendCombo(candidate, 0)).toHaveLength(0);
  });
});

describe('date helpers', () => {
  it('formats the app’s long-date voice', () => {
    expect(formatLongDate('2026-10-14')).toBe('October 14');
  });

  it('counts days across a month boundary', () => {
    expect(daysBetween('2026-10-30', '2026-11-02')).toBe(3);
  });

  it('describes deltas in human units', () => {
    expect(describeDayDelta(0)).toBe('no change');
    expect(describeDayDelta(1)).toBe('1 day');
    expect(describeDayDelta(4)).toBe('4 days');
    expect(describeDayDelta(21)).toBe('3 weeks');
  });
});
