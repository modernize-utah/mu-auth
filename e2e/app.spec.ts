import { expect, expectAccessible, test } from "./fixtures";

test("a signed-in person can create an account and open its settings", async ({ signedIn: page }) => {
  const title = `E2E app ${Date.now()}`;
  await page.goto("/app/accounts/create");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Slug").fill(`e2e-${Date.now()}`);
  await page.getByRole("button", { name: /Create/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Credentials" }).click();
  await expect(page.getByText(/muc_/).first()).toBeVisible();
  await expectAccessible(page);
});

test("the accounts list is accessible", async ({ signedIn: page }) => {
  await page.goto("/app/accounts");
  await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
  await expectAccessible(page);
});

test("the profile shows the identity and sign-in methods", async ({ signedIn: page }) => {
  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { level: 1, name: "Your identity" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Sign-in methods" }).click();
  await expect(page.getByRole("switch", { name: "Email and password" })).toBeChecked();
  await expectAccessible(page);
});

test("sessions and directory pages load", async ({ signedIn: page }) => {
  await page.goto("/app/sessions");
  await expect(page.getByRole("heading", { level: 1, name: "Sessions" })).toBeVisible();
  await expectAccessible(page);

  await page.goto("/app/directory");
  await expect(page.getByRole("heading", { level: 1, name: "Directory" })).toBeVisible();
  await expectAccessible(page);
});
