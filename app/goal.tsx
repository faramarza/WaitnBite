import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { ModalHeader } from '../src/components/ModalHeader';
import { NumberField } from '../src/components/fields';
import { Screen } from '../src/components/Screen';
import { AppText, Button, Card, Chip, Divider, Row, SectionHeader } from '../src/components/ui';
import { addDays, formatLongDateWithYear, fromDayKey, toDayKey, todayKey } from '../src/domain/date';
import { simulate } from '../src/domain/forecast';
import { buildPlan } from '../src/domain/safety';
import { formatKcal, fromDisplayWeight, toDisplayWeight } from '../src/domain/units';
import { setDailyTarget, updateProfile } from '../src/state/actions';
import { useDailyTarget, useForecast, useProfile } from '../src/state/hooks';
import { useTheme } from '../src/theme';

/**
 * Edit the goal.
 *
 * Same rails as onboarding: a new goal weight or date is re-planned through
 * `buildPlan`, and if the request needs an unsafe intake we show the honest
 * projection instead of obeying it.
 */
export default function GoalEditor() {
  const theme = useTheme();
  const router = useRouter();
  const profile = useProfile();
  const forecast = useForecast();
  const currentTarget = useDailyTarget();
  const today = todayKey();

  const [goalWeightLb, setGoalWeightLb] = useState(profile?.goalWeightLb ?? 0);
  const [goalDate, setGoalDate] = useState(profile?.desiredGoalDate ?? addDays(today, 90));
  const [customTarget, setCustomTarget] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  const currentWeightLb = forecast?.weight.trendWeightLb ?? profile?.startWeightLb ?? 0;

  const plan = useMemo(() => {
    if (!profile) return null;
    return buildPlan({
      sex: profile.sex,
      age: profile.age,
      heightCm: profile.heightCm,
      currentWeightLb,
      goalWeightLb,
      desiredGoalDate: goalDate,
      activity: profile.activity,
      today,
    });
  }, [profile, currentWeightLb, goalWeightLb, goalDate, today]);

  const projection = useMemo(() => {
    if (!profile || !plan) return null;
    const dailyKcal = customTarget ?? plan.recommended.dailyKcal;
    return simulate({
      profile: {
        sex: profile.sex,
        heightCm: profile.heightCm,
        age: profile.age,
        activity: profile.activity,
      },
      startWeightLb: currentWeightLb,
      goalWeightLb,
      startDay: today,
      todayKcal: dailyKcal,
      futureKcal: dailyKcal,
    });
  }, [profile, plan, customTarget, currentWeightLb, goalWeightLb, today]);

  if (!profile || !plan) return null;

  const unit = profile.weightUnit;
  const adjusted = plan.verdict === 'too-aggressive' || plan.verdict === 'invalid-date';
  const belowFloor = customTarget !== null && customTarget < plan.limits.floorKcal;

  const save = () => {
    updateProfile({ goalWeightLb, desiredGoalDate: goalDate }, today);
    if (customTarget !== null) setDailyTarget(customTarget);
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Your goal" subtitle="Change it any time — we'll re-plan safely" />

      <Screen bottomInset={90}>
        <SectionHeader title="GOAL WEIGHT" />
        <NumberField
          value={Number(toDisplayWeight(goalWeightLb, unit).toFixed(1))}
          onChange={(value) => setGoalWeightLb(value === null ? goalWeightLb : fromDisplayWeight(value, unit))}
          suffix={unit}
          decimals={1}
          step={1}
          min={50}
          max={900}
        />

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="TARGET DATE" />
          <Pressable
            onPress={() => setShowPicker((v) => !v)}
            accessibilityRole="button"
            style={{
              padding: theme.spacing.md,
              borderRadius: theme.radius.lg,
              backgroundColor: theme.colors.card,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Row style={{ justifyContent: 'space-between' }}>
              <AppText variant="headline">{formatLongDateWithYear(goalDate, today)}</AppText>
              <Ionicons name="calendar-outline" size={20} color={theme.colors.textSecondary} />
            </Row>
          </Pressable>
          {showPicker ? (
            <DateTimePicker
              value={fromDayKey(goalDate)}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              minimumDate={fromDayKey(addDays(today, 1))}
              maximumDate={fromDayKey(addDays(today, 365 * 3))}
              onChange={(event, date) => {
                if (Platform.OS !== 'ios') setShowPicker(false);
                if (event.type === 'set' && date) setGoalDate(toDayKey(date));
              }}
            />
          ) : null}
        </View>

        <Card style={{ marginTop: theme.spacing.lg, borderColor: theme.colors.accent, borderWidth: 1 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="overline" tone="accent">
              RECOMMENDED PLAN
            </AppText>
            {adjusted ? <Chip label="DATE ADJUSTED" tone="caution" /> : <Chip label="ACHIEVABLE" tone="good" />}
          </Row>
          <Row style={{ marginTop: theme.spacing.sm, alignItems: 'flex-end' }} gap={6}>
            <AppText variant="display" numeric>
              {formatKcal(plan.recommended.dailyKcal)}
            </AppText>
            <AppText variant="callout" tone="secondary" style={{ paddingBottom: 6 }}>
              cal / day
            </AppText>
          </Row>
          <Divider style={{ marginVertical: theme.spacing.sm }} />
          <AppText variant="overline" tone="tertiary">
            ESTIMATED GOAL DATE
          </AppText>
          <AppText variant="headline" tone="accent">
            {projection?.goalDay
              ? formatLongDateWithYear(projection.goalDay, today)
              : 'Not reachable at this pace'}
          </AppText>
          {plan.reasons.map((reason) => (
            <AppText key={reason} variant="caption" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
              {reason}
            </AppText>
          ))}
        </Card>

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="DAILY CALORIE TARGET" />
          <NumberField
            value={customTarget ?? currentTarget}
            onChange={setCustomTarget}
            suffix="cal"
            step={50}
            min={800}
            max={6000}
          />
          <AppText
            variant="caption"
            tone={belowFloor ? 'over' : 'tertiary'}
            style={{ marginTop: theme.spacing.xs }}
          >
            {belowFloor
              ? `We won't go below ${formatKcal(plan.limits.floorKcal)} calories for you — saving will use that floor instead.`
              : `Your safe floor is ${formatKcal(plan.limits.floorKcal)} cal; maintenance is about ${formatKcal(
                  plan.limits.maintenanceKcal,
                )} cal.`}
          </AppText>
        </View>
      </Screen>

      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          padding: theme.spacing.lg,
          backgroundColor: theme.colors.bg,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        <Button title="Save goal" size="lg" onPress={save} />
      </View>
    </View>
  );
}
