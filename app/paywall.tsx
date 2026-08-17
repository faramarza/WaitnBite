import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { BrandMark } from '../src/components/BrandMark';
import { ModalHeader } from '../src/components/ModalHeader';
import { Screen } from '../src/components/Screen';
import { AppText, Button, Card, Chip, Row } from '../src/components/ui';
import { services, type SubscriptionProduct } from '../src/services';
import { setEntitlement } from '../src/state/actions';
import { useIsPro } from '../src/state/entitlements';
import { useTheme } from '../src/theme';

const PRO_FEATURES = [
  { icon: 'camera', title: 'Unlimited AI photo analysis', detail: 'Scan every meal, not just five a month.' },
  { icon: 'mic', title: 'Voice food logging', detail: 'Say what you ate; we’ll itemise it.' },
  { icon: 'barcode', title: 'Barcode scanning', detail: 'Exact label calories for packaged food.' },
  { icon: 'trending-down', title: 'Goal forecasting', detail: 'A projected weight and goal date that move with you.' },
  { icon: 'help-circle', title: '“Can I afford this meal?”', detail: 'See the goal-date impact before you eat.' },
  { icon: 'options', title: 'Meal adjustments', detail: 'One-tap trims that keep your date on track.' },
  { icon: 'analytics', title: 'Advanced trends', detail: 'Rolling averages, drift analysis, long-range projections.' },
] as const;

export default function Paywall() {
  const theme = useTheme();
  const router = useRouter();
  const isPro = useIsPro();

  const [products, setProducts] = useState<SubscriptionProduct[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void services()
      .subscriptions.getProducts()
      .then((list) => {
        setProducts(list);
        setSelected(list[0]?.id ?? null);
      });
    services().analytics.screen('paywall');
  }, []);

  const purchase = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const status = await services().subscriptions.purchase(selected);
      setEntitlement(status.entitlement);
      services().analytics.track('subscription_purchased', { productId: selected });
      router.back();
    } catch {
      Alert.alert('Purchase didn’t complete', 'Nothing was charged. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    const status = await services().subscriptions.restore();
    setEntitlement(status.entitlement);
    Alert.alert(
      status.entitlement === 'pro' ? 'Pro restored' : 'Nothing to restore',
      status.entitlement === 'pro'
        ? 'Your subscription is active again.'
        : 'We couldn’t find a previous subscription on this account.',
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ModalHeader title="Wait ’n Bite Pro" />

      <Screen bottomInset={0}>
        <View style={{ alignItems: 'center', gap: theme.spacing.xs, marginBottom: theme.spacing.lg }}>
          <BrandMark size={64} />
          <AppText variant="title" center>
            {isPro ? 'You’re on Pro' : 'Know the answer before you eat'}
          </AppText>
          <AppText variant="callout" tone="secondary" center style={{ maxWidth: 300 }}>
            {isPro
              ? 'Everything below is unlocked on this device.'
              : 'Pro turns Wait ’n Bite from a calorie log into a forecast of the goal you actually care about.'}
          </AppText>
        </View>

        <Card padded={false} style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
          {PRO_FEATURES.map((feature) => (
            <Row key={feature.title} gap={theme.spacing.sm} style={{ alignItems: 'flex-start' }}>
              <Ionicons name={feature.icon} size={18} color={theme.colors.accent} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <AppText variant="callout">{feature.title}</AppText>
                <AppText variant="caption" tone="tertiary" style={{ marginTop: 1 }}>
                  {feature.detail}
                </AppText>
              </View>
            </Row>
          ))}
        </Card>

        {!isPro ? (
          <>
            <View style={{ marginTop: theme.spacing.lg, gap: theme.spacing.sm }}>
              {products.map((product) => {
                const active = product.id === selected;
                return (
                  <Pressable
                    key={product.id}
                    onPress={() => setSelected(product.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <Card
                      style={{
                        borderColor: active ? theme.colors.accent : theme.colors.border,
                        borderWidth: active ? 2 : 1,
                      }}
                      elevation="none"
                    >
                      <Row style={{ justifyContent: 'space-between' }}>
                        <View style={{ flex: 1 }}>
                          <Row gap={theme.spacing.xs}>
                            <AppText variant="headline" numeric>
                              {product.priceLabel}
                            </AppText>
                            <AppText variant="caption" tone="secondary">
                              {product.periodLabel}
                            </AppText>
                          </Row>
                          {product.trialLabel ? (
                            <AppText variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
                              {product.trialLabel}
                            </AppText>
                          ) : null}
                        </View>
                        {product.badge ? <Chip label={product.badge} tone="accent" /> : null}
                      </Row>
                    </Card>
                  </Pressable>
                );
              })}
            </View>

            <Button
              title={products.find((p) => p.id === selected)?.trialLabel ? 'Start free trial' : 'Upgrade to Pro'}
              size="lg"
              loading={busy}
              style={{ marginTop: theme.spacing.lg }}
              onPress={() => void purchase()}
            />
            <Button title="Restore purchases" variant="ghost" size="sm" onPress={() => void restore()} />

            <AppText variant="caption" tone="tertiary" center style={{ marginTop: theme.spacing.sm }}>
              Free keeps manual logging, calorie tracking, weight tracking and 5 AI scans a month —
              forever. Cancel any time.
            </AppText>
          </>
        ) : (
          <Button title="Done" size="lg" style={{ marginTop: theme.spacing.lg }} onPress={() => router.back()} />
        )}
      </Screen>
    </View>
  );
}
