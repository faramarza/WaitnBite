import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { FEATURES, useFeature, type Feature } from '../state/entitlements';
import { useTheme } from '../theme';
import { AppText, Button, Card, ProBadge, Row } from './ui';

/**
 * Upsell surfaces.
 *
 * The rule we follow: never hide the *question*, only the deeper answer. A free
 * user still sees their budget and their plan; Pro adds the live forecasting on
 * top. Locks explain what they unlock rather than just blocking.
 */

export function ProLockCard({
  feature,
  compact,
  children,
}: {
  feature: Feature;
  compact?: boolean;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const router = useRouter();
  const rule = FEATURES[feature];

  return (
    <Card
      style={{
        borderColor: theme.colors.accent,
        borderWidth: 1,
        backgroundColor: theme.colors.accentSoft,
      }}
      elevation="none"
    >
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={8}>
          <Ionicons name="lock-closed" size={15} color={theme.colors.accent} />
          <AppText variant="callout" tone="accent">
            {rule.title}
          </AppText>
        </Row>
        <ProBadge />
      </Row>

      <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
        {rule.pitch}
      </AppText>

      {children ? <View style={{ marginTop: theme.spacing.sm }}>{children}</View> : null}

      <Button
        title="See what Pro unlocks"
        variant="primary"
        size={compact ? 'sm' : 'md'}
        style={{ marginTop: theme.spacing.md }}
        onPress={() => router.push('/paywall')}
      />
    </Card>
  );
}

/** Inline meter: "3 of 5 free scans left this month". */
export function ScanQuotaNote({ feature }: { feature: Feature }) {
  const access = useFeature(feature);
  const router = useRouter();

  if (access.isPro || access.remaining === null || access.limit === null || access.limit === 0) {
    return null;
  }

  return (
    <Row gap={6} style={{ justifyContent: 'center' }}>
      <AppText variant="caption" tone="tertiary">
        {access.remaining} of {access.limit} free AI scans left this month
      </AppText>
      <AppText variant="caption" tone="accent" onPress={() => router.push('/paywall')}>
        Upgrade
      </AppText>
    </Row>
  );
}
