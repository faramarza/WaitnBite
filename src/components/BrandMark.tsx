import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '../theme';
import { AppText } from './ui';

/**
 * The Wait 'n Bite mark: a plate ring with a pause glyph inside it.
 *
 * The ring is the plate; the two bars are the beat you take before deciding.
 * The ring is deliberately left open at the top-right — the meal isn't logged
 * until you say so.
 */
export function BrandMark({ size = 88 }: { size?: number }) {
  const theme = useTheme();
  const stroke = size * 0.075;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const barWidth = size * 0.1;
  const barHeight = size * 0.3;

  return (
    <Svg width={size} height={size}>
      <Defs>
        <LinearGradient id="brandRing" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor={theme.colors.accent} stopOpacity="0.55" />
          <Stop offset="1" stopColor={theme.colors.accent} stopOpacity="1" />
        </LinearGradient>
      </Defs>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="url(#brandRing)"
        strokeWidth={stroke}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${circumference * 0.78} ${circumference}`}
        transform={`rotate(-215 ${size / 2} ${size / 2})`}
      />
      <Rect
        x={size / 2 - barWidth * 1.45}
        y={size / 2 - barHeight / 2}
        width={barWidth}
        height={barHeight}
        rx={barWidth / 2}
        fill={theme.colors.accent}
      />
      <Rect
        x={size / 2 + barWidth * 0.45}
        y={size / 2 - barHeight / 2}
        width={barWidth}
        height={barHeight}
        rx={barWidth / 2}
        fill={theme.colors.accent}
      />
    </Svg>
  );
}

export function BrandLockup({ size = 88, tagline = true }: { size?: number; tagline?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
      <BrandMark size={size} />
      <AppText variant="display" center>
        Wait ’n Bite
      </AppText>
      {tagline ? (
        <AppText variant="callout" tone="secondary" center>
          Can I afford this meal?
        </AppText>
      ) : null}
    </View>
  );
}
