import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthScreenFallback } from "@/components/auth/auth-screen";
import { HostedAccountView } from "@/components/views/hosted-account-view";
import { accountImageSrc } from "@/lib/account-image";
import { authPageHref, clientIdFromPath } from "@/lib/auth-flow";
import { configuredSocialProviders, visibleSocialProviders } from "@/lib/auth-providers";
import { nestedAuthorizeFields } from "@/lib/authorize-params";
import { hostedPath, hostedSection, readHostedContext } from "@/lib/hosted-account";
import { findPublicClient } from "@/server/oauth/oauth-repository";
import { getOauthService } from "@/server/oauth/runtime";
import { readLiveSession } from "@/server/profile/account-overview-runtime";

export const metadata: Metadata = { title: "Your account" };

type Props = { params: Promise<{ section?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function AccountGate({ params, searchParams }: Props) {
  await connection();
  const section = hostedSection((await params).section);
  if (!section) {
    notFound();
  }
  const search = await searchParams;
  const one = (name: string) => (typeof search[name] === "string" ? (search[name] as string) : null);
  const context = readHostedContext(search);
  const link = one("link");
  const clientId = context.clientId ?? clientIdFromPath(context.returnTo);
  const session = await readLiveSession();
  if (!session) {
    redirect(authPageHref("/sign-in", clientId, hostedPath(section.path, context, link ? { link } : {})));
  }
  const client = clientId ? await findPublicClient(clientId).catch(() => null) : null;
  const callback =
    client && context.redirectUri
      ? ((await getOauthService()?.logoutRedirect({ clientId: client.clientId, idTokenHint: null, redirectUri: context.redirectUri, state: context.state })) ?? null)
      : null;
  const iosLoginMode = Boolean(client?.iosLoginMode) || nestedAuthorizeFields(context.returnTo)?.platform.trim().toLowerCase() === "ios";
  return (
    <HostedAccountView
      section={section.id}
      context={context}
      app={client ? { id: client.id, title: client.title, imageUrl: accountImageSrc(client.imageUrl, client.id) } : null}
      callback={callback}
      allowedProviders={client ? visibleSocialProviders(configuredSocialProviders(), { iosLoginMode, hideSocialLogin: client.hideSocialLogin }).map((item) => item.provider) : undefined}
      link={link}
      error={one("error")}
    />
  );
}

export default function AccountPage(props: Props) {
  return (
    <Suspense fallback={<AuthScreenFallback label="Loading account" />}>
      <AccountGate {...props} />
    </Suspense>
  );
}
