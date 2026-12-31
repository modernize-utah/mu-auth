import { createHash, randomBytes } from "node:crypto";
import { request as newRequest, type Page } from "@playwright/test";
import type { MobileSettings, PortalAccount } from "../src/lib/bff-types";
import { expect, expectAccessible, readEmail, signUp, signUpEnabled, test } from "./fixtures";

const CALLBACK = "org.example.e2e:/callback";
const id = () => randomBytes(6).toString("hex");
const person = () => ({ email: `mobile-${id()}@example.org`, password: "mobile-e2e-password", name: "Mobile Person" });

test.describe.configure({ timeout: 90_000 });

async function mobileApp(origin: string) {
  const owner = await newRequest.newContext({ baseURL: origin, extraHTTPHeaders: { origin } });
  await signUp(owner, origin, person());
  const stamp = id();
  const created = await owner.post("/api/bff/accounts", { data: { title: `Mobile ${stamp}`, slug: `mobile-${stamp}` } });
  const { account } = (await created.json()) as { account: PortalAccount };
  const saved = await owner.put(`/api/bff/accounts/${account.id}/mobile`, { data: { enabled: true, callbacks: [CALLBACK] } });
  expect(saved.ok(), await saved.text()).toBe(true);
  const { mobileClientId } = (await saved.json()) as MobileSettings;
  await owner.dispose();
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: mobileClientId!,
    redirect_uri: CALLBACK,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    state: "mobile-state",
    scope: "openid email",
  });
  return { title: account.title, accountId: account.id, clientId: mobileClientId!, verifier, params };
}

/** Captures the redirect to the app's private scheme. */
function watchCallback(page: Page) {
  let location: URL | null = null;
  page.on("response", async (response) => {
    if (response.url().endsWith("/oauth/approve") && response.status() === 303) {
      location = new URL((await response.allHeaders()).location ?? "");
    }
  });
  return async () => {
    await expect.poll(() => location?.href).toContain(CALLBACK);
    return location!.searchParams;
  };
}

test("discovery advertises mobile support", async ({ request }) => {
  const discovery = await (await request.get("/.well-known/openid-configuration")).json();
  expect(discovery.jwks_uri).toContain("/.well-known/jwks.json");
  expect(discovery.id_token_signing_alg_values_supported).toContain("RS256");
  const { keys } = await (await request.get("/.well-known/jwks.json")).json();
  expect(keys[0]).toMatchObject({ kty: "RSA" });
  expect(keys[0].d).toBeUndefined();
});

test.describe("mobile flow", () => {
  test.skip(!signUpEnabled, "Set E2E_SIGN_UP=1 to run the mobile flow.");

  test("signs up, returns tokens, and deletes the account", async ({ page, baseURL }) => {
    const app = await mobileApp(baseURL!);
    const callback = watchCallback(page);
    const me = person();
    app.params.set("prompt", "create");
    await page.goto(`/oauth/authorize?${app.params}`);
    await page.getByRole("button", { name: "Use email and password" }).click();
    await page.getByLabel("Name").fill(me.name);
    await page.getByLabel("Email address").fill(me.email);
    await page.getByLabel("Password").fill(me.password);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Code").fill((await waitForEmail(me.email, page)).code);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Add a passkey" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("heading", { name: `Continue to ${app.title}` })).toBeVisible();
    await expect(page.getByText("Your email address")).toBeVisible();
    await expect(page.getByText("Your name")).toHaveCount(0);
    await page.getByRole("button", { name: "Continue" }).click();
    const result = await callback();
    expect(result.get("iss")).toBe(baseURL);

    const exchange = await page.request.post("/oauth/token", {
      form: { grant_type: "authorization_code", code: result.get("code")!, redirect_uri: CALLBACK, code_verifier: app.verifier, client_id: app.clientId },
    });
    const tokens = await exchange.json();
    expect(tokens.expires_in).toBe(900);
    const claims = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString());
    expect(claims).toMatchObject({ email: me.email, email_verified: true, child_account: false, amr: ["pwd"], accountId: app.accountId });

    const refresh = () => page.request.post("/oauth/token", { form: { grant_type: "refresh_token", refresh_token: tokens.refresh_token, client_id: app.clientId } });
    const [one, two] = await Promise.all([(await refresh()).json(), (await refresh()).json()]);
    expect(one.refresh_token).toBe(two.refresh_token);

    const guarded = await fetch(`${baseURL}/api/auth/pincode-status`, { headers: { authorization: `Bearer ${tokens.access_token}` } });
    expect(guarded.status).toBe(401);

    const context = new URLSearchParams({ client_id: app.clientId, redirect_uri: CALLBACK, state: "bye" });
    await page.goto(`/account?${context}`);
    await expect(page.getByRole("button", { name: `Disconnect ${app.title}` })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("link", { name: "Delete" }).click();
    await expect(page.getByRole("link", { name: `Return to ${app.title}` })).toHaveAttribute("href", `${CALLBACK}?state=bye`);
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    const deleted = page.waitForResponse((response) => response.url().endsWith("/api/bff/account") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Delete my account" }).click();
    expect((await deleted).status()).toBe(200);
    expect((await refresh()).status()).toBe(400);
  });

  test("an email link finishes sign-in in the waiting browser", async ({ page, browser, baseURL }) => {
    const app = await mobileApp(baseURL!);
    const me = person();
    const other = await newRequest.newContext({ baseURL });
    await signUp(other, baseURL!, me);
    await other.dispose();
    await page.context().addCookies([{ name: "mu_setup_skipped", value: "1", url: baseURL! }]);
    app.params.set("login_hint", me.email);
    await page.goto(`/oauth/authorize?${app.params}`);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect(page.getByLabel("Email address")).toHaveValue(me.email);
    await page.getByRole("button", { name: "Email me a code" }).click();
    const number = ((await page.getByTestId("match-number").textContent()) ?? "").replace(/\D/g, "");
    await expectAccessible(page);

    const mail = await browser.newContext();
    const inbox = await mail.newPage();
    await inbox.goto((await readEmail(me.email)).link);
    await expect(inbox.getByRole("heading", { name: `Sign in to ${app.title}?` })).toBeVisible();
    await expectAccessible(inbox);
    await inbox.getByRole("button", { name: number, exact: true }).click();
    await expect(inbox.getByRole("heading", { name: "Sign-in approved" })).toBeVisible();
    expect(await (await inbox.request.get(`${baseURL}/api/auth/get-session`)).json()).toBeNull();
    await mail.close();
    await expect(page.getByRole("heading", { name: `Continue to ${app.title}` })).toBeVisible();
  });

  test("cancel returns an error to the app", async ({ page, baseURL }) => {
    const app = await mobileApp(baseURL!);
    const callback = watchCallback(page);
    await page.goto(`/oauth/authorize?${app.params}`);
    await expect(page.getByRole("link", { name: "Child sign-in" })).toHaveAttribute("href", new RegExp(app.clientId));
    await page.getByRole("button", { name: "Cancel and return to the app" }).click();
    expect((await callback()).get("error")).toBe("access_denied");
  });
});

async function waitForEmail(email: string, page: Page) {
  await expect(page.getByLabel("Code")).toBeVisible();
  return readEmail(email);
}
