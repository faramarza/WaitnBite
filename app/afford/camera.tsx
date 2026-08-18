import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Row } from '../../src/components/ui';
import { services } from '../../src/services';
import { ScanQuotaExceededError } from '../../src/services/vision';
import { createCandidate, recordUsage } from '../../src/state/actions';
import { useTheme } from '../../src/theme';

/**
 * The camera. One job: get a usable frame of the plate and hand it to the
 * vision service. The framing hint matters more than any setting, so that's the
 * only thing on screen besides the shutter.
 */
export default function AffordCamera() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [analyzing, setAnalyzing] = useState(false);

  const capture = async () => {
    if (!cameraRef.current || analyzing) return;
    setAnalyzing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7, skipProcessing: true });
      if (!photo?.uri) throw new Error('No photo captured');

      const analysis = await services().vision.analyzePhoto(photo.uri);
      recordUsage('aiScans');
      createCandidate({
        items: analysis.items,
        name: analysis.label,
        photoUri: photo.uri,
        source: 'photo',
        confidence: analysis.confidence,
      });
      services().analytics.track('meal_scanned', { source: 'camera' });
      router.replace('/afford/review');
    } catch (error) {
      setAnalyzing(false);
      if (error instanceof ScanQuotaExceededError) router.replace('/paywall');
    }
  };

  if (!permission) {
    return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.bg,
          padding: theme.spacing.lg,
          justifyContent: 'center',
          gap: theme.spacing.md,
        }}
      >
        <AppText variant="title">Camera access</AppText>
        <AppText variant="callout" tone="secondary">
          Wait ’n Bite uses the camera to identify what’s on your plate. Photos stay on your device
          unless you enable cloud analysis.
        </AppText>
        <Button title="Allow camera" onPress={() => void requestPermission()} />
        <Button title="Not now" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cameraRef} style={{ flex: 1 }} facing="back" />

      {/* Framing guide */}
      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: '78%',
            aspectRatio: 1,
            borderRadius: 28,
            borderWidth: 2,
            borderColor: 'rgba(255,255,255,0.35)',
          }}
        />
      </View>

      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(0,0,0,0.45)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            <AppText variant="caption" style={{ color: '#fff' }}>
              Fit the whole plate in frame
            </AppText>
          </View>
          <View style={{ width: 38 }} />
        </Row>
      </View>

      <View
        style={{
          position: 'absolute',
          bottom: insets.bottom + 28,
          left: 0,
          right: 0,
          alignItems: 'center',
          gap: 12,
        }}
      >
        <AppText variant="caption" style={{ color: 'rgba(255,255,255,0.75)' }}>
          Shoot from above for the best portion estimate
        </AppText>
        <Pressable
          onPress={() => void capture()}
          disabled={analyzing}
          accessibilityRole="button"
          accessibilityLabel="Capture meal photo"
          style={({ pressed }) => ({
            width: 76,
            height: 76,
            borderRadius: 38,
            borderWidth: 5,
            borderColor: 'rgba(255,255,255,0.9)',
            backgroundColor: pressed ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.25)',
            alignItems: 'center',
            justifyContent: 'center',
          })}
        >
          {analyzing ? <ActivityIndicator color="#fff" /> : null}
        </Pressable>
      </View>

      {analyzing ? (
        <View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.55)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Card style={{ alignItems: 'center', gap: 6 }}>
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
