import { Stack } from 'expo-router';
import React, { createContext, useContext, useMemo, useState } from 'react';

import { addDays, todayKey, type DayKey } from '../../src/domain/date';
import type { ActivityLevel, Sex } from '../../src/domain/types';
import type { HeightUnit, WeightUnit } from '../../src/domain/units';
import { useTheme } from '../../src/theme';

/**
 * Onboarding draft.
 *
 * Answers are collected across a few steps and only become a Profile once the
 * user accepts a plan, so nothing half-finished ends up in the store.
 */
export interface Draft {
  age: number | null;
  sex: Sex | null;
  heightCm: number | null;
  currentWeightLb: number | null;
  goalWeightLb: number | null;
  desiredGoalDate: DayKey;
  activity: ActivityLevel | null;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
}

const initialDraft: Draft = {
  age: null,
  sex: null,
  heightCm: null,
  currentWeightLb: null,
  goalWeightLb: null,
  desiredGoalDate: addDays(todayKey(), 90),
  activity: null,
  weightUnit: 'lb',
  heightUnit: 'in',
};

interface DraftContextValue {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
}

const DraftContext = createContext<DraftContextValue | null>(null);

export function useDraft(): DraftContextValue {
  const value = useContext(DraftContext);
  if (!value) throw new Error('useDraft must be used inside the onboarding layout');
  return value;
}

export default function OnboardingLayout() {
  const theme = useTheme();
  const [draft, setDraft] = useState<Draft>(initialDraft);

  const value = useMemo<DraftContextValue>(
    () => ({ draft, update: (patch) => setDraft((current) => ({ ...current, ...patch })) }),
    [draft],
  );

  return (
    <DraftContext.Provider value={value}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg },
          animation: 'slide_from_right',
          gestureEnabled: true,
        }}
      />
    </DraftContext.Provider>
  );
}
