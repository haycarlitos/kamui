// Owner kinds, envelopes and the passkey and wallet payloads: pure functions checked against the
// contract test fixtures (contracts/tests/webauthn_fixture.cairo, snip12_fixture.cairo) and a
// software passkey. No network.
import { describe, expect, test } from 'bun:test';
import { ec, typedData as snip12 } from 'starknet';
import {
  MAX_OWNERS,
  OWNER_ENVELOPE_MAX_LEN,
  OWNER_ENVELOPE_TAG,
  OWNER_KINDS,
  OWNER_VALIDATE_GAS,
  P256_HALF_ORDER,
  P256_ORDER,
  addOwnerOfKindCall,
  approvalTypedData,
  be32,
  byteArrayFelts,
  checkClientData,
  discoverPasskey,
  findPasskeyOwner,
  fromBase64Url,
  hexToBytes,
  isOwnerEnvelope,
  normalizeWalletSignature,
  ownerCommitment,
  ownerEnvelope,
  ownerKey,
  ownerKindName,
  p256PubkeyFelts,
  p256PublicKeyFromFelts,
  parseAuthenticatorData,
  parseDerSignature,
  parseRawP256Signature,
  passkeyOwnerSigner,
  passkeyPublicKeyFromAttestation,
  passkeyPublicKeyFromSpki,
  placeholderPayload,
  registerPasskey,
  removeOwnerOfKindCall,
  starkOwnerSigner,
  toBase64Url,
  verifyStarkSignature,
  verifyWebauthnAssertion,
  walletOwnerSigner,
  webauthnChallenge,
  webauthnPayload,
  newKeyPair,
  type P256PublicKey,
  type WebAuthnAssertion,
} from '../src';
import { ORIGIN, RP_ID, SoftwarePasskeys, cbor, derSignature } from './passkey-helpers';

const CONTRACTS = `${import.meta.dir}/../../contracts`;
const ACCOUNT = '0x222c6332e5b184b8b0ff1016ca6d7cb54a169221b65700cff35ff637e055b3e';

