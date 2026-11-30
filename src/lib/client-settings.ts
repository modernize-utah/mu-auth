export type GoogleWebClientSettings = {
  web: {
    client_id: string;
    project_id: string;
    auth_uri: string;
    token_uri: string;
    auth_provider_x509_cert_url: string;
    client_secret: string;
    redirect_uris: string[];
    javascript_origins: string[];
  };
};

function issuerBase(issuer: string) {
  return issuer.replace(/\/$/, "");
}

function localHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost");
}

export function javascriptOrigins(domains: string[], redirectUris: string[]) {
  const origins: string[] = [];
  const seen = new Set<string>();
  function add(origin: string) {
    if (!seen.has(origin)) {
      seen.add(origin);
      origins.push(origin);
    }
  }
  for (const domain of domains) {
    add(`${localHost(domain) ? "http" : "https"}://${domain}`);
  }
  for (const redirect of redirectUris) {
    try {
      add(new URL(redirect).origin);
    } catch {
      // A callback that is not an absolute URL is omitted from the origin list.
    }
  }
  return origins;
}

export function googleWebClientSettings(input: {
  clientId: string;
  clientSecret: string;
  projectId: string;
  issuer: string;
  redirectUris: string[];
  domains: string[];
}): GoogleWebClientSettings {
  const issuer = issuerBase(input.issuer);
  return {
    web: {
      client_id: input.clientId,
      project_id: input.projectId,
      auth_uri: `${issuer}/oauth/authorize`,
      token_uri: `${issuer}/oauth/token`,
      auth_provider_x509_cert_url: `${issuer}/.well-known/openid-configuration`,
      client_secret: input.clientSecret,
      redirect_uris: input.redirectUris,
      javascript_origins: javascriptOrigins(input.domains, input.redirectUris),
    },
  };
}

export function clientSettingsFilename(clientId: string) {
  return `client_secret_${clientId}.json`;
}

export function downloadClientSettings(settings: GoogleWebClientSettings, clientId: string) {
  const blob = new Blob([`${JSON.stringify(settings, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = clientSettingsFilename(clientId);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
