/**
 * @jest-environment jsdom
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HostedAccountView } from "@/components/views/hosted-account-view";
import { authClient } from "@/lib/auth-client";
import type { AccountOverview } from "@/lib/bff-types";
import type { HostedSection } from "@/lib/hosted-account";
import { renderWithQuery } from "@/test/render";

jest.mock("../../lib/auth-client", () => ({
  authClient: { linkSocial: jest.fn(), passkey: { addPasskey: jest.fn(), updatePasskey: jest.fn() }, twoFactor: { generateBackupCodes: jest.fn() } },
}));

const base: AccountOverview = {
  email: "ada@example.com", name: "Ada", needsVerification: false, relayDisabled: false, isChild: false, restrictedChild: false,
  recentSignIn: true, hasPassword: true,
  providers: [{ id: "p1", providerId: "google", label: "Google" }],
  availableProviders: [{ provider: "github", label: "GitHub" }, { provider: "apple", label: "Apple" }],
  apps: [{ id: "t1", name: "Demo" }], children: [{ id: "kid", name: "Kit" }], ownedApps: [{ id: "t2", name: "Owned" }],
};
const profile = {
  user: { id: "u", name: "Ada", email: "ada@example.com" },
  factors: { singleFactors: ["email-password", "otp"], secondFactor: "authenticator" },
  factorCapabilities: { hasPassword: true, hasAuthenticator: true, hasPasskey: true },
  passkeys: [{ id: "k1", name: "Phone", deviceType: "multiDevice", backedUp: true, aaguid: null, createdAt: null }],
};
let posted: object[];

function show(section: HostedSection, overrides: Partial<AccountOverview> = {}, returnTo: string | null = null) {
  posted = [];
  global.fetch = jest.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      posted.push(JSON.parse(String(init.body)));
      return { ok: true, json: async () => ({}) };
    }
    return { ok: true, json: async () => (path.endsWith("profile") ? profile : { ...base, ...overrides }) };
  }) as unknown as typeof fetch;
  renderWithQuery(
    <HostedAccountView section={section} context={{ clientId: "c", redirectUri: null, state: null, returnTo }} app={{ id: "t1", title: "Demo", imageUrl: null }} callback={returnTo ? null : "org.a.b:/cb"} link="apple" error={null} />,
  );
}
const click = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
const confirm = (name: string) => userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name }));

beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

it("disconnects an app and links back", async () => {
  show("overview", { relayDisabled: true });
  expect(screen.getByRole("link", { name: "Return to Demo" })).toHaveAttribute("href", "org.a.b:/cb");
  expect(await screen.findByText("Email forwarding is off")).toBeVisible();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  await click("Disconnect Demo");
  await confirm("Disconnect");
  await waitFor(() => expect(posted).toEqual([{ action: "disconnect-app", id: "t1" }]));
});

it("connects and disconnects providers", async () => {
  (authClient.linkSocial as jest.Mock).mockResolvedValue({ data: null, error: { message: "Nope" } });
  show("providers", {}, "/oauth/authorize?client_id=c");
  expect(screen.getByRole("link", { name: "Continue to Demo" })).toBeVisible();
  await click("Disconnect Google");
  await confirm("Disconnect");
  await waitFor(() => expect(posted).toEqual([{ action: "disconnect-provider", id: "p1" }]));
  await click("Connect Apple");
  expect(authClient.linkSocial).toHaveBeenCalledWith(expect.objectContaining({ provider: "apple" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
});

it("manages passwords, passkeys, and backup codes", async () => {
  (authClient.passkey.updatePasskey as jest.Mock).mockResolvedValue({ data: {}, error: null });
  (authClient.twoFactor.generateBackupCodes as jest.Mock).mockResolvedValue({ data: { backupCodes: ["fresh-code"] }, error: null });
  show("security", { needsVerification: true });
  expect(await screen.findByText(/anyone with access to your email/)).toBeVisible();
  await click("Rename Phone");
  await userEvent.clear(screen.getByLabelText("Passkey name"));
  await userEvent.type(screen.getByLabelText("Passkey name"), "Work");
  await click("Save name");
  expect(authClient.passkey.updatePasskey).toHaveBeenCalledWith({ id: "k1", name: "Work" });
  await userEvent.type(screen.getByLabelText("Current password"), "old-password-1");
  await userEvent.type(screen.getByLabelText("New password"), "new-password-1");
  await click("Change password");
  expect(await screen.findByText("Password saved")).toBeVisible();
  await userEvent.type(screen.getByLabelText("Password for new backup codes"), "new-password-1");
  await click("Create new backup codes");
  expect(await screen.findByText("fresh-code")).toBeVisible();
});

it("asks for a fresh sign-in on security settings", async () => {
  show("security", { recentSignIn: false, hasPassword: false }, "/oauth/authorize?client_id=c");
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Sign in again" })).toHaveLength(3));
});

it("deletes child accounts and warns before deleting", async () => {
  show("delete");
  expect(await screen.findByText("Owned")).toBeVisible();
  expect(screen.getByRole("button", { name: "Delete my account" })).toBeDisabled();
  await click("Delete Kit");
  await userEvent.type(screen.getAllByLabelText("Type DELETE to confirm")[0]!, "DELETE");
  await click("Delete child account");
  await waitFor(() => expect(posted).toEqual([{ action: "delete-account", confirm: "DELETE", childId: "kid" }]));
});

it("sends children to their parent", async () => {
  show("delete", { isChild: true });
  expect(await screen.findByText(/Ask your parent/)).toBeVisible();
});

it("requires a fresh sign-in to delete", async () => {
  show("delete", { recentSignIn: false });
  expect(await screen.findAllByRole("button", { name: "Sign in again" })).toHaveLength(2);
});
