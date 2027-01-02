// The TypeScript runtime of the canon contract: a typed, environment-
// aware binding over the canon-rs wasm bundle (scripts/fetch-wasm.sh
// pins the canon-rs release; .pin records it). Node reads the wasm
// file, browsers let the bundler resolve the URL. One implementation
// in Rust, the same canonical bytes and the same answers as the Ruby
// gem, the Rust crate and the Python runtime.
import {
  agent_card_canonical_payload as wasmAgentCardCanonicalPayload,
  agent_card_sign as wasmAgentCardSign,
  agent_card_verify as wasmAgentCardVerify,
  c2pa_claim_cbor as wasmC2paClaimCbor,
  c2pa_claim_digest as wasmC2paClaimDigest,
  c2pa_sig_structure as wasmC2paSigStructure,
  c2pa_sign_claim as wasmC2paSignClaim,
  c2pa_verify_claim as wasmC2paVerifyClaim,
  canonical_bytes as wasmCanonicalBytes,
  canonical_digest as wasmCanonicalDigest,
  canonical_form as wasmCanonicalForm,
  CanonicalStream as wasmCanonicalStream,
  cbor_canonical_digest as wasmCborCanonicalDigest,
  cbor_canonical_form as wasmCborCanonicalForm,
  cbor_diff as wasmCborDiff,
  cbor_equivalent as wasmCborEquivalent,
  cborld_decode as wasmCborldDecode,
  cborld_encode as wasmCborldEncode,
  cose_protected_header_encode as wasmCoseProtectedHeaderEncode,
  cose_sig_structure as wasmCoseSigStructure,
  cose_sign1_create as wasmCoseSign1Create,
  cose_sign1_verify as wasmCoseSign1Verify,
  cose_sign1_verify_detached as wasmCoseSign1VerifyDetached,
  data_integrity_create_proof as wasmDataIntegrityCreateProof,
  data_integrity_hash_data as wasmDataIntegrityHashData,
  data_integrity_hash_data_hex as wasmDataIntegrityHashDataHex,
  data_integrity_proof_configuration as wasmDataIntegrityProofConfiguration,
  data_integrity_transformed_document as wasmDataIntegrityTransformedDocument,
  data_integrity_verify_proof as wasmDataIntegrityVerifyProof,
  default as wasmInit,
  diff as wasmDiff,
  diff_options as wasmDiffOptions,
  DigestStream as wasmDigestStream,
  equivalent as wasmEquivalent,
  equivalent_options as wasmEquivalentOptions,
  initSync,
  jcs_canonicalize as wasmJcsCanonicalize,
  jsonl_canonical_digest as wasmJsonlCanonicalDigest,
  jsonl_canonical_form as wasmJsonlCanonicalForm,
  jsonl_digests as wasmJsonlDigests,
  jsonl_equivalent as wasmJsonlEquivalent,
  jsonld_canonical_digest as wasmJsonldCanonicalDigest,
  jsonld_canonical_rdf as wasmJsonldCanonicalRdf,
  jsonld_equivalent as wasmJsonldEquivalent,
  jws_decode_protected_header as wasmJwsDecodeProtectedHeader,
  jws_encode_protected_header as wasmJwsEncodeProtectedHeader,
  jws_sign as wasmJwsSign,
  jws_sign_bytes as wasmJwsSignBytes,
  jws_signing_input as wasmJwsSigningInput,
  jws_signing_input_bytes as wasmJwsSigningInputBytes,
  jws_verify as wasmJwsVerify,
  jws_verify_bytes as wasmJwsVerifyBytes,
  merge as wasmMerge,
  merge_generate as wasmMergeGenerate,
  merge_options as wasmMergeOptions,
  merge_patch as wasmMergePatch,
  patch_apply as wasmPatchApply,
  patch_generate as wasmPatchGenerate,
  pq_delegation_canonical_bytes as wasmPqDelegationCanonicalBytes,
  pq_delegation_composite_kid as wasmPqDelegationCompositeKid,
  pq_delegation_preimage as wasmPqDelegationPreimage,
  pq_delegation_preimage_hex as wasmPqDelegationPreimageHex,
  pq_delegation_sign as wasmPqDelegationSign,
  pq_delegation_verify as wasmPqDelegationVerify,
  rdfc_canonical_digest as wasmRdfcCanonicalDigest,
  rdfc_canonicalize as wasmRdfcCanonicalize,
  rdfc_diff as wasmRdfcDiff,
  rdfc_equivalent as wasmRdfcEquivalent,
  ruby_canonical_digest as wasmRubyCanonicalDigest,
  ruby_canonical_form as wasmRubyCanonicalForm,
  scitt_consistency_proof_content as wasmScittConsistencyProofContent,
  scitt_consistency_receipt as wasmScittConsistencyReceipt,
  scitt_consistency_receipt_sig_structure as wasmScittConsistencyReceiptSigStructure,
  scitt_inclusion_proof_content as wasmScittInclusionProofContent,
  scitt_inclusion_receipt as wasmScittInclusionReceipt,
  scitt_inclusion_receipt_sig_structure as wasmScittInclusionReceiptSigStructure,
  scitt_signed_statement as wasmScittSignedStatement,
  scitt_signed_statement_sig_structure as wasmScittSignedStatementSigStructure,
  scitt_verify_receipt as wasmScittVerifyReceipt,
  scitt_verify_receipt_detached as wasmScittVerifyReceiptDetached,
  scitt_verify_signed_statement as wasmScittVerifySignedStatement,
  scitt_verify_signed_statement_detached as wasmScittVerifySignedStatementDetached,
  semantic_diff as wasmSemanticDiff,
  semantic_diff_options as wasmSemanticDiffOptions,
  semantic_equivalent as wasmSemanticEquivalent,
  signed_receipt_content_id as wasmSignedReceiptContentId,
  signed_receipt_sign as wasmSignedReceiptSign,
  signed_receipt_signature_preimage as wasmSignedReceiptSignaturePreimage,
  signed_receipt_verify as wasmSignedReceiptVerify,
  version as wasmVersion,
  xml_c14n_subset as wasmXmlC14nSubset,
  xml_excl_c14n as wasmXmlExclC14n,
  yaml_multidoc_canonical_digest as wasmYamlMultidocCanonicalDigest,
  yaml_multidoc_canonical_form as wasmYamlMultidocCanonicalForm,
  yaml_multidoc_digests as wasmYamlMultidocDigests,
  yaml_multidoc_equivalent as wasmYamlMultidocEquivalent,
  type InitInput,
  type InitOutput,
} from "../vendor/canon-wasm/canon_rs.js";
import { readWasmBytes } from "./wasm-bytes.js";

/** Document formats of the canon contract. `yaml` is refused in the wasm
 * bundle (the yeptris engine has no freestanding wasm build); TOML is
 * carried in the bundle through teptris's freestanding wasm build. */
export type Format =
  | "xml"
  | "json"
  | "yaml"
  | "toml"
  | "string"
  | "html"
  | "html4"
  | "html5";

/** Ruby Canon's named match profiles. `rendered` is XML/HTML only;
 * `html4`/`html5` are HTML only. */
export type Profile = "default" | "strict" | "rendered" | "spec_friendly" | "content_only" | "html4" | "html5";

export interface CanonicalizeOptions {
  /** XML only: keep comment nodes in the canonical form (the canonical
   * digest shape drops them). */
  withComments?: boolean;
}

/** Options for W3C Exclusive XML Canonicalization (`xmlExclusiveC14n`):
 * `inclusiveNsPrefixes` is the InclusiveNamespaces PrefixList
 * (`#default` or bare prefixes; a trailing `:` is accepted spelling)
 * and `xpath` is the C14N selection expression (omit or pass `null` for
 * the whole document). */
export interface ExclusiveC14nOptions extends CanonicalizeOptions {
  inclusiveNsPrefixes?: string[];
  xpath?: string | null;
}

/** Options for JSON Lines streams (`jsonlCanonicalForm`,
 * `jsonlCanonicalDigest`, `jsonlEquivalent`). */
export interface JsonlOptions {
  /** Sorted-set dataset mode: records compare as a bytewise-sorted
   * multiset. `false` (the default) is order-sensitive. */
  sorted?: boolean;
}

/** Per-dimension match option overrides applied over the profile's
 * defaults (Ruby Canon's `match:` hash). XML and HTML take the XML
 * dimensions; JSON takes `key_order`. Unknown keys or values for the
 * compared format are refused with an Error. */
export interface MatchOptions {
  /** XML/HTML: how text content is compared. */
  text_content?: "strict" | "normalize";
  /** XML/HTML: how attribute values are compared. */
  attribute_values?: "strict" | "normalize";
  /** XML/HTML: whether attribute order matters. */
  attribute_order?: "strict" | "ignore";
  /** XML/HTML: whether child element position matters. */
  element_position?: "strict" | "ignore";
  /** XML/HTML: whether comment nodes matter. */
  comments?: "strict" | "ignore";
  /** XML/HTML: whether namespace prefixes are significant. */
  namespace_prefix?: "significant" | "ignore";
  /** XML/HTML: canonicalize both inputs before comparing. */
  canonicalize_first?: boolean;
  /** JSON: whether object key order matters. */
  key_order?: "strict" | "ignore";
}

