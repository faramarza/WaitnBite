/**
 * Day keys.
 *
 * Everything in Wait 'n Bite is bucketed by *local calendar day*, stored as an
 * ISO-ish `YYYY-MM-DD` string. Using a string key (rather than a timestamp)
 * keeps day maths free of timezone drift when data is persisted and re-read.
 */

export type DayKey = string;

const MS_PER_DAY = 86_400_000;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): DayKey {
  return toDayKey(now);
}

/**
 * Whether a string is a usable day key.
 *
 * Day keys arrive from persisted storage and from synced rows, so they are not
 * guaranteed to be well-formed. Left unchecked, a malformed one propagates as a
 * NaN date and surfaces to the user as literal "undefined NaN".
 */
export function isValidDayKey(key: unknown): key is DayKey {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return !Number.isNaN(fromDayKey(key).getTime());
}

/** Parses a day key into a local `Date` at midnight. */
export function fromDayKey(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(key: DayKey, days: number): DayKey {
  const date = fromDayKey(key);
  date.setDate(date.getDate() + days);
  return toDayKey(date);
}

/**
 * Whole days from `a` to `b`; negative when `b` is earlier.
 * A malformed key yields 0 rather than NaN — a NaN here would spread silently
 * through the forecast instead of failing where it started.
 */
export function daysBetween(a: DayKey, b: DayKey): number {
  const from = fromDayKey(a).getTime();
  const to = fromDayKey(b).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / MS_PER_DAY);
}

export function isBefore(a: DayKey, b: DayKey): boolean {
  return a < b;
}

export function clampDayKey(key: DayKey, min: DayKey, max: DayKey): DayKey {
  return key < min ? min : key > max ? max : key;
}

/** Shown in place of a date we can't parse. */
const INVALID_DATE_LABEL = '—';

/** "October 14" — the app's default long-date voice. */
export function formatLongDate(key: DayKey): string {
  if (!isValidDayKey(key)) return INVALID_DATE_LABEL;
  const d = fromDayKey(key);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "October 14, 2026" — used when the date is more than ~10 months out. */
export function formatLongDateWithYear(key: DayKey, reference: DayKey = todayKey()): string {
  if (!isValidDayKey(key)) return INVALID_DATE_LABEL;
  const d = fromDayKey(key);
  const sameYearish = Math.abs(daysBetween(reference, key)) < 300;
  return sameYearish ? formatLongDate(key) : `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatShortDate(key: DayKey): string {
  if (!isValidDayKey(key)) return INVALID_DATE_LABEL;
  const d = fromDayKey(key);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function formatWeekday(key: DayKey): string {
  if (!isValidDayKey(key)) return INVALID_DATE_LABEL;
  return WEEKDAYS[fromDayKey(key).getDay()];
}

/** "Today", "Yesterday", or a short date. */
export function formatRelativeDay(key: DayKey, reference: DayKey = todayKey()): string {
  // Without this an unparseable key would read as "Today" — daysBetween
  // returns 0 for it.
  if (!isValidDayKey(key)) return INVALID_DATE_LABEL;
  const diff = daysBetween(reference, key);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff > -7 && diff < 0) return formatWeekday(key);
  return formatShortDate(key);
}

/**
 * A bare duration phrase: "5 days", "3 weeks", "7 months".
 *
 * Deliberately free of hedging words — callers add "about" where it fits, so we
 * never end up saying "about about 7 months".
 */
export function describeDayDelta(days: number): string {
  const n = Math.abs(Math.round(days));
  if (n === 0) return 'no change';
  if (n === 1) return '1 day';
  if (n < 14) return `${n} days`;
  const weeks = Math.round(n / 7);
  if (weeks < 9) return `${weeks} weeks`;
  const months = Math.round(n / 30);
  return months <= 1 ? '1 month' : `${months} months`;
}

export function formatClockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return INVALID_DATE_LABEL;
  let hours = d.getHours();
  const minutes = pad(d.getMinutes());
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
}

/** Last `count` day keys ending at `end` (inclusive), oldest first. */
export function lastDays(end: DayKey, count: number): DayKey[] {
  const out: DayKey[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(addDays(end, -i));
  return out;
}
