import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { ModalHeader } from '../../src/components/ModalHeader';
import { ProLockCard } from '../../src/components/ProLock';
import { Screen } from '../../src/components/Screen';
import { AppText, Button, Card, Chip, Divider, Row } from '../../src/components/ui';
import { describeDeficitDays, mealVerdictCopy, progressCostCopy } from '../../src/domain/copy';
import { describeDayDelta, formatLongDateWithYear } from '../../src/domain/date';
import { mealKcalRange } from '../../src/domain/types';
import { formatKcal, formatSmallWeight, formatWeight } from '../../src/domain/units';
import { maybeNotifyDrift, maybeNotifyNearBudget } from '../../src/features/notificationPlanner';
import { eatCandidate, setCandidate } from '../../src/state/actions';
import { useIsPro } from '../../src/state/entitlements';
import {
  useCandidate,
  useDailyTarget,
  useMealImpact,
  useProfile,
  useProgressCost,
} from '../../src/state/hooks';
import { useTheme } from '../../src/theme';
import { toneColor, toneSoftColor } from '../../src/theme/tokens';

/**
 * Before-I-Eat mode.
 *
 * The whole point of the app lives on this screen: the meal is *not* logged,
 * and the user is shown what happens if they eat it — first to today's budget,
 * then, more importantly, to their goal date. Both futures are on screen at
 * once so the decision is a comparison rather than a guess.
 */
