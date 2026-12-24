"use client";

import { ErrorState, LoadingState } from "@/components/feedback/states";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { ProfileIdentityForm } from "@/components/profile/profile-identity-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileCredentials } from "@/components/views/profile-credentials";
import { ProfileFactors } from "@/components/views/profile-factors";
import { useProfile, useRefreshProfile } from "@/hooks/use-profile";
import type { ProfileSection } from "@/lib/app-sections";
import type { ProfileResponse } from "@/lib/bff-types";

const profileTabs: ListTabItem[] = [
  { id: "identity", label: "Profile", href: "/app/profile/identity", icon: "user-round" },
  { id: "providers", label: "Connected providers", href: "/app/profile/providers", icon: "link-2" },
  { id: "methods", label: "Sign-in methods", href: "/app/profile/methods", icon: "shield-check" },
  { id: "passkeys", label: "Passkeys", href: "/app/profile/passkeys", icon: "fingerprint" },
];

const NO_CAPABILITIES = { hasPassword: false, hasAuthenticator: false, hasPasskey: false };

function ConnectedProviders({ connections }: { connections: ProfileResponse["connections"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected providers</CardTitle>
        <CardDescription>These are the ways this identity can sign in.</CardDescription>
      </CardHeader>
      <CardContent>
        {connections.length === 0 ? (
          <p className="text-sm text-muted-foreground">No providers connected yet.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border text-sm">
            {connections.map((connection) => (
              <li key={connection.providerId} className="p-3">
                {connection.label}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ProfileView({ section = "identity" }: { section?: ProfileSection }) {
  const profile = useProfile();
  const refreshProfile = useRefreshProfile();
  const onChanged = async () => {
    await refreshProfile();
  };
  const data = profile.data;
  const user = data?.user ?? null;

  return (
    <ListTabs
      label="Profile"
      title="Your identity"
      description="Update the name and username on this sign-in. Email and provider connections stay with the account."
      tabs={profileTabs}
      activeId={section}
    >
      {profile.isPending ? <LoadingState label="Loading profile" rows={2} /> : null}
      {profile.isError ? <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} /> : null}
      {user && section === "identity" ? <ProfileIdentityForm key={user.id} user={user} onSaved={onChanged} /> : null}
      {data && user && section === "providers" ? <ConnectedProviders connections={data.connections} /> : null}
      {data && user && section === "methods" ? (
        <ProfileFactors
          key={JSON.stringify(data.factors ?? null)}
          settings={data.factors ?? undefined}
          capabilities={data.factorCapabilities ?? NO_CAPABILITIES}
          onChanged={onChanged}
        />
      ) : null}
      {data && user && section === "passkeys" ? <ProfileCredentials passkeys={data.passkeys ?? []} onChanged={onChanged} /> : null}
    </ListTabs>
  );
}
