// Wave-2 signing preimages: COSE_Sign1, C2PA, SCITT, Data Integrity,
// JWS / A2A Agent Card / signed receipts and PQ hybrid delegation
// (moxml/canon-rs#64-#66, moxml/canon-ts#21).
//
// Drives the vendored canon-rs fixtures byte-for-byte (the COSE WG and
// RFC 8152 vectors, the independent SCITT/C2PA vectors, the published
// Data Integrity proof vectors, the A2A signed-receipt vectors and the
// draft-durga-pquip PQ delegation vectors). The wasm bundle ships only
// the non-cryptographic `test` backend, so create/verify round-trips
// are exercised through it and its derived public key is reproduced here
// (SHA-512 expansion of the algorithm name, public key and data,
// truncated to the algorithm's public-key size — see canon-rs
// `signing::TestBackend`).
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  CanonError,
  agentCardCanonicalPayload,
  agentCardSign,
  agentCardVerify,
  agentPayloadJwsSigningInput,
  agentPayloadJwsSigningInputBytes,
  c2paClaimCbor,
  c2paClaimDigest,
  c2paSigStructure,
  c2paSignClaim,
  c2paVerifyClaim,
  coseProtectedHeaderEncode,
  coseSigStructure,
  coseSign1Create,
  coseSign1Verify,
  coseSign1VerifyDetached,
  dataIntegrityCreateProof,
  dataIntegrityHashData,
  dataIntegrityHashDataHex,
  dataIntegrityProofConfiguration,
  dataIntegrityTransformedDocument,
  dataIntegrityVerifyProof,
  jcsCanonicalize,
  jwsDecodeProtectedHeader,
  jwsEncodeProtectedHeader,
  jwsSign,
  jwsSignBytes,
  jwsSigningInput,
  jwsSigningInputBytes,
  jwsVerify,
  jwsVerifyBytes,
  pqDelegationCanonicalBytes,
  pqDelegationCompositeKid,
  pqDelegationPreimage,
  pqDelegationPreimageHex,
  pqDelegationSign,
  pqDelegationVerify,
  scittConsistencyProofContent,
  scittConsistencyReceipt,
  scittConsistencyReceiptSigStructure,
  scittInclusionProofContent,
  scittInclusionReceipt,
  scittInclusionReceiptSigStructure,
  scittSignedStatement,
  scittSignedStatementSigStructure,
  scittVerifyReceipt,
  scittVerifyReceiptDetached,
  scittVerifySignedStatement,
  scittVerifySignedStatementDetached,
  signedReceiptContentId,
  signedReceiptSign,
  signedReceiptSignaturePreimage,
  signedReceiptVerify,
} from "../src/index.js";

const utf8 = new TextEncoder();