export default function Verdict() {
  const theme = useTheme();
  const router = useRouter();
  const candidate = useCandidate();
  const target = useDailyTarget();
  const impact = useMealImpact(candidate);
  const isPro = useIsPro();
  const profile = useProfile();
  const cost = useProgressCost(impact?.overBy ?? 0);

  if (!candidate || !impact) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ModalHeader title="No meal to check" />
        <View style={{ padding: theme.spacing.lg }}>
          <Button title="Start over" onPress={() => router.replace('/afford')} />
        </View>
      </View>
    );
  }

  const copy = mealVerdictCopy(impact, target);
  const accent = toneColor(theme.colors, copy.tone);
  const range = mealKcalRange(candidate);
  const hasRange = range.high - range.low > 30;

  const unit = profile?.weightUnit ?? 'lb';
  const costCopy =
    cost && profile
      ? progressCostCopy(
          cost,
          formatSmallWeight(cost.lb, unit),
          formatWeight(profile.goalWeightLb, unit, 0),
        )
      : null;

  const beforeDay = impact.before.goalDay;
  const afterDay = impact.after.goalDay;
  const shift = impact.goalDayShiftDays;

  const eatIt = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    eatCandidate();
    void maybeNotifyNearBudget(impact.todayTotalAfter, target);
    void maybeNotifyDrift(impact.after);
    router.dismissAll();
    router.replace('/(tabs)');
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader
        title="If you eat this"
        subtitle="Still not logged — this is a preview"
        showBack
        right={
          <Chip
            label={`${formatKcal(impact.mealKcal)} CAL`}
            tone={copy.tone}
          />
        }
      />

      <Screen bottomInset={190}>
        {/* The headline answer. */}
        <Card
          style={{
            backgroundColor: toneSoftColor(theme.colors, copy.tone),
            borderColor: accent,
            borderWidth: 1,
          }}
          elevation="none"
        >
          <Chip label={copy.label} tone={copy.tone} />
          <AppText variant="headline" style={{ marginTop: theme.spacing.sm, color: accent }}>
            {copy.headline}
          </AppText>

          {/* Pounds, above the fold. "486 calories" is abstract; "0.14 lb of
              progress" is the number that actually informs the decision. */}
          {cost ? (
            <Row
              gap={theme.spacing.sm}
              style={{
                marginTop: theme.spacing.md,
                paddingTop: theme.spacing.sm,
                borderTopWidth: 1,
                borderTopColor: `${accent}55`,
              }}
            >
              <AppText variant="title" numeric style={{ color: accent }}>
                ≈ {formatSmallWeight(cost.lb, unit)}
              </AppText>
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                of progress —{' '}
                {cost.deficitDays === null
                  ? 'the loss you planned for today'
                  : describeDeficitDays(cost.deficitDays)}
              </AppText>
            </Row>
          ) : null}

          {copy.detail ? (
            <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.sm }}>
              {copy.detail}
            </AppText>
          ) : null}
        </Card>

        {/* Today's arithmetic, shown plainly. */}
        <Card style={{ marginTop: theme.spacing.md }}>
          <AppText variant="overline" tone="tertiary">
            TODAY
          </AppText>
          <View style={{ marginTop: theme.spacing.xs }}>
            <LineItem
              label="This meal"
              value={formatKcal(impact.mealKcal)}
              hint={hasRange ? `likely ${formatKcal(range.low)}–${formatKcal(range.high)}` : undefined}
            />
            <LineItem label="Already eaten" value={formatKcal(impact.before.consumedTodayKcal)} />
            <Divider style={{ marginVertical: theme.spacing.xs }} />
            <LineItem label="Today’s total" value={formatKcal(impact.todayTotalAfter)} strong />
            <LineItem label="Daily target" value={formatKcal(target)} />
            <LineItem
              label={impact.overBy > 0 ? 'Over target' : 'Still available'}
              value={formatKcal(Math.abs(impact.overBy))}
              tone={impact.overBy > 0 ? 'over' : 'good'}
              strong
            />
          </View>
        </Card>

        {/* The part that matters more than today. */}
        {isPro ? (
          <Card style={{ marginTop: theme.spacing.md }}>
            <AppText variant="overline" tone="tertiary">
              YOUR GOAL DATE
            </AppText>

            <Row style={{ marginTop: theme.spacing.md, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <AppText variant="overline" tone="tertiary">
                  BEFORE THIS MEAL
                </AppText>
                <AppText variant="headline" numeric style={{ marginTop: 4 }}>
                  {beforeDay ? formatLongDateWithYear(beforeDay, impact.before.today) : '—'}
                </AppText>
              </View>

              <Ionicons
                name="arrow-forward"
                size={18}
                color={shift && shift > 0 ? theme.colors.over : theme.colors.textTertiary}
                style={{ marginHorizontal: theme.spacing.sm }}
              />

              <View style={{ flex: 1 }}>
                <AppText variant="overline" tone="tertiary">
                  AFTER THIS MEAL
                </AppText>
                <AppText
                  variant="headline"
                  numeric
                  style={{
                    marginTop: 4,
                    color: shift && shift > 0 ? theme.colors.over : theme.colors.good,
                  }}
                >
                  {afterDay ? formatLongDateWithYear(afterDay, impact.after.today) : '—'}
                </AppText>
              </View>
            </Row>

            <View
              style={{
                marginTop: theme.spacing.md,
                padding: theme.spacing.sm,
                borderRadius: theme.radius.md,
                backgroundColor: theme.colors.bgSunken,
              }}
            >
              <AppText variant="caption" tone="secondary">
                {shift === null
                  ? 'Keep logging and we’ll project a date for you.'
                  : shift === 0
                    ? 'This meal doesn’t move your projected date. Single meals rarely do — patterns do.'
                    : `About ${describeDayDelta(shift)} ${shift > 0 ? 'later' : 'earlier'}, based on your rolling intake.`}
              </AppText>
              {/* The distinction that keeps the pounds figure honest. */}
              {costCopy ? (
                <AppText variant="caption" tone="tertiary" style={{ marginTop: theme.spacing.xs }}>
                  {costCopy.detail}
                </AppText>
              ) : null}
            </View>
          </Card>
        ) : (
          <View style={{ marginTop: theme.spacing.md }}>
            <ProLockCard feature="affordAnalysis" />
          </View>
        )}
      </Screen>

      {/* The three choices, exactly as the decision presents itself. */}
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
        <Button title="Eat it anyway" size="lg" onPress={eatIt} />
        <Row gap={theme.spacing.xs}>
          <Button
            title="Adjust the meal"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.push('/afford/adjust')}
          />
          <Button
            title="Lighter option"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => router.push('/afford/adjust?mode=lighter')}
          />
        </Row>
        <Button
          title="Skip it for now"
          variant="ghost"
          size="sm"
          onPress={() => {
            setCandidate(null);
            router.dismissAll();
            router.replace('/(tabs)');
          }}
        />
      </View>
    </View>
  );
}

function LineItem({
  label,
  value,
  hint,
  tone,
  strong,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'good' | 'caution' | 'over';
  strong?: boolean;
}) {
  const theme = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 5 }}>
      <View>
        <AppText variant={strong ? 'callout' : 'body'} tone={strong ? 'default' : 'secondary'}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="caption" tone="tertiary" numeric>
            {hint}
          </AppText>
        ) : null}
      </View>
      <AppText variant={strong ? 'headline' : 'body'} tone={tone} numeric>
        {value}
      </AppText>
    </Row>
  );
}
