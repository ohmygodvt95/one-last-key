# One Last Key

A zero-knowledge password manager: a Go API, a React web vault, a Chromium MV3 extension, Keycloak for sign-in. The vault is encrypted on the device (AES-256-GCM, key from the master password with Argon2id); the server only stores ciphertext. Read `README.md` for setup and `docs/operations.md` for production.

## Layout

- `backend/`: Go Fiber API (MySQL in production, SQLite outside Docker). Tests: `cd backend && go test ./...`.
- `packages/core/`: shared TypeScript (crypto, API client, sync). `packages/ui/`: shared components and the brand pipeline.
- `apps/web/`: web vault and landing page (React 19, Radix UI, Tailwind v4, Vite). `apps/extension/`: the MV3 extension.
- `deploy/`: Compose files, Keycloak realms (dev and prod), `Caddyfile` (TLS, reverse proxy, **CSP**), the `mp` tool and `install.sh`.
- `e2e/`: Playwright scenarios; they need the dev stack and an e2e build of the extension.
- `docs/superpowers/specs/` and `plans/`: design documents and implementation plans.

## Commands

- Dev stack: `docker compose -f deploy/compose.dev.yaml up -d --build` (web :5173, API :8080, Keycloak :8081, test user `dev@example.com` / `devpassword`). Another set of ports needs its own project name (`-p`), see README.
- Unit tests: `pnpm test` (checks that the prod realm is in sync, then every package but e2e). One package: `pnpm --filter web test`, `pnpm --filter extension test`, `pnpm --filter @my-password/core test`, `pnpm --filter @my-password/ui test`.
- Types: `pnpm typecheck`, or `pnpm --filter web exec tsc --noEmit -p .`.
- E2E: `pnpm --filter extension build:e2e`, then from `e2e/`: `npx playwright test <spec> --trace off`. With non-default ports, set `E2E_BASE_URL`, `E2E_API_URL` and `E2E_MYSQL_CONTAINER`. Never run `pnpm -r test`: it runs e2e without those variables.
- After editing `deploy/keycloak/realm-onelastkey.json`, run `node deploy/sync-prod-realm.mjs` (the prod realm is the dev realm without its users; `pnpm test` fails when it is out of date).

The project skills in `.claude/skills/` cover the dev stack, the landing page, translations and extension releases.

## Rules

- **Zero knowledge.** Plaintext secrets, the master password and derived keys never leave the device and are never logged. New server fields that hold user data are ciphertext.
- **CSP is the allowlist.** `deploy/Caddyfile` sets a strict CSP for the app and a separate one for `/contact`. Adding any third-party origin (script, frame, image, connect) is a deliberate change there, explained in a comment. The extension is MV3: no remotely hosted code, so analytics would have to be the GA4 Measurement Protocol from the service worker, not gtag.
- **Tests first.** Vitest tests sit next to the code (`*.test.ts(x)`); behaviour changes come with a test that failed before the change. Run the package's tests and the typecheck before calling work done; run the relevant e2e spec when the flow crosses the web, the extension or the API.
- **Comments explain why.** Exported functions and non-obvious code get a short doc comment that says what it is for and why it is done this way, in plain English.
- **Translations.** The web app and the extension have six languages: `vi` (the reference), `en`, `ja`, `ko`, `es`, `zh`. A new string goes into all six in the same change (see the `translations` skill). The type of the Vietnamese dictionary is the shape every other language must match.
- **Landing page.** `/` is prerendered to static HTML. `Landing.tsx` must render the same thing every time (no state read from the browser, no effects, no mount animations), every link stays on the site except the Chrome Web Store page, the YouTube video and the GitHub repository, and the page only claims what the product does (the code is source-available, never "open source"). See the `landing-page` skill.
- **Formatting.** There is no repository-wide formatter: match the style of the surrounding code (2 spaces, single quotes, semicolons, long lines are fine). Don't run Prettier on repository files; `video/` has its own config.
- **Commits.** Conventional style with a scope and a plain sentence: `feat(web): …`, `fix(extension): …`, `chore(keycloak): …`. Commit and push only when asked.

## Extension IDs

- `nppnocpnpddidnhpgpbjkmmcnmoooohk`: unpacked builds, pinned by `key` in `apps/extension/public/manifest.json`.
- `mempjfbmfkmmclhkkimildfjnliingbn`: the Chrome Web Store copy. Store uploads must not contain `key`; `apps/extension/scripts/store-zip.sh` removes it.
- Both are redirect URIs of the Keycloak client `vault-extension`; a new ID (e.g. Edge Add-ons) must be added to the dev realm, then synced to prod.

## License

FSL-1.1-ALv2 (`LICENSE.md`): source-available, no competing commercial product or hosted service; each version becomes Apache-2.0 two years after release. Don't add dependencies whose license conflicts with redistribution under these terms (no AGPL or SSPL code).
