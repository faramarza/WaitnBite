import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL, type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

import { SUBSCRIPTION_PRODUCTS } from './account';
import type { SubscriptionProduct, SubscriptionService, SubscriptionStatus } from './types';

/**
 * Real subscriptions, via RevenueCat.
 *
 * This replaces the local flag that used to stand in for Pro. Three things
 * change materially:
 *
 *  - Receipts are validated by RevenueCat against Apple/Google, so entitlement
 *    can't be granted by editing a value on the device.
 *  - Restore actually restores — the purchase belongs to the store account, not
 *    to this installation, so reinstalling or switching phones keeps Pro.
 *  - Logging in ties the purchase to the app's user id, so entitlement follows
 *    the person across devices once they have an account.
 *
 * RevenueCat needs a native build; it does nothing in Expo Go or on web, which
 * is why `configure` is guarded and the local implementation stays the fallback.
 */

/** The entitlement identifier configured in the RevenueCat dashboard. */
export const PRO_ENTITLEMENT = 'pro';

export class RevenueCatSubscriptionService implements SubscriptionService {
  private configured = false;

  constructor(
    private readonly apiKeys: { ios?: string | null; android?: string | null },
  ) {}

  private async ensureConfigured(): Promise<boolean> {
    if (this.configured) return true;
    if (Platform.OS === 'web') return false;

    const apiKey = Platform.OS === 'ios' ? this.apiKeys.ios : this.apiKeys.android;
    if (!apiKey) return false;

    try {
      if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.WARN);
      await Purchases.configure({ apiKey });
      this.configured = true;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Ties purchases to the app's account so Pro follows the person, not the
   * handset. Called after sign-in; safe to call repeatedly.
   */
  async identify(userId: string): Promise<void> {
    if (!(await this.ensureConfigured())) return;
    try {
      await Purchases.logIn(userId);
    } catch {
      // A failed identify costs cross-device entitlement, not this session's.
    }
  }

  async signOut(): Promise<void> {
    if (!this.configured) return;
    try {
      await Purchases.logOut();
    } catch {
      // Nothing actionable — the next login re-associates.
    }
  }

  async getStatus(): Promise<SubscriptionStatus> {
    if (!(await this.ensureConfigured())) return { entitlement: 'free' };
    try {
      return toStatus(await Purchases.getCustomerInfo());
    } catch {
      return { entitlement: 'free' };
    }
  }

  async getProducts(): Promise<SubscriptionProduct[]> {
    if (!(await this.ensureConfigured())) return SUBSCRIPTION_PRODUCTS;

    try {
      const offerings = await Purchases.getOfferings();
      const packages = offerings.current?.availablePackages ?? [];
      if (packages.length === 0) return SUBSCRIPTION_PRODUCTS;
      return packages.map(toProduct);
    } catch {
      // Show the catalogue rather than an empty paywall if the store is slow.
      return SUBSCRIPTION_PRODUCTS;
    }
  }

  async purchase(productId: string): Promise<SubscriptionStatus> {
    if (!(await this.ensureConfigured())) throw new Error('Purchases are unavailable');

    const offerings = await Purchases.getOfferings();
    const target = (offerings.current?.availablePackages ?? []).find(
      (pkg) => pkg.identifier === productId || pkg.product.identifier === productId,
    );
    if (!target) throw new Error('That plan is not available right now');

    const { customerInfo } = await Purchases.purchasePackage(target);
    return toStatus(customerInfo);
  }

  async restore(): Promise<SubscriptionStatus> {
    if (!(await this.ensureConfigured())) return { entitlement: 'free' };
    return toStatus(await Purchases.restorePurchases());
  }
}

function toStatus(info: CustomerInfo): SubscriptionStatus {
  const active = info.entitlements.active[PRO_ENTITLEMENT];
  if (!active) return { entitlement: 'free' };

  return {
    entitlement: 'pro',
    productId: active.productIdentifier,
    renewsOn: active.expirationDate ?? undefined,
    inTrial: active.periodType === 'TRIAL',
  };
}

function toProduct(pkg: PurchasesPackage): SubscriptionProduct {
  const isAnnual = pkg.packageType === 'ANNUAL';
  return {
    id: pkg.identifier,
    title: 'Wait ’n Bite Pro',
    priceLabel: pkg.product.priceString,
    periodLabel: isAnnual ? 'per year' : 'per month',
    badge: isAnnual ? 'Best value' : undefined,
    trialLabel: pkg.product.introPrice ? `${pkg.product.introPrice.periodNumberOfUnits}-day free trial` : undefined,
  };
}
