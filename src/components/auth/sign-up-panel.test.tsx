/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignUpPanel } from "@/components/auth/sign-up-panel";
import { authClient } from "@/lib/auth-client";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    signIn: { social: jest.fn(), emailOtp: jest.fn() },
    signUp: { email: jest.fn() },
    emailOtp: { sendVerificationOtp: jest.fn() },
    passkey: { addPasskey: jest.fn() },
    twoFactor: { enable: jest.fn(), verifyTotp: jest.fn() },
  },
}));

function renderPanel() {
  return render(
    <SignUpPanel configured title="Modernize Utah" returnTo={null} clientId={null} social={[]} />,
  );
}

describe("sign-up panel", () => {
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
    jest.mocked(authClient.emailOtp.sendVerificationOtp).mockResolvedValue({ data: { success: true }, error: null });
    jest.mocked(authClient.signIn.emailOtp).mockResolvedValue({ data: { token: "session", user: { id: "user" } }, error: null });
    renderPanel();

    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));

    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByText(/We'll email you a code/)).toBeVisible();

    await userEvent.type(screen.getByLabelText("Name"), "Ada Lovelace");
    await userEvent.type(screen.getByLabelText("Email address"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));

    expect(authClient.emailOtp.sendVerificationOtp).toHaveBeenCalledWith({ email: "ada@example.com", type: "sign-in" });
    expect(await screen.findByRole("status")).toHaveTextContent("Enter the code from your email.");
    expect(screen.getByRole("heading", { name: "Enter your code" })).toBeVisible();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    expect(authClient.signIn.emailOtp).toHaveBeenCalledWith({
      email: "ada@example.com",
      otp: "123456",
      name: "Ada Lovelace",
    });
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
