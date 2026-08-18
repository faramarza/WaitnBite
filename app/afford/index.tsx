import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ModalHeader } from '../../src/components/ModalHeader';
import { ScanQuotaNote } from '../../src/components/ProLock';
import { Screen } from '../../src/components/Screen';
import { AppText, Card, IconCircle, ProBadge, Row } from '../../src/components/ui';
import { services } from '../../src/services';
import { ScanQuotaExceededError } from '../../src/services/vision';
import { createCandidate, recordUsage } from '../../src/state/actions';
import { checkFeature, type Feature } from '../../src/state/entitlements';
import { getState } from '../../src/state/store';
import { useTheme } from '../../src/theme';

/**
 * Capture entry point.
 *
 * Four ways in — camera, library, describe (typing or voice), barcode — all of
 * which land on the same review screen. Nothing is logged from here; every path
 * ends at the "before you eat it" verdict.
 */
export default function AffordEntry() {
  const theme = useTheme();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const gate = (feature: Feature): boolean => {
    const access = checkFeature(getState(), feature);
    if (!access.allowed) {
      router.push('/paywall');
      return false;
    }
    return true;
  };

  const pickFromLibrary = async () => {
    if (!gate('aiPhotoScan')) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Photo access needed',
        'Wait ’n Bite needs access to your photos to estimate what’s on the plate.',
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets[0]) return;

    setBusy(true);
    try {
      const analysis = await services().vision.analyzePhoto(result.assets[0].uri);
      recordUsage('aiScans');
      createCandidate({
        items: analysis.items,
        name: analysis.label,
        photoUri: result.assets[0].uri,
        source: 'photo',
        confidence: analysis.confidence,
      });
      services().analytics.track('meal_scanned', { source: 'library' });
      router.push('/afford/review');
    } catch (error) {
      // Running out of free scans is a paywall moment, not an error dialog.
      if (error instanceof ScanQuotaExceededError) router.push('/paywall');
      else Alert.alert('Couldn’t read that photo', 'Try another shot, or describe the meal instead.');
    } finally {
      setBusy(false);
    }
  };

  const options: {
    key: string;
    title: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    pro?: boolean;
  }[] = [
    {
      key: 'camera',
      title: 'Take a photo',
      subtitle: 'Point at the plate — we’ll itemise it',
      icon: 'camera',
      onPress: () => gate('aiPhotoScan') && router.push('/afford/camera'),
    },
    {
      key: 'library',
      title: 'Upload a photo',
      subtitle: 'Use a picture you already have',
      icon: 'images',
      onPress: () => void pickFromLibrary(),
    },
    {
      key: 'describe',
      title: 'Describe it',
      subtitle: 'Type it out, or say it out loud',
      icon: 'chatbubble-ellipses',
      onPress: () => router.push('/afford/describe'),
    },
    {
      key: 'barcode',
      title: 'Scan a barcode',
      subtitle: 'Exact numbers from the label',
      icon: 'barcode',
      onPress: () => gate('barcodeScanning') && router.push('/afford/barcode'),
      pro: true,
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Can I afford this meal?" subtitle="Nothing gets logged until you decide" />

      <Screen bottomInset={0}>
        <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.xs }}>
          {options.map((option) => (
            <Pressable
              key={option.key}
              onPress={option.onPress}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => ({ opacity: pressed || busy ? 0.7 : 1 })}
            >
              <Card>
                <Row gap={theme.spacing.md}>
                  <IconCircle name={option.icon} tone="accent" size={46} />
                  <View style={{ flex: 1 }}>
                    <Row gap={6}>
                      <AppText variant="callout">{option.title}</AppText>
                      {option.pro ? <ProBadge /> : null}
                    </Row>
                    <AppText variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
                      {option.subtitle}
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.colors.textTertiary} />
                </Row>
              </Card>
            </Pressable>
          ))}
        </View>

        <View style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}>
          <ScanQuotaNote feature="aiPhotoScan" />
          <Row gap={theme.spacing.xs} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="information-circle-outline" size={15} color={theme.colors.textTertiary} style={{ marginTop: 2 }} />
            <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
              Photo estimates are ranges, not measurements. You’ll get a chance to correct every item
              before anything counts toward your day.
            </AppText>
          </Row>
        </View>
      </Screen>

      {busy ? (
        <View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: theme.colors.overlay,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Card style={{ alignItems: 'center', gap: theme.spacing.xs }}>
            <AppText variant="headline">Reading the plate…</AppText>
            <AppText variant="caption" tone="secondary">
              Identifying foods and estimating portions
            </AppText>
          </Card>
        </View>
      ) : null}
    </View>
  );
}
