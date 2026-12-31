// What a guardian recovery sends: the three calls Kamui's backend relays, and the initiation as a
// call that is not sent, which is how a guardian's answer is checked before it is counted.
import { initiateGuardianRecoveryCall, OWNER_KINDS, type GuardianApproval } from '../../sdk/src';
import { config, provider } from './context';
import { mayHaveBeenSent } from './explain';
import type { PendingGuardianRecoveryRecord } from './guardian-recovery-state';

/** The backend's own refusal of a relay. It refuses before it signs or sends anything, so nothing is on its way. */
export class RelayRefused extends Error {}
/** A relay that did not give a transaction: the backend's code, and when it says to try again. */
type RelayError = Error & { code?: string; retryAfterMs?: number };

export async function relay(body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${config.apiUrl}/recovery/guardian`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const answer = (await res.json().catch(() => ({}))) as { transaction_hash?: string; error?: string };
  if (res.ok && answer.transaction_hash) return answer.transaction_hash;
  const message = `Kamui could not send the recovery (${answer.error ?? res.status}).`;
  // A 4xx with the API's error code is a refusal before the send; a 5xx or no answer may hide one.
  const refused = res.status >= 400 && res.status < 500 && typeof answer.error === 'string';
  const wait = Number(res.headers.get('retry-after') ?? NaN);
  throw Object.assign(new (refused ? RelayRefused : Error)(message), {
    code: answer.error,
    ...(Number.isFinite(wait) ? { retryAfterMs: wait * 1000 } : {}),
  } satisfies Partial<RelayError>);
}

/**
 * Whether a failed relay sent nothing, so that the approvals can be sent again. An earlier attempt
 * still on its way (GUARDIAN_RELAY_PENDING) is a refusal too, but of a second one.
 */
export function relaySentNothing(error: unknown): boolean {
  const { code } = error as RelayError;
  if (code === 'GUARDIAN_RELAY_PENDING') return false;
  return error instanceof RelayRefused || (code !== undefined && !mayHaveBeenSent(new Error(`sponsor: ${code}`)));
}

const PREFIX = 'Guardians: ';
const hexOf = (text: string) => [...text].map((char) => char.charCodeAt(0).toString(16)).join('');
const textOf = (hex: string) => hex.replace(/../g, (byte) => String.fromCharCode(parseInt(byte, 16)));

/**
 * The guardian rule a call was refused by ("bad approval"), or null for any other failure. Some
 * nodes give the reason as text, others only as the felt. Read from the node's answer alone: the
 * error's message repeats what was sent, and a signature could spell a reason.
 */
export function guardianReason(error: unknown): string | null {
  const answered = JSON.stringify((error as { baseError?: { data?: unknown } } | null)?.baseError?.data ?? '');
  const text = answered.match(/Guardians: ([a-z0-9 ]+)/i)?.[1];
  if (text) return text;
  const felt = answered.match(new RegExp(`0x(${hexOf(PREFIX)}(?:[0-9a-f]{2})+)`, 'i'))?.[1];
  return felt ? textOf(felt).slice(PREFIX.length) : null;
}

/**
 * Runs the initiation with these approvals as a call that is not sent and costs nothing. Null when
 * the account would start the recovery, or the rule it is refused by: "below threshold" means that
 * every approval in it is good and more are needed.
 */
export async function tryInitiation(
  { account, device, expiresAt }: Pick<PendingGuardianRecoveryRecord, 'account' | 'device'> & { expiresAt: number },
  approvals: GuardianApproval[],
): Promise<string | null> {
  try {
    await provider.callContract(
      initiateGuardianRecoveryCall(account, OWNER_KINDS.STARK, [device.publicKey], expiresAt, approvals),
    );
    return null;
  } catch (error) {
    const reason = guardianReason(error);
    if (reason === null) throw error;
    return reason;
  }
}
