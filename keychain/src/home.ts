// The account page: this device's account, its owners, its sessions and the recovery file.
import {
  KamuiReader,
  MAX_OWNERS,
  OWNER_KINDS,
  ownerKey,
  webAuthnAvailable,
  presetForOrigin,
  serializePepperFile,
  type OwnerRecord,
} from '../../sdk/src';
import type { Call } from 'starknet';
import { accountActions, accountChangesPaid, candidateLabel, guardianCandidates, readAccount, refuseGuardian, type HomeAccount } from './home-controller';
import { addPasskey } from './passkey-registration';
import { ownerSubmission } from './owner-submission';
import { confirmRecoveryFileSaved, dismissRecoveryNotice, forget, loadGuardianCandidates, loadPrevious, saveGuardianCandidates, type AccountRecord, type GuardianCandidate } from './vault';
import { config, presets, provider, signInServices } from './context';
import { scopeNodes } from './presets';
import { isSameOwner, type Signing } from './owner';
import { ethereumProvider, ethereumWalletAcceptance, inWords, starknetWalletAcceptance, starknetWallets } from './wallets';
import { MAX_GUARDIANS, RECOVERY_DAYS, ethereumWalletGuardian, everyWeightOne, guardianCalls, readGuardians, recoveryWords, starknetWalletGuardian, totalWeight, type GuardianState } from './guardians';
import { loadSessions, registryFor } from './sessions';
import { isUnmetered, uncoveredWarning } from './token-calls';
import { limitRows, lookUpTokens, spendingLimits, tokenCell } from './tokens';
import { movingSection } from './migration';
import { addressCode, ask, button, copyable, el, noteDone, ownerKindWords, sameFelt, short, show, status, table, takeDone } from './ui';
import { count, formatNumber, localTime } from './time';
import { isolate, ltr, setText, textNodes } from './bidi';
import { t } from './i18n';

// What returning without this browser's key takes. Without browser proving (mainnet today) there
// is no Google or Apple sign-in to fall back on.
const returnWithoutKey = () => (config.browserProving === false
  ? t.returnWithoutKeyNoProving(signInServices())
  : t.returnWithoutKey);

// Shown when the API says Kamui pays no fees for account changes (its wallet budget is zero).

/** Shows the right page for where things stand. Passed in by main.ts, which owns routing. */
type Resume = () => Promise<void>;

/** The "Sessions" part of the account page. */
async function sessionsSection(page: HomeAccount, resume: Resume): Promise<Node[]> {
  const { signing, record, reader, actions } = page;
  const full = el('p', '', 'warn');
  full.hidden = true;
  const { sessions, registryReachable } = await loadSessions(signing, record, reader, () => {
    setText(full, t.registryFull);
    full.hidden = false;
  });
  const tokenOf = await lookUpTokens(sessions.flatMap((session) => [...session.limits.map((limit) => limit.token), ...session.unlimited]));

  const nodes: Node[] = [
    el('h2', t.sessionsHeading(formatNumber(sessions.length))),
    el('p', t.sessionsNote, 'note'),
  ];
  if (!registryReachable) {
    nodes.push(el('p', t.registryUnavailable, 'warn'));
  } else if (sessions.length === 0) {
    nodes.push(el('p', t.noSessions));
  }

  nodes.push(full);

  for (const session of sessions) {
    const box = el('div', '', 'session');
    box.append(el('p', ltr(session.origin), 'origin'));
    if (session.appName) box.append(el('p', t.calledItself(isolate(session.appName)), 'note'));
    if (session.calls.length) {
      // Named by the reviewed preset for the site, when there is one (presets/README.md).
      const reviewed = presetForOrigin(presets, session.origin, record.chainId);
      if (reviewed) box.append(el('p', t.reviewedByKamui(isolate(reviewed.preset.name)), 'note'));
      box.append(...scopeNodes(session.calls, reviewed?.chain ?? null));
      for (const call of session.calls.filter(isUnmetered)) box.append(el('p', uncoveredWarning({ call, why: 'unmetered' }), 'warn'));
    }
    if (session.scopeEntries !== session.calls.length) {
      box.append(
        el('p', t.scopeUnknownEntries(count(session.scopeEntries, t.permissionCount), formatNumber(session.calls.length)), 'warn'),
      );
    }
    box.append(table([], limitRows(session.validUntil, session.maxCalls, session.maxFeePerTx)));
    if (session.limits.length) box.append(...spendingLimits(session.limits, tokenOf));
    for (const token of session.unlimited) {
      const cell = el('p', t.unlimitedToken, 'warn');
      cell.append(tokenCell(tokenOf(token)));
      box.append(cell);
    }
    box.append(
      button(t.revoke, async () => {
        if (!(await ask(t.revokeQuestion(ltr(session.origin)), t.yesRevoke))) return false;
        status(t.revokingSession);
        await actions.revoke(session.publicKey, session.origin);
        await showHome(signing, record, resume);
      }),
    );
    nodes.push(box);
  }

  // Shown even when the list is empty: the list can be incomplete (a full registry keeps sessions
  // approved on other devices out of it), and this button is the one remedy that needs no list.
  nodes.push(
    button(t.revokeAll, async () => {
      if (!(await ask(t.revokeAllQuestion, t.yesRevokeAll))) return false;
      status(t.revokingAll);
      await actions.revokeAll();
      // Drawing the page again finds the registry's records dead and removes them.
      await showHome(signing, record, resume);
    }),
  );
  return nodes;
}

