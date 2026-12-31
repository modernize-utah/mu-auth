import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("public home is reachable and accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "One sign-in for Modernize Utah" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "One sign-in for Modernize Utah" })).toBeVisible();
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("sign-in offers the portal identity", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in to Modernize Utah" })).toBeVisible();
});

test("policy pages explain privacy, terms, and deletion", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  const policies = page.getByRole("navigation", { name: "Policies" });
  await policies.getByRole("link", { name: "Terms of service" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1, name: "Terms of service" })).toBeVisible();
  await policies.getByRole("link", { name: "Data deletion" }).click();
  await expect(page).toHaveURL(/\/data-deletion$/);
  await expect(page.getByRole("heading", { level: 1, name: "Delete your information" })).toBeVisible();
  await expect(page.getByText("Sign in with the identity you want to delete")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("deletion status hides an unknown code", async ({ page }) => {
  await page.goto("/data-deletion/status?code=not-a-request");
  await expect(page.getByRole("heading", { level: 1, name: "Deletion status" })).toBeVisible();
  await expect(page.getByText("We could not find a deletion request for that code.")).toBeVisible();
});

test("deletion callback requires a signed request or a session", async ({ request }) => {
  const response = await request.post("/data-deletion/callback");
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: "sign_in_required" });
});

test("documentation explains how to use the portal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Documentation" }).first().click();
  await expect(page).toHaveURL(/\/documentation\/sign-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Use Modernize Utah sign-in" })).toBeVisible();
  await expect(page.locator('a[href="/documentation"][aria-current="page"]').first()).toBeAttached();

  await page.getByRole("navigation", { name: "Documentation" }).getByRole("link", { name: "Embed sign-in" }).click();
  await expect(page).toHaveURL(/\/documentation\/embed$/);
  await expect(page.getByRole("heading", { level: 2, name: "Embed sign-in" })).toBeVisible();
  await expect(page.getByLabel("Callback page inside the iframe")).toContainText("authorization_response");

  await page.getByRole("navigation", { name: "Documentation" }).getByRole("link", { name: "Exchange the code" }).click();
  await expect(page).toHaveURL(/\/documentation\/exchange$/);
  await expect(page.getByRole("heading", { level: 2, name: "Exchange the code" })).toBeVisible();
  await expect(page.getByText("grant_type=authorization_code")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("documentation covers mobile apps", async ({ page }) => {
  await page.goto("/documentation/mobile");
  await expect(page.getByRole("heading", { name: "App Review checklist" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
