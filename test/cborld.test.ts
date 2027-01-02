// CBOR-LD 1.0 encode/decode (moxml/canon-rs#67, moxml/canon-ts#21).
//
// Drives the vendored W3C CBOR-LD 1.0 Editor's Draft encoded examples
// (all eight strategy combinations for the event-ticket document) and
// the offline context document byte-for-byte. Decoding returns compact
// JSON-LD text that represents the same document, and re-encoding the
// decoded text reproduces the identical payload.
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { CanonError, cborldDecode, cborldEncode } from "../src/index.js";

const readFixture = (path: string): Promise<string> =>
  readFile(new URL(`./fixtures/${path}`, import.meta.url), "utf8");

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

interface CborldVector {
  id: string;
  input: string;
  contexts: Record<string, string>;
  registry_entry: Record<string, unknown>;
  expected_payload_hex: string;
}

interface CborldSpecVectors {
  vectors: CborldVector[];
}

const specVectors = JSON.parse(
  await readFixture("cborld/spec-encoded-examples.json"),
) as CborldSpecVectors;

const ticketDocument = await readFixture("cborld/documents/ticket.json");

async function optionsFor(vector: CborldVector): Promise<string> {
  const contexts: Record<string, string> = {};
  for (const [url, relative] of Object.entries(vector.contexts)) {
    contexts[url] = await readFixture(`cborld/${relative}`);
  }
  return JSON.stringify({ registry_entry: vector.registry_entry, contexts });
}

describe("CBOR-LD 1.0 encode/decode", () => {
  it("encodes every specification vector byte-for-byte and round-trips", async () => {
    expect(specVectors.vectors).toHaveLength(8);
    const payloadSizes: number[] = [];
    for (const vector of specVectors.vectors) {
      const options = await optionsFor(vector);
      const payload = await cborldEncode(ticketDocument, options);
      expect(bytesToHex(payload), vector.id).toBe(vector.expected_payload_hex);
      payloadSizes.push(payload.length);

      const decoded = await cborldDecode(payload, options);
      expect(JSON.parse(decoded), vector.id).toEqual(JSON.parse(ticketDocument));

      const reencoded = await cborldEncode(decoded, options);
      expect(bytesToHex(reencoded), vector.id).toBe(vector.expected_payload_hex);
    }
    // The ticket suffix sizes across the eight strategy combinations.
    expect(payloadSizes).toHaveLength(8);
  });

  it("round-trips a document with the default options", async () => {
    const document = JSON.stringify({ "@id": "urn:x", name: "Alice" });
    const payload = await cborldEncode(document);
    expect(payload).toBeInstanceOf(Uint8Array);
    // Tag 51997 (0xd9cb1d), registry entry 1, then the encoded document.
    expect(bytesToHex(payload.subarray(0, 5))).toBe("d9cb1d8201");
    expect(JSON.parse(await cborldDecode(payload))).toEqual(JSON.parse(document));
  });

  it("accepts an empty options string and an empty options object", async () => {
    const document = JSON.stringify({ "@id": "urn:x", name: "Alice" });
    const fromEmpty = await cborldEncode(document, "");
    const fromObject = await cborldEncode(document, "{}");
    expect(bytesToHex(fromObject)).toBe(bytesToHex(fromEmpty));
    expect(JSON.parse(await cborldDecode(fromEmpty, ""))).toEqual(JSON.parse(document));
  });

  it("refuses malformed options, unregistered remote contexts and bad payloads", async () => {
    await expect(cborldEncode("{}", "{bad")).rejects.toThrow(CanonError);
    await expect(cborldEncode("{}", "[]")).rejects.toThrow(CanonError);
    await expect(
      cborldEncode(JSON.stringify({ "@context": "https://example.org/ctx", name: "x" }), ""),
    ).rejects.toThrow(/remote context/);
    await expect(cborldDecode(hexToBytes("ff"))).rejects.toThrow(CanonError);
    await expect(cborldDecode(new Uint8Array(), "{}")).rejects.toThrow(CanonError);
  });
});
