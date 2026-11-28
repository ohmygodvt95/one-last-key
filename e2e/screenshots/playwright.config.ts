import { defineConfig } from '@playwright/test';

// The screenshots on the landing page (landing.shots.ts): `pnpm screenshots` from the repo root.
// Same stack and environment variables as the e2e suite (../playwright.config.ts); kept out of
// that suite because it rewrites the images under apps/web/src/screens/shots.
export default defineConfig({
  testDir: '.',
  testMatch: 'landing.shots.ts',
  timeout: 600_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: 'list',
});
