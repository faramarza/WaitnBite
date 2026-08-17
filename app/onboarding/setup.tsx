import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NumberField, OptionList } from '../../src/components/fields';
import { AppText, Chip, ProgressBar, Row, SegmentedControl } from '../../src/components/ui';
import { Button } from '../../src/components/ui';
import { addDays, daysBetween, formatLongDateWithYear, fromDayKey, toDayKey, todayKey } from '../../src/domain/date';
import { ACTIVITY_LEVELS } from '../../src/domain/energy';
import type { ActivityLevel, Sex } from '../../src/domain/types';
import {
  cmToFeetInches,
  feetInchesToCm,
  fromDisplayWeight,
  toDisplayWeight,
} from '../../src/domain/units';
import { useTheme } from '../../src/theme';
import { useDraft } from './_layout';

type StepKey = 'about' | 'height' | 'weight' | 'timeline' | 'activity';

const STEPS: { key: StepKey; title: string; subtitle: string }[] = [
  { key: 'about', title: 'A little about you', subtitle: 'This sets your baseline energy needs.' },
  { key: 'height', title: 'How tall are you?', subtitle: 'Height affects your maintenance calories.' },
  { key: 'weight', title: 'Where are you now, and where are you going?', subtitle: 'You can change your goal any time.' },
  { key: 'timeline', title: 'When would you like to get there?', subtitle: 'Pick the date you have in mind. We’ll tell you honestly if it’s realistic.' },
  { key: 'activity', title: 'How active is a typical week?', subtitle: 'Rough is fine — weigh-ins fine-tune this over time.' },
];

const DATE_PRESETS = [
  { label: '4 weeks', days: 28 },
  { label: '8 weeks', days: 56 },
  { label: '12 weeks', days: 84 },
  { label: '6 months', days: 182 },
];

