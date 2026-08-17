import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { formatLongDateWithYear } from '../domain/date';
import { forecastStatusCopy } from '../domain/copy';
import type { Forecast } from '../domain/forecast';
import { formatWeight, type WeightUnit } from '../domain/units';
import { useTheme } from '../theme';
import { toneColor, toneSoftColor } from '../theme/tokens';
import { AppText, Card, Chip, Row } from './ui';

/**
 * "Am I still on track?" — the third question the home screen has to answer at
 * a glance. Projected weight and projected goal date sit side by side, with one
 * plain-language line explaining what moved and why.
 */
export function ForecastCard({
  forecast,
  goalWeightLb,
  unit,
  locked,
  onPress,
}: {
  forecast: Forecast;
  goalWeightLb: number;
  unit: WeightUnit;
  locked?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const router = useRouter();

  const goalLabel = formatWeight(goalWeightLb, unit, 0);
  const copy = forecastStatusCopy(forecast, goalLabel);
  const accent = toneColor(theme.colors, copy.tone);

  const handlePress = onPress ?? (() => router.push(locked ? '/paywall' : '/forecast'));

  return (
    <Pressable onPress={handlePress} accessibilityRole="button">
      {({ pressed }) => (
        <Card style={{ opacity: pressed ? 0.9 : 1 }} elevation="sm">
          <Row style={{ justifyContent: 'space-between' }}>
            <Chip label={copy.label} tone={copy.tone} />
            <Row gap={4}>
              <AppText variant="caption" tone="tertiary">
                {locked ? 'Preview' : 'Details'}
              </AppText>
              <Ionicons name="chevron-forward" size={14} color={theme.colors.textTertiary} />
            </Row>
          </Row>

          <Row style={{ marginTop: theme.spacing.md, alignItems: 'stretch' }}>
            <View style={{ flex: 1 }}>
              <AppText variant="overline" tone="tertiary">
                PROJECTED WEIGHT
              </AppText>
              <AppText variant="title" numeric style={{ marginTop: 4 }}>
                {formatWeight(forecast.projectedWeightIn30Lb, unit, 1)}
              </AppText>
              <AppText variant="caption" tone="tertiary">
                in 30 days
              </AppText>
            </View>

            <View
              style={{
                width: 1,
                backgroundColor: theme.colors.border,
                marginHorizontal: theme.spacing.md,
              }}
            />

            <View style={{ flex: 1 }}>
              <AppText variant="overline" tone="tertiary">
                PROJECTED GOAL DATE
              </AppText>
              <AppText variant="title" numeric style={{ marginTop: 4, color: accent }}>
                {forecast.goalDay ? formatLongDateWithYear(forecast.goalDay, forecast.today) : '—'}
              </AppText>
              <AppText variant="caption" tone="tertiary">
                {goalLabel}
              </AppText>
            </View>
          </Row>

          <View
            style={{
              marginTop: theme.spacing.md,
              padding: theme.spacing.sm,
              borderRadius: theme.radius.md,
              backgroundColor: toneSoftColor(theme.colors, copy.tone),
            }}
          >
            <AppText variant="callout" style={{ color: accent }}>
              {copy.headline}
            </AppText>
            {copy.detail ? (
              <AppText variant="caption" tone="secondary" style={{ marginTop: 4 }}>
                {copy.detail}
              </AppText>
            ) : null}
          </View>
        </Card>
      )}
    </Pressable>
  );
}
