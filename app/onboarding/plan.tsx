import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Chip, Divider, Row } from '../../src/components/ui';
import { describeDayDelta, daysBetween, formatLongDateWithYear, todayKey } from '../../src/domain/date';
import { simulate } from '../../src/domain/forecast';
import { completeOnboarding, previewPlan, type OnboardingDraft } from '../../src/state/actions';
import { formatKcal, formatWeight } from '../../src/domain/units';
import { useTheme } from '../../src/theme';
import { useDraft } from './_layout';

/**
 * The plan reveal.
 *
 * Two things are always on screen at once: what the user asked for, and what we
 * recommend. When the request would need an unsafe intake we say so plainly,
 * explain why, and show the achievable date instead — we never hand back the
 * dangerous number.
 */
export default function PlanReveal() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { draft } = useDraft();
  const today = todayKey();

  const complete = useMemo<OnboardingDraft | null>(() => {
    if (
      draft.age === null ||
      draft.sex === null ||
      draft.heightCm === null ||
      draft.currentWeightLb === null ||
      draft.goalWeightLb === null ||
      draft.activity === null
    ) {
      return null;
    }
    return {
      age: draft.age,
      sex: draft.sex,
      heightCm: draft.heightCm,
      currentWeightLb: draft.currentWeightLb,
      goalWeightLb: draft.goalWeightLb,
      desiredGoalDate: draft.desiredGoalDate,
      activity: draft.activity,
      weightUnit: draft.weightUnit,
      heightUnit: draft.heightUnit,
    };
  }, [draft]);

  const plan = useMemo(() => (complete ? previewPlan(complete, today) : null), [complete, today]);

  const projection = useMemo(() => {
    if (!complete || !plan) return null;
    return simulate({
      profile: {
        sex: complete.sex,
        heightCm: complete.heightCm,
        age: complete.age,
        activity: complete.activity,
      },
      startWeightLb: complete.currentWeightLb,
      goalWeightLb: complete.goalWeightLb,
      startDay: today,
      todayKcal: plan.recommended.dailyKcal,
      futureKcal: plan.recommended.dailyKcal,
    });
  }, [complete, plan, today]);

  if (!complete || !plan) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing.lg, paddingTop: insets.top + 40 }}>
        <AppText variant="title">Something's missing</AppText>
        <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
          Let's go back and finish those answers.
        </AppText>
        <Button title="Back to setup" style={{ marginTop: theme.spacing.lg }} onPress={() => router.back()} />
      </View>
    );
  }

  const unit = complete.weightUnit;
  const changeLb = complete.currentWeightLb - complete.goalWeightLb;
  const losing = changeLb > 0;
  const adjusted = plan.verdict === 'too-aggressive' || plan.verdict === 'invalid-date';

  const projectedDay = projection?.goalDay ?? null;
  const daysLate = projectedDay ? daysBetween(complete.desiredGoalDate, projectedDay) : null;

  const accept = () => {
    completeOnboarding(complete, today);
    router.replace('/(tabs)');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: insets.top + theme.spacing.lg,
          paddingBottom: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <AppText variant="overline" tone="accent">
            YOUR PLAN
          </AppText>
          <AppText variant="title" style={{ marginTop: 4 }}>
            {adjusted ? 'Here’s an honest version of that goal' : 'This looks achievable'}
          </AppText>
        </View>

        {/* What the user asked for — always kept visible. */}
        <Card elevation="none" style={{ backgroundColor: theme.colors.cardAlt }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="overline" tone="tertiary">
              WHAT YOU ASKED FOR
            </AppText>
            {adjusted ? <Chip label="TOO FAST" tone="over" /> : <Chip label="OK" tone="good" />}
          </Row>
          <AppText variant="headline" style={{ marginTop: theme.spacing.xs }}>
            {losing ? 'Lose' : 'Gain'} {Math.abs(changeLb).toFixed(0)} {unit === 'lb' ? 'lb' : 'lb'} by{' '}
            {formatLongDateWithYear(complete.desiredGoalDate, today)}
          </AppText>
          <AppText variant="caption" tone="tertiary" style={{ marginTop: 4 }} numeric>
            {plan.requested.weeklyRateLb.toFixed(1)} lb per week ·{' '}
            {plan.requested.impliedDailyKcal > 0
              ? `about ${formatKcal(plan.requested.impliedDailyKcal)} cal/day`
              : 'not physically reachable'}
          </AppText>
        </Card>

        {adjusted ? (
          <View style={{ gap: theme.spacing.xs }}>
            {plan.reasons.map((reason) => (
              <Row key={reason} gap={theme.spacing.xs} style={{ alignItems: 'flex-start' }}>
                <Ionicons
                  name="information-circle"
                  size={16}
                  color={theme.colors.caution}
                  style={{ marginTop: 2 }}
                />
                <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                  {reason}
                </AppText>
              </Row>
            ))}
          </View>
        ) : null}

        {/* What we recommend. */}
        <Card style={{ borderColor: theme.colors.accent, borderWidth: 1 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="overline" tone="accent">
              RECOMMENDED PROJECTION
            </AppText>
            <Chip label="SAFER PACE" tone="good" />
          </Row>

          <Row style={{ marginTop: theme.spacing.md, alignItems: 'flex-end' }} gap={theme.spacing.xs}>
            <AppText variant="hero" numeric>
              {formatKcal(plan.recommended.dailyKcal)}
            </AppText>
            <AppText variant="callout" tone="secondary" style={{ paddingBottom: 10 }}>
              cal / day
            </AppText>
          </Row>

          <AppText variant="caption" tone="tertiary" numeric>
            Maintenance is about {formatKcal(plan.limits.maintenanceKcal)} cal · that’s a{' '}
            {formatKcal(plan.recommended.dailyDeficitKcal)} daily deficit ·{' '}
            {Math.abs(plan.recommended.weeklyRateLb).toFixed(1)} lb per week
          </AppText>

          <Divider style={{ marginVertical: theme.spacing.md }} />

          <AppText variant="overline" tone="tertiary">
            ESTIMATED GOAL DATE
          </AppText>
          <AppText variant="display" tone="accent" style={{ marginTop: 2 }}>
            {projectedDay ? formatLongDateWithYear(projectedDay, today) : 'Not reachable at this pace'}
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ marginTop: 4 }}>
            {projectedDay
              ? `Reaching ${formatWeight(complete.goalWeightLb, unit, 0)}${
                  daysLate && daysLate > 0 ? ` — about ${describeDayDelta(daysLate)} after your date` : ''
                }.`
              : 'Try a smaller change or a longer runway.'}
          </AppText>
        </Card>

        <Row gap={theme.spacing.xs} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="shield-checkmark-outline" size={15} color={theme.colors.textTertiary} style={{ marginTop: 2 }} />
          <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
            Projections are estimates based on general population formulas and update as you log real
            weigh-ins. They aren’t medical advice — check with a clinician before a big change.
          </AppText>
        </Row>
      </ScrollView>

      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.sm,
          paddingBottom: insets.bottom + theme.spacing.md,
          gap: theme.spacing.xs,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.bg,
        }}
      >
        <Button title="Start with this plan" size="lg" onPress={accept} />
        <Button title="Adjust my goal" variant="ghost" onPress={() => router.back()} />
      </View>
    </View>
  );
}