/** The "Wallets" part of the account page: a Starknet or an Ethereum wallet as an owner. */
async function walletsSection(page: HomeAccount, resume: Resume): Promise<Node[]> {
  const { signing, record, reader, owners, anchor, actions, ethereumSupport } = page;
  const refuseIfGuardian = refuseGuardian(await reader.guardians());
  const nodes: Node[] = [el('h2', t.walletsHeading)];
  const room = owners.length < MAX_OWNERS;
  const [wallets, ethereum] = [await starknetWallets(), ethereumProvider()];
  if (!wallets.length && !ethereum) {
    nodes.push(el('p', t.noWalletExtension, 'note'));
    return nodes;
  }
  nodes.push(el('p', t.walletIsOwner, 'note'));
  if (!room) nodes.push(el('p', t.ownersFullWallet(formatNumber(MAX_OWNERS)), 'note'));
  for (const wallet of wallets) {
    if (!room) break;
    nodes.push(
      button(t.addStarknetWallet(isolate(wallet.name)), async () => {
        if (!(await ask(t.addWalletQuestion(isolate(wallet.name)), t.yesAddIt))) return false;
        status(t.walletAccepts(isolate(wallet.name)));
        const { signer, call } = await starknetWalletAcceptance(wallet, record.chainId, record.account, owners, anchor, refuseIfGuardian);
        status(t.addingWallet);
        await actions.addWallet(signer, call, t.walletAdded(isolate(wallet.name)));
        await showHome(signing, record, resume);
      }),
    );
  }
  if (ethereumSupport === 'lookup-failed') {
    nodes.push(el('p', t.ethereumLookupFailed, 'note'));
  } else if (ethereumSupport === 'unavailable') {
    nodes.push(el('p', t.ethereumUnavailable, 'note'));
  } else if (ethereumSupport === 'supported' && ethereum && room) {
    nodes.push(
      button(t.addEthereumWallet, async () => {
        if (!(await ask(t.addEthereumQuestion, t.yesAddIt))) return false;
        status(t.ethereumAccepts);
        const { signer, call } = await ethereumWalletAcceptance(ethereum, record.account, owners, anchor, refuseIfGuardian);
        status(t.addingWallet);
        await actions.addWallet(signer, call, t.ethereumAdded);
        await showHome(signing, record, resume);
      }),
    );
  }
  return nodes;
}

/** The "Guardians" part of the account page. */
async function guardiansSection(page: HomeAccount, resume: Resume, proposed: GuardianCandidate[], state: GuardianState): Promise<Node[]> {
  const { signing, record, owners, actions } = page;
  const guardiansHeading = el('h2', t.guardiansHeading);
  guardiansHeading.id = 'guardians';
  const nodes: Node[] = [guardiansHeading];
  // The Starknet wallet extensions, found without asking them anything: drawing this page must
  // never open a wallet's unlock or connection prompt (that would hold the whole page until it is
  // answered). A wallet is asked for its account only when the user chooses to add it.
  const wallets = await starknetWallets();
  const candidates = await guardianCandidates(state, owners, proposed, saveGuardianCandidates);
  const propose = async (c: GuardianCandidate) => {
    await candidates.remember(c, () => status(t.proposingGuardian));
    await send([guardianCalls.proposeAdd(record.account, c)], t.guardianProposed);
  };
  const send = async (calls: Call[], done: string) => {
    await actions.send(calls, done);
    await showHome(signing, record, resume);
  };

  nodes.push(...recoveryNodes(state, record.account, send));
  nodes.push(el('p', t.guardiansExplained(formatNumber(RECOVERY_DAYS)), 'note'));
  nodes.push(...guardianListNodes(state, record.account, send));
  nodes.push(...pendingGuardianNodes(state, send));
  if (state.guardians.length < MAX_GUARDIANS) nodes.push(...addGuardianButtons(page, wallets, candidates.alreadyListed, propose));
  return nodes;
}

