import { parseAnalysis, toVisionResponse } from '../server/src/analysis';

/**
 * The worker ↔ app contract.
 *
 * This is the one boundary in the product where a rename on either side breaks
 * things silently: the worker builds a JSON payload, the app parses it, and
 * nothing but agreement holds them together. TypeScript can't help — they're
 * separate projects with separate tsconfigs and separate runtimes.
 *
 * So this test imports the *real* worker code and asserts the payload matches
 * exactly what `HttpVisionService` reads.
 */

/** Every field `RemoteVisionItem` in src/services/vision.ts reads. */
const ITEM_FIELDS_THE_APP_READS = [
  'name',
  'calories',
  'caloriesLow',
  'caloriesHigh',
  'portion',
  'grams',
  'protein',
  'carbs',
  'fat',
  'confidence',
] as const;

const modelOutput = {
  label: 'Chicken rice bowl',
  confidence: 'medium',
  items: [
    {
      name: 'Grilled chicken breast',
      portion: '6 oz',
      calories: 280,
      caloriesLow: 240,
      caloriesHigh: 330,
      grams: 170,
      protein: 52,
      carbs: 0,
      fat: 6,
      confidence: 'medium',
    },
  ],
};

describe('vision payload contract', () => {
  it('produces every field the app reads', () => {
    const analysis = parseAnalysis(modelOutput);
    const payload = toVisionResponse(analysis!);

    expect(payload).toHaveProperty('items');
    expect(payload).toHaveProperty('label');
    expect(payload).toHaveProperty('confidence');
    expect(payload).toHaveProperty('engine');

    for (const field of ITEM_FIELDS_THE_APP_READS) {
      expect(payload.items[0]).toHaveProperty(field);
    }
  });

  it('uses the confidence vocabulary the app understands', () => {
    // The app maps these onto its own ConfidenceLevel union.
    for (const level of ['high', 'medium', 'low']) {
      const payload = toVisionResponse(parseAnalysis({ ...modelOutput, confidence: level })!);
      expect(['high', 'medium', 'low']).toContain(payload.confidence);
    }
  });

  it('survives an unrecognised confidence value', () => {
    const payload = toVisionResponse(parseAnalysis({ ...modelOutput, confidence: 'certain' })!);
    expect(payload.confidence).toBe('medium');
  });
});

describe('vision payload validation', () => {
  it('rejects a payload with no items array', () => {
    expect(parseAnalysis({ label: 'x' })).toBeNull();
    expect(parseAnalysis(null)).toBeNull();
    expect(parseAnalysis('nope')).toBeNull();
  });

  it('accepts an empty plate', () => {
    const analysis = parseAnalysis({ label: 'Empty', confidence: 'high', items: [] });
    expect(analysis!.items).toEqual([]);
  });

  it('drops entries with no usable name instead of showing a blank row', () => {
    const analysis = parseAnalysis({
      items: [{ name: '   ', calories: 100 }, { name: 'Rice', calories: 200 }, null, 'junk'],
    });
    expect(analysis!.items.map((i) => i.name)).toEqual(['Rice']);
  });

  it('repairs a range that does not contain its own estimate', () => {
    // A model can emit this inside a perfectly well-formed payload.
    const analysis = parseAnalysis({
      items: [{ name: 'Rice', calories: 200, caloriesLow: 300, caloriesHigh: 150 }],
    });
    const item = analysis!.items[0];
    expect(item.caloriesLow).toBeLessThanOrEqual(item.calories);
    expect(item.caloriesHigh).toBeGreaterThanOrEqual(item.calories);
  });

  it('never emits negative calories', () => {
    const analysis = parseAnalysis({
      items: [{ name: 'Rice', calories: -50, caloriesLow: -100, caloriesHigh: -10 }],
    });
    expect(analysis!.items[0].calories).toBeGreaterThanOrEqual(0);
    expect(analysis!.items[0].caloriesLow).toBeGreaterThanOrEqual(0);
  });

  it('coerces non-numeric calories rather than passing NaN to the app', () => {
    const analysis = parseAnalysis({
      items: [{ name: 'Rice', calories: 'lots', caloriesLow: null, caloriesHigh: undefined }],
    });
    const item = analysis!.items[0];
    expect(Number.isFinite(item.calories)).toBe(true);
    expect(Number.isFinite(item.caloriesLow)).toBe(true);
    expect(Number.isFinite(item.caloriesHigh)).toBe(true);
  });

  it('falls back to a usable label', () => {
    expect(parseAnalysis({ items: [] })!.label).toBe('Your meal');
  });

  it('reports which model produced the estimate', () => {
    const payload = toVisionResponse(parseAnalysis(modelOutput)!);
    expect(payload.engine).toBe('claude-opus-5');
  });
});
