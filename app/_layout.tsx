import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { services } from '../src/services';
import { RevenueCatSubscriptionService } from '../src/services/purchases';
import { startSyncController } from '../src/features/syncController';
import { setEntitlement, setUser } from '../src/state/actions';
import { useHydrated, useSettings } from '../src/state/hooks';
import { store } from '../src/state/store';
import { ThemeProvider, useTheme } from '../src/theme';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const theme = useTheme();
  const hydrated = useHydrated();

  useEffect(() => {
    if (hydrated) void SplashScreen.hideAsync();
  }, [hydrated]);

  if (!hydrated) {
    return <View style={{ flex: 1, backgroundColor: theme.colors.bg }} />;
  }

  return (
    <>
      <StatusBar style={theme.colors.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="afford" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="paywall" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="weigh-in" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="log" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="meal/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="goal" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="account" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="forecast" />
      </Stack>
    </>
  );
}

/** Reads the appearance preference once state is available. */
function ThemedApp() {
  const settings = useSettings();
  const forced = settings.appearance === 'system' ? undefined : settings.appearance;
  return (
    <ThemeProvider forceScheme={forced}>
      <RootNavigator />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => {
    let cancelled = false;

    let stopSync: (() => void) | undefined;
    let stopAuthListener: (() => void) | undefined;

    /**
     * Boot.
     *
     * Every step after hydration talks to something that can fail — storage,
     * an auth backend, a billing SDK, the network. None of them may prevent the
     * app from starting: the local experience works with all of them down, so
     * each is attempted independently and a failure is logged, not thrown.
     */
    async function bootstrap() {
      await store.hydrate();
      if (cancelled) return;

      const { auth, subscriptions, analytics, sync } = services();

      // Falls back to a device identity when nobody has signed in — the app is
      // fully usable without an account.
      try {
        const user = await auth.signInAnonymously();
        if (cancelled) return;
        setUser(user);
        analytics.identify(user.id, { anonymous: user.isAnonymous });

        // Tying purchases to the account is what lets Pro follow the person.
        if (!user.isAnonymous && subscriptions instanceof RevenueCatSubscriptionService) {
          await subscriptions.identify(user.id);
        }
      } catch (error) {
        if (__DEV__) console.warn('[boot] sign-in unavailable', error);
      }

      // Billing is the source of truth for entitlement; state only mirrors it.
      // If the store is unreachable we stay on the last known entitlement
      // rather than revoking Pro from someone who paid.
      try {
        const status = await subscriptions.getStatus();
        if (!cancelled) setEntitlement(status.entitlement);
      } catch (error) {
        if (__DEV__) console.warn('[boot] entitlement check failed', error);
      }

      if (cancelled) return;

      try {
        if (await sync.isAvailable()) stopSync = startSyncController();

        stopAuthListener = auth.onAuthChange?.((next) => {
          setUser(next);
          // Signing in or out changes whose data we're syncing; restart cleanly.
          stopSync?.();
          stopSync = next && !next.isAnonymous ? startSyncController() : undefined;
        });
      } catch (error) {
        if (__DEV__) console.warn('[boot] sync unavailable', error);
      }
    }

    void bootstrap().catch((error: unknown) => {
      // Last line of defence: hydration itself failing must still show the app.
      if (__DEV__) console.warn('[boot] failed', error);
    });
    return () => {
      cancelled = true;
      stopSync?.();
      stopAuthListener?.();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemedApp />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
