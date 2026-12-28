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
} from "../src/index";

const data = new URL("./data/", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("conformance.json", data), "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

beforeAll(() => init());

describe("canonical identity: digests", () => {
  it("the corpus carries the cross-runtime digests section", () => {
    expect(Object.keys(corpus.digests ?? {}).length).toBeGreaterThanOrEqual(5);
  });

  for (const [name, c] of Object.entries(corpus.digests ?? {})) {
    it(`hashes ${name} identically`, async () => {
      // The wasm bundle refuses YAML (the yeptris engine has no
      // freestanding wasm build): pin the refusal, the same way the
      // conformance suite's YAML rows do.
      if (c.format === "yaml") {
        await expect(rubyCanonicalDigest(c.format, c.input)).rejects.toThrow(
          /yaml is not available in the wasm bundle/,
        );
        await expect(rubyCanonicalForm(c.format, c.input)).rejects.toThrow(
          /yaml is not available in the wasm bundle/,
        );
        return;
      }
      if (c.lane === "jcs") {
        expect(sha256(await canonicalBytes("json", c.input))).toBe(c.digest);
        expect(await canonicalDigest("json", c.input)).toBe(c.digest);
        expect(sha256(await canonicalForm("json", c.input))).toBe(c.digest);
        return;
      }
      expect(await rubyCanonicalDigest(c.format, c.input)).toBe(c.digest);
      expect(sha256(await rubyCanonicalForm(c.format, c.input))).toBe(c.digest);
    });
  }
});
