// Durable owner approvals. A request can only change its outside nonce after an accepted
// block shows that the old nonce is unused and its execution window is closed.
import type { Call } from 'starknet';
import { type KamuiReader, type RegistrySession, sponsor } from '../../sdk/src';
import { provider } from './context';
import { mayHaveBeenSent } from './explain';
import type { Signing } from './owner';
import { guardLeaving, status } from './ui';
import { type AccountRecord, queueSession, readSubmission, submissionKeys, writeSubmission } from './vault';

const WINDOW_SECONDS = 600;

export type RequestIdentity = { kind: 'connect' | 'execute' | 'signMessage'; id: string; redirectUri: string };
type Submission = {
  origin: string;
  at: number;
  intent: string;
  session?: RegistrySession;
  nonce: string;
  executeBefore: number;
  call?: Call;
  hashes: string[];
  settlement?: { transaction: string | null; reported: boolean };
};
type Entry = { revision: string; value: Submission };

function prefix(record: AccountRecord): string {
  return `submission:${BigInt(record.chainId)}:${BigInt(record.account)}:`;
}

function submissionKey(record: AccountRecord, request: RequestIdentity): string {
  return prefix(record) + JSON.stringify([request.kind, new URL(request.redirectUri).origin, request.id]);
}

async function acceptedBlock() {
  const block = await provider.getBlockWithTxHashes('latest');
  if (!('block_hash' in block) || !block.block_hash) throw new Error('Cannot check the earlier approval at an accepted block. Try again.');
  return block;
}

function succeeded(receipt: Awaited<ReturnType<typeof provider.getTransactionReceipt>>): boolean {
  return 'finality_status' in receipt && (receipt.finality_status === 'ACCEPTED_ON_L2' || receipt.finality_status === 'ACCEPTED_ON_L1')
    && 'execution_status' in receipt && receipt.execution_status === 'SUCCEEDED';
}

async function verifiedHash(hashes: string[]): Promise<string | null> {
  const confirmed = await Promise.all(hashes.map(async (hash) => {
    try {
      return succeeded(await provider.getTransactionReceipt(hash)) ? hash : null;
    } catch {
      return null;
    }
  }));
  return confirmed.find((hash) => hash !== null) ?? null;
}

function settled(submission: Submission, transaction: string | null): Submission {
  return {
    ...submission, call: undefined, hashes: transaction === null ? submission.hashes : [],
    settlement: { transaction, reported: submission.settlement?.reported ?? false },
  };
}

async function update(key: string, nonce: string, apply: (submission: Submission) => Submission): Promise<Submission> {
  while (true) {
    const current = await readSubmission<Submission>(key);
    if (!current || current.value.nonce !== nonce) throw new Error('This approval changed in another window. Try again.');
    const next = apply(current.value);
    if (next === current.value || await writeSubmission(key, current.revision, next)) return next;
  }
}

async function prepare(
  key: string, request: RequestIdentity, signing: Signing, reader: KamuiReader,
  calls: Call[], saying: string, session?: RegistrySession,
): Promise<Submission> {
  const intentBytes = new TextEncoder().encode(JSON.stringify([request.redirectUri, calls]));
  const intent = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', intentBytes))).join(',');
  while (true) {
    const previous = await readSubmission<Submission>(key);
    const attempt = previous?.value;
    let now = Math.floor(Date.now() / 1000);
    if (attempt) {
      if (attempt.intent !== intent) throw new Error('This request matches an earlier approval ID but asks for different actions. Return to the site for a new request.');
      if (attempt.settlement) {
        if (attempt.settlement.transaction !== null || attempt.hashes.length === 0) return attempt;
        const transaction = await verifiedHash(attempt.hashes);
        return transaction === null ? attempt : update(key, attempt.nonce, (current) => settled(current, transaction));
      }
      status('Checking whether the earlier attempt went through…');
      const block = await acceptedBlock();
      if (!(await reader.isOutsideNonceAvailable(attempt.nonce, block.block_hash))) {
        const transaction = await verifiedHash(attempt.hashes);
        return update(key, attempt.nonce, (current) => current.settlement ? current : settled(current, transaction));
      }
      if (block.timestamp < attempt.executeBefore) return attempt;
      now = Math.max(now, block.timestamp);
    }

    status(saying);
    const call = await signing.outside(calls, now + WINDOW_SECONDS);
    const calldata = call.calldata as string[];
    const next: Submission = {
      origin: new URL(request.redirectUri).origin, at: now, intent, session, call,
      nonce: calldata[1]!, executeBefore: Number(BigInt(calldata[3]!)), hashes: [],
    };
    if (await writeSubmission(key, previous?.revision ?? null, next)) return next;
  }
}