type SendCalls = (calls: Call[], done: string) => Promise<void>;

/** The warning and the cancel button while guardians recover this account. */
function recoveryNodes(state: GuardianState, account: string, send: SendCalls): Node[] {
  if (!state.recovery.active) return [];
  return [
    el('p', t.recoveryStarted(ownerKindWords(state.recovery.newKind), recoveryWords(state.recovery)), 'warn'),
    button(t.cancelRecovery, async () => {
      if (!(await ask(t.cancelRecoveryQuestion, t.yesCancelIt))) return false;
      status(t.cancellingRecovery);
      await send([guardianCalls.veto(account)], t.recoveryCancelled);
    }, true),
  ];
}

/** The guardians table, the threshold, and the buttons that change it. */
function guardianListNodes(state: GuardianState, account: string, send: SendCalls): Node[] {
  if (!state.guardians.length) return [el('p', t.noGuardians, 'note')];
  const counted = everyWeightOne(state.guardians);
  const nodes: Node[] = [
    table(['', t.columnKey, ...(counted ? [] : [t.columnWeight]), ''], state.guardians.map((g) => [ownerKindWords(g.kind), addressCode(ownerKey(g.kind, g.pubkey)), ...(counted ? [] : [formatNumber(g.weight)]), button(t.remove, async () => {
      if (!(await ask(t.removeGuardianQuestion(ownerKindWords(g.kind)), t.yesRemoveIt))) return false;
      status(t.proposingRemoval);
      await send([guardianCalls.proposeRemove(account, g.id)], t.removalProposed);
    })])),
    counted
      ? el('p', t.thresholdCounted(formatNumber(state.threshold), count(state.guardians.length, t.guardianCount)), 'note')
      : el('p', t.thresholdWeighted(formatNumber(state.threshold), formatNumber(totalWeight(state.guardians))), 'note'),
  ];
  // On chain the threshold is a summed weight. It is offered as "N of M guardians" only when
  // every guardian weighs 1, where the two are the same thing.
  for (let n = 1; counted && n <= state.guardians.length; n++) {
    if (n === state.threshold || state.pending.some((p) => p.kind === 'threshold')) continue;
    nodes.push(button(t.requireThreshold(formatNumber(n), formatNumber(state.guardians.length)), async () => {
      if (!(await ask(t.requireThresholdQuestion(formatNumber(n), formatNumber(state.guardians.length)), t.yesChangeIt))) return false;
      status(t.proposingThreshold);
      await send([guardianCalls.proposeThreshold(account, n)], t.changeProposed);
    }));
  }
  return nodes;
}

/** A guardian change that is proposed: a button once it can be completed, a note until then. */
function pendingGuardianNodes(state: GuardianState, send: SendCalls): Node[] {
  return state.pending.map((p) => {
    // A proposed guardian's label is stored in English; the others are made for this page.
    const label = p.kind === 'add' ? candidateLabel(p.label) : p.label;
    const what = p.kind === 'add' ? t.pendingAdd(label) : p.kind === 'remove' ? t.pendingRemove(label) : t.pendingThreshold(label);
    return p.ready
      ? button(t.finishChange(p.kind === 'add' ? t.finishAdd(label) : p.kind === 'remove' ? t.finishRemove(label) : t.finishThreshold(label)), async () => {
          status(t.completingChange);
          await send([p.execute], t.changeCompleted);
        })
      : el('p', t.pendingProposed(what, inWords(p.op.validAfter)), 'note');
  });
}

