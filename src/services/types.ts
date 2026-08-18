import type { ConfidenceLevel, FoodItem } from '../domain/types';

/**
 * Service contracts.
 *
 * Every external capability the product needs sits behind one of these
 * interfaces: nutrition data, AI vision, barcode lookup, speech, auth,
 * subscriptions, analytics and push. The app only ever talks to the interface,
 * so swapping the bundled offline implementation for a real vendor is a
 * one-line change in `src/services/index.ts` — nothing in the UI moves.
 */

// --- Nutrition -------------------------------------------------------------

export interface NutritionSearchResult {
  id: string;
  name: string;
  portionLabel: string;
  kcal: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  grams?: number;
  brand?: string;
}

export interface NutritionService {
  search(query: string, limit?: number): Promise<NutritionSearchResult[]>;
  /** Free-text ("2 eggs, toast and black coffee") to structured items. */
  parseDescription(text: string): Promise<ParsedMeal>;
  /** Lighter stand-ins for an item the user is reconsidering. */
  lighterOptions(item: FoodItem, limit?: number): Promise<NutritionSearchResult[]>;
}

export interface ParsedMeal {
  items: FoodItem[];
  /** Words we could not resolve — surfaced so the user can correct them. */
  unmatched: string[];
  confidence: ConfidenceLevel;
}

// --- Vision ----------------------------------------------------------------

export interface VisionAnalysis {
  items: FoodItem[];
  confidence: ConfidenceLevel;
  /** Total estimate band, e.g. 700–920 kcal. */
  kcalLow: number;
  kcalHigh: number;
  /** Optional human-readable name for the plate, e.g. "Chicken rice bowl". */
  label?: string;
  /** Model/vendor identifier, shown in the estimate's provenance line. */
  engine: string;
}

export interface VisionService {
  analyzePhoto(uri: string, options?: { hint?: string }): Promise<VisionAnalysis>;
}

// --- Barcode ---------------------------------------------------------------

export interface BarcodeProduct {
  barcode: string;
  name: string;
  brand?: string;
  servingLabel: string;
  kcalPerServing: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  imageUrl?: string;
}

export interface BarcodeService {
  lookup(barcode: string): Promise<BarcodeProduct | null>;
}

// --- Speech ----------------------------------------------------------------

export interface SpeechService {
  /** Transcribes a recorded audio file to text. */
  transcribe(uri: string): Promise<{ text: string; confidence: ConfidenceLevel }>;
}

// --- Auth ------------------------------------------------------------------

export interface AuthUser {
  id: string;
  email?: string;
  displayName?: string;
  isAnonymous: boolean;
}

export type SignInMethod = 'apple' | 'google' | 'email';

export interface AuthService {
  currentUser(): Promise<AuthUser | null>;
  /**
   * A device-local identity so the app is fully usable before anyone signs up.
   * Data stays on the device until a real account is linked.
   */
  signInAnonymously(): Promise<AuthUser>;
  signOut(): Promise<void>;

  /** Which sign-in methods this build actually supports. */
  availableMethods(): SignInMethod[];
  signInWithApple?(): Promise<AuthUser>;
  signInWithGoogle?(): Promise<AuthUser>;
  /** Sends a one-time code / magic link. */
  requestEmailCode?(email: string): Promise<void>;
  verifyEmailCode?(email: string, code: string): Promise<AuthUser>;

  /** Bearer token for calling our own backend (the vision proxy). */
  accessToken?(): Promise<string | null>;
  /** Fires whenever the signed-in user changes; returns an unsubscribe. */
  onAuthChange?(listener: (user: AuthUser | null) => void): () => void;
}

// --- Sync ------------------------------------------------------------------

export interface SyncOutcome {
  ok: boolean;
  /** ISO timestamp of the completed sync, used as the next pull cursor. */
  syncedAt?: string;
  pulled: number;
  pushed: number;
  error?: string;
}

export interface SyncService {
  /** True when a backend is configured and someone is signed in. */
  isAvailable(): Promise<boolean>;
  sync(): Promise<SyncOutcome>;
}

// --- Subscriptions ---------------------------------------------------------

export type Entitlement = 'free' | 'pro';

export interface SubscriptionProduct {
  id: string;
  title: string;
  priceLabel: string;
  periodLabel: string;
  /** e.g. "Save 40%" */
  badge?: string;
  trialLabel?: string;
}

export interface SubscriptionStatus {
  entitlement: Entitlement;
  productId?: string;
  renewsOn?: string;
  inTrial?: boolean;
}

export interface SubscriptionService {
  getStatus(): Promise<SubscriptionStatus>;
  getProducts(): Promise<SubscriptionProduct[]>;
  purchase(productId: string): Promise<SubscriptionStatus>;
  restore(): Promise<SubscriptionStatus>;
}

// --- Analytics -------------------------------------------------------------

export interface AnalyticsService {
  track(event: string, properties?: Record<string, unknown>): void;
  identify(userId: string, traits?: Record<string, unknown>): void;
  screen(name: string): void;
}

// --- Push / local notifications --------------------------------------------

export interface ScheduledNotification {
  id: string;
  title: string;
  body: string;
  /** Local time-of-day trigger. */
  hour: number;
  minute: number;
}

export interface NotificationService {
  requestPermission(): Promise<boolean>;
  hasPermission(): Promise<boolean>;
  schedule(notification: ScheduledNotification): Promise<void>;
  cancel(id: string): Promise<void>;
  cancelAll(): Promise<void>;
  /** Fires a one-off notification, used for pattern-change nudges. */
  notifyNow(title: string, body: string): Promise<void>;
}
