/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { AuthorizeSessionActions } from "@/components/auth/authorize-session-actions";

describe("authorize session actions", () => {
  it("offers switch and sign-out forms for the signed-in person", () => {
    render(
      <AuthorizeSessionActions
        email="jasonbaddley@gmail.com"
        signInHref="/sign-in?client_id=muc_family&return_to=%2Foauth%2Fauthorize"
      />,
    );

    expect(screen.getByText("Signed in as jasonbaddley@gmail.com")).toBeVisible();

    const switchForm = screen.getByRole("button", { name: "Use a different account" }).closest("form");
    const signOutForm = screen.getByRole("button", { name: "Sign out" }).closest("form");
    expect(switchForm).toHaveAttribute("action", "/oauth/leave");
    expect(switchForm).toHaveAttribute("method", "post");
    expect(new FormData(switchForm as HTMLFormElement).get("next")).toBe(
      "/sign-in?client_id=muc_family&return_to=%2Foauth%2Fauthorize",
    );
    expect(signOutForm).toHaveAttribute("action", "/oauth/leave");
    expect(new FormData(signOutForm as HTMLFormElement).get("next")).toBe("/");
  });
});
