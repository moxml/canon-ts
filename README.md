# @moxml/canon

The npm package for the canon-ts repository — the TypeScript runtime of [canon](https://github.com/moxml/canon) — canonical
forms, canonical SHA-256 digests and canonical-equivalence comparison with
structured differences for XML, JSON, HTML and TOML, over the
[canon-rs](https://github.com/moxml/canon-rs) wasm bundle.

The runtime is a typed binding over the wasm-bindgen face of canon-rs (the
one Rust implementation of the contract, itself pinned byte for byte
against the Ruby `canon` gem): the same canonical bytes, digests and
equivalence answers as every other canon runtime — not a TypeScript-specific
dialect. The leptris XML/HTML engine is compiled into the bundle; the wasm
file ships in the npm tarball, so there is nothing else to install.

One repository per runtime: [canon](https://github.com/moxml/canon) (Ruby),
[canon-rs](https://github.com/moxml/canon-rs) (Rust), [canon-py](https://github.com/moxml/canon-py)
(Python) and **canon-ts** (TypeScript and WASM, published as `@moxml/canon`).

## Install

```
npm install @moxml/canon
```

Node 18+ (ESM), or any browser bundler that can resolve a `.wasm` asset.

## Version pinning

The wasm bundle is pinned in `scripts/fetch-wasm.sh`
(`CANON_RS_RELEASE` and its SHA-256 checksum). The conformance ledger
views (`test/data/conformance.json`, `test/data/html_conformance.json`)
are derived from the pinned `moxml/conformance` corpus with
`tools/export_legacy_views.py` (`CONFORMANCE_REF` plus pinned SHA-256
digests), the shared agent-payload vectors
(`test/fixtures/agent_payload/vectors.json`) are rendered from the same
corpus with `tools/export_fixture_views.py` (`AGENT_PAYLOAD_SHA256`),
and the generated parity matrix is fetched at the same ref
(`PARITY_MATRIX_SHA256`). The pin in effect is recorded in
`vendor/canon-wasm/.pin`, `test/data/.pin-legacy-views.json` and
`test/.pin-parity-matrix.json`. Bump the pins (with their checksums) in
one edit there; the package version follows the runtime, not the bundle
release. None of the derived files is committed: the corpus is the
single source of truth.

## Use

```ts
import {
  canonicalForm, canonicalBytes, canonicalDigest,
  rubyCanonicalForm, rubyCanonicalDigest, jcsCanonicalize,
  equivalent, diff, semanticDiff, semanticDiffOptions, semanticEquivalent,
  patchGenerate, patchApply,
  mergePatch, mergeGenerate, merge,
  cborCanonicalForm, cborCanonicalDigest, cborEquivalent, cborDiff,
  rdfcCanonicalize, rdfcCanonicalDigest, rdfcEquivalent, rdfcDiff,
  createDigestStream, createCanonicalStream, CanonError,
} from "@moxml/canon";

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

// Deterministic CBOR (RFC 8949 Section 4.2.1): canonical bytes, digest,
// data-model equivalence and structured differences
const cborInput = new Uint8Array([0xa2, 0x61, 0x62, 0x02, 0x61, 0x61, 0x01]);   // {"b": 2, "a": 1}
const cborCanonical = await cborCanonicalForm(cborInput);
// Uint8Array [0xa2, 0x61, 0x61, 0x01, 0x61, 0x62, 0x02]              // {"a": 1, "b": 2}
await cborCanonicalDigest(cborInput);   // lowercase SHA-256 hex of the canonical bytes
await cborEquivalent(cborInput, cborCanonical);                      // true
const cborDelta = await cborDiff(new Uint8Array([0x01]), new Uint8Array([0xf9, 0x3c, 0x00]));
cborDelta.equivalent;                   // false   (1 vs 1.0: integers and floats differ)
cborDelta.differences[0];               // { path: "", kind: "type_mismatch",
                                        //   message: "type mismatch: unsigned integer vs floating-point number",
                                        //   valueA: "1", valueB: "1.0" }

// RDF Dataset Canonicalization 1.0 (RDFC-1.0) over N-Quads
const nquads = "_:e0 <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n";
await rdfcCanonicalize(nquads);         // "_:c14n0 <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <http://example.org/vocab#Foo> .\n"
await rdfcCanonicalDigest(nquads);      // lowercase SHA-256 hex of the canonical N-Quads
await rdfcEquivalent("_:a <urn:p> <urn:o> .\n", "_:zz <urn:p> <urn:o> .\n"); // true (blank node relabeling)
const rdfDelta = await rdfcDiff('<urn:s> <urn:p> "a" .\n', '<urn:s> <urn:p> "b" .\n');
rdfDelta.equivalent;                    // false
rdfDelta.differences[0];                // { graph: "", kind: "missing_quad",
                                        //   message: "quad present only in the first dataset",
                                        //   statement: '<urn:s> <urn:p> "a" .' }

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
- `xmlExclusiveC14n(xml, { withComments, inclusiveNsPrefixes, xpath })` — W3C
  Exclusive XML Canonicalization (REC xml-exc-c14n), whole document or an
  XPath-selected subset. `inclusiveNsPrefixes` is the InclusiveNamespaces
  PrefixList (`#default` or bare prefixes); `xpath` is the C14N selection
  expression (omit for the whole document).
- `xmlC14nSubset(xml, xpath, { withComments })` — W3C Canonical XML 1.1
  node-set (subset) canonicalization selected by an XPath expression.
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
- `equivalent(format, first, second, { profile, match })` — canonical
  equivalence under a profile: `default`, `strict`, `rendered` (XML/HTML
  only), `spec_friendly`, `content_only`, `html4` / `html5` (HTML only),
  with optional per-dimension `match` overrides merged over the profile's
  defaults.
- `diff(format, first, second, { profile, match })` — `ComparisonResult`:
  `format`, `profile`, `profileDefinition`, `equivalent`, `summary`,
  `differences`, `isEquivalent()`, `normativeDifferences()`,
  `informativeDifferences()`. `match` takes XML/HTML dimensions
  (`text_content`, `attribute_values`, `attribute_order`,
  `element_position`, `comments`, `namespace_prefix`, `canonicalize_first`)
  and JSON `key_order` (`strict` / `ignore`); keys or values that do not
  apply to the format are refused with an `Error`.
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
- `merge(format, base, ours, theirs, { identityAttribute })` — structural
  three-way merge for JSON and XML/HTML (`xml`, `html`, `html4`, `html5`;
  YAML is refused in the wasm bundle) returning `MergeResult`: `merged`
  (merged document in canonical form, `ours` wins on a conflict), `clean`,
  and `conflicts` (`MergeConflict`: `path`, `reason` — `"value"`,
  `"add_add"`, `"modify_delete"` or `"sequence_overlap"` — `base`, `ours`,
  `theirs`, `null` when absent). XML/HTML align elements by their default
  identity attribute (`xml:id` for XML, `id` for HTML); `identityAttribute`
  selects another attribute, `null` the default and `""` disables identity
  alignment.
- `mergeOptions(format, base, ours, theirs, { identityAttribute })` — as
  `merge` with an explicit options object (the bundle's `merge_options`
  face).
- `cborCanonicalForm(input)` — RFC 8949 Section 4.2.1 deterministic
  encoding of any well-formed CBOR input (`Uint8Array | number[]`) as
  a `Uint8Array`: preferred (shortest) argument forms for integers,
  lengths and tags, definite lengths only, map keys sorted bytewise by
  their deterministic encodings, the shortest binary16/32/64 float form
  that preserves the value and the canonical half-precision quiet NaN
  `f9 7e00`.
- `cborCanonicalDigest(input)` — lowercase SHA-256 hex digest of the
  deterministic encoding of a CBOR document.
- `cborEquivalent(first, second)` — true when two CBOR documents share
  one deterministic encoding: maps compare key-order-insensitively, all
  NaNs are equal, `-0.0` and `+0.0` are distinct, and integers and
  floats are different types.
- `cborDiff(first, second)` — `CborDiffResult`: `equivalent`,
  `isEquivalent()`, and `differences` (`CborDifference`: `path` — `""`
  at the root, `/N` for an array index, `/key` for a text map key with
  RFC 6901 escaping or `/<diagnostic>` for a key of any other type;
  `kind` — `"missing_node"`, `"extra_node"`, `"type_mismatch"` or
  `"value_mismatch"`; `message`; `valueA`/`valueB`, the diagnostic
  notation of the item on each side, `null` when absent). Malformed
  input refuses with `CanonError` rather than reporting a difference.
- `rdfcCanonicalize(input)` — the W3C RDF Dataset Canonicalization 1.0
  (RDFC-1.0) canonical N-Quads form of an N-Quads document:
  deterministic blank-node relabeling (`_:c14n0`, `_:c14n1`, ...),
  statements sorted into code point order, canonical escaping and
  literal formatting.
- `rdfcCanonicalDigest(input)` — lowercase SHA-256 hex digest of the
  canonical N-Quads form.
- `rdfcEquivalent(first, second)` — true when two N-Quads documents
  describe equivalent RDF datasets (isomorphic blank-node relabeling;
  IRIs, literals, datatypes and language tags must match term for term).
- `rdfcDiff(first, second)` — `RdfcDiffResult`: `equivalent`,
  `isEquivalent()`, and statement-level `differences` (`RdfcDifference`:
  `graph` — `""` for the default graph, otherwise the canonical graph
  term `<iri>` or `_:c14nN`; `kind` — `"missing_quad"` or
  `"extra_quad"`; `message`; `statement`, the canonical N-Quads
  statement without the trailing newline), grouped by graph and sorted
  by statement.
- `jsonlCanonicalForm(input, { sorted })` / `jsonlCanonicalDigest(input, { sorted })`
  — canonical JSON Lines stream: one RFC 8785 JCS canonical JSON record per
  line, each terminated with `\n`. `sorted` selects the bytewise-sorted
  multiset dataset mode (order-sensitive by default). Malformed lines,
  blank lines and duplicate keys refuse with `CanonError` naming the line.
- `jsonlDigests(input)` — per-record SHA-256 hex digests in input order.
- `jsonlEquivalent(first, second, { sorted })` — JSON Lines equivalence
  (order-sensitive by default, sorted multiset when `sorted` is true).
- `yamlMultidocCanonicalForm(input)` / `yamlMultidocCanonicalDigest(input)` /
  `yamlMultidocDigests(input)` / `yamlMultidocEquivalent(first, second)` —
  YAML multi-document stream canonical form, digest, per-document digests
  and document-count-aware equivalence. Refused in the wasm bundle (no
  YAML engine), like every YAML surface.
- `jsonldCanonicalRdf(input)` — W3C JSON-LD 1.1 expansion to an RDF dataset
  in RDFC-1.0 canonical N-Quads form (default options: remote contexts are
  refused; no network access).
- `jsonldCanonicalDigest(input)` — lowercase SHA-256 hex digest of the
  canonical N-Quads form of a JSON-LD document's RDF dataset.
- `jsonldEquivalent(first, second)` — true when two JSON-LD documents
  describe equivalent RDF datasets (identical RDFC-1.0 canonical N-Quads).
- `agentPayloadJcsPreimage(payload)` — strict RFC 8785 JCS preimage of an
  agent payload (JSON text); refuses duplicate keys, lone surrogates,
  non-finite numbers, integers beyond 2^53 and malformed JSON.
- `agentPayloadJcsPreimageBytes(bytes)` — the same over raw UTF-8 bytes;
  invalid UTF-8 refuses with `CanonError`.
- `agentPayloadDigest(payload)` — lowercase SHA-256 hex digest of the
  preimage.
- `agentPayloadCborCanonicalForm(bytes)` / `agentPayloadCborDigest(bytes)`
  — RFC 8949 Section 4.2.1 deterministic CBOR bytes and digest (delegating
  to `cborCanonicalForm` / `cborCanonicalDigest`).
- `agentPayloadJwsSigningInput(headerJson, payloadJson)` /
  `agentPayloadJwsSigningInputBytes(headerJson, payloadBytes)` — RFC 7515
  Section 5.1 signing input over a JCS header (must be a JSON object) and
  a JCS JSON payload or raw payload octets.
- `agentPayloadJwkThumbprintPreimage(jwkJson)` /
  `agentPayloadJwkThumbprint(jwkJson)` — RFC 7638 required-member
  canonical JSON preimage and unpadded base64url SHA-256 thumbprint
  (RSA/EC/OKP/oct).
- `agentPayloadBase64url(bytes)` — RFC 7515 Section 2 unpadded base64url
  (synchronous pure helper).
- `cborldEncode(document, optionsJson?)` / `cborldDecode(payload, optionsJson?)`
  — CBOR-LD 1.0 encode/decode over JSON-LD. `optionsJson` is the options
  object (`registry_entry`, `registry_entry_id`, `registry`, `contexts`,
  `type_tables`) or empty/omitted for the defaults (published registry
  entry 1, no remote contexts). Encoding returns the tagged payload
  `Uint8Array`; decoding returns compact JSON-LD text. Remote contexts
  are never fetched (supply them in `contexts`); malformed options,
  unregistered contexts and hazard-limit overflows throw `CanonError`.
- `coseProtectedHeaderEncode(headerCbor)` — deterministic CBOR serialization
  of a COSE protected-header map (`Uint8Array`; empty bytes mean an empty
  map).
- `coseSigStructure(payload, protectedHeaderBytes, externalAad)` — RFC 9052
  Section 4.4 `Sig_structure` bytes (deterministic CBOR).
- `coseSign1Create(payload, protectedHeaderCbor, privateKey, unprotectedHeaderCbor, externalAad, detached, tagged, backend?)`
  — builds and signs a COSE_Sign1 message; `detached` omits the payload and
  `tagged` emits the tag-18 wrapper. Returns the message `Uint8Array`.
- `coseSign1Verify(message, publicKey, externalAad, backend?)` /
  `coseSign1VerifyDetached(message, publicKey, payload, externalAad, backend?)`
  — verify a COSE_Sign1 message and return JSON text `{valid, reason}`; an
  empty `publicKey` makes the message carry no key (`missing_key`).
- `c2paClaimCbor(claimCbor)` / `c2paClaimDigest(claimCbor)` — deterministic
  CBOR and lowercase SHA-256 hex of a C2PA claim map.
- `c2paSigStructure(claimCbor, protectedHeaderCbor)` — the C2PA
  `Sig_structure` preimage bytes.
- `c2paSignClaim(claimCbor, protectedHeaderCbor, privateKey, unprotectedHeaderCbor, backend?)`
  / `c2paVerifyClaim(claimCbor, signature, publicKey, backend?)` — sign a
  claim as a detached COSE_Sign1_Tagged (`Uint8Array`) and verify it
  (JSON text `{valid, reason}`).
- `scittInclusionProofContent(treeSize, leafIndex, inclusionPathHex)` /
  `scittConsistencyProofContent(treeSize1, treeSize2, consistencyPathHex)`
  — RFC 9162 inclusion and consistency proof content CBOR; path entries
  are lowercase hex hashes.
- `scittSignedStatementSigStructure(payload, issuer, subject, protectedHeaderCbor, cwtClaimsCbor, externalAad)`
  / `scittSignedStatement(payload, issuer, subject, protectedHeaderCbor, privateKey, cwtClaimsCbor, detached, externalAad, backend?)`
  / `scittVerifySignedStatement(message, publicKey, externalAad, backend?)`
  / `scittVerifySignedStatementDetached(message, publicKey, payload, externalAad, backend?)`
  — SCITT (RFC 9942/9943) Signed Statement `Sig_structure`, creation and
  verification.
- `scittInclusionReceiptSigStructure(root, issuer, subject, protectedHeaderCbor, treeSize, leafIndex, inclusionPathHex, cwtClaimsCbor, externalAad)`
  / `scittConsistencyReceiptSigStructure(newerRoot, issuer, subject, protectedHeaderCbor, treeSize1, treeSize2, consistencyPathHex, cwtClaimsCbor, externalAad)`
  / `scittInclusionReceipt(root, issuer, subject, protectedHeaderCbor, privateKey, treeSize, leafIndex, inclusionPathHex, cwtClaimsCbor, detached, externalAad, backend?)`
  / `scittConsistencyReceipt(newerRoot, issuer, subject, protectedHeaderCbor, privateKey, treeSize1, treeSize2, consistencyPathHex, cwtClaimsCbor, detached, externalAad, backend?)`
  / `scittVerifyReceipt(receipt, publicKey, externalAad, backend?)` /
  `scittVerifyReceiptDetached(receipt, publicKey, root, externalAad, backend?)`
  — RFC 9162 inclusion and consistency receipts: `Sig_structure`, creation
  and verification (JSON text `{valid, reason}`).
- `dataIntegrityProofConfiguration(document, proofOptions, cryptosuite, contextsJson?)`
  / `dataIntegrityTransformedDocument(document, cryptosuite, contextsJson?)`
  — W3C Data Integrity 1.1 canonical proof configuration and transformed
  unsecured document (JCS text or canonical N-Quads).
- `dataIntegrityHashData(document, proofOptions, cryptosuite, contextsJson?)`
  / `dataIntegrityHashDataHex(...)` — the Data Integrity signing preimage
  bytes (`proofConfigHash || transformedDocumentHash`) and its lowercase
  hex form.
- `dataIntegrityCreateProof(document, proofOptions, privateKey, cryptosuite, contextsJson?, backend?)`
  / `dataIntegrityVerifyProof(document, publicKey, contextsJson?, backend?)`
  — create a proof (JCS proof JSON text) and verify a secured document
  (JSON text with `verified`, `cryptosuite`, `reason`, preimage hex values
  and the canonical artifacts; an empty `publicKey` resolves the `did:key`
  Multikey verificationMethod). `contextsJson` maps context URLs to
  offline context documents.
- `jwsEncodeProtectedHeader(headerJson)` / `jwsDecodeProtectedHeader(encoded)`
  — `base64url(JCS(header))` and back to canonical JSON text.
- `jwsSigningInput(headerJson, payloadJson)` /
  `jwsSigningInputBytes(headerJson, payloadBytes)` — RFC 7515 Section 5.1
  signing input over a JCS header and a JSON or raw-octet payload (the
  direct wasm face; same values as `agentPayloadJwsSigningInput*`).
- `jwsSign(headerJson, payloadJson, privateKey, backend?, alg?)` /
  `jwsSignBytes(headerJson, payload, privateKey, backend?, alg?)` /
  `jwsVerify(protectedHeader, payloadJson, signature, publicKey, backend?)` /
  `jwsVerifyBytes(protectedHeader, payload, signature, publicKey, backend?)`
  — compact JWS signing (JSON text `{protected, signature}`) and
  verification (`boolean`); a non-empty `alg` pins the expected algorithm.
- `agentCardCanonicalPayload(cardJson)` — the canonical A2A Agent Card
  payload (JCS of the card without `signatures`).
- `agentCardSign(cardJson, protectedHeaderJson, privateKey, unprotectedHeaderJson?, backend?, alg?)`
  / `agentCardVerify(cardJson, signatureJson, publicKey, backend?)` —
  A2A `AgentCardSignature` creation (JSON text) and verification.
- `signedReceiptContentId(receiptJson)` / `signedReceiptSignaturePreimage(receiptJson)`
  — lowercase hex SHA-256 content id and JCS signature preimage of an A2A
  signed receipt.
- `signedReceiptSign(receiptJson, privateKey, kid, signerPublicKey, alg, backend?)`
  / `signedReceiptVerify(receiptJson, didDocumentsJson?, trustedPublicKeysJson?, backend?)`
  — seal a receipt (JSON text) and verify it (JSON text
  `{code, result, reason}`); `alg` is `"Ed25519"` or `"ML-DSA-65"`, and an
  empty `signerPublicKey` derives the key through the backend.
- `pqDelegationCanonicalBytes(envelopeJson)` / `pqDelegationPreimage(envelopeJson)`
  / `pqDelegationPreimageHex(envelopeJson)` — JCS bytes of a PQ hybrid
  delegation envelope without `signatures`, and the binary/hex signing
  preimage.
- `pqDelegationCompositeKid(ed25519PublicKeyHex, mlDsa65PublicKeyHex)` — the
  composite `shake256:` key identifier.
- `pqDelegationSign(envelopeJson, ed25519PrivateKey, mlDsa65PrivateKey, backend?)`
  / `pqDelegationVerify(envelopeJson, ed25519PublicKeyHex, mlDsa65PublicKeyHex, verificationTime, backend?)`
  — sign an envelope (JSON text) and verify it (`VALID`, `MALFORMED`,
  `KID_MISMATCH`, `SIGNATURE_INVALID` or `EXPIRED`; `verificationTime` is
  an integer Unix timestamp checked against `[iat - 60, exp + 60]`).
- **Signing backends**: every signing/verification wrapper takes a
  `backend` argument; the wasm bundle ships only the non-cryptographic
  `"test"` backend (deterministic keyed SHA-512 signatures for structural
  and tamper tests — not a cryptographic signature scheme). Pass key
  material as `Uint8Array` (or `number[]`).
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

**TOML is carried in the wasm bundle**: teptris 0.4.14's freestanding
wasm build compiles the TOML engine into the module (weak libc shim,
links alongside leptris/wasm), so TOML canonical forms, digests,
equivalence, diffs, semantic diffs, patches, merges and streams match
the Rust and Ruby runtimes. `format` accepts `"toml"` on every wrapper
that takes a format; YAML remains the one refused format.

**Agent-payload helpers compose the wasm primitives**: canon-rs v0.1.13
had no wasm exports for `agent_payload`, so the `agentPayload*` wrappers
compose the bundle's `jcs_canonicalize`, JSON `canonical_digest` and CBOR
primitives with base64url and JWK member selection in TypeScript. They are
pinned byte-for-byte against the shared `canon-agent-payload-vectors/1`
fixture (the same vectors canon-rs and Ruby canon assert). canon-rs v0.1.15
exports the underlying operations directly — the wave-2 signing wrappers
above (`jwsSigningInput`, COSE/C2PA/SCITT, Data Integrity, signed
receipts and PQ delegation) call the Rust core — while the composed
helpers stay for compatibility and keep their exact outputs.

**Wave-2 signing conformance**: `test/wave2-signing.test.ts` drives the
vendored canon-rs fixtures — the COSE WG EdDSA and ECDSA and RFC 8152
`Sig_structure` vectors, the independent SCITT/C2PA vectors, the published
Data Integrity `eddsa-jcs-2022` and `eddsa-rdfc-2022` proof vectors, the
shared JWS signing-input and Agent Card vectors, the A2A signed-receipt
content id/preimage and test-backend round-trips, and every
draft-durga-pquip PQ delegation vector's JCS bytes, preimage and composite
kid. `test/cborld.test.ts` drives all eight W3C CBOR-LD 1.0 encoded
examples byte-for-byte with their offline ticket context and round-trips
decode/re-encode.

**Deterministic CBOR and RDFC-1.0 refusals**: malformed CBOR, duplicate
map keys (including NaN keys), reserved simple values 24..=31, invalid
UTF-8, nesting deeper than 128 levels and documents with more than
1,000,000 data items throw `CanonError`; malformed N-Quads (with line and
column position), datasets that exhaust the Hash N-Degree Quads work
budget (the dataset-poisoning defense, e.g. the W3C test074 poison
clique) and the RDFC hazard limits throw `CanonError`.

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
YAML/format/profile refusals), plus deterministic CBOR unit tests (RFC 8949
Appendix A vectors, non-preferred float and NaN normalization,
indefinite-length normalization, RFC 8949 Section 4.2.1 map-key ordering,
data-model equivalence, diff shapes and malformed/duplicate-key/size-limit
refusals) and RDFC-1.0 unit tests (the Recommendation's unique-hashes,
shared-hashes and double-circle examples, W3C test-suite vectors, Canonical
N-Quads escaping and sorting, dataset equivalence and diff shapes,
malformed N-Quads with line/column positions, and the test074 poison-clique
work-budget refusal). `test/identity.test.mjs` is the
cross-runtime identity gate: it pins the TypeScript side of the corpus's
`digests`, `patch`, `streaming_digests`, `semantic_diff`, `cbor_canonical`
and `rdfc_canonical` sections (every RFC 6902 generation and application
row, RFC 5261 XML diff row and RFC 7396 merge patch row, every streaming
digest row at whole-document, byte-by-byte and irregular chunk boundaries,
every semantic diff row's operations, differences, matches, statistics and
equivalence, every deterministic CBOR row's canonical bytes, digest,
equivalence and idempotence, and every RDFC-1.0 row's canonical N-Quads,
digest, equivalence, idempotence and the test074 refusal) to the same
answers the Ruby gem and the Rust crate assert. The corpus views are
derived from the pinned `moxml/conformance` ref (`CONFORMANCE_REF` in
`scripts/fetch-wasm.sh` — `tools/export_legacy_views.py`), and the
vendored bundle is the pinned `canon-wasm-*` release asset.

### Conformance report (moxml-conformance-adapter/1)

`scripts/conformance-adapter.mjs` is the Node adapter for the moxml conformance
runner (moxml/conformance#2). It speaks `moxml-conformance-adapter/1` over
newline-delimited JSON-RPC 2.0 on stdin/stdout, imports the built package
(`dist/index.js`, so run `npm run build` first) and declares only the
capabilities the shipped TypeScript surface implements: canonicalize, digest,
verify, diff (structured and semantic), patch, merge, preimage, CBOR, RDFC-1.0
and the streaming digest lane, with TOML canonicalization, digest, diff,
patch and merge declared. YAML (refused in the wasm bundle), JSON-LD,
packages, exclusive/subset C14N and `parse` are not declared, so the runner
records those cases as capability skips rather than failures. The signing
preimages (JCS preimage, JWK thumbprint, JWS signing input) are composed from
the runtime's `jcsCanonicalize` / SHA-256 primitives.

The corpus is pinned by `scripts/fetch-conformance-corpus.sh`
(`CONFORMANCE_REF=17fbe6c21a99274dc9d63e5f22c338ff2393e849`, corpus 0.1.0,
digest `sha256:5d802a81a0cf26956d6036c81c46abfafc75cc6b635346721df3f32b20556a11`),
which extracts to `vendor/conformance` and records the pin in
`vendor/.pin-conformance-corpus.json`. Run the report locally with:

```bash
npm run fetch:wasm
npm ci
npm run build
bash scripts/fetch-conformance-corpus.sh
python3 vendor/conformance/tools/conformance_runner.py \
  --corpus vendor/conformance run \
  --adapter "node scripts/conformance-adapter.mjs" \
  --corpus-commit "$(git rev-parse HEAD)" \
  --out conformance-report.json
python3 vendor/conformance/tools/verify_report.py \
  conformance-report.json --corpus vendor/conformance
```

`.github/workflows/conformance-report.yml` runs the same pinned report on pushes
to `main`, pull requests and `workflow_dispatch`, verifies it and uploads the
report as the `conformance-report` artifact. `publish.yml` gates the `publish`
job on a `conformance-report` job running the same pinned corpus run and
verification (zero failed cases), so a release cannot publish without a passing
conformance report.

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
