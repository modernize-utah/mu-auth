"use client";

import { useState } from "react";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-flow";
import type { ProfileResponse } from "@/lib/bff-types";
import { hasIdentityName, hasIdentityUsername } from "@/lib/identity";

/** Initializes from `user` once; remount with a new key to load another identity. */
export function ProfileIdentityForm({ user, onSaved }: { user: NonNullable<ProfileResponse["user"]>; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? "");
  const [savedUsername, setSavedUsername] = useState(user.username ?? "");
  const { pending, error, setError, message, setMessage, run } = useAsyncAction("Could not save your profile");

  function save() {
    const nextName = name.trim();
    const nextUsername = username.trim();
    if (!hasIdentityName(nextName)) {
      setError("Name is required and must be 80 characters or fewer");
      setMessage(null);
      return;
    }
    if (!hasIdentityUsername(nextUsername)) {
      setError("Username must be 3 to 30 letters, numbers, dots, or underscores");
      setMessage(null);
      return;
    }
    void run(async () => {
      if (nextUsername !== savedUsername) {
        const availability = unwrap(await authClient.isUsernameAvailable({ username: nextUsername }), "Could not check that username");
        if (!availability?.available) {
          throw new Error("That username is already taken");
        }
      }
      unwrap(await authClient.updateUser({ name: nextName, username: nextUsername }), "Could not save your profile");
      setSavedUsername(nextUsername);
      setName(nextName);
      setUsername(nextUsername);
      setMessage("Saved");
      await onSaved();
    });
  }

  function edit(setter: (value: string) => void) {
    return (event: React.ChangeEvent<HTMLInputElement>) => {
      setter(event.target.value);
      setMessage(null);
    };
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>{user.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <fieldset className="flex flex-col gap-6" disabled={pending}>
            <FormField id="profile-name" label="Name">
              {(control) => <Input {...control} autoComplete="name" required maxLength={80} value={name} onChange={edit(setName)} />}
            </FormField>
            <FormField id="profile-username" label="Username" hint="3 to 30 letters, numbers, dots, or underscores.">
              {(control) => (
                <Input
                  {...control}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  minLength={3}
                  maxLength={30}
                  value={username}
                  onChange={edit(setUsername)}
                />
              )}
            </FormField>
            <FormField id="profile-email" label="Email" hint="Email stays with the account and cannot be changed here.">
              {(control) => <Input {...control} value={user.email} readOnly />}
            </FormField>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {message}
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
