import { todayKey, type DayKey } from '../domain/date';
import { buildPlan, roundTarget, type Plan } from '../domain/safety';
import type {
  CandidateMeal,
  FoodItem,
  Meal,
  MealSlot,
  Profile,
  WeightEntry,
} from '../domain/types';
import { aggregateConfidence } from '../domain/types';
import { createId } from '../lib/id';
import { services } from '../services';
import type { Entitlement } from '../services/types';
import { getState, store } from './store';
import { emptyUsage, type NotificationPreferences, type Settings } from './types';

/**
 * All state mutations live here.
 *
 * Components call these; nothing writes to the store directly. Anything that
 * changes the plan re-derives the calorie target from the safety rails so a
 * profile edit can never leave a stale (or unsafe) number behind.
 */

function periodKey(day: DayKey = todayKey()): string {
  return day.slice(0, 7);
}

// --- Onboarding & profile ---------------------------------------------------

export interface OnboardingDraft {
  age: number;
  sex: Profile['sex'];
  heightCm: number;
  currentWeightLb: number;
  goalWeightLb: number;
  desiredGoalDate: DayKey;
  activity: Profile['activity'];
  weightUnit: Profile['weightUnit'];
  heightUnit: Profile['heightUnit'];
}

export function previewPlan(draft: OnboardingDraft, today: DayKey = todayKey()): Plan {
  return buildPlan({
    sex: draft.sex,
    age: draft.age,
    heightCm: draft.heightCm,
    currentWeightLb: draft.currentWeightLb,
    goalWeightLb: draft.goalWeightLb,
    desiredGoalDate: draft.desiredGoalDate,
    activity: draft.activity,
    today,
  });
}

export function completeOnboarding(draft: OnboardingDraft, today: DayKey = todayKey()): void {
  const plan = previewPlan(draft, today);
  const profile: Profile = {
    age: draft.age,
    sex: draft.sex,
    heightCm: draft.heightCm,
    startWeightLb: draft.currentWeightLb,
    goalWeightLb: draft.goalWeightLb,
    desiredGoalDate: draft.desiredGoalDate,
    activity: draft.activity,
    startedOn: today,
    weightUnit: draft.weightUnit,
    heightUnit: draft.heightUnit,
  };

  const firstWeighIn: WeightEntry = {
    id: createId('weight'),
    dayKey: today,
    weightLb: draft.currentWeightLb,
    loggedAt: new Date().toISOString(),
  };

  store.set((state) => ({
    ...state,
    onboardedAt: new Date().toISOString(),
    profile,
    plan,
    dailyTargetKcal: plan.recommended.dailyKcal,
    weights: [firstWeighIn],
    usage: emptyUsage(periodKey(today)),
  }));

  services().analytics.track('onboarding_completed', {
    verdict: plan.verdict,
    direction: plan.direction,
    dailyTarget: plan.recommended.dailyKcal,
  });
}

/** Recomputes the plan after a profile edit, keeping the rails in force. */
export function updateProfile(patch: Partial<Profile>, today: DayKey = todayKey()): void {
  store.set((state) => {
    if (!state.profile) return state;
    const profile = { ...state.profile, ...patch };
    const latestWeight = state.weights.length
      ? state.weights[state.weights.length - 1].weightLb
      : profile.startWeightLb;

    const plan = buildPlan({
      sex: profile.sex,
      age: profile.age,
      heightCm: profile.heightCm,
      currentWeightLb: latestWeight,
      goalWeightLb: profile.goalWeightLb,
      desiredGoalDate: profile.desiredGoalDate,
      activity: profile.activity,
      today,
    });

    return { ...state, profile, plan, dailyTargetKcal: plan.recommended.dailyKcal };
  });
}

/**
 * Manual target override. Clamped to the safety floor — the app will let people
 * eat more than recommended, but it will not help them go below the floor.
 */
export function setDailyTarget(kcal: number): void {
  store.set((state) => {
    const floor = state.plan?.limits.floorKcal ?? 1200;
    return { ...state, dailyTargetKcal: Math.max(floor, roundTarget(kcal)) };
  });
}

// --- Meals ------------------------------------------------------------------

export function logMeal(input: {
  slot: MealSlot;
  items: FoodItem[];
  name?: string;
  photoUri?: string;
  note?: string;
  source: Meal['source'];
  dayKey?: DayKey;
}): Meal {
  const meal: Meal = {
    id: createId('meal'),
    dayKey: input.dayKey ?? todayKey(),
    slot: input.slot,
    name: input.name,
    items: input.items,
    loggedAt: new Date().toISOString(),
    photoUri: input.photoUri,
    note: input.note,
    source: input.source,
    confidence: aggregateConfidence(input.items),
  };

  store.set((state) => ({ ...state, meals: [...state.meals, meal], candidate: null }));
  services().analytics.track('meal_logged', {
    slot: meal.slot,
    source: meal.source,
    itemCount: meal.items.length,
  });
  return meal;
}

export function updateMeal(mealId: string, patch: Partial<Omit<Meal, 'id'>>): void {
  store.set((state) => ({
    ...state,
    meals: state.meals.map((meal) =>
      meal.id === mealId
        ? {
            ...meal,
            ...patch,
            confidence: patch.items ? aggregateConfidence(patch.items) : meal.confidence,
          }
        : meal,
    ),
  }));
}

export function updateMealItem(mealId: string, itemId: string, patch: Partial<FoodItem>): void {
  store.set((state) => ({
    ...state,
    meals: state.meals.map((meal) =>
      meal.id !== mealId
        ? meal
        : {
            ...meal,
            items: meal.items.map((item) =>
              item.id === itemId ? { ...item, ...patch, corrected: true } : item,
            ),
          },
    ),
  }));
}

