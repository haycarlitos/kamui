// Machine values inside a sentence: an address, a hash, an amount, an origin. In a right-to-left
// language the browser would reorder their characters with the words around them, so each one is
// marked where it is put into the sentence (`ltr`, or `isolate` for a name a site or a wallet
// chose, which may be in any script) and drawn in its own <bdi>: left to right for a machine value,
// in its own direction for a name. The marks are private-use characters that never reach the page:
// the text a reader (or a test) sees is the sentence and the value, nothing in between.

const LTR = '';
const AUTO = '';
const END = '';
const MARKS = /[-]/g;

/** The text without its marks: for a tab title, an attribute or an answer to a site. */
export const plainText = (text: string) => text.replace(MARKS, '');

// A value loses any mark it carries before it is wrapped: a name a site chose could otherwise end
// its own isolation early and run the rest of itself into the sentence around it.

/** A machine value inside a sentence, drawn left to right whatever the page's direction. */
export const ltr = (value: string) => `${LTR}${plainText(value)}${END}`;

/** A name inside a sentence (an app's, a wallet's), drawn in its own direction. */
export const isolate = (value: string) => `${AUTO}${plainText(value)}${END}`;

export type Segment = { text: string; dir?: 'ltr' | 'auto' };

/** The sentence cut into plain text and isolated values, in order. Empty pieces are dropped. */
export function bidiSegments(text: string): Segment[] {
  const segments: Segment[] = [];
  let rest = text;
  while (rest) {
    const open = rest.search(/[]/);
    if (open < 0) {
      segments.push({ text: plainText(rest) });
      break;
    }
    if (open > 0) segments.push({ text: plainText(rest.slice(0, open)) });
    const close = rest.indexOf(END, open + 1);
    const end = close < 0 ? rest.length : close;
    const value = plainText(rest.slice(open + 1, end));
    if (value) segments.push({ text: value, dir: rest[open] === LTR ? 'ltr' : 'auto' });
    rest = rest.slice(end + 1);
  }
  return segments.filter((segment) => segment.text);
}

/** A value in its own <bdi>, left to right unless told otherwise. */
export function bdi(value: string, dir: 'ltr' | 'auto' = 'ltr'): HTMLElement {
  const node = document.createElement('bdi');
  node.setAttribute('dir', dir);
  node.textContent = value;
  return node;
}

/** The nodes that draw a sentence: text nodes, and a <bdi> for each marked value. */
export function textNodes(text: string): Node[] {
  return bidiSegments(text).map((segment) =>
    segment.dir ? bdi(segment.text, segment.dir) : document.createTextNode(segment.text),
  );
}

/**
 * Puts a value a site or a chain wrote in an element as it is. A private-use character in it is the
 * site's data, not a mark: what the reader sees is what is hashed and signed. For values shown on
 * their own (a field of a message, its JSON, a hash); a value inside a sentence goes through `ltr`.
 */
export function literal(node: Element, text: string) {
  node.textContent = text;
}

/** Puts a sentence in an element, its marked values isolated. Plain text is set as it always was. */
export function setText(node: Element, text: string) {
  if (text.search(MARKS) < 0) node.textContent = text;
  else node.replaceChildren(...textNodes(text));
}
