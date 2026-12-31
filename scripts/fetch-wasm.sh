#!/usr/bin/env bash
# Fetches the pinned wasm bundle and the conformance corpus from canon-rs
# (the Rust implementation of the contract — one implementation, bound
# per language):
#   vendor/canon-wasm/                  — canon-wasm-<version>.tgz, the release
#                                         asset wasm-release.yml attaches
#   test/data/conformance.json          — the shared corpus at CANON_RS_CORPUS_REF
#                                         (data pinned at a canon-rs commit so
#                                         corpus additions do not wait for a
#                                         wasm bundle release)
#   test/data/html_conformance.json
# The pins live here (one line each) so a canon-rs bump is a one-line diff.
set -euo pipefail

CANON_RS_RELEASE="${CANON_RS_RELEASE:-v0.1.12}"
CANON_RS_CORPUS_REF="${CANON_RS_CORPUS_REF:-ff3bfe43a4ae98c712d12b1eb2bf2720913dad2c}"
# sha256 of each pinned download. A release bump changes these too; an
# override of a *_RELEASE variable needs the matching *_SHA256 override.
# CANON_WASM_URL points at a locally built bundle (wasm-pack in canon-rs)
# before the release asset exists.
CANON_WASM_URL="${CANON_WASM_URL:-https://github.com/moxml/canon-rs/releases/download/${CANON_RS_RELEASE}/canon-wasm-${CANON_RS_RELEASE#v}.tgz}"
CANON_WASM_SHA256="${CANON_WASM_SHA256:-fadd30f5d155cec13d4bf258207c253f4517db9eb72ed9e89db11cd6a3cc8ca2}"
CONFORMANCE_SHA256="${CONFORMANCE_SHA256:-2c6c0488780f9393f49be5b1e8e85b19bae720b40eb6e6e66d04b60d5e33f9b7}"
HTML_SHA256="${HTML_SHA256:-6fcdac4fe3474aade1d07120297a741c833c211f6e8611234f42b4187cf067b5}"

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

fetch_corpus() { # file sha256
  local file="$1" sha="$2" pin="$here/test/data/.pin-$1"
  if [ -f "$pin" ] && [ "$(cat "$pin")" = "${CANON_RS_CORPUS_REF}" ]; then return 0; fi
  mkdir -p "$here/test/data"
  local tmp
  tmp="$(mktemp)"
  fetch_url \
    "https://raw.githubusercontent.com/moxml/canon-rs/${CANON_RS_CORPUS_REF}/tests/fixtures/$file" "$tmp"
  verify_sha "$tmp" "$sha" "$file"
  mv "$tmp" "$here/test/data/$file"
  printf '%s\n' "$CANON_RS_CORPUS_REF" > "$pin"
  echo "test/data/$file fetched at $CANON_RS_CORPUS_REF"
}

fetch_corpus conformance.json "$CONFORMANCE_SHA256"
fetch_corpus html_conformance.json "$HTML_SHA256"
