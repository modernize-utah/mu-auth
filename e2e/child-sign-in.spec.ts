import { expect, test } from "@playwright/test";
import { expectAccessible } from "./fixtures";

test("child sign-in asks for the parent email, username, and password", async ({ page }) => {
  await page.goto("/sign-in/child");
  await expect(page.getByRole("heading", { level: 1, name: "Child account sign-in" })).toBeVisible();
  await expect(page.getByLabel("Parent account email")).toBeVisible();
  await expect(page.getByLabel("Child account username")).toBeVisible();
  await expect(page.getByLabel("Child account password")).toBeVisible();
  await expectAccessible(page);
});

test("child sign-in rejects details that do not match a child account", async ({ page }) => {
  await page.goto("/sign-in/child");
  await page.getByLabel("Parent account email").fill("parent@example.org");
  await page.getByLabel("Child account username").fill("missing.child");
  await page.getByLabel("Child account password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Those child account details were not accepted." })).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in\/child$/);
});
