// The TypeScript runtime of the canon contract: a typed, environment-
// aware binding over the canon-rs wasm bundle (scripts/fetch-wasm.sh
// pins the canon-rs release; .pin records it). Node reads the wasm
// file, browsers let the bundler resolve the URL. One implementation
// in Rust, the same canonical bytes and the same answers as the Ruby
// gem, the Rust crate and the Python runtime.
import {
  canonical_bytes as wasmCanonicalBytes,
  canonical_digest as wasmCanonicalDigest,
  canonical_form as wasmCanonicalForm,
  CanonicalStream as wasmCanonicalStream,
  default as wasmInit,
  diff as wasmDiff,
  DigestStream as wasmDigestStream,
  equivalent as wasmEquivalent,
  initSync,
  jcs_canonicalize as wasmJcsCanonicalize,
  merge as wasmMerge,
  merge_generate as wasmMergeGenerate,
  merge_patch as wasmMergePatch,
  patch_apply as wasmPatchApply,
  patch_generate as wasmPatchGenerate,
  ruby_canonical_digest as wasmRubyCanonicalDigest,
  ruby_canonical_form as wasmRubyCanonicalForm,
  version as wasmVersion,
  type InitInput,
  type InitOutput,
} from "../vendor/canon-wasm/canon_rs.js";
import { readWasmBytes } from "./wasm-bytes.js";

/** Document formats of the canon contract. `yaml` is refused in the wasm
 * bundle (the yeptris engine has no freestanding wasm build). */
export type Format = "xml" | "json" | "yaml" | "string" | "html" | "html4" | "html5";

/** Ruby Canon's named match profiles. `rendered` is XML/HTML only;
 * `html4`/`html5` are HTML only. */
export type Profile = "default" | "strict" | "rendered" | "spec_friendly" | "content_only" | "html4" | "html5";

export interface CanonicalizeOptions {
  /** XML only: keep comment nodes in the canonical form (the canonical
   * digest shape drops them). */
  withComments?: boolean;
}

export interface CompareOptions {
  profile?: Profile;
}

/** One structured difference between two documents (Ruby Canon's
 * DiffNode shape). */
export interface Difference {
  path: string;
  dimension: string;
  /** Ruby Canon's snake_case diff code (`missing_node`, `unequal_primitives`, ...). */
  code: string;
  reason: string;
  valueA: unknown;
  valueB: unknown;
  normative: boolean;
}

/** The result of a comparison. */
export interface ComparisonResult {
  format: Format;
  profile: Profile;
  profileDefinition: string | null;
  /** True when no normative difference exists. */
  equivalent: boolean;
  /** Ruby Canon's one-line summary. */
  summary: string;
  differences: Difference[];
  isEquivalent(): boolean;
  /** The differences that affect equivalence. */
  normativeDifferences(): Difference[];
  /** The differences tracked but excluded from equivalence. */
  informativeDifferences(): Difference[];
}

/** One conflict reported by the structural three-way merge. `reason` is
 * `"value"` (both sides changed the value differently), `"add_add"`
 * (both sides added the same key with different values),
 * `"modify_delete"` (one side modified the value while the other
 * deleted it) or `"sequence_overlap"` (both sides changed overlapping
 * regions of the same sequence). */
export interface MergeConflict {
  /** JSON Pointer of the conflicting member ("" for the root). */
  path: string;
  reason: string;
  /** The value at `path` in `base` (null when absent). */
  base: unknown;
  /** The value at `path` in `ours` (null when absent). */
  ours: unknown;
  /** The value at `path` in `theirs` (null when absent). */
  theirs: unknown;
}

/** The result of the structural three-way merge (`merge`). */
export interface MergeResult {
  /** The merged document in the format's canonical form; on a conflict
   * the conflicting regions keep `ours`. */
  merged: string;
  /** True when no conflict was reported. */
  clean: boolean;
  conflicts: MergeConflict[];
}

/** The streaming SHA-256 digest state machine (`createDigestStream`):
 * feed the document in chunks with `update`, then `finish` returns the
 * lowercase SHA-256 hex digest of the canonical form — the same value
 * `canonicalDigest` returns for the concatenated input, computed
 * without holding the document. `finish` consumes the stream: calling
 * `update` or `finish` afterwards throws a CanonError. */
export interface DigestStream {
  /** Feeds the next chunk of input bytes. */
  update(chunk: Uint8Array): void;
  /** Completes the stream and returns the lowercase SHA-256 hex digest
   * of the canonical form. */
  finish(): string;
}

