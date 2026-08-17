import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { OfflineBarcodeService, OpenFoodFactsBarcodeService } from './barcode';
import {
  ConsoleAnalyticsService,
  HttpAnalyticsService,
  LocalAuthService,
  LocalSubscriptionService,
} from './account';
import { ExpoNotificationService, NoopNotificationService } from './notifications';
import { HttpNutritionService, LocalNutritionService } from './nutrition';
import { HttpSpeechService, StubSpeechService } from './speech';
import { HttpVisionService, OnDeviceStubVisionService } from './vision';
import type {
  AnalyticsService,
  AuthService,
  BarcodeService,
  NotificationService,
  NutritionService,
  SpeechService,
  SubscriptionService,
  VisionService,
} from './types';

export * from './types';

/**
 * Service registry.
 *
 * One place decides which implementation each capability uses. Endpoints come
 * from `app.json → expo.extra.waitnbite` (or EAS env vars), so a build can be
 * pointed at real vendors without code changes; anything left unset falls back
 * to the bundled offline implementation and the UI flags it as a demo estimate.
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
}

interface RemoteConfig {
  nutritionApiBaseUrl?: string | null;
  nutritionApiKey?: string | null;
  visionApiBaseUrl?: string | null;
  visionApiKey?: string | null;
  barcodeApiBaseUrl?: string | null;
  speechApiBaseUrl?: string | null;
  speechApiKey?: string | null;
  analyticsEndpoint?: string | null;
  analyticsWriteKey?: string | null;
}

function readConfig(): RemoteConfig {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  return (extra.waitnbite ?? {}) as RemoteConfig;
}

const config = readConfig();

/** True when a capability is backed by a real provider rather than the demo stub. */
export const serviceProvenance = {
  vision: Boolean(config.visionApiBaseUrl),
  nutrition: Boolean(config.nutritionApiBaseUrl),
  barcode: true, // Open Food Facts needs no key.
  speech: Boolean(config.speechApiBaseUrl),
};

function build(): Services {
  const nutrition = config.nutritionApiBaseUrl
    ? new HttpNutritionService(config.nutritionApiBaseUrl, config.nutritionApiKey ?? undefined)
    : new LocalNutritionService();

  const vision = config.visionApiBaseUrl
    ? new HttpVisionService(config.visionApiBaseUrl, config.visionApiKey ?? undefined)
    : new OnDeviceStubVisionService();

  const barcode = config.barcodeApiBaseUrl
    ? new OpenFoodFactsBarcodeService(config.barcodeApiBaseUrl)
    : Platform.OS === 'web'
      ? new OfflineBarcodeService()
      : new OpenFoodFactsBarcodeService();

  const speech = config.speechApiBaseUrl
    ? new HttpSpeechService(config.speechApiBaseUrl, config.speechApiKey ?? undefined)
    : new StubSpeechService();

  const analytics =
    config.analyticsEndpoint && config.analyticsWriteKey
      ? new HttpAnalyticsService(config.analyticsEndpoint, config.analyticsWriteKey)
      : new ConsoleAnalyticsService();

  const notifications =
    Platform.OS === 'web' ? new NoopNotificationService() : new ExpoNotificationService();

  return {
    nutrition,
    vision,
    barcode,
    speech,
    auth: new LocalAuthService(),
    subscriptions: new LocalSubscriptionService(),
    analytics,
    notifications,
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
