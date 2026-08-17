import { addDays, daysBetween, todayKey, type DayKey } from './date';
import {
  KCAL_PER_LB,
  activityMultiplier,
  adaptationFactor,
  basalMetabolicRate,
} from './energy';
import { computeIntakeStats, consumedOn, projectedTodayKcal, type IntakeStats } from './intake';
import type { ActivityLevel, CandidateMeal, Meal, Sex, WeightEntry } from './types';
import { mealKcal } from './types';
import { summarizeWeight, type WeightSummary } from './weightTrend';

/**
 * The forecasting engine.
 *
 * Rather than dividing pounds by 3,500 once, we step forward one simulated day
 * at a time. As weight falls, BMR falls with it, and a slow metabolic adaptation
 * term is layered on — so projections decelerate the way real weight loss does
 * instead of promising a straight line forever.
 */

const MAX_SIMULATION_DAYS = 365 * 3;
const MAX_SERIES_DAYS = 400;

export interface SimulationProfile {
  sex: Sex;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
}

export interface SimulationInput {
  profile: SimulationProfile;
  startWeightLb: number;
  goalWeightLb: number;
  startDay: DayKey;
  /** Intake assumed for day 0 (today). */
  todayKcal: number;
  /** Intake assumed for every day after today. */
  futureKcal: number;
  /**
   * Which way the user is trying to go. Defaults to whatever the current weight
   * implies, but callers should pass the *original* intent: someone who set out
   * to lose and has slipped past their goal has met it, not acquired a new
   * target to gain back to.
   */
  direction?: 'lose' | 'gain';
  maxDays?: number;
}

export interface SimulationResult {
  /** Day the trend line is projected to cross the goal, or null if it never does. */
  goalDay: DayKey | null;
  daysToGoal: number | null;
  series: { dayKey: DayKey; weightLb: number }[];
  weightAfterDays: (days: number) => number;
  /** Average weekly change over the first four projected weeks. */
  weeklyChangeLb: number;
  /** Weight at which intake and expenditure balance out, if the goal isn't reached. */
  settlingWeightLb: number | null;
}

export function simulate(input: SimulationInput): SimulationResult {
  const { profile, startWeightLb, goalWeightLb, startDay } = input;
  const maxDays = input.maxDays ?? MAX_SIMULATION_DAYS;
  const multiplier = activityMultiplier(profile.activity);
  const losing = input.direction ? input.direction === 'lose' : startWeightLb > goalWeightLb;

  const series: { dayKey: DayKey; weightLb: number }[] = [{ dayKey: startDay, weightLb: startWeightLb }];

  let weight = startWeightLb;
  let daysInDeficit = 0;
  let goalDay: DayKey | null = null;
  let daysToGoal: number | null = null;
  let weightAtDay28 = startWeightLb;

  if (reachedGoal(weight, goalWeightLb, losing)) {
    return {
      goalDay: startDay,
      daysToGoal: 0,
      series,
      weightAfterDays: () => startWeightLb,
      weeklyChangeLb: 0,
      settlingWeightLb: null,
    };
  }

  for (let day = 0; day < maxDays; day++) {
    const intake = day === 0 ? input.todayKcal : input.futureKcal;

    const bmr = basalMetabolicRate({
      sex: profile.sex,
      weightLb: weight,
      heightCm: profile.heightCm,
      age: profile.age,
    });
    const expenditure = bmr * multiplier * adaptationFactor(daysInDeficit);
    const balance = expenditure - intake; // positive => losing

    if (balance > 0) daysInDeficit += 1;
    else daysInDeficit = Math.max(0, daysInDeficit - 1);

    const previous = weight;
    weight -= balance / KCAL_PER_LB;

    const dayKey = addDays(startDay, day + 1);
    if (day + 1 <= MAX_SERIES_DAYS) series.push({ dayKey, weightLb: weight });
    if (day + 1 === 28) weightAtDay28 = weight;

    if (goalDay === null && reachedGoal(weight, goalWeightLb, losing)) {
      // Interpolate inside the day so a goal crossed at noon doesn't round up a day.
      const span = previous - weight;
      const fraction = span === 0 ? 0 : (previous - goalWeightLb) / span;
      const exactDays = day + Math.min(1, Math.max(0, fraction));
      daysToGoal = Math.round(exactDays);
      goalDay = addDays(startDay, daysToGoal);
      break;
    }
  }

  const settlingWeightLb =
    goalDay === null ? estimateSettlingWeight(profile, input.futureKcal, weight) : null;

  const weeklyChangeLb = ((weightAtDay28 - startWeightLb) / 28) * 7;

  return {
    goalDay,
    daysToGoal,
    series,
    weightAfterDays: (days: number) => {
      const index = Math.min(Math.max(0, days), series.length - 1);
      return series[index].weightLb;
    },
    weeklyChangeLb,
    settlingWeightLb,
  };
}

function reachedGoal(weight: number, goal: number, losing: boolean): boolean {
  return losing ? weight <= goal : weight >= goal;
}

/**
 * Where the body would level off if this intake continued indefinitely — the
 * weight at which maintenance equals intake. Used for the honest "you'd settle
 * around X" message when a goal isn't reachable at the current pace.
 */