/** The streaming canonical-form writer state machine
 * (`createCanonicalStream`): feed the document in chunks — `update`
 * returns the canonical bytes that chunk completed (possibly empty) —
 * and `finish` returns the trailing bytes; the concatenation is
 * byte-identical to `canonicalForm` for the concatenated input.
 * `finish` consumes the stream: calling `update` or `finish` afterwards
 * throws a CanonError. */
export interface CanonicalStream {
  /** Feeds the next chunk of input bytes and returns the canonical
   * bytes it completed (possibly empty). */
  update(chunk: Uint8Array): Uint8Array;
  /** Completes the stream and returns the remaining canonical bytes
   * (possibly empty). */
  finish(): Uint8Array;
}

/** Every refusal of the contract (malformed input, unsupported format,
 * unknown or rejected profile) crosses the boundary as a CanonError
 * carrying the typed error's message. */
export class CanonError extends Error {
  override readonly name = "CanonError";
}

interface RawDifference {
  path: string;
  dimension: string;
  code: string;
  reason: string;
  value_a: unknown;
  value_b: unknown;
  normative: boolean;
}

interface RawComparison {
  format: string;
  profile: string;
  profile_definition: string | null;
  equivalent: boolean;
  summary: string;
  differences: RawDifference[];
}

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw error instanceof CanonError ? error : new CanonError(String(error));
  }
}

function toDifference(raw: RawDifference): Difference {
  return {
    path: raw.path,
    dimension: raw.dimension,
    code: raw.code,
    reason: raw.reason,
    valueA: raw.value_a,
    valueB: raw.value_b,
    normative: raw.normative,
  };
}

function toResult(raw: RawComparison): ComparisonResult {
  const differences = raw.differences.map(toDifference);
  return {
    format: raw.format as Format,
    profile: raw.profile as Profile,
    profileDefinition: raw.profile_definition,
    equivalent: raw.equivalent,
    summary: raw.summary,
    differences,
    isEquivalent: () => raw.equivalent,
    normativeDifferences: () => differences.filter((d) => d.normative),
    informativeDifferences: () => differences.filter((d) => !d.normative),
  };
}

let initPromise: Promise<InitOutput> | null = null;

function wasmUrl(): URL {
  return new URL("../vendor/canon-wasm/canon_rs_bg.wasm", import.meta.url);
}

async function start(input?: InitInput): Promise<InitOutput> {
  if (input) return wasmInit({ module_or_path: input });
  const runningInNode =
    typeof process !== "undefined" &&
    Object.prototype.hasOwnProperty.call(process.versions, "node");
  if (runningInNode) {
    const bytes = await readWasmBytes(wasmUrl());
    if (bytes === undefined) {
      throw new CanonError(
        "Node auto-init requires process.getBuiltinModule; pass the wasm bytes to init(bytes).",
      );
    }
    return initSync({ module: bytes });
  }
  return wasmInit(wasmUrl());
}

/** Initialize the wasm module (idempotent). Every function below
 * awaits this automatically; call it with explicit bytes when the
 * bundler cannot resolve the vendored URL. */
export async function init(input?: InitInput): Promise<InitOutput> {
  initPromise ??= start(input);
  return initPromise;
}

/** The canon-rs crate version the bundle was built from. */
export function version(): string {
  return wasmVersion();
}

/** The canonical form: Inclusive C14N 1.1 for XML (comments dropped
 * unless `withComments`), RFC 8785 JCS for JSON, the HTML canonical
 * form. */
export async function canonicalForm(
  format: Format,
  content: string,
  options: CanonicalizeOptions = {},
): Promise<string> {
  await init();
  return wrap(() => wasmCanonicalForm(format, content, options.withComments ?? false));
}

/** The canonical form as UTF-8 bytes. */
export async function canonicalBytes(format: Format, content: string): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmCanonicalBytes(format, content));
}

/** Lowercase SHA-256 hex of the canonical form. */
export async function canonicalDigest(format: Format, content: string): Promise<string> {
  await init();
  return wrap(() => wasmCanonicalDigest(format, content));
}

/** Ruby `Canon.format` parity (JSON: Ruby's sorted pretty formatter,
 * distinct from JCS). */
export async function rubyCanonicalForm(format: Format, content: string): Promise<string> {
  await init();
  return wrap(() => wasmRubyCanonicalForm(format, content));
}

/** Ruby `Canon.digest` parity. */
export async function rubyCanonicalDigest(format: Format, content: string): Promise<string> {
  await init();
  return wrap(() => wasmRubyCanonicalDigest(format, content));
}

