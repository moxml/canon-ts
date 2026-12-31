// Cross-runtime API parity contract gate (moxml/canon#455).
//
// Every operation the shared manifest marks `shipped` for TypeScript
// must be a runtime export of src/index.ts, and the option vocabulary
// (match profiles, semantic diff options) must match the manifest. The
// manifest is vendored at test/parity-matrix.json; the canonical copy
// lives in moxml/canon docs/_references/parity-matrix.json.
import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import * as canon from "../src/index";

const manifest = JSON.parse(
  await readFile(new URL("./parity-matrix.json", import.meta.url), "utf8"),
);
const source = await readFile(new URL("../src/index.ts", import.meta.url), "utf8");

const sorted = (values) => [...values].sort();

const shippedOperations = () =>
  manifest.operations.filter(
    (operation) => operation.runtimes.typescript?.status === "shipped",
  );

const optionEntry = (id) =>
  manifest.options.find((option) => option.id === id).runtimes.typescript;

function interfaceKeys(name) {
  const match = source.match(
    new RegExp(`export interface ${name}[^{]*\\{([\\s\\S]*?)\\n\\}`),
  );
  if (!match) throw new Error(`interface ${name} not found in src/index.ts`);
  return match[1]
    .split("\n")
    .map((line) => line.trim().match(/^(\w+)\??:/)?.[1])
    .filter(Boolean);
}

function typeLiterals(name) {
  const match = source.match(new RegExp(`export type ${name} =([^;]+);`));
  if (!match) throw new Error(`type ${name} not found in src/index.ts`);
  return [...match[1].matchAll(/"([^"]+)"/g)].map((literal) => literal[1]);
}

describe("cross-runtime API parity (TypeScript surface)", () => {
  it("manifest is the shared parity matrix", () => {
    expect(manifest.meta.issue).toBe("moxml/canon#455");
    expect(manifest.runtimes.typescript.check).toBe("test/parity.test.mjs");
    const ids = manifest.operations.map((operation) => operation.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("covers the canonical operations", () => {
    const ids = shippedOperations().map((operation) => operation.id);
    for (const required of [
      "canonical_form",
      "canonical_digest",
      "streaming_digest",
      "equivalent",
      "diff",
      "semantic_diff",
      "patch_generate",
      "patch_apply",
      "merge_patch",
      "merge_3way",
      "cbor",
      "rdfc",
    ]) {
      expect(ids).toContain(required);
    }
  });

  it("exports every documented TypeScript symbol", () => {
    for (const operation of shippedOperations()) {
      for (const symbol of operation.runtimes.typescript.symbols ?? []) {
        expect(typeof canon[symbol], `${operation.id}: ${symbol}`).toBe("function");
      }
    }
  });

  it("matches the named match profiles", () => {
    const entry = optionEntry("match_profiles");
    expect(entry.status).toBe("shipped");
    expect(sorted(typeLiterals("Profile"))).toEqual(sorted(entry.values));
  });

  it("matches the semantic diff option keys", () => {
    const entry = optionEntry("semantic_options");
    expect(entry.status).toBe("shipped");
    const keys = [
      ...interfaceKeys("CompareOptions"),
      ...interfaceKeys("SemanticDiffOptions"),
    ];
    expect(sorted(keys)).toEqual(sorted(entry.values));
  });

  it("keeps per-dimension match options a tracked gap", () => {
    const entry = optionEntry("match_dimensions");
    expect(entry.status).toBe("planned");
    expect(entry.values).toBeUndefined();
    expect(entry.ref).toMatch(/^moxml\/canon-ts#/);
  });

  it("does not claim a CLI or a native engine surface", () => {
    for (const id of ["cli", "native_engine"]) {
      const operation = manifest.operations.find((entry) => entry.id === id);
      expect(operation.runtimes.typescript).toBeUndefined();
    }
  });
});
