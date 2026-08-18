import { Platform } from 'react-native';

import { OfflineBarcodeService, OpenFoodFactsBarcodeService } from './barcode';
import { hasSetting, setting } from './config';
import {
  ConsoleAnalyticsService,
  HttpAnalyticsService,
  LocalAuthService,
  LocalSubscriptionService,
} from './account';
import { SupabaseAuthService } from './auth';
import { ExpoNotificationService, NoopNotificationService } from './notifications';
import { HttpNutritionService, LocalNutritionService } from './nutrition';
import { RevenueCatSubscriptionService } from './purchases';
import { HttpSpeechService, StubSpeechService } from './speech';
import { isSupabaseConfigured } from './supabase';
import { NoopSyncService, SupabaseSyncService } from './sync';
import { HttpVisionService, OnDeviceStubVisionService } from './vision';
import type {
  AnalyticsService,
  AuthService,
  BarcodeService,
  NotificationService,
  NutritionService,
  SpeechService,
  SubscriptionService,
  SyncService,
  VisionService,
} from './types';

export * from './types';

/**
 * Service registry.
 *
 * One place decides which implementation each capability uses. Endpoints and
 * keys come from `app.json → expo.extra.waitnbite` (or EAS env vars), so a build
 * can be pointed at real vendors without code changes; anything left unset falls
 * back to the bundled offline implementation and the UI flags it as a demo.
 *
 * Nothing here is required for the app to run. With zero configuration you get
 * a fully working local app; each key you add lights up one capability.
 */

export interface Services {
  nutrition: NutritionService;
  vision: VisionService;
  barcode: BarcodeService;
  speech: SpeechService;
  auth: AuthService;
  subscriptions: SubscriptionService;
  analytics: AnalyticsService;
  notifications: NotificationService;
  sync: SyncService;
}

const revenueCatKey = () =>
  Platform.OS === 'ios' ? setting('revenueCatIosKey') : setting('revenueCatAndroidKey');

/** True when a capability is backed by a real provider rather than a demo stub. */
export const serviceProvenance = {
  vision: hasSetting('visionApiBaseUrl'),
  nutrition: hasSetting('nutritionApiBaseUrl'),
  barcode: true, // Open Food Facts needs no key.
  speech: hasSetting('speechApiBaseUrl'),
  accounts: isSupabaseConfigured(),
  purchases: Boolean(revenueCatKey()),
};

function build(): Services {
  const nutritionApiBaseUrl = setting('nutritionApiBaseUrl');
  const nutrition = nutritionApiBaseUrl
    ? new HttpNutritionService(nutritionApiBaseUrl, setting('nutritionApiKey'))
    : new LocalNutritionService();

  // Accounts come first: vision and sync both need a token from it.
  const auth: AuthService = isSupabaseConfigured()
    ? new SupabaseAuthService()
    : new LocalAuthService();

  const token = () => auth.accessToken?.() ?? Promise.resolve(null);

  // The proxy holds the model key; the app only ever sends the user's token.
  const visionApiBaseUrl = setting('visionApiBaseUrl');
  const vision = visionApiBaseUrl
    ? new HttpVisionService(visionApiBaseUrl, token)
    : new OnDeviceStubVisionService();

  const barcodeApiBaseUrl = setting('barcodeApiBaseUrl');
  const barcode = barcodeApiBaseUrl
    ? new OpenFoodFactsBarcodeService(barcodeApiBaseUrl)
    : Platform.OS === 'web'
      ? new OfflineBarcodeService()
      : new OpenFoodFactsBarcodeService();

  const speechApiBaseUrl = setting('speechApiBaseUrl');
  const speech = speechApiBaseUrl
    ? new HttpSpeechService(speechApiBaseUrl, token)
    : new StubSpeechService();

  const analyticsEndpoint = setting('analyticsEndpoint');
  const analyticsWriteKey = setting('analyticsWriteKey');
  const analytics =
    analyticsEndpoint && analyticsWriteKey
      ? new HttpAnalyticsService(analyticsEndpoint, analyticsWriteKey)
      : new ConsoleAnalyticsService();

  const notifications =
    Platform.OS === 'web' ? new NoopNotificationService() : new ExpoNotificationService();

  const subscriptions: SubscriptionService = serviceProvenance.purchases
    ? new RevenueCatSubscriptionService({
        ios: setting('revenueCatIosKey'),
        android: setting('revenueCatAndroidKey'),
      })
    : new LocalSubscriptionService();

  const sync: SyncService = isSupabaseConfigured()
    ? new SupabaseSyncService(auth)
    : new NoopSyncService();

  return {
    nutrition,
    vision,
    barcode,
    speech,
    auth,
    subscriptions,
    analytics,
    notifications,
    sync,
  };
}

let registry: Services = build();

export function services(): Services {
  return registry;
}

/** Test/bootstrap seam for overriding individual services. */
export function configureServices(overrides: Partial<Services>): void {
  registry = { ...registry, ...overrides };
}