const readFixture = (path: string): Promise<string> =>
  readFile(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

const readFixtureBytes = async (path: string): Promise<Uint8Array> =>
  new Uint8Array(await readFile(new URL(`./fixtures/${path}`, import.meta.url)));

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) throw new Error(`odd hex length: ${clean}`);
  const bytes = new Uint8Array(clean.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(clean.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** `TestBackend::expansion`: keyed SHA-512 expansion of the algorithm
 * name, public key and data, truncated to `length`. */
function testExpansion(
  algorithm: string,
  publicKey: Uint8Array,
  data: Uint8Array,
  length: number,
): Uint8Array {
  const chunks: Buffer[] = [];
  let produced = 0;
  let counter = 0;
  while (produced < length) {
    const hash = createHash("sha512");
    hash.update("canon-test-backend-v1");
    hash.update(algorithm);
    const counterBytes = Buffer.alloc(8);
    counterBytes.writeBigUInt64LE(BigInt(counter));
    hash.update(counterBytes);
    const publicLength = Buffer.alloc(8);
    publicLength.writeBigUInt64LE(BigInt(publicKey.length));
    hash.update(publicLength);
    hash.update(publicKey);
    const dataLength = Buffer.alloc(8);
    dataLength.writeBigUInt64LE(BigInt(data.length));
    hash.update(dataLength);
    hash.update(data);
    const digest = hash.digest();
    chunks.push(digest);
    produced += digest.length;
    counter += 1;
  }
  return new Uint8Array(Buffer.concat(chunks).subarray(0, length));
}

/** The `TestBackend` public key derived from `privateKey`. */
function derivedPublicKey(
  algorithm: string,
  privateKey: Uint8Array,
  size: number,
): Uint8Array {
  return testExpansion(algorithm, utf8.encode("private"), privateKey, size);
}

// Deterministic CBOR maps used as COSE protected headers.
const PROTECTED_EDDSA = hexToBytes("a10127"); // {1: -8}
const PROTECTED_ES256 = hexToBytes("a10126"); // {1: -7}
const PROTECTED_EDDSA_KID = hexToBytes("a2012704456b65792d31"); // {1: -8, 4: h'6b65792d31'}
const EMPTY = new Uint8Array();

interface CoseVector {
  input: { plaintext: string };
  intermediates: { ToBeSign_hex: string };
  output: { cbor: string };
}

// -- COSE_Sign1 -----------------------------------------------------------

describe("COSE_Sign1 preimages and messages", () => {
  it("encodes protected headers deterministically", async () => {
    expect(bytesToHex(await coseProtectedHeaderEncode(hexToBytes("a201270300")))).toBe(
      "a201270300",
    );
    expect(await coseProtectedHeaderEncode(EMPTY)).toHaveLength(0);
    await expect(coseProtectedHeaderEncode(hexToBytes("80"))).rejects.toThrow(CanonError);
    await expect(coseProtectedHeaderEncode(hexToBytes("ff"))).rejects.toThrow(CanonError);
  });

  it.each([
    ["cose/eddsa-sig-01.json", "a201270300"],
    ["cose/ecdsa-sig-01.json", "a201260300"],
    ["cose/rfc8152-appendix-c-2-1.json", "a10126"],
  ])("%s Sig_structure matches the published ToBeSign bytes", async (file, protectedHex) => {
    const vector = JSON.parse(await readFixture(file)) as CoseVector;
    const preimage = await coseSigStructure(
      utf8.encode(vector.input.plaintext),
      hexToBytes(protectedHex),
      EMPTY,
    );
    expect(bytesToHex(preimage)).toBe(vector.intermediates.ToBeSign_hex.toLowerCase());
  });

  it("reports missing_key when verifying a published vector without a key", async () => {
    const vector = JSON.parse(await readFixture("cose/eddsa-sig-01.json")) as CoseVector;
    const result = JSON.parse(
      await coseSign1Verify(hexToBytes(vector.output.cbor), EMPTY, EMPTY),
    );
    expect(result).toEqual({ valid: false, reason: "missing_key" });
  });

  it("signs and verifies COSE_Sign1 through the test backend", async () => {
    const privateKey = utf8.encode("cose private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const payload = utf8.encode("attached payload");

    const message = await coseSign1Create(
      payload,
      PROTECTED_EDDSA,
      privateKey,
      EMPTY,
      EMPTY,
      false,
      true,
    );
    // Tagged COSE_Sign1 (tag 18).
    expect(bytesToHex(message.subarray(0, 2))).toBe("d284");
    expect(JSON.parse(await coseSign1Verify(message, publicKey, EMPTY))).toEqual({
      valid: true,
      reason: null,
    });

    const tampered = message.slice();
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 0x01;
    expect(JSON.parse(await coseSign1Verify(tampered, publicKey, EMPTY))).toEqual({
      valid: false,
      reason: "invalid_signature",
    });

    // Untagged message.
    const untagged = await coseSign1Create(
      payload,
      PROTECTED_EDDSA,
      privateKey,
      EMPTY,
      EMPTY,
      false,
      false,
    );
    expect(bytesToHex(untagged.subarray(0, 1))).toBe("84");
    expect(JSON.parse(await coseSign1Verify(untagged, publicKey, EMPTY))).toEqual({
      valid: true,
      reason: null,
    });
  });

  it("handles detached payloads and external AAD", async () => {
    const privateKey = utf8.encode("cose detached private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const payload = utf8.encode("detached payload");

    const detached = await coseSign1Create(
      payload,
      PROTECTED_EDDSA,
      privateKey,
      EMPTY,
      EMPTY,
      true,
      true,
    );
    expect(JSON.parse(await coseSign1Verify(detached, publicKey, EMPTY))).toEqual({
      valid: false,
      reason: "missing_payload",
    });
    expect(
      JSON.parse(await coseSign1VerifyDetached(detached, publicKey, payload, EMPTY)),
    ).toEqual({ valid: true, reason: null });
    expect(
      JSON.parse(
        await coseSign1VerifyDetached(detached, publicKey, utf8.encode("other"), EMPTY),
      ),
    ).toEqual({ valid: false, reason: "invalid_signature" });

    const aad = utf8.encode("external");
    const bound = await coseSign1Create(
      payload,
      PROTECTED_EDDSA,
      privateKey,
      EMPTY,
      aad,
      false,
      true,
    );
    expect(JSON.parse(await coseSign1Verify(bound, publicKey, aad))).toEqual({
      valid: true,
      reason: null,
    });
    expect(JSON.parse(await coseSign1Verify(bound, publicKey, EMPTY))).toEqual({
      valid: false,
      reason: "invalid_signature",
    });
  });

  it("round-trips ES256 and an unprotected kid header", async () => {
    const privateKey = utf8.encode("cose es256 private");
    const publicKey = derivedPublicKey("es256", privateKey, 64);
    const message = await coseSign1Create(
      utf8.encode("es256 payload"),
      PROTECTED_ES256,
      privateKey,
      hexToBytes("a10442" + "3131"), // {4: h'3131'}
      EMPTY,
      false,
      true,
    );
    expect(JSON.parse(await coseSign1Verify(message, publicKey, EMPTY))).toEqual({
      valid: true,
      reason: null,
    });
  });

  it("refuses missing and unsupported algorithms and unknown backends", async () => {
    const privateKey = utf8.encode("key");
    const missingAlg = hexToBytes("a10300"); // {3: 0}
    await expect(
      coseSign1Create(utf8.encode("x"), missingAlg, privateKey, EMPTY, EMPTY, false, true),
    ).rejects.toThrow(/algorithm/);
    const unsupportedAlg = hexToBytes("a1013903e7"); // {1: -999}
    await expect(
      coseSign1Create(
        utf8.encode("x"),
        unsupportedAlg,
        privateKey,
        EMPTY,
        EMPTY,
        false,
        true,
      ),
    ).rejects.toThrow(/algorithm/);
    await expect(
      coseSign1Create(
        utf8.encode("x"),
        PROTECTED_EDDSA,
        privateKey,
        EMPTY,
        EMPTY,
        false,
        true,
        "nope",
      ),
    ).rejects.toThrow(CanonError);
  });
});

// -- C2PA -----------------------------------------------------------------

interface ScittC2paVectors {
  key: { x_hex: string; d_hex: string };
  scitt_signed_statement: {
    payload: string;
    issuer: string;
    subject: string;
    kid_hex: string;
    sig_structure_hex: string;
    cbor_hex: string;
  };
  scitt_inclusion_receipt: {
    root_hex: string;
    issuer: string;
    subject: string;
    kid_hex: string;
    tree_size: number;
    leaf_index: number;
    inclusion_path_hex: string[];
    sig_structure_hex: string;
    cbor_hex: string;
  };
  c2pa_claim: {
    x5chain_hex: string;
    claim_cbor_hex: string;
    sig_structure_hex: string;
    cbor_hex: string;
  };
}

const scittVectors = JSON.parse(
  await readFixture("cose/scitt-c2pa-vectors.json"),
) as ScittC2paVectors;

describe("C2PA claim signatures", () => {
  it("matches the independent claim CBOR, digest and Sig_structure vectors", async () => {
    const claimCbor = hexToBytes(scittVectors.c2pa_claim.claim_cbor_hex);
    expect(bytesToHex(await c2paClaimCbor(claimCbor))).toBe(
      scittVectors.c2pa_claim.claim_cbor_hex,
    );
    expect(await c2paClaimDigest(claimCbor)).toBe(sha256Hex(claimCbor));

    // Protected header {1: -8, 33: bytes(x5chain)}.
    const protectedHeader = hexToBytes("a201271821581d" + scittVectors.c2pa_claim.x5chain_hex);
    const sigStructure = await c2paSigStructure(claimCbor, protectedHeader);
    expect(bytesToHex(sigStructure)).toBe(scittVectors.c2pa_claim.sig_structure_hex);
  });

  it("signs and verifies a claim through the test backend", async () => {
    const claimCbor = hexToBytes(scittVectors.c2pa_claim.claim_cbor_hex);
    const protectedHeader = hexToBytes("a201271821581d" + scittVectors.c2pa_claim.x5chain_hex);
    const privateKey = utf8.encode("c2pa private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);

    const signed = await c2paSignClaim(claimCbor, protectedHeader, privateKey, EMPTY);
    expect(JSON.parse(await c2paVerifyClaim(claimCbor, signed, publicKey))).toEqual({
      valid: true,
      reason: null,
    });

    const tampered = signed.slice();
    tampered[tampered.length - 1] = (tampered[tampered.length - 1] ?? 0) ^ 0x01;
    expect(JSON.parse(await c2paVerifyClaim(claimCbor, tampered, publicKey))).toEqual({
      valid: false,
      reason: "invalid_signature",
    });

    const otherClaim = hexToBytes("a0"); // empty map
    expect(JSON.parse(await c2paVerifyClaim(otherClaim, signed, publicKey))).toEqual({
      valid: false,
      reason: "invalid_signature",
    });
  });

  it("refuses a non-map claim", async () => {
    await expect(c2paClaimCbor(hexToBytes("80"))).rejects.toThrow(CanonError);
    await expect(c2paClaimDigest(EMPTY)).rejects.toThrow(CanonError);
  });
});

// -- SCITT ----------------------------------------------------------------

describe("SCITT signed statements and receipts", () => {
  it("matches the independent Signed Statement and inclusion receipt vectors", async () => {
    const statement = scittVectors.scitt_signed_statement;
    const protectedHeader = hexToBytes("a201270445" + statement.kid_hex);
    const sigStructure = await scittSignedStatementSigStructure(
      utf8.encode(statement.payload),
      statement.issuer,
      statement.subject,
      protectedHeader,
      EMPTY,
      EMPTY,
    );
    expect(bytesToHex(sigStructure)).toBe(statement.sig_structure_hex);

    const receipt = scittVectors.scitt_inclusion_receipt;
    const receiptHeader = hexToBytes("a201270445" + receipt.kid_hex);
    const receiptStructure = await scittInclusionReceiptSigStructure(
      hexToBytes(receipt.root_hex),
      receipt.issuer,
      receipt.subject,
      receiptHeader,
      receipt.tree_size,
      receipt.leaf_index,
      receipt.inclusion_path_hex,
      EMPTY,
      EMPTY,
    );
    expect(bytesToHex(receiptStructure)).toBe(receipt.sig_structure_hex);
  });

  it("encodes RFC 9162 proof contents as deterministic CBOR", async () => {
    const path = ["20".repeat(32), "21".repeat(32)];
    const inclusion = await scittInclusionProofContent(8, 7, path);
    expect(bytesToHex(inclusion)).toBe(
      "83080782" + "5820" + "20".repeat(32) + "5820" + "21".repeat(32),
    );
    const consistency = await scittConsistencyProofContent(4, 8, ["20".repeat(32)]);
    expect(bytesToHex(consistency)).toBe("83040881" + "5820" + "20".repeat(32));

    await expect(scittInclusionProofContent(0, 0, [])).rejects.toThrow(CanonError);
    await expect(scittInclusionProofContent(4, 4, [])).rejects.toThrow(CanonError);
    await expect(scittInclusionProofContent(4, 1, ["000000"])).rejects.toThrow(CanonError);
    await expect(scittConsistencyProofContent(8, 4, [])).rejects.toThrow(CanonError);
  });

  it("signs and verifies Signed Statements, attached and detached", async () => {
    const privateKey = utf8.encode("scitt private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const payload = utf8.encode("scitt payload");
    const issuer = "https://issuer.example";
    const subject = "https://subject.example";

    const attached = await scittSignedStatement(
      payload,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      privateKey,
      EMPTY,
      false,
      EMPTY,
    );
    expect(JSON.parse(await scittVerifySignedStatement(attached, publicKey, EMPTY))).toEqual({
      valid: true,
      reason: null,
    });

    const detached = await scittSignedStatement(
      payload,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      privateKey,
      EMPTY,
      true,
      EMPTY,
    );
    expect(JSON.parse(await scittVerifySignedStatement(detached, publicKey, EMPTY))).toEqual({
      valid: false,
      reason: "missing_payload",
    });
    expect(
      JSON.parse(await scittVerifySignedStatementDetached(detached, publicKey, payload, EMPTY)),
    ).toEqual({ valid: true, reason: null });
    expect(
      JSON.parse(
        await scittVerifySignedStatementDetached(
          detached,
          publicKey,
          utf8.encode("other payload"),
          EMPTY,
        ),
      ),
    ).toEqual({ valid: false, reason: "invalid_signature" });
  });

  it("signs and verifies detached inclusion and consistency receipts", async () => {
    const privateKey = utf8.encode("scitt receipt private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const root = new Uint8Array(32).fill(1);
    const issuer = "https://issuer.example";
    const subject = "https://subject.example";
    const path = ["02".repeat(32), "03".repeat(32)];

    const inclusion = await scittInclusionReceipt(
      root,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      privateKey,
      8,
      7,
      path,
      EMPTY,
      true,
      EMPTY,
    );
    expect(
      JSON.parse(await scittVerifyReceiptDetached(inclusion, publicKey, root, EMPTY)),
    ).toEqual({ valid: true, reason: null });
    expect(
      JSON.parse(
        await scittVerifyReceiptDetached(inclusion, publicKey, new Uint8Array(32).fill(9), EMPTY),
      ),
    ).toEqual({ valid: false, reason: "invalid_signature" });
    expect(JSON.parse(await scittVerifyReceipt(inclusion, publicKey, EMPTY))).toEqual({
      valid: false,
      reason: "missing_payload",
    });

    const attached = await scittInclusionReceipt(
      root,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      privateKey,
      2,
      1,
      ["02".repeat(32)],
      EMPTY,
      false,
      EMPTY,
    );
    expect(JSON.parse(await scittVerifyReceipt(attached, publicKey, EMPTY))).toEqual({
      valid: true,
      reason: null,
    });

    const consistency = await scittConsistencyReceipt(
      root,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      privateKey,
      4,
      8,
      path,
      EMPTY,
      true,
      EMPTY,
    );
    expect(
      JSON.parse(await scittVerifyReceiptDetached(consistency, publicKey, root, EMPTY)),
    ).toEqual({ valid: true, reason: null });

    const structure = await scittConsistencyReceiptSigStructure(
      root,
      issuer,
      subject,
      PROTECTED_EDDSA_KID,
      4,
      8,
      path,
      EMPTY,
      EMPTY,
    );
    expect(bytesToHex(structure.subarray(0, 12))).toBe("846a5369676e617475726531");
  });
});

// -- W3C Data Integrity 1.1 -----------------------------------------------

describe("Data Integrity proof preimages", () => {
  it("matches the published eddsa-jcs-2022 and eddsa-rdfc-2022 vectors", async () => {
    const credentialsV2 = await readFixture("data_integrity/contexts/credentials-v2.jsonld");
    const examplesV2 = await readFixture("data_integrity/contexts/examples-v2.jsonld");
    const contexts = JSON.stringify({
      "https://www.w3.org/ns/credentials/v2": credentialsV2,
      "https://www.w3.org/ns/credentials/examples/v2": examplesV2,
    });
    for (const suite of ["eddsa-jcs-2022", "eddsa-rdfc-2022"]) {
      const unsigned = await readFixture(`data_integrity/${suite}/unsigned.json`);
      const signed = JSON.parse(
        await readFixture(`data_integrity/${suite}/signed.json`),
      ) as { proof: Record<string, unknown> };
      const proofOptions = JSON.parse(JSON.stringify(signed.proof)) as Record<
        string,
        unknown
      >;
      delete proofOptions.proofValue;
      const optionsJson = JSON.stringify(proofOptions);

      const proofCanon = await dataIntegrityProofConfiguration(
        unsigned,
        optionsJson,
        suite,
        contexts,
      );
      expect(proofCanon.trim()).toBe(
        (await readFixture(`data_integrity/${suite}/proof_canon.txt`)).trim(),
      );
      const transformed = await dataIntegrityTransformedDocument(unsigned, suite, contexts);
      expect(transformed.trim()).toBe(
        (await readFixture(`data_integrity/${suite}/doc_canon.txt`)).trim(),
      );

      const combined = (await readFixture(`data_integrity/${suite}/combined_hash.txt`)).trim();
      expect(await dataIntegrityHashDataHex(unsigned, optionsJson, suite, contexts)).toBe(
        combined,
      );
      const preimage = await dataIntegrityHashData(unsigned, optionsJson, suite, contexts);
      expect(bytesToHex(preimage)).toBe(combined);
    }
  });

  it("creates and verifies an eddsa-jcs-2022 proof through the test backend", async () => {
    const credentialsV2 = await readFixture("data_integrity/contexts/credentials-v2.jsonld");
    const examplesV2 = await readFixture("data_integrity/contexts/examples-v2.jsonld");
    const contexts = JSON.stringify({
      "https://www.w3.org/ns/credentials/v2": credentialsV2,
      "https://www.w3.org/ns/credentials/examples/v2": examplesV2,
    });
    const unsigned = await readFixture("data_integrity/eddsa-jcs-2022/unsigned.json");
    const signed = JSON.parse(await readFixture("data_integrity/eddsa-jcs-2022/signed.json")) as {
      proof: Record<string, unknown>;
    };
    const proofOptions = JSON.parse(JSON.stringify(signed.proof)) as Record<string, unknown>;
    delete proofOptions.proofValue;
    const combined = (await readFixture("data_integrity/eddsa-jcs-2022/combined_hash.txt")).trim();

    const privateKey = utf8.encode("data integrity key");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const proofText = await dataIntegrityCreateProof(
      unsigned,
      JSON.stringify(proofOptions),
      privateKey,
      "eddsa-jcs-2022",
      contexts,
    );
    const proof = JSON.parse(proofText) as Record<string, unknown>;
    expect(typeof proof.proofValue).toBe("string");
    expect(proof.proofValue as string).toMatch(/^z/);
    expect(proof.cryptosuite).toBe("eddsa-jcs-2022");

    const secured = JSON.parse(unsigned) as Record<string, unknown>;
    secured.proof = proof;
    const securedText = JSON.stringify(secured);
    const result = JSON.parse(
      await dataIntegrityVerifyProof(securedText, publicKey, contexts),
    ) as Record<string, unknown>;
    expect(result.verified).toBe(true);
    expect(result.cryptosuite).toBe("eddsa-jcs-2022");
    expect(result.reason).toBeNull();
    expect(result.hash_data_hex).toBe(combined);
    expect((result.proof_bytes_hex as string).length).toBe(128);
    expect(result.verified_document).toEqual(JSON.parse(unsigned));

    // A tampered credential fails verification.
    const tampered = JSON.parse(securedText) as {
      credentialSubject: Record<string, unknown>;
    };
    tampered.credentialSubject.alumniOf = "Example University";
    const failed = JSON.parse(
      await dataIntegrityVerifyProof(JSON.stringify(tampered), publicKey, contexts),
    ) as Record<string, unknown>;
    expect(failed.verified).toBe(false);
    expect(failed.reason).toBe("verification_failed");
    expect(failed.verified_document).toBeNull();

    // The published proof does not verify under the test backend.
    const published = JSON.parse(
      await dataIntegrityVerifyProof(
        await readFixture("data_integrity/eddsa-jcs-2022/signed.json"),
        EMPTY,
        contexts,
      ),
    ) as Record<string, unknown>;
    expect(published.verified).toBe(false);
    expect(published.reason).toBe("verification_failed");
  });

  it("refuses missing offline contexts, missing proofs and unknown suites", async () => {
    const unsigned = await readFixture("data_integrity/eddsa-rdfc-2022/unsigned.json");
    await expect(
      dataIntegrityTransformedDocument(unsigned, "eddsa-rdfc-2022", ""),
    ).rejects.toThrow(CanonError);

    await expect(dataIntegrityVerifyProof(unsigned, EMPTY, "")).rejects.toThrow(CanonError);

    const signed = JSON.parse(
      await readFixture("data_integrity/eddsa-jcs-2022/signed.json"),
    ) as { proof: Record<string, unknown> };
    signed.proof.cryptosuite = "unknown-suite";
    await expect(dataIntegrityVerifyProof(JSON.stringify(signed), EMPTY, "")).rejects.toThrow(
      /cryptosuite/,
    );
  });
});

// -- JWS / A2A Agent Card / signed receipts -------------------------------

interface JwsVector {
  id: string;
  header: string;
  header_canonical: string;
  payload?: string;
  payload_canonical?: string;
  payload_hex?: string;
  signing_input: string;
}

interface SharedVectors {
  jws_vectors: JwsVector[];
}

const sharedVectors = JSON.parse(
  await readFixture("agent_payload/vectors.json"),
) as SharedVectors;

describe("JWS and A2A Agent Card helpers", () => {
  it("matches the shared JWS signing-input vectors", async () => {
    for (const vector of sharedVectors.jws_vectors) {
      if (vector.payload !== undefined) {
        const signingInput = await jwsSigningInput(vector.header, vector.payload);
        expect(signingInput, vector.id).toBe(vector.signing_input);
        expect(signingInput, vector.id).toBe(
          await agentPayloadJwsSigningInput(vector.header, vector.payload),
        );
        expect(await jwsDecodeProtectedHeader(signingInput.split(".")[0] ?? ""), vector.id).toBe(
          vector.header_canonical,
        );
      } else {
        const payload = hexToBytes(vector.payload_hex ?? "");
        const signingInput = await jwsSigningInputBytes(vector.header, payload);
        expect(signingInput, vector.id).toBe(vector.signing_input);
        expect(signingInput, vector.id).toBe(
          await agentPayloadJwsSigningInputBytes(vector.header, payload),
        );
      }
      expect(await jwsEncodeProtectedHeader(vector.header), vector.id).toBe(
        vector.signing_input.split(".")[0],
      );
    }
  });

  it("signs and verifies compact JWS through the test backend", async () => {
    const privateKey = utf8.encode("jws private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const header = JSON.stringify({ alg: "EdDSA", kid: "k1" });
    const payload = JSON.stringify({ b: 1, a: 2 });

    const signed = JSON.parse(await jwsSign(header, payload, privateKey)) as {
      protected: string;
      signature: string;
    };
    expect(await jwsVerify(signed.protected, payload, signed.signature, publicKey)).toBe(true);
    expect(
      await jwsVerify(signed.protected, JSON.stringify({ b: 1, a: 3 }), signed.signature, publicKey),
    ).toBe(false);
    expect(
      await jwsVerify(
        signed.protected,
        payload,
        signed.signature,
        derivedPublicKey("ed25519", utf8.encode("other key"), 32),
      ),
    ).toBe(false);

    const raw = utf8.encode("raw payload");
    const signedRaw = JSON.parse(
      await jwsSignBytes(header, raw, privateKey, "test", "EdDSA"),
    ) as { protected: string; signature: string };
    expect(
      await jwsVerifyBytes(signedRaw.protected, raw, signedRaw.signature, publicKey),
    ).toBe(true);
    expect(
      await jwsVerifyBytes(signedRaw.protected, utf8.encode("tampered"), signedRaw.signature, publicKey),
    ).toBe(false);

    await expect(
      jwsVerify(signed.protected, payload, signed.signature, EMPTY),
    ).rejects.toThrow(/verification key/);
  });

  it("refuses malformed and unsupported headers", async () => {
    const privateKey = utf8.encode("key");
    await expect(
      jwsSign(JSON.stringify({ alg: "none" }), "{}", privateKey),
    ).rejects.toThrow(/algorithm/);
    await expect(jwsEncodeProtectedHeader("{bad")).rejects.toThrow(CanonError);
    await expect(jwsDecodeProtectedHeader("!!!")).rejects.toThrow(CanonError);
    await expect(jwsSign(JSON.stringify({ alg: "EdDSA" }), "{}", privateKey, "nope")).rejects.toThrow(
      CanonError,
    );
  });

  it("canonicalizes an Agent Card payload from the shared vector", async () => {
    const vector = sharedVectors.jws_vectors[0] as JwsVector;
    const canonical = await agentCardCanonicalPayload(vector.payload ?? "");
    expect(canonical).toBe(vector.payload_canonical);
    expect(canonical).toBe(await jcsCanonicalize(vector.payload ?? ""));

    const card = JSON.parse(vector.payload ?? "") as Record<string, unknown>;
    card.signatures = [{ protected: "x", signature: "y" }];
    expect(await agentCardCanonicalPayload(JSON.stringify(card))).toBe(vector.payload_canonical);
  });

  it("signs and verifies an Agent Card signature through the test backend", async () => {
    const card = JSON.stringify({
      name: "Example Agent",
      description: "Route planner",
      version: "1.0.0",
      skills: [{ id: "route", name: "Route" }],
    });
    const privateKey = utf8.encode("agent private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const header = JSON.stringify({
      alg: "EdDSA",
      typ: "JOSE",
      kid: "did:web:issuer.example#key-1",
      jku: "https://issuer.example/agent/jwks.json",
    });
    const signatureText = await agentCardSign(
      card,
      header,
      privateKey,
      JSON.stringify({ kid: "unprotected-kid" }),
    );
    const signature = JSON.parse(signatureText) as {
      header: Record<string, unknown>;
      protected: string;
      signature: string;
    };
    expect(signature.header.kid).toBe("unprotected-kid");
    expect(signature.protected).toBe(await jwsEncodeProtectedHeader(header));
    expect(typeof signature.signature).toBe("string");
    expect(await agentCardVerify(card, signatureText, publicKey)).toBe(true);
    expect(
      await agentCardVerify(card.replace("Route planner", "Evil"), signatureText, publicKey),
    ).toBe(false);

    await expect(
      agentCardSign(card, JSON.stringify({ alg: "none", kid: "k" }), privateKey),
    ).rejects.toThrow(/algorithm/);
    await expect(
      agentCardSign(card, JSON.stringify({ alg: "EdDSA" }), privateKey),
    ).rejects.toThrow(CanonError);
  });
});

interface ReceiptVectorCase {
  id: string;
  receipt: Record<string, unknown> & { content_id?: string };
  expected: string;
  reason_code: string;
  did_documents?: Record<string, unknown>;
}

interface ReceiptVectors {
  cases: ReceiptVectorCase[];
}

const receiptVectors = JSON.parse(
  await readFixture("agent_payload/a2a/signed_receipts_vectors.json"),
) as ReceiptVectors;

describe("A2A signed receipts", () => {
  it("reproduces the published content_id and signature preimage", async () => {
    const receipt = receiptVectors.cases[0]?.receipt as Record<string, unknown>;
    const receiptText = JSON.stringify(receipt);
    expect(await signedReceiptContentId(receiptText)).toBe(receipt.content_id);

    const withoutSignature = JSON.parse(JSON.stringify(receipt)) as Record<string, unknown>;
    delete withoutSignature.signature;
    const preimage = await signedReceiptSignaturePreimage(receiptText);
    expect(preimage.startsWith("{")).toBe(true);
    expect(preimage).not.toContain('"signature"');
    expect(preimage).toBe(await jcsCanonicalize(JSON.stringify(withoutSignature)));
  });

  it("seals and verifies an Ed25519 receipt through the test backend", async () => {
    const body = JSON.stringify({
      schema: "a2a.signed-receipt/0.1",
      issuer: "did:web:issuer.example",
      subject_card: "https://issuer.example/.well-known/agent-card.json",
      task_id: "task-001",
      claims: [],
      issued_at: "2026-09-28T00:00:00Z",
    });
    const privateKey = utf8.encode("receipt private");
    const publicKey = derivedPublicKey("ed25519", privateKey, 32);
    const kid = "did:web:issuer.example#key-1";
    const sealed = await signedReceiptSign(body, privateKey, kid, "", "Ed25519");
    const sealedValue = JSON.parse(sealed) as {
      content_id: string;
      signature: { alg: string; kid: string; signer_public_key: string; sig: string };
    };
    expect(sealedValue.signature.alg).toBe("Ed25519");
    expect(sealedValue.signature.kid).toBe(kid);
    expect(sealedValue.signature.signer_public_key).toBe(bytesToHex(publicKey));
    expect(sealedValue.content_id).toBe(await signedReceiptContentId(body));

    const didDocument = {
      "@context": ["https://www.w3.org/ns/did/v1"],
      id: "did:web:issuer.example",
      verificationMethod: [
        {
          id: kid,
          type: "JsonWebKey2020",
          controller: "did:web:issuer.example",
          publicKeyHex: bytesToHex(publicKey),
        },
      ],
    };
    const didDocuments = JSON.stringify({ "did:web:issuer.example": didDocument });
    expect(JSON.parse(await signedReceiptVerify(sealed, didDocuments))).toEqual({
      code: "VALID",
      result: "valid",
      reason: "key_resolved",
    });

    const tampered = JSON.parse(sealed) as typeof sealedValue;
    const sig = tampered.signature.sig;
    tampered.signature.sig = (sig.startsWith("0") ? "1" : "0") + sig.slice(1);
    expect(JSON.parse(await signedReceiptVerify(JSON.stringify(tampered), didDocuments))).toEqual({
      code: "INVALID",
      result: "invalid",
      reason: "bad_signature",
    });

    expect(JSON.parse(await signedReceiptVerify("not json"))).toEqual({
      code: "INVALID",
      result: "invalid",
      reason: "malformed",
    });
  });

  it("seals and verifies an ML-DSA-65 receipt with trusted public keys", async () => {
    const body = JSON.stringify({
      schema: "a2a.signed-receipt/0.1",
      issuer: "did:web:fractalai.example",
      subject_card: "https://fractalai.example/.well-known/agent-card.json",
      task_id: "task-ml",
      claims: [],
      issued_at: "2026-09-28T00:00:00Z",
    });
    const privateKey = utf8.encode("receipt private");
    const publicKey = derivedPublicKey("mldsa65", privateKey, 1952);
    const sealed = await signedReceiptSign(
      body,
      privateKey,
      "did:web:fractalai.example#receipt-1",
      "",
      "ML-DSA-65",
    );
    const signature = (JSON.parse(sealed) as { signature: { signer_public_key: string } })
      .signature;
    expect(signature.signer_public_key).toBe(Buffer.from(publicKey).toString("base64"));
    const trusted = JSON.stringify([signature.signer_public_key]);
    expect(JSON.parse(await signedReceiptVerify(sealed, "", trusted))).toEqual({
      code: "VALID",
      result: "valid",
      reason: "key_resolved",
    });
    expect(JSON.parse(await signedReceiptVerify(sealed, "", JSON.stringify([])))).toEqual({
      code: "UNVERIFIABLE_KEY",
      result: "unverifiable_key",
      reason: "did_unresolvable",
    });

    await expect(signedReceiptSign(body, privateKey, "kid", "", "unsupported")).rejects.toThrow(
      /signature alg/,
    );
  });
});

// -- PQ hybrid delegation -------------------------------------------------

interface DelegationCase {
  id: string;
  expected: string;
  verification_time_unix: number;
  keys: string;
  envelope: Record<string, unknown> & { iat?: number; exp?: number };
  intermediate: { jcs_without_signatures: string; preimage_hex: string };
}

interface DelegationVectors {
  keys: Record<
    string,
    {
      ed25519_seed_hex: string;
      ed25519_public_key_hex: string;
      ml_dsa_65_public_key_hex: string;
      composite_kid: string;
    }
  >;
  cases: DelegationCase[];
}

const delegationVectors = JSON.parse(
  await readFixture("agent_payload/durga/delegation_vectors.json"),
) as DelegationVectors;

describe("PQ hybrid delegation (draft-durga-pquip)", () => {
  it("matches every draft vector's JCS bytes, preimage and composite kid", async () => {
    for (const vector of delegationVectors.cases) {
      const envelopeText = JSON.stringify(vector.envelope);
      expect(await pqDelegationCanonicalBytes(envelopeText), vector.id).toBe(
        vector.intermediate.jcs_without_signatures,
      );
      expect(await pqDelegationPreimageHex(envelopeText), vector.id).toBe(
        vector.intermediate.preimage_hex,
      );
      expect(bytesToHex(await pqDelegationPreimage(envelopeText)), vector.id).toBe(
        vector.intermediate.preimage_hex,
      );
      const keys = delegationVectors.keys[vector.keys] as NonNullable<
        (typeof delegationVectors.keys)[string]
      >;
      expect(
        await pqDelegationCompositeKid(
          keys.ed25519_public_key_hex,
          keys.ml_dsa_65_public_key_hex,
        ),
        vector.id,
      ).toBe(keys.composite_kid);
    }
  });

  it("reaches the structural malformed and kid-mismatch outcomes under the test backend", async () => {
    // With the non-cryptographic test backend every structurally valid
    // envelope fails at the signature step, so the vectors that fail
    // before the signature check keep their exact result.
    for (const vector of delegationVectors.cases) {
      const envelopeText = JSON.stringify(vector.envelope);
      const keys = delegationVectors.keys[vector.keys] as NonNullable<
        (typeof delegationVectors.keys)[string]
      >;
      const result = await pqDelegationVerify(
        envelopeText,
        keys.ed25519_public_key_hex,
        keys.ml_dsa_65_public_key_hex,
        vector.verification_time_unix,
      );
      const expected =
        vector.expected === "MALFORMED"
          ? "MALFORMED"
          : vector.expected === "KID_MISMATCH"
            ? "KID_MISMATCH"
            : "SIGNATURE_INVALID";
      expect(result, vector.id).toBe(expected);
    }
  });

  it("signs and verifies an envelope through the test backend", async () => {
    const positive = delegationVectors.cases.find((vector) => vector.id === "pos-01") as
      | DelegationCase
      | undefined;
    expect(positive).toBeDefined();
    const caseVector = positive as DelegationCase;
    const edPrivate = utf8.encode("pq ed25519 private");
    const mlPrivate = utf8.encode("pq mldsa65 private");
    const edPublic = derivedPublicKey("ed25519", edPrivate, 32);
    const mlPublic = derivedPublicKey("mldsa65", mlPrivate, 1952);
    const edHex = bytesToHex(edPublic);
    const mlHex = bytesToHex(mlPublic);
    const kid = await pqDelegationCompositeKid(edHex, mlHex);

    const body = JSON.parse(JSON.stringify(caseVector.envelope)) as Record<string, unknown>;
    delete body.signatures;
    body.invoker_pq_kid = kid;
    const signed = await pqDelegationSign(JSON.stringify(body), edPrivate, mlPrivate);
    const signedValue = JSON.parse(signed) as {
      signatures: { ed25519: string; ml_dsa_65: string };
    };
    expect(typeof signedValue.signatures.ed25519).toBe("string");
    expect(typeof signedValue.signatures.ml_dsa_65).toBe("string");

    const verificationTime = caseVector.verification_time_unix;
    expect(await pqDelegationVerify(signed, edHex, mlHex, verificationTime)).toBe("VALID");

    const tampered = JSON.parse(signed) as Record<string, unknown>;
    tampered.nonce = "tampered";
    expect(await pqDelegationVerify(JSON.stringify(tampered), edHex, mlHex, verificationTime)).toBe(
      "SIGNATURE_INVALID",
    );

    // Skew window [iat - 60, exp + 60].
    const iat = caseVector.envelope.iat as number;
    const exp = caseVector.envelope.exp as number;
    expect(await pqDelegationVerify(signed, edHex, mlHex, iat - 60)).toBe("VALID");
    expect(await pqDelegationVerify(signed, edHex, mlHex, exp + 60)).toBe("VALID");
    expect(await pqDelegationVerify(signed, edHex, mlHex, iat - 61)).toBe("EXPIRED");
    expect(await pqDelegationVerify(signed, edHex, mlHex, exp + 61)).toBe("EXPIRED");

    // Wrong keys and wrong key sizes.
    const unrelated = delegationVectors.keys.unrelated as NonNullable<
      (typeof delegationVectors.keys)[string]
    >;
    expect(
      await pqDelegationVerify(
        signed,
        unrelated.ed25519_public_key_hex,
        unrelated.ml_dsa_65_public_key_hex,
        verificationTime,
      ),
    ).toBe("KID_MISMATCH");
    expect(await pqDelegationVerify(signed, "", mlHex, verificationTime)).toBe("MALFORMED");

    // Duplicate JSON keys are malformed.
    const source = JSON.stringify(caseVector.envelope);
    const duplicate = source.replace(
      '"pq_profile":"durga-pquip-agentic-v1"',
      '"pq_profile":"durga-pquip-agentic-v1","pq_profile":"x"',
    );
    expect(
      await pqDelegationVerify(
        duplicate,
        (delegationVectors.keys[caseVector.keys] as { ed25519_public_key_hex: string })
          .ed25519_public_key_hex,
        (delegationVectors.keys[caseVector.keys] as { ml_dsa_65_public_key_hex: string })
          .ml_dsa_65_public_key_hex,
        verificationTime,
      ),
    ).toBe("MALFORMED");
  });
});
