// The TypeScript runtime's conformance suite: every row of the canon-rs
// corpus (test/data, fetched at the canon-rs release pin) driven through
// the wasm bundle — the same canonical bytes, digests, equivalence
// answers and structured differences the Ruby gem and the Rust crate pin.
// YAML rows are pinned as the bundle's explicit refusal; TOML rows run
// positively (the bundle carries teptris's wasm TOML engine).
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
  createCanonicalStream,
  createDigestStream,
  diff,
  equivalent,
  init,
  jcsCanonicalize,
  jsonlCanonicalDigest,
  jsonlCanonicalForm,
  jsonlDigests,
  jsonlEquivalent,
  jsonldCanonicalDigest,
  jsonldCanonicalRdf,
  jsonldEquivalent,
  merge,
  mergeGenerate,
  mergeOptions,
  mergePatch,
  patchApply,
  patchGenerate,
  rdfcCanonicalDigest,
  rdfcCanonicalize,
  rdfcDiff,
  rdfcEquivalent,
  rubyCanonicalDigest,
  rubyCanonicalForm,
  semanticDiff,
  semanticDiffOptions,
  semanticEquivalent,
  version,
  xmlC14nSubset,
  xmlExclusiveC14n,
  yamlMultidocCanonicalDigest,
  yamlMultidocCanonicalForm,
  yamlMultidocDigests,
  yamlMultidocEquivalent,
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
  xpath?: string;
  inclusive_ns_prefixes?: string[];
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

describe("exclusive C14N", () => {
  for (const [name, c] of Object.entries(corpus.xml_excl_c14n ?? {})) {
    it(name, async () => {
      const run = () =>
        xmlExclusiveC14n(c.input!, {
          withComments: c.with_comments,
          inclusiveNsPrefixes: c.inclusive_ns_prefixes,
          xpath: c.xpath ?? null,
        });
      if (c.error) {
        await expect(run()).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await run()).toBe(c.canonical);
    });
  }

  it("canonicalizes with the default options", async () => {
    expect(await xmlExclusiveC14n("<r/>")).toBe("<r></r>");
    expect(await xmlExclusiveC14n('<r xmlns="urn:d"><c/></r>')).toBe('<r xmlns="urn:d"><c></c></r>');
    expect(await xmlExclusiveC14n('<r xmlns:a="urn:a" xmlns:b="urn:b"><x/></r>')).toBe(
      "<r><x></x></r>",
    );
    expect(await xmlExclusiveC14n("<r><!-- c -->x</r>")).toBe("<r>x</r>");
    expect(await xmlExclusiveC14n("<r><!-- c -->x</r>", { withComments: true })).toBe(
      "<r><!-- c -->x</r>",
    );
  });

  it("matches InclusiveNamespaces prefix list tokens", async () => {
    const xml = '<r xmlns:a="urn:a" xmlns:b="urn:b"><x/></r>';
    expect(await xmlExclusiveC14n(xml, { inclusiveNsPrefixes: ["a"] })).toBe(
      '<r xmlns:a="urn:a"><x></x></r>',
    );
    // A trailing ':' is spelling, as in Ruby.
    expect(await xmlExclusiveC14n(xml, { inclusiveNsPrefixes: ["a:"] })).toBe(
      '<r xmlns:a="urn:a"><x></x></r>',
    );
    // Each entry is compared verbatim against namespace prefixes.
    expect(await xmlExclusiveC14n(xml, { inclusiveNsPrefixes: ["a b"] })).toBe("<r><x></x></r>");
    expect(await xmlExclusiveC14n(xml, { inclusiveNsPrefixes: ["nosuch"] })).toBe(
      "<r><x></x></r>",
    );
    expect(
      await xmlExclusiveC14n('<a:r xmlns:a="urn:a" xmlns="urn:d"><a:c/></a:r>', {
        inclusiveNsPrefixes: ["#default"],
      }),
    ).toBe('<a:r xmlns="urn:d" xmlns:a="urn:a"><a:c></a:c></a:r>');
  });

  it("selects subsets with XPath expressions", async () => {
    // The W3C selection idiom and a generic XPath expression.
    expect(
      await xmlExclusiveC14n('<root xmlns:x="urn:x"><a/><x:b><x:c/></x:b><x:d/></root>', {
        xpath: "<XPath xmlns:x=\"urn:x\">(//. | //@* | //namespace::*)[ancestor-or-self::x:b]</XPath>",
      }),
    ).toBe('<x:b xmlns:x="urn:x"><x:c></x:c></x:b>');
    expect(
      await xmlExclusiveC14n("<root><keep>1</keep><drop>2</drop></root>", {
        xpath: "<XPath>(//. | //@* | //namespace::*)[self::text() and parent::keep]</XPath>",
      }),
    ).toBe("1");
    expect(await xmlExclusiveC14n("<root><a>1</a><b>2</b></root>", { xpath: "//b" })).toBe(
      "<b>2</b>",
    );
    // An unmatched expression canonicalizes the whole document.
    expect(await xmlExclusiveC14n("<root><a>1</a></root>", { xpath: "//nonexistent" })).toBe(
      "<root><a>1</a></root>",
    );
  });

  it("refuses relative namespace URIs and bad XPath predicates", async () => {
    await expect(xmlExclusiveC14n('<root xmlns:bad="relative/uri"/>')).rejects.toThrow(
      /Relative namespace URI/,
    );
    await expect(
      xmlExclusiveC14n("<r><a/></r>", {
        xpath: "<XPath>(//. | //@* | //namespace::*)[self::text(]</XPath>",
      }),
    ).rejects.toBeInstanceOf(CanonError);
    await expect(
      xmlExclusiveC14n("<r><a/></r>", {
        xpath: "<XPath>(//. | //@* | //namespace::*)[foo()]</XPath>",
      }),
    ).rejects.toThrow(/foo\(\)/);
  });
});

