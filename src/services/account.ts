import AsyncStorage from '@react-native-async-storage/async-storage';

import { createId } from '../lib/id';
import type {
  AnalyticsService,
  AuthService,
  AuthUser,
  SignInMethod,
  SubscriptionProduct,
  SubscriptionService,
  SubscriptionStatus,
} from './types';

/**
 * Account, billing and analytics.
 *
 * All three are thin, swappable shims. `LocalAuthService` keeps an anonymous
 * device identity so the app is usable before anyone signs up; drop in Firebase,
 * Supabase, Auth0 or Apple/Google sign-in behind the same interface. Billing is
 * modelled on the RevenueCat/StoreKit shape (products → purchase → entitlement),
 * and analytics is a no-op sink until a write key is configured.
 */

const AUTH_KEY = 'wnb.auth.user';
const SUBSCRIPTION_KEY = 'wnb.subscription.status';

export class LocalAuthService implements AuthService {
  /** No backend, so no real sign-in is on offer — only the device identity. */
  availableMethods(): SignInMethod[] {
    return [];
  }

  async currentUser(): Promise<AuthUser | null> {
    // Persisted JSON is untrusted input: a partial write or an older app
    // version can leave something unparseable here, and throwing would take the
    // whole boot sequence down. Treat anything unreadable as "no user".
    const raw = await AsyncStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<AuthUser> | null;
      if (!parsed || typeof parsed.id !== 'string') return null;
      return { ...parsed, id: parsed.id, isAnonymous: parsed.isAnonymous !== false };
    } catch {
      return null;
    }
  }

  async signInAnonymously(): Promise<AuthUser> {
    const existing = await this.currentUser();
    if (existing) return existing;
    const user: AuthUser = { id: createId('user'), isAnonymous: true };
    await AsyncStorage.setItem(AUTH_KEY, JSON.stringify(user));
    return user;
  }

  async signOut(): Promise<void> {
    await AsyncStorage.removeItem(AUTH_KEY);
  }
}

export const SUBSCRIPTION_PRODUCTS: SubscriptionProduct[] = [
  {
    id: 'wnb_pro_annual',
    title: 'Wait ’n Bite Pro',
    priceLabel: '$39.99',
    periodLabel: 'per year',
    badge: 'Best value · save 44%',
    trialLabel: '7-day free trial',
  },
  {
    id: 'wnb_pro_monthly',
    title: 'Wait ’n Bite Pro',
    priceLabel: '$5.99',
    periodLabel: 'per month',
  },
];

/**
 * Local billing stand-in. Purchases resolve immediately and persist on device,
 * which is what makes the paywall demonstrable; swap in the store SDK for real
 * receipts without touching the calling code.
 */
export class LocalSubscriptionService implements SubscriptionService {
  async getStatus(): Promise<SubscriptionStatus> {
    const raw = await AsyncStorage.getItem(SUBSCRIPTION_KEY);
    if (!raw) return { entitlement: 'free' };
    try {
      const parsed = JSON.parse(raw) as Partial<SubscriptionStatus> | null;
      // Only ever grant Pro on an explicit, well-formed value — never by
      // coercing whatever happens to be in storage.
      return parsed?.entitlement === 'pro'
        ? { ...parsed, entitlement: 'pro' }
        : { entitlement: 'free' };
    } catch {
      return { entitlement: 'free' };
    }
  }

  async getProducts(): Promise<SubscriptionProduct[]> {
    return SUBSCRIPTION_PRODUCTS;
  }

  async purchase(productId: string): Promise<SubscriptionStatus> {
    const renews = new Date();
    if (productId === 'wnb_pro_annual') renews.setFullYear(renews.getFullYear() + 1);
    else renews.setMonth(renews.getMonth() + 1);

    const status: SubscriptionStatus = {
      entitlement: 'pro',
      productId,
      renewsOn: renews.toISOString(),
      inTrial: productId === 'wnb_pro_annual',
    };
    await AsyncStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(status));
    return status;
  }

  async restore(): Promise<SubscriptionStatus> {
    return this.getStatus();
  }

  /** Development affordance used by Settings → "Reset to free". */
  async downgrade(): Promise<SubscriptionStatus> {
    await AsyncStorage.removeItem(SUBSCRIPTION_KEY);
    return { entitlement: 'free' };
  }
}

export class ConsoleAnalyticsService implements AnalyticsService {
  constructor(private readonly enabled = __DEV__) {}

  track(event: string, properties?: Record<string, unknown>): void {
    if (this.enabled) console.log(`[analytics] ${event}`, properties ?? {});
  }

  identify(userId: string, traits?: Record<string, unknown>): void {
    if (this.enabled) console.log(`[analytics] identify ${userId}`, traits ?? {});
  }

  screen(name: string): void {
    if (this.enabled) console.log(`[analytics] screen ${name}`);
  }
}

/** Batching HTTP sink matching the Segment-style `/track` contract. */
export class HttpAnalyticsService implements AnalyticsService {
  private queue: Record<string, unknown>[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private userId: string | null = null;

  constructor(
    private readonly endpoint: string,
    private readonly writeKey: string,
    private readonly flushMs = 5000,
  ) {}

  private enqueue(payload: Record<string, unknown>): void {
    this.queue.push({ ...payload, userId: this.userId, timestamp: new Date().toISOString() });
    if (!this.timer) this.timer = setTimeout(() => void this.flush(), this.flushMs);
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.queue.length === 0) return;
    const batch = this.queue;
    this.queue = [];
    try {
      await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.writeKey}` },
        body: JSON.stringify({ batch }),
      });
    } catch {
      // Analytics must never break the app; drop the batch and move on.
    }
  }

  track(event: string, properties?: Record<string, unknown>): void {
    this.enqueue({ type: 'track', event, properties });
  }

  identify(userId: string, traits?: Record<string, unknown>): void {
    this.userId = userId;
    this.enqueue({ type: 'identify', traits });
  }

  screen(name: string): void {
    this.enqueue({ type: 'screen', name });
  }
}
