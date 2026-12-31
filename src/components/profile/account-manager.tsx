"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { NewPasswordField, PasswordField } from "@/components/auth/auth-fields";
import { AuthNotices } from "@/components/auth/auth-screen";
import { signInErrorMessage } from "@/lib/embedded-session";
import { BackupCodes } from "@/components/auth/authenticator-enrollment";
import { VerifyEmail } from "@/components/auth/email-challenge";
import { ProviderIcon } from "@/components/auth/provider-icon";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { ErrorState, LoadingState } from "@/components/feedback/states";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAccountActions, useAccountOverview } from "@/hooks/use-account-overview";
import { KEEP_PENDING, useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import { authPageHref, clientIdFromPath, unwrap } from "@/lib/auth-flow";
import type { AccountOverview, NamedItem } from "@/lib/bff-types";
import { APP_NAME } from "@/lib/brand";

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

/** Loads the account overview and hands it to `children`. */
export function WithOverview({ children }: { children: (overview: AccountOverview) => ReactNode }) {
  const overview = useAccountOverview();
  if (overview.isPending) return <LoadingState label="Loading account" rows={2} />;
  if (overview.isError) return <ErrorState message={overview.error.message} onRetry={() => void overview.refetch()} />;
  return <>{children(overview.data)}</>;
}

export function SignInAgain({ back }: { back: string }) {
  return (
    <form method="post" action="/oauth/leave" className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <p>For your security, sign in again before making this change.</p>
      <input type="hidden" name="next" value={authPageHref("/sign-in", clientIdFromPath(back), back)} />
      <Button type="submit" variant="outline" className="w-fit">
        Sign in again
      </Button>
    </form>
  );
}

export function EmailStatus({ overview }: { overview: AccountOverview }) {
  const { refresh } = useAccountActions();
  if (overview.relayDisabled) {
    return (
      <Section title="Email forwarding is off">
        <p className="text-sm text-muted-foreground">
          Apple is not forwarding email to your hidden address. Add a passkey or password so you can still sign in, or turn forwarding back on in your Apple Account settings.
        </p>
      </Section>
    );
  }
  return overview.needsVerification ? (
    <Section title="Verify your email">
      <VerifyEmail email={overview.email} onVerified={refresh} />
    </Section>
  ) : null;
}

export function ProvidersManager({
  overview,
  back,
  highlight,
  allowed,
  initialError,
}: {
  overview: AccountOverview;
  back: string;
  highlight?: string | null;
  allowed?: string[];
  initialError?: string | null;
}) {
  const { act } = useAccountActions();
  const { pending, error, run } = useAsyncAction("Could not update your providers.", signInErrorMessage(initialError));
  const connect = (provider: string) =>
    void run(async () => {
      unwrap(await authClient.linkSocial({ provider, callbackURL: back, errorCallbackURL: back }), "Could not connect that provider.");
      return KEEP_PENDING;
    });
  const available = overview.availableProviders
    .filter((item) => !allowed || allowed.includes(item.provider))
    .sort((a, b) => Number(b.provider === highlight) - Number(a.provider === highlight));

  return (
    <Section title="Connected providers" description="Connect another way to sign in, or disconnect one you no longer use.">
      <AuthNotices error={error} />
      {overview.providers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No providers connected yet.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border text-sm">
          {overview.providers.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 p-3">
              <span className="flex items-center gap-2">
                <ProviderIcon provider={item.providerId} />
                {item.label}
              </span>
              <ConfirmDialog
                title={`Disconnect ${item.label}?`}
                description={`You will no longer be able to sign in with ${item.label}.`}
                confirmLabel="Disconnect"
                destructive
                onConfirm={() =>
                  void run(async () => {
                    await act({ action: "disconnect-provider", id: item.id });
                    toast.success(`${item.label} disconnected`);
                  })
                }
                trigger={
                  <Button type="button" variant="outline" disabled={pending} aria-label={`Disconnect ${item.label}`}>
                    Disconnect
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 && !overview.recentSignIn ? <SignInAgain back={back} /> : null}
      {available.length > 0 && overview.recentSignIn ? (
        <div className="flex flex-wrap gap-2">
          {available.map((item) => (
            <Button key={item.provider} type="button" variant={item.provider === highlight ? "default" : "outline"} disabled={pending} onClick={() => connect(item.provider)}>
              <ProviderIcon provider={item.provider} className="size-4" />
              Connect {item.label}
            </Button>
          ))}
        </div>
      ) : null}
    </Section>
  );
}

export function PasswordManager({ overview, back }: { overview: AccountOverview; back: string }) {
  const { act } = useAccountActions();
  const { pending, error, message, setMessage, run } = useAsyncAction("Could not save your password.");
  const [currentPassword, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  if (overview.restrictedChild) {
    return (
      <Section title="Password">
        <p className="text-sm text-muted-foreground">Ask your parent to change your password.</p>
      </Section>
    );
  }
  return (
    <Section title="Password" description={overview.hasPassword ? "Change the password for this account." : "Add a password as another way to sign in."}>
      <AuthNotices error={error} message={message} />
      {!overview.hasPassword && !overview.recentSignIn ? (
        <SignInAgain back={back} />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await act({ action: "set-password", password, ...(overview.hasPassword ? { currentPassword } : {}) });
              setCurrent("");
              setPassword("");
              setMessage("Password saved");
            });
          }}
        >
          <input type="email" autoComplete="username" value={overview.email} readOnly hidden aria-hidden />
          {overview.hasPassword ? <PasswordField id="current-password" label="Current password" value={currentPassword} onChange={setCurrent} /> : null}
          <NewPasswordField id="new-password" label="New password" value={password} onChange={setPassword} />
          <Button type="submit" className="w-fit" disabled={pending}>
            {overview.hasPassword ? "Change password" : "Add password"}
          </Button>
        </form>
      )}
    </Section>
  );
}

