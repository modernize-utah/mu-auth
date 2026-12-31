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
    signIn: { email: jest.fn(), username: jest.fn(), social: jest.fn(), passkey: jest.fn() },
    signOut: jest.fn(),
    $fetch: jest.fn(),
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

const post = authClient.$fetch as jest.Mock;
const ok = (data: object) => ({ data, error: null });
const sent = (path: string, body: object) => expect(post).toHaveBeenCalledWith(path, { method: "POST", body });
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));

function respond(routes: Record<string, object>) {
  post.mockImplementation(async (path: string) => ok(routes[path] ?? { match: 42, cooldown: 0 }));
}

describe("sign-in panel", () => {
  beforeEach(() => jest.clearAllMocks());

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

  it("starts the passkey prompt in one tap", async () => {
    (authClient.signIn.passkey as jest.Mock).mockResolvedValue({ data: null, error: { message: "Cancelled" } });
    renderPanel();
    await click("Use a passkey");
    expect(authClient.signIn.passkey).toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Cancelled");

    await click("Use an authenticator app");
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Authenticator code")).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("returns social errors to the same screen", async () => {
    (authClient.signIn.social as jest.Mock).mockResolvedValue(ok({}));
    renderPanel([{ authenticator: "apple", provider: "apple", label: "Apple" }]);
    expect(screen.getAllByRole("button")[0]).toHaveAccessibleName("Continue with Apple");
    await click("Continue with Apple");
    expect(authClient.signIn.social).toHaveBeenCalledWith(expect.objectContaining({ provider: "apple", errorCallbackURL: "/sign-in" }));
  });

  it("shows the email code field only after the code is requested", async () => {
    respond({ "/email-challenge/verify": { status: "signed-in" } });
    renderPanel();
    await click("Email me a code");
    expect(screen.getByLabelText("Email address")).toHaveAttribute("autocomplete", "username webauthn");
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await click("Email me a code");

    sent("/email-challenge/start", { email: "ada@example.com", purpose: "sign-in", clientId: null });
    expect(await screen.findByLabelText("Code")).toBeVisible();
    expect(screen.getByTestId("match-number")).toHaveTextContent("42");
    await click("Send a new code");
    await userEvent.type(await screen.findByLabelText("Code"), "123456");
    await click("Continue");
    sent("/email-challenge/verify", { purpose: "sign-in", code: "123456" });
  });

  it("shows an error when the email code sign-in fails", async () => {
    post.mockResolvedValueOnce(ok({ match: 42, cooldown: 30 })).mockRejectedValueOnce(new Error("Failed to fetch"));
    renderPanel();
    await click("Email me a code");
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await click("Email me a code");
    expect(await screen.findByRole("button", { name: /Send a new code in/ })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Code"), "123456");
    await click("Continue");
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to fetch");
  });

  it("asks for an old credential before finishing an unverified account", async () => {
    respond({
      "/email-challenge/verify": { status: "proof-required", methods: ["password", "authenticator"], canDiscard: true },
      "/email-challenge/ownership": { status: "signed-in" },
    });
    renderPanel();
    await click("Email me a code");
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await click("Email me a code");
    await userEvent.type(await screen.findByLabelText("Code"), "123456");
    await click("Continue");
    await userEvent.click(await screen.findByRole("button", { name: "Use your authenticator app" }));
    await userEvent.type(screen.getByLabelText("Authenticator code"), "654321");
    await click("Continue");
    sent("/email-challenge/ownership", { purpose: "sign-in", method: "authenticator", value: "654321" });
  });

  it("resets a forgotten password", async () => {
    respond({ "/email-challenge/verify": { status: "verified" }, "/email-challenge/reset": { status: "reset" } });
    renderPanel();
    await click("Use email and password");
    await click("Forgot password?");
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await click("Email me a code");
    await userEvent.type(await screen.findByLabelText("Code"), "123456");
    await click("Continue");
    await userEvent.type(await screen.findByLabelText("New password"), "a-new-long-password");
    await click("Save password");
    sent("/email-challenge/reset", { password: "a-new-long-password" });
    expect(await screen.findByRole("status")).toHaveTextContent("Your password was changed");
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
