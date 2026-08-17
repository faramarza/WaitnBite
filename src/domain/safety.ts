import { addDays, daysBetween, type DayKey } from './date';
import { KCAL_PER_LB, maintenanceCalories, basalMetabolicRate, activityMultiplier } from './energy';
import type { ActivityLevel, Sex } from './types';

/**
 * Safety rails.
 *
 * The app never hands back a dangerously low calorie target just because the
 * user asked for an aggressive date. Instead it keeps the user's stated goal
 * visible, and pairs it with a recommended plan that respects these limits.
 *
 * Limits used (conventional, conservative guidance for healthy adults):
 *  - Never below an absolute daily floor (1,500 kcal / 1,200 kcal).
 *  - Never below ~90% of estimated BMR.
 *  - Deficit capped at 25% of maintenance.
 *  - Loss rate capped at 1% of body weight per week, and never above 2 lb/week.
 *
 * These are general-population rails, not medical advice, and the UI says so.
 */

export const ABSOLUTE_FLOOR_KCAL: Record<Sex, number> = {
  male: 1500,
  female: 1200,
  other: 1350,
};

export const MAX_DEFICIT_FRACTION = 0.25;
export const MAX_WEEKLY_LOSS_FRACTION = 0.01;
export const MAX_WEEKLY_LOSS_LB = 2;
export const MIN_BMR_FRACTION = 0.9;

/** Gaining is supported too, with its own (gentler) rails. */
export const MAX_WEEKLY_GAIN_LB = 0.75;
export const MAX_SURPLUS_KCAL = 500;

export interface PlanInput {
  sex: Sex;
  age: number;
  heightCm: number;
  currentWeightLb: number;
  goalWeightLb: number;
  desiredGoalDate: DayKey;
  activity: ActivityLevel;
  today: DayKey;
}

export type PlanDirection = 'lose' | 'gain' | 'maintain';

export type PlanVerdict =
  /** The requested date is achievable inside the safety rails. */
  | 'achievable'
  /** Achievable, but only at a pace we won't recommend — we slowed it down. */
  | 'too-aggressive'
  /** The requested date is in the past or today. */
  | 'invalid-date'
  /** Slower than needed — we keep the user's date and use a gentler deficit. */
  | 'relaxed';

export interface CalorieLimits {
  maintenanceKcal: number;
  bmrKcal: number;
  /** Lowest daily intake we are willing to recommend. */
  floorKcal: number;
  /** Largest daily deficit we are willing to recommend. */
  maxDeficitKcal: number;
  maxWeeklyLossLb: number;
}

export interface Plan {
  direction: PlanDirection;
  verdict: PlanVerdict;
  limits: CalorieLimits;

  /** What the user asked for. Kept verbatim so the UI can show both sides. */
  requested: {
    goalDate: DayKey;
    days: number;
    totalChangeLb: number;
    weeklyRateLb: number;
    dailyDeficitKcal: number;
    /** The intake their request implies — may be unsafe, shown only as context. */
    impliedDailyKcal: number;
  };

  /** What Wait 'n Bite recommends. */
  recommended: {
    dailyKcal: number;
    dailyDeficitKcal: number;
    weeklyRateLb: number;
  };

  /** Plain-language reasons the recommendation differs from the request. */
  reasons: string[];
}

export function computeLimits(input: Omit<PlanInput, 'goalWeightLb' | 'desiredGoalDate' | 'today'>): CalorieLimits {
  const bmrKcal = basalMetabolicRate({
    sex: input.sex,
    weightLb: input.currentWeightLb,
    heightCm: input.heightCm,
    age: input.age,
  });
  const maintenanceKcal = bmrKcal * activityMultiplier(input.activity);

  const floorKcal = Math.max(ABSOLUTE_FLOOR_KCAL[input.sex], bmrKcal * MIN_BMR_FRACTION);

  const maxWeeklyLossLb = Math.min(
    MAX_WEEKLY_LOSS_LB,
    input.currentWeightLb * MAX_WEEKLY_LOSS_FRACTION,
  );
  const rateDeficit = (maxWeeklyLossLb * KCAL_PER_LB) / 7;

  const maxDeficitKcal = Math.max(
    0,
    Math.min(maintenanceKcal * MAX_DEFICIT_FRACTION, rateDeficit, maintenanceKcal - floorKcal),
  );

  return {
    maintenanceKcal: Math.round(maintenanceKcal),
    bmrKcal: Math.round(bmrKcal),
    floorKcal: Math.round(floorKcal),
    maxDeficitKcal: Math.round(maxDeficitKcal),
    maxWeeklyLossLb: Number(maxWeeklyLossLb.toFixed(2)),
  };
}

/**
 * Builds the recommended plan and records how it differs from what was asked.
 * Returned calories are per-day intake targets, already rounded to something a
 * human would say out loud.
 */
