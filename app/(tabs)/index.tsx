import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalorieRing } from '../../src/components/CalorieRing';
import { ForecastCard } from '../../src/components/ForecastCard';
import { MealRow } from '../../src/components/MealRow';
import { ProLockCard, ScanQuotaNote } from '../../src/components/ProLock';
import { Screen } from '../../src/components/Screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  IconCircle,
  ProBadge,
  Row,
  SectionHeader,
} from '../../src/components/ui';
import { budgetLabel, budgetTone } from '../../src/domain/budget';
import { budgetSummaryCopy } from '../../src/domain/copy';
import { formatRelativeDay, formatWeekday, todayKey } from '../../src/domain/date';
import { mealKcal } from '../../src/domain/types';
import { formatKcal } from '../../src/domain/units';
import { syncScheduledNotifications } from '../../src/features/notificationPlanner';
import { useFeature, useIsPro } from '../../src/state/entitlements';
import {
  useCandidate,
  useConsumedToday,
  useDailyTarget,
  useForecast,
  useMealsForDay,
  usePlan,
  useProfile,
} from '../../src/state/hooks';
import { getState } from '../../src/state/store';
import { useTheme } from '../../src/theme';

/**
 * The dashboard.
 *
 * It has to answer three questions before the user has finished reading it:
 *   1. How much can I eat today?      → the ring
 *   2. Can I afford this meal?        → the big button
 *   3. Am I still on track?           → the forecast card
 * Everything else is secondary and lives below the fold.
 */
