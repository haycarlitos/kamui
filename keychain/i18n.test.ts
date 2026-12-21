import { expect, test } from 'bun:test';
import { directionFor, pickLocale } from './src/i18n';
import { en } from './src/i18n/en';
import type { Strings } from './src/i18n/strings';

// Each value as a reader would see it: a function is called with a sample for every parameter.
const rendered = (table: Strings) =>
  Object.entries(table).map(([key, value]) => {
    if (typeof value === 'string') return [key, value] as const;
    const call = value as (...args: unknown[]) => unknown;
    return [key, call(...Array.from({ length: call.length }, () => 2))] as const;
  });

test('every English value is a non-empty string, or a function that makes one', () => {
  for (const [key, value] of Object.entries(en)) {
    expect(typeof value === 'string' || typeof value === 'function', key).toBe(true);
  }
  for (const [key, text] of rendered(en)) {
    expect(typeof text, key).toBe('string');
    expect((text as string).trim().length > 0, key).toBe(true);
  }
});

test('no English sentence uses an em dash or an en dash', () => {
  for (const [key, text] of rendered(en)) expect(/[–—]/.test(text as string), key).toBe(false);
});

test('the language is the app one, then the browser ones, each by exact tag then base language, then English', () => {
  const available = ['en', 'es', 'pt-BR'];
  expect(pickLocale('es', ['en-US'], available)).toBe('es');
  expect(pickLocale('es-MX', [], available)).toBe('es');
  expect(pickLocale('pt-BR', [], available)).toBe('pt-BR');
  expect(pickLocale('PT-br', [], available)).toBe('pt-BR');
  expect(pickLocale('pt', [], available)).toBe('en');
  expect(pickLocale(undefined, ['fr-FR', 'es-AR', 'en'], available)).toBe('es');
  expect(pickLocale('xx', ['en-US'], available)).toBe('en');
  expect(pickLocale('xx', ['es-CO'], available)).toBe('es');
  expect(pickLocale(undefined, [], available)).toBe('en');
  expect(pickLocale('', ['th-TH', 'vi'], available)).toBe('en');
});

test('Arabic, Hebrew, Persian and Urdu are written right to left, in any region', () => {
  for (const tag of ['ar', 'ar-EG', 'he', 'he-IL', 'fa', 'fa-IR', 'ur', 'ur-PK', 'AR'])
    expect(directionFor(tag)).toBe('rtl');
  for (const tag of ['en', 'es-MX', 'th', 'vi', 'xx', '', 'arn', 'heb']) expect(directionFor(tag)).toBe('ltr');
});
