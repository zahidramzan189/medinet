import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests run against a full stack (API + DB + web), e.g. `docker compose up` then `npm run test:e2e`.
 * Requires: E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD for an admin created with scripts/create_admin.py.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: process.env.E2E_BASE_URL || "http://localhost:3000", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }, { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /public\.spec/ }],
});
