// /guardian: a link from somebody else. A request is shown to the guardian who opens it, who
// compares a code with the person who asks and approves with their wallet; an approval is added
// to the request it answers, in the browser that made it. The page needs no sign-in, and leaves
// the account signed in here, if there is one, alone.
import {
  GUARDIAN_MAX_APPROVAL_VALIDITY_SECONDS,
  KamuiReader,
  OWNER_KINDS,
  type GuardianApproval,
  type GuardianRecord,
} from '../../sdk/src';
import { isKnownClass } from './account-classes';
import { isolate, ltr } from './bidi';
import { provider } from './context';
import {
  checkCode,
  guardianLink,
  readGuardianLinks,
  type GuardianApprovalLink,
  type GuardianRequest,
} from './guardian-links';
import { addAnswers, chainOffset, openRecovery, requestDeadline } from './guardian-request';
import { approveWithEthereum, approveWithStarknet } from './guardian-wallets';
import { t } from './i18n';
import { recoveryPages } from './recover-guardian';
import { copyText, hasShareMenu, shareText } from './share';
import { inWords, localTime } from './time';
import {
  button,
  checkCodeBox,
  el,
  errorNode,
  hold,
  networkName,
  sameFelt,
  short,
  show,
  stacked,
  status,
  title,
  whileShown,
} from './ui';
import { loadPendingGuardianRecovery } from './vault';
import { ethereumProvider, starknetWallets } from './wallets';

type Resume = () => Promise<void>;

/** The link this tab was opened with, and the guardian's own answer to it once it is signed. */
const LINK = 'kamui.keychain.guardian';
const ANSWER = 'kamui.keychain.guardian-answer';

/** Keeps the link for this tab and takes it out of the address bar, as a site's request is. */
export function takeGuardianLink(): void {
  const fragment = location.hash;
  // Another link opened in this tab changes only the fragment, which does not load the page again.
  window.addEventListener('hashchange', () => location.reload());
  history.replaceState(null, '', '/guardian');
  // A reload can come back with the same link: the answer to it, if signed, is still good.
  if (!fragment || fragment === sessionStorage.getItem(LINK)) return;
  sessionStorage.setItem(LINK, fragment);
  sessionStorage.removeItem(ANSWER);
}

function leave(): void {
  sessionStorage.removeItem(LINK);
  sessionStorage.removeItem(ANSWER);
  history.replaceState(null, '', '/');
}

/** Shows the page of the link this tab was opened with. */
export async function showGuardianLink(resume: Resume): Promise<void> {
  const fragment = sessionStorage.getItem(LINK);
  if (!fragment) {
    leave();
    return resume();
  }
  const link = readGuardianLinks(fragment)[0]!;
  const refuse = (words: string) => showRefusal(t.recoverWithGuardian, [errorNode(new Error(words))], resume);
  if (link.kind === 'unreadable') return refuse(t.linkUnreadable);
  if (link.kind !== 'request' && link.kind !== 'approval') return refuse(t.linkNewer);
  const chainId = await provider.getChainId();
  if (!sameFelt(link.chainId, chainId)) return refuse(t.linkOtherNetwork(networkName(link.chainId)));
  return link.kind === 'request' ? showApprovalPage(link, resume) : takeAnswer(link, fragment, resume);
}

function showRefusal(heading: string, nodes: Node[], resume: Resume, ...controls: Node[]): void {
  const back = button(
    t.back,
    async () => {
      leave();
      await resume();
    },
    !controls.length,
  );
  show(title(heading), ...nodes, stacked(...controls, back));
}

/** An approval belongs to the browser that asked. Anywhere else it is only passed on. */
async function takeAnswer(link: GuardianApprovalLink, fragment: string, resume: Resume): Promise<void> {
  const record = await loadPendingGuardianRecovery();
  if (!record || !sameFelt(record.account, link.account)) {
    const copy = button(
      t.copyAnswer,
      async (): Promise<false> => {
        await copyText(guardianLink(location.origin, link));
        status(t.linkCopied);
        return false;
      },
      true,
    );
    return showRefusal(t.recoverWithGuardian, [errorNode(new Error(t.answerElsewhere))], resume, copy);
  }
  leave();
  const pages = recoveryPages(resume);
  if (record.phase !== 'asking') return openRecovery(record, pages);
  try {
    if ((await addAnswers(record, fragment, pages)) !== false) return;
    await openRecovery(record, pages);
    status(t.answerKnown);
  } catch (error) {
    await openRecovery(record, pages);
    document.querySelector('#view > .title')?.after(errorNode(error));
  }
}

//
// The guardian's side
//

type Request = { link: GuardianRequest; recoveryHash: string; guardians: GuardianRecord[]; offset: number };
/** A request that can no longer be approved: said on the page, with nothing to press. */
class Unusable extends Error {}

const secondsNow = () => Math.floor(Date.now() / 1000);

/**
 * Reads what the guardian would approve from the account itself. Only the account, the key and
 * the time come from the link. The class comes first: any other contract could answer with the
 * hash of somebody else's account.
 */
