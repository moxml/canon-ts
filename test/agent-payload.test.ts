// Agent-payload canonicalization conformance (moxml/canon#480, canon-ts#20).
//
// Drives the shared `canon-agent-payload-vectors/1` fixture byte-for-byte.
// The fixture is rendered from the pinned moxml/conformance corpus by
// tools/export_fixture_views.py through scripts/fetch-wasm.sh (never
// committed; SHA-256 checked at fetch and pinned again here, the same
// bytes canon-rs and Ruby canon assert). The TypeScript helpers
// compose the wasm bundle's JCS, JSON-digest and CBOR primitives plus
// base64url and JWK member selection; every expected value is asserted
// exactly as the Rust and Ruby implementations assert it.
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  CanonError,
  agentPayloadBase64url,
  agentPayloadCborCanonicalForm,
  agentPayloadCborDigest,
  agentPayloadDigest,
  agentPayloadJcsPreimage,
  agentPayloadJcsPreimageBytes,
  agentPayloadJwsSigningInput,
  agentPayloadJwsSigningInputBytes,
  agentPayloadJwkThumbprint,
  agentPayloadJwkThumbprintPreimage,
  init,
} from "../src/index.js";

interface JcsVector {
  id: string;
  input: string;
  canonical: string;
  sha256: string;
  canonical_hex?: string;
}

interface JcsNumberTextVector {
  id: string;
  input: string;
  canonical: string;
}

interface JcsNumberVector {
  id: string;
  ieee754: string;
  canonical: string;
}

interface JcsRefusal {
  id: string;
  input_type: "json_text" | "bytes" | "float";
  input?: string;
  input_hex?: string;
  reason: string;
}

interface JwkVector {
  id: string;
  jwk: Record<string, unknown>;
  canonical: string;
  sha256: string;
  thumbprint: string;
}

interface PayloadVector {
  id: string;
  input: string;
  canonical: string;
  sha256: string;
}

interface JwsVector {
  id: string;
  header: string;
  header_canonical: string;
  payload?: string;
  payload_canonical?: string;
  payload_hex?: string;
  payload_text?: string;
  signing_input: string;
}

interface CborVector {
  id: string;
  input_hex: string;
  canonical_hex: string;
  sha256: string;
}

interface CborRefusal {
  id: string;
  input_hex: string;
  reason: string;
}

interface Vectors {
  schema: string;
  provenance: string;
  jcs_vectors: JcsVector[];
  jcs_number_vectors: JcsNumberVector[];
  jcs_number_text_vectors: JcsNumberTextVector[];
  jcs_refusals: JcsRefusal[];
  jwk_thumbprints: JwkVector[];
  payloads: PayloadVector[];
  jws_vectors: JwsVector[];
  cbor_vectors: CborVector[];
  cbor_refusals: CborRefusal[];
}

const rawVectors = await readFile(
  new URL("./fixtures/agent_payload/vectors.json", import.meta.url),
  "utf8",
);
// Hash the fixture with LF line endings regardless of the checkout's
// core.autocrlf conversion (Windows runners rewrite LF to CRLF on
// checkout unless .gitattributes pins eol=lf).
const vectorsSource = rawVectors.replace(/\r\n/g, "\n");
const vectors = JSON.parse(vectorsSource) as Vectors;

const utf8Bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const hexBytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));
const hexString = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const sha256Hex = (input: string | Uint8Array): string =>
  createHash("sha256").update(input).digest("hex");

function floatFromBits(hex: string): number {
  const bytes = hexBytes(hex);
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getFloat64(0, false);
}

function jcsRefusalReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/duplicate/i.test(message)) return "duplicate_key";
  if (/surrogate/i.test(message)) return "lone_surrogate";
  if (/utf-8/i.test(message)) return "invalid_utf8";
  if (/finite/i.test(message)) return "non_finite";
  if (/I-JSON|IEEE 754/i.test(message)) return "integer_out_of_range";
  if (/JSON parse error/i.test(message)) return "malformed_json";
  return `unclassified: ${message}`;
}

function cborRefusalReason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/duplicate/i.test(message)) return "duplicate_key";
  if (/utf-8/i.test(message)) return "invalid_utf8";
  if (/CBOR parse error/i.test(message)) return "malformed_cbor";
  return `unclassified: ${message}`;
}

async function reasonOf(
  promise: Promise<unknown>,
  classify: (error: unknown) => string,
): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(CanonError);
    return classify(error);
  }
  return "no refusal";
}

beforeAll(() => init());

describe("agent-payload vectors fixture", () => {
  it("is the shared canon-agent-payload-vectors/1 fixture", () => {
    expect(vectors.schema).toBe("canon-agent-payload-vectors/1");
    expect(vectors.provenance).toBe("PROVENANCE.md");
    // Byte-identical to canon-rs tests/fixtures/agent_payload/vectors.json
    // (hashed with LF line endings so a CRLF checkout cannot change it).
    expect(sha256Hex(vectorsSource)).toBe(
      "f9fb700429406289c95fa872902ef5f910588df44fa66bc07dfc95a1e2da10f2",
    );
  });
});

