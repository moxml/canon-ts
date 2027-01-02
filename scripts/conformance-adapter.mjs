#!/usr/bin/env node
// Conformance adapter for the moxml conformance runner (moxml/conformance#2),
// wrapping the built @moxml/canon TypeScript runtime (dist/index.js).
//
// Speaks moxml-conformance-adapter/1 over newline-delimited JSON-RPC 2.0 on
// stdin/stdout. Diagnostics go to stderr; stdout carries protocol lines only.
//
// Usage:
//   npm run build
//   node scripts/conformance-adapter.mjs

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";

const PROTOCOL = "moxml-conformance-adapter/1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

let canon;
let packageJson;
try {
  canon = await import(new URL("../dist/index.js", import.meta.url).href);
  packageJson = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
} catch (error) {
  process.stderr.write(
    `conformance adapter: could not load dist/index.js (run "npm run build" first): ${error}\n`,
  );
  process.exit(1);
}

// The canonical limit_type -> corpus limit code vocabulary (moxml/conformance#5).
const LIMIT_CODES = {
  file_size: "CANON_MAX_FILE_SIZE",
  node_count: "CANON_MAX_NODE_COUNT",
  document_depth: "CANON_MAX_DEPTH",
  entity_expansion: "CANON_MAX_ENTITY_EXPANSION",
  diff_lines: "CANON_MAX_DIFF_LINES",
  cbor_depth: "CANON_MAX_CBOR_DEPTH",
  cbor_nodes: "CANON_MAX_CBOR_NODES",
  toml_depth: "CANON_MAX_TOML_DEPTH",
  toml_nodes: "CANON_MAX_TOML_NODES",
  rdfc_quads: "CANON_MAX_RDFC_QUADS",
  rdfc_depth: "CANON_MAX_RDFC_DEPTH",
  rdfc_work_budget: "CANON_MAX_RDFC_ITERATIONS",
  jsonld_depth: "CANON_MAX_JSONLD_DEPTH",
  jsonld_nodes: "CANON_MAX_JSONLD_NODES",
  jsonld_quads: "CANON_MAX_JSONLD_QUADS",
  jsonld_context_depth: "CANON_MAX_JSONLD_CONTEXT_DEPTH",
  multidoc_documents: "CANON_MAX_MULTIDOC_DOCUMENTS",
  jsonl_lines: "CANON_MAX_JSONL_LINES",
  jsonl_record_bytes: "CANON_MAX_JSONL_RECORD_BYTES",
  package_part_count: "CANON_MAX_PACKAGE_PART_COUNT",
  package_uncompressed_size: "CANON_MAX_PACKAGE_UNCOMPRESSED_SIZE",
  package_compression_ratio: "CANON_MAX_PACKAGE_COMPRESSION_RATIO",
};

// Capabilities declared by this adapter. Only surfaces the shipped
// TypeScript package exposes (dist/index.js) are claimed; YAML (refused in
// the wasm bundle), TOML, JSON-LD, packages, XPath-subset / exclusive C14N
// and parse are deliberately absent so the runner records those cases as
// capability skips rather than failures or false passes.
const OPERATIONS = [
  "canonicalize",
  "digest",
  "preimage",
  "verify",
  "diff",
  "merge",
  "patch",
];

const FORMATS = ["json", "xml", "html", "toml", "cbor", "nquads", "jwk", "jws"];

const SPECS = [
  "rfc8785",
  "oster-ts-1000",
  "c14n-1.1",
  "canon-c14n-w1.1",
  "rdfc-1.0",
  "rfc8949",
  "rfc7515",
  "rfc7638",
  "rfc9052",
  "c2pa-2.2",
  "a2a-1.0",
  "scitt",
  "canon-json-formatter",
  "canon-html-canonical",
  "canon-equivalence",
  "toml-1.1",
  "rfc6902",
  "rfc7396",
  "rfc5261",
];

const FEATURES = ["lane/streaming"];

