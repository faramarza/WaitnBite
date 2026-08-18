import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, View } from 'react-native';

import { BrandMark } from '../../src/components/BrandMark';
import { ModalHeader } from '../../src/components/ModalHeader';
import { TextField } from '../../src/components/fields';
import { Screen } from '../../src/components/Screen';
import { AppText, Button, Card, Divider, Row } from '../../src/components/ui';
import { services } from '../../src/services';
import { setUser } from '../../src/state/actions';
import { syncNow } from '../../src/features/syncController';
import { useTheme } from '../../src/theme';

/**
 * Sign in.
 *
 * Reached from Settings or from a "keep your data safe" prompt — never forced
 * at onboarding. The framing is deliberately about *backup and a new phone*,
 * because that's the only thing an account actually buys the user here.
 *
 * Signing in adopts the data already on the device; nothing is erased.
 */
export default function SignIn() {
  const theme = useTheme();
  const router = useRouter();

  const auth = services().auth;
  const methods = useMemo(() => auth.availableMethods(), [auth]);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const finish = async (label: string) => {
    const user = await auth.currentUser();
    setUser(user);
    services().analytics.track('signed_in', { method: label });
    // Pull anything this account already has, and push what's on this device.
    void syncNow();
    router.back();
  };

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await finish(label);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong';
      if (!/cancel/i.test(message)) Alert.alert('Couldn’t sign in', message);
    } finally {
      setBusy(false);
    }
  };

  if (methods.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
        <ModalHeader title="Accounts" />
        <Screen>
          <Card>
            <AppText variant="headline">No account backend configured</AppText>
            <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
              This build stores everything on the device. Add Supabase credentials to
              `app.json → expo.extra.waitnbite` to enable accounts and sync.
            </AppText>
          </Card>
        </Screen>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ModalHeader title="Save your progress" />

      <Screen>
        <View style={{ alignItems: 'center', gap: theme.spacing.xs, marginBottom: theme.spacing.lg }}>
          <BrandMark size={56} />
          <AppText variant="title" center>
            Keep your history safe
          </AppText>
          <AppText variant="callout" tone="secondary" center style={{ maxWidth: 300 }}>
            An account backs up your meals, weigh-ins and goal, and brings them with you to a new
            phone. Everything already on this device stays exactly as it is.
          </AppText>
        </View>

        <View style={{ gap: theme.spacing.sm }}>
          {methods.includes('apple') ? (
            <Button
              title="Continue with Apple"
              icon="logo-apple"
              variant="primary"
              disabled={busy}
              onPress={() => void run('apple', () => auth.signInWithApple!())}
            />
          ) : null}

          {methods.includes('google') ? (
            <Button
              title="Continue with Google"
              icon="logo-google"
              variant="secondary"
              disabled={busy}
              onPress={() => void run('google', () => auth.signInWithGoogle!())}
            />
          ) : null}
        </View>

        {methods.includes('email') ? (
          <View style={{ marginTop: theme.spacing.lg }}>
            <Row gap={theme.spacing.sm} style={{ marginBottom: theme.spacing.md }}>
              <Divider style={{ flex: 1 }} />
              <AppText variant="caption" tone="tertiary">
                or by email
              </AppText>
              <Divider style={{ flex: 1 }} />
            </Row>

            <View style={{ gap: theme.spacing.sm }}>
              <TextField
                value={email}
                onChange={setEmail}
                placeholder="you@example.com"
              />

              {codeSent ? (
                <>
                  <TextField value={code} onChange={setCode} placeholder="6-digit code" />
                  <Button
                    title="Verify code"
                    loading={busy}
                    disabled={code.trim().length < 4}
                    onPress={() =>
                      void run('email', () => auth.verifyEmailCode!(email.trim(), code.trim()))
                    }
                  />
                  <Button
                    title="Send another code"
                    variant="ghost"
                    size="sm"
                    onPress={() => void auth.requestEmailCode!(email.trim())}
                  />
                </>
              ) : (
                <Button
                  title="Email me a code"
                  variant="secondary"
                  loading={busy}
                  disabled={!email.includes('@')}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await auth.requestEmailCode!(email.trim());
                      setCodeSent(true);
                    } catch (error) {
                      Alert.alert(
                        'Couldn’t send the code',
                        error instanceof Error ? error.message : 'Try again in a moment',
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              )}
            </View>
          </View>
        ) : null}

        <Row gap={theme.spacing.xs} style={{ marginTop: theme.spacing.xl, alignItems: 'flex-start' }}>
          <Ionicons
            name="lock-closed-outline"
            size={15}
            color={theme.colors.textTertiary}
            style={{ marginTop: 2 }}
          />
          <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
            Your food and weight data is private to your account. Meal photos stay on this device —
            only the numbers are backed up.
          </AppText>
        </Row>

        <Button
          title="Not now"
          variant="ghost"
          style={{ marginTop: theme.spacing.md }}
          onPress={() => router.back()}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}
