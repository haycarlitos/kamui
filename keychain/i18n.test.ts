import { expect, test } from 'bun:test';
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
