/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignInPanel } from "@/components/auth/sign-in-panel";
import { authClient } from "@/lib/auth-client";
import type { Authenticator } from "@/lib/auth-providers";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    signIn: { email: jest.fn(), username: jest.fn(), emailOtp: jest.fn(), social: jest.fn(), passkey: jest.fn() },
    signOut: jest.fn(),
    $fetch: jest.fn(),
    emailOtp: { sendVerificationOtp: jest.fn() },
    twoFactor: { enable: jest.fn(), verifyTotp: jest.fn(), verifyBackupCode: jest.fn() },
  },
}));

const methods: Authenticator[] = ["email-password", "username-password", "otp", "passkey", "email-authenticator"];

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
    expect(screen.getByLabelText("Authenticator code")).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("shows the email code field only after the code is requested", async () => {
    const sendCode = authClient.emailOtp.sendVerificationOtp as jest.Mock;
    const signInWithCode = authClient.signIn.emailOtp as jest.Mock;
    sendCode.mockResolvedValue({ data: { success: true }, error: null });
    signInWithCode.mockResolvedValue({ data: { token: "session" }, error: null });
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));

    expect(screen.getByRole("heading", { name: "Email me a code" })).toBeVisible();
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));

    expect(sendCode).toHaveBeenCalledWith({ email: "ada@example.com", type: "sign-in" });
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Code")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Enter your code" })).toBeVisible();

    await userEvent.type(screen.getByLabelText("Code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(signInWithCode).toHaveBeenCalledWith({ email: "ada@example.com", otp: "123456" });
  });

  it("shows an error when the email code sign-in fails", async () => {
    const sendCode = authClient.emailOtp.sendVerificationOtp as jest.Mock;
    const signInWithCode = authClient.signIn.emailOtp as jest.Mock;
    sendCode.mockResolvedValue({ data: { success: true }, error: null });
    signInWithCode.mockRejectedValue(new Error("Failed to fetch"));
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));
    await userEvent.type(await screen.findByLabelText("Code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to fetch");
  });

  it("shows when the browser did not keep the embedded session", () => {
    render(
      <SignInPanel
        configured
        title="Musical Lab"
        description="Sign in to Musical Lab."
        imageUrl={null}
        returnTo="/oauth/authorize?client_id=muc_music"
        clientId="muc_music"
        methods={methods}
        social={[]}
        initialError="Sign-in could not be saved in this browser. Allow cookies for this site, then try again."
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Sign-in could not be saved in this browser.");
  });

  it("signs in with an email and authenticator code", async () => {
    const fetchSignIn = authClient.$fetch as jest.Mock;
    fetchSignIn.mockResolvedValue({ data: { status: true }, error: null });
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Use an authenticator app" }));
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Authenticator code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(fetchSignIn).toHaveBeenCalledWith("/sign-in/email-authenticator", {
      method: "POST",
      body: { email: "ada@example.com", code: "123456" },
    });
  });
});
