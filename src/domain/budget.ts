import type { StatusTone } from '../theme/tokens';

/**
 * Budget status.
 *
 * One rule, used everywhere, so the colour always means the same thing:
 *   green  — comfortably inside the budget
 *   amber  — approaching the limit (85%+)
 *   red    — at or above the limit
 */

export const CAUTION_THRESHOLD = 0.85;

export function budgetRatio(consumedKcal: number, targetKcal: number): number {
  if (targetKcal <= 0) return 0;
  return consumedKcal / targetKcal;
}

export function budgetTone(consumedKcal: number, targetKcal: number): StatusTone {
  const ratio = budgetRatio(consumedKcal, targetKcal);
  if (ratio >= 1) return 'over';
  if (ratio >= CAUTION_THRESHOLD) return 'caution';
  return 'good';
}

export function budgetLabel(consumedKcal: number, targetKcal: number): string {
  const tone = budgetTone(consumedKcal, targetKcal);
  if (tone === 'over') return 'OVER TARGET';
  if (tone === 'caution') return 'CLOSE TO TARGET';
  return 'ON TRACK';
}