describe("agent payload: JCS preimage and digest", () => {
  for (const entry of vectors.jcs_vectors) {
    it(`jcs/${entry.id}`, async () => {
      expect(await agentPayloadJcsPreimage(entry.input)).toBe(entry.canonical);
      // The preimage is a fixed point of the JCS pass.
      expect(await agentPayloadJcsPreimage(entry.canonical)).toBe(entry.canonical);
      expect(await agentPayloadDigest(entry.input)).toBe(entry.sha256);
      expect(sha256Hex(entry.canonical)).toBe(entry.sha256);
      if (entry.canonical_hex !== undefined) {
        expect(hexString(utf8Bytes(entry.canonical))).toBe(entry.canonical_hex);
      }
    });
  }

  for (const entry of vectors.jcs_number_text_vectors) {
    it(`jcs number text/${entry.id}`, async () => {
      expect(await agentPayloadJcsPreimage(entry.input)).toBe(entry.canonical);
    });
  }

  for (const entry of vectors.jcs_number_vectors) {
    it(`jcs number bits/${entry.id}`, async () => {
      // The IEEE 754 bits serialize with ECMAScript Number::toString;
      // feed the shortest round-trip exponential spelling (a float JSON
      // number, not an integer lexeme past 2^53) through the JCS face and
      // the vector's canonical spelling must come out.
      const value = floatFromBits(entry.ieee754);
      expect(await agentPayloadJcsPreimage(`[${value.toExponential()}]`)).toBe(
        `[${entry.canonical}]`,
      );
    });
  }

  for (const entry of vectors.payloads) {
    it(`payload/${entry.id}`, async () => {
      expect(await agentPayloadJcsPreimage(entry.input)).toBe(entry.canonical);
      expect(await agentPayloadDigest(entry.input)).toBe(entry.sha256);
      expect(sha256Hex(entry.canonical)).toBe(entry.sha256);
      expect(await agentPayloadJcsPreimage(entry.canonical)).toBe(entry.canonical);
    });
  }

  describe("refusals", () => {
    for (const entry of vectors.jcs_refusals) {
      // `float` rows exercise the Rust crate's internal f64 serializer
      // (NaN / +/-Infinity have no JSON text spelling); they are pinned
      // by the dedicated test below.
      if (entry.input_type === "float") continue;
      it(entry.id, async () => {
        if (entry.input_type === "json_text") {
          expect(
            await reasonOf(agentPayloadJcsPreimage(entry.input ?? ""), jcsRefusalReason),
          ).toBe(entry.reason);
          expect(
            await reasonOf(agentPayloadDigest(entry.input ?? ""), jcsRefusalReason),
          ).toBe(entry.reason);
          return;
        }
        expect(entry.input_type).toBe("bytes");
        expect(
          await reasonOf(
            agentPayloadJcsPreimageBytes(hexBytes(entry.input_hex ?? "")),
            jcsRefusalReason,
          ),
        ).toBe(entry.reason);
      });
    }

    it("documents the float-only refusal vectors", () => {
      const floatRows = vectors.jcs_refusals.filter((entry) => entry.input_type === "float");
      expect(floatRows.map((entry) => [entry.id, entry.reason])).toEqual([
        ["non-finite-nan", "non_finite"],
        ["non-finite-infinity", "non_finite"],
        ["non-finite-negative-infinity", "non_finite"],
      ]);
    });
  });
});

describe("agent payload: JWK thumbprints", () => {
  for (const entry of vectors.jwk_thumbprints) {
    it(`jwk/${entry.id}`, async () => {
      const jwkJson = JSON.stringify(entry.jwk);
      expect(await agentPayloadJwkThumbprintPreimage(jwkJson)).toBe(entry.canonical);
      expect(await agentPayloadJwkThumbprint(jwkJson)).toBe(entry.thumbprint);
      // Whitespace and member order in the input do not matter.
      const pretty = JSON.stringify(entry.jwk, null, 2);
      expect(await agentPayloadJwkThumbprintPreimage(pretty)).toBe(entry.canonical);
      expect(await agentPayloadJwkThumbprint(pretty)).toBe(entry.thumbprint);
      expect(sha256Hex(entry.canonical)).toBe(entry.sha256);
      expect(agentPayloadBase64url(hexBytes(entry.sha256))).toBe(entry.thumbprint);
    });
  }

  it("refuses malformed JWKs and unsupported kty values", async () => {
    await expect(agentPayloadJwkThumbprint('{"kty":"RSA","n":"AQAB"}')).rejects.toThrow(
      /JWK RSA member "e" is required/,
    );
    await expect(agentPayloadJwkThumbprint('{"kty":"RSA","e":"","n":"x"}')).rejects.toThrow(
      /JWK RSA member "e" must be a non-empty string/,
    );
    await expect(agentPayloadJwkThumbprint('{"kty":"RSA","e":5,"n":"x"}')).rejects.toThrow(
      /JWK RSA member "e" must be a non-empty string/,
    );
    await expect(agentPayloadJwkThumbprint('{"kty":"WEIRD","x":"AQAB"}')).rejects.toThrow(
      /Unsupported JWK kty: "WEIRD"/,
    );
    await expect(agentPayloadJwkThumbprint('{"n":"AQAB"}')).rejects.toThrow(
      /JWK member "kty" is required/,
    );
    await expect(agentPayloadJwkThumbprint('{"kty":5,"n":"x"}')).rejects.toThrow(
      /JWK member "kty" must be a string/,
    );
    await expect(agentPayloadJwkThumbprint('["not","an","object"]')).rejects.toThrow(
      /JWK must be a JSON object/,
    );
    await expect(agentPayloadJwkThumbprintPreimage('{"kty":"EC","crv":"P-256","x":"a"}')).rejects.toThrow(
      /JWK EC member "y" is required/,
    );
  });
});

