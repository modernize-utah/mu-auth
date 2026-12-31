"use client";

import { AccountApplicationForm } from "@/components/accounts/account-application-form";
import { AccountMobileForm } from "@/components/accounts/account-mobile-form";
import { AccountCredentialsCard } from "@/components/accounts/account-credentials-card";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { useAccount } from "@/hooks/use-accounts";
import type { AccountSection } from "@/lib/app-sections";

function accountTabs(accountId: string): ListTabItem[] {
  return [
    { id: "application", label: "Application", href: `/app/accounts/${accountId}/application`, icon: "app-window" },
    { id: "credentials", label: "Credentials", href: `/app/accounts/${accountId}/credentials`, icon: "key-round" },
    { id: "mobile", label: "Mobile", href: `/app/accounts/${accountId}/mobile`, icon: "smartphone" },
  ];
}

export function AccountSettingsView({ accountId, section }: { accountId: string; section: AccountSection }) {
  const account = useAccount(accountId);
  const current = account.data?.account;
  const canEdit = current?.role === "owner" || current?.role === "admin";

  return (
    <ListTabs
      label="Account"
      title={current?.title ?? "Account"}
      description="People see this title, description, and image when they sign in."
      tabs={accountTabs(accountId)}
      activeId={section}
    >
      {account.isPending ? <LoadingState label="Loading account" rows={2} /> : null}
      {account.isError ? <ErrorState message={account.error.message} onRetry={() => void account.refetch()} /> : null}
      {account.isSuccess && !current ? <EmptyState title="Account not found" description="It may have been removed, or you no longer have access." /> : null}
      {current && section === "mobile" ? <AccountMobileForm accountId={current.id} canEdit={canEdit} /> : null}
      {current && section === "credentials" ? <AccountCredentialsCard account={current} canEdit={canEdit} /> : null}
      {current && section === "application" ? (
        <AccountApplicationForm key={JSON.stringify(current)} account={current} canEdit={canEdit} />
      ) : null}
    </ListTabs>
  );
}
