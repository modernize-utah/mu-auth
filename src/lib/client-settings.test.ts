import { clientSettingsFilename, googleWebClientSettings } from "@/lib/client-settings";

describe("google web client settings", () => {
  it("uses the Google client secret JSON contract", () => {
    const settings = googleWebClientSettings({
      clientId: "muc_exampleclientid1234",
      clientSecret: "mus_example_secret",
      projectId: "musical-draft",
      issuer: "https://mu-auth.org/",
      redirectUris: ["https://app.example.org/callback", "http://localhost:3000/callback"],
      domains: ["example.org", "localhost"],
    });

    expect(Object.keys(settings)).toEqual(["web"]);
    expect(Object.keys(settings.web)).toEqual([
      "client_id",
      "project_id",
      "auth_uri",
      "token_uri",
      "auth_provider_x509_cert_url",
      "client_secret",
      "redirect_uris",
      "javascript_origins",
    ]);
    expect(settings).toEqual({
      web: {
        client_id: "muc_exampleclientid1234",
        project_id: "musical-draft",
        auth_uri: "https://mu-auth.org/oauth/authorize",
        token_uri: "https://mu-auth.org/oauth/token",
        auth_provider_x509_cert_url: "https://mu-auth.org/.well-known/openid-configuration",
        client_secret: "mus_example_secret",
        redirect_uris: ["https://app.example.org/callback", "http://localhost:3000/callback"],
        javascript_origins: [
          "https://example.org",
          "http://localhost",
          "https://app.example.org",
          "http://localhost:3000",
        ],
      },
    });
    expect(clientSettingsFilename(settings.web.client_id)).toBe(
      "client_secret_muc_exampleclientid1234.json",
    );
  });
});