async function readRequest(link: GuardianRequest): Promise<Request> {
  let classHash: string;
  try {
    classHash = await provider.getClassHashAt(link.account);
  } catch {
    throw new Unusable(t.noAccountAtAddress);
  }
  if (!isKnownClass(classHash)) throw new Unusable(t.accountOtherVersion);
  const reader = new KamuiReader(provider, link.account);
  const [offset, guardians, pending, recoveryHash] = await Promise.all([
    chainOffset(),
    reader.guardians(),
    reader.pendingGuardianRecovery(),
    reader.guardianRecoveryHash(OWNER_KINDS.STARK, [link.newKey], link.expiresAt),
  ]);
  if (pending.active) throw new Unusable(t.recoveryInFlight(inWords(pending.readyAt)));
  const now = secondsNow() + offset;
  if (now >= requestDeadline(link.expiresAt))
    throw new Unusable(t.requestExpired(localTime(requestDeadline(link.expiresAt))));
  // Longer than an approval can live is not a request this page makes.
  if (link.expiresAt > now + GUARDIAN_MAX_APPROVAL_VALIDITY_SECONDS) throw new Unusable(t.linkUnreadable);
  if (checkCode(recoveryHash) !== link.code) throw new Unusable(t.requestStale);
  return { link, recoveryHash, guardians, offset };
}

async function showApprovalPage(link: GuardianRequest, resume: Resume): Promise<void> {
  const answer = sessionStorage.getItem(ANSWER);
  if (answer) return showAnswer(link, answer, resume);
  status(t.readingTheAccount);
  const account = el('p', t.accountShort(ltr(short(link.account))), 'note');
  let request: Request;
  try {
    request = await readRequest(link);
  } catch (error) {
    const again = error instanceof Unusable ? [] : [button(t.checkAgain, () => showApprovalPage(link, resume), true)];
    return showRefusal(t.approveTitle, [account, errorNode(error)], resume, ...again);
  }
  const [wallets, ethereum] = [await starknetWallets(), ethereumProvider()];
  if (!wallets.length && !ethereum) {
    const copy = button(
      t.copyLink,
      async (): Promise<false> => {
        await copyText(guardianLink(location.origin, link));
        status(t.linkCopied);
        return false;
      },
      true,
    );
    return showRefusal(t.approveTitle, [account, errorNode(new Error(t.noWalletForLink))], resume, copy);
  }

  const tick = el('input');
  tick.type = 'checkbox';
  tick.autocomplete = 'off';
  const label = el('label', '', 'tick');
  label.append(tick, el('span', t.spokeTick));
  const why = el('p', t.tickFirst, 'why');
  const approve = (words: string, sign: (request: Request) => Promise<GuardianApproval>) =>
    button(
      words,
      async () => {
        // The page may have been open for hours.
        let current: Request;
        try {
          current = await readRequest(link);
        } catch (error) {
          if (!(error instanceof Unusable)) throw error;
          return showApprovalPage(link, resume);
        }
        status(t.approveInWallet);
        const approval = await sign(current);
        const text = guardianLink(location.origin, {
          kind: 'approval',
          chainId: link.chainId,
          account: link.account,
          code: link.code,
          ...approval,
        });
        sessionStorage.setItem(ANSWER, text);
        showAnswer(link, text, resume);
      },
      true,
    );
  const asked = (current: Request) => ({ ...current, account: link.account, chainId: link.chainId });
  const choices = wallets.map((wallet) =>
    approve(t.approveWith(isolate(wallet.name)), (current) => approveWithStarknet(wallet, asked(current))),
  );
  if (ethereum) choices.push(approve(t.approveWithEthereum, (current) => approveWithEthereum(asked(current))));
  // One main button; the other wallets are second choices.
  for (const choice of choices.slice(1)) choice.classList.remove('primary');
  const check = () => {
    for (const choice of choices) hold(choice, !tick.checked);
    why.hidden = tick.checked;
  };
  tick.addEventListener('change', check);
  check();
  show(
    title(t.approveTitle),
    account,
    el('p', t.approveWarning, 'warn'),
    checkCodeBox(checkCode(request.recoveryHash), t.checkCodeGuardian),
    label,
    el('p', t.approveEffect, 'note'),
    stacked(why, ...choices),
  );
  whileShown(label, () => {
    if (secondsNow() + request.offset >= requestDeadline(link.expiresAt)) return showApprovalPage(link, resume);
  });
}

/** The approval is signed and is worth nothing until the other person has it. */
function showAnswer(link: GuardianRequest, answer: string, resume: Resume): void {
  const message = `${t.answerMessage}\n${answer}`;
  const said = el('div', '', 'done');
  said.setAttribute('role', 'status');
  said.hidden = true;
  const copy = button(
    t.copyAnswer,
    async (): Promise<false> => {
      await copyText(message);
      status(t.answerCopied);
      copy.after(back);
      return false;
    },
    !hasShareMenu(),
  );
  const send = button(
    t.sendAnswer,
    async (): Promise<false> => {
      const what = await shareText(message);
      if (what === 'copied') status(t.answerCopied);
      if (what === 'shared') {
        said.replaceChildren(el('p', t.answerShared));
        said.hidden = false;
        send.textContent = t.sendAnswerAgain;
      }
      if (what !== 'closed') copy.after(back);
      return false;
    },
    true,
  );
  // Leaving forgets the answer, so there is no way to before it was passed on.
  const back = button(t.back, async () => {
    leave();
    await resume();
  });
  show(
    title(t.answerTitle),
    el('p', t.answerCounts(localTime(link.expiresAt)), 'note'),
    said,
    stacked(...(hasShareMenu() ? [send] : []), copy),
  );
}