describe("agent payload: JWS signing inputs", () => {
  for (const entry of vectors.jws_vectors) {
    it(`jws/${entry.id}`, async () => {
      expect(await agentPayloadJcsPreimage(entry.header)).toBe(entry.header_canonical);
      if (entry.payload !== undefined && entry.payload_canonical !== undefined) {
        expect(await agentPayloadJcsPreimage(entry.payload)).toBe(entry.payload_canonical);
        expect(await agentPayloadJwsSigningInput(entry.header, entry.payload)).toBe(
          entry.signing_input,
        );
        // The raw-octet lane over the canonical payload bytes is the same input.
        expect(
          await agentPayloadJwsSigningInputBytes(entry.header, utf8Bytes(entry.payload_canonical)),
        ).toBe(entry.signing_input);
      } else {
        const payloadBytes = hexBytes(entry.payload_hex ?? "");
        if (entry.payload_text !== undefined) {
          expect(utf8Bytes(entry.payload_text)).toEqual(payloadBytes);
        }
        expect(await agentPayloadJwsSigningInputBytes(entry.header, payloadBytes)).toBe(
          entry.signing_input,
        );
      }
      const protectedHeader = agentPayloadBase64url(utf8Bytes(entry.header_canonical));
      expect(entry.signing_input.startsWith(`${protectedHeader}.`)).toBe(true);
    });
  }

  it("refuses non-object headers and malformed inputs", async () => {
    await expect(agentPayloadJwsSigningInput('["not","an","object"]', '{"a":1}')).rejects.toThrow(
      /JWS header must be a JSON object/,
    );
    await expect(
      agentPayloadJwsSigningInputBytes('"not-an-object"', new Uint8Array([0x78])),
    ).rejects.toThrow(/JWS header must be a JSON object/);
    await expect(agentPayloadJwsSigningInput('{not json', '{"a":1}')).rejects.toBeInstanceOf(
      CanonError,
    );
    await expect(agentPayloadJwsSigningInput('{"a":1}', "{not json")).rejects.toBeInstanceOf(
      CanonError,
    );
    await expect(agentPayloadJwsSigningInput('{"a":1,"a":2}', '{"a":1}')).rejects.toThrow(
      /duplicate key "a"/,
    );
  });
});

describe("agent payload: deterministic CBOR claims", () => {
  for (const entry of vectors.cbor_vectors) {
    it(`cbor/${entry.id}`, async () => {
      const input = hexBytes(entry.input_hex);
      const canonical = await agentPayloadCborCanonicalForm(input);
      expect(canonical).toBeInstanceOf(Uint8Array);
      expect(hexString(canonical)).toBe(entry.canonical_hex);
      expect(await agentPayloadCborDigest(input)).toBe(entry.sha256);
      expect(sha256Hex(canonical)).toBe(entry.sha256);
      // The deterministic encoding is a fixed point.
      expect(hexString(await agentPayloadCborCanonicalForm(canonical))).toBe(entry.canonical_hex);
    });
  }

  for (const entry of vectors.cbor_refusals) {
    it(`cbor refusal/${entry.id}`, async () => {
      const input = hexBytes(entry.input_hex);
      expect(await reasonOf(agentPayloadCborDigest(input), cborRefusalReason)).toBe(entry.reason);
      expect(await reasonOf(agentPayloadCborCanonicalForm(input), cborRefusalReason)).toBe(
        entry.reason,
      );
    });
  }
});

describe("agent payload: base64url", () => {
  it("matches the RFC 4648 vectors without padding", () => {
    const cases: [Uint8Array, string][] = [
      [utf8Bytes(""), ""],
      [utf8Bytes("f"), "Zg"],
      [utf8Bytes("fo"), "Zm8"],
      [utf8Bytes("foo"), "Zm9v"],
      [utf8Bytes("foob"), "Zm9vYg"],
      [utf8Bytes("fooba"), "Zm9vYmE"],
      [utf8Bytes("foobar"), "Zm9vYmFy"],
      [new Uint8Array([0xfb, 0xff]), "-_8"],
    ];
    for (const [bytes, expected] of cases) {
      expect(agentPayloadBase64url(bytes)).toBe(expected);
      expect(agentPayloadBase64url(Array.from(bytes))).toBe(expected);
    }
  });
});
