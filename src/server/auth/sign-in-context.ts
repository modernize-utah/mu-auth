import "server-only";
import { headers } from "next/headers";
import { connection } from "next/server";
import { accountImageSrc } from "@/lib/account-image";
import { clientIdFromPath, LAST_METHOD_COOKIE, readCookie } from "@/lib/auth-flow";
import { configuredSocialProviders, isAuthenticator, LOCAL_AUTHENTICATORS, visibleSocialProviders, type Authenticator } from "@/lib/auth-providers";
import { requestsMfa } from "@/lib/auth-strength";
import { nestedAuthorizeFields } from "@/lib/authorize-params";
import { APP_NAME } from "@/lib/brand";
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
  loginHint: string;
  lastMethod: Authenticator | null;
};

export async function loadSignInContext(search: {
  client_id?: string;
  return_to?: string;
}): Promise<SignInContext> {
  await connection();
  const configured = Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
  const returnTo = safeInternalPath(search.return_to ?? null);
  const request = nestedAuthorizeFields(returnTo);
  const clientId = request?.clientId || search.client_id || clientIdFromPath(returnTo);
  let title = APP_NAME;
  let description = `Sign in once, then use that identity across ${APP_NAME} applications.`;
  let imageUrl: string | null = null;
  const mfa = requestsMfa(request?.acrValues);
  const methods: Authenticator[] = mfa ? ["passkey", "email-password"] : [...LOCAL_AUTHENTICATORS];
  const policy = { iosLoginMode: request?.platform.trim().toLowerCase() === "ios", hideSocialLogin: mfa };

  if (clientId && hasDatabase()) {
    const account = await findPublicClient(clientId).catch(() => null);
    if (account) {
      title = account.title;
      description = account.description || `Sign in to ${account.title}.`;
      imageUrl = accountImageSrc(account.imageUrl, account.id);
      policy.iosLoginMode ||= account.iosLoginMode;
      policy.hideSocialLogin ||= account.hideSocialLogin;
    }
  }
  if (mfa) {
    description = `${title} requires a passkey, or a password with a second step.`;
  }

  const social = visibleSocialProviders(configuredSocialProviders(), policy).map((item) => ({
    authenticator: item.authenticator,
    provider: item.provider,
    label: item.label,
  }));
  const last = readCookie((await headers()).get("cookie"), LAST_METHOD_COOKIE) ?? "";

  return {
    configured,
    title,
    description,
    imageUrl,
    returnTo,
    clientId,
    methods,
    social,
    loginHint: (request?.loginHint ?? "").slice(0, 320),
    lastMethod: isAuthenticator(last) ? last : null,
  };
}
