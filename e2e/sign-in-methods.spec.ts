import { createHmac, randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, readEmail, signUpEnabled, test } from "./fixtures";

test.skip(!signUpEnabled, "Set E2E_SIGN_UP=1 to create accounts.");
test.describe.configure({ timeout: 60_000 });

const PASSWORD = "methods-e2e-password";

function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=/g, "")].map((char) => alphabet.indexOf(char).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  return String((hash.readUInt32BE(hash[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

async function startSignUp(page: Page, method: string, submit: string, password?: string) {
  const email = `methods-${randomBytes(6).toString("hex")}@example.org`;
  await page.goto("/sign-up");
  await page.getByRole("button", { name: method }).click();
  await page.getByLabel("Name").fill("Methods Person");
  await page.getByLabel("Email address").fill(email);
  if (password) await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: submit }).click();
  await expect(page.getByLabel("Code")).toBeVisible();
  await page.getByLabel("Code").fill((await readEmail(email)).code);
  await page.getByRole("button", { name: "Continue" }).click();
  return email;
}

test("a passkey account can sign up, sign in, and rename its passkey", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
  await startSignUp(page, "Use this device", "Continue");
  await page.getByRole("button", { name: "Create passkey" }).click();
  await expect(page).toHaveURL(/\/app/);
  await context.clearCookies();
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Use a passkey" }).click();
  await expect(page).toHaveURL(/\/app/);
  await page.goto("/account/security");
  await page.getByRole("button", { name: /^Rename/ }).click();
  await page.getByLabel("Passkey name").fill("Work laptop");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Work laptop")).toBeVisible();
});

test("a second step survives a password reset", async ({ page, context }) => {
  const email = await startSignUp(page, "Use a password and a second step", "Create account", PASSWORD);
  const href = await page.getByRole("link", { name: "Open authenticator app" }).getAttribute("href");
  const secret = new URL(href!).searchParams.get("secret")!;
  await page.getByLabel("Authenticator code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page).toHaveURL(/\/app/);
  await context.clearCookies();

  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Use email and password" }).click();
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByLabel("Code")).toBeVisible();
  await page.getByLabel("Code").fill((await readEmail(email)).code);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("New password").fill(`${PASSWORD}-2`);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Your password was changed")).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(`${PASSWORD}-2`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Authenticator code").fill(totp(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/auth\/setup/);
});
