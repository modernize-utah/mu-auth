/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignUpPanel } from "@/components/auth/sign-up-panel";
import { authClient } from "@/lib/auth-client";

jest.mock("@/components/auth/qr-code", () => ({ QrCode: () => null }));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    signIn: { social: jest.fn() },
    signUp: { email: jest.fn() },
    $fetch: jest.fn(),
    passkey: { addPasskey: jest.fn() },
    twoFactor: { enable: jest.fn(), verifyTotp: jest.fn() },
  },
}));

function renderPanel() {
  return render(
    <SignUpPanel configured title="Modernize Utah" returnTo={null} clientId={null} social={[]} />,
  );
}

const post = authClient.$fetch as jest.Mock;

async function fill(method: string, submit: string, password = false) {
  renderPanel();
  await userEvent.click(screen.getByRole("button", { name: method }));
  await userEvent.type(screen.getByLabelText("Name"), "Ada Lovelace");
  await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
  if (password) await userEvent.type(screen.getByLabelText("Password"), "a-long-password");
  await userEvent.click(screen.getByRole("button", { name: submit }));
}

async function confirm() {
  await userEvent.type(await screen.findByLabelText("Code"), "123456");
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
}

describe("sign-up panel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    post.mockImplementation(async (path: string) => ({ data: path.endsWith("start") ? { match: null, cooldown: 30 } : { status: "verified" }, error: null }));
    for (const fn of [authClient.signUp.email, authClient.passkey.addPasskey, authClient.twoFactor.verifyTotp]) (fn as jest.Mock).mockResolvedValue({ data: {}, error: null });
  });

  it("creates an account with a name, email, and password", async () => {
    renderPanel();

    expect(screen.getByRole("heading", { name: "Create your account" })).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use email and password" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Use an authenticator app" })).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Use email and password" }));

    expect(screen.getByRole("heading", { name: "Use email and password" })).toBeVisible();
    expect(screen.getByLabelText("Name")).toBeVisible();
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeVisible();
    expect(screen.getByRole("button", { name: "Create account" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Use an authenticator app" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  });

  it("creates an account from an emailed code", async () => {
    await fill("Email me a code", "Email me a code");
    expect(post).toHaveBeenCalledWith("/email-challenge/start", { method: "POST", body: { email: "ada@example.com", purpose: "sign-in", name: "Ada Lovelace", clientId: null } });
    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeVisible();
    await confirm();
    expect(post).toHaveBeenCalledWith("/email-challenge/verify", { method: "POST", body: { purpose: "sign-in", code: "123456" } });
  });

  it("verifies the email before creating a password account", async () => {
    await fill("Use email and password", "Create account", true);
    expect(authClient.signUp.email).not.toHaveBeenCalled();
    await confirm();
    expect(authClient.signUp.email).toHaveBeenCalledWith(expect.objectContaining({ email: "ada@example.com" }));
  });

  it("creates a passkey after verifying the email", async () => {
    await fill("Use this device", "Continue");
    await confirm();
    await userEvent.click(await screen.findByRole("button", { name: "Create passkey" }));
    expect(authClient.passkey.addPasskey).toHaveBeenCalledWith(expect.objectContaining({ createSession: true }));
  });

  it("enrolls a second step and turns off methods that skip it", async () => {
    (authClient.twoFactor.enable as jest.Mock).mockResolvedValue({ data: { totpURI: "otpauth://totp/x?secret=ABC", backupCodes: ["one"] }, error: null });
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) }) as unknown as typeof fetch;
    await fill("Use a password and a second step", "Create account", true);
    await confirm();
    expect(await screen.findByRole("link", { name: "Open authenticator app" })).toHaveAttribute("href", "otpauth://totp/x?secret=ABC");
    await userEvent.type(screen.getByLabelText("Authenticator code"), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(global.fetch).toHaveBeenCalledWith("/api/bff/profile/factors", expect.objectContaining({ body: JSON.stringify({ singleFactors: ["email-password"], secondFactor: "authenticator" }) }));
  });

  it("offers a device passkey without a password", async () => {
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Use this device" }));

    expect(screen.getByLabelText("Name")).toBeVisible();
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Use this device" })).toBeVisible();
    expect(screen.getByText(/biometric check or PIN/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Choose another way" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Use a security key" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Email me a link" })).not.toBeInTheDocument();
  });
});
