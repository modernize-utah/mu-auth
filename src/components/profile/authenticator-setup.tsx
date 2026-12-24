"use client";

import { useState } from "react";
import { PasswordField } from "@/components/auth/auth-fields";
import { AuthenticatorEnrollment } from "@/components/auth/authenticator-enrollment";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-flow";
import { APP_NAME } from "@/lib/brand";
import { readAuthenticatorEnrollment } from "@/lib/two-factor";

type Enrollment = { totpURI: string; backupCodes: string[] };

/** Enrolls an authenticator app, then calls `onVerified` once the first code is accepted. */
export function AuthenticatorSetup({
  hasPassword,
  pending,
  run,
  onVerified,
}: {
  hasPassword: boolean;
  pending: boolean;
  run: (task: () => Promise<void>) => Promise<void>;
  onVerified: () => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4">
      <p className="text-sm">Add an authenticator app before this method can be turned on.</p>
      {enrollment ? (
        <AuthenticatorEnrollment
          totpURI={enrollment.totpURI}
          backupCodes={enrollment.backupCodes}
          pending={pending}
          error={null}
          submitLabel="Verify"
          onVerify={(code) =>
            run(async () => {
              unwrap(await authClient.twoFactor.verifyTotp({ code }), "That code was not accepted.");
              await onVerified();
            })
          }
        />
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const started = readAuthenticatorEnrollment(
                unwrap(
                  await authClient.twoFactor.enable({ ...(password ? { password } : {}), issuer: APP_NAME }),
                  "Could not start the authenticator app.",
                ),
              );
              if (!started) {
                throw new Error("Could not start the authenticator app.");
              }
              setEnrollment(started);
            });
          }}
        >
          {hasPassword ? (
            <PasswordField id="factor-authenticator-password" autoComplete="current-password" value={password} onChange={setPassword} />
          ) : null}
          <Button type="submit" className="w-fit" disabled={pending}>
            {pending ? "Please wait…" : "Set up authenticator app"}
          </Button>
        </form>
      )}
    </div>
  );
}
