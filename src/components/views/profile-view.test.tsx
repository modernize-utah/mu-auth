/**
 * @jest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileView } from "@/components/views/profile-view";
import { authClient } from "../../lib/auth-client";

jest.mock("../../lib/auth-client", () => ({
  authClient: {
    isUsernameAvailable: jest.fn(),
    updateUser: jest.fn(),
  },
}));

const profile = {
  user: {
    name: "Jason S Baddley",
    email: "jasonbaddley+mason@gmail.com",
    username: "mjaddley",
    image: null,
  },
  authenticator: "email-password",
  connections: [{ providerId: "credential", label: "Password" }],
};

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ProfileView />
    </QueryClientProvider>,
  );
}

describe("profile", () => {
  beforeEach(() => {
    jest.mocked(authClient.isUsernameAvailable).mockReset();
    jest.mocked(authClient.updateUser).mockReset();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => profile,
    }) as unknown as typeof fetch;
  });

  it("saves a new name without checking the current username", async () => {
    const user = userEvent.setup();
    jest.mocked(authClient.updateUser).mockResolvedValue({ data: { status: true }, error: null });
    renderView();

    const name = await screen.findByLabelText("Name");
    expect(name).toHaveValue("Jason S Baddley");
    expect(screen.getByLabelText("Username")).toHaveValue("mjaddley");
    expect(screen.getByLabelText("Email")).toHaveValue("jasonbaddley+mason@gmail.com");

    await user.clear(name);
    await user.type(name, "Mason Baddley");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Saved");
    expect(authClient.isUsernameAvailable).not.toHaveBeenCalled();
    expect(authClient.updateUser).toHaveBeenCalledWith({
      name: "Mason Baddley",
      username: "mjaddley",
    });
  });

  it("rejects a username someone else already uses", async () => {
    const user = userEvent.setup();
    jest.mocked(authClient.isUsernameAvailable).mockResolvedValue({
      data: { available: false },
      error: null,
    });
    renderView();

    const username = await screen.findByLabelText("Username");
    await user.clear(username);
    await user.type(username, "takenname");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That username is already taken");
    expect(authClient.updateUser).not.toHaveBeenCalled();
  });
});
