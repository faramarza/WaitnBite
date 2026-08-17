export type WeightUnit = 'lb' | 'kg';
export type HeightUnit = 'in' | 'cm';

export const LB_PER_KG = 2.2046226218;
export const CM_PER_IN = 2.54;

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG;
}

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG;
}

export function inToCm(inches: number): number {
  return inches * CM_PER_IN;
}

export function cmToIn(cm: number): number {
  return cm / CM_PER_IN;
}

/** Canonical storage is pounds; display converts on the way out. */
export function toDisplayWeight(lb: number, unit: WeightUnit): number {
  return unit === 'lb' ? lb : lbToKg(lb);
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value : kgToLb(value);
}

export function formatWeight(lb: number, unit: WeightUnit, decimals = 1): string {
  const value = toDisplayWeight(lb, unit);
  return `${value.toFixed(decimals)} ${unit}`;
}

/** Signed weight change, e.g. "-4.2 lb" / "+0.8 lb". */
export function formatWeightDelta(lb: number, unit: WeightUnit, decimals = 1): string {
  const value = toDisplayWeight(lb, unit);
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)} ${unit}`;
}

/**
 * Small weight amounts — a meal's worth of progress rather than a weigh-in.
 * Keeps two decimals under a unit so "0.14 lb" doesn't round away to "0.1".
 */
export function formatSmallWeight(lb: number, unit: WeightUnit): string {
  const value = Math.abs(toDisplayWeight(lb, unit));
  return `${value < 1 ? value.toFixed(2) : value.toFixed(1)} ${unit}`;
}

export function formatHeight(cm: number, unit: HeightUnit): string {
  if (unit === 'cm') return `${Math.round(cm)} cm`;
  const totalInches = Math.round(cmToIn(cm));
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}′ ${inches}″`;
}

export function feetInchesToCm(feet: number, inches: number): number {
  return inToCm(feet * 12 + inches);
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cmToIn(cm));
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

/** 1,240 — calorie readouts always use grouped digits. */
export function formatKcal(kcal: number): string {
  return Math.round(kcal).toLocaleString('en-US');
}

export function formatKcalSigned(kcal: number): string {
  const rounded = Math.round(kcal);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toLocaleString('en-US')}`;
}
