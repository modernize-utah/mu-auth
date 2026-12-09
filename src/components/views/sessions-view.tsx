"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ScrollPanel } from "@/components/layout/scroll-panel";
import { AUTHENTICATOR_LABELS, isAuthenticator } from "@/lib/providers";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";

type SessionRow = {
  id: string;
  accountId: string;
  accountTitle: string;
  authenticator: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
};

export function SessionsView() {
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async () => {
      const response = await fetch("/api/bff/sessions");
      const body = (await response.json()) as { sessions: SessionRow[]; error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load sessions");
      }
      return body.sessions;
    },
  });
  const revoke = useMutation({
    mutationFn: async (sessionId: string) => {
      const response = await fetch("/api/bff/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      if (!response.ok) {
        throw new Error("Could not revoke the session");
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });

  return (
    <ScrollPanel>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sessions</h1>
        <p className="text-sm text-muted-foreground">
          A session belongs to one user, one authenticator, and one account. Signing in to another account does not replace this session.
        </p>
      </div>
      {sessions.isPending ? <p>Loading sessions</p> : null}
      {sessions.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {sessions.error.message}
        </p>
      ) : null}
      {sessions.data?.length === 0 ? <p>No application sessions yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {sessions.data?.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
            <div>
              <p className="font-medium">{session.accountTitle}</p>
              <p className="text-sm text-muted-foreground">
                {isAuthenticator(session.authenticator) ? AUTHENTICATOR_LABELS[session.authenticator] : session.authenticator}
                {session.revokedAt ? " · revoked" : ""}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(session.revokedAt) || revoke.isPending}
              onClick={() => revoke.mutate(session.id)}
            >
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    </ScrollPanel>
  );
}
