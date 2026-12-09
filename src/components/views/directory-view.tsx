"use client";

import { useQuery } from "@tanstack/react-query";
import { ScrollPanel } from "@/components/layout/scroll-panel";
import { queryKeys } from "@/lib/query-keys";

type DirectoryResponse = {
  account: { id: string; title: string };
  users: Array<{
    userId: string;
    name: string;
    email: string;
    username: string | null;
    role: string;
    connections: Array<{ providerId: string; label: string }>;
  }>;
};

export function DirectoryView() {
  const directory = useQuery({
    queryKey: queryKeys.directory,
    queryFn: async () => {
      const response = await fetch("/api/bff/directory");
      const body = (await response.json()) as DirectoryResponse & { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load the directory");
      }
      return body;
    },
  });

  return (
    <ScrollPanel>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Directory</h1>
        <p className="text-sm text-muted-foreground">
          Users belong to many accounts. This list is the people who can sign in to {directory.data?.account.title ?? "the current account"}, with each provider they have connected.
        </p>
      </div>
      {directory.isPending ? <p>Loading directory</p> : null}
      {directory.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {directory.error.message}
        </p>
      ) : null}
      {directory.data?.users.length === 0 ? <p>No users have joined this account yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {directory.data?.users.map((user) => (
          <li key={user.userId} className="rounded-lg border border-border p-4">
            <p className="font-medium">{user.name}</p>
            <p className="text-sm text-muted-foreground">
              {user.email}
              {user.username ? ` · ${user.username}` : ""} · {user.role}
            </p>
            <p className="mt-2 text-sm">
              {user.connections.length > 0
                ? user.connections.map((connection) => connection.label).join(", ")
                : "No provider connections yet"}
            </p>
          </li>
        ))}
      </ul>
    </ScrollPanel>
  );
}
