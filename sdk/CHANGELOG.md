# Changelog

## Unreleased

Added:

- `KamuiSponsorError`, thrown by `sponsor()` in place of a plain `Error`: `code` (the backend's code, `REVERTED` for `REVERTED: <reason>` with the reason in `detail`; `NETWORK` when the request never got an answer; `HTTP_ERROR` for an error answer without a code; `NO_TRANSACTION_HASH` for a 2xx without a hash), `status`, `retryAfterMs` from the `retry-after` header. `message` is unchanged (`sponsor: <error>`, `sponsor: <status>`), so apps that matched on it keep working. A failed `fetch` is now caught and thrown as `NETWORK` instead of the browser's raw `TypeError` or `AbortError`; the original error is `cause`, so code that checked `instanceof TypeError` or `name === 'AbortError'` should check `error.cause` instead. `retryAfterMs` falls back to the backend's defaults (1 s for `RELAYER_BUSY`, 60 s for other 429 and 503 answers) when the header is unreadable, as it is cross-origin unless the route sends `Access-Control-Expose-Headers: retry-after`.
- `describeSponsorError(code)`: `{ title, hint, retry: 'now' | 'later' | 'never' | 'check-chain', spent }` for every code the backend answers on `/sponsor` and `/wallet/sponsor`, with a generic answer for an unknown one; `SPONSOR_ERRORS` is the table; `parseRetryAfter(header)`.

Breaking:

- Removed the iframe (`frame`) transport mode: deleted `sdk/src/frame.ts` and its exports, removed `mode: 'frame'` from `KamuiWallet`, removed the `framed` WebAuthn `crossOrigin` bypass from `checkClientData`, `webauthnPayload`, and `passkeyOwnerSigner`, and removed the keychain `/frame` route. Use `mode: 'redirect'` (default) or `mode: 'popup'` instead.
- Pruned deleted owner kinds (`P256`, `SECP256K1`, `EIP712_SECP256K1`, `ED25519`, `JWT_ES256`, `JWT_ES256_APPLE_SUB`) from `OWNER_KINDS`, `ownerKindName`, `OWNER_VALIDATE_GAS`, and `placeholderPayload`, and removed `EVM_KINDS`, `evmTypedData`, `eip712Digest`, `evmDigest`, `passkeysAvailable`, and the `typed_data` / `envelope` option of `evmOwnerSigner` (which now signs `EIP191_SECP256K1` via `personal_sign` only).
- Removed leftover `IVerifierRegistry` plumbing (`VERIFIER_TIMELOCK_SECONDS`, `proposeVerifierClassCall`, `executeVerifierClassCall`, `cancelRegistryOpCall`, `verifierOpId`, `verifierOpPayload`, `KamuiReader.verifierProposal`, and `KamuiReader.liveOp`). All four shipped verifier kinds (`STARK`, `WEBAUTHN_P256`, `STARK_SNIP12`, `EIP191_SECP256K1`) are pinned in the account class.

Fixed:

- `completeLogin` refuses an existing account whose class has no `get_owner_at` (owner slots) before the proof and the sponsored `recover`: such an account could be recovered but not used afterwards. New `KamuiReader.supportsOwnerSlots()`.

## 0.2.0 (2026-12-10)

First release on npm as `@starknetfoundation/kamui-sdk` (0.0.0 is a deprecated placeholder). Breaking compared with 0.1.0:

- `clientProofFacts(preimage, expectedMessage, chainId)` takes the network's chain id (felt). The proof's OS config hash is now checked against that network's pin (`v2ConfigFor`): Sepolia `0x57ed4d5e…dc57`, mainnet `0x5b3bc83b…e2d7a`. A network without a pin throws `prover: no proving profile for this network`.
- `browserRecoverBackend({ chainId, ... })` takes the network the caller is configured for, and refuses before any request or proof when its provider reports another network.

Added: `V2_MAINNET_CONFIG`, `v2ConfigFor(chainId)`.

## 0.1.0

First version.
