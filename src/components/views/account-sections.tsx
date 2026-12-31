"use client";

import { PasswordManager, SignInAgain, WithOverview } from "@/components/profile/account-manager";
import { ProfileCredentials } from "@/components/views/profile-credentials";
import { ProfileFactors } from "@/components/views/profile-factors";
import { useAccountActions } from "@/hooks/use-account-overview";
import type { ProfileResponse } from "@/lib/bff-types";

const NO_CAPABILITIES = { hasPassword: false, hasAuthenticator: false, hasPasskey: false };

export function MethodsSection({ data, back }: { data: ProfileResponse; back: string }) {
  const { refresh } = useAccountActions();
  return (
    <div className="flex flex-col gap-6">
      <WithOverview>{(overview) => <PasswordManager overview={overview} back={back} />}</WithOverview>
      <ProfileFactors
        key={JSON.stringify(data.factors ?? null)}
        settings={data.factors ?? undefined}
        capabilities={data.factorCapabilities ?? NO_CAPABILITIES}
        onChanged={refresh}
      />
    </div>
  );
}

export function PasskeysSection({ data, back }: { data: ProfileResponse; back: string }) {
  const { refresh } = useAccountActions();
  return (
    <WithOverview>
      {(overview) => (
        <ProfileCredentials
          passkeys={data.passkeys ?? []}
          onChanged={refresh}
          blocked={overview.restrictedChild ? <p className="text-sm text-muted-foreground">Passkeys are not available for this child account.</p> : overview.recentSignIn ? undefined : <SignInAgain back={back} />}
        />
      )}
    </WithOverview>
  );
}
