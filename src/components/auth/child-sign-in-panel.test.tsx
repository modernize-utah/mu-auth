/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChildSignInPanel } from "@/components/auth/child-sign-in-panel";
import { authClient } from "@/lib/auth-client";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    $fetch: jest.fn(),
  },
}));

describe("child sign-in panel", () => {
  it("asks for the parent email, child username, and child password", async () => {
    render(<ChildSignInPanel configured returnTo={null} />);

    expect(screen.getByRole("heading", { name: "Child account sign-in" })).toBeVisible();
    expect(screen.getByLabelText("Parent account email")).toBeVisible();
    expect(screen.getByLabelText("Child account username")).toBeVisible();
    expect(screen.getByLabelText("Child account password")).toBeVisible();

    await userEvent.type(screen.getByLabelText("Parent account email"), "parent@example.com");
    await userEvent.type(screen.getByLabelText("Child account username"), "kid.one");
    await userEvent.type(screen.getByLabelText("Child account password"), "correct-horse-battery");
    (authClient.$fetch as jest.Mock).mockResolvedValue({ data: { status: true }, error: null });
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(authClient.$fetch).toHaveBeenCalledWith("/sign-in/child", {
      method: "POST",
      body: {
        parentAccountEmail: "parent@example.com",
        username: "kid.one",
        password: "correct-horse-battery",
      },
    });
  });
});
