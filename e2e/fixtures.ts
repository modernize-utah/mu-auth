import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";

/**
 * Signed-in specs write to the configured database, so they only run when asked:
 * - `E2E_EMAIL` and `E2E_PASSWORD` sign in as an existing email-and-password person.
 * - `E2E_SIGN_UP=1` creates a new person for each worker. It needs `node e2e/mailbox.mjs` and an app pointed at it.
 */
export const signedInEnabled = Boolean((process.env.E2E_EMAIL && process.env.E2E_PASSWORD) || process.env.E2E_SIGN_UP === "1");
export const signUpEnabled = process.env.E2E_SIGN_UP === "1" && !process.env.E2E_EMAIL;
const MAILBOX = process.env.E2E_MAILBOX_URL ?? "http://127.0.0.1:4011";

type Credentials = { email: string; password: string; name: string };

export async function authPost(request: APIRequestContext, baseURL: string, path: string, data: object) {
  const send = () => request.post(`/api/auth${path}`, { data, headers: { origin: baseURL } });
  let response = await send();
  if (response.status() === 429) {
    const wait = Number(response.headers()["x-retry-after"] ?? 60) * 1000;
    test.info().setTimeout(test.info().timeout + wait + 1000);
    await new Promise((resolve) => setTimeout(resolve, wait + 1000));
    response = await send();
  }
  expect(response.ok(), `${path} answered ${response.status()}: ${await response.text()}`).toBe(true);
}

export async function readEmail(to: string) {
  const response = await fetch(`${MAILBOX}/?to=${encodeURIComponent(to)}`);
  const { text = "" } = (await response.json()) as { text?: string };
  return { code: /code is (\d{6})/.exec(text)?.[1] ?? "", link: /https?:\/\/\S+/.exec(text)?.[0] ?? "", text };
}

export async function signUp(request: APIRequestContext, origin: string, person: Credentials) {
  await authPost(request, origin, "/email-challenge/start", { email: person.email, purpose: "sign-up" });
  await authPost(request, origin, "/email-challenge/verify", { purpose: "sign-up", code: (await readEmail(person.email)).code });
  await authPost(request, origin, "/sign-up/email", person);
}

export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

const created = new Set<string>();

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
    await page.context().addCookies([{ name: "mu_setup_skipped", value: "1", url: origin }]);
    if (signUpEnabled && !created.has(credentials.email)) {
      await signUp(page.request, origin, credentials);
      created.add(credentials.email);
    } else {
      await authPost(page.request, origin, "/sign-in/email", { email: credentials.email, password: credentials.password });
    }
    await provide(page);
  },
});

export { expect };
