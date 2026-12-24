"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthFactorSettings } from "@/lib/auth-factors";
import { bffFetch } from "@/lib/bff-client";
import type { FactorsResponse, ProfileResponse } from "@/lib/bff-types";
import { queryKeys } from "@/lib/query-keys";

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => bffFetch<ProfileResponse>("/api/bff/profile"),
  });
}

export function saveFactors(settings: AuthFactorSettings) {
  return bffFetch<FactorsResponse>("/api/bff/profile/factors", { method: "PATCH", json: settings });
}

export function useSaveFactors() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveFactors,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
  });
}

export function useRefreshProfile() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.profile });
}
