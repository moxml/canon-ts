// The TypeScript runtime's conformance suite: every row of the canon-rs
// corpus (test/data, fetched at the canon-rs release pin) driven through
// the wasm bundle — the same canonical bytes, digests, equivalence
// answers and structured differences the Ruby gem and the Rust crate pin.
// YAML rows are pinned as the bundle's explicit refusal.
import { describe, expect, it, beforeAll } from "vitest";
import { readFile } from "node:fs/promises";
import {
  CanonError,
  canonicalBytes,
  canonicalDigest,
  canonicalForm,
  createCanonicalStream,
  createDigestStream,
  diff,
  equivalent,
  init,
  jcsCanonicalize,
  merge,
  mergeGenerate,
  mergePatch,
  patchApply,
  patchGenerate,
  rubyCanonicalDigest,
  rubyCanonicalForm,
  semanticDiff,
  semanticDiffOptions,
  semanticEquivalent,
  version,
  type CanonicalizeOptions,
  type Format,
  type Profile,
  type SemanticDiffOptions,
} from "../src/index.js";

interface Case {
  input?: string;
  doc?: string;
  a?: string;
  b?: string;
  form?: string | { error?: string };
  canonical?: string | Record<string, never>;
  digest?: string;
  error?: string;
  with_comments?: boolean;
  profile?: string;
  equivalent?: boolean;
  results?: Record<string, boolean | string>;
  differences?: { path: string; code: string }[];
}

const data = new URL("./data/", import.meta.url);
const corpus = JSON.parse(await readFile(new URL("conformance.json", data), "utf8")) as Record<
  string,
  Record<string, Case>
>;
const html = JSON.parse(await readFile(new URL("html_conformance.json", data), "utf8")) as Record<
  string,
  Record<string, Case>
>;

const profiles = (c: Case) => Object.entries(c.results ?? {}) as [Profile, boolean][];

beforeAll(() => init());

