import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { FoodItemRow } from '../../src/components/FoodItemRow';
import { ModalHeader } from '../../src/components/ModalHeader';
import { NumberField, TextField } from '../../src/components/fields';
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
import { confidenceCopy } from '../../src/domain/copy';
import { MEAL_SLOTS, mealKcal, mealKcalRange, type FoodItem, type MealSlot } from '../../src/domain/types';
import { formatKcal } from '../../src/domain/units';
import {
  removeCandidateItem,
  setCandidateSlot,
  updateCandidateItem,
} from '../../src/state/actions';
import { useCandidate } from '../../src/state/hooks';
import { useTheme } from '../../src/theme';

/**
 * Review what was detected.
 *
 * The AI's guess is a starting point, never a verdict. Every item can be
 * re-portioned, renamed, re-priced or removed here, and the estimate band stays
 * visible so the uncertainty is explicit rather than implied.
 */
export default function Review() {
  const theme = useTheme();
  const router = useRouter();
  const candidate = useCandidate();
  const [editing, setEditing] = useState<FoodItem | null>(null);

  if (!candidate) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ModalHeader title="Nothing to review" />
        <View style={{ padding: theme.spacing.lg }}>
          <Button title="Start over" onPress={() => router.replace('/afford')} />
        </View>
      </View>
    );
  }

  const total = mealKcal(candidate);
  const range = mealKcalRange(candidate);
  const hasRange = range.high - range.low > 30;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader
        title={candidate.name ?? 'Your meal'}
        subtitle="Check the items before anything counts"
        showBack
      />

      <Screen bottomInset={96}>
        {candidate.photoUri ? (
          <Image
            source={{ uri: candidate.photoUri }}
            style={{ width: '100%', height: 180, borderRadius: theme.radius.lg }}
            contentFit="cover"
            transition={200}
          />
        ) : null}

        <Card style={{ marginTop: candidate.photoUri ? theme.spacing.md : 0 }}>
          <Row style={{ justifyContent: 'space-between' }} gap={theme.spacing.xs}>
            <AppText variant="overline" tone="tertiary" numberOfLines={1}>
              {candidate.source === 'photo'
                ? 'AI DETECTED'
                : candidate.source === 'barcode'
                  ? 'FROM THE LABEL'
                  : 'WHAT WE HEARD'}
            </AppText>
            <Chip
              label={confidenceCopy(candidate.confidence)}
              tone={
                candidate.confidence === 'high'
                  ? 'good'
                  : candidate.confidence === 'medium'
                    ? 'caution'
                    : 'over'
              }
            />
          </Row>

          <View style={{ marginTop: theme.spacing.xs }}>
            {candidate.items.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <Divider /> : null}
                <FoodItemRow
                  item={item}
                  onChangeQuantity={(quantity) => updateCandidateItem(item.id, { quantity })}
                  onRemove={() => removeCandidateItem(item.id)}
                  onEdit={() => setEditing(item)}
                />
              </View>
            ))}
          </View>

          <Divider style={{ marginVertical: theme.spacing.sm }} />

          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <AppText variant="callout">Estimated meal</AppText>
              {hasRange ? (
                <AppText variant="caption" tone="tertiary" numeric>
                  likely {formatKcal(range.low)}–{formatKcal(range.high)} cal
                </AppText>
              ) : null}
            </View>
            <AppText variant="title" numeric>
              {formatKcal(total)} cal
            </AppText>
          </Row>

          <Button
            title="Add another item"
            variant="secondary"
            size="sm"
            icon="add"
            style={{ marginTop: theme.spacing.md }}
            onPress={() => router.push('/log/search?target=candidate')}
          />
        </Card>

        <View style={{ marginTop: theme.spacing.lg }}>
          <SectionHeader title="WHICH MEAL IS THIS?" />
          <SegmentedControl<MealSlot>
            options={MEAL_SLOTS.map((slot) => ({ value: slot.key, label: slot.label }))}
            value={candidate.slot}
            onChange={setCandidateSlot}
          />
        </View>

        <Row gap={theme.spacing.xs} style={{ marginTop: theme.spacing.lg, alignItems: 'flex-start' }}>
          <Ionicons
            name="create-outline"
            size={15}
            color={theme.colors.textTertiary}
            style={{ marginTop: 2 }}
          />
          <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
            Tap any item to fix its name or calories. Corrections stick to this meal only — nothing is
            logged until you choose to eat it.
          </AppText>
        </Row>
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
        <Button
          title="What does this do to my goal?"
          size="lg"
          disabled={candidate.items.length === 0}
          onPress={() => router.push('/afford/verdict')}
        />
      </View>

      <EditItemSheet
        item={editing}
        onClose={() => setEditing(null)}
        onSave={(patch) => {
          if (editing) updateCandidateItem(editing.id, patch);
          setEditing(null);
        }}
      />
    </View>
  );
}

/** Inline correction sheet — name and calories, nothing more. */
function EditItemSheet({
  item,
  onClose,
  onSave,
}: {
  item: FoodItem | null;
  onClose: () => void;
  onSave: (patch: Partial<FoodItem>) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);

  React.useEffect(() => {
    if (item) {
      setName(item.name);
      setKcal(Math.round(item.kcal));
    }
  }, [item]);

  return (
    <Modal visible={item !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.overlay }} onPress={onClose} />
      <View
        style={{
          backgroundColor: theme.colors.bgElevated,
          borderTopLeftRadius: theme.radius.xl,
          borderTopRightRadius: theme.radius.xl,
          padding: theme.spacing.lg,
          paddingBottom: theme.spacing.xxl,
          gap: theme.spacing.md,
        }}
      >
        <AppText variant="headline">Correct this item</AppText>

        <View>
          <AppText variant="overline" tone="tertiary">
            NAME
          </AppText>
          <TextField value={name} onChange={setName} placeholder="Food name" />
        </View>

        <View>
          <AppText variant="overline" tone="tertiary">
            CALORIES {item?.portionLabel ? `PER ${item.portionLabel.toUpperCase()}` : ''}
          </AppText>
          <NumberField value={kcal} onChange={setKcal} suffix="cal" step={10} min={0} max={5000} />
        </View>

        <Row gap={theme.spacing.sm}>
          <Button title="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button
            title="Save"
            style={{ flex: 1 }}
            onPress={() =>
              onSave({
                name: name.trim() || item?.name,
                kcal: kcal ?? item?.kcal ?? 0,
                // A hand-entered number has no estimate band.
                kcalLow: undefined,
                kcalHigh: undefined,
                confidence: 'high',
              })
            }
          />
        </Row>
      </View>
    </Modal>
  );
}
