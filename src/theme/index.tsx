import React, { createContext, useContext, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { darkColors, lightColors, radius, spacing, typeScale, type ThemeColors } from './tokens';

export * from './tokens';

export interface Theme {
  colors: ThemeColors;
  radius: typeof radius;
  spacing: typeof spacing;
  type: typeof typeScale;
  /** Elevation presets. RN shadows differ per platform; these keep it in one place. */
  shadow: (level: 'none' | 'sm' | 'md' | 'lg') => object;
  /** Font stack that keeps numerals aligned in the big readouts. */
  numericFont: object;
}

const ThemeContext = createContext<Theme | null>(null);

function makeShadow(colors: ThemeColors) {
  return (level: 'none' | 'sm' | 'md' | 'lg') => {
    if (level === 'none') return {};
    // Dark surfaces read better with borders than with drop shadows.
    const opacity = colors.scheme === 'dark' ? 0.5 : 0.09;
    const map = {
      sm: { radius: 8, y: 2, elevation: 2 },
      md: { radius: 18, y: 6, elevation: 5 },
      lg: { radius: 34, y: 14, elevation: 12 },
    } as const;
    const s = map[level];
    return Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: opacity,
        shadowRadius: s.radius,
        shadowOffset: { width: 0, height: s.y },
      },
      android: { elevation: s.elevation },
      default: {
        boxShadow: `0 ${s.y}px ${s.radius}px rgba(0,0,0,${opacity})`,
      },
    }) as object;
  };
}

const numericFont = Platform.select({
  ios: { fontVariant: ['tabular-nums'] as const },
  default: {},
}) as object;

export function ThemeProvider({
  children,
  forceScheme,
}: {
  children: React.ReactNode;
  forceScheme?: 'light' | 'dark';
}) {
  const system = useColorScheme();
  const scheme = forceScheme ?? (system === 'light' ? 'light' : 'dark');

  const theme = useMemo<Theme>(() => {
    const colors = scheme === 'light' ? lightColors : darkColors;
    return { colors, radius, spacing, type: typeScale, shadow: makeShadow(colors), numericFont };
  }, [scheme]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
