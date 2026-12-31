"use client";

import { useState } from "react";
import { BackupCodesManager } from "@/components/profile/account-manager";
import { AuthenticatorRemoval } from "@/components/profile/authenticator-removal";
import { AuthenticatorSetup } from "@/components/profile/authenticator-setup";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveFactors } from "@/hooks/use-profile";
import { useAsyncAction } from "@/hooks/use-async-action";
import { authClient } from "@/lib/auth-client";
import {
  DEFAULT_AUTH_FACTORS,
  SECOND_FACTOR_COPY,
  SECOND_FACTORS,
  SINGLE_FACTOR_COPY,
  SINGLE_FACTORS,
  type AuthFactorSettings,
  type FactorCapabilities,
  type SingleFactor,
} from "@/lib/auth-factors";
import { unwrap } from "@/lib/auth-flow";
import { BffRequestError } from "@/lib/bff-client";

export function ProfileFactors({
  settings = DEFAULT_AUTH_FACTORS,
  capabilities,
  onChanged,
}: {
  settings?: AuthFactorSettings;
  capabilities: FactorCapabilities;
  onChanged: () => Promise<void>;
}) {
  const [current, setCurrent] = useState(settings);
  const [draft, setDraft] = useState<AuthFactorSettings | null>(null);
  const { pending, error, run } = useAsyncAction("Could not save your sign-in methods.");
  const passwordOn = current.singleFactors.includes("email-password");

  /** Saves the settings. Returns false when an authenticator app has to be added first. */
  async function apply(next: AuthFactorSettings): Promise<boolean> {
    try {
      const { factors } = await saveFactors(next);
      setCurrent(factors);
      setDraft(null);
      await onChanged();
      return true;
    } catch (caught) {
      if (caught instanceof BffRequestError && caught.code === "AUTHENTICATOR_REQUIRED") {
        setDraft(next);
        return false;
      }
      throw caught;
    }
  }

  function toggleSingle(id: SingleFactor, enabled: boolean) {
    const singleFactors = enabled ? [...new Set([...current.singleFactors, id])] : current.singleFactors.filter((item) => item !== id);
    void run(async () => {
      await apply({ singleFactors, secondFactor: singleFactors.includes("email-password") ? current.secondFactor : null });
    });
  }

  function removeAuthenticator(password: string) {
    return run(async () => {
      const saved = await apply({
        singleFactors: current.singleFactors.filter((item) => item !== "email-authenticator"),
        secondFactor: current.secondFactor === "authenticator" ? null : current.secondFactor,
      });
      if (!saved) {
        return;
      }
      unwrap(await authClient.twoFactor.disable(password ? { password } : {}), "Could not remove the authenticator app.");
      await onChanged();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-in methods</CardTitle>
        <CardDescription>
          Turn on any method that can sign you in by itself. You can also require a second step after the password.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <fieldset className="flex flex-col gap-4" disabled={pending}>
          <legend className="mb-2 text-sm font-medium">Single factor</legend>
          {SINGLE_FACTORS.map((id) => (
            <div key={id} className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`factor-${id}`}>{SINGLE_FACTOR_COPY[id].label}</Label>
                <p className="text-sm text-muted-foreground">{SINGLE_FACTOR_COPY[id].detail}</p>
              </div>
              <Switch
                id={`factor-${id}`}
                checked={current.singleFactors.includes(id)}
                onCheckedChange={(checked) => toggleSingle(id, checked)}
              />
            </div>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-4" disabled={pending || !passwordOn}>
          <legend className="mb-2 text-sm font-medium">Second step after the password</legend>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="factor-second-step">Require a second step</Label>
              <p className="text-sm text-muted-foreground">
                {passwordOn
                  ? "Password sign-in then asks for one more check. The other methods still sign you in on their own."
                  : "Turn on email and password before requiring a second step."}
              </p>
            </div>
            <Switch
              id="factor-second-step"
              checked={current.secondFactor !== null}
              onCheckedChange={(checked) =>
                void run(async () => {
                  await apply({ ...current, secondFactor: checked ? "otp" : null });
                })
              }
            />
          </div>
          {current.secondFactor ? (
            <div className="flex flex-col gap-1" role="radiogroup" aria-label="Second step">
              {SECOND_FACTORS.map((id) => (
                <label key={id} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-9">
                  <input
                    type="radio"
                    name="second-factor"
                    className="size-4 accent-primary"
                    value={id}
                    checked={current.secondFactor === id}
                    onChange={() =>
                      void run(async () => {
                        await apply({ ...current, secondFactor: id });
                      })
                    }
                  />
                  {SECOND_FACTOR_COPY[id]}
                </label>
              ))}
            </div>
          ) : null}
          {current.secondFactor && current.singleFactors.includes("otp") ? (
            <p className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
              {SINGLE_FACTOR_COPY.otp.label} is still on, so anyone with access to your email can sign in without your password or second step. Turn it off above to always require both.
            </p>
          ) : null}
        </fieldset>
        {draft ? (
          <AuthenticatorSetup
            hasPassword={capabilities.hasPassword}
            pending={pending}
            run={run}
            onVerified={async () => {
              await apply(draft);
            }}
          />
        ) : null}
        {capabilities.hasAuthenticator && !draft ? (
          <>
            <AuthenticatorRemoval hasPassword={capabilities.hasPassword} pending={pending} onRemove={removeAuthenticator} />
            <BackupCodesManager hasPassword={capabilities.hasPassword} />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
