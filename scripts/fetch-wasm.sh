#!/usr/bin/env bash
# Fetches the pinned wasm bundle from canon-rs and the conformance data
# from moxml/conformance:
#   vendor/canon-wasm/                  — canon-wasm-<version>.tgz, the release
#                                         asset wasm-release.yml attaches
#   test/data/conformance.json          — legacy ledger view reconstructed from
#                                         the pinned moxml/conformance corpus by
#                                         tools/export_legacy_views.py
#                                         (moxml/conformance#2), never vendored
#   test/data/html_conformance.json
#   test/fixtures/agent_payload/vectors.json
#                                       — shared agent-payload vectors rendered
#                                         from the pinned corpus by
#                                         tools/export_fixture_views.py,
#                                         never vendored
#   test/parity-matrix.json             — the generated cross-runtime parity
#                                         matrix at CONFORMANCE_REF
#                                         (moxml/conformance registry/parity-matrix.json;
#                                         moxml/conformance#3)
# The pins live here (one line each) so a bump is a one-line diff; the
# canonical pins are listed in moxml/conformance dist/pins.json.
set -euo pipefail

CANON_RS_RELEASE="${CANON_RS_RELEASE:-v0.1.15}"
# sha256 of each pinned download. A release bump changes these too; an
# override of a *_RELEASE variable needs the matching *_SHA256 override.
# CANON_WASM_URL points at a locally built bundle (wasm-pack in canon-rs)
# before the release asset exists.
CANON_WASM_URL="${CANON_WASM_URL:-https://github.com/moxml/canon-rs/releases/download/${CANON_RS_RELEASE}/canon-wasm-${CANON_RS_RELEASE#v}.tgz}"
CANON_WASM_SHA256="${CANON_WASM_SHA256:-6610cae314e48ae4a9e222ef869647492764520ffb5c9adf19c9057a812204b8}"
LEGACY_CONFORMANCE_SHA256="${LEGACY_CONFORMANCE_SHA256:-c896ebe436c8cc17cd4247679e685764b36c4883cf3308347359cb777d47a0ca}"
LEGACY_HTML_SHA256="${LEGACY_HTML_SHA256:-c5c9e4dd6f50a02f7367e02e168cfa5e3bdc7ccc82bc26db821e0e761c1f63bf}"
AGENT_PAYLOAD_SHA256="${AGENT_PAYLOAD_SHA256:-f9fb700429406289c95fa872902ef5f910588df44fa66bc07dfc95a1e2da10f2}"
# moxml/conformance ref: the legacy corpus views (derived with
# tools/export_legacy_views.py, moxml/conformance#2) and the generated
# parity matrix (dist/parity-matrix.json, moxml/conformance#3) are both
# fetched/derived at this ref, never vendored.
CONFORMANCE_REF="${CONFORMANCE_REF:-0a7aefb3525f289a8d5ec43572f5d887075a0598}"
PARITY_MATRIX_SHA256="${PARITY_MATRIX_SHA256:-35cd02ddc4f7dab236344ad6d59fd00dc49d3bace54555645d351fbf2f1becfd}"

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1
  else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

verify_sha() { # file expected label
  local actual
  if [ "$2" = "TBD" ]; then
    echo "no sha256 pinned for $3 yet: the ${CANON_RS_RELEASE} release asset must exist" >&2
    echo "(or point CANON_WASM_URL at a locally built bundle and set CANON_WASM_SHA256)" >&2
    exit 1
  fi
  actual="$(sha256_of "$1")"
  if [ "$actual" != "$2" ]; then
    echo "checksum mismatch for $3: expected $2, got $actual" >&2
    exit 1
  fi
}

here="$(cd "$(dirname "$0")/.." && pwd)"

# raw.githubusercontent.com answers 503 when the fleet's CI bursts hit it
# (the same Backend.max_conn wall the Ruby workflows hit); retry the
# retryable statuses instead of failing the run.
fetch_url() { # url dest
  curl -fsSL --retry 8 --retry-delay 5 --retry-all-errors --connect-timeout 20 -o "$2" "$1"
}