// Hazard classes this adapter enforces and reports as structured limit or
// refusal errors. Depth/size/node-count/entity-expansion/stream-buffer and
// YAML/JSON-LD/package hazards are not declared: the shipped TypeScript
// surface has no corresponding bound or parser. TOML parse refusals
// (duplicate keys, malformed input) are declared through duplicate-keys;
// the TOML depth limit is enforced (limit_type toml_depth) but hazard/depth
// stays off the declared set like the other formats' depth bombs.
const HAZARD_CLASSES = [
  "cbor",
  "duplicate-keys",
  "external-entities",
  "integer-range",
  "non-finite",
  "rdfc-poison",
  "rdfc-depth",
  "rdfc-work-budget",
  "utf8",
];

const CAPABILITIES = [
  ...OPERATIONS.map((op) => `operation/${op}`),
  ...FORMATS.map((format) => `format/${format}`),
  ...SPECS.map((spec) => `spec/${spec}`),
  ...FEATURES,
  ...HAZARD_CLASSES.map((klass) => `hazard/${klass}`),
].sort();

// Digest of the built implementation artifact: SHA-256 over the sorted
// package, dist and vendored wasm files, each with its own file SHA-256.
function implementationDigest() {
  const files = [
    "package.json",
    "dist/index.js",
    "dist/index.d.ts",
    "dist/wasm-bytes.js",
    "dist/wasm-bytes.d.ts",
    "vendor/canon-wasm/canon_rs.js",
    "vendor/canon-wasm/canon_rs_bg.wasm",
    "vendor/canon-wasm/canon_rs.d.ts",
    "vendor/canon-wasm/canon_rs_bg.wasm.d.ts",
  ].filter((file) => existsSync(join(ROOT, file)));
  const sha = createHash("sha256");
  for (const file of files) {
    const bytes = readFileSync(join(ROOT, file));
    const fileDigest = createHash("sha256").update(bytes).digest("hex");
    sha.update(`${file}\0${fileDigest}\n`);
  }
  return `sha256:${sha.digest("hex")}`;
}

const IMPLEMENTATION = {
  name: "canon-ts",
  version: packageJson.version,
  language: "typescript",
  homepage: "https://github.com/moxml/canon-ts",
  digest: implementationDigest(),
};

// --- encoding helpers -------------------------------------------------------

const utf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

class Refusal extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function decodeUtf8(bytes) {
  try {
    return utf8Decoder.decode(bytes);
  } catch (error) {
    throw new Refusal("invalid_utf8", `invalid UTF-8 input: ${error.message}`);
  }
}

function b64(bytes) {
  return Buffer.from(bytes).toString("base64");
}

function b64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

function inputBytes(caseParams, name) {
  const input = (caseParams.inputs || {})[name];
  if (!input) throw new Refusal("implementation_error", `missing input ${name}`);
  return Buffer.from(input.data_b64 || "", "base64");
}

function inputText(caseParams, name) {
  return decodeUtf8(inputBytes(caseParams, name));
}

function okOutput(bytes, mediaType) {
  const result = {
    status: "ok",
    output_b64: b64(bytes),
  };
  if (mediaType) result.media_type = mediaType;
  return result;
}

function okText(text, mediaType) {
  return okOutput(Buffer.from(text, "utf8"), mediaType);
}

function errorResult(code, message, limitType) {
  const payload = { code };
  if (limitType !== undefined) payload.limit_type = limitType;
  if (message !== undefined) payload.message = String(message);
  return { status: "error", error: payload };
}

function unsupported(reason) {
  return { status: "unsupported", reason };
}

// --- error mapping ----------------------------------------------------------

