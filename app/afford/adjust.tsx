import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { FoodItemRow } from '../../src/components/FoodItemRow';
import { ModalHeader } from '../../src/components/ModalHeader';
import { Screen } from '../../src/components/Screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  Divider,
  Row,
  SectionHeader,
  SegmentedControl,
} from '../../src/components/ui';
import { formatLongDateWithYear } from '../../src/domain/date';
import { applyAdjustment, recommendCombo, suggestAdjustments } from '../../src/domain/suggestions';
import { itemKcal, type FoodItem } from '../../src/domain/types';
import { formatKcal, formatKcalSigned, formatSmallWeight } from '../../src/domain/units';
import { createId } from '../../src/lib/id';
import { services, type NutritionSearchResult } from '../../src/services';
import { removeCandidateItem, updateCandidateItem, updateCandidateItems } from '../../src/state/actions';
import {
  useCandidate,
  useDailyTarget,
  useMealImpact,
  useProfile,
  useProgressCost,
} from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

type Mode = 'trim' | 'lighter';

/**
 * Meal adjustment.
 *
 * Rather than telling someone they can't have the meal, this offers the
 * smallest edit that gets them back where they want to be — and re-runs the
 * forecast instantly with every change so the trade-off is visible.
 */
export default function Adjust() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();

  const candidate = useCandidate();
  const target = useDailyTarget();
  const impact = useMealImpact(candidate);
  const profile = useProfile();
  const cost = useProgressCost(impact?.overBy ?? 0);
  const [mode, setMode] = useState<Mode>(params.mode === 'lighter' ? 'lighter' : 'trim');

  if (!candidate || !impact) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ModalHeader title="Nothing to adjust" showBack />
      </View>
    );
  }

  const overBy = Math.round(impact.overBy);
  const goalDay = impact.before.goalDay;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Adjust the meal" subtitle="The forecast updates as you change it" showBack />

      <Screen bottomInset={96}>
        {/* Live status — this is what every tap below is moving. */}
        <Card
          elevation="none"
          style={{
            backgroundColor: overBy > 0 ? theme.colors.cautionSoft : theme.colors.goodSoft,
            borderColor: overBy > 0 ? theme.colors.caution : theme.colors.good,
            borderWidth: 1,
          }}
        >
          <AppText variant="headline" tone={overBy > 0 ? 'caution' : 'good'}>
            {overBy > 0
              ? goalDay
                ? `Want to keep your ${formatLongDateWithYear(goalDay, impact.before.today)} goal?`
                : 'Want to stay inside today’s target?'
              : 'This now fits inside today’s target.'}
          </AppText>
          <Row style={{ marginTop: theme.spacing.sm, justifyContent: 'space-between' }}>
            <View>
              <AppText variant="overline" tone="tertiary">
                MEAL NOW
              </AppText>
              <AppText variant="title" numeric>
                {formatKcal(impact.mealKcal)}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <AppText variant="overline" tone="tertiary">
                {overBy > 0 ? 'STILL OVER BY' : 'ROOM LEFT'}
              </AppText>
              <AppText variant="title" numeric tone={overBy > 0 ? 'over' : 'good'}>
                {formatKcal(Math.abs(overBy))}
              </AppText>
              {/* The pounds figure is what makes a trim feel worth doing. */}
              {cost ? (
                <AppText variant="caption" tone="over" numeric>
                  ≈ {formatSmallWeight(cost.lb, profile?.weightUnit ?? 'lb')} of progress
                </AppText>
              ) : null}
            </View>
          </Row>
        </Card>

        <View style={{ marginTop: theme.spacing.md }}>
          <SegmentedControl<Mode>
            options={[
              { value: 'trim', label: 'Trim this meal' },
              { value: 'lighter', label: 'Lighter options' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>

        {mode === 'trim' ? (
          <TrimSuggestions candidate={candidate} overBy={overBy} />
        ) : (
          <LighterOptions items={candidate.items} />
        )}

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="THE MEAL RIGHT NOW" />
          <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
            {candidate.items.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <Divider /> : null}
                <FoodItemRow
                  item={item}
                  onChangeQuantity={(quantity) => updateCandidateItem(item.id, { quantity })}
                  onRemove={() => removeCandidateItem(item.id)}
                />
              </View>
            ))}
            {candidate.items.length === 0 ? (
              <AppText variant="callout" tone="secondary" style={{ paddingVertical: theme.spacing.lg }}>
                You’ve removed everything. Add something back, or skip the meal.
              </AppText>
            ) : null}
          </Card>
        </View>
      </Screen>

      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          padding: theme.spacing.lg,
          paddingTop: theme.spacing.sm,
          backgroundColor: theme.colors.bg,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        <Button title="See the updated verdict" size="lg" onPress={() => router.back()} />
      </View>
    </View>
  );
}

