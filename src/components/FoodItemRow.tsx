import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { itemKcal, type FoodItem } from '../domain/types';
import { formatKcal } from '../domain/units';
import { useTheme } from '../theme';
import { AppText, Row } from './ui';

const CONFIDENCE_TONE = { high: 'good', medium: 'caution', low: 'over' } as const;

/**
 * Terse enough to sit on one line beside the portion, the stepper and the
 * calorie column. The coloured dot and the range under the calories carry the
 * rest of the meaning; the full phrasing lives on the meal-level chip.
 */
const SHORT_CONFIDENCE = {
  high: 'good estimate',
  medium: 'rough',
  low: 'uncertain',
} as const;

function shortConfidence(level: keyof typeof SHORT_CONFIDENCE): string {
  return SHORT_CONFIDENCE[level];
}

/**
 * An editable line in a detected or logged meal.
 *
 * Nothing the AI produces is treated as final: portion is adjustable inline,
 * the calorie figure is tappable, and the estimate band is shown next to it so
 * the uncertainty is visible rather than implied.
 */
export function FoodItemRow({
  item,
  onChangeQuantity,
  onRemove,
  onEdit,
  showRange = true,
}: {
  item: FoodItem;
  onChangeQuantity?: (quantity: number) => void;
  onRemove?: () => void;
  onEdit?: () => void;
  showRange?: boolean;
}) {
  const theme = useTheme();
  const kcal = itemKcal(item);

  const low = item.kcalLow !== undefined ? Math.round(item.kcalLow * item.quantity) : null;
  const high = item.kcalHigh !== undefined ? Math.round(item.kcalHigh * item.quantity) : null;
  const hasRange = showRange && low !== null && high !== null && high - low > 15;

  const step = (delta: number) => {
    if (!onChangeQuantity) return;
    const next = Math.round((item.quantity + delta) * 4) / 4;
    onChangeQuantity(Math.max(0.25, Math.min(12, next)));
  };

  return (
    <Row style={{ paddingVertical: theme.spacing.sm }} gap={theme.spacing.sm}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Pressable onPress={onEdit} disabled={!onEdit} accessibilityRole={onEdit ? 'button' : undefined}>
          <Row gap={6}>
            <AppText variant="callout" numberOfLines={1} style={{ flexShrink: 1 }}>
              {item.name}
            </AppText>
            {item.corrected ? (
              <Ionicons name="checkmark-circle" size={13} color={theme.colors.good} />
            ) : null}
          </Row>
          {/* One string rather than several: with a stepper and a calorie
              column competing for a narrow row, separate <Text>s truncate in
              the middle of the portion instead of at the end of the line. */}
          <Row gap={5} style={{ marginTop: 2 }}>
            {item.confidence ? (
              <View
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 2.5,
                  backgroundColor: theme.colors[CONFIDENCE_TONE[item.confidence]],
                }}
              />
            ) : null}
            <AppText variant="caption" tone="tertiary" numberOfLines={1} style={{ flex: 1 }}>
              {formatPortion(item)}
              {item.confidence ? ` · ${shortConfidence(item.confidence)}` : ''}
            </AppText>
          </Row>
        </Pressable>
      </View>

      {onChangeQuantity ? (
        <Row
          gap={2}
          style={{
            backgroundColor: theme.colors.bgSunken,
            borderRadius: theme.radius.pill,
            paddingHorizontal: 4,
            flexShrink: 0,
          }}
        >
          <StepButton icon="remove" onPress={() => step(-0.25)} />
          <AppText variant="caption" numeric style={{ minWidth: 30, textAlign: 'center' }}>
            {formatQuantity(item.quantity)}
          </AppText>
          <StepButton icon="add" onPress={() => step(0.25)} />
        </Row>
      ) : null}

      <Pressable onPress={onEdit} disabled={!onEdit} style={{ alignItems: 'flex-end', minWidth: 62 }}>
        <AppText variant="callout" numeric>
          {formatKcal(kcal)}
        </AppText>
        {hasRange ? (
          <AppText variant="caption" tone="tertiary" numeric style={{ fontSize: 11 }}>
            {formatKcal(low)}–{formatKcal(high)}
          </AppText>
        ) : (
          <AppText variant="caption" tone="tertiary" style={{ fontSize: 11 }}>
            cal
          </AppText>
        )}
      </Pressable>

      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name}`}
          hitSlop={8}
        >
          <Ionicons name="close-circle" size={19} color={theme.colors.textTertiary} />
        </Pressable>
      ) : null}
    </Row>
  );
}

function StepButton({ icon, onPress }: { icon: 'add' | 'remove'; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Increase portion' : 'Decrease portion'}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 26,
        height: 26,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.5 : 1,
      })}
    >
      <Ionicons name={icon} size={15} color={theme.colors.text} />
    </Pressable>
  );
}

export function formatQuantity(quantity: number): string {
  if (Math.abs(quantity - 0.25) < 0.01) return '¼';
  if (Math.abs(quantity - 0.5) < 0.01) return '½';
  if (Math.abs(quantity - 0.75) < 0.01) return '¾';
  if (Math.abs(quantity - Math.round(quantity)) < 0.01) return `${Math.round(quantity)}×`;
  return `${quantity.toFixed(2).replace(/0$/, '')}×`;
}

function formatPortion(item: FoodItem): string {
  if (!item.portionLabel) return item.grams ? `${Math.round(item.grams * item.quantity)} g` : 'portion';
  if (Math.abs(item.quantity - 1) < 0.01) return item.portionLabel;
  return `${formatQuantity(item.quantity)} ${item.portionLabel}`;
}
