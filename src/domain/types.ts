import type { DayKey } from './date';
import type { HeightUnit, WeightUnit } from './units';

export type Sex = 'male' | 'female' | 'other';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';

export interface Profile {
  age: number;
  sex: Sex;
  heightCm: number;
  /** Weight the user entered at onboarding, in pounds (canonical unit). */
  startWeightLb: number;
  goalWeightLb: number;
  /** The date the user *asked* for, which may not be safely achievable. */
  desiredGoalDate: DayKey;
  activity: ActivityLevel;
  startedOn: DayKey;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
}

export type FoodSource = 'manual' | 'photo' | 'text' | 'voice' | 'barcode' | 'database';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface FoodItem {
  id: string;
  name: string;
  kcal: number;
  /** Portion the estimate refers to, e.g. "1 cup", "6 oz", "1 bowl". */
  portionLabel?: string;
  /** Multiplier applied to the base portion; 1 = as detected. */
  quantity: number;
  grams?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  confidence?: ConfidenceLevel;
  /** Estimate range for the item as detected (before `quantity` scaling). */
  kcalLow?: number;
  kcalHigh?: number;
  source: FoodSource;
  /** Set when the user edited an AI estimate, so we can learn from corrections. */
  corrected?: boolean;
}

export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

/**
 * Fields every synced record carries.
 *
 * `updatedAt` is the last-write-wins clock: whichever copy of a record has the
 * later stamp is the one that survives a merge. `deletedAt` makes deletes into
 * tombstones rather than absences — without one, a record deleted on a phone
 * would simply be re-created by the next pull from the server.
 */
export interface Syncable {
  updatedAt: string;
  deletedAt?: string;
}

export interface Meal extends Syncable {
  id: string;
  dayKey: DayKey;
  slot: MealSlot;
  name?: string;
  items: FoodItem[];
  loggedAt: string;
  photoUri?: string;
  note?: string;
  source: FoodSource;
  /** Overall confidence of the estimate, driven by how it was captured. */
  confidence?: ConfidenceLevel;
}

export interface WeightEntry extends Syncable {
  id: string;
  dayKey: DayKey;
  weightLb: number;
  loggedAt: string;
}

/** Tombstones are storage-level records; nothing in the UI should see them. */
export function isLive<T extends Syncable>(record: T): boolean {
  return !record.deletedAt;
}

export function liveOnly<T extends Syncable>(records: T[]): T[] {
  return records.filter(isLive);
}

/** A meal being considered but not yet eaten — the heart of "Before I Eat". */
export interface CandidateMeal {
  id: string;
  slot: MealSlot;
  name?: string;
  items: FoodItem[];
  photoUri?: string;
  source: FoodSource;
  confidence?: ConfidenceLevel;
  createdAt: string;
}

export const MEAL_SLOTS: { key: MealSlot; label: string; icon: string }[] = [
  { key: 'breakfast', label: 'Breakfast', icon: 'sunny-outline' },
  { key: 'lunch', label: 'Lunch', icon: 'partly-sunny-outline' },
  { key: 'snack', label: 'Snack', icon: 'nutrition-outline' },
  { key: 'dinner', label: 'Dinner', icon: 'moon-outline' },
];

/**
 * Items can arrive from persisted storage or a synced row, so this never
 * assumes the collection is well-formed — one malformed record must not take
 * down every screen that totals a day.
 */
export function itemsOf(meal: { items?: unknown }): FoodItem[] {
  return Array.isArray(meal?.items) ? (meal.items as FoodItem[]) : [];
}

export function mealKcal(meal: { items: FoodItem[] }): number {
  return itemsOf(meal).reduce((sum, item) => {
    const kcal = Number(item?.kcal);
    const quantity = Number(item?.quantity);
    if (!Number.isFinite(kcal) || !Number.isFinite(quantity)) return sum;
    return sum + kcal * quantity;
  }, 0);
}

/** Low/high band for a meal, falling back to a ±0 band for exact entries. */
export function mealKcalRange(meal: { items: FoodItem[] }): { low: number; high: number } {
  return itemsOf(meal).reduce(
    (acc, item) => ({
      low: acc.low + (item.kcalLow ?? item.kcal) * item.quantity,
      high: acc.high + (item.kcalHigh ?? item.kcal) * item.quantity,
    }),
    { low: 0, high: 0 },
  );
}

export function itemKcal(item: FoodItem): number {
  return item.kcal * item.quantity;
}

/** Weakest link wins: a meal is only as confident as its least certain item. */
export function aggregateConfidence(items: FoodItem[]): ConfidenceLevel | undefined {
  if (!Array.isArray(items) || items.length === 0) return undefined;
  const levels = items.map((i) => i?.confidence).filter(Boolean) as ConfidenceLevel[];
  if (levels.length === 0) return undefined;
  if (levels.includes('low')) return 'low';
  if (levels.includes('medium')) return 'medium';
  return 'high';
}
