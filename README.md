# canon-ts

The TypeScript runtime of [canon](https://github.com/moxml/canon) — canonical
forms, canonical SHA-256 digests and canonical-equivalence comparison with
structured differences for XML, JSON and HTML, over the
[canon-rs](https://github.com/moxml/canon-rs) wasm bundle.

The runtime is a typed binding over the wasm-bindgen face of canon-rs (the
one Rust implementation of the contract, itself pinned byte for byte
against the Ruby `canon` gem): the same canonical bytes, digests and
equivalence answers as every other canon runtime — not a TypeScript-specific
dialect. The leptris XML/HTML engine is compiled into the bundle; the wasm
file ships in the npm tarball, so there is nothing else to install.

One repository per runtime: [canon](https://github.com/moxml/canon) (Ruby),
[canon-rs](https://github.com/moxml/canon-rs) (Rust), [canon-py](https://github.com/moxml/canon-py)
(Python) and **canon-ts** (TypeScript and WASM).

## Install

```
npm install canon-ts
```

Node 18+ (ESM), or any browser bundler that can resolve a `.wasm` asset.

## Use

```ts
import {
  canonicalForm, canonicalBytes, canonicalDigest,
  rubyCanonicalForm, rubyCanonicalDigest, jcsCanonicalize,
  equivalent, diff, semanticDiff, semanticDiffOptions, semanticEquivalent,
  patchGenerate, patchApply,
  mergePatch, mergeGenerate, merge,
  createDigestStream, createCanonicalStream, CanonError,
} from "canon-ts";

// Canonical forms
await canonicalForm("xml", '<r b="2" a="1"/>');                     // <r a="1" b="2"></r>
await canonicalForm("xml", "<r><!-- c --><a/></r>", { withComments: true });
                                                                    // <r><!-- c --><a></a></r>
await canonicalForm("json", '{ "b": 2, "a": 1 }');                  // {"a":1,"b":2}   (RFC 8785 JCS)
await canonicalForm("html", "<p>hi</p>");
                                      // <html><head></head><body><p>hi</p></body></html>

// Digests: lowercase SHA-256 hex of the canonical form
await canonicalDigest("xml", "<root/>");
await canonicalBytes("xml", "<r/>");                                // Uint8Array

// Ruby Canon.format / Canon.digest parity (JSON differs: Ruby's sorted
// pretty formatter, not JCS)
await rubyCanonicalForm("json", '{"b": 2, "a": 1}');                // {\n  "a": 1,\n  "b": 2\n}
await rubyCanonicalDigest("json", '{"b": 2, "a": 1}');

// RFC 8785 alone
await jcsCanonicalize('{ "a": 1 }');                                // {"a":1}

// Equivalence and structured differences
await equivalent("xml", "<r><a/></r>", "<r><a></a></r>");           // true
await equivalent("json", '{"a":1,"b":2}', '{"b":2,"a":1}', { profile: "strict" }); // false

const result = await diff("json", '{"outer":{"inner":1}}', '{"outer":{"inner":2}}');
result.equivalent;                 // false
result.isEquivalent();             // false
result.summary;                    // "Not equivalent: primitives differ: 1 vs 2 at outer.inner"
for (const d of result.differences) {
  console.log(d.path, d.code, d.valueA, d.valueB);   // outer.inner unequal_primitives 1 2
}
result.normativeDifferences();     // the differences that affect equivalence
result.informativeDifferences();   // tracked, but excluded from equivalence

// Semantic tree diff: operations, differences, node matches and statistics
const semantic = await semanticDiff(
  "xml",
  "<root><child>old</child></root>",
  "<root><child>new</child></root>",
);
semantic.algorithm;                // "semantic"
semantic.equivalent;               // false
semantic.operations[0].type;       // "update"
semantic.operations[0].changes;    // { value: { old: "old", new: "new" } }
semantic.statistics.totalMatches;  // 3
semantic.matches[0];               // { a: "/root", b: "/root", aLabel: "root", bLabel: "root" }

// Opt-in keyed matching, hash-identity moves and content-based renames
const moved = await semanticDiffOptions(
  "xml",
  '<root><item id="a">one</item><item id="b">two</item><item id="c">three</item></root>',
  '<root><item id="c">three</item><item id="a">one</item><item id="b">two</item></root>',
  { matchBy: "id" },
);
moved.operations[0].type;          // "move"
moved.operations[0].oldPath;       // "/root/item[3]"
moved.operations[0].newPath;       // "/root/item[1]"
await semanticEquivalent("xml", "<root><a>1</a></root>", "<root><a>1</a></root>"); // true

// Patches: RFC 6902 for JSON/YAML, RFC 5261 for XML, RFC 7396 merge patches
const patch = await patchGenerate("json", '{"a":1,"b":2}', '{"a":1,"b":3}');
                                                                    // [{"op":"replace","path":"/b","value":3}]
await patchApply("json", '{"a":1,"b":2}', patch);                   // {\n  "a": 1,\n  "b": 3\n}
const xmlDiff = await patchGenerate("xml", "<doc><a>1</a></doc>", "<doc><a>2</a></doc>");
                                                                    // <diff>\n  <replace sel="doc/a/text()[1]">2</replace>\n</diff>
await patchApply("xml", "<doc><a>1</a></doc>", xmlDiff);            // <doc><a>2</a></doc>
const mergeP = await mergeGenerate("json", '{"a":1,"b":2}', '{"a":1,"c":3}');
                                                                    // {"a":1,"b":null,"c":3}
await mergePatch("json", '{"a":1,"b":2}', mergeP);                  // {\n  "a": 1,\n  "c": 3\n}

// Structural three-way merge: merged canonical text, clean flag, conflicts
const m = await merge("json", '{"a":1}', '{"a":2}', '{"a":3}');
m.merged;                          // {"a":2}   (ours wins on conflict)
m.clean;                           // false
m.conflicts;                       // [{ path: "/a", reason: "value", base: 1, ours: 2, theirs: 3 }]

// Streaming: hash or canonicalize a document chunk by chunk without
// holding it whole
const digest = await createDigestStream("xml");
digest.update(new TextEncoder().encode('<r b="2" '));
digest.update(new TextEncoder().encode('a="1"/>'));
digest.finish();                   // c26e858d13007de4510422bd23a80bd7fd6bababd661a242586896ab2fae7023

const writer = await createCanonicalStream("xml");
const chunks = [
  writer.update(new TextEncoder().encode('<r b="2" ')),
  writer.update(new TextEncoder().encode('a="1"/>')),
  writer.finish(),
];
// the chunks concatenated decode to <r a="1" b="2"></r> — byte-identical
// to canonicalForm("xml", '<r b="2" a="1"/>')
const writerWithComments = await createCanonicalStream("xml", { withComments: true });

// Refusals are CanonError (extends Error) carrying the contract's message
try { await jcsCanonicalize('{"a":1,"a":2}'); } catch (e) { e instanceof CanonError; }
```

## Surface

- `canonicalForm(format, content, { withComments })` — Inclusive C14N 1.1
  for XML (comments dropped unless `withComments`), RFC 8785 JCS for JSON,
  the HTML canonical form. `format` is `"xml"`, `"json"`, `"html"`, `"html4"`,
  `"html5"` (`"string"` is comparison-only and refused here).
- `canonicalBytes(format, content)` — `Uint8Array`.
- `canonicalDigest(format, content)` — lowercase SHA-256 hex of the canonical
  form.
- `createDigestStream(format)` — `DigestStream`: feed the document in
  `Uint8Array` chunks with `update(chunk)` and call `finish()` for the
  lowercase SHA-256 hex digest of the canonical form —
  `canonicalDigest(format, whole)` for the concatenated input, computed
  without holding the document. The stream is a chunk-fed state machine
  (`finish` consumes it: calling `update` or `finish` afterwards throws a
  `CanonError`); `update` and `finish` run synchronously once the wasm
  module is initialized (the factory awaits `init`).
- `createCanonicalStream(format, { withComments })` — `CanonicalStream`:
  feed the document in `Uint8Array` chunks with `update(chunk)` — it
  returns the canonical bytes that chunk completed (possibly empty) — and
  call `finish()` for the trailing bytes; the concatenation is
  byte-identical to `canonicalForm(format, whole)`. `withComments` keeps
  XML comments, as in `canonicalForm`.
- `rubyCanonicalForm(format, content)` / `rubyCanonicalDigest(format, content)`
  — exact `Canon.format` / `Canon.digest` parity (JSON: Ruby's sorted pretty
  formatter).
- `jcsCanonicalize(content)` — RFC 8785 alone; refuses duplicate keys, lone
  surrogates, integers beyond 2^53 and non-finite numbers.
- `equivalent(format, first, second, { profile })` — canonical equivalence
  under a profile: `default`, `strict`, `rendered` (XML/HTML only),
  `spec_friendly`, `content_only`, `html4` / `html5` (HTML only).
- `diff(format, first, second, { profile })` — `ComparisonResult`:
  `format`, `profile`, `profileDefinition`, `equivalent`, `summary`,
  `differences`, `isEquivalent()`, `normativeDifferences()`,
  `informativeDifferences()`.
- `semanticDiff(format, first, second, { profile, ... })` — the semantic
  tree diff (the Ruby Canon semantic algorithm) as a `SemanticDiffResult`:
  `format`, `algorithm` (`"semantic"`), `profile`, `profileDefinition`,
  `equivalent`, `summary`, `differences`, `operations`, `statistics`,
  `matches`, `matcher`, `isEquivalent()`, `normativeDifferences()`,
  `informativeDifferences()`. Options beyond `profile` route through
  `semanticDiffOptions`; `format` supports `xml`, `json` and
  `html`/`html4`/`html5`.
- `semanticDiffOptions(format, first, second, options)` — the semantic
  tree diff with the full typed options object: `profile`,
  `similarityThreshold`, `hashMatching`, `similarityMatching`,
  `propagation`, `matchBy` (an XML/HTML attribute name such as `"id"` or
  `"@id"`, or a JSON/YAML field path such as `"metadata.name"`),
  `renameDetection`, `renameThreshold`, `moveMatching`, `maxNodeCount`
  and `match` (`comments`, `attributeOrder`, `attributeValues`,
  `textContent`, `elementPosition` for XML/HTML).
- `semanticEquivalent(format, first, second, { profile })` — true when
  `first` and `second` are semantically equivalent under the profile.
- `SemanticDiffResult` — `operations` (`SemanticOperation`: `type` —
  `insert`, `delete`, `update`, `move`, `merge`, `split`, `upgrade` or
  `downgrade` — with the node/content/position/change fields of that
  type: `node`, `parent`, `position`, `content`, `node1`, `node2`,
  `changes`, `oldContent`, `newContent`, `oldPath`, `newPath`,
  `oldPosition`, `newPosition`, ...), `differences`
  (`SemanticDifference`: `path`, `dimension`, `reason`, `normative`,
  `serializedBefore`, `serializedAfter`, `attributesBefore`,
  `attributesAfter`), `matches` (`a`, `b`, `aLabel`, `bLabel`),
  `statistics` (the Ruby `tree_diff_statistics` keys) and `matcher`
  (canon-rs's extra phase counters: `keyedMatches`, `lcsMatches`,
  `moveMatches`, `renameMatches`).
- `patchGenerate(format, from, to)` — the patch document text taking
  `from` to `to`: RFC 6902 JSON Patch operations as compact JSON text for
  JSON and YAML, an RFC 5261 `<diff>` XML document for XML.
- `patchApply(format, document, patch)` — apply a patch document
  (`patch` is the patch document text: RFC 6902 operations JSON for
  JSON/YAML, an RFC 5261 `<diff>` document for XML) and return the
  patched document in the format's canonical form.
- `mergePatch(format, target, patch)` — apply an RFC 7396 JSON Merge
  Patch (`patch` as JSON text) to `target` and return the patched
  document in canonical form.
- `mergeGenerate(format, from, to)` — the RFC 7396 merge patch taking
  `from` to `to`, as compact JSON text; a target carrying a null member
  is unrepresentable and refuses with `CanonError`.
- `merge(format, base, ours, theirs)` — structural three-way merge
  returning `MergeResult`: `merged` (merged document in canonical form,
  `ours` wins on a conflict), `clean`, and `conflicts` (`MergeConflict`:
  `path`, `reason` — `"value"`, `"add_add"`, `"modify_delete"` or
  `"sequence_overlap"` — `base`, `ours`, `theirs`, `null` when absent).
- `Difference` — `path`, `dimension`, `code` (Ruby Canon's snake_case diff
  codes), `reason`, `valueA`, `valueB`, `normative`.
- `CanonError` — every refusal (malformed input, unsupported format,
  unknown or rejected profile) is a `CanonError`.
- `init(bytes?)` — optional explicit initialization; every function awaits
  it automatically (Node reads the vendored wasm file; browsers let the
  bundler resolve the URL). `version()` returns the canon-rs version the
  bundle was built from.

**YAML is refused in the wasm bundle**: the yeptris YAML engine has no
freestanding wasm build (its browser build needs Emscripten's libc, which
collides with leptris's wasm libc shim in one module), so every YAML
surface — canonical forms, digests, streams, comparison, structured
diffs, semantic diffs, patches and merges — throws `CanonError:
Unsupported format: yaml is not available in the wasm bundle …`. XML,
HTML and JSON are complete.

## Conformance

`test/canon.test.ts` drives the canon-rs corpus's canonicalization,
comparison and digest sections through the bundle — XML C14N vectors
(with and without comments), JSON JCS vectors and refusals, Ruby's JSON
formatter vectors, digest stability pins, equivalence across every
profile, structured diffs, the HTML canonical forms and equivalence
rows, and the pinned YAML refusals — plus unit tests for the
`patchGenerate`, `patchApply`, `mergePatch`, `mergeGenerate` and `merge`
wrappers (round trips, the structural merge result shape, error paths)
and for the streaming `createDigestStream` / `createCanonicalStream`
state machines (chunked parity with `canonicalDigest` / `canonicalForm`,
`withComments`, multi-byte UTF-8 across chunk boundaries, use-after-finish
and malformed-input refusals), plus semantic diff unit tests (operations,
differences, matches, statistics, keyed `matchBy`, hash-identity moves,
rename detection, `semanticEquivalent`, option overrides, node limits and
YAML/format/profile refusals). `test/identity.test.mjs` is the
cross-runtime identity gate: it pins the TypeScript side of the corpus's
`digests`, `patch`, `streaming_digests` and `semantic_diff` sections
(every RFC 6902 generation and application row, RFC 5261 XML diff row and
RFC 7396 merge patch row, every streaming digest row at whole-document,
byte-by-byte and irregular chunk boundaries, and every semantic diff
row's operations, differences, matches, statistics and equivalence) to
the same answers the Ruby gem and the Rust crate assert. The corpus is
fetched at the canon-rs release pin
(`scripts/fetch-wasm.sh`), which is also the release whose
`canon-wasm-<version>.tgz` bundle is vendored.

## Development

```bash
bash scripts/fetch-wasm.sh     # downloads the pinned wasm bundle + corpus
npm install
npm run typecheck
npm test
npm run build
```

The bundle is built in [moxml/canon-rs](https://github.com/moxml/canon-rs)
(`wasm-pack build --target web --out-dir pkg -- --features wasm`, attached
to every GitHub release as `canon-wasm-<version>.tgz`). Before the pinned
release exists, point `CANON_WASM_URL` and `CANON_WASM_SHA256` at a local
bundle to test.

## Release

`publish.yml` publishes to npm through Trusted Publishing on a GitHub
release (the package must exist on npmjs with the trusted publisher bound
to this repository + workflow; the first publish is manual). Bump
`package.json` and the `scripts/fetch-wasm.sh` pin together.
