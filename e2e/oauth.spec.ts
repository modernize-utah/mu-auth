import { createHash, randomBytes } from "node:crypto";
import type { PortalAccount } from "../src/lib/bff-types";
import { expect, expectAccessible, test } from "./fixtures";

const CALLBACK = "http://localhost:4010/callback";

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

test("an application completes the authorization code flow", async ({ signedIn: page, baseURL }) => {
  const stamp = Date.now();
  const created = await page.request.post("/api/bff/accounts", {
    data: { title: `E2E OAuth ${stamp}`, slug: `e2e-oauth-${stamp}` },
    headers: { origin: baseURL ?? "" },
  });
  expect(created.status()).toBe(201);
  const { account } = (await created.json()) as { account: PortalAccount };

  const configured = await page.request.put(`/api/bff/accounts/${account.id}`, {
    data: { title: account.title, domains: ["localhost"], callbacks: [CALLBACK], allowlist: [], rotateSecret: true },
  });
  expect(configured.ok()).toBe(true);
  const clientSecret = ((await configured.json()) as { account: PortalAccount }).account.clientSecret;
  expect(clientSecret).toBeTruthy();

  let callbackUrl: URL | null = null;
  // Playwright does not route redirected requests, so read the redirect itself.
  page.on("response", async (response) => {
    if (response.url().endsWith("/oauth/approve") && response.status() === 303) {
      callbackUrl = new URL((await response.allHeaders()).location ?? "");
    }
  });

  const { verifier, challenge } = pkce();
  const authorize = new URLSearchParams({
    response_type: "code",
    client_id: account.clientId,
    redirect_uri: CALLBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "e2e-state",
    scope: "openid profile email",
  });
  await page.goto(`/oauth/authorize?${authorize}`);
  await expect(page.getByRole("heading", { level: 1, name: `Continue to ${account.title}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Use a different account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect.poll(() => callbackUrl?.searchParams.get("state")).toBe("e2e-state");

  const code = callbackUrl!.searchParams.get("code");
  expect(code).toMatch(/^mucode_/);

  const exchanged = await page.request.post("/oauth/token", {
    form: {
      grant_type: "authorization_code",
      code: code!,
      redirect_uri: CALLBACK,
      code_verifier: verifier,
      client_id: account.clientId,
      client_secret: clientSecret!,
    },
  });
  expect(exchanged.status()).toBe(200);
  const tokens = (await exchanged.json()) as { access_token: string; refresh_token: string };

  const userinfo = await page.request.get("/oauth/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` } });
  expect(userinfo.status()).toBe(200);
  expect(await userinfo.json()).toMatchObject({ email: expect.stringContaining("@") });

  const replay = await page.request.post("/oauth/token", {
    form: {
      grant_type: "authorization_code",
      code: code!,
      redirect_uri: CALLBACK,
      code_verifier: verifier,
      client_id: account.clientId,
      client_secret: clientSecret!,
    },
  });
  expect(replay.status()).toBe(400);

  const revoked = await page.request.post("/oauth/revoke", {
    form: { token: tokens.refresh_token, client_id: account.clientId, client_secret: clientSecret! },
  });
  expect(revoked.status()).toBe(200);
});

test("authorize lets a signed-in person switch accounts or sign out", async ({ signedIn: page, credentials, baseURL }) => {
  const stamp = Date.now();
  const created = await page.request.post("/api/bff/accounts", {
    data: { title: `E2E switch ${stamp}`, slug: `e2e-switch-${stamp}` },
    headers: { origin: baseURL ?? "" },
  });
  expect(created.status()).toBe(201);
  const { account } = (await created.json()) as { account: PortalAccount };

  const configured = await page.request.put(`/api/bff/accounts/${account.id}`, {
    data: { title: account.title, domains: ["localhost"], callbacks: [CALLBACK], allowlist: [], rotateSecret: false },
  });
  expect(configured.ok()).toBe(true);

  const { challenge } = pkce();
  const authorize = new URLSearchParams({
    response_type: "code",
    client_id: account.clientId,
    redirect_uri: CALLBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "e2e-switch",
    scope: "openid profile email",
  });
  await page.goto(`/oauth/authorize?${authorize}`);
  await expect(page.getByRole("main").getByText(`Signed in as ${credentials.email}`)).toBeVisible();
  await page.getByRole("button", { name: "Use a different account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Sign in to ${account.title}` })).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in\?/);

  await page.getByRole("button", { name: "Use email and password" }).click();
  await page.getByLabel("Email address").fill(credentials.email);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Continue to ${account.title}` })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/oauth/authorize?${authorize}`);
  await expect(page.getByRole("heading", { level: 1, name: `Sign in to ${account.title}` })).toBeVisible();
});