function TrimSuggestions({
  candidate,
  overBy,
}: {
  candidate: NonNullable<ReturnType<typeof useCandidate>>;
  overBy: number;
}) {
  const theme = useTheme();

  const suggestions = useMemo(() => suggestAdjustments(candidate), [candidate]);
  const recommended = useMemo(
    () => new Set(recommendCombo(candidate, overBy).map((a) => a.id)),
    [candidate, overBy],
  );

  if (suggestions.length === 0) {
    return (
      <Card style={{ marginTop: theme.spacing.md }}>
        <AppText variant="callout" tone="secondary">
          Nothing here is big enough to be worth trimming. If you want to stay under, a smaller portion
          of the whole meal is the simplest change.
        </AppText>
      </Card>
    );
  }

  return (
    <View style={{ marginTop: theme.spacing.md }}>
      <SectionHeader title={overBy > 0 ? 'SUGGESTIONS' : 'OTHER CHANGES'} />
      <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
        {suggestions.map((suggestion, index) => (
          <View key={suggestion.id}>
            {index > 0 ? <Divider /> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void Haptics.selectionAsync();
                updateCandidateItems(applyAdjustment(candidate.items, suggestion));
              }}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Row style={{ paddingVertical: theme.spacing.sm }} gap={theme.spacing.sm}>
                <Ionicons
                  name={suggestion.kind === 'remove' ? 'close-circle-outline' : 'contract-outline'}
                  size={20}
                  color={theme.colors.textSecondary}
                />
                <View style={{ flex: 1 }}>
                  <Row gap={6}>
                    <AppText variant="callout">{suggestion.label}</AppText>
                    {recommended.has(suggestion.id) ? <Chip label="ENOUGH ON ITS OWN" tone="good" /> : null}
                  </Row>
                </View>
                <AppText variant="callout" tone="good" numeric>
                  {formatKcalSigned(suggestion.deltaKcal)}
                </AppText>
              </Row>
            </Pressable>
          </View>
        ))}
      </Card>
    </View>
  );
}

function LighterOptions({ items }: { items: FoodItem[] }) {
  const theme = useTheme();
  const [options, setOptions] = useState<Record<string, NutritionSearchResult[]>>({});

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const entries = await Promise.all(
        items.map(async (item) => [item.id, await services().nutrition.lighterOptions(item, 3)] as const),
      );
      if (!cancelled) setOptions(Object.fromEntries(entries));
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [items]);

  const swap = (item: FoodItem, option: NutritionSearchResult) => {
    void Haptics.selectionAsync();
    const replacement: FoodItem = {
      id: createId('item'),
      name: option.name,
      kcal: option.kcal,
      portionLabel: option.portionLabel,
      quantity: item.quantity,
      grams: option.grams,
      protein: option.protein,
      carbs: option.carbs,
      fat: option.fat,
      confidence: 'medium',
      source: 'database',
      corrected: true,
    };
    updateCandidateItems(items.map((i) => (i.id === item.id ? replacement : i)));
  };

  const withOptions = items.filter((item) => (options[item.id]?.length ?? 0) > 0);

  if (withOptions.length === 0) {
    return (
      <Card style={{ marginTop: theme.spacing.md }}>
        <AppText variant="callout" tone="secondary">
          No lighter stand-ins for these items — trimming portions is the better lever here.
        </AppText>
      </Card>
    );
  }

  return (
    <View style={{ marginTop: theme.spacing.md, gap: theme.spacing.md }}>
      {withOptions.map((item) => (
        <View key={item.id}>
          <SectionHeader title={`INSTEAD OF ${item.name.toUpperCase()}`} />
          <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
            {(options[item.id] ?? []).map((option, index) => {
              const saving = Math.round(option.kcal * item.quantity - itemKcal(item));
              return (
                <View key={option.id}>
                  {index > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => swap(item, option)}
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                  >
                    <Row style={{ paddingVertical: theme.spacing.sm }} gap={theme.spacing.sm}>
                      <Ionicons name="swap-horizontal" size={19} color={theme.colors.textSecondary} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="callout">{option.name}</AppText>
                        <AppText variant="caption" tone="tertiary" numeric>
                          {option.portionLabel} · {formatKcal(option.kcal)} cal
                        </AppText>
                      </View>
                      <AppText variant="callout" tone={saving < 0 ? 'good' : 'secondary'} numeric>
                        {formatKcalSigned(saving)}
                      </AppText>
                    </Row>
                  </Pressable>
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </View>
  );
}
