import { itemKcal } from '../src/domain/types';
import { LocalNutritionService, extractQuantity, splitPhrases, tokenize } from '../src/services/nutrition';

const nutrition = new LocalNutritionService();

describe('text parsing', () => {
  it('splits a sentence into individual foods', () => {
    expect(splitPhrases('2 eggs, toast and black coffee')).toEqual([
      '2 eggs',
      'toast',
      'black coffee',
    ]);
  });

  it('reads numeric, word and fractional quantities', () => {
    expect(extractQuantity('2 eggs', tokenize('2 eggs'))).toBe(2);
    expect(extractQuantity('three cookies', tokenize('three cookies'))).toBe(3);
    expect(extractQuantity('1/2 avocado', tokenize('1/2 avocado'))).toBe(0.5);
    expect(extractQuantity('half an avocado', tokenize('half an avocado'))).toBe(0.5);
  });

  it('scales by size words', () => {
    expect(extractQuantity('large latte', tokenize('large latte'))).toBeCloseTo(1.4);
    expect(extractQuantity('2 large lattes', tokenize('2 large lattes'))).toBeCloseTo(2.8);
  });

  it('resolves a realistic description into items', async () => {
    const parsed = await nutrition.parseDescription(
      'grilled chicken with a cup of rice and half an avocado',
    );

    const names = parsed.items.map((i) => i.name.toLowerCase());
    expect(names.some((n) => n.includes('chicken'))).toBe(true);
    expect(names.some((n) => n.includes('rice'))).toBe(true);
    expect(names.some((n) => n.includes('avocado'))).toBe(true);
  });

  it('applies the parsed quantity to the calorie total', async () => {
    const one = await nutrition.parseDescription('1 egg');
    const three = await nutrition.parseDescription('3 eggs');
    expect(itemKcal(three.items[0])).toBeCloseTo(itemKcal(one.items[0]) * 3, 0);
  });

  it('treats a unit word that belongs to the food name as part of the name', async () => {
    // "bowl" is a portion word, but "burrito bowl" is its own food — matching
    // the name must win over multiplying a burrito by a bowl-sized portion.
    const parsed = await nutrition.parseDescription('a burrito bowl');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].name).toBe('Burrito bowl');
    expect(parsed.items[0].quantity).toBe(1);
  });

  it('still treats a unit word as a portion when it isn’t part of a name', async () => {
    const parsed = await nutrition.parseDescription('a bowl of oatmeal');
    expect(parsed.items[0].name).toBe('Oatmeal');
    expect(parsed.items[0].quantity).toBeCloseTo(1.5);
  });

  it('gives text estimates a wide band and low-ish confidence', async () => {
    const parsed = await nutrition.parseDescription('a burrito');
    const item = parsed.items[0];
    expect(item.kcalLow).toBeLessThan(item.kcal);
    expect(item.kcalHigh).toBeGreaterThan(item.kcal);
    expect(['low', 'medium']).toContain(parsed.confidence);
  });

  it('reports words it could not resolve instead of guessing', async () => {
    const parsed = await nutrition.parseDescription('rice and zzzyqx surprise');
    expect(parsed.unmatched.length).toBeGreaterThan(0);
    expect(parsed.items.length).toBeGreaterThan(0);
  });
});

describe('search', () => {
  it('finds foods by name and by alias', async () => {
    const byName = await nutrition.search('salmon');
    expect(byName[0].name.toLowerCase()).toContain('salmon');

    const byAlias = await nutrition.search('spaghetti');
    expect(byAlias[0].name.toLowerCase()).toContain('pasta');
  });

  it('returns nothing for gibberish rather than a bad match', async () => {
    expect(await nutrition.search('qxzptv')).toHaveLength(0);
  });
});

describe('lighter options', () => {
  it('offers a lower-calorie stand-in', async () => {
    const options = await nutrition.lighterOptions({
      id: 'x',
      name: 'French fries',
      kcal: 420,
      quantity: 1,
      source: 'photo',
    });
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((o) => o.kcal < 420)).toBe(true);
  });
});
