import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, View } from 'react-native';

import { formatClockTime } from '../domain/date';
import { formatKcal } from '../domain/units';
import { MEAL_SLOTS, mealKcal, type Meal } from '../domain/types';
import { useTheme } from '../theme';
import { AppText, IconCircle, Row } from './ui';

const SOURCE_ICON: Record<Meal['source'], keyof typeof Ionicons.glyphMap> = {
  photo: 'camera',
  voice: 'mic',
  barcode: 'barcode',
  text: 'chatbubble-ellipses',
  manual: 'create',
  database: 'search',
};

/** A single logged meal on the daily timeline. Tap to correct anything in it. */
export function MealRow({ meal, onPress }: { meal: Meal; onPress?: () => void }) {
  const theme = useTheme();
  const slot = MEAL_SLOTS.find((s) => s.key === meal.slot);
  const kcal = mealKcal(meal);
  const names = meal.items.map((i) => i.name).join(', ');

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row style={{ paddingVertical: theme.spacing.sm }} gap={theme.spacing.sm}>
        {meal.photoUri ? (
          <Image
            source={{ uri: meal.photoUri }}
            style={{ width: 44, height: 44, borderRadius: theme.radius.md }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <IconCircle
            name={(slot?.icon as keyof typeof Ionicons.glyphMap) ?? 'restaurant-outline'}
            tone="neutral"
            size={44}
          />
        )}

        <View style={{ flex: 1, minWidth: 0 }}>
          <Row gap={6}>
            {/* The name shrinks so the source icon and time stay put — a long
                meal name shouldn't reflow the whole row onto two lines. */}
            <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1 }}>
              {meal.name ?? slot?.label ?? 'Meal'}
            </AppText>
            <Ionicons name={SOURCE_ICON[meal.source]} size={11} color={theme.colors.textTertiary} />
            <AppText variant="caption" tone="tertiary" numberOfLines={1}>
              {formatClockTime(meal.loggedAt)}
            </AppText>
          </Row>
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
            {names || 'No items'}
          </AppText>
        </View>

        <View style={{ alignItems: 'flex-end' }}>
          <AppText variant="callout" numeric>
            {formatKcal(kcal)}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            cal
          </AppText>
        </View>
      </Row>
    </Pressable>
  );
}