function mapError(error) {
  if (error instanceof Refusal) {
    return errorResult(error.code, error.message);
  }
  const message = String(error && error.message ? error.message : error);

  // Structured limit errors carry the limit_type name and the bound, e.g.
  // "cbor_depth (129) exceeds limit (128)" / "rdfc_depth (513) exceeds limit (512)".
  const limitMatch = message.match(/([a-z][a-z0-9_]*)\s+\(\d+\)\s+exceeds limit/i);
  if (limitMatch) {
    const limitType = limitMatch[1].toLowerCase();
    const code = LIMIT_CODES[limitType] || `CANON_LIMIT_${limitType.toUpperCase()}`;
    return errorResult(code, message, limitType);
  }
  if (/maximum Hash N-Degree Quads iterations/i.test(message)) {
    return errorResult(
      "CANON_MAX_RDFC_ITERATIONS",
      message,
      "rdfc_work_budget",
    );
  }

  if (/duplicate map key/i.test(message)) {
    return errorResult("duplicate_key", message);
  }
  if (/duplicate key/i.test(message)) {
    return errorResult("duplicate_key", message);
  }
  // TOML parse refusals: the corpus classifies every malformed TOML
  // document (including integer out of range) as malformed_toml, while a
  // duplicate key stays duplicate_key above.
  if (/TOML parse error/i.test(message)) {
    return errorResult("malformed_toml", message);
  }
  if (/surrogate/i.test(message)) {
    return errorResult("lone_surrogate", message);
  }
  if (/finite numbers|non-finite|not a finite/i.test(message)) {
    return errorResult("non_finite", message);
  }
  if (/IEEE 754 double range|exact integers|integer/i.test(message)) {
    return errorResult("integer_out_of_range", message);
  }
  if (/(invalid UTF-8|UTF-8|utf8|encoding)/i.test(message)) {
    return errorResult("invalid_utf8", message);
  }
  if (/Relative namespace URI/i.test(message)) {
    return errorResult("invalid_namespace_uri", message);
  }
  if (/XPath|predicate|xpath/i.test(message)) {
    return errorResult("invalid_xpath", message);
  }
  if (/RFC 7396 cannot represent a null value|pointer spelling|unrepresentable/i.test(message)) {
    return errorResult("unrepresentable", message);
  }
  if (/XML patch|patch document|<diff> root|selector|unknown XML patch operation|cannot remove the document root|type mismatch|undefined namespace prefix|out of range|unknown op|test operation failed|missing path|must start with|array of operations|no member at|matched nothing|ambiguous|operation \d+:|invalid pointer/i.test(message)) {
    return errorResult("patch_error", message);
  }
  if (/CBOR/i.test(message)) {
    return errorResult("malformed_cbor", message);
  }
  if (/RDFC|N-Quads|quad/i.test(message)) {
    return errorResult("malformed_nquads", message);
  }
  if (/not available in the wasm bundle|Unsupported format/i.test(message)) {
    return errorResult("engine_unavailable", message);
  }
  if (/XML parse error|XML/i.test(message)) {
    return errorResult("malformed_xml", message);
  }
  if (/JSON parse error|unexpected end|unexpected|syntax|invalid unicode escape/i.test(message)) {
    return errorResult("malformed_json", message);
  }
  return errorResult("implementation_error", `${error && error.name ? error.name : "Error"}: ${message}`);
}

// --- canonicalize -----------------------------------------------------------

function jcsNumber(value) {
  if (!Number.isFinite(value)) {
    throw new Refusal(
      "non_finite",
      "JCS input must be finite numbers",
    );
  }
  if (Object.is(value, -0)) return "0";
  return JSON.stringify(value);
}

async function canonicalize(caseParams) {
  const options = caseParams.options || {};
  const format = options.format;

  if (format === "json") {
    if (options.input_kind === "ieee754-double-bits") {
      const bytes = inputBytes(caseParams, "input");
      if (bytes.length < 8) {
        throw new Refusal("malformed_json", "expected an 8-byte IEEE 754 double");
      }
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const value = view.getFloat64(0, false);
      return okText(jcsNumber(value), "application/json");
    }
    const text = inputText(caseParams, "input");
    if (options.lane === "formatter") {
      return okText(await canon.rubyCanonicalForm("json", text), "application/json");
    }
    if (options.lane === "jcs") {
      return okText(await canon.jcsCanonicalize(text), "application/json");
    }
    return okText(await canon.canonicalForm("json", text), "application/json");
  }

  if (format === "xml") {
    if (options.mode === "exclusive" || options.mode === "subset") {
      return unsupported(`XML canonicalization mode ${options.mode} is not on the TypeScript surface`);
    }
    const text = inputText(caseParams, "input");
    const output = await canon.canonicalForm("xml", text, {
      withComments: options.with_comments ? true : false,
    });
    return okText(output, "application/xml");
  }

  if (format === "html") {
    const text = inputText(caseParams, "input");
    return okText(await canon.canonicalForm("html", text), "text/html");
  }

  if (format === "cbor") {
    const bytes = inputBytes(caseParams, "input");
    return okOutput(await canon.cborCanonicalForm(bytes), "application/cbor");
  }

  if (format === "nquads") {
    const text = inputText(caseParams, "input");
    if (options.output === "identifiers-map") {
      const canonical = await canon.rdfcCanonicalize(text);
      const identifiers = issuedIdentifiersMap(text, canonical);
      return okText(JSON.stringify(identifiers), "application/json");
    }
    return okText(await canon.rdfcCanonicalize(text), "application/n-quads");
  }

  if (format === "toml") {
    return okText(await canon.canonicalForm("toml", inputText(caseParams, "input")), "application/toml");
  }

  if (format === "yaml" || format === "jsonld") {
    return unsupported(`format ${format} is not on the TypeScript surface`);
  }
  return unsupported(`canonicalize format ${JSON.stringify(format)}`);
}

