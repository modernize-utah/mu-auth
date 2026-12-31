"use client";

import { ErrorState, LoadingState } from "@/components/feedback/states";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { AppsManager, DeleteAccount, EmailStatus, ProvidersManager, WithOverview } from "@/components/profile/account-manager";
import { ProfileIdentityForm } from "@/components/profile/profile-identity-form";
import { MethodsSection, PasskeysSection } from "@/components/views/account-sections";
import { useProfile, useRefreshProfile } from "@/hooks/use-profile";
import type { ProfileSection } from "@/lib/app-sections";

const profileTabs: ListTabItem[] = [
  { id: "identity", label: "Profile", href: "/app/profile/identity", icon: "user-round" },
  { id: "providers", label: "Connected providers", href: "/app/profile/providers", icon: "link-2" },
  { id: "methods", label: "Sign-in methods", href: "/app/profile/methods", icon: "shield-check" },
  { id: "passkeys", label: "Passkeys", href: "/app/profile/passkeys", icon: "fingerprint" },
  { id: "apps", label: "Apps and deletion", href: "/app/profile/apps", icon: "app-window" },
];

export function ProfileView({ section = "identity", error = null }: { section?: ProfileSection; error?: string | null }) {
  const profile = useProfile();
  const refreshProfile = useRefreshProfile();
  const onChanged = async () => {
    await refreshProfile();
  };
  const data = profile.data;
  const user = data?.user ?? null;
  const back = `/app/profile/${section}`;

  return (
    <ListTabs
      label="Profile"
      title="Your identity"
      description="Manage your name, the ways you sign in, and the apps connected to this account."
      tabs={profileTabs}
      activeId={section}
    >
      {profile.isPending ? <LoadingState label="Loading profile" rows={2} /> : null}
      {profile.isError ? <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} /> : null}
      {user && section === "identity" ? (
        <div className="flex flex-col gap-6">
          <WithOverview>{(overview) => <EmailStatus overview={overview} />}</WithOverview>
          <ProfileIdentityForm key={user.id} user={user} onSaved={onChanged} />
        </div>
      ) : null}
      {user && section === "providers" ? (
        <WithOverview>{(overview) => <ProvidersManager overview={overview} back={back} initialError={error} />}</WithOverview>
      ) : null}
      {data && user && section === "methods" ? <MethodsSection data={data} back={back} /> : null}
      {data && user && section === "passkeys" ? <PasskeysSection data={data} back={back} /> : null}
      {user && section === "apps" ? (
        <WithOverview>
          {(overview) => (
            <div className="flex flex-col gap-6">
              <AppsManager overview={overview} />
              <DeleteAccount overview={overview} back={back} />
            </div>
          )}
        </WithOverview>
      ) : null}
    </ListTabs>
  );
}
