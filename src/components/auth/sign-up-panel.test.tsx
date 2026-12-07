/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { SignUpPanel } from "@/components/auth/sign-up-panel";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: { signIn: { social: jest.fn() }, signUp: { email: jest.fn() } },
}));

describe("sign-up panel", () => {
  it("creates an account with a name, email, and password", () => {
    render(
      <SignUpPanel
        configured
        title="Modernize Utah"
        returnTo={null}
        clientId={null}
        social={[]}
      />,
    );

    expect(screen.getByRole("heading", { name: "Create your account" })).toBeVisible();
    expect(screen.getByLabelText("Name")).toBeVisible();
    expect(screen.getByLabelText("Email address")).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeVisible();
    expect(screen.queryByLabelText("Username")).not.toBeInTheDocument();
  });
});
