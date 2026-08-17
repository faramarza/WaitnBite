import { FOODS, findFood, lighterOptionsFor, type FoodRecord } from '../data/foods';
import type { ConfidenceLevel, FoodItem } from '../domain/types';
import { createId } from '../lib/id';
import type { NutritionSearchResult, NutritionService, ParsedMeal } from './types';

/**
 * Offline nutrition service.
 *
 * Backed by the bundled food table. It also does the text/voice parsing:
 * quantity words, fractions and units are pulled out of a free-text phrase and
 * matched against the table by token overlap.
 *
 * `HttpNutritionService` below is the same contract against a remote nutrition
 * API — point `configureServices` at it and nothing else in the app changes.
 */

// "a"/"an" are deliberately absent: they carry no count (the default is 1) and
// would otherwise clobber a real quantity in phrases like "half an avocado".
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25, dozen: 12,
};

const UNIT_PORTIONS: Record<string, number> = {
  // Rough multipliers relative to each record's stated portion.
  cup: 1, cups: 1, bowl: 1.5, bowls: 1.5, plate: 1.5, plates: 1.5,
  slice: 1, slices: 1, piece: 1, pieces: 1, scoop: 1, scoops: 1,
  handful: 0.5, tbsp: 1, tablespoon: 1, tsp: 0.33, glass: 1, can: 1, bottle: 1.5,
  small: 0.7, medium: 1, large: 1.4, big: 1.4, huge: 1.8, double: 2,
};

const STOP_WORDS = new Set([
  'i', 'ate', 'had', 'have', 'with', 'and', 'a', 'an', 'the', 'of', 'some', 'for',
  'my', 'plus', 'then', 'also', 'on', 'in', 'side', 'today', 'lunch', 'dinner',
  'breakfast', 'snack', 'plate', 'was', 'were', 'it', 'just', 'about', 'like',
]);

export function toFoodItem(
  record: FoodRecord,
  quantity: number,
  source: FoodItem['source'],
  confidence?: ConfidenceLevel,
): FoodItem {
  return {
    id: createId('item'),
    name: record.name,
    kcal: record.kcal,
    portionLabel: record.portionLabel,
    quantity,
    grams: record.grams,
    protein: record.protein,
    carbs: record.carbs,
    fat: record.fat,
    confidence,
    source,
  };
}

/** Token-overlap scoring: exact name, then alias, then partial word matches. */
export function scoreFood(record: FoodRecord, tokens: string[]): number {
  const haystack = [record.name.toLowerCase(), ...record.aliases.map((a) => a.toLowerCase())];
  const phrase = tokens.join(' ');

  let best = 0;
  for (const candidate of haystack) {
    if (candidate === phrase) return 100;
    if (phrase.includes(candidate)) best = Math.max(best, 60 + candidate.length);
    const candidateWords = candidate.split(' ');
    const overlap = candidateWords.filter((w) => tokens.includes(w)).length;
    if (overlap > 0) {
      best = Math.max(best, (overlap / candidateWords.length) * 40 + overlap * 4);
    }
  }
  return best;
}

export class LocalNutritionService implements NutritionService {
  async search(query: string, limit = 12): Promise<NutritionSearchResult[]> {
    const tokens = tokenize(query);
    if (tokens.length === 0) {
      return FOODS.slice(0, limit).map(toSearchResult);
    }
    return FOODS.map((record) => ({ record, score: scoreFood(record, tokens) }))
      .filter((r) => r.score > 8)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => toSearchResult(r.record));
  }

  async parseDescription(text: string): Promise<ParsedMeal> {
    const chunks = splitPhrases(text);
    const items: FoodItem[] = [];
    const unmatched: string[] = [];

    for (const chunk of chunks) {
      const tokens = tokenize(chunk);
      if (tokens.length === 0) continue;

      const { count, unitMultiplier } = parseQuantity(tokens);

      const meaningful = tokens.filter((t) => !(t in NUMBER_WORDS) && !STOP_WORDS.has(t));
      const withoutUnits = meaningful.filter((w) => !(w in UNIT_PORTIONS));
      if (meaningful.length === 0) continue;

      // Some unit words are also part of a food's name ("burrito bowl", "rice
      // bowl"). Score with and without them and let the stronger match win — if
      // the word belongs to the name, it isn't also a portion multiplier.
      const named = bestMatch(meaningful);
      const portioned = withoutUnits.length > 0 ? bestMatch(withoutUnits) : null;
      // Ties go to the name-inclusive reading: it's the more specific food.
      const unitIsPartOfName = named !== null && (portioned === null || named.score >= portioned.score);
      const match = unitIsPartOfName ? named : portioned;
      const quantity = clampQuantity(unitIsPartOfName ? count : count * unitMultiplier);

      if (!match || match.score < 12) {
        unmatched.push(chunk.trim());
        continue;
      }

      // Text descriptions carry no portion evidence, so the band is wide.
      const item = toFoodItem(match.record, quantity, 'text', match.score > 55 ? 'medium' : 'low');
      item.kcalLow = Math.round(match.record.kcal * 0.75);
      item.kcalHigh = Math.round(match.record.kcal * 1.3);
      items.push(item);
    }

    const confidence: ConfidenceLevel =
      items.length === 0 ? 'low' : unmatched.length > 0 || items.some((i) => i.confidence === 'low') ? 'low' : 'medium';

    return { items, unmatched, confidence };
  }

  async lighterOptions(item: FoodItem, limit = 3): Promise<NutritionSearchResult[]> {
    const source =
      findFood(item.id) ??
      FOODS.map((record) => ({ record, score: scoreFood(record, tokenize(item.name)) }))
        .sort((a, b) => b.score - a.score)[0]?.record;
    if (!source) return [];
    return lighterOptionsFor(source, limit).map(toSearchResult);
  }
}

