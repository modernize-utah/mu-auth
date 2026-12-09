/**
 * @jest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { ProfileCredentials } from "@/components/views/profile-credentials";

jest.mock("../../lib/auth-client", () => ({
  authClient: { passkey: { addPasskey: jest.fn(), deletePasskey: jest.fn() } },
}));

describe("profile passkeys", () => {
  it("shows Apple and Google instead of two This device rows", () => {
    render(
      <ProfileCredentials
        passkeys={[
          {
            id: "apple",
            name: "This device",
            deviceType: "multiDevice",
            backedUp: true,
            aaguid: "00000000-0000-0000-0000-000000000000",
            createdAt: null,
          },
          {
            id: "google",
            name: "This device",
            deviceType: "multiDevice",
            backedUp: true,
            aaguid: "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
            createdAt: null,
          },
        ]}
        onChanged={async () => undefined}
      />,
    );

    expect(screen.getByRole("button", { name: "Remove Apple Passwords" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Remove Google Password Manager" })).toBeVisible();
  });
});
