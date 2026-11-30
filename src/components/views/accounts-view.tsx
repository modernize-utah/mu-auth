"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccounts, useCreateAccount } from "@/hooks/use-accounts";
import { rememberClientSecret } from "@/lib/client-secret";

export function AccountsView() {
  const accounts = useAccounts();
  const create = useCreateAccount();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Accounts</h1>
        <p className="text-sm text-muted-foreground">
          Each account is an application that signs people in through this portal. People can belong to many accounts, and each sign-in keeps its own session.
        </p>
      </div>
      {accounts.isPending ? <p>Loading accounts</p> : null}
      {accounts.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {accounts.error.message}
        </p>
      ) : null}
      {accounts.data?.accounts.length === 0 ? (
        <p>No accounts yet. Create one for an application.</p>
      ) : null}
      <div className="grid gap-4">
        {accounts.data?.accounts.map((account) => (
          <Card key={account.id}>
            <CardHeader>
              <CardTitle>{account.title}</CardTitle>
              <CardDescription>
                {account.description || "No description yet."} Role: {account.role}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href={`/app/accounts/${account.id}`}>Configure</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Create an account</CardTitle>
          <CardDescription>You become the owner. The client secret opens in a dialog on the account page.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(
                { title, slug, description },
                {
                  onSuccess: (result) => {
                    const issued = result.account.clientSecret;
                    if (issued) {
                      rememberClientSecret(result.account.id, issued);
                    }
                    setTitle("");
                    setSlug("");
                    setDescription("");
                    router.push(`/app/accounts/${result.account.id}`);
                  },
                },
              );
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-title">App title</Label>
              <Input id="account-title" required value={title} onChange={(event) => setTitle(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-slug">Slug</Label>
              <Input id="account-slug" required value={slug} onChange={(event) => setSlug(event.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-description">Description</Label>
              <Input id="account-description" value={description} onChange={(event) => setDescription(event.target.value)} />
            </div>
            {create.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {create.error.message}
              </p>
            ) : null}
            <Button type="submit" disabled={create.isPending}>
              Create account
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
