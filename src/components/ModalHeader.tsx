import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme';
import { AppText, Row } from './ui';

/** Consistent header for modal and pushed screens. */
export function ModalHeader({
  title,
  subtitle,
  onClose,
  right,
  showBack,
}: {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  right?: React.ReactNode;
  showBack?: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleClose = onClose ?? (() => (router.canGoBack() ? router.back() : router.replace('/(tabs)')));

  return (
    <View
      style={{
        paddingTop: insets.top + theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.sm,
      }}
    >
      <Row gap={theme.spacing.sm}>
        <Pressable
          onPress={handleClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={showBack ? 'Go back' : 'Close'}
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
        >
          <Ionicons name={showBack ? 'chevron-back' : 'close'} size={24} color={theme.colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <AppText variant="headline" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" tone="tertiary" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right}
      </Row>
    </View>
  );
}
