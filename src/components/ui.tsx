import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { useTheme, type StatusTone } from '../theme';
import { toneColor, toneSoftColor } from '../theme/tokens';

/**
 * The shared UI kit.
 *
 * Screens are assembled from these so spacing, radii, type and the status
 * colour scale stay consistent everywhere.
 */

// --- Text -------------------------------------------------------------------

export type TextVariant = keyof ReturnType<typeof useTheme>['type'];

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: 'default' | 'secondary' | 'tertiary' | 'inverse' | 'accent' | StatusTone;
  center?: boolean;
  numeric?: boolean;
}

export function AppText({
  variant = 'body',
  tone = 'default',
  center,
  numeric,
  style,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const color =
    tone === 'secondary'
      ? theme.colors.textSecondary
      : tone === 'tertiary'
        ? theme.colors.textTertiary
        : tone === 'inverse'
          ? theme.colors.textInverse
          : tone === 'accent'
            ? theme.colors.accent
            : tone === 'good' || tone === 'caution' || tone === 'over'
              ? toneColor(theme.colors, tone)
              : theme.colors.text;

  return (
    <Text
      style={[
        theme.type[variant],
        { color },
        center && { textAlign: 'center' },
        numeric && theme.numericFont,
        style,
      ]}
      {...rest}
    />
  );
}

/** Small uppercase label used above every major readout. */
export function Overline({ tone = 'tertiary', style, ...rest }: AppTextProps) {
  const theme = useTheme();
  return <AppText variant="overline" tone={tone} style={[{ marginBottom: theme.spacing.xs }, style]} {...rest} />;
}

// --- Layout -----------------------------------------------------------------

export function Card({
  style,
  padded = true,
  elevation = 'sm',
  ...rest
}: ViewProps & { padded?: boolean; elevation?: 'none' | 'sm' | 'md' | 'lg' }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.card,
          borderRadius: theme.radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
          padding: padded ? theme.spacing.lg : 0,
        },
        theme.shadow(elevation),
        style,
      ]}
      {...rest}
    />
  );
}

export function Row({ style, gap, ...rest }: ViewProps & { gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]} {...rest} />;
}

export function Spacer({ size = 16 }: { size?: number }) {
  return <View style={{ height: size }} />;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border }, style]} />
  );
}

// --- Buttons ----------------------------------------------------------------

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'tonal';

export interface ButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  tone?: StatusTone;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading,
  fullWidth = true,
  style,
  tone,
  disabled,
  onPress,
  ...rest
}: ButtonProps) {
  const theme = useTheme();

  const height = size === 'sm' ? 40 : size === 'lg' ? 60 : 52;
  const accent = tone ? toneColor(theme.colors, tone) : theme.colors.accent;

  const background =
    variant === 'primary'
      ? accent
      : variant === 'tonal'
        ? tone
          ? toneSoftColor(theme.colors, tone)
          : theme.colors.accentSoft
        : variant === 'danger'
          ? theme.colors.overSoft
          : variant === 'secondary'
            ? theme.colors.cardAlt
            : 'transparent';

  const foreground =
    variant === 'primary'
      ? theme.colors.accentText
      : variant === 'danger'
        ? theme.colors.over
        : variant === 'tonal'
          ? accent
          : theme.colors.text;

  const handlePress: PressableProps['onPress'] = (event) => {
    if (variant === 'primary') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.(event);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: loading }}
      disabled={disabled || loading}
      onPress={handlePress}
      style={({ pressed }) => [
        {
          height,
          borderRadius: theme.radius.pill,
          backgroundColor: background,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: size === 'sm' ? 16 : 24,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          borderWidth: variant === 'secondary' ? StyleSheet.hairlineWidth : 0,
          borderColor: theme.colors.borderStrong,
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        variant === 'primary' ? theme.shadow('sm') : null,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={foreground} /> : null}
          <Text
            style={[
              size === 'sm' ? theme.type.caption : theme.type.callout,
              { color: foreground, fontWeight: '700', letterSpacing: 0.1 },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {iconRight ? <Ionicons name={iconRight} size={size === 'sm' ? 16 : 19} color={foreground} /> : null}
        </>
      )}
    </Pressable>
  );
}

// --- Chips / badges ---------------------------------------------------------

