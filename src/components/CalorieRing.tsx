import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { budgetTone } from '../domain/budget';
import { formatKcal } from '../domain/units';
import { useTheme } from '../theme';
import { toneColor } from '../theme/tokens';
import { AppText } from './ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The dashboard's answer to "how much can I eat today?".
 *
 * One ring, one colour rule: green inside budget, amber approaching, red at or
 * over. Overage is drawn as a second, inset arc so going over reads as an
 * overflow rather than the ring silently pinning at full.
 */
export function CalorieRing({
  budgetKcal,
  consumedKcal,
  size = 248,
  strokeWidth = 20,
  /** Draws a dashed preview arc for a meal being considered. */
  previewKcal = 0,
}: {
  budgetKcal: number;
  consumedKcal: number;
  size?: number;
  strokeWidth?: number;
  previewKcal?: number;
}) {
  const theme = useTheme();

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const total = consumedKcal + previewKcal;
  const ratio = budgetKcal > 0 ? total / budgetKcal : 0;
  const tone = budgetTone(total, budgetKcal);
  const color = toneColor(theme.colors, tone);

  const progress = useSharedValue(0);
  const overflow = useSharedValue(0);

  useEffect(() => {
    const config = { duration: 750, easing: Easing.out(Easing.cubic) };
    progress.value = withTiming(Math.min(1, Math.max(0, ratio)), config);
    // Overflow arc shows the first full budget's worth of excess.
    overflow.value = withTiming(Math.min(1, Math.max(0, ratio - 1)), config);
  }, [ratio, progress, overflow]);

  const progressProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  const overflowProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - overflow.value),
    opacity: overflow.value > 0 ? 1 : 0,
  }));

  const remaining = budgetKcal - total;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <LinearGradient id="ringGradient" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity="0.75" />
            <Stop offset="1" stopColor={color} stopOpacity="1" />
          </LinearGradient>
        </Defs>

        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={theme.colors.track}
          strokeWidth={strokeWidth}
          fill="none"
        />

        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#ringGradient)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          animatedProps={progressProps}
        />

        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius - strokeWidth - 4}
          stroke={theme.colors.over}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={2 * Math.PI * (radius - strokeWidth - 4)}
          animatedProps={overflowProps}
        />
      </Svg>

      <View style={{ alignItems: 'center', paddingHorizontal: strokeWidth }}>
        <AppText variant="overline" tone="tertiary">
          TODAY’S BUDGET
        </AppText>
        <AppText variant="hero" numeric style={{ marginTop: 2 }}>
          {formatKcal(budgetKcal)}
        </AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: -2 }}>
          calories
        </AppText>

        <View
          style={{
            marginTop: theme.spacing.sm,
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: theme.radius.pill,
            backgroundColor: `${color}1F`,
          }}
        >
          <AppText variant="caption" numeric style={{ color }}>
            {remaining >= 0
              ? `${formatKcal(remaining)} left`
              : `${formatKcal(Math.abs(remaining))} over`}
          </AppText>
        </View>
      </View>
    </View>
  );
}