export interface CompareOptions {
  profile?: Profile;
}

/** Options for `equivalent` and `diff`: a profile plus optional
 * per-dimension `match` overrides. */
export interface MatchCompareOptions extends CompareOptions {
  /** Per-dimension overrides merged over the profile's defaults. */
  match?: MatchOptions;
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

/** Options for the structural three-way merge (`merge`, `mergeOptions`). */
export interface MergeOptions {
  /** XML/HTML only: the identity attribute aligning keyed elements
   * (`xml:id` for XML and `id` for HTML by default). `null` selects the
   * format default; `""` disables identity alignment. */
  identityAttribute?: string | null;
}

/** One node summarized in a semantic operation (`TreeNode` projection:
 * label, value, attributes and the one-based sibling `path`). */
export interface SemanticNode {
  label: string;
  value: string | null;
  attributes: Record<string, string>;
  path: string;
}

/** A label change (`old` → `new`). */
export interface SemanticLabelChange {
  old: string;
  new: string;
}

/** A value change (`old` → `new`; `null` when that side carries no
 * value). */
export interface SemanticValueChange {
  old: string | null;
  new: string | null;
}

/** An attribute map change. */
export interface SemanticAttributeChange {
  old: Record<string, string>;
  new: Record<string, string>;
}

/** An attribute order change (attribute names in document order). */
export interface SemanticAttributeOrderChange {
  old: string[];
  new: string[];
}

/** The aspects changed by a semantic `update` operation; only the
 * changed aspects appear. */
export interface SemanticChanges {
  label?: SemanticLabelChange;
  value?: SemanticValueChange;
  attributes?: SemanticAttributeChange;
  attributeOrder?: SemanticAttributeOrderChange;
}

/** The eight semantic operation types (Ruby `Operation::TYPES`). */
export type SemanticOperationType =
  | "insert"
  | "delete"
  | "update"
  | "move"
  | "merge"
  | "split"
  | "upgrade"
  | "downgrade";

/** One semantic tree operation. Which fields appear depends on `type`:
 * `insert`/`delete` carry `node`, `parent`, `position`, `path` and
 * `content`; `update` carries `node1`, `node2`, `changes`, `path`,
 * `oldContent` and `newContent`; `move` carries `node1`, `node2`,
 * `oldParent`, `newParent`, `oldPosition`, `newPosition`, `oldPath`
 * and `newPath`; `merge` carries `sourceNodes`, `targetNode` and
 * `mergedFrom`; `split` carries `sourceNode`, `targetNodes` and
 * `splitInto`; `upgrade`/`downgrade` carry `node1`, `node2`,
 * `fromDepth`, `toDepth`, `promotedBy` and `demotedBy`. */
export interface SemanticOperation {
  type: SemanticOperationType;
  node?: SemanticNode;
  parent?: SemanticNode;
  position?: number;
  path?: string;
  content?: string;
  node1?: SemanticNode;
  node2?: SemanticNode;
  changes?: SemanticChanges;
  oldContent?: string;
  newContent?: string;
  oldParent?: SemanticNode;
  newParent?: SemanticNode;
  oldPosition?: number;
  newPosition?: number;
  oldPath?: string;
  newPath?: string;
  sourceNodes?: SemanticNode[];
  targetNode?: SemanticNode;
  mergedFrom?: string[];
  sourceNode?: SemanticNode;
  targetNodes?: SemanticNode[];
  splitInto?: string[];
  fromDepth?: number;
  toDepth?: number;
  promotedBy?: number;
  demotedBy?: number;
}

/** One difference produced by the semantic algorithm (Ruby `DiffNode`
 * serializable surface). `attributesBefore`/`attributesAfter` are
 * `null` when that side is absent. */
export interface SemanticDifference {
  path: string | null;
  dimension: string;
  reason: string;
  normative: boolean;
  serializedBefore: string | null;
  serializedAfter: string | null;
  attributesBefore: Record<string, string> | null;
  attributesAfter: Record<string, string> | null;
}

/** Matching statistics of a semantic diff (the Ruby
 * `tree_diff_statistics` keys). */
export interface SemanticStatistics {
  tree1Nodes: number;
  tree2Nodes: number;
  hashMatches: number;
  similarityMatches: number;
  propagationMatches: number;
  totalMatches: number;
  matchRatioTree1: number;
  matchRatioTree2: number;
  phasesExecuted: string[];
}

/** One matched node pair (paths use the one-based `TreeNode#xpath`
 * shape). */
export interface SemanticMatch {
  a: string;
  b: string;
  aLabel: string;
  bLabel: string;
}

/** canon-rs's extra matcher phase counters (kept out of the Ruby
 * `statistics` object). */
export interface SemanticMatcherStatistics {
  keyedMatches: number;
  lcsMatches: number;
  moveMatches: number;
  renameMatches: number;
}

/** The result of the semantic tree diff (`semanticDiff`,
 * `semanticDiffOptions`). */
export interface SemanticDiffResult {
  format: Format;
  algorithm: "semantic";
  profile: Profile;
  profileDefinition: string | null;
  /** True when no normative difference exists. */
  equivalent: boolean;
  summary: string;
  differences: SemanticDifference[];
  operations: SemanticOperation[];
  statistics: SemanticStatistics;
  matches: SemanticMatch[];
  matcher: SemanticMatcherStatistics;
  isEquivalent(): boolean;
  /** The differences that affect equivalence. */
  normativeDifferences(): SemanticDifference[];
  /** The differences tracked but excluded from equivalence. */
  informativeDifferences(): SemanticDifference[];
}

/** Custom match-option overrides for XML/HTML semantic comparison (the
 * profile's dimension behaviors; the corpus `match` object). */
export interface SemanticMatchOptions {
  comments?: "strict" | "ignore";
  attributeOrder?: "strict" | "ignore";
  attributeValues?: "strict" | "normalize";
  textContent?: "strict" | "normalize";
  elementPosition?: "strict" | "ignore";
}

/** Options of the semantic tree diff. `profile` selects the match
 * profile; `similarityThreshold`, `hashMatching`,
 * `similarityMatching`, `propagation`, `matchBy` (an XML/HTML attribute
 * name such as `"id"` or `"@id"`, or a JSON/YAML field path such as
 * `"metadata.name"`), `renameDetection`, `renameThreshold`,
 * `moveMatching`, `maxNodeCount` and `match` are the typed spellings of
 * the bundle's snake_case JSON options keys. */
export interface SemanticDiffOptions extends CompareOptions {
  similarityThreshold?: number;
  hashMatching?: boolean;
  similarityMatching?: boolean;
  propagation?: boolean;
  matchBy?: string;
  renameDetection?: boolean;
  renameThreshold?: number;
  moveMatching?: boolean;
  maxNodeCount?: number;
  match?: SemanticMatchOptions;
}

/** Kind of one CBOR data-model difference (`CborDifference.kind`). */
export type CborDifferenceKind = "missing_node" | "extra_node" | "type_mismatch" | "value_mismatch";

/** One difference between two CBOR documents over the data model.
 * `path` is `""` for the root, `/N` for an array index, `/key` for a
 * text map key (RFC 6901 escaped) and `/<diagnostic>` for a key of any
 * other type; `valueA`/`valueB` are the diagnostic notation of the item
 * on that side (`null` when the item is absent). */
export interface CborDifference {
  path: string;
  kind: CborDifferenceKind;
  message: string;
  valueA: string | null;
  valueB: string | null;
}

/** The result of comparing two CBOR documents (`cborDiff`). Maps
 * compare key-order-insensitively, all NaNs are equal, `-0.0` and
 * `+0.0` are distinct and integers and floats are different types. */
export interface CborDiffResult {
  /** True when the two documents share one deterministic encoding. */
  equivalent: boolean;
  differences: CborDifference[];
  isEquivalent(): boolean;
}

/** Kind of one RDF dataset difference (`RdfcDifference.kind`). */
export type RdfcDifferenceKind = "missing_quad" | "extra_quad";

/** One statement-level difference between two RDF datasets, expressed
 * over their canonical N-Quads forms (blank nodes carry the canonical
 * `c14n` labels). `graph` is `""` for the default graph, otherwise the
 * canonical N-Quads graph term (`<iri>` or `_:c14nN`); `statement` is
 * the canonical N-Quads statement without the trailing newline. */
export interface RdfcDifference {
  graph: string;
  kind: RdfcDifferenceKind;
  message: string;
  statement: string;
}

/** The result of comparing two RDF datasets (`rdfcDiff`). */
export interface RdfcDiffResult {
  /** True when the datasets are isomorphic (same canonical N-Quads). */
  equivalent: boolean;
  differences: RdfcDifference[];
  isEquivalent(): boolean;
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

interface RawCborDifference {
  path: string;
  kind: string;
  message: string;
  value_a: string | null;
  value_b: string | null;
}

interface RawCborDiffResult {
  equivalent: boolean;
  differences: RawCborDifference[];
}

interface RawRdfcDifference {
  graph: string;
  kind: string;
  message: string;
  statement: string;
}

interface RawRdfcDiffResult {
  equivalent: boolean;
  differences: RawRdfcDifference[];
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

function toCborDiffResult(raw: RawCborDiffResult): CborDiffResult {
  const differences: CborDifference[] = raw.differences.map((difference) => ({
    path: difference.path,
    kind: difference.kind as CborDifferenceKind,
    message: difference.message,
    valueA: difference.value_a,
    valueB: difference.value_b,
  }));
  return {
    equivalent: raw.equivalent,
    differences,
    isEquivalent: () => raw.equivalent,
  };
}

function toRdfcDiffResult(raw: RawRdfcDiffResult): RdfcDiffResult {
  const differences: RdfcDifference[] = raw.differences.map((difference) => ({
    graph: difference.graph,
    kind: difference.kind as RdfcDifferenceKind,
    message: difference.message,
    statement: difference.statement,
  }));
  return {
    equivalent: raw.equivalent,
    differences,
    isEquivalent: () => raw.equivalent,
  };
}

interface RawSemanticNode {
  label: string;
  value: string | null;
  attributes: Record<string, string>;
  path: string;
}

interface RawSemanticChanges {
  label?: { old: string; new: string };
  value?: { old: string | null; new: string | null };
  attributes?: { old: Record<string, string>; new: Record<string, string> };
  attribute_order?: { old: string[]; new: string[] };
}

interface RawSemanticOperation {
  type: SemanticOperationType;
  node?: RawSemanticNode;
  parent?: RawSemanticNode;
  position?: number;
  path?: string;
  content?: string;
  node1?: RawSemanticNode;
  node2?: RawSemanticNode;
  changes?: RawSemanticChanges;
  old_content?: string;
  new_content?: string;
  old_parent?: RawSemanticNode;
  new_parent?: RawSemanticNode;
  old_position?: number;
  new_position?: number;
  old_path?: string;
  new_path?: string;
  source_nodes?: RawSemanticNode[];
  target_node?: RawSemanticNode;
  merged_from?: string[];
  source_node?: RawSemanticNode;
  target_nodes?: RawSemanticNode[];
  split_into?: string[];
  from_depth?: number;
  to_depth?: number;
  promoted_by?: number;
  demoted_by?: number;
}

interface RawSemanticDifference {
  path: string | null;
  dimension: string;
  reason: string;
  normative: boolean;
  serialized_before: string | null;
  serialized_after: string | null;
  attributes_before: Record<string, string> | null;
  attributes_after: Record<string, string> | null;
}

interface RawSemanticStatistics {
  tree1_nodes: number;
  tree2_nodes: number;
  hash_matches: number;
  similarity_matches: number;
  propagation_matches: number;
  total_matches: number;
  match_ratio_tree1: number;
  match_ratio_tree2: number;
  phases_executed: string[];
}

interface RawSemanticMatch {
  a: string;
  b: string;
  a_label: string;
  b_label: string;
}

interface RawSemanticMatcher {
  keyed_matches: number;
  lcs_matches: number;
  move_matches: number;
  rename_matches: number;
}

interface RawSemanticResult {
  format: string;
  algorithm: string;
  profile: string;
  profile_definition: string | null;
  equivalent: boolean;
  summary: string;
  differences: RawSemanticDifference[];
  operations: RawSemanticOperation[];
  statistics: RawSemanticStatistics;
  matches: RawSemanticMatch[];
  matcher: RawSemanticMatcher;
}

function toSemanticNode(raw: RawSemanticNode): SemanticNode {
  return { label: raw.label, value: raw.value, attributes: raw.attributes, path: raw.path };
}

function toSemanticChanges(raw: RawSemanticChanges): SemanticChanges {
  const changes: SemanticChanges = {};
  if (raw.label !== undefined) changes.label = { old: raw.label.old, new: raw.label.new };
  if (raw.value !== undefined) changes.value = { old: raw.value.old, new: raw.value.new };
  if (raw.attributes !== undefined) {
    changes.attributes = { old: raw.attributes.old, new: raw.attributes.new };
  }
  if (raw.attribute_order !== undefined) {
    changes.attributeOrder = { old: raw.attribute_order.old, new: raw.attribute_order.new };
  }
  return changes;
}

function toSemanticOperation(raw: RawSemanticOperation): SemanticOperation {
  const operation: SemanticOperation = { type: raw.type };
  if (raw.node !== undefined) operation.node = toSemanticNode(raw.node);
  if (raw.parent !== undefined) operation.parent = toSemanticNode(raw.parent);
  if (raw.position !== undefined) operation.position = raw.position;
  if (raw.path !== undefined) operation.path = raw.path;
  if (raw.content !== undefined) operation.content = raw.content;
  if (raw.node1 !== undefined) operation.node1 = toSemanticNode(raw.node1);
  if (raw.node2 !== undefined) operation.node2 = toSemanticNode(raw.node2);
  if (raw.changes !== undefined) operation.changes = toSemanticChanges(raw.changes);
  if (raw.old_content !== undefined) operation.oldContent = raw.old_content;
  if (raw.new_content !== undefined) operation.newContent = raw.new_content;
  if (raw.old_parent !== undefined) operation.oldParent = toSemanticNode(raw.old_parent);
  if (raw.new_parent !== undefined) operation.newParent = toSemanticNode(raw.new_parent);
  if (raw.old_position !== undefined) operation.oldPosition = raw.old_position;
  if (raw.new_position !== undefined) operation.newPosition = raw.new_position;
  if (raw.old_path !== undefined) operation.oldPath = raw.old_path;
  if (raw.new_path !== undefined) operation.newPath = raw.new_path;
  if (raw.source_nodes !== undefined) operation.sourceNodes = raw.source_nodes.map(toSemanticNode);
  if (raw.target_node !== undefined) operation.targetNode = toSemanticNode(raw.target_node);
  if (raw.merged_from !== undefined) operation.mergedFrom = raw.merged_from;
  if (raw.source_node !== undefined) operation.sourceNode = toSemanticNode(raw.source_node);
  if (raw.target_nodes !== undefined) operation.targetNodes = raw.target_nodes.map(toSemanticNode);
  if (raw.split_into !== undefined) operation.splitInto = raw.split_into;
  if (raw.from_depth !== undefined) operation.fromDepth = raw.from_depth;
  if (raw.to_depth !== undefined) operation.toDepth = raw.to_depth;
  if (raw.promoted_by !== undefined) operation.promotedBy = raw.promoted_by;
  if (raw.demoted_by !== undefined) operation.demotedBy = raw.demoted_by;
  return operation;
}

function toSemanticDifference(raw: RawSemanticDifference): SemanticDifference {
  return {
    path: raw.path,
    dimension: raw.dimension,
    reason: raw.reason,
    normative: raw.normative,
    serializedBefore: raw.serialized_before,
    serializedAfter: raw.serialized_after,
    attributesBefore: raw.attributes_before,
    attributesAfter: raw.attributes_after,
  };
}

function toSemanticResult(raw: RawSemanticResult): SemanticDiffResult {
  const differences = raw.differences.map(toSemanticDifference);
  return {
    format: raw.format as Format,
    algorithm: raw.algorithm as "semantic",
    profile: raw.profile as Profile,
    profileDefinition: raw.profile_definition,
    equivalent: raw.equivalent,
    summary: raw.summary,
    differences,
    operations: raw.operations.map(toSemanticOperation),
    statistics: {
      tree1Nodes: raw.statistics.tree1_nodes,
      tree2Nodes: raw.statistics.tree2_nodes,
      hashMatches: raw.statistics.hash_matches,
      similarityMatches: raw.statistics.similarity_matches,
      propagationMatches: raw.statistics.propagation_matches,
      totalMatches: raw.statistics.total_matches,
      matchRatioTree1: raw.statistics.match_ratio_tree1,
      matchRatioTree2: raw.statistics.match_ratio_tree2,
      phasesExecuted: raw.statistics.phases_executed,
    },
    matches: raw.matches.map((match) => ({
      a: match.a,
      b: match.b,
      aLabel: match.a_label,
      bLabel: match.b_label,
    })),
    matcher: {
      keyedMatches: raw.matcher.keyed_matches,
      lcsMatches: raw.matcher.lcs_matches,
      moveMatches: raw.matcher.move_matches,
      renameMatches: raw.matcher.rename_matches,
    },
    isEquivalent: () => raw.equivalent,
    normativeDifferences: () => differences.filter((d) => d.normative),
    informativeDifferences: () => differences.filter((d) => !d.normative),
  };
}

const semanticExtendedOptionKeys: (keyof SemanticDiffOptions)[] = [
  "similarityThreshold",
  "hashMatching",
  "similarityMatching",
  "propagation",
  "matchBy",
  "renameDetection",
  "renameThreshold",
  "moveMatching",
  "maxNodeCount",
  "match",
];

function semanticOptionsJson(options: SemanticDiffOptions): string {
  const payload: Record<string, unknown> = {};
  if (options.profile !== undefined) payload.profile = options.profile;
  if (options.similarityThreshold !== undefined) {
    payload.similarity_threshold = options.similarityThreshold;
  }
  if (options.hashMatching !== undefined) payload.hash_matching = options.hashMatching;
  if (options.similarityMatching !== undefined) {
    payload.similarity_matching = options.similarityMatching;
  }
  if (options.propagation !== undefined) payload.propagation = options.propagation;
  if (options.matchBy !== undefined) payload.match_by = options.matchBy;
  if (options.renameDetection !== undefined) payload.rename_detection = options.renameDetection;
  if (options.renameThreshold !== undefined) payload.rename_threshold = options.renameThreshold;
  if (options.moveMatching !== undefined) payload.move_matching = options.moveMatching;
  if (options.maxNodeCount !== undefined) payload.max_node_count = options.maxNodeCount;
  if (options.match !== undefined) {
    const match: Record<string, string> = {};
    if (options.match.comments !== undefined) match.comments = options.match.comments;
    if (options.match.attributeOrder !== undefined) {
      match.attribute_order = options.match.attributeOrder;
    }
    if (options.match.attributeValues !== undefined) {
      match.attribute_values = options.match.attributeValues;
    }
    if (options.match.textContent !== undefined) {
      match.text_content = options.match.textContent;
    }
    if (options.match.elementPosition !== undefined) {
      match.element_position = options.match.elementPosition;
    }
    payload.match = match;
  }
  return JSON.stringify(payload);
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

/** W3C Exclusive XML Canonicalization (REC xml-exc-c14n), whole
 * document or an XPath-selected subset. `inclusiveNsPrefixes` is the
 * InclusiveNamespaces PrefixList (`#default` or bare prefixes) and
 * `xpath` the C14N selection expression (omit or pass `null` for the
 * whole document). Comments are dropped unless `withComments`. Refuses
 * relative namespace URIs, malformed XML and invalid XPath predicate
 * expressions with a CanonError. */
export async function xmlExclusiveC14n(
  xml: string,
  options: ExclusiveC14nOptions = {},
): Promise<string> {
  await init();
  return wrap(() =>
    wasmXmlExclC14n(
      xml,
      options.withComments ?? false,
      options.inclusiveNsPrefixes ?? [],
      options.xpath ?? null,
    ),
  );
}

/** W3C Canonical XML 1.1 node-set (subset) canonicalization selected
 * by an XPath expression; comments are dropped unless `withComments`.
 * Refuses relative namespace URIs, malformed XML and invalid XPath
 * selections with a CanonError. */
export async function xmlC14nSubset(
  xml: string,
  xpath: string,
  options: CanonicalizeOptions = {},
): Promise<string> {
  await init();
  return wrap(() => wasmXmlC14nSubset(xml, xpath, options.withComments ?? false));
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
 * profile (the format's default when omitted) and optional per-dimension
 * `match` overrides. */
export async function equivalent(
  format: Format,
  first: string,
  second: string,
  options: MatchCompareOptions = {},
): Promise<boolean> {
  await init();
  if (options.match !== undefined) {
    return wrap(() => wasmEquivalentOptions(format, first, second, compareOptionsJson(options)));
  }
  return wrap(() => wasmEquivalent(format, first, second, options.profile ?? "default"));
}

/** The structured comparison of `first` and `second` under the profile
 * (the format's default when omitted) and optional per-dimension `match`
 * overrides. */
export async function diff(
  format: Format,
  first: string,
  second: string,
  options: MatchCompareOptions = {},
): Promise<ComparisonResult> {
  await init();
  if (options.match !== undefined) {
    return wrap(() =>
      toResult(JSON.parse(wasmDiffOptions(format, first, second, compareOptionsJson(options))) as RawComparison),
    );
  }
  return wrap(() => toResult(JSON.parse(wasmDiff(format, first, second, options.profile ?? "default")) as RawComparison));
}

function compareOptionsJson(options: MatchCompareOptions): string {
  const payload: { profile: Profile; match?: MatchOptions } = { profile: options.profile ?? "default" };
  if (options.match !== undefined) payload.match = options.match;
  return JSON.stringify(payload);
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
 * three sides' values. `format` supports `json` and `xml`/`html`/
 * `html4`/`html5`; YAML is refused in the wasm bundle. XML and HTML
 * align elements by their default identity attribute (`xml:id` for XML,
 * `id` for HTML); pass `options.identityAttribute` to select another
 * attribute, `""` to disable identity alignment. */
export async function merge(
  format: Format,
  base: string,
  ours: string,
  theirs: string,
  options: MergeOptions = {},
): Promise<MergeResult> {
  await init();
  if (Object.keys(options).length > 0) {
    return mergeOptions(format, base, ours, theirs, options);
  }
  return wrap(() => JSON.parse(wasmMerge(format, base, ours, theirs)) as MergeResult);
}

/** As `merge` with an explicit options object, routed to the bundle's
 * `merge_options` face: `identityAttribute` selects the XML/HTML
 * identity attribute (`xml:id`/`id` by default, `null` for the format
 * default, `""` disables identity alignment). */
export async function mergeOptions(
  format: Format,
  base: string,
  ours: string,
  theirs: string,
  options: MergeOptions = {},
): Promise<MergeResult> {
  await init();
  const payload: { identity_attribute?: string | null } = {};
  if (options.identityAttribute !== undefined) {
    payload.identity_attribute = options.identityAttribute;
  }
  return wrap(() =>
    JSON.parse(wasmMergeOptions(format, base, ours, theirs, JSON.stringify(payload))) as MergeResult,
  );
}

/** True when `first` and `second` are semantically equivalent under
 * `profile` (the format's default when omitted) — the semantic tree
 * matching algorithm (`semanticDiff`), not the canonical-form
 * comparison `equivalent` performs. */
export async function semanticEquivalent(
  format: Format,
  first: string,
  second: string,
  options: CompareOptions = {},
): Promise<boolean> {
  await init();
  return wrap(() => wasmSemanticEquivalent(format, first, second, options.profile ?? "default"));
}

/** The semantic tree diff of `first` and `second`: the Ruby Canon
 * semantic algorithm (signature-based tree matching) reporting the
 * insert/delete/update/move operations, their DiffNodes, node matches
 * and matching statistics. Options beyond `profile` route through
 * `semanticDiffOptions`. `format` supports `xml`, `json` and
 * `html`/`html4`/`html5`; YAML is refused in the wasm bundle. */
export async function semanticDiff(
  format: Format,
  first: string,
  second: string,
  options: SemanticDiffOptions = {},
): Promise<SemanticDiffResult> {
  await init();
  if (semanticExtendedOptionKeys.every((key) => options[key] === undefined)) {
    return wrap(() =>
      toSemanticResult(
        JSON.parse(
          wasmSemanticDiff(format, first, second, options.profile ?? "default"),
        ) as RawSemanticResult,
      ),
    );
  }
  return semanticDiffOptions(format, first, second, options);
}

/** The semantic tree diff with the full typed options object: every
 * `SemanticDiffOptions` field, including the XML/HTML `match` dimension
 * overrides, `matchBy` keyed matching and the opt-in `moveMatching` /
 * `renameDetection` phases, sent to the bundle's options JSON face. */
export async function semanticDiffOptions(
  format: Format,
  first: string,
  second: string,
  options: SemanticDiffOptions = {},
): Promise<SemanticDiffResult> {
  await init();
  return wrap(() =>
    toSemanticResult(
      JSON.parse(
        wasmSemanticDiffOptions(format, first, second, semanticOptionsJson(options)),
      ) as RawSemanticResult,
    ),
  );
}

/** RFC 8949 Section 4.2.1 deterministic encoding of any well-formed CBOR
 * input: preferred (shortest) argument forms for integers, lengths and
 * tags, definite lengths only, map keys sorted bytewise by their
 * deterministic encodings, the shortest binary16/32/64 float form that
 * preserves the value and the canonical half-precision quiet NaN
 * `f9 7e00`. Duplicate map keys, reserved simple values, invalid UTF-8
 * and malformed input refuse with a CanonError. */
export async function cborCanonicalForm(input: Uint8Array | number[]): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmCborCanonicalForm(input));
}

/** Lowercase SHA-256 hex digest of the deterministic encoding of a CBOR
 * document. */
export async function cborCanonicalDigest(input: Uint8Array | number[]): Promise<string> {
  await init();
  return wrap(() => wasmCborCanonicalDigest(input));
}

/** True when two CBOR documents have the same deterministic encoding:
 * maps compare key-order-insensitively, all NaNs are equal, `-0.0` and
 * `+0.0` are distinct and integers and floats are different types. */
export async function cborEquivalent(
  first: Uint8Array | number[],
  second: Uint8Array | number[],
): Promise<boolean> {
  await init();
  return wrap(() => wasmCborEquivalent(first, second));
}

/** The structured CBOR comparison over the data model: `equivalent` and
 * `differences` (each `path`, `kind`, `message` and the diagnostic
 * notation of the item on each side). Malformed input refuses with a
 * CanonError rather than reporting a difference. */
export async function cborDiff(
  first: Uint8Array | number[],
  second: Uint8Array | number[],
): Promise<CborDiffResult> {
  await init();
  return wrap(() => toCborDiffResult(JSON.parse(wasmCborDiff(first, second)) as RawCborDiffResult));
}

/** W3C RDF Dataset Canonicalization 1.0 (RDFC-1.0) canonical N-Quads
 * form of an N-Quads document: deterministic blank-node relabeling
 * (`_:c14n0`, `_:c14n1`, ...), statements sorted into code point order,
 * canonical escaping and literal formatting. Malformed N-Quads, datasets
 * that exhaust the Hash N-Degree Quads work budget and the hazard limits
 * refuse with a CanonError. */
export async function rdfcCanonicalize(input: string): Promise<string> {
  await init();
  return wrap(() => wasmRdfcCanonicalize(input));
}

/** Lowercase SHA-256 hex digest of the canonical N-Quads form of an
 * N-Quads document. */
export async function rdfcCanonicalDigest(input: string): Promise<string> {
  await init();
  return wrap(() => wasmRdfcCanonicalDigest(input));
}

/** True when two N-Quads documents describe equivalent RDF datasets
 * (isomorphic blank-node relabeling; every other term must match). */
export async function rdfcEquivalent(first: string, second: string): Promise<boolean> {
  await init();
  return wrap(() => wasmRdfcEquivalent(first, second));
}

/** The structured RDF dataset comparison over the canonical N-Quads
 * forms: `equivalent` and statement-level `differences` grouped by
 * `graph` (`""` for the default graph, otherwise the canonical graph
 * term). Malformed N-Quads refuses with a CanonError. */
export async function rdfcDiff(first: string, second: string): Promise<RdfcDiffResult> {
  await init();
  return wrap(() => toRdfcDiffResult(JSON.parse(wasmRdfcDiff(first, second)) as RawRdfcDiffResult));
}

/** Canonical JSON Lines form: one RFC 8785 JCS canonical JSON record
 * per line, each terminated with `\n`. `sorted` selects the sorted-set
 * dataset mode (records sorted bytewise); `false` (the default) is
 * order-sensitive. Malformed lines, blank lines and duplicate keys
 * refuse with a CanonError naming the line. */
export async function jsonlCanonicalForm(
  input: string,
  options: JsonlOptions = {},
): Promise<string> {
  await init();
  return wrap(() => wasmJsonlCanonicalForm(input, options.sorted ?? false));
}

/** Lowercase SHA-256 hex digest of the canonical JSON Lines stream
 * (canonical records joined by `\n` without the final terminator, so a
 * one-record stream matches `canonicalDigest("json", record)`). */
export async function jsonlCanonicalDigest(
  input: string,
  options: JsonlOptions = {},
): Promise<string> {
  await init();
  return wrap(() => wasmJsonlCanonicalDigest(input, options.sorted ?? false));
}

/** Per-record SHA-256 hex digests of the canonical JSON Lines records
 * (input order). */
export async function jsonlDigests(input: string): Promise<string[]> {
  await init();
  return wrap(() => wasmJsonlDigests(input));
}

/** JSON Lines equivalence: order-sensitive by default, sorted multiset
 * when `sorted` is true. Malformed input refuses with a CanonError
 * rather than reporting false. */
export async function jsonlEquivalent(
  first: string,
  second: string,
  options: JsonlOptions = {},
): Promise<boolean> {
  await init();
  return wrap(() => wasmJsonlEquivalent(first, second, options.sorted ?? false));
}

/** Canonical YAML multi-document stream (every `---`-separated
 * document canonicalized and concatenated). Refused in the wasm bundle
 * (no YAML engine), like every YAML surface: throws a CanonError. */
export async function yamlMultidocCanonicalForm(input: string): Promise<string> {
  await init();
  return wrap(() => wasmYamlMultidocCanonicalForm(input));
}

/** Lowercase SHA-256 hex digest of the canonical YAML multi-document
 * stream. Refused in the wasm bundle (no YAML engine). */
export async function yamlMultidocCanonicalDigest(input: string): Promise<string> {
  await init();
  return wrap(() => wasmYamlMultidocCanonicalDigest(input));
}

/** Per-document SHA-256 hex digests of a YAML multi-document stream.
 * Refused in the wasm bundle (no YAML engine). */
export async function yamlMultidocDigests(input: string): Promise<string[]> {
  await init();
  return wrap(() => wasmYamlMultidocDigests(input));
}

/** Document-count-aware YAML multi-document stream equivalence.
 * Refused in the wasm bundle (no YAML engine). */
export async function yamlMultidocEquivalent(first: string, second: string): Promise<boolean> {
  await init();
  return wrap(() => wasmYamlMultidocEquivalent(first, second));
}

/** W3C JSON-LD 1.1 expansion to an RDF dataset, in RDFC-1.0 canonical
 * N-Quads form. Default options: remote contexts are refused (canon
 * performs no network access); malformed JSON, duplicate keys, invalid
 * value objects and the JSON-LD hazard limits refuse with a
 * CanonError. */
export async function jsonldCanonicalRdf(input: string): Promise<string> {
  await init();
  return wrap(() => wasmJsonldCanonicalRdf(input));
}

/** Lowercase SHA-256 hex digest of the canonical N-Quads form of a
 * JSON-LD document's RDF dataset. */
export async function jsonldCanonicalDigest(input: string): Promise<string> {
  await init();
  return wrap(() => wasmJsonldCanonicalDigest(input));
}

/** True when two JSON-LD documents describe equivalent RDF datasets
 * (identical RDFC-1.0 canonical N-Quads forms). */
export async function jsonldEquivalent(first: string, second: string): Promise<boolean> {
  await init();
  return wrap(() => wasmJsonldEquivalent(first, second));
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

// -- agent-payload helpers (moxml/canon#480, canon-ts#20) -----------------
//
// canon-rs implements the agent-payload canonicalization helpers in
// Rust (`canon_rs::agent_payload`), but the v0.1.13 wasm face did not
// export them. These wrappers compose the same helpers over the bundle's
// exported primitives — `jcs_canonicalize`, `canonical_digest` for JSON
// (SHA-256 of the JCS form), `cbor_canonical_form` /
// `cbor_canonical_digest` — plus the RFC 7515 Section 2 base64url encoder
// and RFC 7638 JWK member selection in TypeScript. They produce
// byte-identical results to `Canon::AgentPayload` /
// `canon_rs::agent_payload` (pinned by the shared
// canon-agent-payload-vectors/1 fixture). canon-rs 0.1.15 exports the
// underlying operations directly (the `jwsSigningInput` family and the
// wave-2 signing wrappers below); these composed helpers stay for
// compatibility and keep their exact outputs.

const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const utf8Encoder = new TextEncoder();
const utf8FatalDecoder = new TextDecoder("utf-8", { fatal: true });

/** Required JWK members per `kty`, in RFC 7638 Section 3.2 lexicographic
 * order (RFC 7518 for RSA/EC/oct, RFC 8037 Section 2 for OKP). */
const JWK_REQUIRED_MEMBERS: Record<string, readonly string[]> = {
  RSA: ["e", "kty", "n"],
  EC: ["crv", "kty", "x", "y"],
  OKP: ["crv", "kty", "x"],
  oct: ["k", "kty"],
};

function bytesOf(input: Uint8Array | number[]): Uint8Array {
  return input instanceof Uint8Array ? input : Uint8Array.from(input);
}

function base64url(bytes: Uint8Array): string {
  const out: string[] = [];
  const length = bytes.length;
  let index = 0;
  while (index + 2 < length) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1] ?? 0;
    const c = bytes[index + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out.push(
      BASE64URL_ALPHABET[(n >> 18) & 63] ?? "",
      BASE64URL_ALPHABET[(n >> 12) & 63] ?? "",
      BASE64URL_ALPHABET[(n >> 6) & 63] ?? "",
      BASE64URL_ALPHABET[n & 63] ?? "",
    );
    index += 3;
  }
  const remaining = length - index;
  if (remaining === 1) {
    const a = bytes[index] ?? 0;
    const n = a << 16;
    out.push(
      BASE64URL_ALPHABET[(n >> 18) & 63] ?? "",
      BASE64URL_ALPHABET[(n >> 12) & 63] ?? "",
    );
  } else if (remaining === 2) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1] ?? 0;
    const n = (a << 16) | (b << 8);
    out.push(
      BASE64URL_ALPHABET[(n >> 18) & 63] ?? "",
      BASE64URL_ALPHABET[(n >> 12) & 63] ?? "",
      BASE64URL_ALPHABET[(n >> 6) & 63] ?? "",
    );
  }
  return out.join("");
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function decodeUtf8(bytes: Uint8Array | number[]): string {
  try {
    return utf8FatalDecoder.decode(bytesOf(bytes));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new CanonError(`JSON text must be valid UTF-8: ${detail}`);
  }
}

function jwsHeaderPreimage(headerJson: string): string {
  const header = wasmJcsCanonicalize(headerJson);
  if (!header.startsWith("{")) {
    throw new CanonError("JSON parse error: JWS header must be a JSON object");
  }
  return header;
}

function jwkThumbprintMembers(canonicalJwk: string): Record<string, string> {
  if (!canonicalJwk.startsWith("{")) {
    throw new CanonError("JSON parse error: JWK must be a JSON object");
  }
  const jwk = JSON.parse(canonicalJwk) as Record<string, unknown>;
  const kty = jwk["kty"];
  if (typeof kty !== "string") {
    throw new CanonError(
      kty === undefined
        ? 'JSON parse error: JWK member "kty" is required'
        : 'JSON parse error: JWK member "kty" must be a string',
    );
  }
  const required = JWK_REQUIRED_MEMBERS[kty];
  if (required === undefined) {
    throw new CanonError(`JSON parse error: Unsupported JWK kty: ${JSON.stringify(kty)}`);
  }
  const members: Record<string, string> = {};
  for (const name of required) {
    const value = jwk[name];
    if (typeof value !== "string" || value.length === 0) {
      throw new CanonError(
        value === undefined
          ? `JSON parse error: JWK ${kty} member ${JSON.stringify(name)} is required`
          : `JSON parse error: JWK ${kty} member ${JSON.stringify(name)} must be a non-empty string`,
      );
    }
    members[name] = value;
  }
  return members;
}

function jwkThumbprintPreimageSync(jwkJson: string): string {
  const canonical = wasmJcsCanonicalize(jwkJson);
  const members = jwkThumbprintMembers(canonical);
  return wasmJcsCanonicalize(JSON.stringify(members));
}

/** The strict RFC 8785 JCS preimage of an agent payload (JSON text):
 * refuses duplicate keys, lone surrogates, non-finite numbers, integers
 * beyond 2^53 and malformed JSON with a CanonError. Composes the bundle's
 * `jcs_canonicalize` face (`Canon::AgentPayload.jcs_preimage` /
 * `canon_rs::agent_payload::jcs_preimage`). */
export async function agentPayloadJcsPreimage(json: string): Promise<string> {
  return jcsCanonicalize(json);
}

/** The strict JCS preimage of a UTF-8 JSON payload supplied as raw
 * bytes; invalid UTF-8 is refused with a CanonError before parsing. */
export async function agentPayloadJcsPreimageBytes(
  bytes: Uint8Array | number[],
): Promise<string> {
  await init();
  return wrap(() => wasmJcsCanonicalize(decodeUtf8(bytes)));
}

/** Lowercase SHA-256 hex digest of the JCS preimage of an agent payload
 * (JSON text). */
export async function agentPayloadDigest(json: string): Promise<string> {
  await init();
  return wrap(() => wasmCanonicalDigest("json", json));
}

/** RFC 8949 Section 4.2.1 deterministic encoding of a CBOR claim
 * (delegates to `cborCanonicalForm`). */
export async function agentPayloadCborCanonicalForm(
  input: Uint8Array | number[],
): Promise<Uint8Array> {
  return cborCanonicalForm(input);
}

/** Lowercase SHA-256 hex digest of the deterministic CBOR encoding of
 * a CBOR claim (delegates to `cborCanonicalDigest`). */
export async function agentPayloadCborDigest(input: Uint8Array | number[]): Promise<string> {
  return cborCanonicalDigest(input);
}

/** RFC 7515 Section 5.1 JWS signing input with a JSON payload:
 * `BASE64URL(UTF8(JCS(header))) || '.' || BASE64URL(UTF8(JCS(payload)))`.
 * Both arguments are JSON text; the header must be a JSON object. */
export async function agentPayloadJwsSigningInput(
  headerJson: string,
  payloadJson: string,
): Promise<string> {
  await init();
  return wrap(() => {
    const header = jwsHeaderPreimage(headerJson);
    const payload = wasmJcsCanonicalize(payloadJson);
    return `${base64url(utf8Encoder.encode(header))}.${base64url(utf8Encoder.encode(payload))}`;
  });
}

/** RFC 7515 Section 5.1 JWS signing input with a raw-octet payload:
 * `BASE64URL(UTF8(JCS(header))) || '.' || BASE64URL(payload)`. */
export async function agentPayloadJwsSigningInputBytes(
  headerJson: string,
  payloadBytes: Uint8Array | number[],
): Promise<string> {
  await init();
  return wrap(() => {
    const header = jwsHeaderPreimage(headerJson);
    return `${base64url(utf8Encoder.encode(header))}.${base64url(bytesOf(payloadBytes))}`;
  });
}

/** RFC 7638 Section 3 step-1 canonical JSON preimage of a JWK
 * thumbprint: the JCS object holding only the required members for the
 * key's `kty` (RSA/EC/OKP/oct). */
export async function agentPayloadJwkThumbprintPreimage(jwkJson: string): Promise<string> {
  await init();
  return wrap(() => jwkThumbprintPreimageSync(jwkJson));
}

/** RFC 7638 JWK thumbprint: the unpadded base64url SHA-256 digest of
 * `agentPayloadJwkThumbprintPreimage(jwkJson)`. */
export async function agentPayloadJwkThumbprint(jwkJson: string): Promise<string> {
  await init();
  return wrap(() => {
    const preimage = jwkThumbprintPreimageSync(jwkJson);
    const digest = wasmCanonicalDigest("json", preimage);
    return base64url(hexToBytes(digest));
  });
}

/** RFC 7515 Section 2 base64url without padding (synchronous pure
 * helper). */
export function agentPayloadBase64url(input: Uint8Array | number[]): string {
  return base64url(bytesOf(input));
}

// -- wave-2 signing preimages (moxml/canon-rs#64-#66, canon-ts#21) ---------
//
// COSE_Sign1 / C2PA / SCITT (RFC 9942/9943), W3C Data Integrity 1.1
// proof preimages, the JWS / A2A Agent Card / signed-receipt / PQ
// hybrid delegation helpers, and CBOR-LD 1.0 (canon-rs#67). The canon-rs
// 0.1.15 wasm face exports every operation directly; the wrappers below
// mirror those exports with camelCase names. Signing and verification
// take `backend` — the bundle ships only the non-cryptographic `"test"`
// backend (deterministic keyed SHA-512 signatures for structural and
// tamper tests; it is NOT a cryptographic signature scheme). Verification
// functions return JSON text (`{valid, reason}` for COSE/SCITT/C2PA,
// `{verified, ...}` for Data Integrity, `{code, result, reason}` for
// signed receipts) or the result string for PQ delegation.

/** Encodes a JSON-LD document as a CBOR-LD 1.0 payload. `optionsJson`
 * is the options object (`registry_entry`, `registry_entry_id`,
 * `registry`, `contexts`, `type_tables`), or empty for the defaults
 * (published registry entry 1, no remote contexts). Refuses malformed
 * options, unknown contexts and hazard-limit overflows with a
 * CanonError. */
export async function cborldEncode(
  document: string,
  optionsJson = "",
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmCborldEncode(document, optionsJson));
}

/** Decodes a CBOR-LD 1.0 payload to its JSON-LD document as compact
 * JSON text. `optionsJson` is the options object (same schema as
 * `cborldEncode`), or empty for the defaults. */
export async function cborldDecode(
  payload: Uint8Array | number[],
  optionsJson = "",
): Promise<string> {
  await init();
  return wrap(() => wasmCborldDecode(payload, optionsJson));
}

/** RFC 9052 Section 4.4 `Sig_structure` bytes (deterministic CBOR) for
 * a payload, exact protected-header bytes and external AAD. */
export async function coseSigStructure(
  payload: Uint8Array | number[],
  protectedHeaderBytes: Uint8Array | number[],
  externalAad: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmCoseSigStructure(payload, protectedHeaderBytes, externalAad));
}

/** Serializes a CBOR header map deterministically for a COSE protected
 * header (an empty map serializes to zero bytes). `headerCbor` is the
 * deterministic CBOR map (empty bytes mean an empty map). */
export async function coseProtectedHeaderEncode(
  headerCbor: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmCoseProtectedHeaderEncode(headerCbor));
}

/** Builds and signs a COSE_Sign1 message through the pluggable `test`
 * backend (no cryptography; structure/tamper testing only).
 * `protectedHeaderCbor` and `unprotectedHeaderCbor` are deterministic
 * CBOR maps (empty bytes mean an empty map); `detached` omits the
 * payload and `tagged` emits the tag-18 wrapper. */
export async function coseSign1Create(
  payload: Uint8Array | number[],
  protectedHeaderCbor: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  unprotectedHeaderCbor: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  detached: boolean,
  tagged: boolean,
  backend = "test",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmCoseSign1Create(
      payload,
      protectedHeaderCbor,
      privateKey,
      unprotectedHeaderCbor,
      externalAad,
      detached,
      tagged,
      backend,
    ),
  );
}

