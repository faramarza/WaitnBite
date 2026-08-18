import { FOOD_BY_ID } from '../data/foods';
import type { ConfidenceLevel, FoodItem } from '../domain/types';
import { toFoodItem } from './nutrition';
import type { VisionAnalysis, VisionService } from './types';

/**
 * Meal photo analysis.
 *
 * `HttpVisionService` is the production path: it posts the image to a vision
 * endpoint (a hosted multimodal model or a food-recognition vendor) and expects
 * detected items with per-item calorie bands.
 *
 * `OnDeviceStubVisionService` is what ships in the bundle so the whole product
 * is demonstrable without keys. It is deterministic per photo — the same image
 * always yields the same plate — which keeps the "Before I Eat" flow stable
 * while the user edits items.
 *
 * Both paths return *ranges*, never a single confident number: portion size from
 * a 2-D photo is genuinely uncertain, and the UI says so.
 */

interface PlateTemplate {
  label: string;
  /** [foodId, quantity] pairs. */
  parts: [string, number][];
  confidence: ConfidenceLevel;
}

const PLATES: PlateTemplate[] = [
  {
    label: 'Chicken rice bowl',
    parts: [['chicken-breast-grilled', 1.15], ['white-rice', 1.35], ['avocado', 0.75], ['creamy-sauce', 1]],
    confidence: 'medium',
  },
  {
    label: 'Burger and fries',
    parts: [['cheeseburger', 1], ['french-fries', 1], ['soda', 1]],
    confidence: 'high',
  },
  {
    label: 'Salmon dinner',
    parts: [['salmon', 1], ['sweet-potato', 1], ['broccoli', 1.5], ['olive-oil', 1]],
    confidence: 'medium',
  },
  {
    label: 'Pasta plate',
    parts: [['pasta', 1.2], ['tomato-sauce', 1], ['cheddar', 1], ['bread-slice', 1]],
    confidence: 'medium',
  },
  {
    label: 'Breakfast plate',
    parts: [['egg', 2], ['bacon', 1], ['bread-slice', 2], ['butter', 1]],
    confidence: 'high',
  },
  {
    label: 'Burrito bowl',
    parts: [['burrito-bowl', 1], ['creamy-sauce', 1]],
    confidence: 'medium',
  },
  {
    label: 'Salad with chicken',
    parts: [['side-salad', 1], ['chicken-breast-grilled', 0.9], ['creamy-sauce', 1.5], ['almonds', 0.5]],
    confidence: 'high',
  },
  {
    label: 'Pizza night',
    parts: [['pizza-slice', 2.5], ['side-salad', 1], ['beer', 1]],
    confidence: 'medium',
  },
  {
    label: 'Ramen bowl',
    parts: [['ramen', 1], ['egg', 1]],
    confidence: 'low',
  },
  {
    label: 'Curry and rice',
    parts: [['chicken-curry', 1], ['white-rice', 1.25], ['naan', 1]],
    confidence: 'medium',
  },
];

/** Stable 32-bit hash so the same photo always resolves to the same plate. */
function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/** Portion uncertainty as a fraction of the estimate, per confidence level. */
const BAND: Record<ConfidenceLevel, number> = { high: 0.15, medium: 0.25, low: 0.4 };

export function attachBand(item: FoodItem, confidence: ConfidenceLevel): FoodItem {
  const spread = BAND[confidence];
  return {
    ...item,
    confidence,
    kcalLow: Math.round(item.kcal * (1 - spread)),
    kcalHigh: Math.round(item.kcal * (1 + spread)),
  };
}