/** The buttons that propose a Starknet or an Ethereum wallet as a guardian. */
function addGuardianButtons(page: HomeAccount, wallets: Awaited<ReturnType<typeof starknetWallets>>, alreadyListed: (label: string) => boolean, propose: (c: GuardianCandidate) => Promise<void>): Node[] {
  const { record, ethereumSupport } = page;
  const nodes: Node[] = [];
  for (const wallet of wallets) {
    // The label is stored with a proposed guardian and compared, so it stays in English (vault data).
    const label = `${wallet.name} (Starknet wallet)`;
    if (alreadyListed(label)) continue;
    const shown = t.walletLabel(isolate(wallet.name));
    nodes.push(button(t.addGuardianButton(shown), async () => {
      if (!(await ask(t.addGuardianQuestion(shown), t.yesAddIt))) return false;
      status(t.walletSharesAccount(isolate(wallet.name)));
      await propose(await starknetWalletGuardian(wallet, record.chainId, record.account));
    }));
  }
  if (ethereumSupport === 'supported') {
    nodes.push(button(t.addEthereumGuardian, async () => {
      if (!(await ask(t.addEthereumGuardianQuestion, t.yesAddIt))) return false;
      status(t.ethereumRevealsKey);
      const c = await ethereumWalletGuardian(record.account);
      if (!c) throw new Error(t.noEthereumWallet);
      await propose(c);
    }));
  }
  return nodes;
}

/** The row label for an owner: what it is, and whether it is the one signing here. */
function ownerLabel(owner: OwnerRecord, signing: Signing): string {
  const mine = isSameOwner(signing.owner, owner.kind, owner.pubkey);
  const name = ownerKindWords(owner.kind);
  if (!mine) return name;
  return sameFelt(owner.kind, OWNER_KINDS.WEBAUTHN_P256) ? t.thisPasskey : t.thisDevice;
}

/**
 * "Protect this account": the three things a new account is missing, each with where to do it
 * on this page, and how many are done. A row that cannot apply here (the recovery file on a
 * device that signed in with a passkey) is left out of the count rather than shown undone.
 */
function checklist(record: AccountRecord, owners: OwnerRecord[], guardians: GuardianState, canAddPasskey: boolean): { nodes: Node[]; refresh: () => void; allDone: () => boolean } {
  const heading = el('h2', t.protectHeading);
  const progress = el('p', '', 'note');
  const list = el('ul', '', 'checklist');
  const row = (done: boolean, text: string, link?: { label: string; href: string }) => {
    const item = el('li', '', done ? 'checked' : 'todo');
    if (done) item.append(el('span', t.doneMark, 'visually-hidden'));
    item.append(...textNodes(text));
    if (!done && link) {
      const a = el('a', link.label);
      a.href = link.href;
      item.append(' ', a);
    }
    return item;
  };
  const refresh = () => {
    const hasPasskey = owners.some((owner) => sameFelt(owner.kind, OWNER_KINDS.WEBAUTHN_P256));
    const rows = [
      hasPasskey
        ? row(true, t.checkPasskeyDone)
        : row(false, t.checkPasskeyTodo, canAddPasskey ? { label: t.addPasskey, href: '#add-passkey' } : undefined),
      guardians.guardians.length
        ? row(true, t.checkGuardiansDone(count(guardians.guardians.length, t.guardianCount)))
        : row(false, t.checkGuardiansTodo, { label: t.addGuardian, href: '#guardians' }),
      ...(record.pepperFile
        ? [record.recoveryFileConfirmedAt
          ? row(true, t.checkFileDone(localTime(record.recoveryFileConfirmedAt)))
          : row(false, t.checkFileTodo, { label: t.downloadRecoveryFile, href: '#recovery-file-section' })]
        : []),
    ];
    const done = rows.filter((item) => item.classList.contains('checked')).length;
    setText(progress, done === rows.length ? t.allDone : t.someDone(formatNumber(done), formatNumber(rows.length)));
    list.replaceChildren(...rows);
    allDone = done === rows.length;
  };
  let allDone = false;
  refresh();
  return { nodes: [heading, progress, list], refresh, allDone: () => allDone };
}

