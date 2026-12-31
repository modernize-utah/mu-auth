"use client";

import Link from "next/link";
import { AuthPolicies, AuthScreen, authSubmitClass, PortalMark } from "@/components/auth/auth-screen";
import { ErrorState, LoadingState } from "@/components/feedback/states";
import { AppsManager, DeleteAccount, EmailStatus, ProvidersManager, SignInAgain, WithOverview } from "@/components/profile/account-manager";
import { Button } from "@/components/ui/button";
import { MethodsSection, PasskeysSection } from "@/components/views/account-sections";
import { useProfile } from "@/hooks/use-profile";
import { HOSTED_SECTIONS, hostedPath, withAccountEvent, type HostedContext, type HostedSection } from "@/lib/hosted-account";

function Security({ back }: { back: string }) {
  const profile = useProfile();
  if (profile.isPending) return <LoadingState label="Loading security settings" rows={2} />;
  if (profile.isError) return <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} />;
  return (
    <>
      <PasskeysSection data={profile.data} back={back} />
      <MethodsSection data={profile.data} back={back} />
    </>
  );
}

export function HostedAccountView({
  section,
  context,
  app,
  callback,
  allowedProviders,
  link,
  error,
}: {
  section: HostedSection;
  context: HostedContext;
  app: { id: string; title: string; imageUrl: string | null } | null;
  callback: string | null;
  allowedProviders?: string[];
  link: string | null;
  error: string | null;
}) {
  const path = HOSTED_SECTIONS.find((item) => item.id === section)?.path ?? "/account";
  const back = hostedPath(path, context);
  const disconnected = withAccountEvent(callback, "account_disconnected");
  const apps = (overview: Parameters<typeof AppsManager>[0]["overview"]) => (
    <AppsManager overview={overview} onDisconnected={(id) => (id === app?.id && disconnected ? window.location.assign(disconnected) : undefined)} />
  );

  return (
    <AuthScreen>
      <header className="flex flex-col items-center text-center">
        <div>
          <PortalMark imageUrl={app?.imageUrl ?? null} />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Your account</h1>
      </header>
      <nav aria-label="Account sections" className="flex flex-wrap justify-center gap-1">
        {HOSTED_SECTIONS.map((item) => (
          <Button key={item.id} asChild variant={item.id === section ? "secondary" : "ghost"}>
            <Link href={hostedPath(item.path, context)} aria-current={item.id === section ? "page" : undefined}>
              {item.label}
            </Link>
          </Button>
        ))}
      </nav>
      <WithOverview>
        {(overview) => (
          <>
            <p className="text-center text-sm break-words text-muted-foreground">Signed in as {overview.email}</p>
            <EmailStatus overview={overview} />
            {section === "overview" ? apps(overview) : null}
            {section === "security" ? <Security back={back} /> : null}
            {section === "providers" ? <ProvidersManager overview={overview} back={back} highlight={link} allowed={allowedProviders} initialError={error} /> : null}
            {section === "delete" ? (
              <>
                {app && !overview.isChild && overview.apps.some((item) => item.id === app.id) ? apps({ ...overview, apps: overview.apps.filter((item) => item.id === app.id) }) : null}
                <DeleteAccount overview={overview} back={back} afterDelete={withAccountEvent(callback, "account_deleted")} />
              </>
            ) : null}
          </>
        )}
      </WithOverview>
      {context.returnTo && section === "security" ? (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-center text-muted-foreground">When you are done, sign in again with your new method.</p>
          <SignInAgain back={context.returnTo} />
        </div>
      ) : null}
      {context.returnTo && section !== "security" ? (
        <Button asChild className={authSubmitClass}>
          <a href={context.returnTo}>Continue{app ? ` to ${app.title}` : ""}</a>
        </Button>
      ) : null}
      {callback && app ? (
        <Button asChild variant="outline" className={authSubmitClass}>
          <a href={callback}>Return to {app.title}</a>
        </Button>
      ) : null}
      <AuthPolicies />
    </AuthScreen>
  );
}