/** Verifies a COSE_Sign1 message (attached payload) and returns JSON
 * text `{valid, reason}`. An empty `publicKey` lets the message carry
 * no key (verification reports `missing_key`). `externalAad` is the
 * external AAD bound into the `Sig_structure`. */
export async function coseSign1Verify(
  message: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() => wasmCoseSign1Verify(message, publicKey, externalAad, backend));
}

/** Verifies a detached COSE_Sign1 message against the supplied payload
 * and returns JSON text `{valid, reason}`. */
export async function coseSign1VerifyDetached(
  message: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  payload: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmCoseSign1VerifyDetached(message, publicKey, payload, externalAad, backend),
  );
}

/** Deterministic CBOR of a C2PA claim map (RFC 8949 Section 4.2.1).
 * `claimCbor` is the deterministic CBOR map of the claim. */
export async function c2paClaimCbor(claimCbor: Uint8Array | number[]): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmC2paClaimCbor(claimCbor));
}

/** Lowercase SHA-256 hex digest of the deterministic C2PA claim CBOR. */
export async function c2paClaimDigest(claimCbor: Uint8Array | number[]): Promise<string> {
  await init();
  return wrap(() => wasmC2paClaimDigest(claimCbor));
}

/** The C2PA `Sig_structure` preimage bytes. */
export async function c2paSigStructure(
  claimCbor: Uint8Array | number[],
  protectedHeaderCbor: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmC2paSigStructure(claimCbor, protectedHeaderCbor));
}

