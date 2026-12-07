// Owner keys: one per device, at most MAX_OWNERS. See contracts/src/owners.cairo. An owner is
// `(kind, pubkey)`; the functions without a kind are the Stark-key ones the SDK always had.
import { hash, shortString, type BigNumberish, type Call } from 'starknet';
import { ownerKey, type OwnerSigner } from './signers.js';
import { signHash, toHex } from './utils.js';

/**
 * What a key signs to become an owner: `poseidon('StarkNet Message', 'accept_ownership',
 * account, anchor)`. The anchor is the account's `get_owners_anchor()`; it changes with every
 * change of the owner set, so the signature cannot be reused later.
 */
export function newOwnerMessageHash(account: string, anchor: BigNumberish): string {
  return hash.computePoseidonHashOnElements([
    shortString.encodeShortString('StarkNet Message'),
    shortString.encodeShortString('accept_ownership'),
    account,
    toHex(anchor),
  ]);
}

/** The new key's signature accepting ownership, for `add_owner` and for `recover`. */
export function signNewOwner(account: string, anchor: BigNumberish, newOwnerPrivateKey: string): [string, string] {
  return signHash(newOwnerMessageHash(account, anchor), newOwnerPrivateKey);
}

/**
 * Adds an owner key. Must be sent by the account itself, signed by an existing owner.
 * Every session is revoked when the owners change.
 */
export function addOwnerCall(account: string, newOwnerPublicKey: string, signature: [string, string]): Call {
  return {
    contractAddress: account,
    entrypoint: 'add_owner',
    calldata: [newOwnerPublicKey, '0x2', ...signature],
  };
}

/** Removes an owner key (never the last one). Every session is revoked. */
export function removeOwnerCall(account: string, ownerPublicKey: string): Call {
  return { contractAddress: account, entrypoint: 'remove_owner', calldata: [ownerPublicKey] };
}

/**
 * The new owner's acceptance for `add_owner_of_kind`, signed by the owner itself in its kind's
 * format: the bare payload (no envelope) over `newOwnerMessageHash(account, anchor)`.
 */
export function signNewOwnerWith(signer: OwnerSigner, account: string, anchor: BigNumberish): Promise<string[]> {
  return signer.sign(newOwnerMessageHash(account, anchor));
}

/**
 * Adds an owner of any kind. Must be sent by the account itself, signed by an existing owner.
 * `pubkey` is the new owner's key as felts and `acceptance` its `signNewOwnerWith` payload.
 * Every session is revoked when the owners change.
 */
export function addOwnerOfKindCall(account: string, kind: string, pubkey: readonly string[], acceptance: readonly string[]): Call {
  return {
    contractAddress: account,
    entrypoint: 'add_owner_of_kind',
    calldata: [toHex(kind), toHex(pubkey.length), ...pubkey.map((felt) => toHex(felt)), toHex(acceptance.length), ...acceptance.map((felt) => toHex(felt))],
  };
}

/** Removes an owner of any kind, by the key the account lists it under (`ownerKey`). Never the last one. */
export function removeOwnerOfKindCall(account: string, kind: string, pubkey: readonly string[]): Call {
  return removeOwnerCall(account, ownerKey(kind, pubkey));
}
