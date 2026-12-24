"use client";

import { Button } from "@/components/ui/button";
import { ProviderIcon } from "@/components/auth/provider-icon";
import type { Authenticator } from "@/lib/auth-providers";

export type SocialChoice = {
  authenticator: Authenticator;
  provider: string;
  label: string;
};

export function SocialButtons({
  social,
  pending,
  onSelect,
}: {
  social: SocialChoice[];
  pending: boolean;
  onSelect: (provider: SocialChoice) => void;
}) {
  if (social.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-nowrap items-center justify-center gap-2">
      {social.map((provider) => (
        <li key={provider.authenticator}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={pending}
            aria-label={`Continue with ${provider.label}`}
            className="size-11"
            onClick={() => onSelect(provider)}
          >
            <ProviderIcon provider={provider.provider} />
            <span className="sr-only">{provider.label}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
