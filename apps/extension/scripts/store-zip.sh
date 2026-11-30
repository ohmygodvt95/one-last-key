#!/usr/bin/env bash
# Zips apps/extension/dist for a browser store (Chrome Web Store, Edge Add-ons).
# Stores reject a manifest with "key": they sign the package with their own key, so the store copy gets
# its own extension ID. That ID must be added to the Keycloak client `vault-extension` (docs/operations.md).
# Usage: store-zip.sh <output.zip>   (run `pnpm --filter extension build` first)
set -euo pipefail
out=${1:?Usage: store-zip.sh <output.zip>}
case $out in /*) ;; *) out="$PWD/$out" ;; esac
dist="$(cd "$(dirname "$0")/.." && pwd)/dist"
[ -f "$dist/manifest.json" ] || { echo "No build in $dist; run: pnpm --filter extension build" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R "$dist/." "$tmp/"
jq 'del(.key)' "$dist/manifest.json" > "$tmp/manifest.json"
rm -f "$out"
(cd "$tmp" && zip -qr "$out" .)
echo "$out"
