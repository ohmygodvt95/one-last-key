---
name: dev-stack
description: Start, reset and test against the One Last Key dev stack (Docker Compose with web, API, Keycloak, MySQL), and run the unit, Go and Playwright e2e tests with the right environment. Use before running the app, taking screenshots or running e2e.
---

# Dev stack and tests

## Start

```bash
cp -n .env.example deploy/.env   # once
docker compose -f deploy/compose.dev.yaml up -d --build
```

Web http://localhost:5173, API http://localhost:8080, Keycloak http://localhost:8081 (admin `admin`/`admin`), MySQL localhost:3306. Test user: `dev@example.com` / `devpassword`.

Ports busy? Run a second project with other ports; the realm is only imported on first start, so a new project name is required:

```bash
WEB_PORT=15173 API_PORT=18080 KEYCLOAK_PORT=18081 MYSQL_PORT=13306 docker compose -p olk-alt -f deploy/compose.dev.yaml up -d --build
```

Check what is already running before starting another copy: `docker ps --format '{{.Names}} {{.Ports}}'`. The MySQL container is `<project>-mysql-1`.

Reset all data: `docker compose -f deploy/compose.dev.yaml down -v` (add `-p` for another project). Rebuild the API on Go changes: `docker compose -f deploy/compose.dev.yaml watch`. The web container runs Vite, so web changes hot-reload.

## Tests

| What | Command |
|---|---|
| Everything but e2e | `pnpm test` |
| One package | `pnpm --filter web test` (also `extension`, `@my-password/core`, `@my-password/ui`) |
| Types | `pnpm typecheck` |
| Go | `cd backend && go test ./...` |
| Go against MySQL | `cd backend && TEST_MYSQL_DSN='vault:vault@tcp(127.0.0.1:3306)/vault?charset=utf8mb4&parseTime=True&loc=UTC' go test ./internal/api/` |
| Deploy tool | `deploy/test/mp.test.sh` (needs `:local` images, free 80/443) |

E2E needs the stack running and an e2e build of the extension (no default server, so tests never reach production):

```bash
pnpm --filter extension build:e2e
cd e2e && npx playwright test static-landing.spec.ts --trace off
```

For a stack on other ports, pass its addresses (and the MySQL container the tests wipe):

```bash
E2E_BASE_URL=http://localhost:15173 E2E_API_URL=http://localhost:18080 E2E_MYSQL_CONTAINER=olk-alt-mysql-1 npx playwright test <spec> --trace off
```

Never `pnpm -r test`: it runs e2e without these variables.

## Pitfalls

- A test that only fails sometimes: run it with `--repeat-each 10` on the change and on a stash of it before blaming the change. The pixel comparison in `static-landing.spec.ts` ("no shift when the app takes over") is known to flake about 1 run in 20.
- E2E wipes the app's tables in the MySQL container it is given. Never point `E2E_MYSQL_CONTAINER` at anything you care about.