/** Signs a C2PA claim as a detached COSE_Sign1_Tagged through the
 * pluggable `test` backend. */
export async function c2paSignClaim(
  claimCbor: Uint8Array | number[],
  protectedHeaderCbor: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  unprotectedHeaderCbor: Uint8Array | number[],
  backend = "test",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmC2paSignClaim(claimCbor, protectedHeaderCbor, privateKey, unprotectedHeaderCbor, backend),
  );
}

/** Verifies a C2PA claim signature and returns JSON text
 * `{valid, reason}`. */
export async function c2paVerifyClaim(
  claimCbor: Uint8Array | number[],
  signature: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() => wasmC2paVerifyClaim(claimCbor, signature, publicKey, backend));
}

/** RFC 9162 inclusion proof content CBOR: `[tree_size, leaf_index,
 * [hash, ...]]` with the path entries given as lowercase hex strings. */
export async function scittInclusionProofContent(
  treeSize: number,
  leafIndex: number,
  inclusionPathHex: string[],
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmScittInclusionProofContent(treeSize, leafIndex, inclusionPathHex));
}

/** RFC 9162 consistency proof content CBOR: `[tree_size_1, tree_size_2,
 * [hash, ...]]` with the path entries given as lowercase hex strings. */
export async function scittConsistencyProofContent(
  treeSize1: number,
  treeSize2: number,
  consistencyPathHex: string[],
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittConsistencyProofContent(treeSize1, treeSize2, consistencyPathHex),
  );
}

