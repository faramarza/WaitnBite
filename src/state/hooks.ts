import { useMemo } from 'react';

import { todayKey } from '../domain/date';
import {
  assessMealImpact,
  buildForecast,
  type Forecast,
  type MealImpact,
  type SimulationProfile,
} from '../domain/forecast';
import { consumedOn } from '../domain/intake';
import { dailyDeficitFor, progressCost, type ProgressCost } from '../domain/progress';
import type { CandidateMeal, Meal, Profile, WeightEntry } from '../domain/types';
import { useAppState } from './store';
import type { AppState } from './types';

/**
 * Derived state.
 *
 * The forecast is a day-by-day simulation, so it is memoised on exactly the
 * inputs that can change it. Screens read these hooks instead of recomputing.
 */

export function useProfile(): Profile | null {
  return useAppState((state) => state.profile, Object.is);
}

export function usePlan(): AppState['plan'] {
  return useAppState((state) => state.plan, Object.is);
}

export function useDailyTarget(): number {
  return useAppState((state) => state.dailyTargetKcal ?? state.plan?.recommended.dailyKcal ?? 2000);
}

export function useMeals(): Meal[] {
  return useAppState((state) => state.meals, Object.is);
}

export function useWeights(): WeightEntry[] {
  return useAppState((state) => state.weights, Object.is);
}

export function useCandidate(): CandidateMeal | null {
  return useAppState((state) => state.candidate, Object.is);
}

export function useToday(): string {
  // Recomputed per render; cheap, and keeps the app correct across midnight.
  return todayKey();
}

export function useMealsForDay(dayKey: string): Meal[] {
  const meals = useMeals();
  return useMemo(
    () =>
      meals
        .filter((meal) => meal.dayKey === dayKey)
        .sort((a, b) => (a.loggedAt < b.loggedAt ? -1 : 1)),
    [meals, dayKey],
  );
}

export function useConsumedToday(): number {
  const meals = useMeals();
  const today = useToday();
  return useMemo(() => consumedOn(meals, today), [meals, today]);
}

function toSimulationProfile(profile: Profile): SimulationProfile {
  return {
    sex: profile.sex,
    heightCm: profile.heightCm,
    age: profile.age,
    activity: profile.activity,
  };
}

/** The live forecast, excluding any meal still under consideration. */
export function useForecast(): Forecast | null {
  const profile = useProfile();
  const meals = useMeals();
  const weights = useWeights();
  const target = useDailyTarget();
  const today = useToday();

  return useMemo(() => {
    if (!profile) return null;
    return buildForecast({
      profile: toSimulationProfile(profile),
      goalWeightLb: profile.goalWeightLb,
      dailyTargetKcal: target,
      meals,
      weights,
      fallbackWeightLb: profile.startWeightLb,
      today,
    });
  }, [profile, meals, weights, target, today]);
}

/** Before/after comparison for the meal currently being considered. */
export function useMealImpact(candidate: CandidateMeal | null): MealImpact | null {
  const profile = useProfile();
  const meals = useMeals();
  const weights = useWeights();
  const target = useDailyTarget();
  const today = useToday();

  return useMemo(() => {
    if (!profile || !candidate) return null;
    return assessMealImpact(
      {
        profile: toSimulationProfile(profile),
        goalWeightLb: profile.goalWeightLb,
        dailyTargetKcal: target,
        meals,
        weights,
        fallbackWeightLb: profile.startWeightLb,
        today,
      },
      candidate,
    );
  }, [profile, candidate, meals, weights, target, today]);
}

/**
 * What an overage costs in pounds of progress.
 *
 * Uses the deficit the plan is running *today* (maintenance at current trend
 * weight minus the daily target), so the pounds figure and the goal-date shift
 * are always derived from the same arithmetic.
 */
export function useProgressCost(overByKcal: number): ProgressCost | null {
  const profile = useProfile();
  const forecast = useForecast();
  const target = useDailyTarget();

  return useMemo(() => {
    if (!profile || overByKcal <= 0) return null;
    const weightLb = forecast?.weight.trendWeightLb ?? profile.startWeightLb;
    return progressCost(overByKcal, dailyDeficitFor(profile, weightLb, target));
  }, [profile, forecast, target, overByKcal]);
}

export function useIsOnboarded(): boolean {
  return useAppState((state) => Boolean(state.onboardedAt && state.profile));
}

export function useHydrated(): boolean {
  return useAppState((state) => state.hydrated);
}

export function useSettings(): AppState['settings'] {
  return useAppState((state) => state.settings, Object.is);
}
