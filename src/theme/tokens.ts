/**
 * Wait 'n Bite design tokens.
 *
 * The visual identity is built around "the pause": a calm, dark-leaning surface,
 * one warm ember accent for the moment of decision, and a single traffic-light
 * scale (green / amber / red) that is used *only* for budget status so the colour
 * always means the same thing.
 */

export const palette = {
  // Warm ember — the brand accent, used for the decision moment.
  ember50: '#FFF3EA',
  ember100: '#FFE0CB',
  ember300: '#FFB27A',
  ember500: '#FF7A29',
  ember600: '#EE6410',
  ember700: '#C24C08',

  // Ink — cool near-black used for premium dark surfaces.
  ink900: '#0B0E13',
  ink800: '#12161D',
  ink700: '#191E27',
  ink600: '#232936',
  ink500: '#333B4A',
  ink400: '#4B5568',
  ink300: '#6C778C',
  ink200: '#9AA3B5',
  ink100: '#C9CFDA',
  ink50: '#E8EBF0',

  paper: '#FFFFFF',
  paperAlt: '#F6F7FA',
  paperSunken: '#EEF0F5',

  // Status scale — budget only.
  green600: '#0F9D58',
  green500: '#22B573',
  green100: '#DAF5E8',
  amber600: '#C98200',
  amber500: '#F1A81E',
  amber100: '#FDF0D5',
  red600: '#D03A3F',
  red500: '#E5484D',
  red100: '#FBE0E1',

  // Trend/plot accents.
  blue500: '#3D7DFF',
  violet500: '#8B6BFF',
} as const;

export type StatusTone = 'good' | 'caution' | 'over';

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 40,
} as const;

export const typeScale = {
  hero: { fontSize: 56, lineHeight: 60, fontWeight: '800' as const, letterSpacing: -1.6 },
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' as const, letterSpacing: -0.8 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const, letterSpacing: -0.4 },
  headline: { fontSize: 19, lineHeight: 25, fontWeight: '700' as const, letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '500' as const, letterSpacing: -0.1 },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const, letterSpacing: -0.1 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const, letterSpacing: 0 },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '800' as const, letterSpacing: 1.2 },
} as const;

export interface ThemeColors {
  scheme: 'light' | 'dark';
  bg: string;
  bgElevated: string;
  bgSunken: string;
  card: string;
  cardAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  good: string;
  goodSoft: string;
  caution: string;
  cautionSoft: string;
  over: string;
  overSoft: string;
  track: string;
  plot: string;
  plotSoft: string;
  overlay: string;
}

export const lightColors: ThemeColors = {
  scheme: 'light',
  bg: palette.paperAlt,
  bgElevated: palette.paper,
  bgSunken: palette.paperSunken,
  card: palette.paper,
  cardAlt: '#FBFCFE',
  border: '#E3E7EE',
  borderStrong: '#CFD5E0',
  text: palette.ink900,
  textSecondary: palette.ink400,
  textTertiary: palette.ink300,
  textInverse: palette.paper,
  accent: palette.ember600,
  accentSoft: palette.ember50,
  accentText: palette.paper,
  good: palette.green600,
  goodSoft: palette.green100,
  caution: palette.amber600,
  cautionSoft: palette.amber100,
  over: palette.red600,
  overSoft: palette.red100,
  track: '#E6EAF1',
  plot: palette.ink900,
  plotSoft: '#DFE4EC',
  overlay: 'rgba(11,14,19,0.45)',
};

export const darkColors: ThemeColors = {
  scheme: 'dark',
  bg: palette.ink900,
  bgElevated: palette.ink800,
  bgSunken: '#070A0E',
  card: palette.ink800,
  cardAlt: palette.ink700,
  border: '#242B36',
  borderStrong: '#333C4A',
  text: '#F4F6FA',
  textSecondary: palette.ink200,
  textTertiary: palette.ink300,
  textInverse: palette.ink900,
  accent: palette.ember500,
  accentSoft: 'rgba(255,122,41,0.14)',
  accentText: palette.ink900,
  good: palette.green500,
  goodSoft: 'rgba(34,181,115,0.16)',
  caution: palette.amber500,
  cautionSoft: 'rgba(241,168,30,0.16)',
  over: palette.red500,
  overSoft: 'rgba(229,72,77,0.16)',
  track: '#232A36',
  plot: '#F4F6FA',
  plotSoft: '#2B3340',
  overlay: 'rgba(0,0,0,0.6)',
};

export function toneColor(colors: ThemeColors, tone: StatusTone): string {
  return tone === 'good' ? colors.good : tone === 'caution' ? colors.caution : colors.over;
}

export function toneSoftColor(colors: ThemeColors, tone: StatusTone): string {
  return tone === 'good' ? colors.goodSoft : tone === 'caution' ? colors.cautionSoft : colors.overSoft;
}