/** The deterministic `Sig_structure` preimage bytes of a SCITT Signed
 * Statement. `protectedHeaderCbor` and `cwtClaimsCbor` are
 * deterministic CBOR maps (empty bytes mean absent/empty). */
export async function scittSignedStatementSigStructure(
  payload: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  cwtClaimsCbor: Uint8Array | number[],
  externalAad: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittSignedStatementSigStructure(
      payload,
      issuer,
      subject,
      protectedHeaderCbor,
      cwtClaimsCbor,
      externalAad,
    ),
  );
}

/** Builds and signs a SCITT Signed Statement (`COSE_Sign1_Tagged`)
 * through the pluggable `test` backend. */
export async function scittSignedStatement(
  payload: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  cwtClaimsCbor: Uint8Array | number[],
  detached: boolean,
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittSignedStatement(
      payload,
      issuer,
      subject,
      protectedHeaderCbor,
      privateKey,
      cwtClaimsCbor,
      detached,
      externalAad,
      backend,
    ),
  );
}

/** Verifies a SCITT Signed Statement (attached payload) and returns
 * JSON text `{valid, reason}`. */
export async function scittVerifySignedStatement(
  message: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() => wasmScittVerifySignedStatement(message, publicKey, externalAad, backend));
}

/** Verifies a detached SCITT Signed Statement with the supplied payload
 * and returns JSON text `{valid, reason}`. */
