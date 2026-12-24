import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Signed-in specs write to the configured database, so they only run when asked:
 * - `E2E_EMAIL` and `E2E_PASSWORD` sign in as an existing email-and-password person.
 * - `E2E_SIGN_UP=1` creates a new person for each worker instead.
 */
export const signedInEnabled = Boolean((process.env.E2E_EMAIL && process.env.E2E_PASSWORD) || process.env.E2E_SIGN_UP === "1");

type Credentials = { email: string; password: string; name: string };

async function authPost(request: APIRequestContext, baseURL: string, path: string, data: object) {
  const response = await request.post(`/api/auth${path}`, { data, headers: { origin: baseURL } });
  expect(response.ok(), `${path} answered ${response.status()}: ${await response.text()}`).toBe(true);
}

export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

export const test = base.extend<{ signedIn: Page }, { credentials: Credentials }>({
  credentials: [
    async ({}, provide, workerInfo) => {
      if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
        await provide({ email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD, name: "E2E person" });
        return;
      }
      const id = `${Date.now()}-${workerInfo.workerIndex}`;
      await provide({ email: `e2e+${id}@example.org`, password: `e2e-password-${id}`, name: `E2E ${id}` });
    },
    { scope: "worker" },
  ],
  signedIn: async ({ page, credentials, baseURL }, provide) => {
    test.skip(!signedInEnabled, "Set E2E_EMAIL and E2E_PASSWORD, or E2E_SIGN_UP=1, to run signed-in specs.");
    const origin = baseURL ?? "http://localhost:3000";
    if (process.env.E2E_SIGN_UP === "1" && !process.env.E2E_EMAIL) {
      const response = await page.request.post("/api/auth/sign-up/email", {
        data: credentials,
        headers: { origin },
      });
      if (response.status() !== 422) {
        expect(response.ok(), `sign-up answered ${response.status()}: ${await response.text()}`).toBe(true);
      } else {
        await authPost(page.request, origin, "/sign-in/email", { email: credentials.email, password: credentials.password });
      }
    } else {
      await authPost(page.request, origin, "/sign-in/email", { email: credentials.email, password: credentials.password });
    }
    await provide(page);
  },
});

export { expect };
