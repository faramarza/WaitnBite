import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { FoodItemRow } from '../../src/components/FoodItemRow';
import { FoodSearch } from '../../src/components/FoodSearch';
import { ModalHeader } from '../../src/components/ModalHeader';
import { Screen } from '../../src/components/Screen';
import {
  AppText,
  Button,
  Card,
  Divider,
  Row,
  SectionHeader,
  SegmentedControl,
} from '../../src/components/ui';
import { MEAL_SLOTS, type FoodItem, type MealSlot } from '../../src/domain/types';
import { formatKcal } from '../../src/domain/units';
import { maybeNotifyNearBudget } from '../../src/features/notificationPlanner';
import { createCandidate, logMeal, suggestSlot } from '../../src/state/actions';
import { useConsumedToday, useDailyTarget } from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

/**
 * Manual logging — free for everyone.
 *
 * Two ways out, and both are offered every time: log it straight away, or run
 * it through the "before I eat" check first. Even the hand-built path keeps the
 * product's core question one tap away.
 */
export default function ManualLog() {
  const theme = useTheme();
  const router = useRouter();

  const [slot, setSlot] = useState<MealSlot>(suggestSlot());
  const [items, setItems] = useState<FoodItem[]>([]);
  const target = useDailyTarget();
  const consumed = useConsumedToday();

  const total = items.reduce((sum, item) => sum + item.kcal * item.quantity, 0);

  const logIt = () => {
    if (items.length === 0) return;
    logMeal({ slot, items, source: 'manual' });
    void maybeNotifyNearBudget(consumed + total, target);
    router.back();
  };

  const checkFirst = () => {
    if (items.length === 0) return;
    createCandidate({ items, slot, source: 'manual', confidence: 'high' });
    router.replace('/afford/verdict');
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ModalHeader title="Add food" subtitle="Search, then log it or check it first" />

      <Screen bottomInset={items.length > 0 ? 150 : 20}>
        <SegmentedControl<MealSlot>
          options={MEAL_SLOTS.map((s) => ({ value: s.key, label: s.label }))}
          value={slot}
          onChange={setSlot}
        />

        {items.length > 0 ? (
          <View style={{ marginTop: theme.spacing.lg }}>
            <SectionHeader title="THIS MEAL" />
            <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
              {items.map((item, index) => (
                <View key={item.id}>
                  {index > 0 ? <Divider /> : null}
                  <FoodItemRow
                    item={item}
                    onChangeQuantity={(quantity) =>
                      setItems((current) =>
                        current.map((i) => (i.id === item.id ? { ...i, quantity } : i)),
                      )
                    }
                    onRemove={() => setItems((current) => current.filter((i) => i.id !== item.id))}
                  />
                </View>
              ))}
              <Divider />
              <Row style={{ justifyContent: 'space-between', paddingVertical: theme.spacing.sm }}>
                <AppText variant="callout">Total</AppText>
                <AppText variant="headline" numeric>
                  {formatKcal(total)} cal
                </AppText>
              </Row>
            </Card>
          </View>
        ) : null}

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="SEARCH FOODS" />
          <FoodSearch onSelect={(item) => setItems((current) => [...current, item])} />
        </View>
      </Screen>

      {items.length > 0 ? (
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: theme.spacing.lg,
            paddingTop: theme.spacing.sm,
            gap: theme.spacing.xs,
            backgroundColor: theme.colors.bg,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <Button title="Can I afford this?" size="lg" variant="primary" onPress={checkFirst} />
          <Button title={`Just log it (${formatKcal(total)} cal)`} variant="ghost" onPress={logIt} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