export async function scittVerifySignedStatementDetached(
  message: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  payload: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmScittVerifySignedStatementDetached(message, publicKey, payload, externalAad, backend),
  );
}

/** The deterministic `Sig_structure` preimage bytes of an RFC 9162
 * inclusion receipt. `inclusionPathHex` entries are lowercase hex
 * hashes; `protectedHeaderCbor` and `cwtClaimsCbor` are deterministic
 * CBOR maps (empty bytes mean absent/empty). */
export async function scittInclusionReceiptSigStructure(
  root: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  treeSize: number,
  leafIndex: number,
  inclusionPathHex: string[],
  cwtClaimsCbor: Uint8Array | number[],
  externalAad: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittInclusionReceiptSigStructure(
      root,
      issuer,
      subject,
      protectedHeaderCbor,
      treeSize,
      leafIndex,
      inclusionPathHex,
      cwtClaimsCbor,
      externalAad,
    ),
  );
}

/** The deterministic `Sig_structure` preimage bytes of an RFC 9162
 * consistency receipt. */
export async function scittConsistencyReceiptSigStructure(
  newerRoot: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  treeSize1: number,
  treeSize2: number,
  consistencyPathHex: string[],
  cwtClaimsCbor: Uint8Array | number[],
  externalAad: Uint8Array | number[],
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittConsistencyReceiptSigStructure(
      newerRoot,
      issuer,
      subject,
      protectedHeaderCbor,
      treeSize1,
      treeSize2,
      consistencyPathHex,
      cwtClaimsCbor,
      externalAad,
    ),
  );
}