// The WebAuthn fixture the Cairo tests use, read from the generated file.
const webauthnSource = await Bun.file(`${CONTRACTS}/tests/webauthn_fixture.cairo`).text();
const cairoFn = (name: string) => {
  const start = webauthnSource.indexOf(`pub fn ${name}()`);
  if (start < 0) throw new Error(`fixture: no ${name}`);
  return webauthnSource.slice(start, webauthnSource.indexOf('\n}', start));
};
const hexes = (body: string) => [...body.matchAll(/0x[0-9a-fA-F]+/g)].map((m) => m[0]);
const bytesOf = (name: string) => new Uint8Array(hexes(cairoFn(name)).map((h) => Number(BigInt(h))));
const stringOf = (name: string) => JSON.parse(cairoFn(name).match(/\n\s*("(?:[^"\\]|\\.)*")\s*$/)![1]!) as string;
const tupleOf = (name: string) => {
  const [low, high] = hexes(cairoFn(name)).map(BigInt) as [bigint, bigint];
  return (high << 128n) | low;
};
const feltOf = (name: string) => hexes(cairoFn(name))[0]!;
const fixturePubkeyFelts = hexes(cairoFn('pubkey'));
const otherPubkeyFelts = hexes(cairoFn('other_pubkey'));
const fixtureKey: P256PublicKey = p256PublicKeyFromFelts(fixturePubkeyFelts);
const vector = (prefix: 'full' | 'short') => ({
  hash: feltOf(`${prefix}_message_hash`),
  assertion: { authenticatorData: bytesOf(`${prefix}_auth_data`), clientDataJSON: new TextEncoder().encode(stringOf(`${prefix}_client_data`)), signature: { r: tupleOf(`${prefix}_r`), s: tupleOf(`${prefix}_s`) } } satisfies WebAuthnAssertion,
});
const full = vector('full');
const short = vector('short');

// The SNIP-12 fixture.
const snip12Source = await Bun.file(`${CONTRACTS}/tests/snip12_fixture.cairo`).text();
const snipConst = (name: string) => snip12Source.match(new RegExp(`pub const ${name}: felt252 =\\s*(0x[0-9a-fA-F]+|'[^']+')`))![1]!;

describe('kinds and envelopes', () => {
  test('the kinds and the tag are the contract\'s short strings', () => {
    const interfaceSource = Bun.file(`${CONTRACTS}/src/signer/interface.cairo`);
    return interfaceSource.text().then((source) => {
      expect(source).toContain("pub const KIND_STARK: felt252 = 'STARK'");
      expect(source).toContain("pub const KIND_WEBAUTHN_P256: felt252 = 'WEBAUTHN_P256'");
      expect(source).toContain("pub const KIND_STARK_SNIP12: felt252 = 'STARK_SNIP12'");
      expect(BigInt(OWNER_KINDS.STARK)).toBe(BigInt('0x535441524b'));
      expect(BigInt(OWNER_ENVELOPE_TAG)).toBe(BigInt('0x4b414d55495f5349474e45525f5631'));
    });
  });

  test('an envelope is tag, slot, kind, payload, within the contract\'s bounds', () => {
    const envelope = ownerEnvelope(2, OWNER_KINDS.STARK, ['0x1', '0x2']);
    expect(envelope).toEqual([OWNER_ENVELOPE_TAG, '0x2', OWNER_KINDS.STARK, '0x1', '0x2']);
    expect(envelope).toHaveLength(5);
    expect(isOwnerEnvelope(envelope)).toBe(true);
    expect(isOwnerEnvelope(['0x1', '0x2'])).toBe(false);
    expect(() => ownerEnvelope(MAX_OWNERS, OWNER_KINDS.STARK, ['0x1', '0x2'])).toThrow(/slot/);
    expect(() => ownerEnvelope(-1, OWNER_KINDS.STARK, ['0x1', '0x2'])).toThrow(/slot/);
    expect(() => ownerEnvelope(0, OWNER_KINDS.STARK, ['0x1'])).toThrow(/outside/);
    expect(() => ownerEnvelope(0, OWNER_KINDS.WEBAUTHN_P256, Array(OWNER_ENVELOPE_MAX_LEN - 2).fill('0x1'))).toThrow(/outside/);
    expect(ownerEnvelope(0, OWNER_KINDS.WEBAUTHN_P256, Array(OWNER_ENVELOPE_MAX_LEN - 3).fill('0x1'))).toHaveLength(OWNER_ENVELOPE_MAX_LEN);
  });

  test('a Stark key is listed as itself, every other owner as its commitment', () => {
    expect(ownerKey(OWNER_KINDS.STARK, ['0x1234'])).toBe('0x1234');
    const commitment = ownerCommitment(OWNER_KINDS.WEBAUTHN_P256, fixturePubkeyFelts);
    expect(ownerKey(OWNER_KINDS.WEBAUTHN_P256, fixturePubkeyFelts)).toBe(commitment);
    expect(ownerKey(OWNER_KINDS.STARK, ['0x1', '0x2'])).toBe(ownerCommitment(OWNER_KINDS.STARK, ['0x1', '0x2']));
    expect(ownerCommitment(OWNER_KINDS.STARK_SNIP12, fixturePubkeyFelts)).not.toBe(commitment);
  });

  test('kinds have names for approval screens', () => {
    expect(ownerKindName(OWNER_KINDS.STARK)).toBe('device key');
    expect(ownerKindName(OWNER_KINDS.WEBAUTHN_P256)).toBe('passkey');
    expect(ownerKindName(OWNER_KINDS.STARK_SNIP12)).toBe('Starknet wallet');
    expect(ownerKindName('0x99')).toBe('unknown signer');
  });

  test('add_owner_of_kind calldata is kind, pubkey span, acceptance span; removal uses the listed key', () => {
    const call = addOwnerOfKindCall(ACCOUNT, OWNER_KINDS.WEBAUTHN_P256, fixturePubkeyFelts, ['0xa', '0xb']);
    expect(call.entrypoint).toBe('add_owner_of_kind');
    expect(call.calldata).toEqual([OWNER_KINDS.WEBAUTHN_P256, '0x4', ...fixturePubkeyFelts, '0x2', '0xa', '0xb']);
    const removal = removeOwnerOfKindCall(ACCOUNT, OWNER_KINDS.WEBAUTHN_P256, fixturePubkeyFelts);
    expect(removal.entrypoint).toBe('remove_owner');
    expect(removal.calldata).toEqual([ownerCommitment(OWNER_KINDS.WEBAUTHN_P256, fixturePubkeyFelts)]);
    expect(removeOwnerOfKindCall(ACCOUNT, OWNER_KINDS.STARK, ['0x77']).calldata).toEqual(['0x77']);
  });

  test('placeholder payloads have the shape of a real one and fit the envelope', () => {
    const passkey = placeholderPayload(OWNER_KINDS.WEBAUTHN_P256);
    expect(passkey.length).toBe(webauthnPayload(full.assertion, full.hash).length);
    expect(ownerEnvelope(0, OWNER_KINDS.WEBAUTHN_P256, passkey).length).toBeLessThanOrEqual(OWNER_ENVELOPE_MAX_LEN);
    expect(placeholderPayload(OWNER_KINDS.STARK)).toHaveLength(2);
    expect(OWNER_VALIDATE_GAS[OWNER_KINDS.WEBAUTHN_P256]).toBeGreaterThan(OWNER_VALIDATE_GAS[OWNER_KINDS.STARK]);
  });
});

describe('bytes', () => {
  test('ByteArray serialisation: full words, pending word, pending length', () => {
    expect(byteArrayFelts(new TextEncoder().encode('hello'))).toEqual(['0x0', '0x68656c6c6f', '0x5']);
    expect(byteArrayFelts(new Uint8Array(0))).toEqual(['0x0', '0x0', '0x0']);
    const word = new Uint8Array(31).fill(0xab);
    expect(byteArrayFelts(word)).toEqual(['0x1', '0x' + 'ab'.repeat(31), '0x0', '0x0']);
    expect(byteArrayFelts(new Uint8Array([...word, 0x01]))).toEqual(['0x1', '0x' + 'ab'.repeat(31), '0x1', '0x1']);
  });

  test('base64url round-trips and the challenge is the left-padded hash', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(45));
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
    expect(webauthnChallenge(full.hash)).toBe('BbzWNM5GxyNL16SwlZw8Xt7tf1adz7ezPiPX4hl6Ki8');
    // A hash whose top byte is zero still pads to 32 bytes and 43 characters.
    expect(webauthnChallenge(short.hash)).toBe('AACrEs0071areM2Q7xKrNM1W73irkM0S7zSrVs1475A');
    expect(webauthnChallenge('0x1')).toHaveLength(43);
    expect(() => be32(1n << 256n)).toThrow();
  });
});

