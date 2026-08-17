import { addDays } from '../src/domain/date';
import { basalMetabolicRate, maintenanceCalories } from '../src/domain/energy';
import { ABSOLUTE_FLOOR_KCAL, buildPlan, computeLimits } from '../src/domain/safety';

const TODAY = '2026-08-17';

const baseInput = {
  sex: 'male' as const,
  age: 38,
  heightCm: 180,
  currentWeightLb: 240,
  goalWeightLb: 210,
  activity: 'light' as const,
  today: TODAY,
};

describe('energy model', () => {
  it('matches Mifflin–St Jeor for a known case', () => {
    // 80 kg, 180 cm, 30 y male → 10*80 + 6.25*180 - 5*30 + 5 = 1780
    const bmr = basalMetabolicRate({ sex: 'male', weightLb: 176.37, heightCm: 180, age: 30 });
    expect(Math.round(bmr)).toBe(1780);
  });

  it('places the "other" equation between male and female', () => {
    const shared = { weightLb: 176.37, heightCm: 180, age: 30 };
    const male = basalMetabolicRate({ ...shared, sex: 'male' });
    const female = basalMetabolicRate({ ...shared, sex: 'female' });
    const other = basalMetabolicRate({ ...shared, sex: 'other' });
    expect(other).toBeGreaterThan(female);
    expect(other).toBeLessThan(male);
  });

  it('scales maintenance by activity', () => {
    const sedentary = maintenanceCalories({ ...baseInput, weightLb: 240, activity: 'sedentary' });
    const athlete = maintenanceCalories({ ...baseInput, weightLb: 240, activity: 'athlete' });
    expect(athlete).toBeGreaterThan(sedentary * 1.5);
  });
});

describe('safety limits', () => {
  it('never lets the floor drop below the absolute minimum for the sex', () => {
    const limits = computeLimits({
      sex: 'female',
      age: 60,
      heightCm: 152,
      currentWeightLb: 120,
      activity: 'sedentary',
    });
    expect(limits.floorKcal).toBeGreaterThanOrEqual(ABSOLUTE_FLOOR_KCAL.female);
  });

  it('caps the weekly loss rate at 1% of body weight', () => {
    const limits = computeLimits({
      sex: 'male',
      age: 30,
      heightCm: 175,
      currentWeightLb: 150,
      activity: 'light',
    });
    expect(limits.maxWeeklyLossLb).toBeLessThanOrEqual(1.5);
  });
});

describe('buildPlan', () => {
  it('refuses an aggressive timeline and recommends a safer target instead', () => {
    // "Lose 30 lb in 30 days" — the example from the brief.
    const plan = buildPlan({ ...baseInput, desiredGoalDate: addDays(TODAY, 30) });

    expect(plan.verdict).toBe('too-aggressive');
    expect(plan.reasons.length).toBeGreaterThan(0);
    // The intake their request implies is dangerous...
    expect(plan.requested.impliedDailyKcal).toBeLessThan(plan.limits.floorKcal);
    // ...but what we hand back never is.
    expect(plan.recommended.dailyKcal).toBeGreaterThanOrEqual(plan.limits.floorKcal);
    expect(plan.recommended.weeklyRateLb).toBeLessThanOrEqual(2);
  });

  it('keeps the goal weight untouched when it slows the date down', () => {
    const plan = buildPlan({ ...baseInput, desiredGoalDate: addDays(TODAY, 30) });
    expect(plan.requested.totalChangeLb).toBe(30);
    expect(plan.direction).toBe('lose');
  });

  it('accepts a reasonable timeline and uses only the deficit it needs', () => {
    const plan = buildPlan({ ...baseInput, desiredGoalDate: addDays(TODAY, 210) });
    expect(['achievable', 'relaxed']).toContain(plan.verdict);
    expect(plan.recommended.dailyDeficitKcal).toBeLessThan(plan.limits.maxDeficitKcal + 10);
    expect(plan.reasons).toHaveLength(0);
  });

  it('never exceeds 25% of maintenance as a deficit', () => {
    const plan = buildPlan({ ...baseInput, desiredGoalDate: addDays(TODAY, 14) });
    expect(plan.recommended.dailyDeficitKcal).toBeLessThanOrEqual(
      plan.limits.maintenanceKcal * 0.25 + 10,
    );
  });

  it('handles a date in the past without producing nonsense', () => {
    const plan = buildPlan({ ...baseInput, desiredGoalDate: addDays(TODAY, -5) });
    expect(plan.verdict).toBe('invalid-date');
    expect(plan.recommended.dailyKcal).toBeGreaterThanOrEqual(plan.limits.floorKcal);
  });

  it('treats an equal goal weight as maintenance', () => {
    const plan = buildPlan({
      ...baseInput,
      goalWeightLb: baseInput.currentWeightLb,
      desiredGoalDate: addDays(TODAY, 60),
    });
    expect(plan.direction).toBe('maintain');
    expect(plan.recommended.dailyDeficitKcal).toBe(0);
  });

  it('caps a gain plan at a modest surplus', () => {
    const plan = buildPlan({
      ...baseInput,
      currentWeightLb: 150,
      goalWeightLb: 175,
      desiredGoalDate: addDays(TODAY, 30),
    });
    expect(plan.direction).toBe('gain');
    expect(plan.recommended.dailyKcal - plan.limits.maintenanceKcal).toBeLessThanOrEqual(510);
  });
});