export class OnDeviceStubVisionService implements VisionService {
  async analyzePhoto(uri: string, options?: { hint?: string }): Promise<VisionAnalysis> {
    // Simulate the latency of a real inference call so the UI's loading state
    // is exercised in development.
    await new Promise((resolve) => setTimeout(resolve, 900));

    const seed = hashString(uri + (options?.hint ?? ''));
    let plate = PLATES[seed % PLATES.length];

    if (options?.hint) {
      const hint = options.hint.toLowerCase();
      const matched = PLATES.find((p) =>
        p.parts.some(([id]) => hint.includes(id.split('-')[0])) || hint.includes(p.label.toLowerCase()),
      );
      if (matched) plate = matched;
    }

    const items = plate.parts
      .map(([foodId, quantity], index) => {
        const record = FOOD_BY_ID.get(foodId);
        if (!record) return null;
        // Vary portions slightly per photo — real detection is never identical.
        const jitter = 0.9 + ((seed >> (index * 3)) % 21) / 100;
        const item = toFoodItem(record, Number((quantity * jitter).toFixed(2)), 'photo');
        return attachBand(item, plate.confidence);
      })
      .filter((i): i is FoodItem => i !== null);

    const kcalLow = items.reduce((s, i) => s + (i.kcalLow ?? i.kcal) * i.quantity, 0);
    const kcalHigh = items.reduce((s, i) => s + (i.kcalHigh ?? i.kcal) * i.quantity, 0);

    return {
      items,
      confidence: plate.confidence,
      kcalLow: Math.round(kcalLow),
      kcalHigh: Math.round(kcalHigh),
      label: plate.label,
      engine: 'wnb-demo-vision',
    };
  }
}

interface RemoteVisionItem {
  name: string;
  calories: number;
  caloriesLow?: number;
  caloriesHigh?: number;
  portion?: string;
  grams?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  confidence?: ConfidenceLevel;
}

/** Raised when the server says the user is out of free scans. */
export class ScanQuotaExceededError extends Error {
  constructor(readonly limit: number) {
    super('Out of free scans this month');
    this.name = 'ScanQuotaExceededError';
  }
}

/**
 * Talks to our own vision proxy — never to a model vendor directly.
 *
 * The model API key lives on the server precisely because anything shipped in
 * the app bundle can be extracted and spent by someone else. The app sends the
 * user's own token instead, which is also what lets the server count scans
 * against the free quota in a way the client can't fake.
 */
export class HttpVisionService implements VisionService {
  constructor(
    private readonly endpoint: string,
    private readonly getToken: () => Promise<string | null>,
    private readonly fallback: VisionService = new OnDeviceStubVisionService(),
  ) {}

  async analyzePhoto(uri: string, options?: { hint?: string }): Promise<VisionAnalysis> {
    try {
      const form = new FormData();
      // React Native accepts this shape for multipart file uploads.
      form.append('image', { uri, name: 'meal.jpg', type: 'image/jpeg' } as unknown as Blob);
      if (options?.hint) form.append('hint', options.hint);

      const token = await this.getToken();
      const response = await fetch(`${this.endpoint}/vision`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: form,
      });

      // A quota rejection is a product decision, not a network failure — it must
      // reach the paywall rather than silently degrading to a demo estimate.
      if (response.status === 402 || response.status === 429) {
        const body = (await response.json().catch(() => ({}))) as { limit?: number };
        throw new ScanQuotaExceededError(body.limit ?? 0);
      }
      if (!response.ok) throw new Error(`Vision request failed: ${response.status}`);

      const data = (await response.json()) as {
        items: RemoteVisionItem[];
        label?: string;
        confidence?: ConfidenceLevel;
        engine?: string;
      };

      const confidence = data.confidence ?? 'medium';
      const items: FoodItem[] = data.items.map((raw, index) => ({
        id: `remote_${index}_${Date.now().toString(36)}`,
        name: raw.name,
        kcal: Math.round(raw.calories),
        portionLabel: raw.portion,
        quantity: 1,
        grams: raw.grams,
        protein: raw.protein,
        carbs: raw.carbs,
        fat: raw.fat,
        confidence: raw.confidence ?? confidence,
        kcalLow: raw.caloriesLow ?? Math.round(raw.calories * (1 - BAND[raw.confidence ?? confidence])),
        kcalHigh: raw.caloriesHigh ?? Math.round(raw.calories * (1 + BAND[raw.confidence ?? confidence])),
        source: 'photo',
      }));

      return {
        items,
        confidence,
        kcalLow: items.reduce((s, i) => s + (i.kcalLow ?? i.kcal), 0),
        kcalHigh: items.reduce((s, i) => s + (i.kcalHigh ?? i.kcal), 0),
        label: data.label,
        engine: data.engine ?? 'remote-vision',
      };
    } catch (error) {
      if (error instanceof ScanQuotaExceededError) throw error;
      // A failed scan should degrade to something editable, not a dead end.
      return this.fallback.analyzePhoto(uri, options);
    }
  }
}