export function BackupCodesManager({ hasPassword }: { hasPassword: boolean }) {
  const { pending, error, run } = useAsyncAction("Could not create new backup codes.");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  return (
    <form
      className="flex flex-col gap-3 border-t pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const data = unwrap(await authClient.twoFactor.generateBackupCodes(hasPassword ? { password } : {}), "Could not create new backup codes.");
          setCodes(data?.backupCodes ?? []);
          setPassword("");
        });
      }}
    >
      <AuthNotices error={error} />
      {codes.length > 0 ? (
        <BackupCodes codes={codes} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">New backup codes replace the old ones.</p>
          {hasPassword ? <PasswordField id="backup-codes-password" label="Password for new backup codes" value={password} onChange={setPassword} /> : null}
          <Button type="submit" variant="outline" className="w-fit" disabled={pending}>
            Create new backup codes
          </Button>
        </>
      )}
    </form>
  );
}

export function AppsManager({ overview, onDisconnected }: { overview: AccountOverview; onDisconnected?: (id: string) => void }) {
  const { act } = useAccountActions();
  const { pending, error, run } = useAsyncAction("Could not disconnect that app.");
  return (
    <Section title="Connected apps" description="Disconnecting signs you out of that app everywhere and asks it to delete your data.">
      <AuthNotices error={error} />
      {overview.apps.length === 0 ? (
        <p className="text-sm text-muted-foreground">No apps connected.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border text-sm">
          {overview.apps.map((app) => (
            <li key={app.id} className="flex items-center justify-between gap-3 p-3">
              <span className="min-w-0 break-words">{app.name}</span>
              <ConfirmDialog
                title={`Disconnect ${app.name}?`}
                description={`${app.name} is responsible for deleting the data it keeps. Your ${APP_NAME} account stays.`}
                confirmLabel="Disconnect"
                destructive
                onConfirm={() =>
                  void run(async () => {
                    await act({ action: "disconnect-app", id: app.id });
                    toast.success(`${app.name} disconnected`);
                    onDisconnected?.(app.id);
                  })
                }
                trigger={
                  <Button type="button" variant="outline" disabled={pending} aria-label={`Disconnect ${app.name}`}>
                    Disconnect
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function DeleteForm({ id, label, childId, onDeleted }: { id: string; label: string; childId?: string; onDeleted: (code: string) => void }) {
  const { act } = useAccountActions();
  const { pending, error, run } = useAsyncAction("Could not delete the account.");
  const [confirm, setConfirm] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const result = await act({ action: "delete-account", confirm, childId });
          onDeleted(result.confirmationCode ?? "");
          return result.signedOut ? KEEP_PENDING : undefined;
        });
      }}
    >
      <AuthNotices error={error} />
      <FormField id={id} label="Type DELETE to confirm">
        {(control) => <Input {...control} value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" autoCapitalize="characters" />}
      </FormField>
      <Button type="submit" variant="destructive" className="w-fit" disabled={pending || confirm.trim() !== "DELETE"}>
        {label}
      </Button>
    </form>
  );
}

function Removed({ title, items }: { title: string; items: NamedItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="text-sm">
      <p className="font-medium">{title}</p>
      <ul className="list-disc pl-5 text-muted-foreground">
        {items.map((item) => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
    </div>
  );
}

export function DeleteAccount({ overview, back, afterDelete }: { overview: AccountOverview; back: string; afterDelete?: string | null }) {
  const [child, setChild] = useState<string | null>(null);
  if (overview.isChild) {
    return (
      <Section title="Delete account">
        <p className="text-sm text-muted-foreground">This is a child account. Ask your parent to delete it.</p>
      </Section>
    );
  }
  return (
    <>
      {overview.children.length > 0 ? (
        <Section title="Child accounts">
          {!overview.recentSignIn ? <SignInAgain back={back} /> : null}
          {overview.children.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span>{item.name}</span>
                {overview.recentSignIn ? (
                  <Button type="button" variant="outline" aria-label={`Delete ${item.name}`} onClick={() => setChild(child === item.id ? null : item.id)}>
                    {child === item.id ? "Cancel" : "Delete"}
                  </Button>
                ) : null}
              </div>
              {child === item.id ? (
                <DeleteForm id={`delete-${item.id}`} childId={item.id} label="Delete child account" onDeleted={() => toast.success(`${item.name} was deleted`)} />
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}
      <Section
        title="Delete account"
        description={`Permanently deletes your ${APP_NAME} account and signs you out of every app. This cannot be undone.`}
      >
        <Removed title="These child accounts will also be deleted:" items={overview.children} />
        <Removed title="These apps you own will also be deleted:" items={overview.ownedApps} />
        {overview.recentSignIn ? (
          <DeleteForm
            id="delete-account"
            label="Delete my account"
            onDeleted={(code) => window.location.assign(afterDelete ?? `/data-deletion/status?code=${encodeURIComponent(code)}`)}
          />
        ) : (
          <SignInAgain back={back} />
        )}
      </Section>
    </>
  );
}
