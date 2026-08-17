import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { ModalHeader } from '../src/components/ModalHeader';
import { NumberField } from '../src/components/fields';
import { AppText, Button, Card, Row } from '../src/components/ui';
import { todayKey } from '../src/domain/date';
import { fromDisplayWeight, toDisplayWeight, formatWeight } from '../src/domain/units';
import { logWeight } from '../src/state/actions';
import { useForecast, useProfile } from '../src/state/hooks';
import { useTheme } from '../src/theme';

/**
 * Weigh-in.
 *
 * Kept to a single field on purpose. The reassurance line matters as much as
 * the input: people abandon tracking when a normal water swing feels like
 * failure.
 */
export default function WeighIn() {
  const theme = useTheme();
  const router = useRouter();
  const profile = useProfile();
  const forecast = useForecast();

  const unit = profile?.weightUnit ?? 'lb';
  const currentLb = forecast?.weight.latestWeightLb ?? profile?.startWeightLb ?? 180;
  const [value, setValue] = useState<number | null>(
    Number(toDisplayWeight(currentLb, unit).toFixed(1)),
  );

  if (!profile) return null;

  const save = () => {
    if (value === null) return;
    logWeight(fromDisplayWeight(value, unit), todayKey());
    router.back();
  };

  const delta = value !== null ? fromDisplayWeight(value, unit) - currentLb : 0;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Today’s weigh-in" subtitle="One reading per day" />

      <View style={{ flex: 1, padding: theme.spacing.lg, gap: theme.spacing.lg }}>
        <NumberField
          value={value}
          onChange={setValue}
          suffix={unit}
          step={0.2}
          decimals={1}
          min={50}
          max={900}
          autoFocus
        />

        <Card elevation="none" style={{ backgroundColor: theme.colors.cardAlt }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="body" tone="secondary">
              Last reading
            </AppText>
            <AppText variant="callout" numeric>
              {formatWeight(currentLb, unit, 1)}
            </AppText>
          </Row>
          <Row style={{ justifyContent: 'space-between', marginTop: theme.spacing.xs }}>
            <AppText variant="body" tone="secondary">
              Change
            </AppText>
            <AppText variant="callout" numeric>
              {delta === 0 ? 'No change' : `${delta > 0 ? '+' : '−'}${Math.abs(toDisplayWeight(delta, unit)).toFixed(1)} ${unit}`}
            </AppText>
          </Row>
          <AppText variant="caption" tone="tertiary" style={{ marginTop: theme.spacing.sm }}>
            Day-to-day swings of a few pounds are mostly water and food weight. Wait ’n Bite projects
            from the trend, so one reading won’t move your goal date much.
          </AppText>
        </Card>
      </View>

      <View style={{ padding: theme.spacing.lg }}>
        <Button title="Save weigh-in" size="lg" disabled={value === null} onPress={save} />
      </View>
    </View>
  );
}
