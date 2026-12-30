// Small DOM helpers. Everything a site or a token supplies is written with textContent, never as HTML.
import { statusLine, view } from './context';
import { explain, short } from './explain';
import { bdi, literal, ltr, setText, textNodes } from './bidi';
import { t } from './i18n';
import { OWNER_KINDS } from '../../sdk/src';

export { short };

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) setText(node, text);
  if (className) node.className = className;
  return node;
}

/** The line under every page ("Your account on Starknet"), from index.html. */
const underPage = document.querySelector('footer.on-starknet');

/**
 * Draws a page. A page drawn is a wait over, so the status line is cleared with it. On a page with
 * a bar of `actions`, the status line sits in the bar, over the buttons it speaks for, and the
 * line under the page comes before the bar, which stays at the foot of the window.
 */
export function show(...nodes: Node[]) {
  view.replaceChildren(...nodes);
  statusLine.textContent = '';
  const bar = view.querySelector(':scope > .actions');
  document.body.classList.toggle('with-actions', !!bar);
  if (bar) {
    bar.prepend(statusLine);
    if (underPage) bar.before(underPage);
  } else {
    view.after(statusLine);
    if (underPage) document.body.append(underPage);
  }
}

/**
 * The page's decision, last on the page and always in sight: it sticks to the foot of the window
 * while the page scrolls (style.css). Inside the page, so `button` and `showError` find it.
 */
export function actions(...controls: Node[]): HTMLElement {
  const bar = el('div', '', 'actions');
  bar.append(...controls);
  return bar;
}

/**
 * Keeps `control` disabled until the reader has come to the end of `end`: its last line has been
 * over the bar of `actions`, inside the window. For a decision that is always in sight, about
 * something that may not be. Call it once the page is drawn; what already fits holds nothing.
 */
export function holdUntilSeen(control: HTMLButtonElement, end: Element | undefined) {
  if (!end) return;
  control.dataset.unread = 'true';
  control.disabled = true;
  const listening = new AbortController();
  // Not only a scroll shows the end: a turned phone, a larger window or a part that closes does too.
  const resized = new ResizeObserver(() => check());
  const stop = () => {
    listening.abort();
    resized.disconnect();
  };
  const check = () => {
    const bar = control.closest('.actions');
    if (!control.isConnected || !bar) return stop();
    const visibleTo = Math.min(bar.getBoundingClientRect().top, window.innerHeight);
    if (end.getBoundingClientRect().bottom > visibleTo + 1) return;
    stop();
    delete control.dataset.unread;
    // While another button of the page runs, that one gives the buttons back.
    control.disabled = !!view.querySelector('button[data-running="true"]');
  };
  window.addEventListener('scroll', check, { passive: true, signal: listening.signal });
  window.addEventListener('resize', check, { signal: listening.signal });
  resized.observe(view);
  check();
}

/** Something that opens on a click: `summary` is always in sight, `inside` once opened. */
export function fold(summary: string | Node, inside: Node[], className = 'fold'): HTMLDetailsElement {
  const node = el('details', '', className);
  const head = el('summary');
  head.append(typeof summary === 'string' ? el('span', summary) : summary);
  const body = el('div', '', 'inside');
  body.append(...inside);
  node.append(head, body);
  return node;
}

/** Decorative line icons: a coin for a call a spending limit covers, an arrow for any other. */
const ICONS = { coin: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', call: 'M5 12h13M12.5 6.5 18 12l-5.5 5.5' };

export function icon(name: keyof typeof ICONS): SVGSVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('class', `icon ${name}`);
  node.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  node.append(path);
  return node;
}

export const status = (text: string) => setText(statusLine, text);

/** Where a transaction can be looked at, per network. Compared by value: a chain id may be padded. */
const EXPLORERS: Record<string, string> = {
  [BigInt('0x534e5f4d41494e').toString()]: 'https://voyager.online/tx/',
  [BigInt('0x534e5f5345504f4c4941').toString()]: 'https://sepolia.voyager.online/tx/',
};

/** The network a chain id names, as the pages say it: "Starknet mainnet", "Starknet Sepolia (testnet)". */
export function networkName(chainId: string): string {
  try {
    const value = BigInt(chainId);
    if (value === BigInt('0x534e5f4d41494e')) return t.networkMainnet;
    if (value === BigInt('0x534e5f5345504f4c4941')) return t.networkSepolia;
  } catch { /* not a chain id */ }
  return t.networkOther(ltr(chainId));
}

