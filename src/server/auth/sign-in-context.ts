import { accountImageSrc } from "@/lib/account-image";
import { configuredSocialProviders, LOCAL_AUTHENTICATORS, type Authenticator } from "@/lib/providers";
import { safeInternalPath } from "@/lib/return-to";
import { hasDatabase } from "@/server/db/client";
import { findPublicClient } from "@/server/oauth/oauth-repository";

export type SignInContext = {
  configured: boolean;
  title: string;
  description: string;
  imageUrl: string | null;
  returnTo: string | null;
  clientId: string | null;
  methods: Authenticator[];
  social: Array<{ authenticator: Authenticator; provider: string; label: string }>;
};

export async function loadSignInContext(search: {
  client_id?: string;
  return_to?: string;
}): Promise<SignInContext> {
  const configured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
  const returnTo = safeInternalPath(search.return_to ?? null);
  const clientId = search.client_id ?? null;
  let title = "Modernize Utah";
  let description = "Sign in once, then use that identity across Modernize Utah applications.";
  let imageUrl: string | null = null;
  let methods: Authenticator[] = [...LOCAL_AUTHENTICATORS];

  if (clientId && hasDatabase()) {
    const account = await findPublicClient(clientId).catch(() => null);
    if (account) {
      title = account.title;
      description = account.description || `Sign in to ${account.title}.`;
      imageUrl = accountImageSrc(account.imageUrl, account.id);
      methods = account.providers;
    }
  }

  const social = configuredSocialProviders()
    .filter((item) => !clientId || methods.includes(item.authenticator))
    .map((item) => ({
      authenticator: item.authenticator,
      provider: item.provider,
      label: item.label,
    }));

  return { configured, title, description, imageUrl, returnTo, clientId, methods, social };
}