/** Builds and signs an RFC 9162 inclusion receipt through the
 * pluggable `test` backend. */
export async function scittInclusionReceipt(
  root: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  treeSize: number,
  leafIndex: number,
  inclusionPathHex: string[],
  cwtClaimsCbor: Uint8Array | number[],
  detached: boolean,
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittInclusionReceipt(
      root,
      issuer,
      subject,
      protectedHeaderCbor,
      privateKey,
      treeSize,
      leafIndex,
      inclusionPathHex,
      cwtClaimsCbor,
      detached,
      externalAad,
      backend,
    ),
  );
}

/** Builds and signs an RFC 9162 consistency receipt through the
 * pluggable `test` backend. */
export async function scittConsistencyReceipt(
  newerRoot: Uint8Array | number[],
  issuer: string,
  subject: string,
  protectedHeaderCbor: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  treeSize1: number,
  treeSize2: number,
  consistencyPathHex: string[],
  cwtClaimsCbor: Uint8Array | number[],
  detached: boolean,
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmScittConsistencyReceipt(
      newerRoot,
      issuer,
      subject,
      protectedHeaderCbor,
      privateKey,
      treeSize1,
      treeSize2,
      consistencyPathHex,
      cwtClaimsCbor,
      detached,
      externalAad,
      backend,
    ),
  );
}

/** Verifies a SCITT or COSE receipt (attached payload) and returns JSON
 * text `{valid, reason}`. */
export async function scittVerifyReceipt(
  receipt: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() => wasmScittVerifyReceipt(receipt, publicKey, externalAad, backend));
}

/** Verifies a detached SCITT or COSE receipt against the Merkle root
 * and returns JSON text `{valid, reason}`. */
export async function scittVerifyReceiptDetached(
  receipt: Uint8Array | number[],
  publicKey: Uint8Array | number[],
  root: Uint8Array | number[],
  externalAad: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmScittVerifyReceiptDetached(receipt, publicKey, root, externalAad, backend),
  );
}

/** Canonical Data Integrity proof configuration (JCS text or canonical
 * N-Quads). `contextsJson` is a JSON object mapping context URLs to
 * context documents (object or JSON text), or empty for none. An empty
 * `cryptosuite` takes the suite from `proofOptions`. */
export async function dataIntegrityProofConfiguration(
  document: string,
  proofOptions: string,
  cryptosuite: string,
  contextsJson = "",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmDataIntegrityProofConfiguration(document, proofOptions, cryptosuite, contextsJson),
  );
}

/** Canonical transformed unsecured document (JCS text or canonical
 * N-Quads). `contextsJson` as `dataIntegrityProofConfiguration`. */
export async function dataIntegrityTransformedDocument(
  document: string,
  cryptosuite: string,
  contextsJson = "",
): Promise<string> {
  await init();
  return wrap(() => wasmDataIntegrityTransformedDocument(document, cryptosuite, contextsJson));
}

/** The binary Data Integrity signing preimage (`proofConfigHash ||
 * transformedDocumentHash`). */
export async function dataIntegrityHashData(
  document: string,
  proofOptions: string,
  cryptosuite: string,
  contextsJson = "",
): Promise<Uint8Array> {
  await init();
  return wrap(() =>
    wasmDataIntegrityHashData(document, proofOptions, cryptosuite, contextsJson),
  );
}

/** Lowercase hex of the Data Integrity signing preimage. */
export async function dataIntegrityHashDataHex(
  document: string,
  proofOptions: string,
  cryptosuite: string,
  contextsJson = "",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmDataIntegrityHashDataHex(document, proofOptions, cryptosuite, contextsJson),
  );
}