# Public release assets are fetched with curl, so a plain `npm install`
# (including a git dependency) needs no `gh` and no token.
target="$here/vendor/canon-wasm"
if [ ! -f "$target/.pin" ] || [ "$(cat "$target/.pin")" != "${CANON_RS_RELEASE}" ]; then
  work="$(mktemp -d)"
  fetch_url "$CANON_WASM_URL" "$work/bundle.tgz"
  verify_sha "$work/bundle.tgz" "$CANON_WASM_SHA256" "canon-wasm-${CANON_RS_RELEASE#v}.tgz"
  rm -rf "$target"
  mkdir -p "$target"
  tar xzf "$work/bundle.tgz" -C "$target"
  # The bundle ships a `.gitignore` of `*`; left in place it makes
  # `npm pack` drop the wasm from the published tarball.
  rm -f "$target/.gitignore" "$target/package.json"
  printf '%s\n' "$CANON_RS_RELEASE" > "$target/.pin"
  rm -rf "$work"
  echo "vendor/canon-wasm fetched at $CANON_RS_RELEASE"
fi

fetch_legacy_views() {
  local pin="$here/test/data/.pin-legacy-views.json"
  if [ -f "$pin" ] && [ "$(cat "$pin")" = "${CONFORMANCE_REF}" ] \
    && [ -f "$here/test/data/conformance.json" ] \
    && [ -f "$here/test/data/html_conformance.json" ] \
    && [ -f "$here/test/fixtures/agent_payload/vectors.json" ]; then
    return 0
  fi
  mkdir -p "$here/test/data" "$here/test/fixtures/agent_payload"
  local work
  work="$(mktemp -d)"
  mkdir -p "$work/corpus"
  fetch_url \
    "https://github.com/moxml/conformance/archive/${CONFORMANCE_REF}.tar.gz" "$work/corpus.tar.gz"
  tar -xzf "$work/corpus.tar.gz" -C "$work/corpus" --strip-components=1
  python3 "$work/corpus/tools/export_legacy_views.py" \
    --corpus "$work/corpus" --out-dir "$here/test/data"
  python3 "$work/corpus/tools/export_fixture_views.py" \
    --corpus "$work/corpus" \
    --agent-payload-file "$here/test/fixtures/agent_payload/vectors.json"
  verify_sha "$here/test/data/conformance.json" "$LEGACY_CONFORMANCE_SHA256" "conformance.json"
  verify_sha "$here/test/data/html_conformance.json" "$LEGACY_HTML_SHA256" "html_conformance.json"
  verify_sha "$here/test/fixtures/agent_payload/vectors.json" "$AGENT_PAYLOAD_SHA256" "agent_payload/vectors.json"
  printf '%s\n' "$CONFORMANCE_REF" > "$pin"
  rm -rf "$work"
  echo "test/data/{conformance,html_conformance}.json and test/fixtures/agent_payload/vectors.json derived from moxml/conformance at $CONFORMANCE_REF"
}

fetch_legacy_views

# The generated cross-runtime parity matrix comes from moxml/conformance
# (moxml/conformance#3); the hand-maintained test/parity-matrix.json copy
# is gone and must not be committed again.
fetch_parity_matrix() { # file sha256
  local file="$1" sha="$2" target="$here/test/$1"
  local pin="$here/test/.pin-$1"
  if [ -f "$pin" ] && [ "$(cat "$pin")" = "${CONFORMANCE_REF}" ] && [ -f "$target" ]; then return 0; fi
  local tmp
  tmp="$(mktemp)"
  fetch_url \
    "https://raw.githubusercontent.com/moxml/conformance/${CONFORMANCE_REF}/dist/${file}" "$tmp"
  verify_sha "$tmp" "$sha" "conformance/${file}"
  mv "$tmp" "$target"
  printf '%s\n' "$CONFORMANCE_REF" > "$pin"
  echo "test/parity-matrix.json fetched from moxml/conformance at $CONFORMANCE_REF"
}

fetch_parity_matrix parity-matrix.json "$PARITY_MATRIX_SHA256"
