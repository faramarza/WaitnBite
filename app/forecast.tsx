import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { View } from 'react-native';

import { ModalHeader } from '../src/components/ModalHeader';
import { Screen } from '../src/components/Screen';
import { WeightChart } from '../src/components/WeightChart';
import { AppText, Card, Chip, Divider, Row, SectionHeader } from '../src/components/ui';
import { forecastStatusCopy } from '../src/domain/copy';
import { describeDayDelta, formatLongDateWithYear, formatShortDate, todayKey } from '../src/domain/date';
import { recentDailyTotals } from '../src/domain/intake';
import { formatKcal, formatWeight } from '../src/domain/units';
import { buildTrendSeries } from '../src/domain/weightTrend';
import { useDailyTarget, useForecast, useMeals, useProfile, useWeights } from '../src/state/hooks';
import { useTheme } from '../src/theme';
import { toneColor, toneSoftColor } from '../src/theme/tokens';

/**
 * Forecast detail.
 *
 * Shows the working behind the projection: the trend line it starts from, the
 * rolling intake it assumes, and how far that has drifted from the plan. The
 * point is that the number on the dashboard is explainable, not magic.
 */
export default function ForecastDetail() {
  const theme = useTheme();
  const profile = useProfile();
  const forecast = useForecast();
  const weights = useWeights();
  const meals = useMeals();
  const target = useDailyTarget();
  const today = todayKey();

  const series = useMemo(() => buildTrendSeries(weights, today), [weights, today]);
  const recent = useMemo(() => recentDailyTotals(meals, 14, today), [meals, today]);
  // Draw the projection through the goal (plus a little breathing room) rather
  // than stopping at an arbitrary horizon.
  const projection = useMemo(
    () => forecast?.series.slice(1, (forecast.daysToGoal ?? 180) + 14) ?? [],
    [forecast],
  );

  if (!profile || !forecast) return null;

  const unit = profile.weightUnit;
  const copy = forecastStatusCopy(forecast, formatWeight(profile.goalWeightLb, unit, 0));
  const accent = toneColor(theme.colors, copy.tone);
  const maxRecent = Math.max(target, ...recent.map((d) => d.kcal ?? 0));

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Your forecast" subtitle="How the projection is built" showBack />

      <Screen>
        <Card
          style={{ backgroundColor: toneSoftColor(theme.colors, copy.tone), borderColor: accent, borderWidth: 1 }}
          elevation="none"
        >
          <Chip label={copy.label} tone={copy.tone} />
          <AppText variant="headline" style={{ marginTop: theme.spacing.sm, color: accent }}>
            {copy.headline}
          </AppText>
          {copy.detail ? (
            <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
              {copy.detail}
            </AppText>
          ) : null}
        </Card>

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="PROJECTED PATH" />
          <Card>
            <WeightChart
              history={series}
              projection={projection}
              goalWeightLb={profile.goalWeightLb}
              unit={unit}
              height={200}
            />
          </Card>
        </View>

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="THE NUMBERS BEHIND IT" />
          <Card>
            <DetailLine
              label="Trend weight today"
              value={formatWeight(forecast.weight.trendWeightLb, unit, 1)}
              hint="Smoothed from your weigh-ins, not the last reading"
            />
            <Divider />
            <DetailLine
              label="Assumed daily intake"
              value={`${formatKcal(forecast.expectedDailyKcal)} cal`}
              hint={
                forecast.intake.loggedDays === 0
                  ? 'Your plan target — no completed days logged yet'
                  : `Your ${formatKcal(target)} target, adjusted by your last ${forecast.intake.loggedDays} logged ${
                      forecast.intake.loggedDays === 1 ? 'day' : 'days'
                    }`
              }
            />
            <Divider />
            <DetailLine
              label="Recent average"
              value={
                forecast.intake.averageKcal === null
                  ? 'Not enough data'
                  : `${formatKcal(forecast.intake.averageKcal)} cal`
              }
              hint="Weighted toward the last few days"
            />
            <Divider />
            <DetailLine
              label="Projected weekly change"
              value={`${forecast.projectedWeeklyChangeLb <= 0 ? '−' : '+'}${Math.abs(
                forecast.projectedWeeklyChangeLb,
              ).toFixed(1)} lb`}
              hint="Slows as you get lighter — that's expected"
            />
            <Divider />
            <DetailLine
              label="Plan goal date"
              value={forecast.planGoalDay ? formatLongDateWithYear(forecast.planGoalDay, today) : '—'}
              hint="If every day landed exactly on target"
            />
            <Divider />
            <DetailLine
              label="Current projection"
              value={forecast.goalDay ? formatLongDateWithYear(forecast.goalDay, today) : 'Not at this pace'}
              hint={
                forecast.driftDays === null
                  ? undefined
                  : forecast.driftDays === 0
                    ? 'Right on plan'
                    : `${describeDayDelta(forecast.driftDays)} ${forecast.driftDays > 0 ? 'later' : 'earlier'} than plan`
              }
              tone={copy.tone}
            />
          </Card>
        </View>

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="LAST 14 DAYS" />
          <Card>
            <Row style={{ height: 110, alignItems: 'flex-end', gap: 5 }}>
              {recent.map((day) => {
                const height = day.kcal === null ? 4 : Math.max(6, (day.kcal / maxRecent) * 100);
                const over = (day.kcal ?? 0) > target;
                return (
                  <View key={day.dayKey} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                    <View
                      style={{
                        width: '100%',
                        height,
                        borderRadius: 4,
                        backgroundColor:
                          day.kcal === null
                            ? theme.colors.track
                            : over
                              ? theme.colors.caution
                              : theme.colors.good,
                      }}
                    />
                  </View>
                );
              })}
            </Row>
            <Row style={{ justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
              <AppText variant="caption" tone="tertiary">
                {formatShortDate(recent[0].dayKey)}
              </AppText>
              <AppText variant="caption" tone="tertiary" numeric>
                target {formatKcal(target)}
              </AppText>
              <AppText variant="caption" tone="tertiary">
                {formatShortDate(recent[recent.length - 1].dayKey)}
              </AppText>
            </Row>
          </Card>
        </View>

        <Row gap={theme.spacing.xs} style={{ marginTop: theme.spacing.lg, alignItems: 'flex-start' }}>
          <Ionicons name="information-circle-outline" size={15} color={theme.colors.textTertiary} style={{ marginTop: 2 }} />
          <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
            Projections simulate each day forward, lowering your energy needs as your weight drops and
            allowing for a small metabolic adaptation. They're estimates from population averages —
            your real weigh-ins are what keep them honest.
          </AppText>
        </Row>
      </Screen>
    </View>
  );
}

function DetailLine({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'good' | 'caution' | 'over';
}) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 10, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <AppText variant="body" tone="secondary">
          {label}
        </AppText>
        {hint ? (
          <AppText variant="caption" tone="tertiary" style={{ marginTop: 1 }}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <AppText variant="callout" numeric tone={tone}>
        {value}
      </AppText>
    </Row>
  );
}
