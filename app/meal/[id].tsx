import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';

import { FoodItemRow } from '../../src/components/FoodItemRow';
import { ModalHeader } from '../../src/components/ModalHeader';
import { NumberField, TextField } from '../../src/components/fields';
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
import { formatClockTime, formatRelativeDay } from '../../src/domain/date';
import { MEAL_SLOTS, mealKcal, type FoodItem, type MealSlot } from '../../src/domain/types';
import { formatKcal } from '../../src/domain/units';
import { deleteMeal, removeMealItem, updateMeal, updateMealItem } from '../../src/state/actions';
import { useMeals } from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

/**
 * Correct a logged meal.
 *
 * Estimates are only trustworthy if they're correctable after the fact, so
 * everything here is editable — portion, calories, name, slot — and edits
 * immediately flow back into the day's total and the forecast.
 */
export default function MealDetail() {
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const meals = useMeals();
  const [editing, setEditing] = useState<FoodItem | null>(null);

  const meal = meals.find((m) => m.id === id);

  if (!meal) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ModalHeader title="Meal not found" />
        <View style={{ padding: theme.spacing.lg }}>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const total = mealKcal(meal);

  const confirmDelete = () => {
    Alert.alert('Delete this meal?', 'It will be removed from your day and your forecast.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteMeal(meal.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader
        title={meal.name ?? MEAL_SLOTS.find((s) => s.key === meal.slot)?.label ?? 'Meal'}
        subtitle={`${formatRelativeDay(meal.dayKey)} · ${formatClockTime(meal.loggedAt)}`}
      />

      <Screen>
        {meal.photoUri ? (
          <Image
            source={{ uri: meal.photoUri }}
            style={{ width: '100%', height: 170, borderRadius: theme.radius.lg, marginBottom: theme.spacing.md }}
            contentFit="cover"
          />
        ) : null}

        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          {meal.items.map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <Divider /> : null}
              <FoodItemRow
                item={item}
                onChangeQuantity={(quantity) => updateMealItem(meal.id, item.id, { quantity })}
                onRemove={() => removeMealItem(meal.id, item.id)}
                onEdit={() => setEditing(item)}
              />
            </View>
          ))}
          <Divider />
          <Row style={{ justifyContent: 'space-between', paddingVertical: theme.spacing.sm }}>
            <AppText variant="callout">Meal total</AppText>
            <AppText variant="headline" numeric>
              {formatKcal(total)} cal
            </AppText>
          </Row>
        </Card>

        <Button
          title="Add an item"
          variant="secondary"
          size="sm"
          icon="add"
          style={{ marginTop: theme.spacing.md }}
          onPress={() => router.push(`/log/search?target=meal:${meal.id}`)}
        />

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="MEAL" />
          <SegmentedControl<MealSlot>
            options={MEAL_SLOTS.map((s) => ({ value: s.key, label: s.label }))}
            value={meal.slot}
            onChange={(slot) => updateMeal(meal.id, { slot })}
          />
        </View>

        <Button
          title="Delete meal"
          variant="danger"
          style={{ marginTop: theme.spacing.xl }}
          onPress={confirmDelete}
        />
      </Screen>

      <Modal visible={editing !== null} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <Pressable style={{ flex: 1, backgroundColor: theme.colors.overlay }} onPress={() => setEditing(null)} />
        <EditSheet
          item={editing}
          onCancel={() => setEditing(null)}
          onSave={(patch) => {
            if (editing) updateMealItem(meal.id, editing.id, patch);
            setEditing(null);
          }}
        />
      </Modal>
    </View>
  );
}

function EditSheet({
  item,
  onCancel,
  onSave,
}: {
  item: FoodItem | null;
  onCancel: () => void;
  onSave: (patch: Partial<FoodItem>) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(item?.name ?? '');
  const [kcal, setKcal] = useState<number | null>(item ? Math.round(item.kcal) : null);

  React.useEffect(() => {
    if (item) {
      setName(item.name);
      setKcal(Math.round(item.kcal));
    }
  }, [item]);

  return (
    <View
      style={{
        backgroundColor: theme.colors.bgElevated,
        borderTopLeftRadius: theme.radius.xl,
        borderTopRightRadius: theme.radius.xl,
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xxl,
        gap: theme.spacing.md,
      }}
    >
      <AppText variant="headline">Correct this item</AppText>
      <TextField value={name} onChange={setName} placeholder="Food name" />
      <NumberField value={kcal} onChange={setKcal} suffix="cal" step={10} min={0} max={5000} />
      <Row gap={theme.spacing.sm}>
        <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onCancel} />
        <Button
          title="Save"
          style={{ flex: 1 }}
          onPress={() =>
            onSave({
              name: name.trim() || item?.name,
              kcal: kcal ?? item?.kcal ?? 0,
              kcalLow: undefined,
              kcalHigh: undefined,
              confidence: 'high',
            })
          }
        />
      </Row>
    </View>
  );
}
