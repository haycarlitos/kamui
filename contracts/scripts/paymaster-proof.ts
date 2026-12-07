// M2 evidence: a Kamui backend on mainnet hands signed outside executions to an external
// SNIP-29 paymaster instead of its own relayer. Uses the M1 test account and keys from
// mainnet-proof.state.json and posts to a running backend; nothing here signs with a relayer.
//
//   export STARKNET_RPC_URL=...   a mainnet JSON-RPC endpoint (reads and the receipt)
//   export BACKEND_URL=http://localhost:3999
//   export KAMUI_APP_KEY=...      an app key from the backend's SPONSOR_BUDGETS_FILE
//   bun run paymaster-proof.ts owner-ping | session-ping
import { OutsideExecutionVersion, RpcProvider, ec, hash, json, num, outsideExecution, shortString, typedData } from 'starknet';

const phase = process.argv[2];
const RPC = process.env.STARKNET_RPC_URL;
const BACKEND = process.env.BACKEND_URL;
const APP_KEY = process.env.KAMUI_APP_KEY;
if (!phase || !RPC || !BACKEND || !APP_KEY) { console.error('usage: STARKNET_RPC_URL=... BACKEND_URL=... KAMUI_APP_KEY=... bun run paymaster-proof.ts <owner-ping|session-ping>'); process.exit(2); }

const STATE = `${import.meta.dir}/mainnet-proof.state.json`;
const ANY_CALLER = '0x414e595f43414c4c4552';
const provider = new RpcProvider({ nodeUrl: RPC });
const chainId = await provider.getChainId();
if (shortString.decodeShortString(chainId) !== 'SN_MAIN') throw new Error('this script is for mainnet');
const state = json.parse(await Bun.file(STATE).text());
const felt = (x: bigint | number | string) => num.toHex(BigInt(x));
const poseidon = (xs: (bigint | string | number)[]) => felt(ec.starkCurve.poseidonHashMany(xs.map((x) => BigInt(x))));
const derive = (label: string) => poseidon([state.seed, shortString.encodeShortString(label)]);
const OWNER_KEY = num.toHex(BigInt(derive('owner')) % ec.starkCurve.CURVE.n);
const SESSION_KEY = num.toHex(BigInt(derive('session')) % ec.starkCurve.CURVE.n);
const account: string = state.account;
const ping = { contractAddress: state.target, entrypoint: 'ping', calldata: [] as string[] };
const view = async (entrypoint: string, calldata: string[] = []) => provider.callContract({ contractAddress: account, entrypoint, calldata });

const now = Math.floor(Date.now() / 1000);
const after = now - 120;
const before = now + 900;
let nonce: string;
let signature: string[];
if (phase === 'owner-ping') {
  nonce = felt(BigInt('0x' + Buffer.from(crypto.getRandomValues(new Uint8Array(31))).toString('hex')));
  const oe = outsideExecution.getTypedData(chainId, { caller: ANY_CALLER, execute_after: after, execute_before: before }, nonce, [ping], OutsideExecutionVersion.V2);
  const { r, s } = ec.starkCurve.sign(typedData.getMessageHash(oe, account), OWNER_KEY);
  signature = [felt(r), felt(s)];
} else if (phase === 'session-ping') {
  const validUntil = Number(state.ops.sessionValidUntil);
  // A session's nonces are its base plus an offset below max_calls; take the first one still free.
  const [base] = await view('get_session_nonce_base', [ec.starkCurve.getStarkKey(SESSION_KEY)]);
  const [, maxCalls] = (await view('get_session_data', [ec.starkCurve.getStarkKey(SESSION_KEY)])).map((x) => Number(BigInt(x)));
  nonce = '';
  for (let offset = 0; offset < maxCalls!; offset++) {
    const candidate = felt(BigInt(base!) + BigInt(offset));
    await new Promise((r) => setTimeout(r, 400));
    if (BigInt((await view('is_valid_outside_execution_nonce', [candidate]))[0]!) === 1n) { nonce = candidate; break; }
  }
  if (!nonce) throw new Error('the session has used every reserved nonce');
  const oe = outsideExecution.getTypedData(chainId, { caller: ANY_CALLER, execute_after: 0, execute_before: validUntil }, nonce, [ping], OutsideExecutionVersion.V2);
  const { r, s } = ec.starkCurve.sign(typedData.getMessageHash(oe, account), SESSION_KEY);
  signature = [ec.starkCurve.getStarkKey(SESSION_KEY), felt(r), felt(s), felt(validUntil)];
} else throw new Error(`unknown phase ${phase}`);

const bounds = phase === 'owner-ping' ? [felt(after), felt(before)] : ['0x0', felt(Number(state.ops.sessionValidUntil))];
const calldata = [ANY_CALLER, nonce, ...bounds, '0x1', ping.contractAddress, hash.getSelectorFromName('ping'), '0x0', felt(signature.length), ...signature];

// Diagnosis only: with PAYMASTER_DIRECT_URL and PAYMASTER_API_KEY set, send the same SNIP-29 request
// the backend would send and print the paymaster's error data, which the backend hides on purpose.
if (process.env.PAYMASTER_DIRECT_URL) {
  const oe = outsideExecution.getTypedData(chainId, { caller: ANY_CALLER, execute_after: Number(BigInt(bounds[0]!)), execute_before: Number(BigInt(bounds[1]!)) }, nonce, [ping], OutsideExecutionVersion.V2);
  const message = oe.message as Record<string, unknown>;
  message['Execute After'] = bounds[0]; message['Execute Before'] = bounds[1];
  const id = crypto.randomUUID();
  const payload = { jsonrpc: '2.0', id, method: 'paymaster_executeTransaction', params: {
    transaction: { type: 'invoke', invoke: { user_address: account, typed_data: oe, signature } },
    parameters: { version: '0x1', fee_mode: { mode: 'sponsored' } },
  } };
  const direct = await fetch(process.env.PAYMASTER_DIRECT_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paymaster-api-key': process.env.PAYMASTER_API_KEY ?? '' }, body: JSON.stringify(payload) });
  const out: any = await direct.json().catch(() => null);
  console.log('paymaster', direct.status, JSON.stringify(out?.error ?? out?.result ?? out).slice(0, 600));
  process.exit(0);
}
const started = Date.now();
const response = await fetch(`${BACKEND}/sponsor`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kamui-app-key': APP_KEY }, body: JSON.stringify({ account, calldata }) });
const body: any = await response.json().catch(() => null);
console.log(`backend ${response.status} in ${Date.now() - started} ms:`, JSON.stringify(body));
if (!response.ok || !body?.transaction_hash) process.exit(1);
const tx = body.transaction_hash as string;
const receipt = (await provider.waitForTransaction(tx)) as any;
const sent = (await provider.getTransactionByHash(tx)) as any;
console.log(`${phase}: ${tx}`);
console.log(`  status ${receipt.execution_status} ${receipt.finality_status}, block ${receipt.block_number}`);
console.log(`  fee ${(Number(BigInt(receipt.actual_fee.amount)) / 1e18).toFixed(6)} STRK paid by ${sent.sender_address} (${BigInt(sent.sender_address) === BigInt(account) ? 'the account itself' : 'not the account under test'})`);
console.log(`  l2 gas ${receipt.execution_resources?.l2_gas}`);