/**
 * The shortened transaction hash, linked to the network's explorer when there is one for it. The
 * hash keeps its left-to-right order inside a right-to-left sentence.
 */
export function transactionLink(chainId: string, hash: string): Node {
  let explorer: string | undefined;
  try {
    explorer = EXPLORERS[BigInt(chainId).toString()];
  } catch { /* not a chain id: no link */ }
  if (!explorer) {
    const node = el('span');
    node.append(t.transactionWord, ' ', code(short(hash)));
    node.title = hash;
    return node;
  }
  const link = el('a');
  link.append(t.transactionWord, ' ', bdi(short(hash)));
  link.href = `${explorer}${hash}`;
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.title = hash;
  return link;
}

/**
 * Warns before the tab is closed or left while work that must not be interrupted runs (proving,
 * a submission). Returns the function that lifts the warning. Browsers show their own wording.
 */
export function guardLeaving(): () => void {
  const warn = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', warn);
  return () => window.removeEventListener('beforeunload', warn);
}

/** The full value in a code element, with a button that copies it. For the account's address. */
export function copyable(value: string): Node {
  const cell = el('span');
  const copy = button(t.copy, async (): Promise<false> => {
    await navigator.clipboard.writeText(value);
    status(t.addressCopied);
    return false;
  });
  cell.append(code(value), ' ', copy);
  return cell;
}

let done: HTMLElement | null = null;

/**
 * What just succeeded, for the next page to show once: one line, with the transaction linked to
 * the explorer when there was one. Pages that redraw after an action take it with `takeDone`.
 */
export function noteDone(text: string, transaction?: { hash: string; chainId: string }) {
  const node = el('div', '', 'done');
  node.setAttribute('role', 'status');
  const line = el('p', text);
  if (transaction) line.append(' ', transactionLink(transaction.chainId, transaction.hash));
  node.append(line);
  done = node;
}

/**
 * Adds a line under the success line set last, for something worth knowing with it (a hint, not a
 * failure). The line may come after a page has taken the success line and shows it.
 */
export function noteAlsoLater(): (text: string) => void {
  const node = done;
  return (text) => node?.append(el('p', text, 'note'));
}

export function takeDone(): Node | null {
  const node = done;
  done = null;
  return node;
}

/**
 * An error as the page shows it: what happened and what to do next (explain.ts), with the text
 * the error carried under a collapsed "Details" for support. Announced to screen readers.
 */
export function errorNode(error: unknown): HTMLElement {
  const explained = explain(error);
  const box = el('div', '', 'error');
  box.setAttribute('role', 'alert');
  box.append(el('p', explained.title));
  if (explained.detail) box.append(el('p', explained.detail, 'note'));
  if (explained.raw && explained.raw !== explained.title) {
    const details = el('details');
    details.append(el('summary', t.details), code(explained.raw));
    box.append(details);
  }
  return box;
}

/** Removes the errors shown so far: a new one replaces them, so they never stack. */
export function clearErrors() {
  for (const node of view.querySelectorAll('.error[role="alert"]')) node.remove();
}

/**
 * Shows one error, right after the control that was clicked (past the buttons it sits with, so a
 * row of buttons stays together), or at the top of the page when that control is gone. In a bar
 * of `actions` it goes over the buttons, where it does not push them out of the window.
 */
export function showError(error: unknown, near?: Element | null) {
  clearErrors();
  const box = errorNode(error);
  const bar = near?.closest('.actions');
  if (bar && view.contains(bar)) {
    bar.prepend(box);
  } else if (near && view.contains(near)) {
    let anchor: Element = near;
    while (anchor.nextElementSibling instanceof HTMLButtonElement) anchor = anchor.nextElementSibling;
    anchor.after(box);
  } else {
    view.prepend(box);
  }
}

/**
 * "Continue with <service>", the main action of a sign-in. Apple's design rules allow its button in
 * black or white only (style.css); the others share the look of the page.
 */
export function signInButton(via: string, label: string, onClick: () => void | false | Promise<void | false>): HTMLButtonElement {
  const node = button(label, onClick, true);
  node.classList.add(`via-${via}`);
  return node;
}

/**
 * A button that disables every button on the page while its action runs. An action normally
 * ends by drawing another page or leaving this one. One that does neither (a declined
 * confirmation, a download) returns false, and the buttons work again, but for one that still
 * waits for the page to be read (`holdUntilSeen`).
 */
