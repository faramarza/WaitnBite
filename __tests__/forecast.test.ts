import { addDays, daysBetween } from '../src/domain/date';
import { assessMealImpact, buildForecast, simulate } from '../src/domain/forecast';
import { createId } from '../src/lib/id';
import type { CandidateMeal, FoodItem, Meal, WeightEntry } from '../src/domain/types';

const TODAY = '2026-08-17';

const profile = {
  sex: 'male' as const,
  heightCm: 180,
  age: 38,
  activity: 'light' as const,
};

function item(name: string, kcal: number): FoodItem {
  return { id: createId('item'), name, kcal, quantity: 1, source: 'manual' };
}

function meal(dayKey: string, kcal: number): Meal {
  return {
    id: createId('meal'),
    dayKey,
    slot: 'lunch',
    items: [item('Food', kcal)],
    loggedAt: `${dayKey}T12:00:00.000Z`,
    source: 'manual',
    updatedAt: `${dayKey}T12:00:00.000Z`,
  };
}

function weighIn(dayKey: string, weightLb: number): WeightEntry {
  return {
      id: createId('w'),
      dayKey,
      weightLb,
      loggedAt: `${dayKey}T07:00:00.000Z`,
      updatedAt: `${dayKey}T07:00:00.000Z`,
    };
}

describe('simulate', () => {
  it('reaches the goal and returns a date', () => {
    const result = simulate({
      profile,
      startWeightLb: 240,
      goalWeightLb: 210,
      startDay: TODAY,
      todayKcal: 1900,
      futureKcal: 1900,
    });

    expect(result.goalDay).not.toBeNull();
    expect(result.daysToGoal).toBeGreaterThan(30);
    expect(result.daysToGoal).toBeLessThan(365);
  });

  it('decelerates rather than losing at a constant rate', () => {
    const result = simulate({
      profile,
      startWeightLb: 300,
      goalWeightLb: 180,
      startDay: TODAY,
      todayKcal: 2000,
      futureKcal: 2000,
    });

    const firstMonth = result.series[0].weightLb - result.series[30].weightLb;
    const sixthMonth = result.series[150].weightLb - result.series[180].weightLb;
    expect(firstMonth).toBeGreaterThan(sixthMonth);
  });

  it('reports no goal date and a settling weight when intake is too high', () => {
    const result = simulate({
      profile,
      startWeightLb: 240,
      goalWeightLb: 150,
      startDay: TODAY,
      todayKcal: 3200,
      futureKcal: 3200,
    });

    expect(result.goalDay).toBeNull();
    expect(result.settlingWeightLb).not.toBeNull();
    expect(result.settlingWeightLb!).toBeGreaterThan(150);
  });

  it('counts a goal as met when someone loses past it', () => {
    const result = simulate({
      profile,
      startWeightLb: 205,
      goalWeightLb: 210,
      startDay: TODAY,
      todayKcal: 2000,
      futureKcal: 2000,
      // They set out to lose; slipping below the target is success, not a new
      // target to gain back to.
      direction: 'lose',
    });
    expect(result.goalDay).toBe(TODAY);
    expect(result.daysToGoal).toBe(0);
  });

  it('treats the same numbers as unmet for someone trying to gain', () => {
    const result = simulate({
      profile,
      startWeightLb: 205,
      goalWeightLb: 210,
      startDay: TODAY,
      todayKcal: 3200,
      futureKcal: 3200,
      direction: 'gain',
    });
    expect(result.goalDay).not.toBe(TODAY);
  });
});

