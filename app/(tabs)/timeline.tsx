import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MealRow } from '../../src/components/MealRow';
import { Screen } from '../../src/components/Screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ProgressBar,
  Row,
} from '../../src/components/ui';
import { budgetLabel, budgetTone } from '../../src/domain/budget';
import { addDays, daysBetween, formatRelativeDay, formatWeekday, todayKey } from '../../src/domain/date';
import { MEAL_SLOTS, mealKcal, type MealSlot } from '../../src/domain/types';
import { formatKcal } from '../../src/domain/units';
import { useDailyTarget, useMealsForDay } from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

/**
 * The daily timeline.
 *
 * Everything eaten, grouped the way people think about a day, with the running
 * total and status at the bottom. Any entry is one tap from being corrected —
 * an estimate you can't fix is worse than no estimate.
 */
export default function Timeline() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const today = todayKey();
  const [dayKey, setDayKey] = useState(today);
  const meals = useMealsForDay(dayKey);
  const target = useDailyTarget();

  const total = meals.reduce((sum, meal) => sum + mealKcal(meal), 0);
  const remaining = target - total;
  const tone = budgetTone(total, target);
  const isFuture = daysBetween(today, dayKey) >= 0 && dayKey > today;

  const bySlot = MEAL_SLOTS.map((slot) => ({
    slot,
    meals: meals.filter((meal) => meal.slot === slot.key),
  })).filter((group) => group.meals.length > 0);

  return (
    <Screen bottomInset={12} style={{ paddingTop: insets.top }}>
      <Row style={{ justifyContent: 'space-between', paddingTop: theme.spacing.sm }}>
        <View>
          <AppText variant="overline" tone="tertiary">
            {formatWeekday(dayKey).toUpperCase()}
          </AppText>
          <AppText variant="title" style={{ marginTop: 2 }}>
            {formatRelativeDay(dayKey, today)}
          </AppText>
        </View>
        <Row gap={theme.spacing.xs}>
          <DayNavButton icon="chevron-back" onPress={() => setDayKey(addDays(dayKey, -1))} />
          <DayNavButton
            icon="chevron-forward"
            disabled={dayKey >= today}
            onPress={() => setDayKey(addDays(dayKey, 1))}
          />
        </Row>
      </Row>

      {bySlot.length === 0 ? (
        <Card style={{ marginTop: theme.spacing.md }}>
          <EmptyState
            icon="calendar-outline"
            title={isFuture ? 'Nothing here yet' : 'No entries for this day'}
            message="Meals you log show up here, grouped by when you ate them."
            action={
              dayKey === today ? (
                <Button
                  title="Add food"
                  icon="add"
                  size="sm"
                  fullWidth={false}
                  onPress={() => router.push('/log/manual')}
                />
              ) : undefined
            }
          />
        </Card>
      ) : (
        <View style={{ marginTop: theme.spacing.md, gap: theme.spacing.md }}>
          {bySlot.map((group) => (
            <SlotSection
              key={group.slot.key}
              slot={group.slot.key}
              label={group.slot.label}
              meals={group.meals}
              onPressMeal={(id) => router.push(`/meal/${id}`)}
            />
          ))}
        </View>
      )}

      {/* Day summary */}
      <Card style={{ marginTop: theme.spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <AppText variant="overline" tone="tertiary">
            DAY SUMMARY
          </AppText>
          <Chip label={budgetLabel(total, target)} tone={tone} />
        </Row>

        <ProgressBar
          progress={target > 0 ? total / target : 0}
          tone={tone}
          style={{ marginVertical: theme.spacing.md }}
        />

        <SummaryLine label="Total" value={formatKcal(total)} strong />
        <SummaryLine label="Target" value={formatKcal(target)} />
        <SummaryLine
          label={remaining >= 0 ? 'Remaining' : 'Above target'}
          value={formatKcal(Math.abs(remaining))}
          tone={remaining >= 0 ? undefined : 'over'}
          strong
        />
      </Card>

      {dayKey === today ? (
        <Button
          title="Add food"
          variant="secondary"
          icon="add"
          style={{ marginTop: theme.spacing.md }}
          onPress={() => router.push('/log/manual')}
        />
      ) : null}
    </Screen>
  );
}

function SlotSection({
  slot,
  label,
  meals,
  onPressMeal,
}: {
  slot: MealSlot;
  label: string;
  meals: ReturnType<typeof useMealsForDay>;
  onPressMeal: (id: string) => void;
}) {
  const theme = useTheme();
  const total = meals.reduce((sum, meal) => sum + mealKcal(meal), 0);

  return (
    <View>
      <Row style={{ justifyContent: 'space-between', marginBottom: theme.spacing.xs }}>
        <AppText variant="overline" tone="tertiary">
          {label.toUpperCase()}
        </AppText>
        <AppText variant="caption" tone="secondary" numeric>
          {formatKcal(total)} cal
        </AppText>
      </Row>
      <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
        {meals.map((meal, index) => (
          <View key={meal.id}>
            {index > 0 ? <Divider /> : null}
            <MealRow meal={meal} onPress={() => onPressMeal(meal.id)} />
          </View>
        ))}
      </Card>
    </View>
  );
}

function SummaryLine({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: 'over' | 'good';
  strong?: boolean;
}) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
      <AppText variant={strong ? 'callout' : 'body'} tone={strong ? 'default' : 'secondary'}>
        {label}
      </AppText>
      <AppText variant={strong ? 'headline' : 'body'} tone={tone} numeric>
        {value}
      </AppText>
    </Row>
  );
}

function DayNavButton({
  icon,
  onPress,
  disabled,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={icon === 'chevron-back' ? 'Previous day' : 'Next day'}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.bgSunken,
        opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={18} color={theme.colors.text} />
    </Pressable>
  );
}