export function buildPlan(input: PlanInput): Plan {
  const limits = computeLimits(input);
  const totalChangeLb = input.currentWeightLb - input.goalWeightLb;
  const direction: PlanDirection =
    Math.abs(totalChangeLb) < 0.5 ? 'maintain' : totalChangeLb > 0 ? 'lose' : 'gain';

  const days = Math.max(0, daysBetween(input.today, input.desiredGoalDate));
  const reasons: string[] = [];

  if (direction === 'maintain') {
    return {
      direction,
      verdict: 'achievable',
      limits,
      requested: {
        goalDate: input.desiredGoalDate,
        days,
        totalChangeLb: 0,
        weeklyRateLb: 0,
        dailyDeficitKcal: 0,
        impliedDailyKcal: limits.maintenanceKcal,
      },
      recommended: {
        dailyKcal: roundTarget(limits.maintenanceKcal),
        dailyDeficitKcal: 0,
        weeklyRateLb: 0,
      },
      reasons,
    };
  }

  if (direction === 'gain') {
    const surplus = Math.min(MAX_SURPLUS_KCAL, (MAX_WEEKLY_GAIN_LB * KCAL_PER_LB) / 7);
    const requiredDaily = days > 0 ? (Math.abs(totalChangeLb) * KCAL_PER_LB) / days : Infinity;
    const verdict: PlanVerdict =
      days <= 0 ? 'invalid-date' : requiredDaily > surplus ? 'too-aggressive' : 'achievable';
    if (verdict === 'too-aggressive') {
      reasons.push(
        `Gaining faster than ${MAX_WEEKLY_GAIN_LB} lb a week tends to add more fat than muscle, so we've eased the pace.`,
      );
    }
    return {
      direction,
      verdict,
      limits,
      requested: {
        goalDate: input.desiredGoalDate,
        days,
        totalChangeLb,
        weeklyRateLb: days > 0 ? (totalChangeLb / days) * 7 : 0,
        dailyDeficitKcal: days > 0 ? -requiredDaily : 0,
        impliedDailyKcal: Math.round(limits.maintenanceKcal + (days > 0 ? requiredDaily : 0)),
      },
      recommended: {
        dailyKcal: roundTarget(limits.maintenanceKcal + surplus),
        dailyDeficitKcal: -Math.round(surplus),
        weeklyRateLb: -Number((((surplus * 7) / KCAL_PER_LB)).toFixed(2)),
      },
      reasons,
    };
  }

  // --- Weight loss -----------------------------------------------------------
  const requiredDailyDeficit = days > 0 ? (totalChangeLb * KCAL_PER_LB) / days : Infinity;
  const requestedWeeklyRate = days > 0 ? (totalChangeLb / days) * 7 : Infinity;
  const impliedDailyKcal = Math.round(limits.maintenanceKcal - requiredDailyDeficit);

  let verdict: PlanVerdict;
  let recommendedDeficit: number;

  if (days <= 0) {
    verdict = 'invalid-date';
    recommendedDeficit = limits.maxDeficitKcal;
    reasons.push('That date has already passed, so we planned from the safest sustainable pace instead.');
  } else if (requiredDailyDeficit > limits.maxDeficitKcal + 1) {
    verdict = 'too-aggressive';
    recommendedDeficit = limits.maxDeficitKcal;

    if (impliedDailyKcal <= 0) {
      // The request needs a bigger deficit than the body spends in a day, so
      // no amount of eating less would get there — say that, don't print "0".
      reasons.push(
        `Losing ${formatLb(totalChangeLb)} by then would need a bigger daily deficit than your body burns in a day, so no calorie target can reach it.`,
      );
    } else if (impliedDailyKcal < limits.floorKcal) {
      reasons.push(
        `Hitting ${formatLb(totalChangeLb)} by then would mean eating about ${impliedDailyKcal.toLocaleString(
          'en-US',
        )} calories a day — below the ${limits.floorKcal.toLocaleString(
          'en-US',
        )} we consider a safe floor for you.`,
      );
    }
    if (requestedWeeklyRate > limits.maxWeeklyLossLb) {
      reasons.push(
        `That pace is about ${requestedWeeklyRate.toFixed(1)} lb a week. Losing more than ${limits.maxWeeklyLossLb.toFixed(
          1,
        )} lb a week is hard to hold on to and costs more muscle.`,
      );
    }
    reasons.push('Your goal weight is unchanged — only the date moved.');
  } else {
    // Their pace is inside the rails. Use exactly the deficit their date needs.
    verdict = requiredDailyDeficit < limits.maxDeficitKcal * 0.5 ? 'relaxed' : 'achievable';
    recommendedDeficit = requiredDailyDeficit;
  }

  const dailyKcal = roundTarget(Math.max(limits.floorKcal, limits.maintenanceKcal - recommendedDeficit));
  // Re-derive the deficit from the rounded target so the numbers we show agree.
  const effectiveDeficit = limits.maintenanceKcal - dailyKcal;

  return {
    direction,
    verdict,
    limits,
    requested: {
      goalDate: input.desiredGoalDate,
      days,
      totalChangeLb,
      weeklyRateLb: days > 0 ? requestedWeeklyRate : 0,
      dailyDeficitKcal: days > 0 ? Math.round(requiredDailyDeficit) : 0,
      impliedDailyKcal,
    },
    recommended: {
      dailyKcal,
      dailyDeficitKcal: Math.round(effectiveDeficit),
      weeklyRateLb: Number(((effectiveDeficit * 7) / KCAL_PER_LB).toFixed(2)),
    },
    reasons,
  };
}

/** Targets are shown to the nearest 10 kcal — precision beyond that is fake. */
export function roundTarget(kcal: number): number {
  return Math.round(kcal / 10) * 10;
}

function formatLb(lb: number): string {
  const rounded = Math.abs(lb) < 10 ? Math.abs(lb).toFixed(1) : Math.round(Math.abs(lb)).toString();
  return `${rounded} lb`;
}

/** Earliest date we'd let a user pick during onboarding. */
export function earliestReasonableGoalDate(today: DayKey): DayKey {
  return addDays(today, 7);
}
