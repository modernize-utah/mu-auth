/**
 * @jest-environment jsdom
 */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileFactors } from "@/components/views/profile-factors";
import type { AuthFactorSettings } from "@/lib/auth-factors";
import { renderWithQuery } from "@/test/render";
import { mockFetch, requestJson } from "@/test/fetch";
import { authClient } from "../../lib/auth-client";

jest.mock("@/components/auth/qr-code", () => ({ QrCode: () => null }));
jest.mock("../../lib/auth-client", () => ({
  authClient: { twoFactor: { enable: jest.fn(), verifyTotp: jest.fn(), disable: jest.fn() } },
}));

const passwordOnly: AuthFactorSettings = { singleFactors: ["email-password"], secondFactor: null };
const noAuthenticator = { hasPassword: true, hasAuthenticator: false, hasPasskey: false };

function renderFactors(settings = passwordOnly, capabilities = noAuthenticator, onChanged = jest.fn(async () => undefined)) {
  renderWithQuery(<ProfileFactors settings={settings} capabilities={capabilities} onChanged={onChanged} />);
  return onChanged;
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("profile sign-in methods", () => {
  it("turns on a single factor and saves the full set", async () => {
    const saved: AuthFactorSettings = { singleFactors: ["email-password", "otp"], secondFactor: null };
    const fetchMock = mockFetch({ "PATCH /api/bff/profile/factors": { body: { factors: saved } } });
    const onChanged = renderFactors();

    await userEvent.click(screen.getByRole("switch", { name: "Email code" }));

    await waitFor(() => expect(screen.getByRole("switch", { name: "Email code" })).toBeChecked());
    expect(requestJson(fetchMock, "PATCH")).toEqual(saved);
    expect(onChanged).toHaveBeenCalled();
  });

  it("drops the second step when password sign-in is turned off", async () => {
    const fetchMock = mockFetch({
      "PATCH /api/bff/profile/factors": { body: { factors: { singleFactors: ["otp"], secondFactor: null } } },
    });
    renderFactors({ singleFactors: ["email-password", "otp"], secondFactor: "otp" });

    await userEvent.click(screen.getByRole("switch", { name: "Email and password" }));

    await waitFor(() => expect(requestJson(fetchMock, "PATCH")).toEqual({ singleFactors: ["otp"], secondFactor: null }));
    expect(await screen.findByText("Turn on email and password before requiring a second step.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Require a second step" })).toBeDisabled();
  });

  it("shows the server error and keeps the previous setting", async () => {
    mockFetch({ "PATCH /api/bff/profile/factors": { status: 400, body: { error: "Keep at least one method on." } } });
    renderFactors();

    await userEvent.click(screen.getByRole("switch", { name: "Email and password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Keep at least one method on.");
    expect(screen.getByRole("switch", { name: "Email and password" })).toBeChecked();
  });

  it("enrolls an authenticator app when the server asks for one, then saves", async () => {
    const wanted: AuthFactorSettings = { singleFactors: ["email-password", "email-authenticator"], secondFactor: null };
    let calls = 0;
    const fetchMock = mockFetch({
      "PATCH /api/bff/profile/factors": () => {
        calls += 1;
        return calls === 1
          ? { status: 409, body: { error: "Add an authenticator app first.", code: "AUTHENTICATOR_REQUIRED" } }
          : { body: { factors: wanted } };
      },
    });
    jest.mocked(authClient.twoFactor.enable).mockResolvedValue({
      data: { totpURI: "otpauth://totp/MU:a@example.org?secret=JBSWY3DPEHPK3PXP", backupCodes: ["one", "two"] },
      error: null,
    } as never);
    jest.mocked(authClient.twoFactor.verifyTotp).mockResolvedValue({ data: { token: "t" }, error: null } as never);
    const user = userEvent.setup();
    renderFactors();

    await user.click(screen.getByRole("switch", { name: "Email and authenticator" }));
    expect(await screen.findByText("Add an authenticator app before this method can be turned on.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Set up authenticator app" }));
    expect(authClient.twoFactor.enable).toHaveBeenCalledWith(expect.objectContaining({ password: "correct horse" }));

    await user.type(await screen.findByLabelText("Authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    await waitFor(() => expect(screen.getByRole("switch", { name: "Email and authenticator" })).toBeChecked());
    expect(authClient.twoFactor.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(2);
    expect(screen.queryByText("Add an authenticator app before this method can be turned on.")).not.toBeInTheDocument();
  });
});
