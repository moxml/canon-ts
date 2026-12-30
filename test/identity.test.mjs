// Cross-runtime canonical identity (moxml/canon-rs#6): the corpus's
// `digests` and `patch` sections driven through the wasm bundle. Ruby,
// Rust, Python and TypeScript must hash the same canonical bytes for
// every case and emit/apply the same patches; this suite pins the
// TypeScript side to the same corpus the Rust conformance suite and the
// Ruby identity script assert.
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  CanonError,
  canonicalBytes,
  canonicalDigest,
  canonicalForm,
  init,
  mergeGenerate,
  mergePatch,
  patchApply,
  patchGenerate,
  rubyCanonicalDigest,
  rubyCanonicalForm,
} from "../src/index";

const data = new URL("./data/", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("conformance.json", data), "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

// The wasm bundle refuses YAML (the yeptris engine has no freestanding
// wasm build): every YAML row pins that refusal.
const YAML_REFUSAL = /yaml is not available in the wasm bundle/;

// A corpus patch is patch-document text for XML and parsed JSON data for
// JSON/YAML (the wasm face takes the patch document as text).
const patchText = (patch) => (typeof patch === "string" ? patch : JSON.stringify(patch));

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
        await expect(rubyCanonicalDigest(c.format, c.input)).rejects.toThrow(YAML_REFUSAL);
        await expect(rubyCanonicalForm(c.format, c.input)).rejects.toThrow(YAML_REFUSAL);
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

describe("canonical identity: patch", () => {
  const patch = corpus.patch ?? {};

  it("the corpus carries the cross-runtime patch sections", () => {
    expect(Object.keys(patch)).toEqual(
      expect.arrayContaining(["patch_generate", "patch_apply", "merge_apply", "merge_generate"]),
    );
  });

  for (const [name, c] of Object.entries(patch.patch_generate ?? {})) {
    it(`patch_generate/${name}`, async () => {
      if (c.format === "yaml") {
        await expect(patchGenerate(c.format, c.from, c.to)).rejects.toThrow(YAML_REFUSAL);
        return;
      }
      if (c.error) {
        const call = patchGenerate(c.format, c.from, c.to);
        await expect(call).rejects.toBeInstanceOf(CanonError);
        await expect(call).rejects.toThrow(c.error);
        return;
      }
      const generated = await patchGenerate(c.format, c.from, c.to);
      // RFC 6902 operations are compact JSON text; an RFC 5261 XML diff
      // is the document itself.
      if (typeof c.patch === "string") expect(generated).toBe(c.patch);
      else expect(JSON.parse(generated)).toEqual(c.patch);
    });
  }

  for (const [name, c] of Object.entries(patch.patch_apply ?? {})) {
    it(`patch_apply/${name}`, async () => {
      const text = patchText(c.patch);
      if (c.format === "yaml") {
        await expect(patchApply(c.format, c.document, text)).rejects.toThrow(YAML_REFUSAL);
        return;
      }
      if (c.error) {
        const call = patchApply(c.format, c.document, text);
        await expect(call).rejects.toBeInstanceOf(CanonError);
        await expect(call).rejects.toThrow(c.error);
        return;
      }
      expect(await patchApply(c.format, c.document, text)).toBe(c.result);
    });
  }

  for (const [name, c] of Object.entries(patch.merge_apply ?? {})) {
    it(`merge_apply/${name}`, async () => {
      const text = JSON.stringify(c.patch);
      if (c.format === "yaml") {
        await expect(mergePatch(c.format, c.target, text)).rejects.toThrow(YAML_REFUSAL);
        return;
      }
      if (c.error) {
        await expect(mergePatch(c.format, c.target, text)).rejects.toThrow(c.error);
        return;
      }
      expect(await mergePatch(c.format, c.target, text)).toBe(c.result);
    });
  }

  for (const [name, c] of Object.entries(patch.merge_generate ?? {})) {
    it(`merge_generate/${name}`, async () => {
      if (c.format === "yaml") {
        await expect(mergeGenerate(c.format, c.from, c.to)).rejects.toThrow(YAML_REFUSAL);
        return;
      }
      if (c.error) {
        const call = mergeGenerate(c.format, c.from, c.to);
        await expect(call).rejects.toBeInstanceOf(CanonError);
        await expect(call).rejects.toThrow(c.error);
        return;
      }
      expect(JSON.parse(await mergeGenerate(c.format, c.from, c.to))).toEqual(c.patch);
    });
  }
});
