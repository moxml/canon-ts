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
  default as wasmInit,
  diff as wasmDiff,
  equivalent as wasmEquivalent,
  initSync,
  jcs_canonicalize as wasmJcsCanonicalize,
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
