"use client";

import { useState } from "react";
import { NameField } from "@/components/auth/auth-fields";
import { AuthCard, AuthNotices, AuthScreen, authControlClass, authSubmitClass } from "@/components/auth/auth-screen";
import { useAuthAction } from "@/components/auth/use-auth-action";
import { FormField } from "@/components/layout/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-flow";
import { hasIdentityName } from "@/lib/identity";

export function FinishIdentityPanel({
  name,
  email,
  providerLabel,
  destination,
}: {
  name: string;
  email: string;
  providerLabel: string | null;
  destination: string;
}) {
  const [nextName, setNextName] = useState(name);
  const { pending, error, setError, run, navigate } = useAuthAction("Could not save your identity");

  return (
    <AuthScreen>
      <AuthCard
        heading="Finish your identity"
        summary={`${providerLabel ? `${providerLabel} confirmed ${email}.` : `${email} is confirmed.`} Add the name this portal still needs.`}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = nextName.trim();
            if (!hasIdentityName(trimmed)) {
              setError("Name is required and must be 80 characters or fewer");
              return;
            }
            void run(async () => {
              unwrap(await authClient.updateUser({ name: trimmed }), "Could not save your identity");
              return navigate(destination);
            });
          }}
        >
          <AuthNotices error={error} />
          <FormField id="finish-email" label="Email">
            {(control) => <Input {...control} value={email} readOnly className={authControlClass} />}
          </FormField>
          <NameField id="finish-name" value={nextName} onChange={setNextName} />
          <Button type="submit" disabled={pending} className={authSubmitClass}>
            {pending ? "Please wait…" : "Continue"}
          </Button>
        </form>
      </AuthCard>
    </AuthScreen>
  );
}
