import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '../../src/components/Screen';
import {
  AppText,
  Button,
  Card,
  Divider,
  ListRow,
  ProBadge,
  Row,
  SectionHeader,
  SegmentedControl,
} from '../../src/components/ui';
import { ACTIVITY_LEVELS, activityLabel } from '../../src/domain/energy';
import { formatClockTime, formatLongDateWithYear, todayKey } from '../../src/domain/date';
import { formatHeight, formatKcal, formatWeight } from '../../src/domain/units';
import { syncScheduledNotifications } from '../../src/features/notificationPlanner';
import { services } from '../../src/services';
import { LocalSubscriptionService } from '../../src/services/account';
import { syncNow } from '../../src/features/syncController';
import {
  resetEverything,
  setEntitlement,
  setUser,
  updateNotificationPreferences,
  updateProfile,
  updateSettings,
} from '../../src/state/actions';
import { useIsPro } from '../../src/state/entitlements';
import {
  useDailyTarget,
  useForecast,
  usePlan,
  useProfile,
  useSettings,
  useSyncStatus,
  useUser,
} from '../../src/state/hooks';
import { getState } from '../../src/state/store';
import { useTheme } from '../../src/theme';

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const profile = useProfile();
  const settings = useSettings();
  const target = useDailyTarget();
  const forecast = useForecast();
  const isPro = useIsPro();
  const plan = usePlan();
  const today = todayKey();

  if (!profile) return null;

  const toggleNotifications = async (enabled: boolean) => {
    if (enabled) {
      const granted = await services().notifications.requestPermission();
      if (!granted) {
        Alert.alert(
          'Notifications are off',
          'Turn them on in your device settings to get budget and projection updates.',
        );
        return;
      }
    }
    updateNotificationPreferences({ enabled });
    await syncScheduledNotifications(getState(), forecast);
  };

  const confirmReset = () => {
    Alert.alert(
      'Start over?',
      'This clears your profile, meals and weigh-ins on this device. It can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start over',
          style: 'destructive',
          onPress: async () => {
            await resetEverything();
            router.replace('/onboarding');
          },
        },
      ],
    );
  };

  return (
    <Screen bottomInset={12} style={{ paddingTop: insets.top }}>
      <AppText variant="title" style={{ paddingTop: theme.spacing.sm }}>
        Settings
      </AppText>

      {/* Subscription */}
      <View style={{ marginTop: theme.spacing.md }}>
        <Card
          style={
            isPro
              ? undefined
              : { borderColor: theme.colors.accent, borderWidth: 1, backgroundColor: theme.colors.accentSoft }
          }
        >
          <Row style={{ justifyContent: 'space-between' }}>
            <AppText variant="headline">{isPro ? 'Wait ’n Bite Pro' : 'Free plan'}</AppText>
            {isPro ? <ProBadge /> : null}
          </Row>
          <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
            {isPro
              ? 'Unlimited AI scans, voice logging, barcode scanning and live goal forecasting.'
              : 'Manual logging, calorie tracking, weight tracking and 5 AI scans a month.'}
          </AppText>
          <Button
            title={isPro ? 'Manage subscription' : 'See what Pro unlocks'}
            variant={isPro ? 'secondary' : 'primary'}
            style={{ marginTop: theme.spacing.md }}
            onPress={() => router.push('/paywall')}
          />
          {isPro && __DEV__ ? (
            <Button
              title="Reset to free (dev)"
              variant="ghost"
              size="sm"
              style={{ marginTop: theme.spacing.xs }}
              onPress={async () => {
                await new LocalSubscriptionService().downgrade();
                setEntitlement('free');
              }}
            />
          ) : null}
        </Card>
      </View>

      {/* Account & backup */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="ACCOUNT" />
        <AccountCard />
      </View>

      {/* Plan */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="YOUR PLAN" />
        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          <ListRow
            title="Daily calorie target"
            value={`${formatKcal(target)} cal`}
            icon="flame-outline"
            onPress={() => router.push('/goal')}
          />
          <Divider />
          <ListRow
            title="Goal weight"
            value={formatWeight(profile.goalWeightLb, profile.weightUnit, 0)}
            icon="flag-outline"
            onPress={() => router.push('/goal')}
          />
          <Divider />
          <ListRow
            title="Target date"
            value={formatLongDateWithYear(profile.desiredGoalDate, today)}
            icon="calendar-outline"
            onPress={() => router.push('/goal')}
          />
          <Divider />
          <ListRow
            title="Activity level"
            value={activityLabel(profile.activity)}
            icon="walk-outline"
            onPress={() =>
              Alert.alert(
                'Activity level',
                'Pick the closest match. This scales your maintenance estimate.',
                [
                  ...ACTIVITY_LEVELS.map((level) => ({
                    text: level.label,
                    onPress: () => updateProfile({ activity: level.key }),
                  })),
                  { text: 'Cancel', style: 'cancel' as const },
                ],
              )
            }
          />
          <Divider />
          <ListRow
            title="Maintenance estimate"
            value={plan ? `${formatKcal(plan.limits.maintenanceKcal)} cal` : '—'}
            icon="speedometer-outline"
          />
        </Card>
      </View>

      {/* Profile */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="ABOUT YOU" />
        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          <ListRow title="Age" value={`${profile.age}`} icon="person-outline" />
          <Divider />
          <ListRow title="Height" value={formatHeight(profile.heightCm, profile.heightUnit)} icon="resize-outline" />
          <Divider />
          <View style={{ paddingVertical: theme.spacing.sm }}>
            <AppText variant="callout" style={{ marginBottom: theme.spacing.xs }}>
              Units
            </AppText>
            <SegmentedControl
              options={[
                { value: 'lb', label: 'Pounds' },
                { value: 'kg', label: 'Kilograms' },
              ]}
              value={profile.weightUnit}
              onChange={(weightUnit) => updateProfile({ weightUnit })}
            />
          </View>
        </Card>
      </View>

      {/* Notifications */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="NOTIFICATIONS" />
        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          <ListRow
            title="Enable notifications"
            subtitle="Informative nudges only — never guilt trips"
            right={
              <Switch
                value={settings.notifications.enabled}
                onValueChange={(value) => void toggleNotifications(value)}
                trackColor={{ true: theme.colors.accent }}
              />
            }
          />
          {settings.notifications.enabled ? (
            <>
              <Divider />
              <NotificationToggle
                title="Before dinner"
                subtitle="“You have 720 calories available today.”"
                value={settings.notifications.beforeDinner}
                onChange={(beforeDinner) => updateNotificationPreferences({ beforeDinner })}
              />
              <Divider />
              <NotificationToggle
                title="Near your budget"
                subtitle="“You’re at 90% of today’s calorie budget.”"
                value={settings.notifications.nearBudget}
                onChange={(nearBudget) => updateNotificationPreferences({ nearBudget })}
              />
              <Divider />
              <NotificationToggle
                title="Weekly progress"
                subtitle="“You’ve been on target 6 of the last 7 days.”"
                value={settings.notifications.weeklyProgress}
                onChange={(weeklyProgress) => updateNotificationPreferences({ weeklyProgress })}
              />
              <Divider />
              <NotificationToggle
                title="Weigh-in reminder"
                subtitle="A gentle morning prompt"
                value={settings.notifications.weighInReminder}
                onChange={(weighInReminder) => updateNotificationPreferences({ weighInReminder })}
              />
            </>
          ) : null}
        </Card>
      </View>

      {/* Appearance */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="APPEARANCE" />
        <Card>
          <SegmentedControl
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={settings.appearance}
            onChange={(appearance) => updateSettings({ appearance })}
          />
        </Card>
      </View>

      {/* About */}
      <View style={{ marginTop: theme.spacing.lg }}>
        <SectionHeader title="ABOUT" />
        <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
          <View style={{ paddingVertical: theme.spacing.sm }}>
            <Row gap={theme.spacing.xs} style={{ alignItems: 'flex-start' }}>
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={theme.colors.textTertiary}
                style={{ marginTop: 2 }}
              />
              <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>
                Wait ’n Bite gives general estimates based on population formulas. It isn’t medical
                advice and doesn’t diagnose or treat anything. Talk to a clinician before making a
                significant change — especially if you have a history of disordered eating.
              </AppText>
            </Row>
          </View>
          <Divider />
          <ListRow title="Version" value="1.0.0" />
          <Divider />
          <ListRow title="Start over" subtitle="Clear all data on this device" destructive icon="trash-outline" onPress={confirmReset} />
        </Card>
      </View>
    </Screen>
  );
}

function NotificationToggle({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      right={<Switch value={value} onValueChange={onChange} trackColor={{ true: theme.colors.accent }} />}
    />
  );
}

/**
 * Account and backup.
 *
 * Signed out is a legitimate, permanent state — this says what the user is
 * missing without nagging, and shows plainly that data currently lives only on
 * this device.
 */
function AccountCard() {
  const theme = useTheme();
  const router = useRouter();
  const user = useUser();
  const sync = useSyncStatus();
  const signedIn = Boolean(user && !user.isAnonymous);

  const signOut = () => {
    Alert.alert(
      'Sign out?',
      'Your data stays on this device. Sign back in on any phone to restore it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            await services().auth.signOut();
            setUser(await services().auth.currentUser());
          },
        },
      ],
    );
  };

  if (!signedIn) {
    return (
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <AppText variant="headline">Not signed in</AppText>
          <Ionicons name="cloud-offline-outline" size={20} color={theme.colors.textTertiary} />
        </Row>
        <AppText variant="callout" tone="secondary" style={{ marginTop: theme.spacing.xs }}>
          Everything is stored on this device only. If you lose the phone or reinstall the app, your
          history goes with it.
        </AppText>
        <Button
          title="Save my progress"
          style={{ marginTop: theme.spacing.md }}
          onPress={() => router.push('/account/sign-in')}
        />
      </Card>
    );
  }

  return (
    <Card padded={false} style={{ paddingHorizontal: theme.spacing.lg }}>
      <ListRow
        title={user?.email ?? user?.displayName ?? 'Signed in'}
        subtitle="Backed up and syncing"
        icon="cloud-done-outline"
      />
      <Divider />
      <ListRow
        title="Sync now"
        value={
          sync.state === 'syncing'
            ? 'Syncing…'
            : sync.state === 'error'
              ? 'Failed'
              : sync.lastSyncedAt
                ? formatClockTime(sync.lastSyncedAt)
                : 'Never'
        }
        icon="sync-outline"
        onPress={() => void syncNow({ force: true })}
      />
      {sync.state === 'error' && sync.error ? (
        <AppText variant="caption" tone="over" style={{ paddingBottom: theme.spacing.sm }}>
          {sync.error}
        </AppText>
      ) : null}
      <Divider />
      <ListRow title="Sign out" icon="log-out-outline" onPress={signOut} />
    </Card>
  );
}
