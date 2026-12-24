"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bffFetch } from "@/lib/bff-client";
import type { SessionsResponse } from "@/lib/bff-types";
import { queryKeys } from "@/lib/query-keys";

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async () => (await bffFetch<SessionsResponse>("/api/bff/sessions")).sessions,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => bffFetch<void>("/api/bff/sessions", { method: "POST", json: { sessionId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
}
