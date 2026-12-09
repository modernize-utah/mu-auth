/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignInPanel } from "@/components/auth/sign-in-panel";
import { authClient } from "@/lib/auth-client";
import type { Authenticator } from "@/lib/providers";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("qrcode", () => ({
  toCanvas: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    signIn: { email: jest.fn(), username: jest.fn(), emailOtp: jest.fn(), social: jest.fn(), passkey: jest.fn() },
    signOut: jest.fn(),
    emailOtp: { sendVerificationOtp: jest.fn() },
    twoFactor: { enable: jest.fn(), verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
  },
}));

const methods: Authenticator[] = ["email-password", "username-password", "otp", "passkey"];

function renderPanel(social: Array<{ authenticator: Authenticator; provider: string; label: string }> = []) {
  return render(
    <SignInPanel
      configured
      title="Modernize Utah"
      description="Sign in once, then use that identity across Modernize Utah applications."
      imageUrl={null}
      returnTo={null}
      clientId={null}
      methods={methods}
      social={social}
    />,
  );
}

describe("sign-in panel", () => {
  it("leads with email and password inside one card", async () => {
    renderPanel([{ authenticator: "google", provider: "google", label: "Google" }]);

    expect(screen.getByRole("heading", { name: "Sign in to Modernize Utah" })).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Use email and password" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/sign-up");
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(screen.queryByRole("button", { name: "Use a username" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Email me a link" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Use email and password" }));

    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).not.toBeInTheDocument();
  });

  it("opens passkey and authenticator choices in the same card", async () => {
    renderPanel();

    expect(screen.getByRole("button", { name: "Use a passkey" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Use an authenticator app" })).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Use a passkey" }));

    expect(screen.getByRole("heading", { name: "Use a passkey" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Choose another way" })).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Choose another way" }));
    await userEvent.click(screen.getByRole("button", { name: "Use an authenticator app" }));

    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeVisible();
  });

  it("shows a QR code when the account has no authenticator app yet", async () => {
    const emailSignIn = authClient.signIn.email as jest.Mock;
    const enable = authClient.twoFactor.enable as jest.Mock;
    emailSignIn.mockResolvedValue({ data: { user: { id: "user_1" } }, error: null });
    enable.mockResolvedValue({
      data: {
        totpURI: "otpauth://totp/Modernize%20Utah:ada@example.com?secret=SECRETKEY&issuer=Modernize%20Utah",
        backupCodes: ["AAAA-BBBB"],
      },
      error: null,
    });
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Use an authenticator app" }));
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("heading", { name: "Set up your authenticator app" })).toBeVisible();
    expect(screen.getByText("Scan this code with your authenticator app, then enter the 6-digit code it shows.")).toBeVisible();
    expect(screen.getByText("SECRETKEY")).toBeVisible();
    expect(emailSignIn).toHaveBeenCalledWith({ email: "ada@example.com", password: "correct-horse" });
    expect(enable).toHaveBeenCalledWith({ password: "correct-horse", issuer: "Modernize Utah" });
  });
});
