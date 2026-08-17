import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProLockCard } from '../../src/components/ProLock';
import { Screen } from '../../src/components/Screen';
import { WeightChart } from '../../src/components/WeightChart';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ListRow,
  Row,
  SectionHeader,
} from '../../src/components/ui';
import { formatLongDateWithYear, formatRelativeDay, todayKey } from '../../src/domain/date';
import { formatWeight, formatWeightDelta } from '../../src/domain/units';
import { buildTrendSeries, dedupeByDay } from '../../src/domain/weightTrend';
import { useIsPro } from '../../src/state/entitlements';
import { useForecast, useProfile, useWeights } from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

/**
 * Weight tracking.
 *
 * Readings feed the trend line, and the trend line feeds the forecast. The
 * chart is deliberately calm: the y-axis is padded and the raw dots sit behind
 * the smoothed line, so a heavy-salt Tuesday doesn't read as a setback.
 */
export default function WeightScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const profile = useProfile();
  const weights = useWeights();
  const forecast = useForecast();
  const isPro = useIsPro();
  const today = todayKey();

  const series = useMemo(() => buildTrendSeries(weights, today), [weights, today]);
  const entries = useMemo(() => dedupeByDay(weights).reverse(), [weights]);

  if (!profile || !forecast) return null;

  const unit = profile.weightUnit;
  const summary = forecast.weight;

  // Show the projection through the goal date, with a little room after it.
  const projection = isPro
    ? forecast.series.slice(1, (forecast.daysToGoal ?? 180) + 14)
    : undefined;

  return (
    <Screen bottomInset={12} style={{ paddingTop: insets.top }}>
      <Row style={{ justifyContent: 'space-between', paddingTop: theme.spacing.sm }}>
        <View>
          <AppText variant="overline" tone="tertiary">
            WEIGHT
          </AppText>
          <AppText variant="title" style={{ marginTop: 2 }} numeric>
            {formatWeight(summary.trendWeightLb, unit, 1)}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            trend weight · smoothed
          </AppText>
        </View>
        <Button
          title="Log weigh-in"
          size="sm"
          fullWidth={false}
          icon="add"
          onPress={() => router.push('/weigh-in')}
        />
      </Row>

      {entries.length <= 1 ? (
        <Card style={{ marginTop: theme.spacing.md }}>
          <EmptyState
            icon="scale-outline"
            title="One reading so far"
            message="Weigh in every few days. Wait ’n Bite uses the trend — not any single reading — to sharpen your projection."
            action={
              <Button
                title="Log a weigh-in"
                size="sm"
                fullWidth={false}
                onPress={() => router.push('/weigh-in')}
              />
            }
          />
        </Card>
      ) : (
        <Card style={{ marginTop: theme.spacing.md }}>
          <WeightChart
            history={series}
            projection={projection}
            goalWeightLb={profile.goalWeightLb}
            unit={unit}
          />
          {isPro ? (
            <Row gap={theme.spacing.sm} style={{ marginTop: theme.spacing.xs }}>
              <Chip label="TREND" tone="accent" />
              <AppText variant="caption" tone="tertiary">
                Dashed line is the projection at your current pace.
              </AppText>
            </Row>
          ) : null}
        </Card>
      )}

      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="PROGRESS" />
        <Card>
          <StatLine label="Starting weight" value={formatWeight(summary.startWeightLb, unit, 1)} />
          <Divider />
          <StatLine label="Current (trend)" value={formatWeight(summary.trendWeightLb, unit, 1)} />
          <Divider />
          <StatLine label="Goal weight" value={formatWeight(profile.goalWeightLb, unit, 1)} />
          <Divider />
          <StatLine
            label="Total change"
            value={formatWeightDelta(summary.totalChangeLb, unit, 1)}
            tone={summary.totalChangeLb <= 0 ? 'good' : undefined}
          />
          <Divider />
          <StatLine
            label="Average weekly change"
            value={
              summary.weeklyChangeLb === null
                ? 'Needs a week of data'
                : formatWeightDelta(summary.weeklyChangeLb, unit, 1)
            }
          />
          <Divider />
          <StatLine
            label="Projected goal date"
            value={
              isPro
                ? forecast.goalDay
                  ? formatLongDateWithYear(forecast.goalDay, today)
                  : 'Not at this pace'
                : 'Pro'
            }
            tone={isPro ? 'accent' : undefined}
          />
        </Card>
      </View>

      {!isPro ? (
        <View style={{ marginTop: theme.spacing.md }}>
          <ProLockCard feature="advancedTrends" compact />
        </View>
      ) : null}

      {entries.length > 0 ? (
        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="HISTORY" />
          <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
            {entries.slice(0, 20).map((entry, index) => (
              <View key={entry.id}>
                {index > 0 ? <Divider /> : null}
                <ListRow
                  title={formatWeight(entry.weightLb, unit, 1)}
                  subtitle={formatRelativeDay(entry.dayKey, today)}
                />
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

function StatLine({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'good' | 'accent';
}) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 11 }} gap={12}>
      <AppText variant="body" tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
      <AppText
        variant="callout"
        numeric
        tone={tone === 'accent' ? 'accent' : tone}
        numberOfLines={1}
      >
        {value}
      </AppText>
    </Row>
  );
}
