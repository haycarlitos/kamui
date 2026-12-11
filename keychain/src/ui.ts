// Small DOM helpers. Everything a site or a token supplies is written with textContent, never as HTML.
import { statusLine, view } from './context';
import { explain, short } from './explain';

export { short };

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function show(...nodes: Node[]) {
  view.replaceChildren(...nodes);
}

export const status = (text: string) => (statusLine.textContent = text);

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
    details.append(el('summary', 'Details'), el('code', explained.raw));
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
 * row of buttons stays together), or at the top of the page when that control is gone.
 */
export function showError(error: unknown, near?: Element | null) {
  clearErrors();
  const box = errorNode(error);
  if (near && view.contains(near)) {
    let anchor: Element = near;
    while (anchor.nextElementSibling instanceof HTMLButtonElement) anchor = anchor.nextElementSibling;
    anchor.after(box);
  } else {
    view.prepend(box);
  }
}

/**
 * A button that disables every button on the page while its action runs. An action normally
 * ends by drawing another page or leaving this one. One that does neither (a declined
 * confirmation, a download) returns false, and the buttons work again.
 */
export function button(label: string, onClick: () => void | false | Promise<void | false>, primary = false): HTMLButtonElement {
  const node = el('button', label, primary ? 'primary' : '');
  const enable = () => {
    for (const b of view.querySelectorAll('button')) b.disabled = false;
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
export function ask(question: string, yes: string): Promise<boolean> {
  const asker = document.activeElement instanceof HTMLButtonElement && view.contains(document.activeElement) ? document.activeElement : null;
  const box = el('div', '', 'confirm');
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-label', 'Confirm');
  const text = el('p', question);
  text.id = 'confirm-question';
  box.setAttribute('aria-describedby', text.id);
  const accept = el('button', yes, 'primary');
  const cancel = el('button', 'Cancel');
  box.append(text, accept, cancel);
  if (asker) asker.after(box);
  else view.append(box);
  cancel.focus();
  return new Promise((resolve) => {
    const answer = (value: boolean) => {
      box.remove();
      resolve(value);
      // Focus goes back to the button that asked, once the page has enabled it again (a declined
      // confirmation) and if it is still on the page (an accepted one usually redraws it).
      setTimeout(() => {
        if (asker?.isConnected && !asker.disabled) asker.focus();
      }, 0);
    };
    accept.onclick = () => answer(true);
    cancel.onclick = () => answer(false);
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
      td.append(typeof cell === 'string' ? document.createTextNode(cell) : cell);
      tr.append(td);
    }
    node.append(tr);
  }
  return node;
}

export const code = (text: string) => el('code', text);
/** An address or key as the pages show it: short, with the full value as its title. */
export function addressCode(felt: string): HTMLElement {
  const node = code(short(felt));
  node.title = felt;
  return node;
}
export const sameFelt = (a: string, b: string) => BigInt(a) === BigInt(b);
