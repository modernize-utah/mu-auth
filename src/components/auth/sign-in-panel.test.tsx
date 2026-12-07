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
  authClient: { signIn: { email: jest.fn(), username: jest.fn(), magicLink: jest.fn(), emailOtp: jest.fn(), social: jest.fn() } },
}));

const methods: Authenticator[] = ["email-password", "username-password", "otp", "magic-link"];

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
  it("leads with email and password inside one card", () => {
    renderPanel([{ authenticator: "google", provider: "google", label: "Google" }]);

    expect(screen.getByRole("heading", { name: "Sign in to Modernize Utah" })).toBeVisible();
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/sign-up");
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(screen.queryByRole("button", { name: "Use a username" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  });

  it("opens another sign-in method in the same card", async () => {
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Email me a link" }));

    expect(screen.getByRole("button", { name: "Email me a link" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Use email and password" })).toBeVisible();
  });
});
