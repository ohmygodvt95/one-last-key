---
name: release-extension
description: Release a new version of the One Last Key browser extension, build the Chrome Web Store zip, and handle extension IDs in Keycloak. Use when bumping the extension version, preparing a store upload, or when the store rejects a package.
---

# Releasing the extension

1. **Version.** Bump `version` in both `apps/extension/public/manifest.json` and `apps/extension/package.json` (same value, semver). Commit as `chore(extension): version X.Y.Z`.
2. **Test.**
   ```bash
   pnpm --filter extension test && pnpm --filter extension typecheck
   pnpm --filter extension build:e2e && (cd e2e && npx playwright test --trace off)   # needs the dev stack
   ```
3. **Production build and store zip.** The production build connects to `VITE_DEFAULT_SERVER_URL` from `apps/extension/.env.production`.
   ```bash
   pnpm --filter extension build
   bash apps/extension/scripts/store-zip.sh one-last-key-extension-X.Y.Z-store.zip
   ```
   Always upload the output of `store-zip.sh`, never a zip of `dist/`: the store refuses a manifest with `key` ("the key field does not match the current item"). `key` only pins the unpacked ID `nppnocpnpddidnhpgpbjkmmcnmoooohk`.
4. **Upload** in the Chrome Web Store developer dashboard (the person does this; the item ID is `mempjfbmfkmmclhkkimildfjnliingbn`). Store listing text and pictures live in `store-listing/` when present. The promo video field only takes a YouTube URL.
5. **GitHub release (optional).** A `vX.Y.Z` tag runs `.github/workflows/release.yml`: images tagged `vX.Y.Z`/`latest` and an extension zip for manual installs.

## A new extension ID

A new store (e.g. Edge Add-ons) gives the extension a new ID. Sign-in fails until that ID is allowed:

1. Add `chrome-extension://<id>/callback.html` to `redirectUris`, `chrome-extension://<id>` to `webOrigins` and to `post.logout.redirect.uris` of the client `vault-extension` in `deploy/keycloak/realm-onelastkey.json`.
2. `node deploy/sync-prod-realm.mjs`.
3. On a running server the realm is not re-imported: add the same URIs in the Keycloak admin console, or follow `docs/operations.md`.

`pnpm --filter extension id` prints the ID that a `key` gives.
