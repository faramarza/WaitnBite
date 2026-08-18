import Constants from 'expo-constants';

/**
 * Reading `expo.extra.waitnbite`.
 *
 * There is a trap here worth naming: **`null` in app.json does not survive as
 * `null`**. Expo serialises unset config values into the bundle as `{}`, which
 * is truthy — so the obvious `if (!value) return null` guard passes an empty
 * object straight into whatever client you were trying not to construct. That
 * crashed the app on boot until this helper existed.
 *
 * So a setting counts as configured only when it is a non-empty string. That
 * also covers the other ways a key ends up meaningless: empty strings, stray
 * whitespace, and unreplaced placeholders.
 */

const PLACEHOLDERS = [
  'your-project',
  'your_project',
  'changeme',
  'todo',
  'xxx',
];

function rawConfig(): Record<string, unknown> {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  return (extra.waitnbite ?? {}) as Record<string, unknown>;
}

/** The value of a config key, or undefined when it isn't meaningfully set. */
export function setting(key: string): string | undefined {
  const value = rawConfig()[key];
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  if (!trimmed) return undefined;

  const lower = trimmed.toLowerCase();
  if (PLACEHOLDERS.some((placeholder) => lower.includes(placeholder))) return undefined;

  return trimmed;
}

export function hasSetting(key: string): boolean {
  return setting(key) !== undefined;
}
