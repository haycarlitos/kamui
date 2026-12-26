// Times and counts as the pages say them: a moment is relative and absolute at once ("in 48 hours
// (Sat 13 Dec, 14:05)"), a period is in the largest unit that divides it, and a count agrees
// with its noun. The words come from the string table (i18n/), each with the count it agrees with.
import { currentLocale, t } from './i18n';

/**
 * The language numbers and dates are written in: the page's (i18n/index.ts), in the browser's
 * regional variant when the browser has one ("es-MX" for a Mexican browser reading Spanish, "en-GB"
 * for a British one reading English), so a date reads the way the reader is used to.
 */
export function formattingLocale(): string {
  const page = currentLocale();
  const languages = typeof navigator === 'undefined' ? [] : (navigator.languages ?? []);
  return languages.find((tag) => tag.toLowerCase().split('-')[0] === page.toLowerCase().split('-')[0]) ?? page;
}
const numberLocale = formattingLocale;

/**
 * A count or a raw integer in the page's language: its digits, without grouping ("2000", which
 * every language here reads). Exact for a bigint of any size.
 */
export const formatNumber = (value: number | bigint) => new Intl.NumberFormat(numberLocale(), { useGrouping: false }).format(value);

/**
 * A token amount as the SDK's `formatTokenAmount` writes it ("1,234.5"), with the page language's
 * group and decimal separators. The digits and the rounding are the SDK's: only the separators change.
 * A language whose digits are not ASCII (Arabic in some regions writes ١١١١١) keeps the SDK's
 * separators, so an amount never mixes ASCII digits with another script's separators.
 */
export function formatAmount(amount: string): string {
  const parts = new Intl.NumberFormat(numberLocale()).formatToParts(11111.5);
  if (!/^[0-9]+$/.test(parts.find((part) => part.type === 'integer')?.value ?? '')) return amount;
  const group = parts.find((part) => part.type === 'group')?.value ?? ',';
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const [whole = '', fraction] = amount.split('.');
  const grouped = whole.replace(/,/g, group);
  return fraction === undefined ? grouped : `${grouped}${decimal}${fraction}`;
}

const absoluteFormat = (seconds: number): Intl.DateTimeFormatOptions => ({
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  ...(new Date(seconds * 1000).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  hour: '2-digit',
  minute: '2-digit',
});

/** A moment in the user's local time: "Sat 13 Dec, 14:05" (with the year when it is not this one). */
export const localTime = (seconds: number) => new Date(seconds * 1000).toLocaleString(formattingLocale(), absoluteFormat(seconds));

/** A moment with its time zone, for an expiry: "Sat 13 Dec, 14:05 CST". */
export const localTimeWithZone = (seconds: number) => new Date(seconds * 1000).toLocaleString(formattingLocale(), { ...absoluteFormat(seconds), timeZoneName: 'short' });

/** A count with its noun, from the table: `count(2, t.sessionCount)` is "2 sessions". */
export const count = (n: number, words: (count: number, digits: string) => string) => words(n, formatNumber(n));

/** Whether a moment has been reached. */
export const reached = (seconds: number) => seconds - Math.floor(Date.now() / 1000) <= 0;

/** A day in the user's local time: "22 Dec" (with the year when it is not this one). */
export function localDay(seconds: number): string {
  const { day, month, year } = absoluteFormat(seconds);
  return new Date(seconds * 1000).toLocaleDateString(formattingLocale(), { day, month, year });
}

/** A past moment inside a sentence: "22 Dec at 20:24". */
export const localDayAndTime = (seconds: number) =>
  t.dayAtTime(localDay(seconds), new Date(seconds * 1000).toLocaleTimeString(formattingLocale(), { hour: '2-digit', minute: '2-digit' }));

/**
 * The time left until a deadline, rounded down so it never says more than there is: "6 days",
 * "71 hours", "5 minutes". `now` is the chain's clock, not this computer's.
 */
export function timeLeft(seconds: number, now: number): string {
  const left = Math.max(0, seconds - now);
  if (left >= 72 * 3600) return count(Math.floor(left / 86_400), t.days);
  if (left >= 3600) return count(Math.floor(left / 3600), t.hours);
  return count(Math.max(1, Math.floor(left / 60)), t.minutes);
}

/** How far off a moment is: "in 3 minutes", "in 48 hours", "in 7 days", or "now" once reached. */
export function relative(seconds: number): string {
  const left = seconds - Math.floor(Date.now() / 1000);
  if (left <= 0) return t.now;
  if (left < 3600) return count(Math.max(1, Math.ceil(left / 60)), t.inMinutes);
  if (left < 72 * 3600) return count(Math.ceil(left / 3600), t.inHours);
  return count(Math.round(left / 86_400), t.inDays);
}

/** "in 48 hours (Sat 13 Dec, 14:05)", or "now" once the moment has passed. */
export function inWords(seconds: number): string {
  return reached(seconds) ? t.now : t.momentWithTime(relative(seconds), localTime(seconds));
}

/** A period in words: "hour", "2 hours", "24 hours", "7 days", "90 seconds". Said after "every". */
export function durationWords(seconds: number): string {
  if (seconds >= 2 * 86_400 && seconds % 86_400 === 0) return count(seconds / 86_400, t.days);
  if (seconds % 3600 === 0) return seconds === 3600 ? t.oneHour : count(seconds / 3600, t.hours);
  if (seconds % 60 === 0) return seconds === 60 ? t.oneMinute : count(seconds / 60, t.minutes);
  return count(seconds, t.seconds);
}

/** A span so far, in its two largest units: "5 s", "1 min 20 s", "12 min", "1 h 5 min". */
export function elapsedWords(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return t.elapsedSeconds(formatNumber(seconds));
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 ? t.elapsedMinutesSeconds(formatNumber(minutes), formatNumber(seconds % 60)) : t.elapsedMinutes(formatNumber(minutes));
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? t.elapsedHoursMinutes(formatNumber(hours), formatNumber(minutes % 60)) : t.elapsedHours(formatNumber(hours));
}