export default function Setup() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { draft, update } = useDraft();

  const [stepIndex, setStepIndex] = useState(0);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const step = STEPS[stepIndex];
  const today = todayKey();

  const canContinue = useMemo(() => {
    switch (step.key) {
      case 'about':
        return draft.age !== null && draft.age >= 13 && draft.age <= 100 && draft.sex !== null;
      case 'height':
        return draft.heightCm !== null && draft.heightCm >= 120 && draft.heightCm <= 230;
      case 'weight':
        return (
          draft.currentWeightLb !== null &&
          draft.goalWeightLb !== null &&
          draft.currentWeightLb >= 70 &&
          draft.goalWeightLb >= 70
        );
      case 'timeline':
        return daysBetween(today, draft.desiredGoalDate) >= 1;
      case 'activity':
        return draft.activity !== null;
      default:
        return false;
    }
  }, [step.key, draft, today]);

  const goNext = () => {
    if (stepIndex < STEPS.length - 1) setStepIndex((i) => i + 1);
    else router.push('/onboarding/plan');
  };

  const goBack = () => {
    if (stepIndex === 0) router.back();
    else setStepIndex((i) => i - 1);
  };

  const { feet, inches } = draft.heightCm
    ? cmToFeetInches(draft.heightCm)
    : { feet: 5, inches: 8 };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ paddingTop: insets.top + theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}>
        <Row gap={theme.spacing.sm}>
          <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Go back">
            <Ionicons name="chevron-back" size={24} color={theme.colors.text} />
          </Pressable>
          <ProgressBar
            progress={(stepIndex + 1) / STEPS.length}
            tone="good"
            height={6}
            style={{ flex: 1 }}
          />
          <AppText variant="caption" tone="tertiary" numeric>
            {stepIndex + 1}/{STEPS.length}
          </AppText>
        </Row>
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: theme.spacing.lg,
          paddingTop: theme.spacing.xl,
          gap: theme.spacing.lg,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
          <AppText variant="title">{step.title}</AppText>
          <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
            {step.subtitle}
          </AppText>
        </View>

        {step.key === 'about' ? (
          <View style={{ gap: theme.spacing.lg }}>
            <View>
              <AppText variant="overline" tone="tertiary">
                AGE
              </AppText>
              <NumberField
                value={draft.age}
                onChange={(age) => update({ age })}
                suffix="years"
                min={13}
                max={100}
                placeholder="34"
                style={{ marginTop: theme.spacing.xs }}
              />
            </View>
            <View>
              <AppText variant="overline" tone="tertiary">
                SEX
              </AppText>
              <AppText variant="caption" tone="tertiary" style={{ marginBottom: theme.spacing.xs }}>
                Used only for the metabolic estimate.
              </AppText>
              <OptionList<Sex>
                options={[
                  { value: 'female', label: 'Female' },
                  { value: 'male', label: 'Male' },
                  { value: 'other', label: 'Other / prefer not to say', description: 'We average both equations.' },
                ]}
                value={draft.sex}
                onChange={(sex) => update({ sex })}
              />
            </View>
          </View>
        ) : null}

        {step.key === 'height' ? (
          <View style={{ gap: theme.spacing.md }}>
            <SegmentedControl
              options={[
                { value: 'in', label: 'Feet / inches' },
                { value: 'cm', label: 'Centimetres' },
              ]}
              value={draft.heightUnit}
              onChange={(heightUnit) => update({ heightUnit })}
            />
            {draft.heightUnit === 'in' ? (
              <Row gap={theme.spacing.sm}>
                <View style={{ flex: 1 }}>
                  <AppText variant="overline" tone="tertiary">
                    FEET
                  </AppText>
                  <NumberField
                    value={draft.heightCm ? feet : null}
                    onChange={(value) =>
                      update({ heightCm: feetInchesToCm(value ?? 5, draft.heightCm ? inches : 8) })
                    }
                    min={3}
                    max={7}
                    placeholder="5"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="overline" tone="tertiary">
                    INCHES
                  </AppText>
                  <NumberField
                    value={draft.heightCm ? inches : null}
                    onChange={(value) =>
                      update({ heightCm: feetInchesToCm(draft.heightCm ? feet : 5, value ?? 0) })
                    }
                    min={0}
                    max={11}
                    placeholder="8"
                  />
                </View>
              </Row>
            ) : (
              <NumberField
                value={draft.heightCm ? Math.round(draft.heightCm) : null}
                onChange={(heightCm) => update({ heightCm })}
                suffix="cm"
                min={120}
                max={230}
                placeholder="173"
              />
            )}
          </View>
        ) : null}

        {step.key === 'weight' ? (
          <View style={{ gap: theme.spacing.lg }}>
            <SegmentedControl
              options={[
                { value: 'lb', label: 'Pounds' },
                { value: 'kg', label: 'Kilograms' },
              ]}
              value={draft.weightUnit}
              onChange={(weightUnit) => update({ weightUnit })}
            />
            <View>
              <AppText variant="overline" tone="tertiary">
                CURRENT WEIGHT
              </AppText>
              <NumberField
                value={
                  draft.currentWeightLb
                    ? Number(toDisplayWeight(draft.currentWeightLb, draft.weightUnit).toFixed(1))
                    : null
                }
                onChange={(value) =>
                  update({
                    currentWeightLb: value === null ? null : fromDisplayWeight(value, draft.weightUnit),
                  })
                }
                suffix={draft.weightUnit}
                decimals={1}
                min={50}
                max={900}
                placeholder={draft.weightUnit === 'lb' ? '240' : '109'}
              />
            </View>
            <View>
              <AppText variant="overline" tone="tertiary">
                GOAL WEIGHT
              </AppText>
              <NumberField
                value={
                  draft.goalWeightLb
                    ? Number(toDisplayWeight(draft.goalWeightLb, draft.weightUnit).toFixed(1))
                    : null
                }
                onChange={(value) =>
                  update({
                    goalWeightLb: value === null ? null : fromDisplayWeight(value, draft.weightUnit),
                  })
                }
                suffix={draft.weightUnit}
                decimals={1}
                min={50}
                max={900}
                placeholder={draft.weightUnit === 'lb' ? '210' : '95'}
              />
            </View>
          </View>
        ) : null}

        {step.key === 'timeline' ? (
          <View style={{ gap: theme.spacing.md }}>
            <Row gap={theme.spacing.xs} style={{ flexWrap: 'wrap' }}>
              {DATE_PRESETS.map((preset) => {
                const key = addDays(today, preset.days);
                return (
                  <Chip
                    key={preset.label}
                    label={preset.label}
                    selected={draft.desiredGoalDate === key}
                    onPress={() => update({ desiredGoalDate: key })}
                    tone="accent"
                  />
                );
              })}
            </Row>

            <Pressable
              onPress={() => setShowDatePicker(true)}
              accessibilityRole="button"
              style={{
                padding: theme.spacing.md,
                borderRadius: theme.radius.lg,
                backgroundColor: theme.colors.card,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <AppText variant="overline" tone="tertiary">
                TARGET DATE
              </AppText>
              <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
                <AppText variant="title">
                  {formatLongDateWithYear(draft.desiredGoalDate, today)}
                </AppText>
                <Ionicons name="calendar-outline" size={20} color={theme.colors.textSecondary} />
              </Row>
              <AppText variant="caption" tone="tertiary" style={{ marginTop: 4 }}>
                {daysBetween(today, draft.desiredGoalDate)} days from today
              </AppText>
            </Pressable>

            {showDatePicker ? (
              <DateTimePicker
                value={fromDayKey(draft.desiredGoalDate)}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                minimumDate={fromDayKey(addDays(today, 1))}
                maximumDate={fromDayKey(addDays(today, 365 * 3))}
                onChange={(event, date) => {
                  if (Platform.OS !== 'ios') setShowDatePicker(false);
                  if (event.type === 'set' && date) update({ desiredGoalDate: toDayKey(date) });
                }}
              />
            ) : null}
          </View>
        ) : null}

        {step.key === 'activity' ? (
          <OptionList<ActivityLevel>
            options={ACTIVITY_LEVELS.map((level) => ({
              value: level.key,
              label: level.label,
              description: level.description,
            }))}
            value={draft.activity}
            onChange={(activity) => update({ activity })}
          />
        ) : null}
      </ScrollView>

      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: insets.bottom + theme.spacing.md,
          paddingTop: theme.spacing.sm,
        }}
      >
        <Button
          title={stepIndex === STEPS.length - 1 ? 'See my plan' : 'Continue'}
          size="lg"
          disabled={!canContinue}
          onPress={goNext}
          iconRight="arrow-forward"
        />
      </View>
    </KeyboardAvoidingView>
  );
}
