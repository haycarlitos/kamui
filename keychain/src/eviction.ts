// What a sign-in costs on an account that is full: the owner it replaces. The account keeps at
// most MAX_OWNERS owners, and a login that adds a device key to a full set replaces the owner with
// the smallest `added_at`, whatever its kind (`add_recovered_owner` in contracts/src/owners.cairo).
// That can be a passkey or a wallet the user relies on, so the keychain names it and asks first.
import { MAX_OWNERS, OWNER_KINDS, ownerKey, type KamuiReader, type OwnerRecord } from '../../sdk/src';
import { sameFelt } from '../../sdk/src/utils';
import { short } from './explain';
import { ltr } from './bidi';
import { formatNumber } from './time';
import { t } from './i18n';

/** The owner a sign-in would replace: its kind, the key the account lists it under, and how many owners there are. */
export type Eviction = { kind: string; key: string; count: number };

/** The reads the check needs; `KamuiReader` has them. */
export type OwnersReader = Pick<KamuiReader, 'isDeployed' | 'owners' | 'ownersDetailed'>;

/**
 * The owner that adding `deviceKey` to the account would replace, or null when nothing would be:
 * the account does not exist yet, has room, or already lists the key (a sign-in that finished
 * after all, or a retried one). `get_owners` lists keys oldest first, which is the order the
 * contract evicts in, so the first key listed is the one that goes. A read that fails throws:
 * the caller must not take a failed read for a free slot.
 */
export async function ownerEvictedBySignIn(reader: OwnersReader, deviceKey: string): Promise<Eviction | null> {
  if (!(await reader.isDeployed())) return null;
  const [keys, owners] = await Promise.all([reader.owners(), reader.ownersDetailed()]);
  if (keys.length < MAX_OWNERS) return null;
  const listed = (owner: OwnerRecord) =>
    sameFelt(owner.kind, OWNER_KINDS.STARK) && sameFelt(owner.pubkey[0] ?? '0x0', deviceKey);
  if (owners.some(listed)) return null;
  const oldest = keys[0]!;
  const owner = owners.find((candidate) => sameFelt(ownerKey(candidate.kind, candidate.pubkey), oldest));
  return { kind: owner?.kind ?? '', key: oldest, count: keys.length };
}

/** Each kind of owner as the question names it, in the words the pages use (vocabulary.md). */
const kindWords = (): [string, string][] => [
  [OWNER_KINDS.STARK, t.evictKeyOfAnotherDevice],
  [OWNER_KINDS.WEBAUTHN_P256, t.evictPasskey],
  [OWNER_KINDS.STARK_SNIP12, t.evictStarknetWallet],
  [OWNER_KINDS.EIP191_SECP256K1, t.evictEthereumWallet],
];

/** The owner as the question names it: its kind in words, and the short form of its key. */
export function evictedOwnerWords(eviction: Eviction): string {
  const what = (eviction.kind && kindWords().find(([kind]) => sameFelt(kind, eviction.kind))?.[1]) || t.evictTheOwner;
  return t.evictedOwner(what, ltr(short(eviction.key)));
}

/** The question asked before a sign-in replaces an owner. */
export function evictionQuestion(eviction: Eviction): string {
  return t.evictionQuestion(formatNumber(eviction.count), evictedOwnerWords(eviction));
}

// What the page says when the user does not want the owner removed (t.evictionRefused), asks when
// the owners could not be read (t.ownersUnreadable), and says when the user gives up on reading
// them (t.ownersUnchecked) are in the string table.