describe('P-256 keys', () => {
  test('the fixture key packs to the fixture felts and back', () => {
    expect(p256PubkeyFelts(fixtureKey)).toEqual(fixturePubkeyFelts);
    expect(p256PublicKeyFromFelts(fixturePubkeyFelts)).toEqual(fixtureKey);
    expect(() => p256PublicKeyFromFelts(fixturePubkeyFelts.slice(0, 3))).toThrow(/4 felts/);
  });

  test('refuses what the verifier refuses at registration, and off-curve points', () => {
    const zero = new Uint8Array(32);
    expect(() => p256PubkeyFelts({ x: zero, y: zero })).toThrow(/infinity/);
    expect(() => p256PubkeyFelts({ x: fixtureKey.x, y: fixtureKey.x })).toThrow(/not on P-256/);
    expect(() => p256PubkeyFelts({ x: fixtureKey.x.slice(1), y: fixtureKey.y })).toThrow(/32 bytes/);
    expect(() => p256PubkeyFelts({ x: new Uint8Array(32).fill(0xff), y: fixtureKey.y })).toThrow(/not on P-256/);
  });

  test('the key comes out of a P-256 SPKI and out of nothing else', () => {
    const prefix = hexToBytes('3059301306072a8648ce3d020106082a8648ce3d03010703420004');
    const spki = new Uint8Array([...prefix, ...fixtureKey.x, ...fixtureKey.y]);
    expect(passkeyPublicKeyFromSpki(spki)).toEqual(fixtureKey);
    expect(() => passkeyPublicKeyFromSpki(spki.slice(1))).toThrow(/SubjectPublicKeyInfo/);
    const wrongCurve = new Uint8Array(spki);
    wrongCurve[20] = 0x08; // another curve OID
    expect(() => passkeyPublicKeyFromSpki(wrongCurve)).toThrow(/SubjectPublicKeyInfo/);
  });

  test('the key comes out of an attestation object with attested credential data', () => {
    const cose = (entries: [number, unknown][]) => cbor(new Map<bigint | number | string, unknown>(entries));
    const authData = (flags: number, key = cose([[1, 2], [3, -7], [-1, 1], [-2, fixtureKey.x], [-3, fixtureKey.y]])) =>
      new Uint8Array([...new Uint8Array(32), flags, 0, 0, 0, 1, ...new Uint8Array(16), 0, 16, ...new Uint8Array(16).fill(7), ...key]);
    const attestation = (data: Uint8Array) => cbor(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', data]]));
    expect(passkeyPublicKeyFromAttestation(attestation(authData(0x45)))).toEqual(fixtureKey);
    expect(() => passkeyPublicKeyFromAttestation(attestation(authData(0x05)))).toThrow(/no credential data/);
    expect(() => passkeyPublicKeyFromAttestation(attestation(authData(0x45, cose([[1, 2], [3, -257], [-1, 1], [-2, fixtureKey.x], [-3, fixtureKey.y]]))))).toThrow(/ES256/);
    expect(() => passkeyPublicKeyFromAttestation(attestation(authData(0x45, cose([[1, 2], [3, -7], [-1, 2], [-2, fixtureKey.x], [-3, fixtureKey.y]]))))).toThrow(/P-256/);
    expect(() => passkeyPublicKeyFromAttestation(new Uint8Array([...attestation(authData(0x45)), 0]))).toThrow(/trailing/);
    // A duplicate map key is refused rather than letting the second value win.
    const duplicate = cbor([['fmt', 'none'], ['fmt', 'packed'], ['authData', authData(0x45)]]);
    expect(() => passkeyPublicKeyFromAttestation(duplicate)).toThrow(/duplicate/);
    // Indefinite-length items are refused.
    expect(() => passkeyPublicKeyFromAttestation(new Uint8Array([0xbf, 0xff]))).toThrow(/indefinite/);
  });
});

describe('P-256 signatures', () => {
  const { r, s } = full.assertion.signature;

  test('strict DER parses to the fixture values and refuses sloppy encodings', () => {
    expect(parseDerSignature(derSignature(r, s))).toEqual({ r, s });
    // A component below 2^248 has leading zero bytes and a shorter INTEGER.
    const smallR = 0x1234n;
    expect(parseDerSignature(derSignature(smallR, s))).toEqual({ r: smallR, s });
    const der = derSignature(r, s);
    expect(() => parseDerSignature(new Uint8Array([...der, 0]))).toThrow(/length does not match/);
    expect(() => parseDerSignature(der.slice(0, -1))).toThrow();
    const notSequence = new Uint8Array(der);
    notSequence[0] = 0x31;
    expect(() => parseDerSignature(notSequence)).toThrow(/SEQUENCE/);
    // A negative integer (high bit set, no zero pad) is refused.
    const negative = new Uint8Array([0x30, 0x06, 0x02, 0x01, 0x80, 0x02, 0x01, 0x01]);
    expect(() => parseDerSignature(negative)).toThrow(/length does not match|negative/);
    const negative8 = new Uint8Array([0x30, 0x08, 0x02, 0x02, 0x80, 0x01, 0x02, 0x02, 0x00, 0x01]);
    expect(() => parseDerSignature(negative8)).toThrow(/negative|not minimal|out of range/);
    // A non-minimal zero pad is refused.
    const padded = new Uint8Array([0x30, 0x08, 0x02, 0x02, 0x00, 0x01, 0x02, 0x02, 0x00, 0x01]);
    expect(() => parseDerSignature(padded)).toThrow(/not minimal/);
    // Long-form lengths never occur in a P-256 signature.
    const longForm = new Uint8Array([0x30, 0x81, 0x06, 0x02, 0x01, 0x01, 0x02, 0x01, 0x01]);
    expect(() => parseDerSignature(longForm)).toThrow();
  });

  test('high-s signatures are mirrored, zero and out-of-range components refused', () => {
    const high = P256_ORDER - s;
    expect(high).toBeGreaterThan(P256_HALF_ORDER);
    expect(parseDerSignature(derSignature(r, high))).toEqual({ r, s });
    expect(() => parseDerSignature(derSignature(r, P256_ORDER))).toThrow(/out of range/);
    expect(() => parseRawP256Signature(new Uint8Array([...be32(0n), ...be32(s)]))).toThrow(/out of range/);
    expect(parseRawP256Signature(new Uint8Array([...be32(r), ...be32(high)]))).toEqual({ r, s });
    expect(() => parseRawP256Signature(new Uint8Array(63))).toThrow(/64 bytes/);
  });
});

describe('WebAuthn payloads', () => {
  test('the fixture assertions produce the verifier\'s payload: ByteArrays, then r and s as the fixture has them', () => {
    for (const { hash, assertion } of [full, short]) {
      const payload = webauthnPayload(assertion, hash, ORIGIN);
      const auth = byteArrayFelts(assertion.authenticatorData);
      const client = byteArrayFelts(assertion.clientDataJSON);
      expect(payload.slice(0, auth.length)).toEqual(auth);
      expect(payload.slice(auth.length, auth.length + client.length)).toEqual(client);
      const [rl, rh, sl, sh] = payload.slice(-4).map(BigInt) as [bigint, bigint, bigint, bigint];
      expect((rh << 128n) | rl).toBe(assertion.signature.r);
      expect((sh << 128n) | sl).toBe(assertion.signature.s);
      // The same payload from the DER an authenticator would return.
      expect(webauthnPayload({ ...assertion, signature: derSignature(assertion.signature.r, assertion.signature.s) }, hash)).toEqual(payload);
    }
  });

  test('the fixture assertions verify under the fixture key and not under another', async () => {
    expect(await verifyWebauthnAssertion(full.assertion, fixtureKey)).toBe(true);
    expect(await verifyWebauthnAssertion(short.assertion, fixtureKey)).toBe(true);
    expect(await verifyWebauthnAssertion(full.assertion, p256PublicKeyFromFelts(otherPubkeyFelts))).toBe(false);
    const tampered = { ...full.assertion, clientDataJSON: new Uint8Array([...full.assertion.clientDataJSON.slice(0, -1), 0x20]) };
    expect(await verifyWebauthnAssertion(tampered, fixtureKey)).toBe(false);
    expect((await findPasskeyOwner([{ slot: 1, pubkey: otherPubkeyFelts }, { slot: 3, pubkey: fixturePubkeyFelts }], full.assertion))?.slot).toBe(3);
    expect(await findPasskeyOwner([{ slot: 1, pubkey: otherPubkeyFelts }], full.assertion)).toBeNull();
  });

  test('authenticator data must carry UP and UV and stay within the size bounds', () => {
    const parsed = parseAuthenticatorData(full.assertion.authenticatorData);
    expect(parsed.flags).toBe(0x05);
    expect(parsed.signCount).toBe(7);
    const noUv = new Uint8Array(full.assertion.authenticatorData);
    noUv[32] = 0x01;
    expect(() => parseAuthenticatorData(noUv)).toThrow(/verify the user/);
    const noUp = new Uint8Array(full.assertion.authenticatorData);
    noUp[32] = 0x04;
    expect(() => parseAuthenticatorData(noUp)).toThrow(/presence/);
    expect(() => parseAuthenticatorData(full.assertion.authenticatorData.slice(0, 36))).toThrow(/outside/);
    expect(() => parseAuthenticatorData(new Uint8Array(257).fill(5))).toThrow(/outside/);
    expect(() => webauthnPayload({ ...full.assertion, authenticatorData: noUv }, full.hash)).toThrow(/verify the user/);
  });

  test('client data must have the exact prefix, the challenge at byte 36, the right origin and no cross-origin', () => {
    const client = (text: string) => new TextEncoder().encode(text);
    const good = new TextDecoder().decode(full.assertion.clientDataJSON);
    expect(checkClientData(full.assertion.clientDataJSON, full.hash, ORIGIN)).toEqual({ origin: ORIGIN });
    expect(() => checkClientData(full.assertion.clientDataJSON, short.hash)).toThrow(/another challenge/);
    expect(() => checkClientData(full.assertion.clientDataJSON, full.hash, 'https://evil.example')).toThrow(/keychain.kamui.example, not https:\/\/evil.example/);
    expect(() => checkClientData(client(good.replace('"crossOrigin":false', '"crossOrigin":true')), full.hash)).toThrow(/frame/);
    expect(() => checkClientData(client(good.replace('{"type":"webauthn.get","challenge"', '{"challenge"')), full.hash)).toThrow(/start with/);
    expect(() => checkClientData(client(good.replace(`${webauthnChallenge(full.hash)}",`, `${webauthnChallenge(full.hash)}" ,`)), full.hash)).toThrow(/after the challenge/);
    expect(() => checkClientData(client(good.slice(0, 80)), full.hash)).toThrow(/outside/);
    expect(() => checkClientData(client(good.replace('"crossOrigin":false', `"crossOrigin":false,"pad":"${'x'.repeat(450)}"`)), full.hash)).toThrow(/outside/);
    expect(() => checkClientData(client(good.replace('"crossOrigin":false}', '"crossOrigin":false')), full.hash)).toThrow(/not JSON/);
  });
});

describe('signers', () => {
  test('a device key signs [r, s] over the hash, as before', async () => {
    const key = newKeyPair();
    const signer = starkOwnerSigner(key.privateKey);
    expect(signer.kind).toBe(OWNER_KINDS.STARK);
    expect(signer.pubkey).toEqual([key.publicKey]);
    const [r, s] = await signer.sign(full.hash);
    expect(verifyStarkSignature(full.hash, r!, s!, key.publicKey)).toBe(true);
    expect(verifyStarkSignature(short.hash, r!, s!, key.publicKey)).toBe(false);
    expect(verifyStarkSignature(full.hash, r!, s!, newKeyPair().publicKey)).toBe(false);
  });

  test('a passkey signs through the authenticator and checks the assertion before returning it', async () => {
    const authenticator = new SoftwarePasskeys();
    const entry = await authenticator.enroll();
    const signer = passkeyOwnerSigner({ credentialId: entry.id, publicKey: entry.publicKey, rpId: RP_ID, origin: ORIGIN, credentials: authenticator, onSignCount: (n) => counts.push(n) });
    const counts: number[] = [];
    expect(signer.kind).toBe(OWNER_KINDS.WEBAUTHN_P256);
    expect(signer.pubkey).toEqual(p256PubkeyFelts(entry.publicKey));
    const payload = await signer.sign(full.hash);
    expect(payload.length).toBe(webauthnPayload(full.assertion, full.hash).length);
    expect(authenticator.lastGet!.allowCredentials![0]!.id).toEqual(entry.id);
    expect(authenticator.lastGet!.userVerification).toBe('required');
    expect(authenticator.lastGet!.challenge).toEqual(be32(BigInt(full.hash)));
    expect(counts).toEqual([1]);

    // The authenticator answers with another passkey: refused.
    const other = await authenticator.enroll();
    const wrong = passkeyOwnerSigner({ credentialId: other.id, publicKey: entry.publicKey, rpId: RP_ID, credentials: authenticator });
    await expect(wrong.sign(full.hash)).rejects.toThrow(/does not verify/);
    // An authenticator that skipped user verification: refused before anything is sent.
    const lax = new SoftwarePasskeys({ flags: 0x01 });
    const laxEntry = await lax.enroll();
    await expect(passkeyOwnerSigner({ credentialId: laxEntry.id, publicKey: laxEntry.publicKey, rpId: RP_ID, credentials: lax }).sign(full.hash)).rejects.toThrow(/verify the user/);
    // A passkey scoped to another relying party, or used from another origin: refused.
    const elsewhere = new SoftwarePasskeys({ rpId: 'other.example', origin: 'https://other.example' });
    const far = await elsewhere.enroll();
    await expect(passkeyOwnerSigner({ credentialId: far.id, publicKey: far.publicKey, rpId: RP_ID, credentials: elsewhere }).sign(full.hash)).rejects.toThrow(/not for keychain.kamui.example/);
    await expect(passkeyOwnerSigner({ credentialId: far.id, publicKey: far.publicKey, rpId: 'other.example', origin: ORIGIN, credentials: elsewhere }).sign(full.hash)).rejects.toThrow(/other.example, not/);
  });

  test('registration asks for a resident, user-verified ES256 key bound to the account, and reads the key back', async () => {
    const authenticator = new SoftwarePasskeys();
    const record = await registerPasskey({ rpId: RP_ID, rpName: 'Kamui', account: ACCOUNT, label: 'Kamui 0x222c', credentials: authenticator });
    expect(authenticator.lastCreate!.pubKeyCredParams).toEqual([{ type: 'public-key', alg: -7 }]);
    expect(authenticator.lastCreate!.authenticatorSelection).toEqual({ residentKey: 'required', requireResidentKey: true, userVerification: 'required' });
    expect(authenticator.lastCreate!.attestation).toBe('none');
    expect(authenticator.lastCreate!.user.id).toEqual(be32(BigInt(ACCOUNT)));
    expect(record.publicKey).toEqual(authenticator.stored[0]!.publicKey);
    expect(record.discoverable).toBe(true);
    expect(record.credentialId).toEqual(authenticator.stored[0]!.id);

    // Without `getPublicKey`, the attestation object is parsed instead.
    const old = new SoftwarePasskeys({ noSpki: true });
    const fromAttestation = await registerPasskey({ rpId: RP_ID, rpName: 'Kamui', account: ACCOUNT, label: 'x', credentials: old });
    expect(fromAttestation.publicKey).toEqual(old.stored[0]!.publicKey);
    // An authenticator that picked another algorithm is refused.
    const rsa = new SoftwarePasskeys({ reportAlgorithm: -257 });
    await expect(registerPasskey({ rpId: RP_ID, rpName: 'Kamui', account: ACCOUNT, label: 'x', credentials: rsa })).rejects.toThrow(/not ES256/);
    // Known credentials are excluded, so a second click does not mint a second key.
    await expect(registerPasskey({ rpId: RP_ID, rpName: 'Kamui', account: ACCOUNT, label: 'x', excludeCredentialIds: [record.credentialId], credentials: authenticator })).rejects.toThrow();
  });

  test('discovery returns the account from the user handle and an assertion to match against owners', async () => {
    const authenticator = new SoftwarePasskeys();
    await registerPasskey({ rpId: RP_ID, rpName: 'Kamui', account: ACCOUNT, label: 'x', credentials: authenticator });
    const found = await discoverPasskey({ rpId: RP_ID, credentials: authenticator });
    expect(authenticator.lastGet!.allowCredentials).toBeUndefined();
    expect(BigInt(found.account!)).toBe(BigInt(ACCOUNT));
    expect(await verifyWebauthnAssertion(found.assertion, authenticator.stored[0]!.publicKey)).toBe(true);
    expect(checkClientData(found.assertion.clientDataJSON, found.challengeHash).origin).toBe(ORIGIN);
    const owner = await findPasskeyOwner([{ slot: 0, pubkey: otherPubkeyFelts }, { slot: 4, pubkey: p256PubkeyFelts(authenticator.stored[0]!.publicKey) }], found.assertion);
    expect(owner?.slot).toBe(4);

    // A handle that is not an address is no account.
    const odd = new SoftwarePasskeys();
    await odd.enroll(new Uint8Array(8));
    expect((await discoverPasskey({ rpId: RP_ID, credentials: odd })).account).toBeNull();
    const zero = new SoftwarePasskeys();
    await zero.enroll(new Uint8Array(32));
    expect((await discoverPasskey({ rpId: RP_ID, credentials: zero })).account).toBeNull();
  });

  test('the Approval typed data hashes as the contract fixture says, in either chain id form', () => {
    const wallet = snipConst('WALLET');
    const signer = snipConst('SIGNER');
    const messageHash = snipConst('MESSAGE_HASH');
    const expected = BigInt(snipConst('APPROVAL_HASH'));
    expect(BigInt(snip12.getMessageHash(approvalTypedData('SN_MAIN', wallet, messageHash), signer))).toBe(expected);
    expect(BigInt(snip12.getMessageHash(approvalTypedData('0x534e5f4d41494e', wallet, messageHash), signer))).toBe(expected);
    expect(BigInt(snip12.getMessageHash(approvalTypedData('SN_SEPOLIA', wallet, messageHash), signer))).not.toBe(expected);
    expect(BigInt(snip12.getMessageHash(approvalTypedData('SN_MAIN', wallet, messageHash), wallet))).not.toBe(expected);
  });

  test('a wallet signature is accepted bare or in the single-signer Argent shape, verified, and refused otherwise', () => {
    const approvalHash = snipConst('APPROVAL_HASH');
    const pubkey = snipConst('SIGNER_PUBKEY');
    const r = snipConst('APPROVAL_R');
    const s = snipConst('APPROVAL_S');
    expect(normalizeWalletSignature([r, s], approvalHash, pubkey)).toEqual([r, s]);
    expect(normalizeWalletSignature(['0x1', '0x0', pubkey, r, s], approvalHash, pubkey)).toEqual([r, s]);
    expect(() => normalizeWalletSignature([r, s, r, s], approvalHash, pubkey)).toThrow(/not supported/);
    expect(() => normalizeWalletSignature(['0x1', '0x0', '0x999', r, s], approvalHash, pubkey)).toThrow(/not supported/);
    expect(() => normalizeWalletSignature([s, r], approvalHash, pubkey)).toThrow(/does not verify/);
    expect(() => normalizeWalletSignature([r, s], snipConst('MESSAGE_HASH'), pubkey)).toThrow(/does not verify/);
    expect(() => normalizeWalletSignature(['0x0', s], approvalHash, pubkey)).toThrow(/out of range/);
  });

  test('a wallet owner signs the Approval for the Kamui account and checks which account the wallet has selected', async () => {
    const key = newKeyPair();
    const walletAddress = '0x123abc';
    let selected = walletAddress;
    const signer = walletOwnerSigner({
      account: ACCOUNT,
      chainId: 'SN_MAIN',
      starkPublicKey: key.publicKey,
      walletAddress,
      signTypedData: async (data) => {
        const { r, s } = ec.starkCurve.sign(snip12.getMessageHash(data, walletAddress), key.privateKey);
        return ['0x1', '0x0', key.publicKey, '0x' + r.toString(16), '0x' + s.toString(16)];
      },
      selectedAddress: async () => selected,
    });
    expect(signer.kind).toBe(OWNER_KINDS.STARK_SNIP12);
    expect(signer.pubkey).toEqual([key.publicKey, walletAddress]);
    const [r, s] = await signer.sign(full.hash);
    expect(verifyStarkSignature(snip12.getMessageHash(approvalTypedData('SN_MAIN', ACCOUNT, full.hash), walletAddress), r!, s!, key.publicKey)).toBe(true);
    selected = '0x999';
    await expect(signer.sign(full.hash)).rejects.toThrow(/another account/);
  });
});
