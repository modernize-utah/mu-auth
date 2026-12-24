"use client";

import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { PageHeader } from "@/components/layout/page";
import { ScrollPanel } from "@/components/layout/scroll-panel";
import { Badge } from "@/components/ui/badge";
import { useDirectory } from "@/hooks/use-directory";

export function DirectoryView() {
  const directory = useDirectory();

  return (
    <ScrollPanel>
      <PageHeader
        title="Directory"
        description={`Users belong to many accounts. This list is the people who can sign in to ${directory.data?.account.title ?? "the current account"}, with each provider they have connected.`}
      />
      {directory.isPending ? <LoadingState label="Loading directory" /> : null}
      {directory.isError ? <ErrorState message={directory.error.message} onRetry={() => void directory.refetch()} /> : null}
      {directory.data?.users.length === 0 ? (
        <EmptyState title="No users yet" description="People appear here after they join this account." />
      ) : null}
      {directory.data && directory.data.users.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {directory.data.users.map((user) => (
            <li key={user.userId} className="flex flex-col gap-2 rounded-lg border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{user.name}</p>
                <Badge variant="secondary" className="capitalize">
                  {user.role}
                </Badge>
              </div>
              <p className="text-sm break-all text-muted-foreground">
                {user.email}
                {user.username ? ` · ${user.username}` : ""}
              </p>
              <p className="text-sm">
                {user.connections.length > 0
                  ? user.connections.map((connection) => connection.label).join(", ")
                  : "No provider connections yet"}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </ScrollPanel>
  );
}
