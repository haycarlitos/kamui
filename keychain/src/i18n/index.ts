// The keychain's words, in the language the player reads. Every sentence a page shows comes from
// `t`, the active table; the code never writes one inline. A table is one file in this folder,
// registered in TABLES below. See keychain/README.md, "Languages".
//
// `t` is one object whose values are replaced when the language is chosen, so a module that
// imported it reads the chosen language. Read it when drawing, never at module load: a module
// evaluated before `setLocale` would keep English.
import { ar } from './ar';
import { en } from './en';
import { es } from './es';
import type { Strings } from './strings';

export type { Strings };

/** The tables the keychain has, by BCP 47 tag. Adding a language is one file and one line here. */
const TABLES: Record<string, Strings> = { en, es, ar };

/** The languages the keychain speaks, as /config.json lists them (`locales`). */
export const LOCALES: readonly string[] = Object.keys(TABLES);

/** The active table. */
export const t: Strings = { ...en };

let active = 'en';

/** Loads the table for `locale` (one of LOCALES); anything else loads English. */
export function setLocale(locale: string) {
  const table = Object.hasOwn(TABLES, locale) ? TABLES[locale]! : en;
  Object.assign(t, table);
  active = table === en ? 'en' : locale;
}

/** The language of the active table. */
export const currentLocale = () => active;

const RIGHT_TO_LEFT = new Set(['ar', 'he', 'fa', 'ur']);

/** The direction a language is written in: right to left for Arabic, Hebrew, Persian and Urdu, in any region. */
export function directionFor(locale: string): 'rtl' | 'ltr' {
  return RIGHT_TO_LEFT.has((locale.split('-')[0] ?? '').toLowerCase()) ? 'rtl' : 'ltr';
}

/**
 * The table to use: the language the app asked for, then the browser's languages in order, each
 * by its exact tag and then by its base language ("es-MX" finds "es"), and English when none is
 * available. Tags are compared without regard to case.
 */
export function pickLocale(
  requested: string | undefined,
  navigatorLanguages: readonly string[],
  available: readonly string[],
): string {
  const byLower = new Map(available.map((tag) => [tag.toLowerCase(), tag]));
  for (const wanted of [requested, ...navigatorLanguages]) {
    if (!wanted) continue;
    const lower = wanted.toLowerCase();
    const found = byLower.get(lower) ?? byLower.get(lower.split('-')[0] ?? '');
    if (found) return found;
  }
  return 'en';
}

/**
 * Chooses the language before the first page is drawn, and says it on the page: `lang` is the
 * table's, so a screen reader pronounces what is written; `dir` follows the language the app asked
 * for when it gave one, so an app in a right-to-left language opens a keychain laid out the same
 * way, even before the keychain has a table for it (the words then fall back to English), and the
 * table's otherwise (an Arabic browser gets the Arabic table, right to left).
 */
export function applyLocale(requested: string | undefined, navigatorLanguages: readonly string[]) {
  const locale = pickLocale(requested, navigatorLanguages, LOCALES);
  setLocale(locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = directionFor(requested ?? locale);
}
