"use client";

import { toast } from "sonner";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { PageHeader } from "@/components/layout/page";
import { ScrollPanel } from "@/components/layout/scroll-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRevokeSession, useSessions } from "@/hooks/use-sessions";
import { AUTHENTICATOR_LABELS, isAuthenticator } from "@/lib/auth-providers";
import type { SessionRow } from "@/lib/bff-types";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value: string) {
  return dateFormat.format(new Date(value));
}

function authenticatorLabel(value: string) {
  return isAuthenticator(value) ? AUTHENTICATOR_LABELS[value] : value;
}

function SessionItem({ session }: { session: SessionRow }) {
  const revoke = useRevokeSession();
  const revokedAt = session.revokedAt;
  const revoked = revokedAt !== null;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{session.accountTitle}</p>
          {revoked ? <Badge variant="outline">Revoked</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground">{authenticatorLabel(session.authenticator)}</p>
        <p className="text-xs text-muted-foreground">
          Signed in {formatDate(session.createdAt)}
          {revokedAt ? ` · Revoked ${formatDate(revokedAt)}` : ` · Expires ${formatDate(session.expiresAt)}`}
        </p>
      </div>
      {revoked ? null : (
        <ConfirmDialog
          title={`Sign out of ${session.accountTitle}?`}
          description="This ends the session for that application. You will need to sign in to it again."
          confirmLabel="Revoke session"
          destructive
          onConfirm={() =>
            revoke.mutate(session.id, {
              onSuccess: () => toast.success(`Signed out of ${session.accountTitle}`),
              onError: (error) => toast.error(error.message),
            })
          }
          trigger={
            <Button type="button" variant="outline" disabled={revoke.isPending}>
              {revoke.isPending ? "Revoking…" : "Revoke"}
            </Button>
          }
        />
      )}
    </li>
  );
}

export function SessionsView() {
  const sessions = useSessions();

  return (
    <ScrollPanel>
      <PageHeader
        title="Sessions"
        description="A session belongs to one user, one authenticator, and one account. Signing in to another account does not replace this session."
      />
      {sessions.isPending ? <LoadingState label="Loading sessions" /> : null}
      {sessions.isError ? <ErrorState message={sessions.error.message} onRetry={() => void sessions.refetch()} /> : null}
      {sessions.data?.length === 0 ? (
        <EmptyState title="No application sessions yet" description="Sign in to an application and its session appears here." />
      ) : null}
      {sessions.data && sessions.data.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {sessions.data.map((session) => (
            <SessionItem key={session.id} session={session} />
          ))}
        </ul>
      ) : null}
    </ScrollPanel>
  );
}