export function Chip({
  label,
  tone,
  icon,
  selected,
  onPress,
  style,
}: {
  label: string;
  tone?: StatusTone | 'accent' | 'neutral';
  icon?: keyof typeof Ionicons.glyphMap;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const color =
    tone === 'accent'
      ? theme.colors.accent
      : tone && tone !== 'neutral'
        ? toneColor(theme.colors, tone)
        : theme.colors.textSecondary;
  const background =
    tone === 'accent'
      ? theme.colors.accentSoft
      : tone && tone !== 'neutral'
        ? toneSoftColor(theme.colors, tone)
        : theme.colors.bgSunken;

  const content = (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: theme.radius.pill,
          backgroundColor: selected ? color : background,
          borderWidth: selected ? 0 : StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
        },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={13} color={selected ? theme.colors.textInverse : color} /> : null}
      <Text
        style={[
          theme.type.caption,
          { color: selected ? theme.colors.textInverse : color, fontWeight: '700' },
        ]}
      >
        {label}
      </Text>
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}

export function ProBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: theme.radius.sm,
          backgroundColor: theme.colors.accent,
        },
        style,
      ]}
    >
      <Text style={[theme.type.overline, { color: theme.colors.accentText, fontSize: 10 }]}>PRO</Text>
    </View>
  );
}

// --- Segmented control ------------------------------------------------------

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor: theme.colors.bgSunken,
          borderRadius: theme.radius.pill,
          padding: 4,
          gap: 4,
        },
        style,
      ]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: theme.radius.pill,
              backgroundColor: active ? theme.colors.card : 'transparent',
              alignItems: 'center',
            }}
          >
            <Text
              style={[
                theme.type.caption,
                { color: active ? theme.colors.text : theme.colors.textSecondary, fontWeight: '700' },
              ]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// --- Misc -------------------------------------------------------------------

export function IconCircle({
  name,
  tone = 'accent',
  size = 40,
}: {
  name: keyof typeof Ionicons.glyphMap;
  tone?: StatusTone | 'accent' | 'neutral';
  size?: number;
}) {
  const theme = useTheme();
  const color =
    tone === 'accent'
      ? theme.colors.accent
      : tone === 'neutral'
        ? theme.colors.textSecondary
        : toneColor(theme.colors, tone);
  const background =
    tone === 'accent'
      ? theme.colors.accentSoft
      : tone === 'neutral'
        ? theme.colors.bgSunken
        : toneSoftColor(theme.colors, tone);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={name} size={size * 0.5} color={color} />
    </View>
  );
}

export function ProgressBar({
  progress,
  tone = 'good',
  height = 8,
  style,
}: {
  progress: number;
  tone?: StatusTone;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <View
      style={[
        { height, borderRadius: height / 2, backgroundColor: theme.colors.track, overflow: 'hidden' },
        style,
      ]}
    >
      <View
        style={{
          width: `${clamped * 100}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: toneColor(theme.colors, tone),
        }}
      />
    </View>
  );
}

/** Tappable list row used across Settings and pickers. */
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  onPress,
  right,
  destructive,
  style,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  right?: React.ReactNode;
  destructive?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const body = (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          paddingVertical: theme.spacing.sm,
        },
        style,
      ]}
    >
      {icon ? <IconCircle name={icon} tone={destructive ? 'over' : 'neutral'} size={34} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="callout" tone={destructive ? 'over' : 'default'}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="callout" tone="secondary" numeric>
          {value}
        </AppText>
      ) : null}
      {right}
      {onPress && !right ? (
        <Ionicons name="chevron-forward" size={16} color={theme.colors.textTertiary} />
      ) : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {body}
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: theme.spacing.xl, gap: theme.spacing.sm }}>
      <IconCircle name={icon} tone="neutral" size={56} />
      <AppText variant="headline" center>
        {title}
      </AppText>
      <AppText variant="callout" tone="secondary" center style={{ maxWidth: 280 }}>
        {message}
      </AppText>
      {action ? <View style={{ marginTop: theme.spacing.xs }}>{action}</View> : null}
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
      <AppText variant="overline" tone="tertiary">
        {title}
      </AppText>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button">
          <AppText variant="caption" tone="accent">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </Row>
  );
}

