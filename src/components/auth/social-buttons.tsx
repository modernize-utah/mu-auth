"use client";

import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ProviderIcon } from "@/components/auth/provider-icon";
import type { Authenticator } from "@/lib/providers";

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
  const compact = social.length >= 2 && social.length <= 3;

  return (
    <ul className={cn("grid gap-2", compact ? (social.length === 2 ? "grid-cols-2" : "grid-cols-3") : "grid-cols-1")}>
      {social.map((provider) => (
        <li key={provider.authenticator}>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            aria-label={`Continue with ${provider.label}`}
            className="h-11 w-full gap-2 px-3 text-sm font-medium"
            onClick={() => onSelect(provider)}
          >
            <ProviderIcon provider={provider.provider} />
            <span className={cn(compact && "sr-only")}>{compact ? provider.label : `Continue with ${provider.label}`}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
