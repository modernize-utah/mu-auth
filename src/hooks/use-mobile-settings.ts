"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bffFetch } from "@/lib/bff-client";
import type { MobileSettings, MobileSettingsUpdate } from "@/lib/bff-types";

export function useMobileSettings(accountId: string) {
  return useQuery({
    queryKey: ["mobile-settings", accountId],
    queryFn: () => bffFetch<MobileSettings>(`/api/bff/accounts/${accountId}/mobile`),
  });
}

export function useUpdateMobileSettings(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MobileSettingsUpdate) => bffFetch<MobileSettings>(`/api/bff/accounts/${accountId}/mobile`, { method: "PUT", json: input }),
    onSuccess: (saved) => {
      queryClient.setQueryData(["mobile-settings", accountId], { ...saved, webhookSecret: undefined });
    },
  });
}