// --- RDFC-1.0 issued identifiers map ---------------------------------------
//
// The corpus identifiers-map output maps each input blank node label to the
// canonical label RDFC-1.0 issued for it. The runtime exposes the canonical
// N-Quads form (rdfcCanonicalize); the label mapping is the unique blank-node
// isomorphism between the input dataset and its canonical form, recovered
// generically from the two quad sets.

function decodeNQuadsEscape(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = text[i + 1];
    i += 1;
    switch (next) {
      case "t": out += "\t"; break;
      case "b": out += "\b"; break;
      case "n": out += "\n"; break;
      case "r": out += "\r"; break;
      case "f": out += "\f"; break;
      case '"': out += '"'; break;
      case "'": out += "'"; break;
      case "\\": out += "\\"; break;
      case "u": {
        out += String.fromCodePoint(parseInt(text.slice(i + 1, i + 5), 16));
        i += 4;
        break;
      }
      case "U": {
        out += String.fromCodePoint(parseInt(text.slice(i + 1, i + 9), 16));
        i += 8;
        break;
      }
      default:
        out += next === undefined ? "" : next;
    }
  }
  return out;
}

// Parses N-Quads text into quads whose terms are either { lit: normalized }
// or { bn: label }. Literals normalize escapes, language tags and datatypes
// so the canonical output and the raw input compare directly.
function parseNQuads(text) {
  const quads = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    let i = 0;
    const len = line.length;
    const skipWs = () => {
      while (i < len && (line[i] === " " || line[i] === "\t")) i += 1;
    };
    const parseIri = () => {
      const start = i;
      i += 1;
      while (i < len && line[i] !== ">") {
        if (line[i] === "\\") i += 1;
        i += 1;
      }
      i += 1;
      const raw = line.slice(start + 1, i - 1);
      return { lit: `<${decodeNQuadsEscape(raw)}>` };
    };
    const parseBlank = () => {
      const start = i + 2;
      i = start;
      while (i < len && !/[\s]/.test(line[i])) {
        // A trailing '.' ends the statement; inside a label it is part of it.
        if (line[i] === "." && (i + 1 >= len || /\s/.test(line[i + 1]))) break;
        i += 1;
      }
      return { bn: line.slice(start, i) };
    };
    const parseLiteral = () => {
      i += 1;
      let value = "";
      while (i < len) {
        if (line[i] === "\\") {
          const next = line[i + 1];
          if (next === "u") {
            value += String.fromCodePoint(parseInt(line.slice(i + 2, i + 6), 16));
            i += 6;
          } else if (next === "U") {
            value += String.fromCodePoint(parseInt(line.slice(i + 2, i + 10), 16));
            i += 10;
          } else {
            value += decodeNQuadsEscape(line.slice(i, i + 2));
            i += 2;
          }
          continue;
        }
        if (line[i] === '"') {
          i += 1;
          break;
        }
        value += line[i];
        i += 1;
      }
      let suffix = "";
      if (i < len && line[i] === "@") {
        const start = i;
        i += 1;
        while (i < len && /[A-Za-z0-9-]/.test(line[i])) i += 1;
        suffix = `@${line.slice(start + 1, i).toLowerCase()}`;
      } else if (line[i] === "^" && line[i + 1] === "^") {
        i += 2;
        if (line[i] === "<") {
          const iri = parseIri();
          suffix = `^^${iri.lit}`;
        } else {
          const bn = parseBlank();
          suffix = `^^_:${bn.bn}`;
        }
      }
      return { lit: `L:${JSON.stringify(value)}${suffix}` };
    };
    const parseTerm = () => {
      skipWs();
      if (line[i] === "<") return parseIri();
      if (line[i] === "_" && line[i + 1] === ":") return parseBlank();
      if (line[i] === '"') return parseLiteral();
      throw new Error(`unexpected N-Quads term at ${i} in ${line.slice(0, 40)}`);
    };
    const subject = parseTerm();
    const predicate = parseTerm();
    const object = parseTerm();
    skipWs();
    let graph = null;
    if (i < len && line[i] !== ".") {
      graph = parseTerm();
    }
    quads.push([subject, predicate, object, graph]);
  }
  return quads;
}

