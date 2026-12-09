/**
 * @jest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountsView } from "@/components/views/accounts-view";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AccountsView section="create" />
    </QueryClientProvider>,
  );
}

describe("account creation image", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accounts: [] }),
    }) as unknown as typeof fetch;
  });

  it("offers an image URL or a file upload", async () => {
    const user = userEvent.setup();
    renderView();

    expect(await screen.findByLabelText("Image URL")).toBeInTheDocument();
    expect(screen.queryByLabelText("Image file")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Upload a file" }));

    expect(screen.getByLabelText("Image file")).toBeInTheDocument();
    expect(screen.queryByLabelText("Image URL")).not.toBeInTheDocument();
  });
});
