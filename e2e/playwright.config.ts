import { defineConfig } from '@playwright/test';

// Runs against the dev stack (deploy/compose.dev.yaml) on a clean database.
// Everything that names a port can be moved with the environment:
//   E2E_BASE_URL (http://localhost:5173), E2E_API_URL (http://localhost:8080),
//   E2E_MYSQL_CONTAINER (my-password-dev-mysql-1), E2E_SITE_A_PORT (8090), E2E_SITE_B_PORT (8091).
export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  webServer: { command: 'node sites/serve.mjs', url: `http://127.0.0.1:${process.env.E2E_SITE_A_PORT ?? '8090'}/`, reuseExistingServer: true },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    // The app follows the browser's language when none was picked; the specs are written in Vietnamese.
    locale: 'vi-VN',
    launchOptions: {
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
      // The vault checks passwords against Have I Been Pwned by itself. Tests never reach the real
      // service: the name resolves to nowhere, and a spec that wants answers mocks them with page.route.
      args: ['--host-resolver-rules=MAP api.pwnedpasswords.com 0.0.0.0'],
    },
  },
});