/** RFC 8785 JCS alone. Refuses duplicate keys, lone surrogates,
 * integers beyond 2^53 and non-finite numbers. */
export async function jcsCanonicalize(content: string): Promise<string> {
  await init();
  return wrap(() => wasmJcsCanonicalize(content));
}

/** True when `first` and `second` are canonically equivalent under the
 * profile (the format's default when omitted). */
export async function equivalent(
  format: Format,
  first: string,
  second: string,
  options: CompareOptions = {},
): Promise<boolean> {
  await init();
  return wrap(() => wasmEquivalent(format, first, second, options.profile ?? "default"));
}

/** The structured comparison of `first` and `second`. */
export async function diff(
  format: Format,
  first: string,
  second: string,
  options: CompareOptions = {},
): Promise<ComparisonResult> {
  await init();
  return wrap(() => toResult(JSON.parse(wasmDiff(format, first, second, options.profile ?? "default")) as RawComparison));
}

/** Generate the patch document taking `from` to `to`: RFC 6902 JSON
 * Patch operations as compact JSON text for JSON and YAML, an RFC 5261
 * `<diff>` XML document for XML. */
export async function patchGenerate(format: Format, from: string, to: string): Promise<string> {
  await init();
  return wrap(() => wasmPatchGenerate(format, from, to));
}

/** Apply the patch document `patch` to `document` and return the
 * patched document in the format's canonical form. `patch` is the patch
 * document text: an RFC 6902 operations JSON document for JSON and
 * YAML, an RFC 5261 `<diff>` XML document for XML. */
export async function patchApply(format: Format, document: string, patch: string): Promise<string> {
  await init();
  return wrap(() => wasmPatchApply(format, document, patch));
}

/** Apply the RFC 7396 JSON Merge Patch `patch` (JSON text) to `target`
 * and return the patched document in the format's canonical form. */
export async function mergePatch(format: Format, target: string, patch: string): Promise<string> {
  await init();
  return wrap(() => wasmMergePatch(format, target, patch));
}

/** Generate the RFC 7396 JSON Merge Patch taking `from` to `to`, as
 * compact JSON text. A target carrying a null member is unrepresentable
 * (null is the delete operator) and refuses with a CanonError. */
export async function mergeGenerate(format: Format, from: string, to: string): Promise<string> {
  await init();
  return wrap(() => wasmMergeGenerate(format, from, to));
}

/** Structurally merge `base`, `ours` and `theirs`: `merged` is the
 * merged document in the format's canonical form (`ours` wins on a
 * conflict), `clean` says whether any conflict was reported, and
 * `conflicts` names each conflicting pointer with its `reason` and the
 * three sides' values. */
export async function merge(
  format: Format,
  base: string,
  ours: string,
  theirs: string,
): Promise<MergeResult> {
  await init();
  return wrap(() => JSON.parse(wasmMerge(format, base, ours, theirs)) as MergeResult);
}

/** Start a streaming SHA-256 digest for `format` (`xml`, `json`, `html`,
 * `html4`, `html5`; YAML is refused in the wasm bundle). Feed the
 * document in chunks with `update` and call `finish` for the lowercase
 * SHA-256 hex digest of the canonical form — `canonicalDigest(format,
 * whole)` for the concatenated input. `update` and `finish` run
 * synchronously once the wasm module is initialized (this factory
 * awaits `init`). */
export async function createDigestStream(format: Format): Promise<DigestStream> {
  await init();
  const stream = wrap(() => new wasmDigestStream(format));
  return {
    update: (chunk) => wrap(() => stream.update(chunk)),
    finish: () => wrap(() => stream.finish()),
  };
}

/** Start a streaming canonical-form writer for `format` (options as
 * `canonicalForm`: `withComments` keeps XML comments). Feed the
 * document in chunks with `update` — it returns the canonical bytes
 * the chunk completed — and call `finish` for the trailing bytes; the
 * concatenation is byte-identical to `canonicalForm` for the
 * concatenated input. `update` and `finish` run synchronously once the
 * wasm module is initialized (this factory awaits `init`). */
export async function createCanonicalStream(
  format: Format,
  options: CanonicalizeOptions = {},
): Promise<CanonicalStream> {
  await init();
  const stream = wrap(() =>
    options.withComments
      ? wasmCanonicalStream.with_comments(format)
      : new wasmCanonicalStream(format),
  );
  return {
    update: (chunk) => wrap(() => stream.update(chunk)),
    finish: () => wrap(() => stream.finish()),
  };
}
