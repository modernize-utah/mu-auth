"use client";

import Link from "next/link";
import { CreateAccountForm } from "@/components/accounts/create-account-form";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAccounts } from "@/hooks/use-accounts";
import type { AccountsSection } from "@/lib/app-sections";

const accountTabs: ListTabItem[] = [
  { id: "accounts", label: "Your accounts", href: "/app", icon: "layout-grid" },
  { id: "create", label: "Create an account", href: "/app/new", icon: "plus" },
];

function AccountList() {
  const accounts = useAccounts();
  if (accounts.isPending) {
    return <LoadingState label="Loading accounts" />;
  }
  if (accounts.isError) {
    return <ErrorState message={accounts.error.message} onRetry={() => void accounts.refetch()} />;
  }
  if (accounts.data.accounts.length === 0) {
    return (
      <EmptyState
        title="No accounts yet"
        description="Create an account for each application that signs people in through this portal."
        action={
          <Button asChild>
            <Link href="/app/new">Create an account</Link>
          </Button>
        }
      />
    );
  }
  return (
    <ul className="grid gap-4">
      {accounts.data.accounts.map((account) => (
        <li key={account.id}>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{account.title}</CardTitle>
                <Badge variant="secondary" className="capitalize">
                  {account.role}
                </Badge>
              </div>
              <CardDescription>{account.description || "No description yet."}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" asChild>
                <Link href={`/app/accounts/${account.id}/application`} aria-label={`Configure ${account.title}`}>
                  Configure
                </Link>
              </Button>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function AccountsView({ section }: { section: AccountsSection }) {
  return (
    <ListTabs
      label="Accounts"
      title="Accounts"
      description="Each account is an application that signs people in through this portal. You see the applications created for this sign-in. Signing in to an application does not add it here."
      tabs={accountTabs}
      activeId={section}
    >
      {section === "accounts" ? <AccountList /> : <CreateAccountForm />}
    </ListTabs>
  );
}
