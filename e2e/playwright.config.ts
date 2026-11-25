import { defineConfig } from '@playwright/test';

// Runs against the dev stack (deploy/compose.dev.yaml) on a clean database.
export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  webServer: { command: 'node sites/serve.mjs', url: 'http://127.0.0.1:8090/', reuseExistingServer: true },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
});
