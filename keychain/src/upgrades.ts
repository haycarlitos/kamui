// Upgrading the account in place, from the account page: a newer version is offered, an owner
// starts, 48 hours pass, any device finishes or cancels. The address stays the same. Accounts of
// the first classes cannot do this and move to a new account instead (src/migration.ts).
import { KamuiSponsorError, cancelUpgradeCall, proposeUpgradeCall } from '../../sdk/src';
import { sameFelt } from '../../sdk/src/utils';
import { isKnownClass } from './account-classes';
import { config, provider } from './context';
import type { HomeAccount } from './home-controller';
import { t } from './i18n';
import { ownerIdentity, type Signing } from './owner';
import { inWords, localTime } from './time';
import { ask, button, el, noteDone, status } from './ui';
import { readUpgrades, type LiveUpgrade, type UpgradeState } from './upgrade-state';
import type { AccountRecord } from './vault';

type Resume = () => Promise<void>;

/** The upgrade the class table offers to accounts of `classHash`, if this site serves the new class. */
const offerFor = (classHash: string) =>
  config.upgrades?.find(({ from, to }) => sameFelt(from, classHash) && isKnownClass(to));

export const loadUpgrades = (signing: Signing, record: AccountRecord): Promise<UpgradeState> =>
  readUpgrades(
    provider,
    { account: record.account, chainId: record.chainId, owner: ownerIdentity(signing.owner) },
    offerFor,
  );

/** `warning` goes to the top of the page: an upgrade this device did not start. `section` is the rest. */
export function upgradeNodes(
  page: HomeAccount,
  state: UpgradeState,
  resume: Resume,
): { warning: Node[]; section: Node[] } {
  const section = state.live
    .filter(({ startedHere }) => startedHere)
    .flatMap((upgrade) => ownUpgrade(page, upgrade, resume));
  if (state.offer) section.push(...offerNodes(page, state.offer, state.ended, resume));
  const warning = state.live
    .filter(({ startedHere }) => !startedHere)
    .map((upgrade) => foreignUpgrade(page, upgrade, resume));
  if (state.unreadable) warning.push(el('p', t.upgradeUnchecked, 'warn'));
  return { warning, section };
}

function offerNodes(
  page: HomeAccount,
  offer: NonNullable<UpgradeState['offer']>,
  ended: UpgradeState['ended'],
  resume: Resume,
): Node[] {
  const { record, actions } = page;
  const nodes: Node[] = [el('h2', t.upgradeAvailable)];
  // Written once, in English, in the class table: marked so, whatever the page's language.
  const changes = el('p', offer.changes);
  changes.lang = 'en';
  changes.dir = 'ltr';
  if (ended === 'expired') nodes.push(el('p', t.upgradeExpired, 'warn'));
  if (ended === 'owners-changed') nodes.push(el('p', t.upgradeOwnersChanged, 'warn'));
  nodes.push(
    changes,
    el('p', t.upgradeSameAccount),
    el('p', t.upgradeTakes, 'note'),
    button(
      t.startUpgrade,
      async () => {
        if (!(await ask(t.startUpgradeQuestion, t.yesStartIt))) return false;
        status(t.startingUpgrade);
        await actions.send([proposeUpgradeCall(record.account, offer.to)], t.upgradeStarted);
        await resume();
      },
      true,
    ),
  );
  return nodes;
}

/** What can be said about when it can be finished, as a sentence. */
function whenWords({ ready, readyAt, op }: LiveUpgrade): string {
  if (readyAt === null) return t.upgradeWithdrawn;
  return ready ? t.upgradeFinishNow(localTime(op.expiresAt)) : t.upgradeFinishLater(inWords(readyAt));
}

function ownUpgrade(page: HomeAccount, upgrade: LiveUpgrade, resume: Resume): Node[] {
  return [
    el('h2', upgrade.ready ? t.upgradeReadyHeading : t.upgradeWaitingHeading),
    el('p', `${t.upgradeStartedHere} ${whenWords(upgrade)}`),
    el('p', t.upgradeSameAccount),
    el('p', t.upgradeWaitingNote, 'note'),
    ...finishButton(page, upgrade, resume, true),
    cancelButton(page, upgrade, resume, false),
  ];
}

function foreignUpgrade(page: HomeAccount, upgrade: LiveUpgrade, resume: Resume): Node {
  const box = el('div', '', 'warn');
  box.setAttribute('role', 'alert');
  box.append(
    el(
      'p',
      `${t.upgradeStartedElsewhere} ${whenWords(upgrade)}${isKnownClass(upgrade.newClass) ? '' : ` ${t.upgradeVersionUnknown}`}`,
    ),
    el('p', t.upgradeNotYou),
    cancelButton(page, upgrade, resume, true),
    ...finishButton(page, upgrade, resume, false),
  );
  return box;
}

const cancelButton = ({ record, actions }: HomeAccount, { opId }: LiveUpgrade, resume: Resume, primary: boolean) =>
  button(
    t.cancelUpgrade,
    async () => {
      if (!(await ask(t.cancelUpgradeQuestion, t.yesCancelIt))) return false;
      status(t.cancellingUpgrade);
      await actions.send([cancelUpgradeCall(record.account, opId)], t.upgradeCancelled);
      await resume();
    },
    primary,
  );

/** Only once it is ready, and only to a class this site serves: it could not open the account afterwards. */
function finishButton({ record }: HomeAccount, upgrade: LiveUpgrade, resume: Resume, primary: boolean): Node[] {
  if (!upgrade.ready || !isKnownClass(upgrade.newClass)) return [];
  return [
    button(
      t.finishUpgrade,
      async () => {
        status(t.finishingUpgrade);
        const transaction = await sendExecution(record.account, upgrade);
        status(t.waitingForStarknet);
        await provider.waitForTransaction(transaction, { errorStates: ['REVERTED'] });
        noteDone(t.upgradeFinished, {
          hash: transaction,
          chainId: record.chainId,
        });
        await resume(); // main.ts reads the account's class again.
      },
      primary,
    ),
  ];
}

/** `/wallet/upgrade/execute`: anyone may finish an upgrade, so nothing is signed. */
async function sendExecution(account: string, { opId, newClass, data }: LiveUpgrade): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}/wallet/upgrade/execute`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account, opId, newClass, data }),
    });
  } catch (cause) {
    throw new KamuiSponsorError('NETWORK', 0, { cause });
  }
  const body = (await response.json().catch(() => ({}))) as { transaction_hash?: string; error?: string };
  if (response.ok && body.transaction_hash) return body.transaction_hash;
  throw new KamuiSponsorError(body.error ?? 'NO_TRANSACTION_HASH', response.status);
}
