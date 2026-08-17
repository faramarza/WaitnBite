import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { FoodSearch } from '../../src/components/FoodSearch';
import { ModalHeader } from '../../src/components/ModalHeader';
import { Screen } from '../../src/components/Screen';
import { addCandidateItem, updateMeal } from '../../src/state/actions';
import { getState } from '../../src/state/store';
import { useTheme } from '../../src/theme';

/**
 * Add an item to something that already exists — the meal under consideration,
 * or a meal already on the timeline. `target` is either `candidate` or
 * `meal:<id>`.
 */
export default function SearchAndAdd() {
  const theme = useTheme();
  const router = useRouter();
  const { target } = useLocalSearchParams<{ target?: string }>();

  const isMeal = target?.startsWith('meal:');
  const mealId = isMeal ? target!.slice('meal:'.length) : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ModalHeader title="Add an item" showBack />
      <Screen>
        <FoodSearch
          autoFocus
          onSelect={(item) => {
            if (mealId) {
              const meal = getState().meals.find((m) => m.id === mealId);
              if (meal) updateMeal(mealId, { items: [...meal.items, item] });
            } else {
              addCandidateItem(item);
            }
            router.back();
          }}
        />
        <View style={{ height: theme.spacing.xxl }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