export default function Dashboard() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const profile = useProfile();
  const target = useDailyTarget();
  const consumed = useConsumedToday();
  const forecast = useForecast();
  const candidate = useCandidate();
  const today = todayKey();
  const meals = useMealsForDay(today);
  const isPro = useIsPro();
  const affordAccess = useFeature('affordAnalysis');

  // Keep the daily reminders in step with the plan and today's numbers.
  useEffect(() => {
    void syncScheduledNotifications(getState(), forecast);
  }, [forecast, target]);

  if (!profile) return null;

  const tone = budgetTone(consumed, target);
  const remaining = target - consumed;
  const candidateKcal = candidate ? mealKcal(candidate) : 0;

  return (
    <Screen bottomInset={12} style={{ paddingTop: insets.top }}>
      <Row style={{ justifyContent: 'space-between', paddingTop: theme.spacing.sm }}>
        <View>
          <AppText variant="overline" tone="tertiary">
            {formatWeekday(today).toUpperCase()} · {formatRelativeDay(today)}
          </AppText>
          <AppText variant="title" style={{ marginTop: 2 }}>
            Wait ’n Bite
          </AppText>
        </View>
        <Row gap={theme.spacing.xs}>
          {isPro ? <ProBadge /> : null}
          <Pressable
            onPress={() => router.push('/weigh-in')}
            accessibilityRole="button"
            accessibilityLabel="Log weight"
          >
            <IconCircle name="scale-outline" tone="neutral" size={38} />
          </Pressable>
        </Row>
      </Row>

      {/* 1. How much can I eat today? */}
      <Card style={{ marginTop: theme.spacing.md, alignItems: 'center' }} elevation="md">
        <CalorieRing
          budgetKcal={target}
          consumedKcal={consumed}
          previewKcal={candidateKcal}
          size={244}
        />

        <Row style={{ marginTop: theme.spacing.lg, alignSelf: 'stretch' }}>
          <Stat label="CONSUMED" value={formatKcal(consumed)} />
          <View style={{ width: 1, backgroundColor: theme.colors.border }} />
          <Stat
            label="REMAINING"
            value={remaining >= 0 ? formatKcal(remaining) : `−${formatKcal(Math.abs(remaining))}`}
            tone={tone}
          />
        </Row>

        <Divider style={{ marginVertical: theme.spacing.md, alignSelf: 'stretch' }} />

        <Row gap={theme.spacing.xs}>
          <Chip label={budgetLabel(consumed, target)} tone={tone} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            {budgetSummaryCopy(consumed, target)}
          </AppText>
        </Row>
      </Card>

      {/* 2. Can I afford this meal? */}
      <View style={{ marginTop: theme.spacing.md, gap: theme.spacing.xs }}>
        {candidate ? (
          <Pressable onPress={() => router.push('/afford/verdict')} accessibilityRole="button">
            <Card
              elevation="none"
              style={{ borderColor: theme.colors.accent, backgroundColor: theme.colors.accentSoft }}
            >
              <Row gap={theme.spacing.sm}>
                <IconCircle name="pause-circle" tone="accent" size={38} />
                <View style={{ flex: 1 }}>
                  <AppText variant="callout" tone="accent">
                    You’re still deciding on a meal
                  </AppText>
                  <AppText variant="caption" tone="secondary" numeric>
                    {candidate.name ?? 'Meal'} · about {formatKcal(candidateKcal)} cal — not logged yet
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.colors.accent} />
              </Row>
            </Card>
          </Pressable>
        ) : null}

        <Button
          title="CAN I AFFORD THIS MEAL?"
          size="lg"
          icon="camera"
          onPress={() => router.push(affordAccess.allowed ? '/afford' : '/paywall')}
        />
        <ScanQuotaNote feature="aiPhotoScan" />
      </View>

      {/* 3. Am I still on track? */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="YOUR GOAL" />
        {forecast ? (
          isPro ? (
            <ForecastCard
              forecast={forecast}
              goalWeightLb={profile.goalWeightLb}
              unit={profile.weightUnit}
            />
          ) : (
            <ProLockCard feature="goalForecasting">
              <PlanPreview />
            </ProLockCard>
          )
        ) : null}
      </View>

      {/* Today at a glance */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="TODAY" action="See timeline" onAction={() => router.push('/(tabs)/timeline')} />
        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          {meals.length === 0 ? (
            <EmptyState
              icon="restaurant-outline"
              title="Nothing logged yet"
              message="Photograph a meal, or add something by hand — Wait ’n Bite shows the impact before it counts."
              action={
                <Button
                  title="Add food"
                  variant="secondary"
                  size="sm"
                  fullWidth={false}
                  icon="add"
                  onPress={() => router.push('/log/manual')}
                />
              }
            />
          ) : (
            <>
              {meals.map((meal, index) => (
                <View key={meal.id}>
                  {index > 0 ? <Divider /> : null}
                  <MealRow meal={meal} onPress={() => router.push(`/meal/${meal.id}`)} />
                </View>
              ))}
              <Divider />
              <Row style={{ justifyContent: 'space-between', paddingVertical: theme.spacing.sm }}>
                <AppText variant="caption" tone="tertiary">
                  {meals.length} {meals.length === 1 ? 'entry' : 'entries'}
                </AppText>
                <Button
                  title="Add food"
                  variant="ghost"
                  size="sm"
                  fullWidth={false}
                  icon="add"
                  onPress={() => router.push('/log/manual')}
                />
              </Row>
            </>
          )}
        </Card>
      </View>
    </Screen>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'good' | 'caution' | 'over';
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <AppText variant="overline" tone="tertiary">
        {label}
      </AppText>
      <AppText variant="title" numeric tone={tone} style={{ marginTop: 2 }}>
        {value}
      </AppText>
    </View>
  );
}

/** Free tier still sees the plan they signed up for — just not the live forecast. */
function PlanPreview() {
  const theme = useTheme();
  const plan = usePlan();
  const profile = useProfile();
  if (!plan || !profile) return null;

  return (
    <View
      style={{
        padding: theme.spacing.sm,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.card,
        gap: 2,
      }}
    >
      <AppText variant="overline" tone="tertiary">
        YOUR PLAN
      </AppText>
      <AppText variant="callout" numeric>
        {formatKcal(plan.recommended.dailyKcal)} cal/day ·{' '}
        {Math.abs(plan.recommended.weeklyRateLb).toFixed(1)} lb per week
      </AppText>
      <AppText variant="caption" tone="tertiary">
        Pro turns this into a live projection that moves with what you actually eat.
      </AppText>
    </View>
  );
}
