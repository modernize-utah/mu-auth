"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListTabs, type ListTabItem } from "@/components/layout/list-tabs";
import { ProfileCredentials } from "@/components/views/profile-credentials";
import { ProfileFactors } from "@/components/views/profile-factors";
import type { ProfileSection } from "@/lib/app-sections";
import type { AuthFactorSettings, FactorCapabilities } from "@/lib/auth-factors";
import { authClient } from "@/lib/auth-client";
import { hasIdentityName, hasIdentityUsername } from "@/lib/identity";
import { queryKeys } from "@/lib/query-keys";

type ProfileResponse = {
  user: { name: string; email: string; username: string | null; image: string | null } | null;
  authenticator: string | null;
  twoFactorEnabled: boolean;
  factors: AuthFactorSettings | null;
  factorCapabilities: FactorCapabilities;
  passkeys: Array<{
    id: string;
    name: string | null;
    deviceType: string;
    backedUp: boolean;
    aaguid: string | null;
    createdAt: string | null;
  }>;
  connections: Array<{ providerId: string; label: string }>;
  error?: string;
};

const profileTabs: ListTabItem[] = [
  { id: "identity", label: "Profile", href: "/app/profile/identity", icon: "user-round" },
  { id: "providers", label: "Connected providers", href: "/app/profile/providers", icon: "link-2" },
  { id: "methods", label: "Sign-in methods", href: "/app/profile/methods", icon: "shield-check" },
  { id: "passkeys", label: "Passkeys", href: "/app/profile/passkeys", icon: "fingerprint" },
];

export function ProfileView({ section = "identity" }: { section?: ProfileSection }) {
  const queryClient = useQueryClient();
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
  const loaded = useRef(false);
  const currentUsername = useRef("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const user = profile.data?.user ?? null;

  useEffect(() => {
    if (!user || loaded.current) {
      return;
    }
    loaded.current = true;
    currentUsername.current = user.username ?? "";
    setName(user.name);
    setUsername(user.username ?? "");
  }, [user]);

  return (
    <ListTabs
      label="Profile"
      title="Your identity"
      description="Update the name and username on this sign-in. Email and provider connections stay with the account."
      tabs={profileTabs}
      activeId={section}
    >
      {profile.isPending ? <p>Loading profile</p> : null}
      {profile.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {profile.error.message}
        </p>
      ) : null}
      {user && section === "identity" ? (
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>{user.email}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const trimmedName = name.trim();
                  const trimmedUsername = username.trim();
                  if (!hasIdentityName(trimmedName)) {
                    setError("Name is required and must be 80 characters or fewer");
                    setSaved(false);
                    return;
                  }
                  if (!hasIdentityUsername(trimmedUsername)) {
                    setError("Username must be 3 to 30 letters, numbers, dots, or underscores");
                    setSaved(false);
                    return;
                  }
                  setPending(true);
                  setError(null);
                  setSaved(false);
                  void (async () => {
                    if (trimmedUsername !== currentUsername.current) {
                      const availability = await authClient.isUsernameAvailable({ username: trimmedUsername });
                      if (availability.error) {
                        setError(availability.error.message || "Could not check that username");
                        setPending(false);
                        return;
                      }
                      if (!availability.data?.available) {
                        setError("That username is already taken");
                        setPending(false);
                        return;
                      }
                    }
                    const result = await authClient.updateUser({
                      name: trimmedName,
                      username: trimmedUsername,
                    });
                    if (result.error) {
                      setError(result.error.message || "Could not save your profile");
                      setPending(false);
                      return;
                    }
                    currentUsername.current = trimmedUsername;
                    setName(trimmedName);
                    setUsername(trimmedUsername);
                    setSaved(true);
                    setPending(false);
                    await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
                  })();
                }}
              >
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                {saved ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    Saved
                  </p>
                ) : null}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-name">Name</Label>
                  <Input
                    id="profile-name"
                    autoComplete="name"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setSaved(false);
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-username">Username</Label>
                  <Input
                    id="profile-username"
                    autoComplete="username"
                    required
                    minLength={3}
                    maxLength={30}
                    value={username}
                    onChange={(event) => {
                      setUsername(event.target.value);
                      setSaved(false);
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-email">Email</Label>
                  <Input id="profile-email" value={user.email} readOnly />
                </div>
                <Button type="submit" className="w-fit" disabled={pending}>
                  Save
                </Button>
              </form>
            </CardContent>
          </Card>
      ) : null}
      {user && section === "providers" ? (
          <Card>
            <CardHeader>
              <CardTitle>Connected providers</CardTitle>
              <CardDescription>These are the ways this identity can sign in.</CardDescription>
            </CardHeader>
            <CardContent>
              {profile.data?.connections.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : null}
              <ul className="flex flex-col gap-1 text-sm">
                {profile.data?.connections.map((connection) => (
                  <li key={connection.providerId}>{connection.label}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
      ) : null}
      {user && section === "methods" ? (
          <ProfileFactors
            key={JSON.stringify(profile.data?.factors ?? null)}
            settings={profile.data?.factors ?? undefined}
            capabilities={profile.data?.factorCapabilities ?? { hasPassword: false, hasAuthenticator: false, hasPasskey: false }}
            onChanged={async () => {
              await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            }}
          />
      ) : null}
      {user && section === "passkeys" ? (
          <ProfileCredentials
            passkeys={profile.data?.passkeys ?? []}
            onChanged={async () => {
              await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            }}
          />
      ) : null}
    </ListTabs>
  );
}
