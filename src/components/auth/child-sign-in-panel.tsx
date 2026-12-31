"use client";

import { useState } from "react";
import { EmailField, PasswordField } from "@/components/auth/auth-fields";
import {
  AuthCard,
  AuthCrossLink,
  AuthNotices,
  AuthPolicies,
  AuthScreen,
  authControlClass,
  authSubmitClass,
} from "@/components/auth/auth-screen";
import { FormField } from "@/components/layout/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NAVIGATING, useAuthAction } from "@/components/auth/use-auth-action";
import { SetupRequired } from "@/components/setup-required";
import { authClient } from "@/lib/auth-client";
import { CancelSignIn } from "@/components/auth/authorize-form";
import { authPageHref, continuePath, unwrap } from "@/lib/auth-flow";

const FAILED = "Those child account details were not accepted.";

export function ChildSignInPanel({ configured, returnTo, clientId = null }: { configured: boolean; returnTo: string | null; clientId?: string | null }) {
  const [parentAccountEmail, setParentAccountEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { pending, error, run, navigate } = useAuthAction(FAILED);

  if (!configured) {
    return <SetupRequired title="Sign-in needs a database" />;
  }

  return (
    <AuthScreen>
      <AuthCard
        heading="Child account sign-in"
        summary="Use the parent account email, then the child username and password."
        footer={<AuthCrossLink prompt="Have a regular account?" href={authPageHref("/sign-in", clientId, returnTo)} label="Sign in" />}
      >
        <AuthNotices error={error} />
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              unwrap(
                await authClient.$fetch("/sign-in/child", {
                  method: "POST",
                  body: { parentAccountEmail, username, password },
                }),
                FAILED,
              );
              navigate(continuePath("username-password", returnTo));
              return NAVIGATING;
            });
          }}
        >
          <EmailField
            id="child-parent-email"
            label="Parent account email"
            value={parentAccountEmail}
            onChange={setParentAccountEmail}
          />
          <FormField id="child-username" label="Child account username">
            {(control) => (
              <Input
                {...control}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                className={authControlClass}
              />
            )}
          </FormField>
          <PasswordField
            id="child-password"
            label="Child account password"
            value={password}
            onChange={setPassword}
          />
          <Button type="submit" disabled={pending} className={authSubmitClass}>
            {pending ? "Please wait…" : "Sign in"}
          </Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">Forgot your password? Ask your parent to reset it.</p>
        <CancelSignIn returnTo={returnTo} />
      </AuthCard>
      <AuthPolicies />
    </AuthScreen>
  );
}