function estimateSettlingWeight(
  profile: SimulationProfile,
  intakeKcal: number,
  seedWeightLb: number,
): number | null {
  const multiplier = activityMultiplier(profile.activity);
  const adapted = multiplier * adaptationFactor(MAX_SIMULATION_DAYS);
  let weight = seedWeightLb;
  for (let i = 0; i < 200; i++) {
    const bmr = basalMetabolicRate({
      sex: profile.sex,
      weightLb: weight,
      heightCm: profile.heightCm,
      age: profile.age,
    });
    const expenditure = bmr * adapted;
    const error = expenditure - intakeKcal;
    if (Math.abs(error) < 1) break;
    // d(expenditure)/d(weight) = 10 kg-coefficient / LB_PER_KG * multiplier
    const slope = (10 / 2.2046226218) * adapted;
    weight -= error / slope;
    if (!Number.isFinite(weight) || weight < 40 || weight > 1200) return null;
  }
  return Number.isFinite(weight) ? weight : null;
}

// ---------------------------------------------------------------------------
// High-level forecast built from real app state
// ---------------------------------------------------------------------------

export type TrackStatus = 'ahead' | 'on-track' | 'slightly-off' | 'off-track' | 'unreachable';

export interface ForecastInput {
  profile: SimulationProfile;
  goalWeightLb: number;
  dailyTargetKcal: number;
  meals: Meal[];
  weights: WeightEntry[];
  /** Onboarding weight, used before any weigh-in exists. */
  fallbackWeightLb: number;
  today?: DayKey;
  /** A meal being considered but not yet eaten. */
  candidate?: CandidateMeal | null;
}

export interface Forecast {
  today: DayKey;
  weight: WeightSummary;
  intake: IntakeStats;
  consumedTodayKcal: number;
  remainingTodayKcal: number;
  projectedTodayKcal: number;
  expectedDailyKcal: number;
  goalDay: DayKey | null;
  daysToGoal: number | null;
  /** Goal date if every day landed exactly on target — the plan's promise. */
  planGoalDay: DayKey | null;
  /** Projected − plan, in days. Positive means later than planned. */
  driftDays: number | null;
  status: TrackStatus;
  projectedWeightIn30Lb: number;
  projectedWeeklyChangeLb: number;
  settlingWeightLb: number | null;
  series: { dayKey: DayKey; weightLb: number }[];
}

export function buildForecast(input: ForecastInput): Forecast {
  const today = input.today ?? todayKey();
  const weight = summarizeWeight(input.weights, input.fallbackWeightLb, today);
  const intake = computeIntakeStats(input.meals, input.dailyTargetKcal, today);

  const loggedToday = consumedOn(input.meals, today);
  const candidateKcal = input.candidate ? mealKcal(input.candidate) : 0;
  const consumedTodayKcal = loggedToday + candidateKcal;

  const todayProjection = projectedTodayKcal(consumedTodayKcal, input.dailyTargetKcal);

  const shared = {
    profile: input.profile,
    startWeightLb: weight.trendWeightLb,
    goalWeightLb: input.goalWeightLb,
    startDay: today,
    // Intent comes from where the user *started*, so passing their goal weight
    // registers as "reached", not as a new target in the other direction.
    direction: (input.fallbackWeightLb >= input.goalWeightLb ? 'lose' : 'gain') as 'lose' | 'gain',
  };

  const actual = simulate({
    ...shared,
    todayKcal: todayProjection,
    futureKcal: intake.expectedDailyKcal,
  });

  // The plan's promise: today and every future day exactly on target.
  const planned = simulate({
    ...shared,
    todayKcal: input.dailyTargetKcal,
    futureKcal: input.dailyTargetKcal,
  });

  const driftDays =
    actual.goalDay && planned.goalDay ? daysBetween(planned.goalDay, actual.goalDay) : null;

  return {
    today,
    weight,
    intake,
    consumedTodayKcal,
    remainingTodayKcal: input.dailyTargetKcal - consumedTodayKcal,
    projectedTodayKcal: todayProjection,
    expectedDailyKcal: intake.expectedDailyKcal,
    goalDay: actual.goalDay,
    daysToGoal: actual.daysToGoal,
    planGoalDay: planned.goalDay,
    driftDays,
    status: classify(actual, driftDays),
    projectedWeightIn30Lb: actual.weightAfterDays(30),
    projectedWeeklyChangeLb: actual.weeklyChangeLb,
    settlingWeightLb: actual.settlingWeightLb,
    series: actual.series,
  };
}

function classify(result: SimulationResult, driftDays: number | null): TrackStatus {
  if (result.goalDay === null) return 'unreachable';
  if (driftDays === null) return 'on-track';
  if (driftDays <= -3) return 'ahead';
  if (driftDays <= 2) return 'on-track';
  if (driftDays <= 7) return 'slightly-off';
  return 'off-track';
}

/**
 * The "Before I Eat" comparison: the same forecast with and without a meal.
 * Deliberately reports whole days — sub-day precision on a body-weight
 * projection would be theatre.
 */
export interface MealImpact {
  mealKcal: number;
  before: Forecast;
  after: Forecast;
  todayTotalAfter: number;
  overBy: number;
  goalDayShiftDays: number | null;
  /** True when today still finishes at or under target. */
  fitsInBudget: boolean;
}

export function assessMealImpact(
  input: Omit<ForecastInput, 'candidate'>,
  candidate: CandidateMeal,
): MealImpact {
  const before = buildForecast({ ...input, candidate: null });
  const after = buildForecast({ ...input, candidate });
  const kcal = mealKcal(candidate);

  const todayTotalAfter = after.consumedTodayKcal;
  const overBy = todayTotalAfter - input.dailyTargetKcal;

  const goalDayShiftDays =
    before.goalDay && after.goalDay ? daysBetween(before.goalDay, after.goalDay) : null;

  return {
    mealKcal: kcal,
    before,
    after,
    todayTotalAfter,
    overBy,
    goalDayShiftDays,
    fitsInBudget: overBy <= 0,
  };
}
