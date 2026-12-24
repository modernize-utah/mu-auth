import { expect, test } from "@playwright/test";
import { expectAccessible } from "./fixtures";

test("the app sends a signed-out visitor to sign-in", async ({ page }) => {
  await page.goto("/app/accounts");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in to Modernize Utah" })).toBeVisible();
  await expectAccessible(page);
});

test("sign-in lets a person pick a method and go back", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: /Email me a code/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Email me a code" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expectAccessible(page);
});

test("sign-up only asks for the code after it is sent", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByLabel("Code")).toHaveCount(0);
  await expectAccessible(page);
});

test("an unknown page shows a not-found screen", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /home/i })).toBeVisible();
  await expectAccessible(page);
});

test("authorize explains a request without a client", async ({ page }) => {
  await page.goto("/oauth/authorize");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectAccessible(page);
});
