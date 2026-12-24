import { afterAll, beforeAll, expect, test } from 'bun:test';
import { bidiSegments, isolate, literal, ltr, plainText, setText } from './src/bidi';
import { setLocale } from './src/i18n';
import { formatAmount, formatNumber } from './src/time';

// The unit tests run without a browser: a document just large enough for setText.
class FakeNode {
  text: string;
  attributes: Record<string, string> = {};
  children: FakeNode[] = [];
  constructor(
    readonly tag: string,
    text = '',
  ) {
    this.text = text;
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
  set textContent(value: string) {
    this.text = value;
  }
  replaceChildren(...children: FakeNode[]) {
    this.children = children;
  }
}
const element = (tag: string) => new FakeNode(tag);
const saved = (globalThis as { document?: unknown }).document;
beforeAll(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: element,
    createTextNode: (text: string) => new FakeNode('#text', text),
  };
});
afterAll(() => {
  (globalThis as { document?: unknown }).document = saved;
});

const felt = '0x04a1b2c3…d4e5f6';

test('a felt inside a right-to-left sentence is drawn in a bdi, left to right', () => {
  const paragraph = element('p');
  setText(paragraph as unknown as Element, `الحساب ${ltr(felt)} جاهز`);
  expect(paragraph.children.map((child) => child.tag)).toEqual(['#text', 'bdi', '#text']);
  const value = paragraph.children[1]!;
  expect(value.attributes.dir).toBe('ltr');
  expect(value.text).toBe(felt);
  expect(paragraph.children.map((child) => child.text).join('')).toBe(`الحساب ${felt} جاهز`);
});

test('a name keeps its own direction, and plain text is set as it always was', () => {
  const paragraph = element('p');
  setText(paragraph as unknown as Element, `It calls itself "${isolate('لعبة')}".`);
  expect(paragraph.children[1]!.attributes.dir).toBe('auto');
  const plain = element('p');
  setText(plain as unknown as Element, 'Nothing to isolate.');
  expect(plain.text).toBe('Nothing to isolate.');
  expect(plain.children).toEqual([]);
});

test('the marks never reach the text a reader sees', () => {
  const text = `Send ${ltr('1.5 STRK')} to ${ltr(felt)}.`;
  expect(plainText(text)).toBe(`Send 1.5 STRK to ${felt}.`);
  expect(bidiSegments(text)).toEqual([
    { text: 'Send ' },
    { text: '1.5 STRK', dir: 'ltr' },
    { text: ' to ' },
    { text: felt, dir: 'ltr' },
    { text: '.' },
  ]);
  expect(bidiSegments(ltr(''))).toEqual([]);
});

test('a value cannot close its own isolation', () => {
  // A site calls itself by a name that carries the closing mark and then a right-to-left override.
  const name = 'Game\uE002\u202Eemag';
  const paragraph = element('p');
  setText(paragraph as unknown as Element, `It calls itself "${isolate(name)}".`);
  expect(paragraph.children.map((child) => child.tag)).toEqual(['#text', 'bdi', '#text']);
  const value = paragraph.children[1]!;
  expect(value.attributes.dir).toBe('auto');
  expect(value.text).toBe('Game\u202Eemag');
  expect(paragraph.children[2]!.text).toBe('".');
  // The same for a machine value: the marks never come from the value.
  expect(bidiSegments(ltr('0x1\uE000\uE001\uE002'))).toEqual([{ text: '0x1', dir: 'ltr' }]);
});

test('numbers keep their digits and the SDK rounding; only separators follow the language', () => {
  expect(formatNumber(2000)).toBe('2000');
  expect(formatNumber(1500000000000000000n)).toBe('1500000000000000000');
  expect(formatAmount('1,234,567.000001')).toBe('1,234,567.000001');
  expect(formatAmount('12')).toBe('12');
});

test('an amount keeps the SDK separators in a language whose digits are not ASCII', () => {
  try {
    setLocale('es');
    expect(formatAmount('1,234,567.000001')).toBe('1.234.567,000001');
    setLocale('ar');
    // Counts are Intl's digits for Arabic, which depend on the ICU data (Arabic-Indic in Bun,
    // Western in Chrome). An amount keeps the SDK's ASCII digits, so with Arabic-Indic digits it
    // keeps the SDK's separators too.
    const digits = new Intl.NumberFormat('ar', { useGrouping: false }).format(2000);
    expect(formatNumber(2000)).toBe(digits);
    if (digits !== '2000') expect(formatAmount('1,234,567.000001')).toBe('1,234,567.000001');
  } finally {
    setLocale('en');
  }
});

test('a value a site wrote keeps a private-use character: it is data, not a mark', () => {
  const node = new FakeNode('code');
  const value = 'order\uE00242';
  literal(node as unknown as Element, value);
  expect(node.text).toBe(value);
  expect(node.children).toHaveLength(0);
  // The same value through setText would lose the character and draw two pieces.
  const sentence = new FakeNode('p');
  setText(sentence as unknown as Element, value);
  expect(sentence.text === value).toBe(false);
});