export function button(label: string, onClick: () => void | false | Promise<void | false>, primary = false): HTMLButtonElement {
  const node = el('button', label, primary ? 'primary' : '');
  const enable = () => {
    for (const b of view.querySelectorAll('button')) b.disabled = b.dataset.unread === 'true';
  };
  node.onclick = async () => {
    if (node.dataset.running === 'true') return;
    node.dataset.running = 'true';
    node.setAttribute('aria-busy', 'true');
    for (const b of view.querySelectorAll('button')) b.disabled = true;
    let handedBack = false;
    try {
      if ((await onClick()) === false) handedBack = true;
    } catch (error) {
      status('');
      showError(error, node);
      handedBack = true;
    } finally {
      delete node.dataset.running;
      node.removeAttribute('aria-busy');
    }
    if (handedBack) enable();
  };
  return node;
}

/**
 * Asks the user to confirm, inside the page. Not `window.confirm`: embedded browsers and webviews
 * often suppress native dialogs and answer "cancel" without showing anything, which made these
 * buttons do nothing there. Shown under the button that asked; resolves when one is chosen.
 */
export const ask = async (question: string, yes: string): Promise<boolean> => (await choose(question, [[yes, true]])) ?? false;

/** `ask` with more than one way to say yes, the first the default. Null when the user cancels. */
export function choose<T>(question: string, ways: readonly [label: string, value: T][]): Promise<T | null> {
  // A button whose action already runs is disabled and has lost the focus: it still says so itself.
  const focused = document.activeElement;
  const asker = focused instanceof HTMLButtonElement && view.contains(focused) ? focused : view.querySelector<HTMLButtonElement>('button[data-running="true"]');
  const box = el('div', '', 'confirm');
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-label', t.confirm);
  const text = el('p', question);
  text.id = 'confirm-question';
  box.setAttribute('aria-describedby', text.id);
  const accepts = ways.map(([label], index) => el('button', label, index ? '' : 'primary'));
  const cancel = el('button', t.cancel);
  box.append(text, ...accepts, cancel);
  if (asker) asker.after(box);
  else view.append(box);
  cancel.focus();
  return new Promise((resolve) => {
    const answer = (value: T | null) => {
      box.remove();
      resolve(value);
      // Focus goes back to the button that asked, once the page has enabled it again (a declined
      // confirmation) and if it is still on the page (an accepted one usually redraws it).
      setTimeout(() => {
        if (asker?.isConnected && !asker.disabled) asker.focus();
      }, 0);
    };
    accepts.forEach((accept, index) => (accept.onclick = () => answer(ways[index]![1])));
    cancel.onclick = () => answer(null);
  });
}

export function table(headers: string[], rows: (string | Node)[][]): HTMLTableElement {
  const node = el('table');
  if (headers.length) {
    const head = el('tr');
    for (const header of headers) head.append(el('th', header));
    node.append(head);
  }
  for (const row of rows) {
    const tr = el('tr');
    for (const cell of row) {
      const td = el('td');
      if (typeof cell === 'string') td.append(...textNodes(cell));
      else td.append(cell);
      tr.append(td);
    }
    node.append(tr);
  }
  return node;
}

/**
 * A machine value (a felt, an address, a hash, a selector, calldata): monospace, and always left
 * to right, isolated from the sentence around it (style.css gives code `unicode-bidi: isolate`).
 */
/** An element whose text is a value as a site or a chain wrote it, never a sentence: see `literal`. */
export function raw<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  literal(node, text);
  if (className) node.className = className;
  return node;
}

export function code(text: string): HTMLElement {
  const node = raw('code', text);
  node.dir = 'ltr';
  // A whole address or hash takes two lines on a phone (style.css).
  if (text.length > 40) node.classList.add('long');
  return node;
}
/** An address or key as the pages show it: short, with the full value as its title. */
export function addressCode(felt: string): HTMLElement {
  const node = code(short(felt));
  node.classList.add('short');
  node.title = felt;
  return node;
}
export const sameFelt = (a: string, b: string) => BigInt(a) === BigInt(b);

/** A kind of owner as the pages name it: "device key", "passkey", "Starknet wallet", "Ethereum wallet". */
export function ownerKindWords(kind: string): string {
  if (sameFelt(kind, OWNER_KINDS.STARK)) return t.kindDeviceKey;
  if (sameFelt(kind, OWNER_KINDS.WEBAUTHN_P256)) return t.kindPasskey;
  if (sameFelt(kind, OWNER_KINDS.STARK_SNIP12)) return t.kindStarknetWallet;
  if (sameFelt(kind, OWNER_KINDS.EIP191_SECP256K1)) return t.kindEthereumWallet;
  return t.kindUnknown;
}
