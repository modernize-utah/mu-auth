import { defineConfig, devices } from "@playwright/test";

// Better Auth only trusts requests from BETTER_AUTH_URL, so the browser has to use the same origin.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // The dev server compiles each route on its first visit, which can take longer than the 5 second default.
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", testIgnore: /mobile-oauth/, use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", testIgnore: /mobile-oauth/, use: { ...devices["Pixel 5"] } },
    { name: "iphone", testMatch: /mobile-oauth|auth-pages/, use: { ...devices["iPhone 15"] } },
  ],
});
