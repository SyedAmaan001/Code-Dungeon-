/**
 * The 3D world's browser tests without PostgreSQL, against `npm run play:local`'s in-memory
 * players: `npm run test:e2e:world`. CI runs the same tests on the database instead.
 */
import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  testMatch: "world.spec.ts",
  workers: 1,
  timeout: 180_000, // the dev server compiles each page on its first visit
  expect: { timeout: 15_000 },
  reporter: "list",
  use: { ...devices["Desktop Chrome"], baseURL: url, screenshot: "only-on-failure" },
  webServer: {
    command: "node scripts/play-local.mjs",
    env: { WORLD_CLIENT: "on" },
    url,
    timeout: 180_000,
    reuseExistingServer: true,
  },
});
