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
  equivalent, diff, CanonError,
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
surface throws `CanonError: Unsupported format: yaml is not available in
the wasm bundle …`. XML, HTML and JSON are complete.

## Conformance

`test/canon.test.ts` drives every row of the canon-rs corpus through the
bundle — XML C14N vectors (with and without comments), JSON JCS vectors
and refusals, Ruby's JSON formatter vectors, digest stability pins,
equivalence across every profile, structured diffs, the HTML canonical
forms and equivalence rows, and the pinned YAML refusals. The corpus is
fetched at the canon-rs release pin (`scripts/fetch-wasm.sh`), which is
also the release whose `canon-wasm-<version>.tgz` bundle is vendored.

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