function toSearchResult(record: FoodRecord): NutritionSearchResult {
  return {
    id: record.id,
    name: record.name,
    portionLabel: record.portionLabel,
    kcal: record.kcal,
    protein: record.protein,
    carbs: record.carbs,
    fat: record.fat,
    grams: record.grams,
  };
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9½¼¾/.\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Splits "2 eggs, toast and coffee" into individual food phrases. */
export function splitPhrases(text: string): string[] {
  return text
    .split(/,|;|\band\b|\bwith\b|\bplus\b|\+|\n/gi)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Best-scoring food for a set of tokens, or null when nothing is close. */
function bestMatch(tokens: string[]): { record: FoodRecord; score: number } | null {
  if (tokens.length === 0) return null;
  const ranked = FOODS.map((record) => ({ record, score: scoreFood(record, tokens) })).sort(
    (a, b) => b.score - a.score,
  );
  return ranked[0] ?? null;
}

export function extractQuantity(chunk: string, tokens: string[]): number {
  const { count, unitMultiplier } = parseQuantity(tokens);
  return clampQuantity(count * unitMultiplier);
}

function clampQuantity(quantity: number): number {
  return Math.max(0.1, Math.min(20, quantity));
}

/**
 * Splits a phrase's quantity into an explicit count ("2", "half") and a
 * portion-size multiplier from unit or size words ("cup", "large", "bowl").
 * Keeping them apart lets the caller drop the multiplier when the unit word
 * turns out to be part of the food's name.
 */
export function parseQuantity(tokens: string[]): { count: number; unitMultiplier: number } {
  let quantity = 1;
  let sawNumber = false;

  // The first quantity wins, so a trailing word can't overwrite it. The one
  // exception is a fraction after a whole number ("1 1/2 cups"), which adds.
  const apply = (value: number, isFraction: boolean) => {
    if (!sawNumber) quantity = value;
    else if (isFraction) quantity += value;
    sawNumber = true;
  };

  for (const token of tokens) {
    if (token === '½') { apply(0.5, true); continue; }
    if (token === '¼') { apply(0.25, true); continue; }
    if (token === '¾') { apply(0.75, true); continue; }

    const fraction = token.match(/^(\d+)\/(\d+)$/);
    if (fraction) {
      apply(Number(fraction[1]) / Number(fraction[2]), true);
      continue;
    }

    const numeric = Number(token);
    if (!Number.isNaN(numeric) && numeric > 0 && numeric < 100) {
      apply(numeric, false);
      continue;
    }

    if (token in NUMBER_WORDS) {
      const value = NUMBER_WORDS[token];
      apply(value, value < 1);
    }
  }

  // Size/unit words scale the portion rather than replacing the count.
  const unitToken = tokens.find((t) => t in UNIT_PORTIONS);
  return { count: quantity, unitMultiplier: unitToken ? UNIT_PORTIONS[unitToken] : 1 };
}

/**
 * Remote nutrition database adapter.
 *
 * Expects a JSON API shaped like `{ items: [{ id, name, serving, calories… }] }`.
 * Falls back to the offline table whenever the network or the endpoint fails so
 * logging never hard-blocks on connectivity.
 */
export class HttpNutritionService implements NutritionService {
  private fallback = new LocalNutritionService();

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey?: string,
  ) {}

  private async get<T>(path: string): Promise<T | null> {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        headers: this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : undefined,
      });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  async search(query: string, limit = 12): Promise<NutritionSearchResult[]> {
    const data = await this.get<{ items: NutritionSearchResult[] }>(
      `/foods/search?q=${encodeURIComponent(query)}&limit=${limit}`,
    );
    if (!data?.items?.length) return this.fallback.search(query, limit);
    return data.items;
  }

  async parseDescription(text: string): Promise<ParsedMeal> {
    const data = await this.get<ParsedMeal>(`/foods/parse?q=${encodeURIComponent(text)}`);
    return data ?? this.fallback.parseDescription(text);
  }

  async lighterOptions(item: FoodItem, limit = 3): Promise<NutritionSearchResult[]> {
    const data = await this.get<{ items: NutritionSearchResult[] }>(
      `/foods/lighter?q=${encodeURIComponent(item.name)}&limit=${limit}`,
    );
    if (!data?.items?.length) return this.fallback.lighterOptions(item, limit);
    return data.items;
  }
}
