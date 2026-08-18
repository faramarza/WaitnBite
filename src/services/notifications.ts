import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { NotificationService, ScheduledNotification } from './types';

/**
 * Local notifications.
 *
 * Wait 'n Bite's nudges are informational: how much budget is left, how the
 * projection has moved, how the week is going. Nothing here shames the user and
 * nothing fires more than once per category per day.
 *
 * Remote push slots in behind the same interface — register the Expo push token
 * (or APNs/FCM directly) and have the server send the same payload shapes.
 */

// Registering the handler is a module-level side effect, so it runs the moment
// anything imports this file — including on web and under test, where the
// native module may be absent. A throw here would take down app startup before
// any screen rendered, so it fails quietly instead.
if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
        // Deprecated alias kept for older OS versions still reading it.
        shouldShowAlert: true,
      }),
    });
  } catch (error) {
    if (__DEV__) console.warn('[notifications] handler unavailable', error);
  }
}

/** Stable ids let us replace a scheduled nudge instead of stacking duplicates. */
const IDENTIFIER_PREFIX = 'wnb:';

export class ExpoNotificationService implements NotificationService {
  private scheduled = new Map<string, string>();

  async requestPermission(): Promise<boolean> {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('reminders', {
        name: 'Daily check-ins',
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: undefined,
        vibrationPattern: [0, 120],
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const request = await Notifications.requestPermissionsAsync();
    return request.granted;
  }

  async hasPermission(): Promise<boolean> {
    const status = await Notifications.getPermissionsAsync();
    return status.granted;
  }

  async schedule(notification: ScheduledNotification): Promise<void> {
    await this.cancel(notification.id);
    const identifier = await Notifications.scheduleNotificationAsync({
      identifier: `${IDENTIFIER_PREFIX}${notification.id}`,
      content: {
        title: notification.title,
        body: notification.body,
        data: { kind: notification.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: notification.hour,
        minute: notification.minute,
        channelId: 'reminders',
      },
    });
    this.scheduled.set(notification.id, identifier);
  }

  async cancel(id: string): Promise<void> {
    const identifier = this.scheduled.get(id) ?? `${IDENTIFIER_PREFIX}${id}`;
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } catch {
      // Nothing scheduled under that id — nothing to undo.
    }
    this.scheduled.delete(id);
  }

  async cancelAll(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
    this.scheduled.clear();
  }

  async notifyNow(title: string, body: string): Promise<void> {
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null,
    });
  }
}

/** Used on web and in tests, where the native module is unavailable. */
export class NoopNotificationService implements NotificationService {
  async requestPermission(): Promise<boolean> {
    return false;
  }
  async hasPermission(): Promise<boolean> {
    return false;
  }
  async schedule(): Promise<void> {}
  async cancel(): Promise<void> {}
  async cancelAll(): Promise<void> {}
  async notifyNow(): Promise<void> {}
}
