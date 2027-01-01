// Cross-runtime canonical identity (moxml/canon-rs#6): the corpus's
// `digests`, `xml_excl_c14n`, `xml_c14n_subset`, `patch`,
// `streaming_digests`, `semantic_diff`, `cbor_canonical` and
// `rdfc_canonical` sections driven through the wasm bundle. Ruby, Rust,
// Python and TypeScript must hash the same canonical bytes and
// canonicalize the same XML nodes for every case, emit/apply the same
// patches, stream the same digests, derive the same semantic
// operations, differences and matches and canonicalize the same CBOR
// and N-Quads documents; this suite pins the TypeScript side to the
// same corpus the Rust conformance suite and the Ruby identity script
// assert.
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  CanonError,
  canonicalBytes,
  canonicalDigest,
  canonicalForm,
  cborCanonicalDigest,
  cborCanonicalForm,
  cborDiff,
  cborEquivalent,
  createDigestStream,
  init,
  mergeGenerate,
  mergePatch,
  patchApply,
  patchGenerate,
  rdfcCanonicalDigest,
  rdfcCanonicalize,
  rdfcDiff,
  rdfcEquivalent,
  rubyCanonicalDigest,
  rubyCanonicalForm,
  semanticDiffOptions,
  semanticEquivalent,
  xmlC14nSubset,
  xmlExclusiveC14n,
} from "../src/index";

const data = new URL("./data/", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("conformance.json", data), "utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));
const hexString = (bytes) => Buffer.from(bytes).toString("hex");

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

describe("canonical identity: streaming digests", () => {
  const rows = corpus.streaming_digests ?? {};
  const encoder = new TextEncoder();

  it("the corpus carries the cross-runtime streaming digests section", () => {
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(60);
  });

  // Feed `bytes` to a fresh DigestStream, chunk sizes cycling through
  // `chunkSizes`, and return the finished digest.
  async function streamDigest(format, bytes, chunkSizes) {
    const stream = await createDigestStream(format);
    let offset = 0;
    let index = 0;
    while (offset < bytes.length) {
      const size = chunkSizes[index % chunkSizes.length];
      stream.update(bytes.subarray(offset, offset + size));
      offset += size;
      index += 1;
    }
    return stream.finish();
  }

  for (const [name, c] of Object.entries(rows)) {
    it(`streams ${name} identically`, async () => {
      if (c.format === "yaml") {
        await expect(createDigestStream(c.format)).rejects.toThrow(YAML_REFUSAL);
        return;
      }
      const bytes = encoder.encode(c.input);
      // The whole document in one chunk; byte-by-byte (every UTF-8 byte
      // boundary, splitting multi-byte code points and tokens); fixed
      // 2-byte chunks; and irregular boundaries.
      expect(await streamDigest(c.format, bytes, [Math.max(bytes.length, 1)])).toBe(c.digest);
      expect(await streamDigest(c.format, bytes, [1])).toBe(c.digest);
      expect(await streamDigest(c.format, bytes, [2])).toBe(c.digest);
      expect(await streamDigest(c.format, bytes, [3, 5, 1, 7])).toBe(c.digest);
    });
  }
});

describe("canonical identity: semantic diff", () => {
  const rows = corpus.semantic_diff ?? {};

  it("the corpus carries the cross-runtime semantic diff section", () => {
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(40);
  });

  // The corpus spells the XML dimension overrides snake_case; the
  // typed wrapper takes camelCase option names.
  const matchOptions = (match) => {
    if (!match) return undefined;
    const options = {};
    if (match.comments !== undefined) options.comments = match.comments;
    if (match.attribute_order !== undefined) options.attributeOrder = match.attribute_order;
    if (match.attribute_values !== undefined) options.attributeValues = match.attribute_values;
    if (match.text_content !== undefined) options.textContent = match.text_content;
    if (match.element_position !== undefined) options.elementPosition = match.element_position;
    return options;
  };

  // The wrapper projects the JSON face's snake_case keys to camelCase;
  // project the corpus expectation the same way for comparison.
  const camelize = (value) => {
    if (Array.isArray(value)) return value.map(camelize);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [
          key.replace(/_+([a-z0-9])/g, (_, chr) => chr.toUpperCase()),
          camelize(entry),
        ]),
      );
    }
    return value;
  };

  // The Rust conformance suite compares matches as a sorted set (the
  // pair order comes from the matcher's insertion order).
  const byPair = (left, right) => {
    for (const key of ["a", "b"]) {
      if (left[key] < right[key]) return -1;
      if (left[key] > right[key]) return 1;
    }
    return 0;
  };
  const sortedMatches = (matches) => [...matches].sort(byPair);

  for (const [name, c] of Object.entries(rows)) {
    it(`re-derives ${name}`, async () => {
      const options = { profile: c.profile ?? "default" };
      const match = matchOptions(c.match);
      if (match) options.match = match;
      if (c.format === "yaml") {
        await expect(semanticDiffOptions(c.format, c.a, c.b, options)).rejects.toThrow(YAML_REFUSAL);
        await expect(semanticEquivalent(c.format, c.a, c.b, { profile: options.profile })).rejects.toThrow(
          YAML_REFUSAL,
        );
        return;
      }
      const result = await semanticDiffOptions(c.format, c.a, c.b, options);
      const actual = JSON.parse(JSON.stringify(result));
      expect(actual.algorithm).toBe("semantic");
      expect(actual.equivalent).toBe(c.equivalent);
      expect(actual.operations).toEqual(camelize(c.operations));
      expect(actual.differences).toEqual(camelize(c.differences));
      expect(sortedMatches(actual.matches)).toEqual(sortedMatches(camelize(c.matches)));
      expect(actual.statistics).toEqual(camelize(c.statistics));
      if (!match) {
        expect(
          await semanticEquivalent(c.format, c.a, c.b, { profile: options.profile }),
        ).toBe(c.equivalent);
      }
    });
  }
});

