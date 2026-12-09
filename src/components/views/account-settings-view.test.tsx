/**
 * @jest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountSettingsView } from "@/components/views/account-settings-view";
import { rememberClientSecret } from "@/lib/client-secret";

const account = {
  id: "tenant_musical",
  slug: "musical-draft",
  title: "Musical Draft",
  description: "A draft",
  imageUrl: null,
  clientId: "muc_xAcqAfIeT07P5Ei-RTDRf0zr",
  domains: [],
  callbacks: [],
  allowlist: [],
  role: "owner" as const,
  hasClientSecret: true,
};

function renderView(section: "application" | "credentials") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AccountSettingsView accountId={account.id} section={section} />
    </QueryClientProvider>,
  );
}

describe("AccountSettingsView credentials", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("shows the client id in its own field and copies it", async () => {
    const user = userEvent.setup();
    const writeText = jest.spyOn(navigator.clipboard, "writeText");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ account }),
    }) as unknown as typeof fetch;

    renderView("credentials");

    expect(await screen.findByLabelText("Client ID")).toHaveValue(account.clientId);
    expect(screen.queryByLabelText("Client secret")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Sign-in methods" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy Client ID" }));
    expect(writeText).toHaveBeenCalledWith(account.clientId);
    expect(await screen.findByRole("button", { name: "Client ID copied" })).toBeInTheDocument();
  });

  it("opens a dialog with a rotated secret and hides it on close", async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return {
          ok: true,
          json: async () => ({
            account: {
              ...account,
              callbacks: ["https://app.example.org/callback"],
              domains: ["example.org"],
              clientSecret: "mus_new_secret",
            },
          }),
        };
      }
      return { ok: true, json: async () => ({ account }) };
    }) as unknown as typeof fetch;
    URL.createObjectURL = jest.fn(() => "blob:settings");
    URL.revokeObjectURL = jest.fn();

    renderView("credentials");
    await user.click(await screen.findByRole("button", { name: "Rotate client secret" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Client ID")).toHaveValue(account.clientId);
    expect(within(dialog).getByLabelText("Client secret")).toHaveValue("mus_new_secret");
    expect(within(dialog).getByText(/you will not see this secret again/i)).toBeInTheDocument();
    const put = (global.fetch as jest.Mock).mock.calls.find((call) => call[1]?.method === "PUT");
    const saved = JSON.parse(put[1].body);
    expect(saved).toMatchObject({ title: account.title, rotateSecret: true });
    expect(saved).not.toHaveProperty("providers");
    expect(sessionStorage.getItem(`mu-auth:client-secret:${account.id}`)).toBe("mus_new_secret");

    await user.click(within(dialog).getByRole("button", { name: "Download JSON" }));
    expect(URL.createObjectURL).toHaveBeenCalled();

    await user.click(within(dialog).getAllByRole("button", { name: "Close" })[0]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Client secret")).not.toBeInTheDocument();
    expect(sessionStorage.getItem(`mu-auth:client-secret:${account.id}`)).toBeNull();
  });

  it("offers an image URL or a file upload", async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ account }),
    }) as unknown as typeof fetch;

    renderView("application");

    expect(await screen.findByLabelText("Image URL")).toBeInTheDocument();
    expect(screen.queryByLabelText("Image file")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Upload a file" }));

    expect(screen.getByLabelText("Image file")).toBeInTheDocument();
    expect(screen.queryByLabelText("Image URL")).not.toBeInTheDocument();
  });

  it("opens the issued secret from account creation", async () => {
    rememberClientSecret(account.id, "mus_issued_once");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ account }),
    }) as unknown as typeof fetch;

    renderView("credentials");

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Client secret")).toHaveValue("mus_issued_once");
  });
});