describe("C14N subset canonicalization", () => {
  for (const [name, c] of Object.entries(corpus.xml_c14n_subset ?? {})) {
    it(name, async () => {
      const run = () => xmlC14nSubset(c.input!, c.xpath!, { withComments: c.with_comments });
      if (c.error) {
        await expect(run()).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await run()).toBe(c.canonical);
    });
  }

  it("canonicalizes node-set subsets with the C14N processing model", async () => {
    expect(await xmlC14nSubset("<root><a>1</a><b>2</b></root>", "//b")).toBe("<b>2</b>");
    // Whitespace-only text is dropped.
    expect(await xmlC14nSubset("<root>  <a>1</a>  </root>", "//a")).toBe("<a>1</a>");
    // An element outside the node set still renders its in-set attributes bare.
    expect(await xmlC14nSubset('<root><x id="1">t</x></root>', "//@id")).toBe(' id="1"');
    expect(
      await xmlC14nSubset(
        '<a xml:base="http://example.org/a/"><c xml:base="/abs/x"><d>t</d></c></a>',
        "//d",
      ),
    ).toBe('<d xml:base="http://example.org/abs/x">t</d>');
  });

  it("keeps comments only on request", async () => {
    const xml = "<root><a><!-- inner -->text</a></root>";
    expect(await xmlC14nSubset(xml, "//a")).toBe("<a>text</a>");
    expect(await xmlC14nSubset(xml, "//a", { withComments: true })).toBe(
      "<a><!-- inner -->text</a>",
    );
  });

  it("refuses relative namespace URIs", async () => {
    await expect(
      xmlC14nSubset('<root xmlns:bad="relative/uri"><b/></root>', "//b"),
    ).rejects.toThrow(/Relative namespace URI/);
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

describe("TOML", () => {
  for (const [name, c] of Object.entries(corpus.toml_canonical ?? {})) {
    it(name, async () => {
      if (c.error) {
        await expect(canonicalForm("toml", c.input!)).rejects.toBeInstanceOf(CanonError);
        return;
      }
      expect(await canonicalForm("toml", c.input!)).toBe(c.canonical);
      if (c.digest) expect(await canonicalDigest("toml", c.input!)).toBe(c.digest);
      expect(new TextDecoder().decode(await canonicalBytes("toml", c.input!))).toBe(c.canonical);
    });
  }

  it("equates TOML surface variants and drops comments", async () => {
    expect(await canonicalForm("toml", "a=1  # note\n")).toBe("a = 1\n");
    expect(await equivalent("toml", "a=1\n", "a = 1  # note\n")).toBe(true);
    const reordered = await diff("toml", "b = 2\na = 1\n", "a = 1\nb = 2\n");
    expect(reordered.format).toBe("toml");
    expect(reordered.isEquivalent()).toBe(true);
  });

  it("reports structured differences", async () => {
    const result = await diff("toml", "a = 1\n", "a = 2\n");
    expect(result.format).toBe("toml");
    expect(result.equivalent).toBe(false);
    expect(result.isEquivalent()).toBe(false);
    expect(result.differences.length).toBeGreaterThan(0);
  });

  it("semantically diffs TOML documents", async () => {
    const result = await semanticDiff("toml", "a = 1\n", "a = 2\n");
    expect(result.format).toBe("toml");
    expect(result.equivalent).toBe(false);
    expect(result.operations.length).toBeGreaterThan(0);
  });

  it("patches and merges TOML documents", async () => {
    const patch = await patchGenerate("toml", "a = 1\nb = 2\n", "a = 1\nb = 3\n");
    expect(await patchApply("toml", "a = 1\nb = 2\n", patch)).toBe("a = 1\nb = 3\n");
    expect(await mergePatch("toml", "[t]\nx = 1\ny = 2\n", "[t]\nx = 9\n")).toBe(
      "[t]\nx = 9\ny = 2\n",
    );
    const merged = await merge("toml", "a = 1\nb = 2\n", "a = 10\nb = 2\n", "a = 1\nb = 20\n");
    expect(merged.clean).toBe(true);
    expect(merged.merged).toBe("a = 10\nb = 20\n");
  });

  it("refuses malformed TOML and depth-bomb input with CanonError", async () => {
    await expect(canonicalForm("toml", "a = ")).rejects.toBeInstanceOf(CanonError);
    const deep = `a = ${"[".repeat(513)}1${"]".repeat(513)}\n`;
    await expect(canonicalForm("toml", deep)).rejects.toThrow(/toml_depth/);
  });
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
    await expect(canonicalForm("bson" as Format, "a = 1")).rejects.toThrow(/Unsupported format/);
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

describe("match options", () => {
  it("overrides XML dimensions", async () => {
    const reorderedA = '<r a="1" b="2"/>';
    const reorderedB = '<r b="2" a="1"/>';
    expect(await equivalent("xml", reorderedA, reorderedB, { profile: "strict", match: { attribute_order: "ignore" } })).toBe(
      true,
    );
    expect(await equivalent("xml", reorderedA, reorderedB, { match: { attribute_order: "strict" } })).toBe(false);
    const spacedA = "<r><a>x  y</a></r>";
    const spacedB = "<r><a>x y</a></r>";
    expect(await equivalent("xml", spacedA, spacedB, { match: { text_content: "normalize" } })).toBe(true);
    expect(await equivalent("xml", spacedA, spacedB, { match: { text_content: "strict" } })).toBe(false);
    const commented = "<r><!--c--><a/></r>";
    const bare = "<r><a/></r>";
    expect(await equivalent("xml", commented, bare, { match: { comments: "ignore" } })).toBe(true);
    expect(await equivalent("xml", commented, bare, { match: { comments: "strict" } })).toBe(false);
  });

  it("overrides JSON key order", async () => {
    const a = '{"a":1,"b":2}';
    const b = '{"b":2,"a":1}';
    expect(await equivalent("json", a, b, { match: { key_order: "ignore" } })).toBe(true);
    expect(await equivalent("json", a, b, { match: { key_order: "strict" } })).toBe(false);
    const result = await diff("json", a, b, { match: { key_order: "strict" } });
    expect(result.equivalent).toBe(false);
    expect(result.differences.length).toBeGreaterThan(0);
  });

  it("combines a profile with match overrides", async () => {
    const result = await diff("xml", '<r a="1" b="2"/>', '<r b="2" a="1"/>', {
      profile: "strict",
      match: { attribute_order: "ignore" },
    });
    expect(result.isEquivalent()).toBe(true);
    expect(result.profile).toBe("strict");
    expect(result.normativeDifferences()).toEqual([]);
    expect(result.differences.map((d) => [d.dimension, d.normative])).toEqual([["attribute_order", false]]);
  });

  it("refuses options that do not apply to the format or have invalid values", async () => {
    await expect(equivalent("json", "{}", "{}", { match: { attribute_order: "ignore" } as never })).rejects.toThrow(
      /unknown match option|attribute_order/,
    );
    await expect(diff("xml", "<r/>", "<r/>", { match: { text_content: "loose" as never } })).rejects.toThrow(
      /text_content|strict or normalize/,
    );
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
    expect((await semanticDiff("toml", "a = 1\n", "a = 2\n")).equivalent).toBe(false);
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

describe("XML and HTML three-way merge", () => {
  it("composes disjoint XML edits into canonical XML", async () => {
    const result = await merge(
      "xml",
      "<doc><a>1</a><b>2</b></doc>",
      "<doc><a>10</a><b>2</b></doc>",
      "<doc><a>1</a><b>20</b></doc>",
    );
    expect(result.clean).toBe(true);
    expect(result.conflicts).toEqual([]);
    expect(result.merged).toBe("<doc><a>10</a><b>20</b></doc>");
    expect(result.merged).toBe(await canonicalForm("xml", result.merged));
  });

  it("keeps comments and applies one-sided XML changes", async () => {
    const result = await merge(
      "xml",
      "<doc><!-- keep --><a>1</a></doc>",
      "<doc><!-- keep --><a>10</a></doc>",
      "<doc><!-- keep --><a>1</a></doc>",
    );
    expect(result.clean).toBe(true);
    expect(result.merged).toBe("<doc><!-- keep --><a>10</a></doc>");
  });

  it("reports XML value conflicts with selector paths and keeps ours", async () => {
    const result = await merge(
      "xml",
      "<doc><a>1</a></doc>",
      "<doc><a>2</a></doc>",
      "<doc><a>3</a></doc>",
    );
    expect(result.clean).toBe(false);
    expect(result.merged).toBe("<doc><a>2</a></doc>");
    expect(result.conflicts).toEqual([
      { path: "doc/a/text()[1]", reason: "value", base: "1", ours: "2", theirs: "3" },
    ]);
  });

  it("aligns XML elements by xml:id across moves and edits", async () => {
    const result = await merge(
      "xml",
      '<doc><item xml:id="a">1</item><item xml:id="b">2</item><item xml:id="c">3</item></doc>',
      '<doc><item xml:id="c">3</item><item xml:id="a">1</item><item xml:id="b">2</item></doc>',
      '<doc><item xml:id="a">10</item><item xml:id="b">2</item><item xml:id="c">3</item></doc>',
    );
    expect(result.clean).toBe(true);
    expect(result.merged).toBe(
      '<doc><item xml:id="c">3</item><item xml:id="a">10</item><item xml:id="b">2</item></doc>',
    );
  });

  it("selects the identity attribute with mergeOptions", async () => {
    const base = '<doc><item id="a">1</item><item id="b">2</item></doc>';
    const ours = '<doc><item id="b">2</item><item id="a">1</item></doc>';
    const theirs = '<doc><item id="a">10</item><item id="b">2</item></doc>';
    // Without the option, `id` is an ordinary attribute (XML default is xml:id).
    const positional = await merge("xml", base, ours, theirs);
    expect(positional.clean).toBe(false);
    const aligned = await mergeOptions("xml", base, ours, theirs, { identityAttribute: "id" });
    expect(aligned.clean).toBe(true);
    expect(aligned.merged).toBe('<doc><item id="b">2</item><item id="a">10</item></doc>');
    // The same options can be passed to merge; empty string disables identity alignment.
    expect(await merge("xml", base, ours, theirs, { identityAttribute: "id" })).toEqual(aligned);
    const disabled = await mergeOptions(
      "xml",
      '<doc><item xml:id="a">1</item><item xml:id="b">2</item></doc>',
      '<doc><item xml:id="b">2</item><item xml:id="a">1</item></doc>',
      '<doc><item xml:id="a">10</item><item xml:id="b">2</item></doc>',
      { identityAttribute: "" },
    );
    expect(disabled.clean).toBe(false);
  });

  it("merges HTML and HTML4/HTML5 documents", async () => {
    const clean = await merge(
      "html",
      "<html><body><p>a</p><div>b</div></body></html>",
      "<html><body><p>A</p><div>b</div></body></html>",
      "<html><body><p>a</p><div>B</div></body></html>",
    );
    expect(clean.clean).toBe(true);
    expect(clean.merged).toBe("<html><head></head><body><p>A</p> <div>B</div></body></html>");
    const conflict = await merge(
      "html",
      "<html><body><p>a</p></body></html>",
      "<html><body><p>ours</p></body></html>",
      "<html><body><p>theirs</p></body></html>",
    );
    expect(conflict.clean).toBe(false);
    expect(conflict.merged).toBe("<html><head></head><body><p>ours</p></body></html>");
    expect(conflict.conflicts).toEqual([
      { path: "html/body/p/text()[1]", reason: "value", base: "a", ours: "ours", theirs: "theirs" },
    ]);
    expect((await merge("html4", "<p>a</p>", "<p>b</p>", "<p>b</p>")).clean).toBe(true);
    expect(
      (
        await merge(
          "html5",
          "<!DOCTYPE html><p>a</p>",
          "<!DOCTYPE html><p>b</p>",
          "<!DOCTYPE html><p>b</p>",
        )
      ).clean,
    ).toBe(true);
  });

  it("refuses malformed XML, bad merge options and YAML", async () => {
    await expect(merge("xml", "<a>", "<a/>", "<a/>")).rejects.toBeInstanceOf(CanonError);
    await expect(merge("yaml", "a: 1\n", "a: 2\n", "a: 3\n")).rejects.toThrow(
      /yaml is not available in the wasm bundle/,
    );
    await expect(
      mergeOptions("json", "{}", "{}", "{}", {
        identityAttribute: 5 as unknown as string,
      }),
    ).rejects.toThrow(/identity_attribute must be a string or null/);
  });
});

describe("JSON Lines and YAML multi-document streams", () => {
  it("canonicalizes zero records", async () => {
    expect(await jsonlCanonicalForm("")).toBe("");
    const empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    expect(await jsonlCanonicalDigest("")).toBe(empty);
    expect(await jsonlCanonicalDigest("", { sorted: true })).toBe(empty);
    expect(await jsonlDigests("")).toEqual([]);
    expect(await jsonlEquivalent("", "")).toBe(true);
    expect(await jsonlEquivalent("", "", { sorted: true })).toBe(true);
  });

  it("matches single-record JSON canonical form and digest", async () => {
    for (const line of [
      '{"b":1,"a":2}',
      '[1, 2, {"z": null, "y": true}]',
      '"hello"',
      "123",
      "null",
      '  { "a" : 1 }  ',
    ]) {
      const form = await canonicalForm("json", line);
      const digest = await canonicalDigest("json", line);
      for (const input of [line, `${line}\n`]) {
        expect(await jsonlCanonicalDigest(input)).toBe(digest);
        expect(await jsonlCanonicalForm(input)).toBe(`${form}\n`);
      }
      expect(await jsonlDigests(line)).toEqual([digest]);
      expect(await jsonlCanonicalDigest(line, { sorted: true })).toBe(digest);
      expect(await jsonlEquivalent(line, `${line}\n`)).toBe(true);
    }
  });

  it("canonicalizes many records and digests the line-joined stream", async () => {
    const input = '{"b":1,"a":2}\n[3, 2]\n"x"\n';
    expect(await jsonlCanonicalForm(input)).toBe('{"a":2,"b":1}\n[3,2]\n"x"\n');
    expect(await jsonlCanonicalDigest(input)).toBe(
      "2100a5fed506dc7ed1a88b51b5c45f67041668e004ba0434f8c384f6227430af",
    );
    // A trailing newline does not change the canonical form or digest.
    const compact = '{"a":1}\n{"a":2}';
    expect(await jsonlCanonicalForm(compact)).toBe(await jsonlCanonicalForm(`${compact}\n`));
    expect(await jsonlCanonicalDigest(compact)).toBe(
      "35a4bed300476fba01ebdfc26d809fe0945ce1d3a67f242fa1ec327e727b8279",
    );
    expect(await jsonlCanonicalDigest("1\n2\n3")).toBe(
      "ad53e8806d17c82d38902738d1d47d96bddaade27513466322efa0f793149dd0",
    );
    expect(await jsonlDigests('{"b":1,"a":2}\n[3,2]\n')).toEqual([
      await canonicalDigest("json", '{"b":1,"a":2}'),
      await canonicalDigest("json", "[3,2]"),
    ]);
  });

  it("normalizes CRLF and keeps the canonical stream idempotent", async () => {
    const crlf = '{"a":1}\r\n{"a":2}\r\n';
    const lf = '{"a":1}\n{"a":2}\n';
    expect(await jsonlCanonicalForm(crlf)).toBe(lf);
    expect(await jsonlCanonicalDigest(crlf)).toBe(await jsonlCanonicalDigest(lf));
    expect(await jsonlEquivalent(crlf, lf)).toBe(true);
    expect(await jsonlCanonicalForm('{"a":1}\r\n{"a":2}\r')).toBe(lf);
    const input = '{"b":1,"a":2}\n[3, 2]\n"x"\n';
    const canonical = await jsonlCanonicalForm(input);
    expect(await jsonlCanonicalDigest(canonical)).toBe(await jsonlCanonicalDigest(input));
  });

  it("supports sorted-set mode", async () => {
    const orderA = "3\n1\n2\n";
    const orderB = "2\n3\n1\n";
    expect(await jsonlEquivalent(orderA, orderB)).toBe(false);
    expect(await jsonlCanonicalDigest(orderA)).not.toBe(await jsonlCanonicalDigest(orderB));
    expect(await jsonlCanonicalForm(orderA, { sorted: true })).toBe("1\n2\n3\n");
    expect(await jsonlCanonicalForm(orderB, { sorted: true })).toBe("1\n2\n3\n");
    expect(await jsonlCanonicalDigest(orderA, { sorted: true })).toBe(
      "ad53e8806d17c82d38902738d1d47d96bddaade27513466322efa0f793149dd0",
    );
    expect(await jsonlEquivalent(orderA, orderB, { sorted: true })).toBe(true);
    // Sorted-set mode is a multiset: duplicates are preserved.
    expect(await jsonlCanonicalForm("2\n1\n2\n", { sorted: true })).toBe("1\n2\n2\n");
    expect(await jsonlEquivalent("1\n2\n", "2\n2\n", { sorted: true })).toBe(false);
    // Sorted order is bytewise: `10` sorts before `2`; `"` (0x22) before `1` (0x31).
    expect(await jsonlCanonicalForm("2\n10\n", { sorted: true })).toBe("10\n2\n");
    expect(await jsonlCanonicalForm('1\n"b"\n', { sorted: true })).toBe('"b"\n1\n');
  });

  it("refuses malformed records with the line number", async () => {
    await expect(jsonlCanonicalForm('{"a":1}\n{oops\n')).rejects.toThrow(
      /JSON Lines parse error on line 2/,
    );
    await expect(jsonlCanonicalForm('{"a":1,"a":2}\n')).rejects.toThrow(/duplicate key "a"/);
    await expect(jsonlCanonicalForm("1\n   \n2\n")).rejects.toThrow(/line 2/);
    await expect(jsonlCanonicalForm("1\n\n")).rejects.toThrow(/line 2/);
    await expect(jsonlEquivalent("1\n", "nope\n")).rejects.toBeInstanceOf(CanonError);
  });

  it("exposes the YAML multi-document wrappers with the wasm YAML refusal", async () => {
    const refusal = /yaml is not available in the wasm bundle/;
    await expect(yamlMultidocCanonicalForm("a: 1\n---\nb: 2\n")).rejects.toThrow(refusal);
    await expect(yamlMultidocCanonicalDigest("a: 1\n")).rejects.toThrow(refusal);
    await expect(yamlMultidocDigests("a: 1\n")).rejects.toThrow(refusal);
    await expect(yamlMultidocEquivalent("a: 1\n", "a: 1\n")).rejects.toThrow(refusal);
  });
});

describe("JSON-LD 1.1", () => {
  const simple =
    '{"@context":{"ex":"http://example.org/"},"@id":"http://example.org/a","ex:name":"Alice"}';

  it("expands and canonicalizes to RDFC-1.0 canonical N-Quads", async () => {
    const expected = '<http://example.org/a> <http://example.org/name> "Alice" .\n';
    expect(await jsonldCanonicalRdf(simple)).toBe(expected);
    const digest = createHash("sha256").update(expected, "utf8").digest("hex");
    expect(await jsonldCanonicalDigest(simple)).toBe(digest);
    expect(await jsonldCanonicalDigest(simple)).toBe(
      "25004c257c0e7f52a66392c785deafc1d8e8826dfda0cc3796df1bce05b6cf00",
    );
    // The canonical N-Quads form is already RDFC-1.0 canonical (a fixed point).
    expect(await rdfcCanonicalize(expected)).toBe(expected);
  });

  it("pins integer, empty-list and @json literal canonical forms", async () => {
    const integer = '{"@context":{"chem":"http://example/chem#"},"chem:protons":12}';
    expect(await jsonldCanonicalRdf(integer)).toBe(
      '_:c14n0 <http://example/chem#protons> "12"^^<http://www.w3.org/2001/XMLSchema#integer> .\n',
    );
    expect(await jsonldCanonicalDigest(integer)).toBe(
      "9952c019ab9f0b3a4b4f6ee0b5a352d79c00511ca945131a8506b99d59f3ae05",
    );
    const emptyList =
      '{"@context":{"ex":"http://example.org/"},"@id":"http://example.org/a","ex:list":{"@list":[]}}';
    expect(await jsonldCanonicalRdf(emptyList)).toBe(
      '<http://example.org/a> <http://example.org/list> <http://www.w3.org/1999/02/22-rdf-syntax-ns#nil> .\n',
    );
    expect(await jsonldCanonicalDigest(emptyList)).toBe(
      "238b9023f43709a693c530cfafb16dc165b7c0ed9a0a86d64dc98e1d18b40db9",
    );
    // W3C JSON-LD 1.1 API Recommendation, Section 8.6 Example 22.
    const jsonLiteral =
      '{"@context":{"@version":1.1,"e":{"@id":"http://example.org/vocab#json","@type":"@json"}},"e":[56.0,{"d":true,"10":null,"1":[]}]}';
    expect(await jsonldCanonicalRdf(jsonLiteral)).toBe(
      '_:c14n0 <http://example.org/vocab#json> "[56,{\\"1\\":[],\\"10\\":null,\\"d\\":true}]"^^<http://www.w3.org/1999/02/22-rdf-syntax-ns#JSON> .\n',
    );
  });

  it("compares RDF datasets under blank-node relabeling and property order", async () => {
    const first =
      '{"@context":{"ex":"http://example.org/"},"ex:knows":[{"@id":"_:a"},{"@id":"_:b"}],"ex:owner":{"ex:name":"Alice"}}';
    const second =
      '{"@context":{"ex":"http://example.org/"},"ex:owner":{"ex:name":"Alice"},"ex:knows":[{"@id":"_:x"},{"@id":"_:y"}]}';
    expect(await jsonldCanonicalRdf(first)).toBe(await jsonldCanonicalRdf(second));
    expect(await jsonldEquivalent(first, second)).toBe(true);
    expect(
      await jsonldEquivalent(
        simple,
        '{"@context":{"ex":"http://example.org/"},"@id":"http://example.org/a","ex:name":"Bob"}',
      ),
    ).toBe(false);
  });

  it("refuses remote contexts, malformed input and invalid JSON-LD", async () => {
    await expect(
      jsonldCanonicalRdf(
        '{"@context":"https://example.org/ctx.jsonld","@id":"http://example.org/a","name":"Alice"}',
      ),
    ).rejects.toThrow(/remote context refused/);
    await expect(jsonldCanonicalRdf("{not json")).rejects.toBeInstanceOf(CanonError);
    await expect(jsonldCanonicalDigest("{not json")).rejects.toBeInstanceOf(CanonError);
    await expect(jsonldCanonicalRdf('{"a": 1, "a": 2}')).rejects.toThrow(/duplicate key "a"/);
    await expect(
      jsonldCanonicalRdf(
        '{"@context":{"ex":"http://example.org/"},"ex:bad":{"@value":"x","@id":"http://example.org/i"}}',
      ),
    ).rejects.toThrow(/JSON-LD error: invalid value object/);
    await expect(jsonldEquivalent("{not json", "{}")).rejects.toBeInstanceOf(CanonError);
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
    const toml = "b = 2\na = 1\n";
    for (const chunkSize of [1, 3, toml.length]) {
      expect(await streamDigest("toml", toml, chunkSize)).toBe(await canonicalDigest("toml", toml));
      expect(await streamCanonical("toml", toml, chunkSize)).toBe(await canonicalForm("toml", toml));
    }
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

describe("deterministic CBOR", () => {
  const fromHex = (hex: string): Uint8Array =>
    Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  const toHex = (bytes: Uint8Array): string =>
    Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const sha256Hex = (bytes: Uint8Array): string =>
    createHash("sha256").update(bytes).digest("hex");
  const canonicalHex = async (hex: string): Promise<string> =>
    toHex(await cborCanonicalForm(fromHex(hex)));

  // RFC 8949 Appendix A (Table 6), "Examples of Encoded CBOR Data
  // Items": already-deterministic encodings are fixed points.
  const appendixA = [
    "00", "01", "0a", "17", "1818", "1819", "1864", "1903e8", "1a000f4240",
    "1b000000e8d4a51000", "1bffffffffffffffff", "c249010000000000000000",
    "3bffffffffffffffff", "c349010000000000000000", "20", "29", "3863", "3903e7",
    "f90000", "f98000", "f93c00", "fb3ff199999999999a", "f93e00", "f97bff",
    "fa47c35000", "fa7f7fffff", "fb7e37e43c8800759c", "f90001", "f90400", "f9c400",
    "fbc010666666666666", "f97c00", "f97e00", "f9fc00", "f4", "f5", "f6", "f7", "f0",
    "f8ff", "c074323031332d30332d32315432303a30343a30305a", "c11a514b67b0",
    "c1fb41d452d9ec200000", "d74401020304", "d818456449455446",
    "d82076687474703a2f2f7777772e6578616d706c652e636f6d", "40", "4401020304",
    "60", "6161", "6449455446", "62225c", "62c3bc", "63e6b0b4", "64f0908591", "80",
    "83010203", "8301820203820405",
    "98190102030405060708090a0b0c0d0e0f101112131415161718181819", "a0", "a201020304",
    "a26161016162820203", "826161a161626163",
    "a56161614161626142616361436164614461656145",
  ];

  it("is a fixed point on RFC 8949 Appendix A deterministic vectors", async () => {
    for (const vector of appendixA) {
      const bytes = fromHex(vector);
      const canonical = await cborCanonicalForm(bytes);
      expect(canonical).toBeInstanceOf(Uint8Array);
      expect(toHex(canonical)).toBe(vector);
      // The canonical digest is the SHA-256 of the canonical bytes.
      expect(await cborCanonicalDigest(bytes)).toBe(sha256Hex(bytes));
      expect(await cborCanonicalDigest(bytes)).toMatch(/^[0-9a-f]{64}$/);
    }
    // The wasm face accepts a plain number[] as well as Uint8Array.
    expect(toHex(await cborCanonicalForm([0x83, 0x01, 0x02, 0x03]))).toBe("83010203");
  });

  it("normalizes non-preferred floats to the shortest form and NaNs to f97e00", async () => {
    const cases: [string, string][] = [
      ["fa7f800000", "f97c00"],
      ["fa7fc00000", "f97e00"],
      ["faff800000", "f9fc00"],
      ["fb7ff0000000000000", "f97c00"],
      ["fb7ff8000000000000", "f97e00"],
      ["fbfff0000000000000", "f9fc00"],
      ["fbfff8000000000000", "f97e00"],
      ["fa3f800000", "f93c00"],
      ["fb3ff0000000000000", "f93c00"],
      ["fb3ff199999999999a", "fb3ff199999999999a"],
      ["fb40f86a0000000000", "fa47c35000"],
      ["fa49742408", "fa49742408"],
    ];
    for (const [input, expected] of cases) {
      expect(await canonicalHex(input)).toBe(expected);
    }
    // Every NaN variant collapses to the canonical half-precision quiet NaN.
    const nans = [
      "f97e00",
      "f97e01",
      "f9fe00",
      "fa7fc00000",
      "faffc00001",
      "fb7ff8000000000000",
      "fbfff8000000000000",
    ];
    for (const nan of nans) {
      expect(await canonicalHex(nan)).toBe("f97e00");
    }
    for (const left of nans) {
      for (const right of nans) {
        expect(await cborEquivalent(fromHex(left), fromHex(right))).toBe(true);
      }
    }
  });

  it("normalizes indefinite-length input to definite lengths", async () => {
    const cases: [string, string][] = [
      ["5f42010243030405ff", "450102030405"],
      ["7f657374726561646d696e67ff", "6973747265616d696e67"],
      ["9fff", "80"],
      ["9f018202039f0405ffff", "8301820203820405"],
      ["9f01820203820405ff", "8301820203820405"],
      ["83018202039f0405ff", "8301820203820405"],
      ["83019f0203ff820405", "8301820203820405"],
      [
        "9f0102030405060708090a0b0c0d0e0f101112131415161718181819ff",
        "98190102030405060708090a0b0c0d0e0f101112131415161718181819",
      ],
      ["bf61610161629f0203ffff", "a26161016162820203"],
      ["826161bf61626163ff", "826161a161626163"],
      ["bf6346756ef563416d7421ff", "a263416d74216346756ef5"],
    ];
    for (const [input, expected] of cases) {
      expect(await canonicalHex(input)).toBe(expected);
      // The canonical output is itself deterministic (a fixed point).
      expect(await canonicalHex(expected)).toBe(expected);
    }
  });

  it("sorts map keys bytewise by their deterministic encodings (RFC 8949 4.2.1)", async () => {
    // Bytewise-lexicographic, not length-first: 100 (0x1864) sorts
    // before -1 (0x20) although -1 encodes shorter.
    expect(await canonicalHex("a22001186402")).toBe("a21864022001");
    // ±0.0 are distinct keys: +0.0 (f90000) sorts before -0.0 (f98000).
    expect(await canonicalHex("a2f9800002f9000001")).toBe("a2f9000001f9800002");
    // Text keys sort bytewise: "a" (6161) before "b" (6162).
    expect(await canonicalHex("a2616202616101")).toBe("a2616101616202");
    // The RFC 8949 Section 4.2.1 key-order example, given with reversed
    // entries: keys 0a, 1864, 20, 617a, 626161, 63e29883, 811864, 8120,
    // f4, f5, f6.
    expect(
      await canonicalHex("ab811864000a00f60063e29883002000186400f50062616100f400617a00812000"),
    ).toBe("ab0a001864002000617a006261610063e298830081186400812000f400f500f600");
  });

  it("treats ±0.0 as distinct and integers as a different type from floats", async () => {
    expect(await cborEquivalent(fromHex("f90000"), fromHex("f98000"))).toBe(false);
    const zeros = await cborDiff(fromHex("f90000"), fromHex("f98000"));
    expect(zeros.equivalent).toBe(false);
    expect(zeros.isEquivalent()).toBe(false);
    expect(zeros.differences).toEqual([
      {
        path: "",
        kind: "value_mismatch",
        message: "floating-point values differ",
        valueA: "0.0",
        valueB: "-0.0",
      },
    ]);
    // 1 vs 1.0: different CBOR data-model types, not merely different values.
    expect(await cborEquivalent(fromHex("01"), fromHex("f93c00"))).toBe(false);
    const types = await cborDiff(fromHex("01"), fromHex("f93c00"));
    expect(types.differences).toEqual([
      {
        path: "",
        kind: "type_mismatch",
        message: "type mismatch: unsigned integer vs floating-point number",
        valueA: "1",
        valueB: "1.0",
      },
    ]);
    // Malformed input is an error, not `false`.
    await expect(cborEquivalent(fromHex("ff"), fromHex("00"))).rejects.toBeInstanceOf(CanonError);
    await expect(cborDiff(fromHex("ff"), fromHex("00"))).rejects.toBeInstanceOf(CanonError);
  });

  it("compares by data model: key order, indefinite lengths and non-preferred forms are equivalent", async () => {
    const pairs: [string, string][] = [
      ["a2616101616202", "a2616202616101"],
      ["a2616101616202", "bf616101616202ff"],
      ["1864", "190064"],
      ["fa3f800000", "f93c00"],
      ["5f42010243030405ff", "450102030405"],
      ["7f657374726561646d696e67ff", "6973747265616d696e67"],
      ["c101", "c101"],
    ];
    for (const [left, right] of pairs) {
      expect(await cborEquivalent(fromHex(left), fromHex(right))).toBe(true);
      expect(await cborCanonicalDigest(fromHex(left))).toBe(
        await cborCanonicalDigest(fromHex(right)),
      );
      const result = await cborDiff(fromHex(left), fromHex(right));
      expect(result.equivalent).toBe(true);
      expect(result.isEquivalent()).toBe(true);
      expect(result.differences).toEqual([]);
    }
    // Array order, tag numbers, map values and types all matter.
    const differing: [string, string][] = [
      ["820102", "820201"],
      ["c100", "c200"],
      ["a2616101616202", "a2616101616203"],
      ["01", "f6"],
    ];
    for (const [left, right] of differing) {
      expect(await cborEquivalent(fromHex(left), fromHex(right))).toBe(false);
      expect((await cborDiff(fromHex(left), fromHex(right))).equivalent).toBe(false);
    }
  });

  it("reports structured data-model differences (cborDiff)", async () => {
    // First:  {"a": [1, 2], "b": 3}
    // Second: {"a": [1, 4, 5], "c": true}
    const result = await cborDiff(fromHex("a26161820102616203"), fromHex("a26161830104056163f5"));
    expect(result.equivalent).toBe(false);
    expect(result.isEquivalent()).toBe(false);
    expect(result.differences).toEqual([
      {
        path: "/a/1",
        kind: "value_mismatch",
        message: "unsigned integers differ",
        valueA: "2",
        valueB: "4",
      },
      {
        path: "/a/2",
        kind: "extra_node",
        message: "item present only in the second document",
        valueA: null,
        valueB: "5",
      },
      {
        path: "/b",
        kind: "missing_node",
        message: 'map key "b" present only in the first document',
        valueA: "3",
        valueB: null,
      },
      {
        path: "/c",
        kind: "extra_node",
        message: 'map key "c" present only in the second document',
        valueA: null,
        valueB: "true",
      },
    ]);

    // Text map keys are RFC 6901 escaped; non-text keys use diagnostic
    // notation; tags with different numbers mismatch.
    const escaped = await cborDiff(fromHex("a163612f6201"), fromHex("a163612f6202"));
    expect(escaped.differences[0].path).toBe("/a~1b");
    const intKey = await cborDiff(fromHex("a1016161"), fromHex("a1016162"));
    expect(intKey.differences[0].path).toBe("/1");
    const tags = await cborDiff(fromHex("c101"), fromHex("c201"));
    expect(tags.differences).toEqual([
      {
        path: "",
        kind: "value_mismatch",
        message: "tag numbers differ: 1 vs 2",
        valueA: "1(1)",
        valueB: "2(1)",
      },
    ]);
    // Identical tags recurse into the tagged item.
    const tagInner = await cborDiff(fromHex("c101"), fromHex("c102"));
    expect(tagInner.differences).toHaveLength(1);
    expect(tagInner.differences[0].kind).toBe("value_mismatch");
    expect(tagInner.differences[0].path).toBe("");
  });

  it("refuses malformed, duplicate-key, invalid-UTF-8 and over-limit CBOR with CanonError", async () => {
    // Malformed encodings (truncated arguments, reserved additional
    // information, indefinite-length forms in the wrong places, trailing
    // bytes, unterminated items).
    const malformed = [
      "", "18", "1901", "1c", "1f", "3f", "df", "436162", "6261", "8301", "a101",
      "c0", "fb3ff000", "f93c", "0000", "00ff", "bf6161ff", "5f", "9f", "ff",
      "7f61c361bcff",
    ];
    for (const input of malformed) {
      const call = cborCanonicalForm(fromHex(input));
      await expect(call).rejects.toBeInstanceOf(CanonError);
      await expect(call).rejects.toThrow(/CBOR parse error/);
    }
    await expect(cborCanonicalForm(fromHex("1c"))).rejects.toThrow(
      /reserved additional information 28 for integer/,
    );
    // Reserved simple values 24..=31.
    await expect(cborCanonicalForm(fromHex("f818"))).rejects.toThrow(/invalid simple value 24/);
    // Invalid UTF-8 in a text string.
    await expect(cborCanonicalForm(fromHex("6180"))).rejects.toThrow(/invalid UTF-8 in text string/);
    // Duplicate map keys — including a NaN key rewritten to the canonical
    // half-precision encoding from a double.
    await expect(cborCanonicalForm(fromHex("a201010102"))).rejects.toThrow(
      /CBOR duplicate map key/,
    );
    await expect(cborCanonicalForm(fromHex("a2f97e0001fa7fc0000002"))).rejects.toThrow(
      /CBOR duplicate map key: duplicate map key NaN/,
    );
    // Nesting beyond 128 levels (129 nested arrays around unsigned 0).
    const deep = new Uint8Array(130);
    deep.fill(0x81);
    deep[129] = 0x00;
    await expect(cborCanonicalForm(deep)).rejects.toThrow(
      /cbor_depth \(129\) exceeds limit \(128\)/,
    );
    // More than 1,000,000 data items (a 4-byte-length array of 1,000,001 zeros).
    const count = 1_000_001;
    const wide = new Uint8Array(5 + count);
    wide.set([0x9a, 0x00, 0x0f, 0x42, 0x41]);
    await expect(cborCanonicalForm(wide)).rejects.toThrow(
      /cbor_nodes \(1000001\) exceeds limit \(1000000\)/,
    );
  });
});

describe("RDFC-1.0", () => {
  const sha256Hex = (text: string): string =>
    createHash("sha256").update(text, "utf8").digest("hex");

  // W3C RDF Dataset Canonicalization 1.0 Recommendation, Section 4.4.2
  // Example 2 ("Unique hashes"): e0 is issued c14n0 and e1 c14n1.
  it("canonicalizes the spec unique-hashes example", async () => {
    const input = [
      "<http://example.com/#p> <http://example.com/#q> _:e0 .",
      "<http://example.com/#p> <http://example.com/#r> _:e1 .",
      "_:e0 <http://example.com/#s> <http://example.com/#u> .",
      "_:e1 <http://example.com/#t> <http://example.com/#u> .",
    ].join("\n") + "\n";
    const expected = [
      "<http://example.com/#p> <http://example.com/#q> _:c14n0 .",
      "<http://example.com/#p> <http://example.com/#r> _:c14n1 .",
      "_:c14n0 <http://example.com/#s> <http://example.com/#u> .",
      "_:c14n1 <http://example.com/#t> <http://example.com/#u> .",
    ].join("\n") + "\n";
    expect(await rdfcCanonicalize(input)).toBe(expected);
    expect(await rdfcCanonicalize(expected)).toBe(expected);
    expect(await rdfcCanonicalDigest(input)).toBe(sha256Hex(expected));
    expect(await rdfcEquivalent(input, expected)).toBe(true);
    const result = await rdfcDiff(input, expected);
    expect(result.equivalent).toBe(true);
    expect(result.isEquivalent()).toBe(true);
    expect(result.differences).toEqual([]);
  });

  // W3C RDF Dataset Canonicalization 1.0 Recommendation, Section 4.4.2
  // Example 3 ("Shared hashes"): e2 -> c14n0, e3 -> c14n1 (unique
  // hashes), then e1 -> c14n2 and e0 -> c14n3 by N-degree hash.
  it("canonicalizes the spec shared-hashes (N-degree) example", async () => {
    const input = [
      "<http://example.com/#p> <http://example.com/#q> _:e0 .",
      "<http://example.com/#p> <http://example.com/#q> _:e1 .",
      "_:e0 <http://example.com/#p> _:e2 .",
      "_:e1 <http://example.com/#p> _:e3 .",
      "_:e2 <http://example.com/#r> _:e3 .",
    ].join("\n") + "\n";
    const expected = [
      "<http://example.com/#p> <http://example.com/#q> _:c14n2 .",
      "<http://example.com/#p> <http://example.com/#q> _:c14n3 .",
      "_:c14n0 <http://example.com/#r> _:c14n1 .",
      "_:c14n2 <http://example.com/#p> _:c14n1 .",
      "_:c14n3 <http://example.com/#p> _:c14n0 .",
    ].join("\n") + "\n";
    expect(await rdfcCanonicalize(input)).toBe(expected);
    expect(await rdfcCanonicalDigest(input)).toBe(sha256Hex(expected));
    expect(await rdfcEquivalent(input, expected)).toBe(true);
  });

  it("canonicalizes the spec double-circle example", async () => {
    const input = [
      "_:e0 <http://example.org/vocab#next> _:e1 .",
      "_:e0 <http://example.org/vocab#prev> _:e1 .",
      "_:e1 <http://example.org/vocab#next> _:e0 .",
      "_:e1 <http://example.org/vocab#prev> _:e0 .",
    ].join("\n") + "\n";
    const expected = [
      "_:c14n0 <http://example.org/vocab#next> _:c14n1 .",
      "_:c14n0 <http://example.org/vocab#prev> _:c14n1 .",
      "_:c14n1 <http://example.org/vocab#next> _:c14n0 .",
      "_:c14n1 <http://example.org/vocab#prev> _:c14n0 .",
    ].join("\n") + "\n";
    expect(await rdfcCanonicalize(input)).toBe(expected);
    expect(await rdfcCanonicalDigest(input)).toBe(sha256Hex(expected));
  });

  it("canonicalizes W3C RDFC-1.0 test-suite vectors", async () => {
    const cases: [string, string][] = [
      // test001: empty input.
      ["", ""],
      // test002: a single IRI triple.
      [
        "<http://example.org/test#example1> <http://example.org/vocab#p> <http://example.org/test#example2> .\n",
        "<http://example.org/test#example1> <http://example.org/vocab#p> <http://example.org/test#example2> .\n",
      ],
      // test003: a single blank node becomes c14n0.
      [
        "_:e0 <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n",
        "_:c14n0 <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n",
      ],
      // test006: statements sort into code point order.
      [
        "<http://example.org/test#example> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n" +
          "<http://example.org/test#example> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Bar> .\n",
        "<http://example.org/test#example> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Bar> .\n" +
          "<http://example.org/test#example> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n",
      ],
      // test020: blank node diamond (e2 has two incoming edges).
      [
        "<http://example.org/vocab#test> <http://example.org/vocab#A> _:e0 .\n" +
          "<http://example.org/vocab#test> <http://example.org/vocab#B> _:e1 .\n" +
          "_:e0 <http://example.org/vocab#next> _:e2 .\n" +
          "_:e1 <http://example.org/vocab#next> _:e2 .\n",
        "<http://example.org/vocab#test> <http://example.org/vocab#A> _:c14n2 .\n" +
          "<http://example.org/vocab#test> <http://example.org/vocab#B> _:c14n0 .\n" +
          "_:c14n0 <http://example.org/vocab#next> _:c14n1 .\n" +
          "_:c14n2 <http://example.org/vocab#next> _:c14n1 .\n",
      ],
      // test076: duplicate quads collapse to one statement.
      [
        "<https://www.example.org/s> <https://www.example.org/p> <https://www.example.org/o> .\n" +
          "<https://www.example.org/s> <https://www.example.org/p> <https://www.example.org/o> .\n",
        "<https://www.example.org/s> <https://www.example.org/p> <https://www.example.org/o> .\n",
      ],
    ];
    for (const [input, expected] of cases) {
      expect(await rdfcCanonicalize(input)).toBe(expected);
      expect(await rdfcCanonicalize(expected)).toBe(expected);
      expect(await rdfcCanonicalDigest(input)).toBe(sha256Hex(expected));
      expect(await rdfcEquivalent(input, expected)).toBe(true);
      expect((await rdfcDiff(input, expected)).differences).toEqual([]);
    }
    // Empty input hashes to the SHA-256 of the empty byte string.
    expect(await rdfcCanonicalDigest("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(await rdfcEquivalent("", "# nothing here\n")).toBe(true);
  });

  it("canonicalizes literals, IRIs and whitespace per Canonical N-Quads", async () => {
    // Literal escaping to ECHAR / uppercase UCHAR, xsd:string datatype
    // omission and language tags (Appendix A).
    expect(
      await rdfcCanonicalize(
        "<urn:s> <urn:p> \"plain\" .\n" +
          "<urn:s> <urn:p> \"plain2\"^^<http://www.w3.org/2001/XMLSchema#string> .\n" +
          "<urn:s> <urn:p> \"tagged\"@en .\n" +
          "<urn:s> <urn:p> \"\\u0000\\u0007\\b\\t\\n\\u000B\\f\\r\\u000E\\u001F\\u007f\" .\n",
      ),
    ).toBe(
      "<urn:s> <urn:p> \"\\u0000\\u0007\\b\\t\\n\\u000B\\f\\r\\u000E\\u001F\\u007F\" .\n" +
        "<urn:s> <urn:p> \"plain\" .\n" +
        "<urn:s> <urn:p> \"plain2\" .\n" +
        "<urn:s> <urn:p> \"tagged\"@en .\n",
    );
    // IRI escaping: characters outside the IRIREF production use
    // uppercase UCHAR; allowed characters stay native.
    expect(
      await rdfcCanonicalize(
        "<urn:ex:a\\u0020b> <urn:p> <urn:ex:\\u0065> .\n" +
          "<urn:ex:\\u003c> <urn:p> <urn:ex:\u00e9> .\n",
      ),
    ).toBe(
      "<urn:ex:\\u003C> <urn:p> <urn:ex:\u00e9> .\n" +
        "<urn:ex:a\\u0020b> <urn:p> <urn:ex:e> .\n",
    );
    // Whitespace between tokens normalizes; comments, blank lines and
    // CRLF are ignored.
    expect(
      await rdfcCanonicalize("# leading comment\r\n<urn:s> <urn:p> <urn:o> . # trailing\r\n\r\n# end"),
    ).toBe("<urn:s> <urn:p> <urn:o> .\n");
    expect(
      await rdfcCanonicalize("<urn:s> <urn:p> \"x\" @en .\n<urn:s> <urn:p> \"y\" ^^ <urn:dt> .\n"),
    ).toBe("<urn:s> <urn:p> \"x\"@en .\n<urn:s> <urn:p> \"y\"^^<urn:dt> .\n");
    // A blank node used as subject, object and graph label is one node.
    expect(await rdfcCanonicalize("_:g <urn:p> <urn:o> _:g .\n")).toBe(
      "_:c14n0 <urn:p> <urn:o> _:c14n0 .\n",
    );
    // Lexical forms are preserved and rdf:langString without a language
    // keeps its datatype IRI.
    expect(
      await rdfcCanonicalize(
        "<urn:s> <urn:p> \"1\"^^<urn:int> .\n<urn:s> <urn:p> \"01\"^^<urn:int> .\n",
      ),
    ).toBe("<urn:s> <urn:p> \"01\"^^<urn:int> .\n<urn:s> <urn:p> \"1\"^^<urn:int> .\n");
    expect(
      await rdfcCanonicalize(
        "<urn:s> <urn:p> \"x\"^^<http://www.w3.org/1999/02/22-rdf-syntax-ns#langString> .\n",
      ),
    ).toBe(
      "<urn:s> <urn:p> \"x\"^^<http://www.w3.org/1999/02/22-rdf-syntax-ns#langString> .\n",
    );
  });

  it("treats isomorphic datasets (blank node relabeling) as equivalent", async () => {
    const first =
      "<http://example.com/#p> <http://example.com/#q> _:e0 .\n" +
      "<http://example.com/#p> <http://example.com/#r> _:e1 .\n" +
      "_:e0 <http://example.com/#s> <http://example.com/#u> .\n" +
      "_:e1 <http://example.com/#t> <http://example.com/#u> .\n";
    const renamed =
      "_:zz1 <http://example.com/#s> <http://example.com/#u> .\n" +
      "_:zz2 <http://example.com/#t> <http://example.com/#u> .\n" +
      "<http://example.com/#p> <http://example.com/#r> _:zz2 .\n" +
      "<http://example.com/#p> <http://example.com/#q> _:zz1 .\n";
    expect(await rdfcEquivalent(first, renamed)).toBe(true);
    expect(await rdfcCanonicalize(first)).toBe(await rdfcCanonicalize(renamed));
    const result = await rdfcDiff(first, renamed);
    expect(result.equivalent).toBe(true);
    expect(result.isEquivalent()).toBe(true);
    expect(result.differences).toEqual([]);
    // A second, structurally different blank node is not equivalent.
    expect(
      await rdfcEquivalent("_:a <urn:p> <urn:o> .\n", "_:a <urn:p> <urn:o> .\n_:b <urn:p> <urn:o> .\n"),
    ).toBe(false);
  });

  it("reports statement-level differences grouped by graph (rdfcDiff)", async () => {
    // Differing literals: one statement missing from the second dataset,
    // one extra.
    const literals = await rdfcDiff(
      "<urn:s> <urn:p> \"a\" .\n",
      "<urn:s> <urn:p> \"b\" .\n",
    );
    expect(literals.equivalent).toBe(false);
    expect(literals.isEquivalent()).toBe(false);
    expect(literals.differences).toEqual([
      {
        graph: "",
        kind: "missing_quad",
        message: "quad present only in the first dataset",
        statement: "<urn:s> <urn:p> \"a\" .",
      },
      {
        graph: "",
        kind: "extra_quad",
        message: "quad present only in the second dataset",
        statement: "<urn:s> <urn:p> \"b\" .",
      },
    ]);
    // Differences sort by graph (default graph "" first, then <urn:g>),
    // then statement in code point order.
    const grouped = await rdfcDiff(
      "<urn:s> <urn:p> <urn:o> <urn:g> .\n<urn:s> <urn:p> <urn:o2> .\n",
      "<urn:s> <urn:p> <urn:o1> .\n<urn:s> <urn:p> <urn:o3> <urn:g> .\n",
    );
    expect(grouped.differences).toEqual([
      {
        graph: "",
        kind: "extra_quad",
        message: "quad present only in the second dataset",
        statement: "<urn:s> <urn:p> <urn:o1> .",
      },
      {
        graph: "",
        kind: "missing_quad",
        message: "quad present only in the first dataset",
        statement: "<urn:s> <urn:p> <urn:o2> .",
      },
      {
        graph: "<urn:g>",
        kind: "extra_quad",
        message: "quad present only in the second dataset",
        statement: "<urn:s> <urn:p> <urn:o3> <urn:g> .",
      },
      {
        graph: "<urn:g>",
        kind: "missing_quad",
        message: "quad present only in the first dataset",
        statement: "<urn:s> <urn:p> <urn:o> <urn:g> .",
      },
    ]);
    // Empty documents compare equivalent with no differences.
    expect(await rdfcDiff("", "")).toEqual({
      equivalent: true,
      differences: [],
      isEquivalent: expect.any(Function),
    });
  });

  it("refuses malformed N-Quads with positioned CanonError messages", async () => {
    const cases: [string, string][] = [
      ["<urn:s> <urn:p> <urn:o>", "expected '.' terminator"],
      ["<urn:s> <urn:p> <urn:o> . extra", "unexpected content"],
      ["\"lit\" <urn:p> <urn:o> .", "literal is not allowed as subject"],
      ["<urn:s> _:p <urn:o> .", "IRI predicate"],
      ["<urn:s> <urn:p> <urn:o> \"x\" .", "graph label"],
      ["<urn:s> <urn:p> \"unterminated .", "unterminated string literal"],
      ["<urn:s> <urn:p> \"bad\\q\" .", "invalid escape"],
      ["<urn:s> <urn:p> \"\\uD800\" .", "not a Unicode scalar value"],
      ["<urn:s> <urn:p> \"\\u12\" .", "invalid hex digit"],
      ["<urn:s> <urn:p> <relative> .", "invalid IRI"],
      ["<urn:s> <urn:p> <> .", "invalid IRI"],
      ["<urn:s> <urn:p> <http://a b> .", "invalid character"],
      ["<urn:s> <urn:p> <urn:o", "unterminated IRI"],
      ["_: <urn:p> <urn:o> .", "blank node label"],
      ["<urn:s> <urn:p> \"x\"@ .", "invalid language tag"],
      ["<urn:s> <urn:p> \"x\"@en- .", "empty subtag"],
      ["<urn:s> <urn:p> \"x\"@en^^<urn:dt> .", "unexpected character"],
      ["<urn:s> <urn:p> \"x\"^^ .", "expected an IRI"],
      ["<urn:s>", "expected predicate"],
      ["<urn:s> <urn:p> <urn:o> <urn:g>", "expected '.' terminator"],
      ["_:a.. <urn:p> <urn:o> .", "unexpected character"],
    ];
    for (const [input, needle] of cases) {
      const call = rdfcCanonicalize(input);
      await expect(call).rejects.toBeInstanceOf(CanonError);
      await expect(call).rejects.toThrow(/N-Quads parse error/);
      await expect(call).rejects.toThrow(`line 1, column`);
      await expect(rdfcCanonicalize(input)).rejects.toThrow(needle);
    }
    // Parse errors carry the line and column of the offending token.
    await expect(
      rdfcCanonicalize("<urn:s> <urn:p> <urn:o> .\n<urn:s> <urn:p> <urn:o> .\nbroken line\n"),
    ).rejects.toThrow("line 3, column 1");
    // Every RDFC surface refuses malformed input.
    await expect(rdfcCanonicalDigest("broken")).rejects.toBeInstanceOf(CanonError);
    await expect(rdfcEquivalent("broken", "")).rejects.toBeInstanceOf(CanonError);
    await expect(rdfcDiff("", "broken")).rejects.toBeInstanceOf(CanonError);
  });

  it("refuses the poison-clique dataset when the Hash N-Degree Quads budget is exhausted", async () => {
    // W3C RDFC-1.0 test074 (NegativeEvalTest, "poison - Clique Graph"): a
    // 10-node clique whose N-degree hashing exceeds the default work
    // budget (the cube of the blank nodes sharing a first-degree hash).
    const lines: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      for (let j = 0; j < 10; j += 1) {
        lines.push(`_:e${i} <http:/example.com/p> _:e${j} .`);
      }
    }
    const call = rdfcCanonicalize(lines.join("\n") + "\n");
    await expect(call).rejects.toBeInstanceOf(CanonError);
    await expect(call).rejects.toThrow(/RDFC-1\.0 error: maximum Hash N-Degree Quads iterations exceeded/);
  });
});
