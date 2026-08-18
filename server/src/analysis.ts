/**
 * What we ask the model for, and how it comes back.
 *
 * Asking for a tool call — rather than "reply with JSON" in the prompt — is what
 * keeps the response parseable: the payload arrives as structured input instead
 * of prose we'd have to fish JSON out of. We still validate it ourselves in
 * `parseAnalysis`, because a server should never hand a client something it
 * hasn't checked.
 */

export const SYSTEM_PROMPT = `You estimate the nutritional content of meals from photographs for a calorie-tracking app.

Rules that matter more than precision:
- Itemise what is actually visible. One line per distinct food, not one line for "the plate".
- Portion size is the hardest part and the biggest source of error. Use visible references — plate diameter, cutlery, the person's hand — and say when you are unsure.
- Give every item a calorie RANGE that honestly reflects your uncertainty, not a range padded around a guess you are confident in. A photographed portion is rarely knowable to better than ±20%.
- Set confidence per item: "high" for packaged or clearly-portioned food, "medium" for typical restaurant plates, "low" when the food is obscured, mixed, or the portion is genuinely ambiguous.
- Include cooking fat and visible sauces or dressings as their own items. They are frequently the largest single miss in a photo estimate.
- If the image contains no food at all, return an empty items array.

Do not round to comforting numbers, and do not omit an item because it is small.`;

/**
 * The tool the model must call.
 *
 * The installed SDK has no `strict` flag, so the schema is a strong hint rather
 * than a hard guarantee — `parseAnalysis` below re-validates everything before
 * we hand it to the app. That's the right posture for a server anyway: never
 * forward a model's output to a client without checking its shape.
 */
/**
 * A tool definition, typed structurally rather than importing the SDK's type.
 * Keeping this module free of external imports is what lets the app's test
 * suite verify the response contract against the real worker code.
 */
export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: false;
  };
}

export const MEAL_SCHEMA: ToolDefinition = {
  name: 'report_meal',
  description: 'Report the foods identified in the photograph with calorie estimates.',
  input_schema: {
    type: 'object' as const,
    properties: {
      label: {
        type: 'string',
        description: 'A short name for the plate as a whole, e.g. "Chicken rice bowl".',
      },
      confidence: {
        type: 'string',
        enum: ['high', 'medium', 'low'],
        description: 'Overall confidence in the estimate for the whole plate.',
      },
      items: {
        type: 'array',
        description: 'One entry per distinct visible food, including sauces and cooking fat.',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            portion: {
              type: 'string',
              description: 'The portion the estimate refers to, e.g. "6 oz", "1 cup", "half an avocado".',
            },
            calories: { type: 'integer', description: 'Best single estimate for this portion.' },
            caloriesLow: { type: 'integer', description: 'Low end of a plausible range.' },
            caloriesHigh: { type: 'integer', description: 'High end of a plausible range.' },
            grams: { type: 'integer' },
            protein: { type: 'integer' },
            carbs: { type: 'integer' },
            fat: { type: 'integer' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          },
          required: [
            'name',
            'portion',
            'calories',
            'caloriesLow',
            'caloriesHigh',
            'confidence',
          ],
          additionalProperties: false,
        },
      },
    },
    required: ['label', 'confidence', 'items'],
    additionalProperties: false,
  },
};

export interface MealAnalysisItem {
  name: string;
  portion: string;
  calories: number;
  caloriesLow: number;
  caloriesHigh: number;
  grams?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  confidence: 'high' | 'medium' | 'low';
}

export interface MealAnalysis {
  label: string;
  confidence: 'high' | 'medium' | 'low';
  items: MealAnalysisItem[];
}

const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;

function asConfidence(value: unknown): 'high' | 'medium' | 'low' {
  return (CONFIDENCE_LEVELS as readonly string[]).includes(value as string)
    ? (value as 'high' | 'medium' | 'low')
    : 'medium';
}

function asNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Validates and normalises the model's answer into exactly what
 * `HttpVisionService` expects.
 *
 * Two jobs: reject anything malformed rather than passing it to the app, and
 * repair the mistake a model can still make inside a well-formed payload — a
 * range that doesn't contain its own estimate.
 */
export function parseAnalysis(input: unknown): MealAnalysis | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.items)) return null;

  const items: MealAnalysisItem[] = [];
  for (const entry of raw.items) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.name !== 'string' || !item.name.trim()) continue;

    const calories = Math.max(0, Math.round(asNumber(item.calories, 0)));
    // Clamp the band around the estimate so the app never renders a range that
    // excludes the number sitting next to it.
    const low = Math.min(calories, Math.max(0, Math.round(asNumber(item.caloriesLow, calories))));
    const high = Math.max(calories, Math.round(asNumber(item.caloriesHigh, calories)));

    items.push({
      name: item.name.trim(),
      portion: typeof item.portion === 'string' ? item.portion : 'portion',
      calories,
      caloriesLow: low,
      caloriesHigh: high,
      grams: typeof item.grams === 'number' ? item.grams : undefined,
      protein: typeof item.protein === 'number' ? item.protein : undefined,
      carbs: typeof item.carbs === 'number' ? item.carbs : undefined,
      fat: typeof item.fat === 'number' ? item.fat : undefined,
      confidence: asConfidence(item.confidence),
    });
  }

  return {
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : 'Your meal',
    confidence: asConfidence(raw.confidence),
    items,
  };
}

export function toVisionResponse(analysis: MealAnalysis) {
  return {
    items: analysis.items,
    label: analysis.label,
    confidence: analysis.confidence,
    engine: 'claude-opus-5',
  };
}
