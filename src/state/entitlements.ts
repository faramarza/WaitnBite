import type { AppState } from './types';
import { useAppState } from './store';

/**
 * Freemium boundary.
 *
 * Free keeps the app genuinely useful — manual logging, calorie tracking,
 * weight tracking, and a metered taste of AI scanning. Pro adds the parts that
 * take real compute or turn Wait 'n Bite into a forecasting tool:
 *
 *   free : manual logging · calorie tracking · weight tracking · plan goal date
 *          · limited AI meal scans
 *   pro  : unlimited photo analysis · voice logging · barcode scanning
 *          · live goal forecasting · "Can I afford this meal?" goal impact
 *          · meal adjustment recommendations · advanced trends
 *
 * Everything is declared in one table so pricing experiments don't mean hunting
 * through screens.
 */

export type Feature =
  | 'aiPhotoScan'
  | 'voiceLogging'
  | 'barcodeScanning'
  | 'goalForecasting'
  | 'affordAnalysis'
  | 'mealAdjustments'
  | 'advancedTrends'
  | 'manualLogging'
  | 'weightTracking';

export interface FeatureRule {
  /** Free users get this many uses per calendar month; 0 means Pro-only. */
  freeMonthlyLimit: number | 'unlimited';
  title: string;
  pitch: string;
}

export const FEATURES: Record<Feature, FeatureRule> = {
  manualLogging: {
    freeMonthlyLimit: 'unlimited',
    title: 'Manual food logging',
    pitch: 'Search foods and log meals by hand.',
  },
  weightTracking: {
    freeMonthlyLimit: 'unlimited',
    title: 'Weight tracking',
    pitch: 'Log weigh-ins and watch the trend line.',
  },
  aiPhotoScan: {
    freeMonthlyLimit: 5,
    title: 'AI photo analysis',
    pitch: 'Point the camera at a plate and get an itemised estimate in seconds.',
  },
  voiceLogging: {
    freeMonthlyLimit: 0,
    title: 'Voice logging',
    pitch: 'Say what you ate and let Wait ’n Bite do the typing.',
  },
  barcodeScanning: {
    freeMonthlyLimit: 0,
    title: 'Barcode scanning',
    pitch: 'Scan packaged food for exact label calories.',
  },
  goalForecasting: {
    freeMonthlyLimit: 0,
    title: 'Live goal forecasting',
    pitch: 'Your projected weight and goal date, updating as you log.',
  },
  affordAnalysis: {
    freeMonthlyLimit: 0,
    title: '“Can I afford this meal?”',
    pitch: 'See what a meal does to your goal date before you eat it.',
  },
  mealAdjustments: {
    freeMonthlyLimit: 0,
    title: 'Meal adjustments',
    pitch: 'One-tap swaps that keep your goal date where you want it.',
  },
  advancedTrends: {
    freeMonthlyLimit: 0,
    title: 'Advanced trends',
    pitch: 'Rolling averages, drift analysis and long-range projections.',
  },
};

/** Which usage counter a metered feature spends. */
const METER: Partial<Record<Feature, keyof AppState['usage']>> = {
  aiPhotoScan: 'aiScans',
  voiceLogging: 'voiceLogs',
  barcodeScanning: 'barcodeScans',
};

export interface FeatureAccess {
  allowed: boolean;
  isPro: boolean;
  /** Remaining free uses this month; null when the feature isn't metered. */
  remaining: number | null;
  limit: number | null;
  rule: FeatureRule;
}

export function checkFeature(state: AppState, feature: Feature): FeatureAccess {
  const rule = FEATURES[feature];
  const isPro = state.entitlement === 'pro';

  if (isPro || rule.freeMonthlyLimit === 'unlimited') {
    return { allowed: true, isPro, remaining: null, limit: null, rule };
  }

  const limit = rule.freeMonthlyLimit;
  if (limit === 0) return { allowed: false, isPro, remaining: 0, limit: 0, rule };

  const meter = METER[feature];
  const used = meter ? state.usage[meter] : 0;
  const remaining = Math.max(0, limit - (typeof used === 'number' ? used : 0));
  return { allowed: remaining > 0, isPro, remaining, limit, rule };
}

export function useFeature(feature: Feature): FeatureAccess {
  return useAppState((state) => checkFeature(state, feature));
}

export function useIsPro(): boolean {
  return useAppState((state) => state.entitlement === 'pro');
}
