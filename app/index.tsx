import { Redirect } from 'expo-router';
import React from 'react';

import { useHydrated, useIsOnboarded } from '../src/state/hooks';

/** Entry point: straight to the dashboard, or into onboarding for new users. */
export default function Index() {
  const hydrated = useHydrated();
  const onboarded = useIsOnboarded();

  if (!hydrated) return null;
  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
