import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, Card, Row } from '../../src/components/ui';
import { createId } from '../../src/lib/id';
import { services } from '../../src/services';
import { createCandidate, recordUsage } from '../../src/state/actions';
import { useTheme } from '../../src/theme';

/**
 * Barcode scanning.
 *
 * Label data is the one input in the app that isn't an estimate, so scanned
 * items carry high confidence and no range.
 */
export default function BarcodeScanner() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const handleScan = async (barcode: string) => {
    if (!scanning) return;
    setScanning(false);
    setNotFound(false);

    const product = await services().barcode.lookup(barcode);
    if (!product) {
      setNotFound(true);
      setScanning(true);
      return;
    }

    recordUsage('barcodeScans');
    createCandidate({
      items: [
        {
          id: createId('item'),
          name: product.brand ? `${product.brand} ${product.name}` : product.name,
          kcal: product.kcalPerServing,
          portionLabel: product.servingLabel,
          quantity: 1,
          protein: product.protein,
          carbs: product.carbs,
          fat: product.fat,
          confidence: 'high',
          source: 'barcode',
        },
      ],
      name: product.name,
      source: 'barcode',
      confidence: 'high',
    });
    services().analytics.track('barcode_scanned');
    router.replace('/afford/review');
  };

  if (!permission?.granted) {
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
          Scanning a barcode needs the camera. Nothing is recorded — we only read the number.
        </AppText>
        <Button title="Allow camera" onPress={() => void requestPermission()} />
        <Button title="Not now" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{
          barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'],
        }}
        onBarcodeScanned={scanning ? ({ data }) => void handleScan(data) : undefined}
      />

      <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: '80%',
            height: 150,
            borderRadius: 18,
            borderWidth: 2,
            borderColor: 'rgba(255,255,255,0.5)',
          }}
        />
      </View>

      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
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
          <View style={{ width: 38 }} />
        </Row>
      </View>

      <View style={{ position: 'absolute', bottom: insets.bottom + 32, left: 20, right: 20 }}>
        <Card style={{ alignItems: 'center', gap: 4 }}>
          <AppText variant="callout">
            {notFound ? 'No match for that code' : 'Line up the barcode'}
          </AppText>
          <AppText variant="caption" tone="secondary" center>
            {notFound
              ? 'Try again, or describe the item instead.'
              : 'Label calories are exact — no estimate range needed.'}
          </AppText>
        </Card>
      </View>
    </View>
  );
}
