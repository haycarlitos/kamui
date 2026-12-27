# Client-proving validation — 12 November 2026

Existing-account Google recovery now passed live on Sepolia in [run 11](https://github.com/starknet-innovation/kamui/blob/c0c664394f70989050479a94a7456f82116c6bbc/spikes/s1/results/run-11-client-proving.md). No commit, push or cloud deployment was performed. The API and Google-only keychain were restarted on ports 3000 and 5173 with the new code. The unused local Docker prover was stopped. The live test enrolled one new browser device, retained all three prior keys, and advanced the session epoch from 6 to 7.

## Checks completed

- 109 SDK tests and TypeScript pass. Coverage includes JWT-free existing-account relay, first-deployment authentication, unchanged idempotency capability after a lost response, malformed V2 output, expiring tokens, changed owners anchor and no server fallback.
- 158 backend tests and TypeScript pass. The new cases cover V2 profile/output binding, authentication/pepper confirmation/caps, journal secrecy, duplicate/conflicting submissions, lost broadcast response, accepted-receipt reconciliation after reopen, and sanitized upstream failures.
- The initial UI matrix ran 213 cases: 203 passed, three opt-in runtime cases skipped, six CSP/network expectations needed updating for Wasm/public acquisition, and one installed-Chrome context closed during the dropped-status test. The corrected security/login group passed all 24 targeted cases across Chromium/Firefox/WebKit; Chrome used the bundled Chromium for that rerun. All 21 current prover failure-path cases passed across those browsers, including cancellation/deadline during preparation and missing assets before paid work. A final 12-case rerun covered the early capability/asset guards, new-device sign-in and stale sign-in page after the final changes; all passed. Those UI tests replace the prover with a test double; they do not establish Firefox/WebKit proving support.
- Four public-origin server tests, keychain TypeScript, complete pinned-asset verification, relative documentation links and `git diff --check` pass. Terraform formatting passes. Offline Terraform validation could not complete because local module installation metadata is absent; no account APIs or plan/apply were used.

## v1.1.2 repin — 10 December 2026

The pin moved from v1.0.2 to [v1.1.2](https://github.com/starknet-innovation/snip-36-prover-wasm/releases/tag/v1.1.2) (commit `e101c56a65072d62c9f4307a1436ca0eeeaffc4b`) because v1.0.x compiles classes with Cairo 2.19.6 and cannot load Sierra 1.10.0, which scarb 2.22.0 emits. The Sepolia dress rehearsal of the mainnet registry runbook (#83) hit "Browser proving failed" on v1.0.2; the same Google recovery succeeded with the v1.1.2 executor swapped in locally.

- Every downloaded release asset matched the release's SHA256SUMS. The served JavaScript matches the v1.1.2 tag's `web/` sources byte for byte; `auth/browser_virtual_os.js` also equals the `executor-bindings.tar.gz` asset and the binding recorded in `build-provenance.json`. Its diff from v1.0.2 is reordered wasm-bindgen exports plus a `performance.now` import; the exports the Worker uses (`public_preexecute`, `run_virtual_os`, `allocation_metrics`) keep their signatures, and it adds no network or storage access.
- The profile is unchanged: `prover-profile.mjs` and the release's `pins.json` keep program `0x1c7be3225dfb33359b3ba9ffbe1542b7da27879b6d89f47b967e512463fd324`, `PROOF2` and the 35-byte header, matching `V2_PROGRAM` and `V2_HEADER` in `sdk/src/client-proving.ts`.
- The opt-in real-Worker runtime test passed in bundled Chromium 158 on upstream's public capture (sample built from the tag's `fixtures/captured-execution.json`): proof 231,440 bytes with the pinned header, output preimage carrying the program above and Sepolia config `0x57ed4d…4dc57`, recursive proving 70.7 s, execution 2.2 s, Wasm linear memory 3,203,596,288 bytes.
- Keychain browser suite: Firefox and WebKit pass. Installed Chrome has 19 failures (frame, guardians, keychain, passkey, popup, storage-loss specs) that are the same set on `main` at the same base, plus intermittent ones that pass on rerun; none is in the proving specs.
- Live Google recovery on Sepolia with this commit's bundle, unmodified (10 December 2026). A local pepper, API and keychain were pointed at the rehearsal contracts: registry `0x7652fd…e761`, KamuiAccount class `0x416c07…3c5e` (scarb 2.22.0, Sierra 1.10.0) and executor `0xd17ddd…e67`. A Google sign-in in installed Chrome with no stored device key proved in the browser (proof 230,689 bytes, 9 facts). The relayer then submitted `recover` for account `0x6c2bd403…d718`: tx `0x13d24df094f7cfb3aef2e87e6eaed3364f3c83f4cffa28d4f6e629f558d0dda`, `SUCCEEDED`, `ACCEPTED_ON_L2` in block 19446103, fee 1.548 STRK. The recovery job reported `succeeded`. An earlier sign-in from a browser that still held the rehearsal's device key skipped proving, as designed for an existing owner.

## v2.0.1, 24 December 2026

[v2.0.1](https://github.com/starknet-innovation/snip-36-prover-wasm/releases/tag/v2.0.1) (commit `90cc0db85363a9646db4b25c1d8a79d09531000f`) changes how the prover module of v2.0.0 reserves memory. The executor, Workers, transport and profile files are byte-identical to v2.0.0.

- Every downloaded release asset matched the release's SHA256SUMS, and the served JavaScript is the tag's `web/` sources.
- The keychain server served the release to bundled Chromium 159 on a 4-core Linux machine with 16 GB, and its Workers executed and proved upstream's three public captures. All three v2.0.1 proofs have the SHA-256 upstream records for the unmodified native prover (for example `96a2e7bdb96a...` for the balance capture), and v2.0.0 made the same balance proof.

| Balance capture | Wasm linear memory | Chromium, all processes (PSS, sampled every 0.5 s) | Recursive proving |
|---|---|---|---|
| v2.0.0 | 4,919,984,128 bytes | 5.85 GB | 257 s |
| v2.0.1 | 3,338,469,376 bytes | 3.74 GB | 225 s |

One run each, and other tests ran during the v2.0.0 one, so the times are not a comparison. With the browser and the keychain server limited to 5 GB together and no swap, v2.0.0 ran out of memory and the tab crashed, and v2.0.1 finished the same proof with a peak of 3.80 GB. That limit is a stand-in for a small computer, not a test on one. Not tested here: Kamui's own `prove_jwt` with this release, a real sign-in, a proof sent to a network, and a computer with 8 GB.

### Firefox 162, 24 December 2026

The keychain's own prover code made Kamui's `prove_jwt` proof with v2.0.1 in the released Firefox 162.0.2 (headless, a new profile, a Mac with 36 GB), for a deployed Sepolia test account whose tokens a throwaway issuer signs.

- Seven proofs finished, in 142 to 161 s, with 3,368,288,256 bytes of Wasm linear memory. In one more run Firefox closed after 134 s of proving, with no crash report and other tests running on the same computer; the cause was not found.
- For one of them, a simulated `recover` on Sepolia was accepted with its proof facts, and reverted without them and with a changed message. A simulation does not verify the proof itself, and nothing was sent.

Not tested here: a computer with less memory. A real Google sign-in in Firefox 162, with its proof accepted on mainnet, is in the mainnet section below.

## Real Worker proof

[Recorded public runtime measurements](https://github.com/starknet-innovation/kamui/blob/c0c664394f70989050479a94a7456f82116c6bbc/spikes/s1/results/client-proving-runtime-2026-11-12.json) came from the opt-in [runtime test](tests/prover-runtime.spec.ts) against the keychain's actual pinned asset server and CSP. It executes upstream's public balance capture offline, then proves in real Workers. It does not use a JWT, device key, remote prover or paid transaction.

- Upstream v1.0.1, commit `32596db806409e8e24008cc922bc80ae164854b8`, V2 standard build; the expected Wasm hash, byte count and full 35-byte circuit header matched.
- Proof: 231,440 bytes; recursive proving: 71.01 seconds; execution: 2.26 seconds.
- Wasm linear memory: 3,203,596,288 bytes; peak requested Rust allocations: 2,347,735,761 bytes. These are different metrics; neither is a measured browser RSS or Kamui JWT requirement.
- Playwright's bundled Chromium 158.0.8127.18 completed successfully. Its Desktop Chrome preset supplies the user-agent recorded in the JSON; the user-agent is not host OS evidence.
- The installed Google Chrome process closed with a native SIGSEGV during this runtime test. Reducing Docker memory pressure and launching with a clean child environment did not resolve that installation's failure. It is not a passing installed-Chrome proof test. The initial 33-byte header assertion was also corrected to the pinned 35-byte header and the real bundled-browser run then passed.

Reproduce with a pinned upstream checkout containing the public fixture, from `keychain/` after installing/verifying assets and the Playwright Chromium build:

```sh
KAMUI_TEST_BUNDLED_CHROMIUM=1 SNIP36_SOURCE=/path/to/snip-36-prover-wasm \
  BUN=/path/to/current/bun ./node_modules/.bin/playwright test --project=chrome prover-runtime.spec.ts
```

The test writes public measurements to its ignored output directory. To use an already running local keychain for this **runtime test only**, set `KAMUI_TEST_EXTERNAL_ORIGIN=http://localhost:5173`. Other UI tests rely on their isolated fake-service origins and must use the default test server.

## Android phone, public capture (issue #44, step 1a, 2026-12-21)

The pinned prover (v1.1.2, `standard` build) ran the same public capture in Chrome on a phone, through `tests/android-prover.spec.ts` (USB, `adb reverse` to the test keychain, Chrome driven over its DevTools socket). Device: Google Pixel 7a (Tensor G2, 7.6 GB visible to Android, `navigator.deviceMemory` 8), Android 17, Chrome 158.0.8127.125. memory64 was available; the `mobile` client hint was true.

| Run | Total | Recursive proving | Execution | Largest Chrome process (RSS) | Least memory left on the phone |
|---|---|---|---|---|---|
| 1 | 192 s | 183 s | 5.9 s | 3,266 MB | 323 MB |
| 2 | 195 s | 186 s | 5.9 s | 3,301 MB | 474 MB |
| 3 | 202 s | 193 s | 5.9 s | 3,299 MB | 439 MB |

All three proofs were valid and byte-identical to the desktop proof of the same capture (231,440 bytes, SHA-256 `0dd8e1aa60af…`); Wasm linear memory 3,203,596,288 bytes, as on desktop. The same capture on this Mac's desktop Chromium: 70 s of proving, 2.2 s of execution. Not measured: battery and temperature, a phone with more memory, and Kamui's own `prove_jwt` (run 11 measured 3.57 GB of Wasm memory for it on desktop, against 3.2 GB here, so an 8 GB phone may not have room).

## Android phone, Kamui's login proof (issue #44, step 1b, 2026-12-21)

The hosted Sepolia keychain (image `69a2c6310cbe`, `KAMUI_MEASURE_PROOF=1` for this run only) made Kamui's own `prove_jwt` login proof in Chrome on the same Pixel 7a (Android 17, Chrome 159, `deviceMemory` 8), through "Measure with Google" for a Google account with an existing Sepolia account. The SDK checked the proof's facts against the account; the proof was not relayed, so the on-chain verifier did not see it. One run, measured at 13:58 UTC. Chrome's memory was sampled over USB every 3 s.

| | Pixel 7a, `prove_jwt` | Pixel 7a, public capture (1a, mean of 3) | Desktop, `prove_jwt` (run 11) |
|---|---|---|---|
| Wall time, button to result | 451 s | 196 s | |
| Recursive proving | 364 s | 187 s | 117 s |
| Execution (of which state acquisition over the network) | 83 s (80 s) | 5.9 s | |
| Prover Wasm linear memory | 3,708,354,560 bytes | 3,203,596,288 bytes | 3,574,595,584 bytes |
| Prover peak requested allocation | 3,692,519,472 bytes | 2,347,735,761 bytes | |
| Largest Chrome process (RSS) | 3,649 MB | about 3,290 MB | |
| Least memory left on the phone | 101 MB | 323 to 474 MB | |
| Proof | 234,033 bytes | 231,440 bytes | 231,792 bytes |

Reading: an 8 GB Android phone can make the login proof in the browser, with no app and no server, but with about 100 MB to spare; with another app in memory Android would likely have stopped the tab. 8 GB is not a safe minimum. A phone with more memory, heat and battery, and repeat runs are not measured. The peak allocation of 3.69 GB leaves little room under the 4 GB limit of 32-bit WebAssembly, which matters for a build without memory64 (#44 step 2).

## Mainnet sign-ins on real devices, 27 December 2026

One test Google account, the hosted mainnet keychain (`https://keychain.kamui.page`, prover v2.3.1, Spanish UI, `measureProof` off), real sign-ins: the relayer paid every transaction and nothing was simulated. The keychain uses the release's threaded module when the page that proves is cross-origin isolated, with `min(8, hardwareConcurrency)` threads: `crossOriginIsolated` read true on the Galaxy's and the Mac Safari's pages, and Firefox's callback page is isolated by the server; all three report 8 or more cores, so 8 threads everywhere here (from the code, not read from the module). Account `0x64980279f0ef079c43b5acaa49e7040aaaa19d8dc2e4308dcfa3329226ca078`, class `0x706fed1f6ab5400d24a70c76d6f0123a457109fd9a5fb31a896f0c0416067e7`.

| Step | Device | Proof | Browser memory at the peak | Transaction |
|---|---|---|---|---|
| New account and first device, Google | Galaxy S24 Ultra (12 GB, Android 17), Chrome 159.0.8154.112, `deviceMemory` 8 | 149 s | 2,604 MB (all Chrome processes, PSS), largest process 2,038 MB | deploy `0x2b9b6ef2b8a1454afa8a483e04b5804420aed1f2f42797c6d3d1dc4a2581d2f` (block 20134757, 0.3284 STRK, 22,806,121 L2 gas); login `0x297a934549518ebb79537b8f3b03276a66266d1e3a452ca85406a53ac89f0ac` (block 20134854, 1.4355 STRK, 99,562,328 L2 gas) |
| Second device, Google | MacBook Pro M3 Pro (18 GB, macOS 26.7.5), Safari 26.6.2 | about 50 to 55 s | 2,825 MB (Safari and every WebKit process, RSS), largest 2,272 MB | `0x7301a1fab19b1cdf8f40a99e30e26c40caad950e0bb5bc553cd91207c010d49` (block 20135173, 1.4100 STRK, 97,617,528 L2 gas) |
| Passkey added, kept the device key | the same Mac, Safari, iCloud Keychain, Touch ID | none | | `0x34841cb1eba5dcdb6e0ebfd8b11f9a73c0676a125061c8fc60eea987cd820d0` (block 20137137, 1.0297 STRK, 71,488,630 L2 gas) |
| Sign-in with the synced passkey | iPad Air 5 (8 GB, iPadOS 26.5), Safari | none | | none |
| Third device, Google | the same Mac, Firefox 162.0.2, a new profile | about 30 to 35 s | 3,210 MB (every Firefox process, RSS, 12 processes), largest 1,807 MB | `0x7ddc984fec277a8b2fa1653b57892b85eef7b23de1794ca5863213c50f06c0` (block 20137914, 1.4214 STRK, 97,748,628 L2 gas) |
| Sign-in with the synced passkey | iPhone 12 (4 GB, iOS 27.3.1), Safari | none | | none |

Kamui paid 5.63 STRK for the transactions above. `get_owners` on the account returned the four keys afterwards: the Galaxy's, the Mac's Safari key, the passkey and the Mac's Firefox key.

- **Galaxy.** Timed from the page, sampled every 3 s over Chrome's DevTools socket: back from Google at 00:31:57 UTC, account created 00:32:13 to 00:32:25, proof 00:32:25 to 00:34:54 (module start included), proof sent and the device added by 00:35:07; 3 min 10 s in all. Memory from `dumpsys meminfo` every 3 s: 565 MB before the proof, 2,604 MB at the peak, the system never below 2,675 MB available. Chrome was not killed or reclaimed; `lmkd` dropped seven cached apps (83 to 157 MB each) at 00:33:05. The page offered the proof because Chrome reported `deviceMemory` 8 (the cap, on a 12 GB phone) and was cross-origin isolated. This is the first whole Google sign-in with the threaded prover on a phone that a network accepted, and a `prove_jwt` proof of v2.3.1 accepted on chain, which #234 left to be done.
- **Safari.** No page reading (Apple Events were off during the run), so the proof time is the span from the rise of WebKit's memory (00:42:50) to the transaction's block (00:43:46), minus the time the relayer takes. This Safari reports `WebAssembly.validate` false for memory64, `crossOriginIsolated` true and `SharedArrayBuffer`; the threaded module is what made Safari possible. WebKit kept the memory for two minutes after the Worker ended.
- **Firefox.** Same method: memory rose at 01:59:32 and the transaction's block is 02:00:03. Firefox was installed for this run and had one tab.
- **Passkey.** The iPad and the iPhone were offered no Google sign-in (a tablet, and a phone whose Safari reports no memory) and signed in with "Usar una llave de acceso" at once, with no transaction and no new owner. While the passkey transaction was pending on the Mac, the page also showed the `ACCOUNT_FUNDING_CAP` sentence ("Kamui ya pagó todas las transacciones de tu cuenta que permite por ahora. Vuelve a intentarlo en una hora."): most likely a second click while the first add was in flight, refused by the per-account bound of the wallet operation. The first add confirmed. Not re-tested.

Not measured: the thread count the modules actually ran with (taken from the code), Chrome's own memory split between the prover Worker and the page, battery and temperature on the Galaxy, and an Android phone with 8 GB on this release. Popup mode was exercised later the same day from a test page on the `game-starter` preset's origin; the table is in [docs/guide/popup.md](../docs/guide/popup.md#limits).

## Still required

The open items are listed once, in [CLIENT_PROVING.md](CLIENT_PROVING.md#remaining-acceptance-gates). Two come from the runs above and are not in that list: the native browser crash seen in the installed Chrome, and the restored-tab pending-key mismatch.