function recoveryFileSection(record: AccountRecord, refreshChecklist: () => void): Node[] {
  const heading = el('h2', t.recoveryFileHeading);
  heading.id = 'recovery-file-section';
  const pepperFile = record.pepperFile;
  if (!pepperFile) {
    return [heading, el('p', t.noRecoveryFile(signInServices()), 'note')];
  }

  const nodes: Node[] = [
    heading,
    el('p', t.keepFileOutside, 'warn'),
    el('p', t.keepACopy, 'note'),
    button(t.downloadRecoveryFile, () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([serializePepperFile(pepperFile)], { type: 'application/json' }));
      link.download = 'kamui-recovery.json';
      link.click();
      return false;
    }),
  ];
  if (!record.recoveryFileConfirmedAt) {
    const confirmFile = button(t.savedACopy, async (): Promise<false> => {
      if (await confirmRecoveryFileSaved(record)) {
        refreshChecklist();
        confirmFile.remove();
        status(t.fileMarkedSaved);
      } else {
        status(t.fileChangedElsewhere);
      }
      return false;
    });
    nodes.push(confirmFile);
  }
  return nodes;
}

/**
 * For the sign-out question during a move: the previous account's login goes with it
 * (src/migration.ts offers to sign in to it again). Empty when no previous login is held here.
 */
async function previousAccountWarning(record: AccountRecord): Promise<string> {
  if (!record.movingFrom) return '';
  const previous = await loadPrevious();
  if (!previous || !sameFelt(previous.account.account, record.movingFrom.account)) return '';
  return ` ${t.previousAccountWarning(ltr(short(record.movingFrom.account)))}`;
}