function quadKey(quad, mapBn) {
  return quad
    .map((term) => {
      if (term === null) return "G:default";
      if (term.bn !== undefined) return `B:${mapBn(term.bn)}`;
      return `T:${term.lit}`;
    })
    .join("|");
}

function issuedIdentifiersMap(inputText, canonicalText) {
  const inputQuads = parseNQuads(inputText);
  const outputQuads = parseNQuads(canonicalText);
  const inputBn = new Set();
  const outputBn = new Set();
  for (const quad of inputQuads) {
    for (const term of quad) {
      if (term && term.bn !== undefined) inputBn.add(term.bn);
    }
  }
  for (const quad of outputQuads) {
    for (const term of quad) {
      if (term && term.bn !== undefined) outputBn.add(term.bn);
    }
  }
  if (inputBn.size === 0) return {};
  if (inputBn.size !== outputBn.size) {
    throw new Refusal("malformed_nquads", "canonical form changed the blank-node count");
  }
  const inLabels = [...inputBn].sort();
  const outLabels = [...outputBn].sort();
  const outKeys = new Set(outputQuads.map((quad) => quadKey(quad, (label) => label)));
  const mapping = new Map();
  const used = new Set();
  let result = null;

  const consistent = () => {
    for (const quad of inputQuads) {
      let complete = true;
      for (const term of quad) {
        if (term && term.bn !== undefined && !mapping.has(term.bn)) {
          complete = false;
          break;
        }
      }
      if (!complete) continue;
      if (!outKeys.has(quadKey(quad, (label) => mapping.get(label)))) return false;
    }
    return true;
  };

  const search = (index) => {
    if (result) return;
    if (index === inLabels.length) {
      if (consistent()) {
        result = Object.fromEntries(inLabels.map((label) => [label, mapping.get(label)]));
      }
      return;
    }
    const label = inLabels[index];
    for (const candidate of outLabels) {
      if (used.has(candidate)) continue;
      mapping.set(label, candidate);
      used.add(candidate);
      if (consistent()) search(index + 1);
      used.delete(candidate);
      mapping.delete(label);
      if (result) return;
    }
  };
  search(0);
  if (!result) {
    throw new Refusal("malformed_nquads", "no blank-node isomorphism to the canonical form");
  }
  return result;
}

// --- digest -----------------------------------------------------------------

function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function jwkRequiredMembers(jwk) {
  if (!jwk || typeof jwk !== "object" || Array.isArray(jwk)) {
    throw new Refusal("malformed_json", "JWK must be a JSON object");
  }
  const kty = jwk.kty;
  const required = {
    RSA: ["e", "kty", "n"],
    EC: ["crv", "kty", "x", "y"],
    oct: ["k", "kty"],
    OKP: ["crv", "kty", "x"],
  }[kty];
  if (!required) {
    throw new Refusal("malformed_json", `unsupported JWK key type ${JSON.stringify(kty)}`);
  }
  for (const member of required) {
    if (typeof jwk[member] !== "string") {
      throw new Refusal("malformed_json", `JWK is missing the required member ${member}`);
    }
  }
  return required;
}

