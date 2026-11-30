"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

type ProfileResponse = {
  user: { name: string; email: string; username: string | null; image: string | null } | null;
  authenticator: string | null;
  connections: Array<{ providerId: string; label: string }>;
  error?: string;
};

export function ProfileView() {
  const profile = useQuery({
    queryKey: queryKeys.profile,
    queryFn: async () => {
      const response = await fetch("/api/bff/profile");
      const body = (await response.json()) as ProfileResponse;
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load your profile");
      }
      return body;
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Your identity</h1>
        <p className="text-sm text-muted-foreground">
          Provider connections stay on your user. An application session records which one you used for that account.
        </p>
      </div>
      {profile.isPending ? <p>Loading profile</p> : null}
      {profile.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {profile.error.message}
        </p>
      ) : null}
      {profile.data?.user ? (
        <div className="rounded-lg border border-border p-4">
          <p className="font-medium">{profile.data.user.name}</p>
          <p className="text-sm text-muted-foreground">
            {profile.data.user.email}
            {profile.data.user.username ? ` · ${profile.data.user.username}` : ""}
          </p>
          <h2 className="mt-4 text-sm font-medium">Connected providers</h2>
          {profile.data.connections.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : null}
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {profile.data.connections.map((connection) => (
              <li key={connection.providerId}>{connection.label}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
