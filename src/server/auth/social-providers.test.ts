jest.mock("better-auth/plugins/generic-oauth", () => ({ genericOAuth: jest.fn() }));

import { socialProviders } from "@/server/auth/social-providers";

describe("social providers", () => {
  const previousId = process.env.GOOGLE_CLIENT_ID;
  const previousSecret = process.env.GOOGLE_CLIENT_SECRET;

  afterEach(() => {
    process.env.GOOGLE_CLIENT_ID = previousId;
    process.env.GOOGLE_CLIENT_SECRET = previousSecret;
  });

  it("asks Google to let the person choose an account", () => {
    process.env.GOOGLE_CLIENT_ID = "google-id";
    process.env.GOOGLE_CLIENT_SECRET = "google-secret";

    expect(socialProviders()?.google).toEqual({
      clientId: "google-id",
      clientSecret: "google-secret",
      prompt: "select_account",
    });
  });
});
