/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignInPanel } from "@/components/auth/sign-in-panel";
import type { Authenticator } from "@/lib/providers";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    signIn: { email: jest.fn(), username: jest.fn(), emailOtp: jest.fn(), social: jest.fn(), passkey: jest.fn() },
    signOut: jest.fn(),
    emailOtp: { sendVerificationOtp: jest.fn() },
    twoFactor: { verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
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
});