export async function showHome(signing: Signing, record: AccountRecord, resume: Resume) {
  // The page before this one stays visible while the account is read; the status line says so.
  status(t.readingAccount);
  const reader = new KamuiReader(provider, record.account);
  // Guardians proposed from here, kept with the key they were proposed with so their proposal is
  // still found, and can be finished, after a reload, and so a wallet that is already a guardian
  // is not offered again; dropped once neither pending nor a guardian. Read once, here, for both
  // the checklist and the guardians section.
  const proposed = await loadGuardianCandidates();
  const [account, guardianState, changesPaid] = await Promise.all([
    readAccount(reader, Boolean(ethereumProvider())),
    readGuardians(reader, record.account, proposed),
    accountChangesPaid(config.apiUrl),
  ]);
  const { owners } = account;
  const actions = accountActions(
    record.account, reader,
    ownerSubmission(signing, () => status(t.waitingForStarknet)),
    (done, hash) => noteDone(done, { hash, chainId: record.chainId }),
    (key) => registryFor(signing, record).remove(key),
  );
  const page: HomeAccount = { ...account, signing, record, reader, actions };
  const register = (retire?: string) => addPasskey(page, status, retire);
  // Any WebAuthn browser can register a passkey: on this device, a security key, a phone or a
  // password manager, which a platform-authenticator check does not see.
  const canAddPasskey = webAuthnAvailable();

  /** The button that removes `owner` from the account, for the owners table and the note after a recovery. */
  const removeButton = (owner: OwnerRecord) => button(t.remove, async () => {
    const what = sameFelt(owner.kind, OWNER_KINDS.WEBAUTHN_P256) ? t.thisPasskey : sameFelt(owner.kind, OWNER_KINDS.STARK) ? t.thisDevicesKey : t.thisKind(ownerKindWords(owner.kind));
    if (!(await ask(t.removeOwnerQuestion(what), t.yesRemoveIt))) return false;
    status(t.removingOwner);
    await actions.removeOwner(ownerKey(owner.kind, owner.pubkey));
    await showHome(signing, record, resume);
  });
  const ownerRows = owners.map((owner): (string | Node)[] => {
    const mine = isSameOwner(signing.owner, owner.kind, owner.pubkey);
    const action = mine || owners.length === 1 ? el('span', '', 'note') : removeButton(owner);
    return [mine ? ownerLabel(owner, signing) : ownerKindWords(owner.kind), addressCode(ownerKey(owner.kind, owner.pubkey)), action];
  });

  // After a guardian recovery, the owners from before are still listed: finalizing adds a key, it
  // removes none. They are pointed at, each with its Remove, until they are gone or the user
  // dismisses the note. Nothing is said once none is left.
  const others = owners.filter((owner) => !isSameOwner(signing.owner, owner.kind, owner.pubkey));
  const recovered: Node[] = [];
  if (record.recoveredAt && others.length) {
    const forgetNote = async () => {
      await dismissRecoveryNotice(record);
      await resume();
    };
    const note = el('div', '', 'warn');
    note.append(
      el('p', t.recoveredNote(localTime(record.recoveredAt), others.length, formatNumber(others.length))),
      table(['', t.columnKey, ''], others.map((owner) => [ownerKindWords(owner.kind), addressCode(ownerKey(owner.kind, owner.pubkey)), removeButton(owner)])),
      button(t.dismissStillHold, forgetNote),
    );
    recovered.push(note);
  } else if (record.recoveredAt) {
    await dismissRecoveryNotice(record).catch(() => {});
  }

  // What the action before this draw achieved, if there was one.
  const done = takeDone();
  const protect = checklist(record, owners, guardianState, canAddPasskey && owners.length < MAX_OWNERS);
  const nodes: Node[] = [
    ...(done ? [done] : []),
    ...recovered,
    ...(changesPaid ? [] : [el('p', t.accountChangesUnpaid, 'warn')]),
    el('h2', t.yourAccount),
    table([], [[t.rowAddress, copyable(record.account)]]),
    // An account on a legacy class, or the new account of a move in progress: the move's steps.
    ...(await movingSection(page, resume, protect.allDone())),
    ...protect.nodes,
    el('h2', t.ownersHeading(formatNumber(owners.length), formatNumber(MAX_OWNERS))),
    table(['', t.columnKey, ''], ownerRows),
    el('p', t.ownersNote, 'note'),
  ];
  if (canAddPasskey && owners.length < MAX_OWNERS) {
    const device = signing.owner;
    const hasPasskey = owners.some((owner) => sameFelt(owner.kind, OWNER_KINDS.WEBAUTHN_P256));
    if (device.kind === 'STARK' && !hasPasskey) {
      // A fresh account: the key this browser made at sign-in is its only kind of owner. Offer to
      // make the passkey the owner instead, so nothing secret stays in browser storage.
      nodes.push(
        el('h2', t.protectWithPasskey),
        el('p', t.deviceKeyInBrowser(returnWithoutKey()), 'note'),
        Object.assign(button(t.replaceWithPasskey, async () => {
          if (!(await ask(t.replaceQuestion, t.yesUsePasskey))) return false;
          await register(device.publicKey);
          await resume(); // This device now signs as the passkey; main.ts reads the vault again.
        }, true), { id: 'add-passkey' }),
        button(t.addPasskeyKeepKey, async () => {
          if (!(await ask(t.addPasskeyQuestion, t.yesAddPasskey))) return false;
          await register();
          await showHome(signing, record, resume);
        }),
      );
    } else {
      nodes.push(
        el('p', t.passkeyLivesOn, 'note'),
        Object.assign(button(t.addPasskey, async () => {
          if (!(await ask(t.addPasskeyQuestion, t.yesAddPasskey))) return false;
          await register();
          await showHome(signing, record, resume);
        }), { id: 'add-passkey' }),
      );
    }
  }
  nodes.push(...(await walletsSection(page, resume)));
  nodes.push(...(await guardiansSection(page, resume, proposed, guardianState)));
  nodes.push(...(await sessionsSection(page, resume)));
  nodes.push(...recoveryFileSection(record, protect.refresh));

  const passkeyHere = signing.owner.kind === 'WEBAUTHN_P256';
  // Without browser proving (mainnet today) Google and Apple sign-in are not offered, so a lost
  // device key comes back only through a passkey owner or guardian recovery.
  const otherOwners = owners.filter((owner) => !isSameOwner(signing.owner, owner.kind, owner.pubkey)).length;
  const keyOnlyWarning = config.browserProving === false
    ? otherOwners > 0
      ? ` ${t.keyOnlyOthers(signInServices())}`
      : ` ${t.keyOnlyAlone(signInServices())}`
    : '';
  // Forgetting removes the account record, and with it the recovery file this device holds.
  const fileWarning = record.pepperFile ? ` ${t.fileDeletedToo}` : '';
  const previousWarning = await previousAccountWarning(record);
  nodes.push(
    el('h2', t.signOut),
    el('p', passkeyHere
      ? t.signOutPasskeyNote
      : t.signOutKeyNote, 'note'),
    button(t.signOut, async () => {
      const question = passkeyHere
        ? t.signOutPasskeyQuestion + fileWarning
        : t.signOutKeyQuestion + fileWarning + keyOnlyWarning + previousWarning;
      if (!(await ask(question, t.yesSignOut))) return false;
      await forget();
      await resume();
    }),
  );
  show(...nodes);
}
