/**
 * @jest-environment jsdom
 */
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AccountMobileForm } from "@/components/accounts/account-mobile-form";
import { renderWithQuery } from "@/test/render";

const empty = { mobileClientId: null, callbacks: [], accountScope: false, iosLoginMode: false, hideSocialLogin: false, webhookUrl: null };

it("enables a mobile client and shows the issued webhook secret", async () => {
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  const user = userEvent.setup();
  global.fetch = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => ({
    ok: true,
    json: async () =>
      init?.method === "PUT" ? { ...empty, mobileClientId: "muc_m_1", webhookUrl: "https://example.org/h", webhookSecret: "muw_1" } : empty,
  })) as unknown as typeof fetch;
  renderWithQuery(<AccountMobileForm accountId="tenant_a" canEdit />);
  await user.click(await screen.findByRole("switch", { name: "Direct mobile sign-in" }));
  await user.type(screen.getByLabelText("Mobile callback URLs"), "org.example.app:/cb");
  await user.type(screen.getByLabelText("Deletion webhook URL"), "https://example.org/h");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByLabelText("Mobile client ID")).toHaveValue("muc_m_1");
  expect(screen.getByLabelText("Webhook signing secret")).toHaveValue("muw_1");
  const put = (global.fetch as jest.Mock).mock.calls.find((call) => call[1]?.method === "PUT");
  expect(JSON.parse(put[1].body)).toMatchObject({ enabled: true, callbacks: ["org.example.app:/cb"] });
});
