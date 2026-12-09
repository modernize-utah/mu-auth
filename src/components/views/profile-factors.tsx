"use client";

import { useState } from "react";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_AUTH_FACTORS, type AuthFactorSettings, type FactorCapabilities, type SecondFactor, type SingleFactor } from "@/lib/auth-factors";
import { authClient } from "@/lib/auth-client";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

const singleFactorChoices: Array<{ id: SingleFactor; label: string; detail: string }> = [
  { id: "email-password", label: "Email and password", detail: "Sign in with the password for this account." },
  { id: "provider", label: "A connected provider", detail: "Google, Apple, GitHub, and the other providers linked here." },
  { id: "otp", label: "Email code", detail: "We email a code. No password." },
  { id: "passkey", label: "Passkey", detail: "This device or a security key." },
  { id: "email-authenticator", label: "Email and authenticator", detail: "Your email and a code from an authenticator app. No password." },
];

const secondFactorChoices: Array<{ id: SecondFactor; label: string }> = [
  { id: "authenticator", label: "Authenticator app" },
  { id: "otp", label: "Email code" },
  { id: "passkey", label: "Passkey" },
];

function errorText(error: { message?: string } | null, fallback: string) {
  const message = error?.message || fallback;
  if (message === "Unauthorized") {
    return "Your sign-in expired. Sign out, sign in again, and try once more.";
  }
  return message;
}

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
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState<AuthFactorSettings | null>(null);
  const [password, setPassword] = useState("");
  const [enrollment, setEnrollment] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);

  async function apply(next: AuthFactorSettings) {
    setPending(true);
    setError(null);
    const response = await fetch("/api/bff/profile/factors", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    });
    const body = (await response.json().catch(() => null)) as { error?: string; code?: string; factors?: AuthFactorSettings } | null;
    if (response.status === 409 && body?.code === "AUTHENTICATOR_REQUIRED") {
      setDraft(next);
      setPending(false);
      return false;
    }
    if (!response.ok || !body?.factors) {
      setError(body?.error || "Could not save your sign-in methods.");
      setPending(false);
      return false;
    }
    setCurrent(body.factors);
    setDraft(null);
    setEnrollment(null);
    setPassword("");
    setPending(false);
    await onChanged();
    return true;
  }

  function toggleSingle(id: SingleFactor, enabled: boolean) {
    const singleFactors = enabled ? [...new Set([...current.singleFactors, id])] : current.singleFactors.filter((item) => item !== id);
    void apply({
      singleFactors,
      secondFactor: singleFactors.includes("email-password") ? current.secondFactor : null,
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
          <legend className="text-sm font-medium">Single factor</legend>
          {singleFactorChoices.map((choice) => (
            <div key={choice.id} className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor={`factor-${choice.id}`}>{choice.label}</Label>
                <p className="text-sm text-muted-foreground">{choice.detail}</p>
              </div>
              <Switch
                id={`factor-${choice.id}`}
                checked={current.singleFactors.includes(choice.id)}
                onCheckedChange={(checked) => toggleSingle(choice.id, checked)}
              />
            </div>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-3" disabled={pending || !current.singleFactors.includes("email-password")}>
          <legend className="text-sm font-medium">Second step after the password</legend>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="factor-second-step">Require a second step</Label>
              <p className="text-sm text-muted-foreground">
                {current.singleFactors.includes("email-password")
                  ? "Password sign-in then asks for one more check. The other methods still sign you in on their own."
                  : "Turn on email and password before requiring a second step."}
              </p>
            </div>
            <Switch
              id="factor-second-step"
              checked={current.secondFactor !== null}
              onCheckedChange={(checked) => {
                void apply({ ...current, secondFactor: checked ? "otp" : null });
              }}
            />
          </div>
          {current.secondFactor ? (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Second step">
              {secondFactorChoices.map((choice) => (
                <label key={choice.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="second-factor"
                    value={choice.id}
                    checked={current.secondFactor === choice.id}
                    onChange={() => {
                      void apply({ ...current, secondFactor: choice.id });
                    }}
                  />
                  {choice.label}
                </label>
              ))}
            </div>
          ) : null}
        </fieldset>
        {draft ? (
          <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
            <p className="text-sm">Add an authenticator app before this method can be turned on.</p>
            {enrollment ? (
              <AuthenticatorEnrollment
                totpURI={enrollment.totpURI}
                backupCodes={enrollment.backupCodes}
                pending={pending}
                error={error}
                submitLabel="Verify"
                onVerify={(code) => {
                  setPending(true);
                  setError(null);
                  void authClient.twoFactor.verifyTotp({ code }).then(async (result) => {
                    if (result.error) {
                      setError(errorText(result.error, "That code was not accepted."));
                      setPending(false);
                      return;
                    }
                    setPending(false);
                    await apply(draft);
                  });
                }}
              />
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setPending(true);
                  setError(null);
                  void authClient.twoFactor.enable({ ...(password ? { password } : {}), issuer: "Modernize Utah" }).then((result) => {
                    const next = readAuthenticatorEnrollment(result.data);
                    if (result.error || !next) {
                      setError(errorText(result.error, "Could not start the authenticator app."));
                      setPending(false);
                      return;
                    }
                    setEnrollment(next);
                    setPending(false);
                  });
                }}
              >
                {capabilities.hasPassword ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="factor-authenticator-password">Password</Label>
                    <Input
                      id="factor-authenticator-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                    />
                  </div>
                ) : null}
                <Button type="submit" className="w-fit" disabled={pending}>
                  Set up authenticator app
                </Button>
              </form>
            )}
          </div>
        ) : null}
        {capabilities.hasAuthenticator && !draft ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              setPending(true);
              setError(null);
              const next: AuthFactorSettings = {
                singleFactors: current.singleFactors.filter((item) => item !== "email-authenticator"),
                secondFactor: current.secondFactor === "authenticator" ? null : current.secondFactor,
              };
              const secret = password;
              void apply(next).then(async (saved) => {
                if (!saved) {
                  return;
                }
                const result = await authClient.twoFactor.disable(secret ? { password: secret } : {});
                if (result.error) {
                  setError(errorText(result.error, "Could not remove the authenticator app."));
                  setPending(false);
                  return;
                }
                setPassword("");
                setPending(false);
                await onChanged();
              });
            }}
          >
            <p className="text-sm text-muted-foreground">Removing the app turns off email and authenticator, and a second step that uses the app.</p>
            {capabilities.hasPassword ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="factor-remove-password">Password</Label>
                <Input
                  id="factor-remove-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            ) : null}
            <Button type="submit" variant="outline" className="w-fit" disabled={pending}>
              Remove authenticator app
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
