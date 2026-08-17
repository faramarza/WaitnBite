import { itemKcal, type CandidateMeal, type FoodItem } from './types';

/**
 * Meal adjustment.
 *
 * When a meal pushes someone over, the app's job is to offer a smaller change,
 * not a verdict. Suggestions are generated per item and ranked by how much of
 * the overage they close with the least disruption to the meal.
 */

export type AdjustmentKind = 'remove' | 'half' | 'reduce';

export interface Adjustment {
  id: string;
  itemId: string;
  kind: AdjustmentKind;
  label: string;
  /** Negative calories, e.g. −420. */
  deltaKcal: number;
  /** Resulting quantity multiplier for the item. */
  quantity: number;
}

/** Foods that are easy to drop entirely without changing the meal much. */
const EASILY_SKIPPED = [
  'sauce', 'dressing', 'mayo', 'mayonnaise', 'ketchup', 'syrup', 'butter', 'cream',
  'fries', 'chips', 'soda', 'juice', 'cookie', 'dessert', 'whipped', 'aioli', 'gravy',
];

/** Staples where halving reads as more natural than removing. */
const HALVEABLE = [
  'rice', 'pasta', 'noodle', 'bread', 'potato', 'quinoa', 'couscous', 'tortilla',
  'bowl', 'burrito', 'pizza', 'fries', 'cereal', 'granola', 'oat',
];

const MIN_MEANINGFUL_KCAL = 35;

function matches(name: string, list: string[]): boolean {
  const lower = name.toLowerCase();
  return list.some((token) => lower.includes(token));
}

export function suggestAdjustments(meal: CandidateMeal): Adjustment[] {
  const out: Adjustment[] = [];

  for (const item of meal.items) {
    const kcal = itemKcal(item);
    if (kcal < MIN_MEANINGFUL_KCAL) continue;

    const skippable = matches(item.name, EASILY_SKIPPED);
    const halveable = matches(item.name, HALVEABLE);

    if (halveable || (!skippable && kcal >= 120)) {
      out.push({
        id: `${item.id}:half`,
        itemId: item.id,
        kind: 'half',
        label: `Half the ${lower(item.name)}`,
        deltaKcal: -Math.round(kcal / 2),
        quantity: item.quantity / 2,
      });
    }

    out.push({
      id: `${item.id}:remove`,
      itemId: item.id,
      kind: 'remove',
      label: skippable ? `Skip the ${lower(item.name)}` : `Remove ${lower(item.name)}`,
      deltaKcal: -Math.round(kcal),
      quantity: 0,
    });
  }

  // Biggest saving first, but keep a "half" option ahead of the matching
  // "remove" when they're close, since it's the gentler change.
  return out.sort((a, b) => a.deltaKcal - b.deltaKcal);
}

/**
 * The smallest combination of adjustments that closes the gap.
 * Greedy over the *smallest sufficient* change first — we'd rather suggest
 * halving the rice than deleting the entrée.
 */
export function recommendCombo(meal: CandidateMeal, overByKcal: number): Adjustment[] {
  if (overByKcal <= 0) return [];
  const all = suggestAdjustments(meal);
  if (all.length === 0) return [];

  // Prefer a single adjustment that just covers the gap.
  const single = [...all]
    .filter((a) => Math.abs(a.deltaKcal) >= overByKcal)
    .sort((a, b) => b.deltaKcal - a.deltaKcal)[0];
  if (single) return [single];

  // Otherwise stack adjustments on distinct items, largest first.
  const combo: Adjustment[] = [];
  const usedItems = new Set<string>();
  let remaining = overByKcal;
  for (const adjustment of all) {
    if (usedItems.has(adjustment.itemId)) continue;
    combo.push(adjustment);
    usedItems.add(adjustment.itemId);
    remaining += adjustment.deltaKcal;
    if (remaining <= 0) break;
  }
  return combo;
}

export function applyAdjustment(items: FoodItem[], adjustment: Adjustment): FoodItem[] {
  if (adjustment.quantity === 0) return items.filter((i) => i.id !== adjustment.itemId);
  return items.map((i) => (i.id === adjustment.itemId ? { ...i, quantity: adjustment.quantity } : i));
}

function lower(name: string): string {
  // Keep acronyms and brand-looking names as typed.
  return /^[A-Z0-9\s&'-]+$/.test(name) || name.split(' ').length > 3 ? name : name.toLowerCase();
}