describe("canonical identity: deterministic CBOR", () => {
  const rows = corpus.cbor_canonical ?? {};

  it("the corpus carries the cross-runtime cbor_canonical section", () => {
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(20);
  });

  for (const [name, c] of Object.entries(rows)) {
    it(`canonicalizes ${name} identically`, async () => {
      const input = hexBytes(c.input_hex);
      const canonical = await cborCanonicalForm(input);
      expect(canonical).toBeInstanceOf(Uint8Array);
      expect(hexString(canonical)).toBe(c.canonical_hex);
      // The digest is the SHA-256 of the canonical bytes.
      expect(sha256(canonical)).toBe(c.digest);
      expect(await cborCanonicalDigest(input)).toBe(c.digest);
      // The canonical form is itself deterministic (a fixed point), and
      // the input and the canonical form are data-model equivalent.
      expect(hexString(await cborCanonicalForm(canonical))).toBe(c.canonical_hex);
      expect(await cborEquivalent(input, canonical)).toBe(true);
      const diff = await cborDiff(input, canonical);
      expect(diff.equivalent).toBe(true);
      expect(diff.isEquivalent()).toBe(true);
      expect(diff.differences).toEqual([]);
    });
  }
});

describe("canonical identity: RDFC-1.0", () => {
  const rows = corpus.rdfc_canonical ?? {};

  it("the corpus carries the cross-runtime rdfc_canonical section", () => {
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(12);
  });

  for (const [name, c] of Object.entries(rows)) {
    it(`canonicalizes ${name} identically`, async () => {
      if (c.error) {
        // NegativeEvalTest (test074 poison clique): the Hash N-Degree
        // Quads work budget refuses the dataset. One call (the work
        // budget burns its full cap before refusing) pins the refusal;
        // the other RDFC surfaces share its canonicalization path.
        const call = rdfcCanonicalize(c.input);
        await expect(call).rejects.toBeInstanceOf(CanonError);
        await expect(call).rejects.toThrow(/RDFC-1.0 error/);
        await expect(call).rejects.toThrow(/Hash N-Degree Quads/);
        return;
      }
      expect(await rdfcCanonicalize(c.input)).toBe(c.canonical);
      // The digest is the SHA-256 of the canonical N-Quads bytes.
      expect(sha256(Buffer.from(c.canonical, "utf8"))).toBe(c.digest);
      expect(await rdfcCanonicalDigest(c.input)).toBe(c.digest);
      // The canonical form is a fixed point, and input and canonical form
      // describe the same dataset.
      expect(await rdfcCanonicalize(c.canonical)).toBe(c.canonical);
      expect(await rdfcEquivalent(c.input, c.canonical)).toBe(true);
      const diff = await rdfcDiff(c.input, c.canonical);
      expect(diff.equivalent).toBe(true);
      expect(diff.isEquivalent()).toBe(true);
      expect(diff.differences).toEqual([]);
    });
  }
});

describe("canonical identity: exclusive C14N and subset canonicalization", () => {
  const exclusive = corpus.xml_excl_c14n ?? {};
  const subset = corpus.xml_c14n_subset ?? {};

  it("the corpus carries the exclusive and subset C14N sections", () => {
    expect(Object.keys(exclusive).length).toBeGreaterThanOrEqual(70);
    expect(Object.keys(subset).length).toBeGreaterThanOrEqual(45);
  });

  for (const [name, c] of Object.entries(exclusive)) {
    it(`exclusive/${name}`, async () => {
      const run = () =>
        xmlExclusiveC14n(c.input, {
          withComments: c.with_comments ?? false,
          inclusiveNsPrefixes: c.inclusive_ns_prefixes ?? [],
          xpath: c.xpath ?? null,
        });
      if (c.error) {
        await expect(run()).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await run()).toBe(c.canonical);
    });
  }

  for (const [name, c] of Object.entries(subset)) {
    it(`subset/${name}`, async () => {
      const run = () =>
        xmlC14nSubset(c.input, c.xpath, { withComments: c.with_comments ?? false });
      if (c.error) {
        await expect(run()).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await run()).toBe(c.canonical);
    });
  }
});
