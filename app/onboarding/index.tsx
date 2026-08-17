import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLockup } from '../../src/components/BrandMark';
import { AppText, Button, Row } from '../../src/components/ui';
import { useTheme } from '../../src/theme';

const PROMISES = [
  { icon: '📷', text: 'Photograph a meal and see the calories before you eat it.' },
  { icon: '📅', text: 'Watch what it does to your goal date — not just today’s total.' },
  { icon: '🤝', text: 'No lectures. Just the numbers and the decision.' },
];

export default function Welcome() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.bg,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: insets.top + theme.spacing.xxl,
        paddingBottom: insets.bottom + theme.spacing.lg,
      }}
    >
      <View style={{ flex: 1, justifyContent: 'center', gap: theme.spacing.xl }}>
        <BrandLockup size={104} />

        <View style={{ gap: theme.spacing.md, marginTop: theme.spacing.md }}>
          {PROMISES.map((promise) => (
            <Row key={promise.text} gap={theme.spacing.sm} style={{ alignItems: 'flex-start' }}>
              <AppText variant="headline">{promise.icon}</AppText>
              <AppText variant="body" tone="secondary" style={{ flex: 1 }}>
                {promise.text}
              </AppText>
            </Row>
          ))}
        </View>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <Button
          title="Set up my goal"
          size="lg"
          iconRight="arrow-forward"
          onPress={() => router.push('/onboarding/setup')}
        />
        <AppText variant="caption" tone="tertiary" center>
          Takes about a minute. Estimates are general guidance, not medical advice.
        </AppText>
      </View>
    </View>
  );
}
