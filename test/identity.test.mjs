// Cross-runtime canonical identity (moxml/canon-rs#6): the corpus's
// `digests` section driven through the wasm bundle. Ruby, Rust,
// Python and TypeScript must hash the same canonical bytes for every
// case; this suite pins the TypeScript side to the same corpus the
// Rust conformance suite and the Ruby identity script assert.
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  canonicalBytes,
  canonicalDigest,
  canonicalForm,
  init,
  rubyCanonicalDigest,
  rubyCanonicalForm,
  type Format,
} from "../src/index.js";

interface DigestCase {
  format: string;
  input: string;
  lane?: string;
  digest: string;
}

const data = new URL("./data/", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("conformance.json", data), "utf8")) as Record<
  string,
  Record<string, DigestCase>
>;
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

beforeAll(() => init());

describe("canonical identity: digests", () => {
  it("the corpus carries the cross-runtime digests section", () => {
    expect(Object.keys(corpus.digests ?? {}).length).toBeGreaterThanOrEqual(5);
  });

  for (const [name, c] of Object.entries(corpus.digests ?? {})) {
    it(`hashes ${name} identically`, async () => {
      if (c.lane === "jcs") {
        expect(sha256(await canonicalBytes("json", c.input))).toBe(c.digest);
        expect(await canonicalDigest("json", c.input)).toBe(c.digest);
        expect(sha256(await canonicalForm("json", c.input))).toBe(c.digest);
        return;
      }
      const format = c.format as Format;
      expect(await rubyCanonicalDigest(format, c.input)).toBe(c.digest);
      expect(sha256(await rubyCanonicalForm(format, c.input))).toBe(c.digest);
    });
  }
});