async function parseJwk(inputText) {
  // Validating through JCS keeps strict JSON refusals (duplicate keys, lone
  // surrogates, non-finite numbers) consistent with the runtime.
  const canonical = await canon.jcsCanonicalize(inputText);
  return JSON.parse(canonical);
}

async function jwkThumbprintPreimage(inputText) {
  const jwk = await parseJwk(inputText);
  const required = jwkRequiredMembers(jwk);
  const subset = {};
  for (const member of required) subset[member] = jwk[member];
  return canon.jcsCanonicalize(JSON.stringify(subset));
}

async function jwkThumbprint(inputText) {
  const preimage = await jwkThumbprintPreimage(inputText);
  const digest = createHash("sha256").update(preimage, "utf8").digest();
  return Buffer.from(digest).toString("base64url");
}

async function jwsSigningInput(caseParams, options) {
  const headerText = inputText(caseParams, "header");
  const headerCanonical = await canon.jcsCanonicalize(headerText);
  let payloadBytes;
  if (options.payload_kind === "raw") {
    payloadBytes = inputBytes(caseParams, "payload");
  } else {
    const payloadText = inputText(caseParams, "payload");
    const payloadCanonical = await canon.jcsCanonicalize(payloadText);
    payloadBytes = Buffer.from(payloadCanonical, "utf8");
  }
  const headerBytes = Buffer.from(headerCanonical, "utf8");
  return `${b64url(headerBytes)}.${b64url(payloadBytes)}`;
}

async function digest(caseParams) {
  const options = caseParams.options || {};
  if (options.kind === "jwk_thumbprint") {
    const text = inputText(caseParams, "input");
    return okText(await jwkThumbprint(text), "text/plain");
  }
  if (options.kind === "jcs_digest") {
    const text = inputText(caseParams, "input");
    return okText(sha256Hex(await canon.jcsCanonicalize(text)), "text/plain");
  }
  const format = options.format;
  if (!["json", "xml", "html", "toml", "cbor", "nquads"].includes(format)) {
    return unsupported(`digest format ${JSON.stringify(format)} is not on the TypeScript surface`);
  }
  if (options.streaming) {
    const stream = await canon.createDigestStream(format);
    stream.update(inputBytes(caseParams, "input"));
    return okText(stream.finish(), "text/plain");
  }
  if (format === "json") {
    const text = inputText(caseParams, "input");
    if (options.lane === "jcs") {
      return okText(await canon.canonicalDigest("json", text), "text/plain");
    }
    return okText(await canon.rubyCanonicalDigest("json", text), "text/plain");
  }
  if (format === "xml") {
    return okText(await canon.canonicalDigest("xml", inputText(caseParams, "input")), "text/plain");
  }
  if (format === "html") {
    return okText(await canon.canonicalDigest("html", inputText(caseParams, "input")), "text/plain");
  }
  if (format === "toml") {
    return okText(await canon.canonicalDigest("toml", inputText(caseParams, "input")), "text/plain");
  }
  if (format === "cbor") {
    return okText(await canon.cborCanonicalDigest(inputBytes(caseParams, "input")), "text/plain");
  }
  if (format === "nquads") {
    return okText(await canon.rdfcCanonicalDigest(inputText(caseParams, "input")), "text/plain");
  }
  return unsupported(`digest format ${JSON.stringify(format)}`);
}

// --- preimage ---------------------------------------------------------------

async function preimage(caseParams) {
  const options = caseParams.options || {};
  switch (options.kind) {
    case "jcs": {
      const text = inputText(caseParams, "input");
      return okText(await canon.jcsCanonicalize(text), "application/json");
    }
    case "jwk_thumbprint_preimage": {
      const text = inputText(caseParams, "input");
      return okText(await jwkThumbprintPreimage(text), "application/json");
    }
    case "jws_signing_input": {
      return okText(await jwsSigningInput(caseParams, options), "text/plain");
    }
    case "cbor": {
      const bytes = inputBytes(caseParams, "input");
      return okOutput(await canon.cborCanonicalForm(bytes), "application/cbor");
    }
    default:
      return unsupported(`preimage kind ${JSON.stringify(options.kind)}`);
  }
}

// --- verify -----------------------------------------------------------------

