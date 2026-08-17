import type { ActivityLevel, Sex } from './types';
import { lbToKg } from './units';

/**
 * Energy model.
 *
 * BMR uses Mifflin–St Jeor, which is the estimator most commonly recommended for
 * healthy adults. Every number produced here is an *estimate*; the UI is written
 * to say so rather than implying clinical precision.
 */

export interface ActivityOption {
  key: ActivityLevel;
  label: string;
  description: string;
  multiplier: number;
}

export const ACTIVITY_LEVELS: ActivityOption[] = [
  {
    key: 'sedentary',
    label: 'Mostly sitting',
    description: 'Desk job, little planned exercise',
    multiplier: 1.2,
  },
  {
    key: 'light',
    label: 'Lightly active',
    description: 'Light exercise 1–3 days a week',
    multiplier: 1.375,
  },
  {
    key: 'moderate',
    label: 'Moderately active',
    description: 'Exercise 3–5 days a week',
    multiplier: 1.55,
  },
  {
    key: 'active',
    label: 'Very active',
    description: 'Hard exercise 6–7 days a week',
    multiplier: 1.725,
  },
  {
    key: 'athlete',
    label: 'Athlete / physical job',
    description: 'Training twice a day or on your feet all day',
    multiplier: 1.9,
  },
];

export function activityMultiplier(level: ActivityLevel): number {
  return ACTIVITY_LEVELS.find((a) => a.key === level)?.multiplier ?? 1.2;
}

export function activityLabel(level: ActivityLevel): string {
  return ACTIVITY_LEVELS.find((a) => a.key === level)?.label ?? 'Lightly active';
}

/** Energy in a pound of body mass lost. The classic 3,500 kcal rule of thumb. */
export const KCAL_PER_LB = 3500;

export interface BmrInput {
  sex: Sex;
  weightLb: number;
  heightCm: number;
  age: number;
}

/**
 * Mifflin–St Jeor. For users who select "other"/prefer not to say we average the
 * male and female equations rather than defaulting to one of them.
 */
export function basalMetabolicRate({ sex, weightLb, heightCm, age }: BmrInput): number {
  const kg = lbToKg(weightLb);
  const base = 10 * kg + 6.25 * heightCm - 5 * age;
  if (sex === 'male') return base + 5;
  if (sex === 'female') return base - 161;
  return base + (5 - 161) / 2;
}

export function maintenanceCalories(input: BmrInput & { activity: ActivityLevel }): number {
  return basalMetabolicRate(input) * activityMultiplier(input.activity);
}

/**
 * Metabolic adaptation: sustained deficits reduce energy expenditure beyond what
 * weight loss alone predicts. We ramp a modest 5% reduction in with a ~60-day
 * time constant, which keeps long projections from being over-optimistic.
 */
export const MAX_ADAPTATION = 0.05;
const ADAPTATION_TIME_CONSTANT_DAYS = 60;

export function adaptationFactor(daysInDeficit: number): number {
  if (daysInDeficit <= 0) return 1;
  return 1 - MAX_ADAPTATION * (1 - Math.exp(-daysInDeficit / ADAPTATION_TIME_CONSTANT_DAYS));
}
