import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';
import { AppText, Row } from './ui';

/**
 * Form inputs used by onboarding, manual logging and settings.
 * Large touch targets, tabular numerals, and no clinical-looking spreadsheet
 * chrome — the numbers should feel like a readout, not a data-entry grid.
 */

export function NumberField({
  value,
  onChange,
  suffix,
  placeholder,
  autoFocus,
  step = 1,
  min = 0,
  max = 9999,
  decimals = 0,
  style,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  suffix?: string;
  placeholder?: string;
  autoFocus?: boolean;
  step?: number;
  min?: number;
  max?: number;
  decimals?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const [text, setText] = React.useState(value === null ? '' : String(value));

  // Keep the field in step with programmatic changes (steppers, unit switches)
  // without fighting the user mid-edit.
  React.useEffect(() => {
    const parsed = text === '' ? null : Number(text);
    if (value !== parsed) setText(value === null ? '' : formatValue(value, decimals));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: string) => {
    setText(next);
    if (next.trim() === '') {
      onChange(null);
      return;
    }
    const parsed = Number(next.replace(',', '.'));
    if (Number.isFinite(parsed)) onChange(clamp(parsed, min, max));
  };

  const nudge = (delta: number) => {
    const base = value ?? 0;
    onChange(clamp(Number((base + delta).toFixed(decimals)), min, max));
  };

  return (
    <Row
      style={[
        {
          backgroundColor: theme.colors.card,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          paddingHorizontal: theme.spacing.sm,
          height: 66,
        },
        style,
      ]}
    >
      <StepperButton icon="remove" onPress={() => nudge(-step)} />
      <View style={{ flex: 1, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' }}>
        <TextInput
          value={text}
          onChangeText={commit}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textTertiary}
          autoFocus={autoFocus}
          selectTextOnFocus
          style={[
            theme.type.display,
            theme.numericFont,
            { color: theme.colors.text, textAlign: 'center', minWidth: 60, paddingVertical: 0 },
          ]}
        />
        {suffix ? (
          <AppText variant="headline" tone="tertiary" style={{ marginLeft: 6 }}>
            {suffix}
          </AppText>
        ) : null}
      </View>
      <StepperButton icon="add" onPress={() => nudge(step)} />
    </Row>
  );
}

function StepperButton({ icon, onPress }: { icon: 'add' | 'remove'; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Increase' : 'Decrease'}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.bgSunken,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={theme.colors.text} />
    </Pressable>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function OptionList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              padding: theme.spacing.md,
              borderRadius: theme.radius.lg,
              backgroundColor: selected ? theme.colors.accentSoft : theme.colors.card,
              borderWidth: 1,
              borderColor: selected ? theme.colors.accent : theme.colors.border,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            {option.icon ? (
              <Ionicons
                name={option.icon}
                size={20}
                color={selected ? theme.colors.accent : theme.colors.textSecondary}
              />
            ) : null}
            <View style={{ flex: 1 }}>
              <AppText variant="callout" tone={selected ? 'accent' : 'default'}>
                {option.label}
              </AppText>
              {option.description ? (
                <AppText variant="caption" tone="tertiary" style={{ marginTop: 2 }}>
                  {option.description}
                </AppText>
              ) : null}
            </View>
            <Ionicons
              name={selected ? 'radio-button-on' : 'radio-button-off'}
              size={19}
              color={selected ? theme.colors.accent : theme.colors.borderStrong}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  multiline,
  autoFocus,
  onSubmit,
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  autoFocus?: boolean;
  onSubmit?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.textTertiary}
      multiline={multiline}
      autoFocus={autoFocus}
      onSubmitEditing={onSubmit}
      returnKeyType={onSubmit ? 'done' : undefined}
      style={[
        theme.type.body,
        {
          color: theme.colors.text,
          backgroundColor: theme.colors.card,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          padding: theme.spacing.md,
          minHeight: multiline ? 110 : 52,
          textAlignVertical: multiline ? 'top' : 'center',
        },
        style,
      ]}
    />
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatValue(value: number, decimals: number): string {
  return decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
}
