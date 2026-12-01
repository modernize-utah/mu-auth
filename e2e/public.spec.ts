import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("public home is reachable and accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "One sign-in for Modernize Utah" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Skip to content" }).focus();
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("sign-in offers the portal identity", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in to Modernize Utah" })).toBeVisible();
});

test("documentation explains how to use the portal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Documentation" }).first().click();
  await expect(page).toHaveURL(/\/documentation$/);
  await expect(page.getByRole("heading", { level: 1, name: "Use Modernize Utah sign-in" })).toBeVisible();
  await expect(page.locator('a[href="/documentation"][aria-current="page"]').first()).toBeAttached();

  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Exchange the code" }).click();
  await expect(page).toHaveURL(/\/documentation#exchange$/);
  await expect(page.getByRole("heading", { level: 2, name: "Exchange the code" })).toBeVisible();
  await expect(page.getByText("grant_type=authorization_code")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