/** Creates a Data Integrity proof through the pluggable `test` backend
 * and returns the proof JSON object as JCS text. */
export async function dataIntegrityCreateProof(
  document: string,
  proofOptions: string,
  privateKey: Uint8Array | number[],
  cryptosuite: string,
  contextsJson = "",
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmDataIntegrityCreateProof(
      document,
      proofOptions,
      privateKey,
      cryptosuite,
      contextsJson,
      backend,
    ),
  );
}

/** Verifies a Data Integrity proof and returns JSON text with
 * `verified`, `cryptosuite`, `reason`, the preimage hex values and the
 * canonical artifacts. An empty `publicKey` resolves the `did:key`
 * Multikey verificationMethod instead. */
export async function dataIntegrityVerifyProof(
  document: string,
  publicKey: Uint8Array | number[],
  contextsJson = "",
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmDataIntegrityVerifyProof(document, publicKey, contextsJson, backend),
  );
}

/** Encodes a JWS protected header JSON object as
 * `base64url(JCS(header))`. */
export async function jwsEncodeProtectedHeader(headerJson: string): Promise<string> {
  await init();
  return wrap(() => wasmJwsEncodeProtectedHeader(headerJson));
}

/** Decodes a base64url protected header into its canonical JSON text. */
export async function jwsDecodeProtectedHeader(encoded: string): Promise<string> {
  await init();
  return wrap(() => wasmJwsDecodeProtectedHeader(encoded));
}

/** RFC 7515 Section 5.1 signing input over a JCS header and JSON
 * payload (same value as `agentPayloadJwsSigningInput`, now computing
 * directly in the Rust core). */
export async function jwsSigningInput(
  headerJson: string,
  payloadJson: string,
): Promise<string> {
  await init();
  return wrap(() => wasmJwsSigningInput(headerJson, payloadJson));
}

/** RFC 7515 Section 5.1 signing input over a JCS header and raw payload
 * octets (same value as `agentPayloadJwsSigningInputBytes`). */
export async function jwsSigningInputBytes(
  headerJson: string,
  payload: Uint8Array | number[],
): Promise<string> {
  await init();
  return wrap(() => wasmJwsSigningInputBytes(headerJson, payload));
}

/** Signs a JWS over a JSON payload through the pluggable `test` backend
 * and returns the `{protected, signature}` JSON object as text.
 * `alg`, when non-empty, pins the expected JWS algorithm. */
export async function jwsSign(
  headerJson: string,
  payloadJson: string,
  privateKey: Uint8Array | number[],
  backend = "test",
  alg = "",
): Promise<string> {
  await init();
  return wrap(() => wasmJwsSign(headerJson, payloadJson, privateKey, backend, alg));
}

/** Signs a JWS over raw payload octets through the pluggable `test`
 * backend and returns the `{protected, signature}` JSON object. */
export async function jwsSignBytes(
  headerJson: string,
  payload: Uint8Array | number[],
  privateKey: Uint8Array | number[],
  backend = "test",
  alg = "",
): Promise<string> {
  await init();
  return wrap(() => wasmJwsSignBytes(headerJson, payload, privateKey, backend, alg));
}

/** Verifies a JWS signature over a JSON payload. */
export async function jwsVerify(
  protectedHeader: string,
  payloadJson: string,
  signature: string,
  publicKey: Uint8Array | number[],
  backend = "test",
): Promise<boolean> {
  await init();
  return wrap(() =>
    wasmJwsVerify(protectedHeader, payloadJson, signature, publicKey, backend),
  );
}

/** Verifies a JWS signature over raw payload octets. */
export async function jwsVerifyBytes(
  protectedHeader: string,
  payload: Uint8Array | number[],
  signature: string,
  publicKey: Uint8Array | number[],
  backend = "test",
): Promise<boolean> {
  await init();
  return wrap(() =>
    wasmJwsVerifyBytes(protectedHeader, payload, signature, publicKey, backend),
  );
}

/** The canonical A2A Agent Card payload (JCS of the card without
 * `signatures`). */
export async function agentCardCanonicalPayload(cardJson: string): Promise<string> {
  await init();
  return wrap(() => wasmAgentCardCanonicalPayload(cardJson));
}

/** Creates an A2A `AgentCardSignature` JSON object through the
 * pluggable `test` backend and returns it as text.
 * `unprotectedHeaderJson` is the optional unprotected header JSON
 * (empty for none); `alg`, when non-empty, pins the expected
 * algorithm. */
export async function agentCardSign(
  cardJson: string,
  protectedHeaderJson: string,
  privateKey: Uint8Array | number[],
  unprotectedHeaderJson = "",
  backend = "test",
  alg = "",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmAgentCardSign(cardJson, protectedHeaderJson, privateKey, unprotectedHeaderJson, backend, alg),
  );
}

/** Verifies an A2A `AgentCardSignature` JSON object against an Agent
 * Card. */
export async function agentCardVerify(
  cardJson: string,
  signatureJson: string,
  publicKey: Uint8Array | number[],
  backend = "test",
): Promise<boolean> {
  await init();
  return wrap(() => wasmAgentCardVerify(cardJson, signatureJson, publicKey, backend));
}

/** Lowercase hex SHA-256 `content_id` of an A2A signed receipt. */
export async function signedReceiptContentId(receiptJson: string): Promise<string> {
  await init();
  return wrap(() => wasmSignedReceiptContentId(receiptJson));
}

/** The JCS signature preimage of an A2A signed receipt. */
export async function signedReceiptSignaturePreimage(receiptJson: string): Promise<string> {
  await init();
  return wrap(() => wasmSignedReceiptSignaturePreimage(receiptJson));
}

/** Signs an A2A signed receipt through the pluggable `test` backend and
 * returns the sealed receipt JSON (carrying `content_id` and
 * `signature`). `signerPublicKey` is the explicit key encoding (`hex`
 * for Ed25519, standard base64 for ML-DSA-65); an empty string derives
 * it from the private key through the backend. `alg` is `Ed25519` or
 * `ML-DSA-65`. */
export async function signedReceiptSign(
  receiptJson: string,
  privateKey: Uint8Array | number[],
  kid: string,
  signerPublicKey: string,
  alg: string,
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmSignedReceiptSign(receiptJson, privateKey, kid, signerPublicKey, alg, backend),
  );
}

/** Verifies an A2A signed receipt and returns JSON text
 * `{code, result, reason}`. `didDocumentsJson` maps DIDs to DID
 * documents; `trustedPublicKeysJson` is a JSON array of standard-base64
 * ML-DSA-65 public keys (empty means none). */
export async function signedReceiptVerify(
  receiptJson: string,
  didDocumentsJson = "",
  trustedPublicKeysJson = "",
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmSignedReceiptVerify(receiptJson, didDocumentsJson, trustedPublicKeysJson, backend),
  );
}

/** The JCS bytes of a PQ hybrid delegation envelope without
 * `signatures`. */
export async function pqDelegationCanonicalBytes(envelopeJson: string): Promise<string> {
  await init();
  return wrap(() => wasmPqDelegationCanonicalBytes(envelopeJson));
}

/** The binary PQ hybrid delegation signing preimage. */
export async function pqDelegationPreimage(
  envelopeJson: string,
): Promise<Uint8Array> {
  await init();
  return wrap(() => wasmPqDelegationPreimage(envelopeJson));
}

/** The lowercase hex form of the PQ hybrid delegation signing
 * preimage. */
export async function pqDelegationPreimageHex(envelopeJson: string): Promise<string> {
  await init();
  return wrap(() => wasmPqDelegationPreimageHex(envelopeJson));
}

/** The composite `shake256:` key identifier from hex-encoded Ed25519 and
 * ML-DSA-65 public keys. */
export async function pqDelegationCompositeKid(
  ed25519PublicKeyHex: string,
  mlDsa65PublicKeyHex: string,
): Promise<string> {
  await init();
  return wrap(() =>
    wasmPqDelegationCompositeKid(ed25519PublicKeyHex, mlDsa65PublicKeyHex),
  );
}

/** Signs a PQ hybrid delegation envelope through the pluggable `test`
 * backend and returns the signed envelope JSON. */
export async function pqDelegationSign(
  envelopeJson: string,
  ed25519PrivateKey: Uint8Array | number[],
  mlDsa65PrivateKey: Uint8Array | number[],
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmPqDelegationSign(envelopeJson, ed25519PrivateKey, mlDsa65PrivateKey, backend),
  );
}

/** Verifies a PQ hybrid delegation envelope and returns the result
 * string (`VALID`, `MALFORMED`, `KID_MISMATCH`, `SIGNATURE_INVALID` or
 * `EXPIRED`). `verificationTime` is an integer Unix timestamp. */
export async function pqDelegationVerify(
  envelopeJson: string,
  ed25519PublicKeyHex: string,
  mlDsa65PublicKeyHex: string,
  verificationTime: number,
  backend = "test",
): Promise<string> {
  await init();
  return wrap(() =>
    wasmPqDelegationVerify(
      envelopeJson,
      ed25519PublicKeyHex,
      mlDsa65PublicKeyHex,
      verificationTime,
      backend,
    ),
  );
}
