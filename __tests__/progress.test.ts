import { describeDeficitDays, progressCostCopy } from '../src/domain/copy';
import { KCAL_PER_LB } from '../src/domain/energy';
import { dailyDeficitFor, progressCost } from '../src/domain/progress';
import { formatSmallWeight } from '../src/domain/units';

const profile = {
  sex: 'male' as const,
  heightCm: 178,
  age: 38,
  activity: 'light' as const,
};

describe('progress cost', () => {
  it('converts an overage into pounds of progress forgone', () => {
    const cost = progressCost(486, 632);
    expect(cost.lb).toBeCloseTo(486 / KCAL_PER_LB, 5);
    expect(cost.lb).toBeCloseTo(0.139, 2);
  });

  it('expresses the same overage as a share of the plan’s daily deficit', () => {
    const cost = progressCost(486, 632);
    expect(cost.deficitDays).toBeCloseTo(0.769, 2);
    // Which is why the goal date on screen moves by one day, not two.
    expect(Math.round(cost.deficitDays!)).toBe(1);
  });

  it('has no deficit-days figure on a maintenance plan', () => {
    expect(progressCost(300, 0).deficitDays).toBeNull();
  });

  it('derives the daily deficit from current weight, not a fixed number', () => {
    const heavier = dailyDeficitFor(profile, 240, 1910);
    const lighter = dailyDeficitFor(profile, 210, 1910);
    // Maintenance falls as you get lighter, so the same target is a smaller deficit.
    expect(heavier).toBeGreaterThan(lighter);
    expect(Math.round(heavier)).toBeGreaterThan(500);
  });

  it('agrees with the numbers shown on the verdict screen', () => {
    // 2,542 maintenance − 1,910 target = 632/day; the meal lands 486 over.
    const cost = progressCost(486, 2542 - 1910);
    expect(formatSmallWeight(cost.lb, 'lb')).toBe('0.14 lb');
    expect(describeDeficitDays(cost.deficitDays!)).toBe('about three-quarters of a day’s deficit');
  });
});

describe('deficit-day phrasing', () => {
  it('speaks in fractions below a day', () => {
    expect(describeDeficitDays(0.05)).toContain('small fraction');
    expect(describeDeficitDays(0.3)).toContain('quarter');
    expect(describeDeficitDays(0.5)).toContain('half');
    expect(describeDeficitDays(0.77)).toContain('three-quarters');
  });

  it('speaks in days above one', () => {
    expect(describeDeficitDays(1)).toContain('one day');
    expect(describeDeficitDays(1.5)).toContain('day and a half');
    expect(describeDeficitDays(3.2)).toBe('about 3 days of deficit');
  });
});

describe('progress cost copy', () => {
  const copy = progressCostCopy(progressCost(486, 632), '0.14 lb', '210 lb');

  it('leads with pounds', () => {
    expect(copy.headline).toContain('0.14 lb of progress');
  });

  it('never claims the meal puts weight on the scale', () => {
    const text = `${copy.headline} ${copy.detail}`.toLowerCase();
    expect(text).toContain('not weight on the scale');
    expect(text).not.toContain('you will gain');
    expect(text).not.toContain('you’ll gain');
  });

  it('reassures that the goal weight itself is unchanged', () => {
    expect(copy.detail).toContain('210 lb goal doesn’t change');
  });
});

describe('small weight formatting', () => {
  it('keeps two decimals below a unit so a meal’s cost is visible', () => {
    expect(formatSmallWeight(0.139, 'lb')).toBe('0.14 lb');
    expect(formatSmallWeight(0.063, 'kg')).toBe('0.03 kg');
  });

  it('drops to one decimal above a unit', () => {
    expect(formatSmallWeight(2.34, 'lb')).toBe('2.3 lb');
  });
});