async function verify(caseParams) {
  const options = caseParams.options || {};
  const format = options.format;
  if (!["xml", "json", "html"].includes(format)) {
    return unsupported(`verify format ${JSON.stringify(format)} is not on the TypeScript surface`);
  }
  const first = inputText(caseParams, "a");
  const second = inputText(caseParams, "b");
  const result = {};
  for (const name of options.profiles || []) {
    result[name] = await canon.equivalent(format, first, second, { profile: name });
  }
  return okText(JSON.stringify(result), "application/json");
}

// --- diff -------------------------------------------------------------------

function snakeCase(key) {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function semanticNode(node) {
  return {
    label: node.label,
    value: node.value,
    attributes: node.attributes,
    path: node.path,
  };
}

function semanticOperation(operation) {
  const payload = {};
  for (const [key, value] of Object.entries(operation)) {
    if (value === undefined) continue;
    if (key === "changes") {
      const changes = {};
      for (const [changeKey, changeValue] of Object.entries(value)) {
        if (changeValue === undefined) continue;
        changes[snakeCase(changeKey)] = changeValue;
      }
      payload.changes = changes;
    } else if (
      key === "node" ||
      key === "parent" ||
      key === "node1" ||
      key === "node2" ||
      key === "oldParent" ||
      key === "newParent" ||
      key === "targetNode" ||
      key === "sourceNode"
    ) {
      payload[snakeCase(key)] = semanticNode(value);
    } else if (key === "sourceNodes" || key === "targetNodes") {
      payload[snakeCase(key)] = value.map(semanticNode);
    } else {
      payload[snakeCase(key)] = value;
    }
  }
  return payload;
}

function semanticPayload(result) {
  const statistics = result.statistics;
  return {
    equivalent: result.equivalent,
    operations: result.operations.map(semanticOperation),
    differences: result.differences.map((difference) => ({
      path: difference.path,
      dimension: difference.dimension,
      reason: difference.reason,
      normative: difference.normative,
      serialized_before: difference.serializedBefore,
      serialized_after: difference.serializedAfter,
      attributes_before: difference.attributesBefore,
      attributes_after: difference.attributesAfter,
    })),
    statistics: {
      tree1_nodes: statistics.tree1Nodes,
      tree2_nodes: statistics.tree2Nodes,
      hash_matches: statistics.hashMatches,
      similarity_matches: statistics.similarityMatches,
      propagation_matches: statistics.propagationMatches,
      total_matches: statistics.totalMatches,
      match_ratio_tree1: statistics.matchRatioTree1,
      match_ratio_tree2: statistics.matchRatioTree2,
      phases_executed: statistics.phasesExecuted,
    },
    matches: result.matches
      .map((match) => ({
        a: match.a,
        b: match.b,
        a_label: match.aLabel,
        b_label: match.bLabel,
      }))
      .sort((left, right) =>
        left.a < right.a ? -1 : left.a > right.a ? 1 : left.b < right.b ? -1 : left.b > right.b ? 1 : 0,
      ),
  };
}

function matchOptions(match) {
  if (!match) return undefined;
  const out = {};
  for (const [key, value] of Object.entries(match)) {
    const camel = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    out[camel] = value;
  }
  return out;
}

function compareOptions(options, forSemantic) {
  const result = {};
  if (options.profile !== undefined) result.profile = options.profile;
  if (options.match !== undefined) {
    result.match = matchOptions(options.match);
  }
  if (forSemantic) {
    const semanticKeys = {
      similarity_threshold: "similarityThreshold",
      hash_matching: "hashMatching",
      similarity_matching: "similarityMatching",
      propagation: "propagation",
      match_by: "matchBy",
      rename_detection: "renameDetection",
      rename_threshold: "renameThreshold",
      move_matching: "moveMatching",
      max_node_count: "maxNodeCount",
    };
    for (const [key, camel] of Object.entries(semanticKeys)) {
      if (options[key] !== undefined) result[camel] = options[key];
    }
  }
  return result;
}

async function diff(caseParams) {
  const options = caseParams.options || {};
  const format = options.format;
  if (!["xml", "json", "html", "toml"].includes(format)) {
    return unsupported(`diff format ${JSON.stringify(format)} is not on the TypeScript surface`);
  }
  const first = inputText(caseParams, "a");
  const second = inputText(caseParams, "b");
  if (options.algorithm === "semantic") {
    const opts = compareOptions(options, true);
    const result = await canon.semanticDiff(format, first, second, opts);
    return okText(JSON.stringify(semanticPayload(result)), "application/json");
  }
  const opts = compareOptions(options, false);
  const result = await canon.diff(format, first, second, opts);
  const payload = {
    equivalent: result.equivalent,
    differences: result.differences.map((difference) => ({
      path: difference.path,
      code: difference.code,
      dimension: null,
    })),
  };
  return okText(JSON.stringify(payload), "application/json");
}

// --- patch / merge ----------------------------------------------------------

function mediaForFormat(format) {
  switch (format) {
    case "json": return "application/json";
    case "xml": return "application/xml";
    case "yaml": return "application/yaml";
    case "toml": return "application/toml";
    default: return "application/octet-stream";
  }
}

async function patch(caseParams) {
  const options = caseParams.options || {};
  const format = options.format;
  if (!["json", "xml", "toml"].includes(format)) {
    return unsupported(`patch format ${JSON.stringify(format)} is not on the TypeScript surface`);
  }
  if (options.kind === "generate") {
    const from = inputText(caseParams, "from");
    const to = inputText(caseParams, "to");
    const result = await canon.patchGenerate(format, from, to);
    return okText(result, format === "xml" ? "application/xml" : "application/json");
  }
  if (options.kind === "apply") {
    const document = inputText(caseParams, "document");
    const patchText = inputText(caseParams, "patch");
    const result = await canon.patchApply(format, document, patchText);
    return okText(result, mediaForFormat(format));
  }
  return unsupported(`patch kind ${JSON.stringify(options.kind)}`);
}

async function merge(caseParams) {
  const options = caseParams.options || {};
  const format = options.format;
  if (!["json"].includes(format)) {
    return unsupported(`merge format ${JSON.stringify(format)} is not on the TypeScript surface`);
  }
  if (options.kind === "merge_patch_apply") {
    const target = inputText(caseParams, "target");
    const patchText = inputText(caseParams, "patch");
    return okText(await canon.mergePatch(format, target, patchText), mediaForFormat(format));
  }
  if (options.kind === "merge_patch_generate") {
    const from = inputText(caseParams, "from");
    const to = inputText(caseParams, "to");
    return okText(await canon.mergeGenerate(format, from, to), "application/json");
  }
  return unsupported(`merge kind ${JSON.stringify(options.kind)}`);
}

// --- dispatch ---------------------------------------------------------------

async function execute(caseParams) {
  try {
    switch (caseParams.operation) {
      case "canonicalize": return await canonicalize(caseParams);
      case "digest": return await digest(caseParams);
      case "preimage": return await preimage(caseParams);
      case "verify": return await verify(caseParams);
      case "diff": return await diff(caseParams);
      case "patch": return await patch(caseParams);
      case "merge": return await merge(caseParams);
      default:
        return unsupported(`operation ${JSON.stringify(caseParams.operation)}`);
    }
  } catch (error) {
    return mapError(error);
  }
}

// --- JSON-RPC loop ----------------------------------------------------------

function write(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function respond(id, result) {
  write({ jsonrpc: "2.0", id, result });
}

function respondError(id, code, message) {
  write({ jsonrpc: "2.0", id, error: { code, message } });
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const rawLine of rl) {
  const line = rawLine.trim();
  if (!line) continue;
  let request;
  try {
    request = JSON.parse(line);
  } catch (error) {
    respondError(null, -32700, `parse error: ${error.message}`);
    continue;
  }
  const id = request.id;
  const method = request.method;
  const params = request.params || {};
  if (method === "initialize") {
    respond(id, {
      protocol: PROTOCOL,
      implementation: IMPLEMENTATION,
      capabilities: CAPABILITIES,
    });
  } else if (method === "execute") {
    respond(id, await execute(params.case || {}));
  } else if (method === "shutdown") {
    respond(id, null);
    break;
  } else {
    respondError(id, -32601, `unknown method ${JSON.stringify(method)}`);
  }
}
