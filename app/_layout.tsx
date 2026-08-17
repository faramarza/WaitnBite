import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { services } from '../src/services';
import { setEntitlement } from '../src/state/actions';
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

    async function bootstrap() {
      await store.hydrate();
      if (cancelled) return;

      const { auth, subscriptions, analytics } = services();
      const user = await auth.signInAnonymously();
      analytics.identify(user.id);

      // Billing is the source of truth for entitlement; state only mirrors it.
      const status = await subscriptions.getStatus();
      if (!cancelled) setEntitlement(status.entitlement);
    }

    void bootstrap();
    return () => {
      cancelled = true;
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
