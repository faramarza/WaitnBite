/**
 * Regression tests for the config reader.
 *
 * These exist because of a real crash: `null` values in `app.json → extra` are
 * serialised into the bundle as `{}`, which is truthy. The obvious
 * `if (!value) return null` guard therefore passed an empty object into
 * `createClient`, and the app died on boot with "e.trim is not a function".
 *
 * `expo-constants` is mocked so the config can be varied per test.
 */

let mockExtra: Record<string, unknown> = {};

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { waitnbite: mockExtra } };
    },
  },
}));

import { hasSetting, setting } from '../src/services/config';

describe('config settings', () => {
  afterEach(() => {
    mockExtra = {};
  });

  it('reads a configured string', () => {
    mockExtra = { supabaseUrl: 'https://abc.supabase.co' };
    expect(setting('supabaseUrl')).toBe('https://abc.supabase.co');
    expect(hasSetting('supabaseUrl')).toBe(true);
  });

  it('treats an empty object as unset — this is what `null` becomes in a build', () => {
    mockExtra = { supabaseUrl: {}, supabaseAnonKey: {} };
    expect(setting('supabaseUrl')).toBeUndefined();
    expect(hasSetting('supabaseUrl')).toBe(false);
  });

  it('treats null and undefined as unset', () => {
    mockExtra = { visionApiBaseUrl: null, speechApiBaseUrl: undefined };
    expect(setting('visionApiBaseUrl')).toBeUndefined();
    expect(setting('speechApiBaseUrl')).toBeUndefined();
  });

  it('treats blank and whitespace-only strings as unset', () => {
    mockExtra = { a: '', b: '   ' };
    expect(setting('a')).toBeUndefined();
    expect(setting('b')).toBeUndefined();
  });

  it('ignores unreplaced placeholders', () => {
    mockExtra = { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', k: 'CHANGEME' };
    expect(setting('supabaseUrl')).toBeUndefined();
    expect(setting('k')).toBeUndefined();
  });

  it('trims surrounding whitespace off a real value', () => {
    mockExtra = { revenueCatIosKey: '  appl_abc123  ' };
    expect(setting('revenueCatIosKey')).toBe('appl_abc123');
  });

  it('survives a missing extra block entirely', () => {
    mockExtra = {};
    expect(setting('anything')).toBeUndefined();
    expect(hasSetting('anything')).toBe(false);
  });

  it('rejects non-string types rather than coercing them', () => {
    mockExtra = { port: 8080, flag: true, list: ['a'] };
    expect(setting('port')).toBeUndefined();
    expect(setting('flag')).toBeUndefined();
    expect(setting('list')).toBeUndefined();
  });
});