export function removeMealItem(mealId: string, itemId: string): void {
  store.set((state) => ({
    ...state,
    meals: state.meals
      .map((meal) =>
        meal.id !== mealId ? meal : { ...meal, items: meal.items.filter((i) => i.id !== itemId) },
      )
      // A meal with nothing left in it is just noise on the timeline.
      .filter((meal) => meal.items.length > 0),
  }));
}

export function deleteMeal(mealId: string): void {
  store.set((state) => ({ ...state, meals: state.meals.filter((meal) => meal.id !== mealId) }));
  services().analytics.track('meal_deleted');
}

// --- Candidate meal ("Can I afford this?") ----------------------------------

export function setCandidate(candidate: CandidateMeal | null): void {
  store.set((state) => ({ ...state, candidate }));
}

export function createCandidate(input: {
  items: FoodItem[];
  slot?: MealSlot;
  name?: string;
  photoUri?: string;
  source: CandidateMeal['source'];
  confidence?: CandidateMeal['confidence'];
}): CandidateMeal {
  const candidate: CandidateMeal = {
    id: createId('candidate'),
    slot: input.slot ?? suggestSlot(),
    name: input.name,
    items: input.items,
    photoUri: input.photoUri,
    source: input.source,
    confidence: input.confidence ?? aggregateConfidence(input.items),
    createdAt: new Date().toISOString(),
  };
  setCandidate(candidate);
  return candidate;
}

export function updateCandidateItems(items: FoodItem[]): void {
  store.set((state) =>
    state.candidate
      ? {
          ...state,
          candidate: { ...state.candidate, items, confidence: aggregateConfidence(items) },
        }
      : state,
  );
}

export function updateCandidateItem(itemId: string, patch: Partial<FoodItem>): void {
  const candidate = getState().candidate;
  if (!candidate) return;
  updateCandidateItems(
    candidate.items.map((item) => (item.id === itemId ? { ...item, ...patch, corrected: true } : item)),
  );
}

export function removeCandidateItem(itemId: string): void {
  const candidate = getState().candidate;
  if (!candidate) return;
  updateCandidateItems(candidate.items.filter((item) => item.id !== itemId));
}

export function addCandidateItem(item: FoodItem): void {
  const candidate = getState().candidate;
  if (!candidate) {
    createCandidate({ items: [item], source: item.source });
    return;
  }
  updateCandidateItems([...candidate.items, item]);
}

export function setCandidateSlot(slot: MealSlot): void {
  store.set((state) =>
    state.candidate ? { ...state, candidate: { ...state.candidate, slot } } : state,
  );
}

/** Commits the candidate to the day's log — the only path from "considering" to "ate". */
export function eatCandidate(): Meal | null {
  const candidate = getState().candidate;
  if (!candidate) return null;
  const meal = logMeal({
    slot: candidate.slot,
    items: candidate.items,
    name: candidate.name,
    photoUri: candidate.photoUri,
    source: candidate.source,
  });
  services().analytics.track('candidate_eaten', { kcal: meal.items.length });
  return meal;
}

/** Time-of-day guess so the slot picker starts on something sensible. */
export function suggestSlot(now: Date = new Date()): MealSlot {
  const hour = now.getHours();
  if (hour < 10.5) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 17) return 'snack';
  if (hour < 21.5) return 'dinner';
  return 'snack';
}

// --- Weight -----------------------------------------------------------------

export function logWeight(weightLb: number, dayKey: DayKey = todayKey()): WeightEntry {
  const entry: WeightEntry = {
    id: createId('weight'),
    dayKey,
    weightLb,
    loggedAt: new Date().toISOString(),
  };
  store.set((state) => ({
    ...state,
    // One reading per day: a re-weigh replaces the earlier one.
    weights: [...state.weights.filter((w) => w.dayKey !== dayKey), entry],
  }));
  services().analytics.track('weight_logged');
  return entry;
}

export function deleteWeight(id: string): void {
  store.set((state) => ({ ...state, weights: state.weights.filter((w) => w.id !== id) }));
}

// --- Settings, entitlement, usage -------------------------------------------

export function updateSettings(patch: Partial<Settings>): void {
  store.set((state) => ({ ...state, settings: { ...state.settings, ...patch } }));
}

export function updateNotificationPreferences(patch: Partial<NotificationPreferences>): void {
  store.set((state) => ({
    ...state,
    settings: { ...state.settings, notifications: { ...state.settings.notifications, ...patch } },
  }));
}

export function setEntitlement(entitlement: Entitlement): void {
  store.set((state) => ({ ...state, entitlement }));
  services().analytics.track('entitlement_changed', { entitlement });
}

export type MeteredFeature = 'aiScans' | 'voiceLogs' | 'barcodeScans';

/** Counters roll over at the start of each calendar month. */
export function recordUsage(feature: MeteredFeature, today: DayKey = todayKey()): void {
  store.set((state) => {
    const key = periodKey(today);
    const usage = state.usage.periodKey === key ? state.usage : emptyUsage(key);
    return { ...state, usage: { ...usage, [feature]: usage[feature] + 1 } };
  });
}

export function markDriftNotice(day: DayKey): void {
  store.set((state) => ({ ...state, lastDriftNoticeDay: day }));
}

export async function resetEverything(): Promise<void> {
  await store.reset();
  await services().notifications.cancelAll();
}
