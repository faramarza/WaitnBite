import { KCAL_PER_LB, maintenanceCalories } from './energy';
import type { ActivityLevel, Sex } from './types';

/**
 * Progress cost.
 *
 * Calories are abstract; pounds are not. This translates an overage into the
 * thing people actually feel — how much progress it costs — while keeping the
 * claim honest.
 *
 * The number is *progress forgone*, not weight gained. Eating 486 calories
 * above target doesn't put 0.14 lb on the scale; it means 0.14 lb of the loss
 * you'd planned for today doesn't happen. Same arithmetic, very different
 * promise, and the one we can actually stand behind.
 */

export interface ProgressCost {
  /** Pounds of planned loss not made. Positive means you fell behind. */
  lb: number;
  /** The same figure expressed as days of the plan's deficit, or null when the plan has no deficit. */
  deficitDays: number | null;
  /** The daily deficit used as the denominator. */
  dailyDeficitKcal: number;
}

export function progressCost(overByKcal: number, dailyDeficitKcal: number): ProgressCost {
  return {
    lb: overByKcal / KCAL_PER_LB,
    deficitDays: dailyDeficitKcal > 0 ? overByKcal / dailyDeficitKcal : null,
    dailyDeficitKcal,
  };
}

/**
 * The deficit the plan is actually running *today*, computed from current trend
 * weight rather than the onboarding weight — maintenance falls as you get
 * lighter, so a fixed number would drift out of date.
 */
export function dailyDeficitFor(
  profile: { sex: Sex; heightCm: number; age: number; activity: ActivityLevel },
  currentWeightLb: number,
  dailyTargetKcal: number,
): number {
  const maintenance = maintenanceCalories({
    sex: profile.sex,
    weightLb: currentWeightLb,
    heightCm: profile.heightCm,
    age: profile.age,
    activity: profile.activity,
  });
  return maintenance - dailyTargetKcal;
}