export async function sendOnce(
  record: AccountRecord, request: RequestIdentity, signing: Signing, reader: KamuiReader,
  calls: Call[], url: string, saying: string, what: string, session?: RegistrySession,
): Promise<{ transaction: string | null; markAnswered: () => Promise<void> }> {
  const key = submissionKey(record, request);
  const attempt = await prepare(key, request, signing, reader, calls, saying, session);
  const markAnswered = async () => {
    await update(key, attempt.nonce, (current) => current.settlement && !current.settlement.reported
      ? { ...current, settlement: { ...current.settlement, reported: true } }
      : current);
  };
  if (attempt.settlement) return { transaction: attempt.settlement.transaction, markAnswered };

  status(saying);
  const again = 'When you are ready, press Approve again: Kamui first checks whether it went through, and never sends it twice.';
  const unguard = guardLeaving();
  try {
    const call = attempt.call;
    if (!call) throw new Error('The saved approval is missing its signed transaction.');
    let transaction: string;
    try {
      transaction = await sponsor(url, call);
    } catch (error) {
      if (mayHaveBeenSent(error)) throw new Error(`Kamui's service did not confirm that ${what} was sent, so it may or may not have gone through. ${again}`, { cause: error });
      throw error;
    }
    await update(key, attempt.nonce, (current) => current.settlement?.transaction || current.hashes.includes(transaction)
      ? current
      : { ...current, hashes: [...current.hashes, transaction] });
    status('Waiting for the network…');
    try {
      const receipt = await provider.waitForTransaction(transaction, { errorStates: ['REVERTED'] });
      if (!succeeded(receipt)) throw new Error('The receipt does not yet show a successful accepted transaction.');
    } catch (error) {
      if (mayHaveBeenSent(error)) throw new Error(`Starknet has not confirmed ${what} yet, so it may or may not have gone through. ${again}`, { cause: error });
      throw error;
    }
    await update(key, attempt.nonce, (current) => settled(current, transaction));
    return { transaction, markAnswered };
  } finally {
    unguard();
  }
}

type Notice = { at: number; session?: RegistrySession; liveUntil?: number };

export async function reconcileSubmissions(record: AccountRecord, reader: KamuiReader, request?: RequestIdentity): Promise<Notice[]> {
  const activeKey = request && submissionKey(record, request);
  const origin = request && new URL(request.redirectUri).origin;
  try {
    const keys = await submissionKeys(prefix(record));
    let block: ReturnType<typeof acceptedBlock> | undefined;
    const notices = await Promise.all(keys.filter((key) => key !== activeKey).map(async (key): Promise<Notice | null> => {
      try {
        const current: Entry | null = await readSubmission<Submission>(key);
        if (!current || current.value.settlement?.reported) return null;
        const value = current.value;
        let next = value;
        if (!value.settlement) {
          const snapshot = await (block ??= acceptedBlock());
          if (await reader.isOutsideNonceAvailable(value.nonce, snapshot.block_hash)) {
            if (snapshot.timestamp >= value.executeBefore) await writeSubmission(key, current.revision, null);
            return null;
          }
          next = settled(value, await verifiedHash(value.hashes));
        }

        let liveUntil: number | undefined;
        if (value.session) {
          const live = await reader.session(value.session.publicKey);
          if (live.exists && live.validUntil >= Math.floor(Date.now() / 1000)) {
            liveUntil = live.validUntil;
            if (live.validUntil === value.session.validUntil) await queueSession(value.session, true);
          }
        }

        if (value.origin !== origin) {
          if (next !== value) await writeSubmission(key, current.revision, next);
          return null;
        }
        next = { ...next, settlement: { ...next.settlement!, reported: true } };
        if (!await writeSubmission(key, current.revision, next)) return null;
        return { at: value.at, session: value.session, liveUntil };
      } catch {
        return null;
      }
    }));
    return notices.filter((notice) => notice !== null);
  } catch {
    return [];
  }
}
