/**
 * @jest-environment jsdom
 */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmailCodeStep } from "@/components/auth/email-challenge";
import { ApproveEmailPanel, SetupPanel } from "@/components/auth/setup-panels";
import { authClient } from "@/lib/auth-client";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("../../lib/auth-client", () => ({ authClient: { $fetch: jest.fn(), passkey: { addPasskey: jest.fn() } } }));
const post = authClient.$fetch as jest.Mock;
const click = (name: string) => userEvent.click(screen.getByRole("button", { name }));
beforeEach(() => jest.clearAllMocks());

it("verifies email and then offers a passkey", async () => {
  post.mockResolvedValue({ data: { match: null, cooldown: 30, status: "verified" }, error: null });
  (authClient.passkey.addPasskey as jest.Mock).mockResolvedValue({ data: {}, error: null });
  render(<SetupPanel email="a@b.co" verifyEmail addPasskey destination="/app" />);
  await click("Email me a code");
  await userEvent.type(await screen.findByLabelText("Code"), "123456");
  await click("Continue");
  await userEvent.click(await screen.findByRole("button", { name: "Add a passkey" }));
  expect(mockPush).toHaveBeenCalledWith("/app");
});

it("remembers a skipped offer", async () => {
  render(<SetupPanel email="a@b.co" verifyEmail={false} addPasskey destination="/app" />);
  await click("Not now");
  expect(document.cookie).toContain("mu_setup_skipped=1");
});

it.each([
  ["42", true, "Sign-in approved"],
  ["This wasn't me", false, "Sign-in stopped"],
])("answers an email link with %s", async (button, approved, heading) => {
  post.mockResolvedValue({ data: { approved }, error: null });
  render(<ApproveEmailPanel token="t" appName="Demo" email="a@b.co" choices={[12, 42, 77]} />);
  expect(screen.getByRole("heading", { name: "Sign in to Demo?" })).toBeVisible();
  await click(button);
  expect(await screen.findByRole("heading", { name: heading })).toBeVisible();
});

it("picks up approval from the link", async () => {
  jest.useFakeTimers();
  post.mockResolvedValueOnce({ data: { status: "pending" }, error: null }).mockResolvedValueOnce({ data: { status: "signed-in" }, error: null });
  const onApproved = jest.fn();
  render(<EmailCodeStep id="c" pending={false} cooldown={2} match={42} onSubmit={jest.fn()} onResend={jest.fn()} onApproved={onApproved} />);
  await act(() => jest.advanceTimersByTimeAsync(5100));
  expect(onApproved).toHaveBeenCalledWith({ status: "signed-in" });
  jest.useRealTimers();
});