describe('buildForecast', () => {
  const base = {
    profile,
    goalWeightLb: 210,
    dailyTargetKcal: 1850,
    fallbackWeightLb: 240,
    today: TODAY,
    weights: [weighIn(addDays(TODAY, -14), 242), weighIn(TODAY, 240)],
  };

  it('is on track when logged days land on target', () => {
    const meals = [-1, -2, -3, -4, -5].map((offset) => meal(addDays(TODAY, offset), 1850));
    const forecast = buildForecast({ ...base, meals });

    expect(forecast.status).toBe('on-track');
    expect(Math.abs(forecast.driftDays ?? 0)).toBeLessThanOrEqual(2);
  });

  it('pushes the projected date out when intake consistently exceeds target', () => {
    const onPlan = [-1, -2, -3, -4, -5, -6, -7].map((o) => meal(addDays(TODAY, o), 1850));
    const over = [-1, -2, -3, -4, -5, -6, -7].map((o) => meal(addDays(TODAY, o), 2450));

    const steady = buildForecast({ ...base, meals: onPlan });
    const drifting = buildForecast({ ...base, meals: over });

    expect(steady.goalDay).not.toBeNull();
    expect(drifting.goalDay).not.toBeNull();
    expect(daysBetween(steady.goalDay!, drifting.goalDay!)).toBeGreaterThan(5);
    expect(['slightly-off', 'off-track']).toContain(drifting.status);
  });

  it('does not treat unlogged days as zero-calorie days', () => {
    const sparse = [meal(addDays(TODAY, -1), 1850)];
    const dense = [-1, -2, -3, -4, -5, -6, -7].map((o) => meal(addDays(TODAY, o), 1850));

    const a = buildForecast({ ...base, meals: sparse });
    const b = buildForecast({ ...base, meals: dense });

    // Both are on plan; a gap in logging must not fake a huge deficit.
    expect(a.goalDay).toBe(b.goalDay);
  });

  it('assumes today finishes at target when the user is still under it', () => {
    const forecast = buildForecast({ ...base, meals: [meal(TODAY, 300)] });
    expect(forecast.projectedTodayKcal).toBe(1850);
    expect(forecast.consumedTodayKcal).toBe(300);
  });

  it('projects from the smoothed trend, not the last scale reading', () => {
    const spiky = buildForecast({
      ...base,
      weights: [weighIn(addDays(TODAY, -6), 240), weighIn(TODAY, 246)],
      meals: [],
    });
    // A single +6 lb reading should not drag the trend all the way with it.
    expect(spiky.weight.trendWeightLb).toBeLessThan(244);
    expect(spiky.weight.trendWeightLb).toBeGreaterThan(240);
  });
});

describe('assessMealImpact', () => {
  const base = {
    profile,
    goalWeightLb: 210,
    dailyTargetKcal: 1850,
    fallbackWeightLb: 240,
    today: TODAY,
    weights: [weighIn(TODAY, 240)],
    meals: [meal(TODAY, 1240)],
  };

  const candidate: CandidateMeal = {
    id: 'cand',
    slot: 'dinner',
    items: [item('Grilled chicken', 320), item('Rice', 280), item('Avocado', 120), item('Sauce', 90)],
    source: 'photo',
    createdAt: `${TODAY}T18:00:00.000Z`,
  };

  it('reports the overage and does not log the meal', () => {
    const impact = assessMealImpact(base, candidate);

    expect(impact.mealKcal).toBe(810);
    expect(impact.todayTotalAfter).toBe(2050);
    expect(Math.round(impact.overBy)).toBe(200);
    expect(impact.fitsInBudget).toBe(false);
    // The "before" forecast is untouched by the candidate.
    expect(impact.before.consumedTodayKcal).toBe(1240);
  });

  it('moves the projected goal date by a small, sane amount', () => {
    const impact = assessMealImpact(base, candidate);
    expect(impact.goalDayShiftDays).not.toBeNull();
    expect(impact.goalDayShiftDays!).toBeGreaterThanOrEqual(0);
    // One meal must never swing a multi-month projection by more than a day or two.
    expect(impact.goalDayShiftDays!).toBeLessThanOrEqual(2);
  });

  it('says a meal fits when there is room for it', () => {
    const impact = assessMealImpact({ ...base, meals: [meal(TODAY, 500)] }, candidate);
    expect(impact.fitsInBudget).toBe(true);
    expect(impact.overBy).toBeLessThan(0);
    // Staying inside the budget shouldn't move the goal date at all.
    expect(impact.goalDayShiftDays).toBe(0);
  });
});
