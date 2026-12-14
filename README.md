# One Last Key

A zero-knowledge password manager. Your vault is encrypted in the browser with your master password, and the server only ever stores ciphertext.

[![Watch One Last Key in 30 seconds](apps/web/public/video-poster.webp)](https://www.youtube.com/watch?v=60y-wdzLPcA)

- Hosted service: https://onelastkey.com
- Source: https://github.com/ohmygodvt95/one-last-key
- Browser extension: [Chrome Web Store](https://chromewebstore.google.com/detail/one-last-key/mempjfbmfkmmclhkkimildfjnliingbn) (Chrome, Edge, Brave and other Chromium browsers)
- Design: [`docs/superpowers/specs/2026-11-25-password-manager-design.md`](docs/superpowers/specs/2026-11-25-password-manager-design.md)
- Plans in progress: [`docs/superpowers/plans/`](docs/superpowers/plans/)

The source is available under the [Functional Source License 1.1 (Apache 2.0 future license)](LICENSE.md). See [License](#license).

## Layout

| Directory | Contents |
|---|---|
| `backend/` | Go Fiber API (MySQL or SQLite) |
| `packages/core/` | Shared TypeScript: crypto, API client, sync |
| `apps/web/` | Web vault (React 19, Radix UI, Tailwind) |
| `apps/extension/` | Chromium extension (MV3): fill, save, generate passwords, profiles |
| `packages/ui/` | Shared UI components |
| `deploy/` | Docker Compose files, Keycloak realms, Caddy |
| `e2e/` | Playwright end-to-end scenarios |

## Development environment

Requirements: Docker with Compose v2. To run the tests outside Docker you also need Go 1.26+, Node 22 and pnpm 10.

```bash
cp .env.example deploy/.env
```

```bash
docker compose -f deploy/compose.dev.yaml up --build
```

| Service | Address |
|---|---|
| Web vault | http://localhost:5173 |
| API | http://localhost:8080 |
| Keycloak | http://localhost:8081 (admin: `admin` / `admin`) |
| MySQL | localhost:3306 |

If those ports are taken, change the host ports with `WEB_PORT`, `API_PORT`, `KEYCLOAK_PORT` and `MYSQL_PORT` (defaults as in the table). Every URL in the stack follows. The realm is only imported the first time, so when you change ports use a new Compose project (`-p`) or run `down -v` first:

```bash
WEB_PORT=15173 API_PORT=18080 KEYCLOAK_PORT=18081 MYSQL_PORT=13306 docker compose -p olk-alt -f deploy/compose.dev.yaml up -d --build
```

The dev realm comes with a test user, `dev@example.com` / `devpassword`, so you don't need Google to develop.

The dev realm is called `onelastkey` and is only imported the first time Keycloak starts. If your dev stack predates the rename (realm `my-password`), run `down -v` and `up` again.

To rebuild the API automatically when the Go code changes:

```bash
docker compose -f deploy/compose.dev.yaml watch
```

To wipe all data (the app's database and Keycloak's):

```bash
docker compose -f deploy/compose.dev.yaml down -v
```

### Google sign-in

1. In Google Cloud Console, create an OAuth client of type *Web application* with the redirect URI `http://localhost:8081/realms/onelastkey/broker/google/endpoint`.
2. In `deploy/.env`, set `GOOGLE_IDP_ENABLED=true`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
3. The realm is only imported the first time Keycloak starts. If Keycloak has already run, run `down -v` and `up` again, or enable the *google* provider in the Keycloak admin console.

### Restricting users

Set `ALLOWED_EMAILS=you@gmail.com,someone@gmail.com` in `deploy/.env`. When it is set, the API refuses every other email. When it is empty, anyone who can sign in to Keycloak (including through Google) can create a vault on your server.

## Tests

```bash
cd backend && go test ./...
```

Test the `mp` deploy tool against real containers (needs the `:local` image tags and free ports 80/443):

```bash
deploy/test/mp.test.sh
```

Run the API tests against the dev stack's MySQL (the app's tables are wiped):

```bash
cd backend && TEST_MYSQL_DSN='vault:vault@tcp(127.0.0.1:3306)/vault?charset=utf8mb4&parseTime=True&loc=UTC' go test ./internal/api/
```

```bash
pnpm install && pnpm test
```

The end-to-end scenarios need the dev stack running (each scenario wipes the app's data first) and the extension built:

```bash
docker compose -f deploy/compose.dev.yaml up -d --build
```

```bash
pnpm --filter extension build:e2e && pnpm --filter e2e test
```

`build:e2e` builds the extension with no default server (`apps/extension/.env.e2e`), so the tests never call the production server.

For a stack on other ports (as above), just tell e2e the new addresses. `E2E_SITE_A_PORT` and `E2E_SITE_B_PORT` (default 8090, 8091) move the two test sites if needed:

```bash
E2E_BASE_URL=http://localhost:15173 E2E_API_URL=http://localhost:18080 E2E_MYSQL_CONTAINER=olk-alt-mysql-1 pnpm --filter e2e test
```

## The extension in development

```bash
pnpm --filter extension build
```

Load `apps/extension/dist` at `chrome://extensions` (turn on *Developer mode*, then *Load unpacked*).

The default build connects to the server in `VITE_DEFAULT_SERVER_URL` (`apps/extension/.env.production`, currently `https://onelastkey.com`) the first time it opens, without asking. For development, build against the dev server, or leave it empty so the popup asks for an address first:

```bash
VITE_DEFAULT_SERVER_URL=http://localhost:8080 pnpm --filter extension build
```

If the default server can't be reached, the popup shows the address screen with the error. On the sign-in screen, "Change server" still points it at another server.

For a Chrome Web Store upload, zip the production build with `apps/extension/scripts/store-zip.sh <out.zip>`: it removes the manifest's `key`, which the store refuses (the `key` only pins the ID of unpacked development builds).

## Logo and landing page

The logo is two source files in `packages/ui/brand/artwork/` (a dark tile and a light tile). Every other size (extension icons, favicon, apple-touch-icon, social image, Keycloak logo, in-app images) is generated from them, never redrawn:

```bash
pnpm --filter @my-password/ui brand
```

The social image (`apps/web/public/social.png`) needs Playwright's Chromium; add `-- --no-social` to skip it. The dark tile is the main identity (icons, favicon, Keycloak); in the UI, `LogoTile` uses the dark tile on light backgrounds and the light tile on dark ones.

The home page (`/`) is static HTML: at build time (and on the dev server), `apps/web/vite.config.ts` renders the `Landing` component to HTML and writes it into `index.html`, so visitors see the content at once, even with JavaScript off. A small script in `<head>` (`apps/web/src/boot/entry.ts`) picks the light or dark theme and the language, and decides between the landing page and the splash screen before the browser paints the first frame. Open Graph needs absolute URLs: set `VITE_SITE_URL` at build time for a domain other than `https://onelastkey.com`.

### Screenshots on the landing page

The pictures on the landing page are screenshots of the real app with made-up data (`e2e/screenshots/demo-vault.json`: generic names, `.example` domains, no brands or real people). They are taken in English and shared by every language of the page. After changing the UI, retake them with one command, with the dev stack running and the extension built for e2e (and the same `E2E_*` variables as in [Tests](#tests)):

```bash
pnpm --filter extension build:e2e && pnpm screenshots
```

This wipes the app's data in the dev database, creates a sample vault, and captures the web vault, the password health screen, the password generator, the extension's menu on the sign-in page of a made-up shop (`e2e/screenshots/demo-site.html`) and the extension popup, in light and dark (`e2e/screenshots/landing.shots.ts`). `e2e/screenshots/optimize.mjs` then writes `apps/web/src/screens/shots/`: AVIF and WebP for each picture at 1x and 2x, with their sizes in `shots.json`. `Landing.tsx` reads that directory, so no code changes are needed; if what a picture shows changes (a score, a number of logins), update its description (`shots`) in `apps/web/src/screens/landingContent.ts`. Set `SHOT_RAW_DIR=<dir>` to keep the original PNGs.

The landing page text lives in `landingContent.ts` (Vietnamese and English); the other languages (Japanese, Korean, Spanish, Simplified Chinese) live in `apps/web/src/locales/`, together with the UI and user guide translations. The list of languages is in `apps/web/src/langs.ts`; visitors who haven't picked one get their browser's language if the app has it, Vietnamese otherwise. The extension has matching translations in `apps/extension/src/locales/` and `public/_locales/`, and follows the browser's language. The page only claims what the product does: filling in is only in the extension for Chromium browsers on a computer, there is no team sharing and no mobile app, and each account has an item limit (`MAX_ITEMS_PER_USER`). Motion on the page is tied to the scroll position or the pointer (`apps/web/src/index.css`), never started when the page is rendered, so it doesn't replay when the app takes over the static HTML.

The extension install buttons (landing page, empty vault, user guide) link to the extension on the Chrome Web Store (`EXTENSION_URL` in `apps/web/src/links.ts`). The landing page's introduction video plays from YouTube only once a visitor clicks it (`VIDEO_URL`, `VIDEO_EMBED`).

## Production deployment

The server only needs Docker and two DNS records pointing at it: the main domain (web + API, e.g. `onelastkey.com`) and the sign-in domain for Keycloak (by default `sso.<domain>`, e.g. `sso.onelastkey.com`):

```bash
curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/one-last-key/main/deploy/install.sh | sudo bash
```

To update:

```bash
sudo mp update
```

Details (creating users, Google, opening sign-up to everyone, backup and restore, rolling back, installing the extension): [`docs/operations.md`](docs/operations.md).

## SQLite

The API uses SQLite when `DB_DRIVER=sqlite` (the default outside Docker); the default file is `backend/data/vault.db`. MySQL is the main choice for production. Keycloak always uses its own database.

## License

One Last Key is source-available under the [Functional Source License, Version 1.1, ALv2 Future License](LICENSE.md) (FSL-1.1-ALv2).

- You may read, use, modify and redistribute the code for any purpose other than a *Competing Use*: running it for yourself, your family or your organization, studying it, and non-commercial education or research are all fine.
- You may not offer it, or something substantially similar built from it, to others as a commercial product or service, such as a hosted password manager (SaaS).
- Two years after each version is published, that version also becomes available under the Apache License 2.0.

The One Last Key name and logo are not covered by the license.