describe("package", () => {
  it("exposes the canon-rs version the bundle was built from", () => {
    expect(version()).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe("XML C14N", () => {
  for (const [name, c] of Object.entries(corpus.xml_c14n ?? {})) {
    it(name, async () => {
      if (c.error || typeof c.canonical === "object") {
        await expect(canonicalForm("xml", c.input!)).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await canonicalForm("xml", c.input!, { withComments: c.with_comments })).toBe(c.canonical);
      if (c.digest) expect(await canonicalDigest("xml", c.input!)).toBe(c.digest);
    });
  }

  it("keeps comments only on request", async () => {
    expect(await canonicalForm("xml", "<r><!-- c --><a/></r>")).toBe("<r><a></a></r>");
    expect(await canonicalForm("xml", "<r><!-- c --><a/></r>", { withComments: true })).toBe(
      "<r><!-- c --><a></a></r>",
    );
  });

  it("refuses relative namespace URIs", async () => {
    await expect(canonicalForm("xml", '<r xmlns:e="relative"><e:a/></r>')).rejects.toThrow(
      /Relative namespace URI/,
    );
  });

  it("returns the canonical bytes", async () => {
    expect(new TextDecoder().decode(await canonicalBytes("xml", "<r/>"))).toBe("<r></r>");
  });
});

describe("digest stability", () => {
  for (const [format, c] of Object.entries(corpus.digest_stability ?? {})) {
    it(format, async () => {
      if (format === "yaml") {
        await expect(canonicalDigest("yaml", c.doc!)).rejects.toThrow(/yaml is not available in the wasm bundle/);
        return;
      }
      const digest = format === "json" ? rubyCanonicalDigest : canonicalDigest;
      expect(await digest(format as Format, c.doc!)).toBe(c.digest);
    });
  }
});

describe("JSON", () => {
  for (const [name, c] of Object.entries(corpus.jcs ?? {})) {
    it(`jcs/${name}`, async () => {
      if (typeof c.canonical === "string") {
        expect(await jcsCanonicalize(c.input!)).toBe(c.canonical);
      } else {
        await expect(jcsCanonicalize(c.input!)).rejects.toBeInstanceOf(CanonError);
      }
    });
  }

  it("refuses duplicate keys with a real Error", async () => {
    await expect(jcsCanonicalize('{"a":1,"a":2}')).rejects.toThrow(/duplicate key "a"/);
  });

  it("is idempotent", async () => {
    for (const doc of ['{"a":1,"b":[true,null]}', "[1e21,1e-7]", "{}"]) {
      const once = await jcsCanonicalize(doc);
      expect(await jcsCanonicalize(once)).toBe(once);
    }
  });

  for (const [name, c] of Object.entries(corpus.json_formatter ?? {})) {
    it(`ruby formatter/${name}`, async () => {
      expect(await rubyCanonicalForm("json", c.input!)).toBe(c.form);
      expect(await rubyCanonicalDigest("json", c.input!)).toBe(c.digest);
    });
  }

  it("keeps JCS and Ruby's formatter distinct", async () => {
    expect(await canonicalForm("json", '{ "b": 2, "a": 1 }')).toBe('{"a":1,"b":2}');
    expect(await rubyCanonicalForm("json", '{ "b": 2, "a": 1 }')).toBe('{\n  "a": 1,\n  "b": 2\n}');
  });
});

describe("HTML", () => {
  for (const [name, c] of Object.entries(html.html_canon ?? {})) {
    it(`canonical/${name}`, async () => {
      expect(await canonicalForm("html", c.input!)).toBe(c.form);
      expect(await rubyCanonicalForm("html", c.input!)).toBe(c.form);
    });
  }

  for (const [name, c] of Object.entries(html.html_equivalence ?? {})) {
    it(`equivalence/${name}`, async () => {
      for (const [profile, expected] of profiles(c)) {
        expect(await equivalent("html", c.a!, c.b!, { profile })).toBe(expected);
      }
    });
  }
});

describe("equivalence", () => {
  const sections: Record<string, Format> = {
    xml_equivalence: "xml",
    yaml_equivalence: "yaml",
    json_equivalence: "json",
  };
  for (const [section, format] of Object.entries(sections)) {
    for (const [name, c] of Object.entries(corpus[section] ?? {})) {
      it(`${section}/${name}`, async () => {
        for (const [profile] of profiles(c)) {
          if (format === "yaml") {
            await expect(equivalent(format, c.a!, c.b!, { profile })).rejects.toThrow(
              /yaml is not available in the wasm bundle/,
            );
            continue;
          }
          const expected = c.results![profile];
          expect(await equivalent(format, c.a!, c.b!, { profile })).toBe(expected);
        }
      });
    }
  }

  it("compares plain text under the string format", async () => {
    expect(await equivalent("string", "a", "b")).toBe(false);
    expect(await equivalent("string", "a", "a")).toBe(true);
  });

  it("validates formats and profiles", async () => {
    await expect(canonicalForm("toml" as Format, "a = 1")).rejects.toThrow(/Unsupported format/);
    await expect(equivalent("xml", "<r/>", "<r/>", { profile: "lenient" as Profile })).rejects.toThrow(
      /unknown profile/,
    );
    await expect(equivalent("json", "{}", "{}", { profile: "rendered" })).rejects.toBeInstanceOf(
      CanonError,
    );
  });
});

describe("structured differences", () => {
  for (const section of ["json_diffs", "yaml_diffs"]) {
    const format = section.split("_")[0] as Format;
    for (const [name, c] of Object.entries(corpus[section] ?? {})) {
      it(`${section}/${name}`, async () => {
        if (format === "yaml") {
          await expect(diff(format, c.a!, c.b!, { profile: c.profile as Profile })).rejects.toThrow(
            /yaml is not available in the wasm bundle/,
          );
          return;
        }
        const result = await diff(format, c.a!, c.b!, { profile: c.profile as Profile });
        expect(result.equivalent).toBe(c.equivalent);
        expect(result.isEquivalent()).toBe(c.equivalent);
        expect(result.differences.map((d) => [d.path, d.code])).toEqual(
          c.differences!.map((d) => [d.path, d.code]),
        );
      });
    }
  }

  it("carries values, flags and the views", async () => {
    const result = await diff("json", '{"outer":{"inner":1}}', '{"outer":{"inner":2}}');
    expect(result.format).toBe("json");
    expect(result.profile).toBe("default");
    expect(result.profileDefinition).toBeNull();
    expect(result.equivalent).toBe(false);
    const [difference] = result.differences;
    expect(difference).toMatchObject({
      path: "outer.inner",
      code: "unequal_primitives",
      dimension: "value",
      valueA: 1,
      valueB: 2,
      normative: true,
    });
    expect(result.normativeDifferences()).toEqual(result.differences);
    expect(result.informativeDifferences()).toEqual([]);
    expect(result.summary).toMatch(/^Not equivalent: /);
  });

  it("has no differences for equivalent documents", async () => {
    const result = await diff("xml", "<r><a/></r>", "<r><a></a></r>");
    expect(result.isEquivalent()).toBe(true);
    expect(result.differences).toEqual([]);
    expect(result.summary).toBe("Equivalent");
  });
});

describe("semantic diff", () => {
  it("reports operations, differences, matches and statistics", async () => {
    const result = await semanticDiff(
      "xml",
      "<root><child>old</child></root>",
      "<root><child>new</child></root>",
    );
    expect(result.format).toBe("xml");
    expect(result.algorithm).toBe("semantic");
    expect(result.profile).toBe("default");
    expect(result.profileDefinition).toBeNull();
    expect(result.equivalent).toBe(false);
    expect(result.isEquivalent()).toBe(false);
    expect(result.summary).toMatch(/^Not equivalent: Text content changed:/);
    expect(result.operations).toEqual([
      {
        type: "update",
        node1: { label: "text", value: "old", attributes: {}, path: "/root/child[1]/text[1]" },
        node2: { label: "text", value: "new", attributes: {}, path: "/root/child[1]/text[1]" },
        changes: { value: { old: "old", new: "new" } },
        path: "/root/child[1]/text[1]",
        oldContent: '<text> "old"',
        newContent: '<text> "new"',
      },
    ]);
    expect(result.differences).toEqual([
      {
        path: "/root[0]/child[0]/child/text()[0]",
        dimension: "text_content",
        reason: 'Text content changed: "old" → "new"',
        normative: true,
        serializedBefore: "old",
        serializedAfter: "new",
        attributesBefore: {},
        attributesAfter: {},
      },
    ]);
    expect(result.normativeDifferences()).toEqual(result.differences);
    expect(result.informativeDifferences()).toEqual([]);
    expect(result.statistics).toEqual({
      tree1Nodes: 3,
      tree2Nodes: 3,
      hashMatches: 0,
      similarityMatches: 2,
      propagationMatches: 1,
      totalMatches: 3,
      matchRatioTree1: 1,
      matchRatioTree2: 1,
      phasesExecuted: ["hash_matching", "similarity_matching", "propagation"],
    });
    expect(result.matches).toEqual([
      { a: "/root", b: "/root", aLabel: "root", bLabel: "root" },
      { a: "/root/child[1]", b: "/root/child[1]", aLabel: "child", bLabel: "child" },
      {
        a: "/root/child[1]/text[1]",
        b: "/root/child[1]/text[1]",
        aLabel: "text",
        bLabel: "text",
      },
    ]);
    expect(result.matcher).toEqual({
      keyedMatches: 0,
      lcsMatches: 0,
      moveMatches: 0,
      renameMatches: 0,
    });
  });

  it("has no operations or differences for identical documents", async () => {
    const doc = "<root><a>1</a></root>";
    const result = await semanticDiff("xml", doc, doc);
    expect(result.isEquivalent()).toBe(true);
    expect(result.summary).toBe("Equivalent");
    expect(result.operations).toEqual([]);
    expect(result.differences).toEqual([]);
    expect(result.normativeDifferences()).toEqual([]);
    expect(result.informativeDifferences()).toEqual([]);
    expect(result.statistics.hashMatches).toBe(3);
  });

  it("diffs JSON and HTML documents", async () => {
    const json = await semanticDiff("json", '{"a":1,"b":2}', '{"a":1,"b":3}');
    expect(json.format).toBe("json");
    expect(json.equivalent).toBe(false);
    expect(json.operations).toHaveLength(1);
    expect(json.operations[0]).toMatchObject({
      type: "update",
      path: "/object/value[2]",
      changes: { value: { old: "2", new: "3" } },
    });
    expect(json.differences[0]).toMatchObject({
      path: "/object[0]/value[1]",
      dimension: "text_content",
      normative: true,
      serializedBefore: "",
      serializedAfter: "",
    });

    const html = await semanticDiff("html", "<div><p>old</p></div>", "<div><p>new</p></div>");
    expect(html.format).toBe("html");
    expect(html.equivalent).toBe(false);
    expect(html.operations[0]).toMatchObject({
      type: "update",
      path: "/root/div[1]/p[1]/text[1]",
      changes: { value: { old: "old", new: "new" } },
    });
    expect(html.differences[0]).toMatchObject({
      path: "/root[0]/div[0]/p[0]/p/text()[0]",
      dimension: "text_content",
    });
  });

  it("detects moves by identity key", async () => {
    const reordered = await semanticDiffOptions(
      "xml",
      '<root><item id="a">one</item><item id="b">two</item><item id="c">three</item></root>',
      '<root><item id="c">three</item><item id="a">one</item><item id="b">two</item></root>',
      { matchBy: "id" },
    );
    expect(reordered.equivalent).toBe(false);
    expect(reordered.operations).toHaveLength(1);
    expect(reordered.operations[0]).toMatchObject({
      type: "move",
      oldPath: "/root/item[3]",
      newPath: "/root/item[1]",
      oldPosition: 2,
      newPosition: 0,
    });
    expect(reordered.statistics.totalMatches).toBe(7);
    expect(reordered.differences[0]).toMatchObject({
      dimension: "element_position",
      normative: true,
    });

    const inserted = await semanticDiffOptions(
      "json",
      '{"items":[{"id":"a","v":1},{"id":"c","v":3}]}',
      '{"items":[{"id":"a","v":1},{"id":"b","v":2},{"id":"c","v":3}]}',
      { matchBy: "id" },
    );
    expect(inserted.operations).toHaveLength(1);
    expect(inserted.operations[0]).toMatchObject({
      type: "insert",
      path: "/object/array[1]/object[2]",
      content: '<object> [key="1"] (2 children)',
    });
    expect(inserted.statistics.totalMatches).toBe(8);
    expect(inserted.matcher.keyedMatches).toBe(3);

    // The @id spelling is accepted too.
    const atId = await semanticDiffOptions(
      "xml",
      '<root><item id="a">one</item><item id="b">two</item><item id="c">three</item></root>',
      '<root><item id="c">three</item><item id="a">one</item><item id="b">two</item></root>',
      { matchBy: "@id" },
    );
    expect(atId.operations.map((operation) => operation.type)).toEqual(["move"]);
  });

  it("detects hash-identity moves when enabled", async () => {
    const a = "<root><a><x><leaf>v</leaf></x><keep1>k1</keep1></a><b><keep2>k2</keep2></b></root>";
    const b = "<root><a><keep1>k1</keep1></a><b><keep2>k2</keep2><x><leaf>v</leaf></x></b></root>";
    const plain = await semanticDiff("xml", a, b);
    expect(plain.operations.map((operation) => operation.type).sort()).toEqual(["delete", "insert"]);
    expect(plain.matcher.moveMatches).toBe(0);

    const moved = await semanticDiff("xml", a, b, { moveMatching: true });
    expect(moved.equivalent).toBe(false);
    expect(moved.operations).toHaveLength(1);
    expect(moved.operations[0]).toMatchObject({
      type: "move",
      oldPath: "/root/a[1]/x[1]",
      newPath: "/root/b[1]/x[1]",
      oldPosition: 0,
      newPosition: 1,
    });
    expect(moved.differences).toHaveLength(1);
    expect(moved.differences[0]).toMatchObject({
      dimension: "element_position",
      normative: true,
    });
    expect(moved.matcher.moveMatches).toBe(3);
  });

  it("detects renames by content when enabled", async () => {
    const a = "<root><a>1</a><para>shared text here</para></root>";
    const b = "<root><a>1</a><section>shared text here</section></root>";
    const plain = await semanticDiff("xml", a, b);
    expect(plain.operations.map((operation) => operation.type).sort()).toEqual(["delete", "insert"]);
    expect(plain.matcher.renameMatches).toBe(0);

    const renamed = await semanticDiffOptions("xml", a, b, { renameDetection: true });
    expect(renamed.equivalent).toBe(false);
    expect(renamed.operations).toHaveLength(1);
    expect(renamed.operations[0]).toMatchObject({
      type: "update",
      changes: { label: { old: "para", new: "section" } },
    });
    expect(renamed.operations[0]!.node1!.label).toBe("para");
    expect(renamed.operations[0]!.node2!.label).toBe("section");
    expect(renamed.differences).toHaveLength(1);
    expect(renamed.differences[0]).toMatchObject({
      dimension: "element_structure",
      reason: "Element name changed: <para> → <section>",
      serializedBefore: "<para>shared text here</para>",
      serializedAfter: "<section>shared text here</section>",
    });
    expect(renamed.matcher.renameMatches).toBe(1);
  });

  it("answers semantic equivalence under a profile", async () => {
    expect(await semanticEquivalent("xml", "<root><a>1</a></root>", "<root><a>1</a></root>")).toBe(
      true,
    );
    expect(await semanticEquivalent("xml", "<root><a>1</a></root>", "<root><a>2</a></root>")).toBe(
      false,
    );
    expect(await semanticEquivalent("json", '{"a":1}', '{"a":1}')).toBe(true);
    expect(await semanticEquivalent("html", "<p>hi</p>", "<p>hi</p>")).toBe(true);
    expect(await semanticEquivalent("html", "<p>hi</p>", "<p>bye</p>", { profile: "html5" })).toBe(
      false,
    );
  });

  it("applies typed options: match overrides, phases and limits", async () => {
    const a = "<root><!-- hi --><a>1</a></root>";
    const b = "<root><!-- bye --><a>1</a></root>";
    expect((await semanticDiff("xml", a, b)).equivalent).toBe(false);
    const ignored = await semanticDiffOptions("xml", a, b, { match: { comments: "ignore" } });
    expect(ignored.equivalent).toBe(true);
    expect(ignored.operations).toEqual([]);
    expect(ignored.statistics.tree1Nodes).toBe(3);

    const noHash = await semanticDiffOptions("xml", "<root><a>1</a></root>", "<root><a>1</a></root>", {
      hashMatching: false,
    });
    expect(noHash.statistics.hashMatches).toBe(0);
    expect(noHash.statistics.similarityMatches).toBe(3);
    expect(noHash.statistics.phasesExecuted).toEqual(["similarity_matching", "propagation"]);

    const noPropagation = await semanticDiffOptions(
      "xml",
      "<root><a>1</a></root>",
      "<root><a>1</a></root>",
      { propagation: false, similarityMatching: false },
    );
    expect(noPropagation.statistics.phasesExecuted).toEqual(["hash_matching"]);

    await expect(
      semanticDiffOptions("xml", "<root><a>1</a></root>", "<root><a>1</a></root>", {
        maxNodeCount: 2,
      }),
    ).rejects.toBeInstanceOf(CanonError);
    await expect(
      semanticDiffOptions("xml", "<root><a>1</a></root>", "<root><a>1</a></root>", {
        maxNodeCount: 2,
      }),
    ).rejects.toThrow(/exceeds limit \(2\)/);
    expect(
      (
        await semanticDiffOptions("xml", "<root><a>1</a></root>", "<root><a>1</a></root>", {
          maxNodeCount: 0,
        })
      ).equivalent,
    ).toBe(true);
  });

  it("routes profile-only and extended options to the same result", async () => {
    const a = "<root><a>1</a></root>";
    const b = "<root><a>2</a></root>";
    const options: SemanticDiffOptions = { profile: "strict" };
    const viaProfile = await semanticDiff("xml", a, b, options);
    const viaOptions = await semanticDiffOptions("xml", a, b, options);
    expect(viaProfile.profile).toBe("strict");
    expect(JSON.parse(JSON.stringify(viaProfile))).toEqual(JSON.parse(JSON.stringify(viaOptions)));
    expect(viaProfile.profileDefinition).toBeNull();
  });

  it("refuses YAML, unsupported formats and profiles with CanonError", async () => {
    await expect(semanticDiff("yaml", "a: 1\n", "a: 2\n")).rejects.toBeInstanceOf(CanonError);
    await expect(semanticDiff("yaml", "a: 1\n", "a: 2\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(semanticDiffOptions("yaml", "a: 1\n", "a: 2\n", {})).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(semanticEquivalent("yaml", "a: 1\n", "a: 2\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(semanticDiff("string", "a", "b")).rejects.toThrow(/string has no semantic tree/);
    await expect(semanticEquivalent("string", "a", "b")).rejects.toBeInstanceOf(CanonError);
    await expect(semanticDiff("toml" as Format, "a = 1", "a = 2")).rejects.toThrow(
      /Unsupported format/,
    );
    await expect(semanticDiff("json", "{}", "{}", { profile: "rendered" })).rejects.toThrow(
      /unsupported match profile/,
    );
    await expect(
      semanticDiff("xml", "<r/>", "<r/>", { profile: "lenient" as Profile }),
    ).rejects.toThrow(/unknown profile/);
    await expect(semanticDiff("json", "{", "{}")).rejects.toBeInstanceOf(CanonError);
    await expect(
      semanticDiffOptions("xml", "<r/>", "<r/>", { matchBy: "id" }),
    ).resolves.toMatchObject({ equivalent: true });
  });
});

describe("patch and merge", () => {
  it("generates and applies an RFC 6902 patch for JSON", async () => {
    const patch = await patchGenerate("json", '{"a":1,"b":2}', '{"a":1,"b":3}');
    expect(JSON.parse(patch)).toEqual([{ op: "replace", path: "/b", value: 3 }]);
    expect(await patchApply("json", '{"a":1,"b":2}', patch)).toBe(
      await rubyCanonicalForm("json", '{"a":1,"b":3}'),
    );
  });

  it("generates and applies an RFC 5261 XML diff", async () => {
    const patch = await patchGenerate("xml", "<doc><a>1</a></doc>", "<doc><a>2</a></doc>");
    expect(patch).toContain("<diff>");
    expect(await patchApply("xml", "<doc><a>1</a></doc>", patch)).toBe(
      await canonicalForm("xml", "<doc><a>2</a></doc>"),
    );
  });

  it("generates and applies an RFC 7396 merge patch", async () => {
    const patch = await mergeGenerate("json", '{"a":1,"b":2}', '{"a":1,"c":3}');
    expect(JSON.parse(patch)).toEqual({ a: 1, b: null, c: 3 });
    expect(await mergePatch("json", '{"a":1,"b":2}', patch)).toBe(
      await rubyCanonicalForm("json", '{"a":1,"c":3}'),
    );
  });

  it("merges non-overlapping changes cleanly", async () => {
    const result = await merge(
      "json",
      '{"a":1,"b":{"c":2,"d":3}}',
      '{"a":10,"b":{"c":2,"d":3}}',
      '{"a":1,"b":{"c":2,"d":30}}',
    );
    expect(result.clean).toBe(true);
    expect(result.conflicts).toEqual([]);
    expect(result.merged).toBe('{"a":10,"b":{"c":2,"d":30}}');
  });

  it("reports a value conflict, keeping ours", async () => {
    const result = await merge("json", '{"a":1}', '{"a":2}', '{"a":3}');
    expect(result.clean).toBe(false);
    expect(result.merged).toBe('{"a":2}');
    expect(result.conflicts).toEqual([{ path: "/a", reason: "value", base: 1, ours: 2, theirs: 3 }]);
  });

  it("reports add/add, modify/delete and sequence conflicts", async () => {
    const addAdd = await merge("json", "{}", '{"x":1}', '{"x":2}');
    expect(addAdd.clean).toBe(false);
    expect(addAdd.merged).toBe('{"x":1}');
    expect(addAdd.conflicts).toEqual([
      { path: "/x", reason: "add_add", base: null, ours: 1, theirs: 2 },
    ]);

    // Theirs deletes, ours modifies: the modification is kept.
    const modifyDelete = await merge("json", '{"a":1}', '{"a":2}', "{}");
    expect(modifyDelete.clean).toBe(false);
    expect(modifyDelete.merged).toBe('{"a":2}');
    expect(modifyDelete.conflicts).toEqual([
      { path: "/a", reason: "modify_delete", base: 1, ours: 2, theirs: null },
    ]);

    const sequence = await merge("json", "[1,2]", "[1,9,2]", "[1,8,2]");
    expect(sequence.clean).toBe(false);
    expect(sequence.merged).toBe("[1,9,2]");
    expect(sequence.conflicts).toEqual([
      { path: "", reason: "sequence_overlap", base: [], ours: [9], theirs: [8] },
    ]);
  });

  it("refuses YAML, unrepresentable merge patches and failing operations", async () => {
    await expect(patchGenerate("yaml", "a: 1\n", "a: 2\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(patchApply("yaml", "a: 1\n", "[]")).rejects.toBeInstanceOf(CanonError);
    await expect(mergePatch("yaml", "a: 1\n", '{"a":2}')).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(mergeGenerate("yaml", "a: 1\n", "a: 2\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(merge("yaml", "a: 1\n", "a: 2\n", "a: 3\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );

    await expect(patchApply("json", '{"a":1}', '[{"op":"test","path":"/a","value":2}]')).rejects.toThrow(
      /test operation failed/,
    );
    await expect(mergeGenerate("json", '{"a":1}', '{"a":null}')).rejects.toThrow(
      /RFC 7396 cannot represent a null value/,
    );
    await expect(patchApply("xml", "<doc/>", "<patch/>")).rejects.toThrow(/must have a <diff> root/);
    await expect(merge("json", "{", "{}", "{}")).rejects.toBeInstanceOf(CanonError);
  });
});

describe("streaming digest and canonical writer", () => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  function concat(chunks: Uint8Array[]): Uint8Array {
    const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  async function streamDigest(format: Format, text: string, chunkSize: number): Promise<string> {
    const stream = await createDigestStream(format);
    const bytes = encoder.encode(text);
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      stream.update(bytes.subarray(offset, offset + chunkSize));
    }
    return stream.finish();
  }

  async function streamCanonical(
    format: Format,
    text: string,
    chunkSize: number,
    options: CanonicalizeOptions = {},
  ): Promise<string> {
    const stream = await createCanonicalStream(format, options);
    const bytes = encoder.encode(text);
    const chunks: Uint8Array[] = [];
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      chunks.push(stream.update(bytes.subarray(offset, offset + chunkSize)));
    }
    chunks.push(stream.finish());
    return decoder.decode(concat(chunks));
  }

  it("streams the same digest as canonicalDigest across chunk boundaries", async () => {
    const xml = '<r b="2" a="1"><a><!-- c --><b>1 &lt; 2</b></a></r>';
    for (const chunkSize of [1, 2, 3, 7, xml.length]) {
      expect(await streamDigest("xml", xml, chunkSize)).toBe(await canonicalDigest("xml", xml));
    }
    const json = '{"b":[1,2],"a":{"c":true}}';
    for (const chunkSize of [1, 2, 5, json.length]) {
      expect(await streamDigest("json", json, chunkSize)).toBe(await canonicalDigest("json", json));
    }
    const html = "<p>hi</p>";
    expect(await streamDigest("html", html, 1)).toBe(await canonicalDigest("html", html));
  });

  it("splits multi-byte UTF-8 across chunks", async () => {
    const xml = "<r>café — naïve 日本語 😀</r>";
    expect(await streamDigest("xml", xml, 1)).toBe(await canonicalDigest("xml", xml));
    expect(await streamCanonical("xml", xml, 1)).toBe(await canonicalForm("xml", xml));
  });

  it("streams the same canonical bytes as canonicalForm", async () => {
    const xml = '<r b="2" a="1"><!-- keep --><a>1 &lt; 2</a></r>';
    for (const chunkSize of [1, 3, xml.length]) {
      const streamed = await streamCanonical("xml", xml, chunkSize);
      expect(streamed).toBe(await canonicalForm("xml", xml));
      expect(streamed).toBe(decoder.decode(await canonicalBytes("xml", xml)));
    }

    const json = '{ "b": [1, 2], "a": "héllo" }';
    expect(await streamCanonical("json", json, 1)).toBe(await canonicalForm("json", json));
    const html = "<p>hi</p>";
    expect(await streamCanonical("html", html, 1)).toBe(await canonicalForm("html", html));
  });

  it("keeps XML comments only on request", async () => {
    const xml = "<r><!-- c --><a/></r>";
    expect(await streamCanonical("xml", xml, 1)).toBe("<r><a></a></r>");
    expect(await streamCanonical("xml", xml, 1, { withComments: true })).toBe(
      "<r><!-- c --><a></a></r>",
    );
  });

  it("refuses YAML and unsupported formats at stream creation", async () => {
    await expect(createDigestStream("yaml")).rejects.toBeInstanceOf(CanonError);
    await expect(createDigestStream("yaml")).rejects.toThrow(/yaml is not available in the wasm bundle/);
    await expect(createCanonicalStream("yaml")).rejects.toBeInstanceOf(CanonError);
    await expect(createCanonicalStream("yaml")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(createDigestStream("string")).rejects.toThrow(/Unsupported format/);
    await expect(createCanonicalStream("string")).rejects.toThrow(/Unsupported format/);
    await expect(createDigestStream("toml" as Format)).rejects.toThrow(/Unsupported format/);
    await expect(createCanonicalStream("toml" as Format)).rejects.toThrow(/Unsupported format/);
  });

  it("refuses use after finish and malformed input with CanonError", async () => {
    const digest = await createDigestStream("json");
    digest.update(encoder.encode('{"a":1}'));
    expect(digest.finish()).toMatch(/^[0-9a-f]{64}$/);
    expect(() => digest.update(encoder.encode("{}"))).toThrow(CanonError);
    expect(() => digest.update(encoder.encode("{}"))).toThrow(/already finished/);
    expect(() => digest.finish()).toThrow(/already finished/);

    const canonical = await createCanonicalStream("xml");
    expect(canonical.update(encoder.encode("<r/>"))).toBeInstanceOf(Uint8Array);
    expect(canonical.finish()).toBeInstanceOf(Uint8Array);
    expect(() => canonical.update(encoder.encode("<r/>"))).toThrow(CanonError);
    expect(() => canonical.finish()).toThrow(/already finished/);

    const broken = await createDigestStream("xml");
    broken.update(encoder.encode("<r>"));
    expect(() => broken.finish()).toThrow(CanonError);
  });
});
