"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { bffFetch } from "@/lib/bff-client";
import type { AccountAction, AccountOverview } from "@/lib/bff-types";
import { queryKeys } from "@/lib/query-keys";

const KEY = ["account-overview"];

export function useAccountOverview() {
  return useQuery({ queryKey: KEY, queryFn: () => bffFetch<AccountOverview>("/api/bff/account") });
}

export function useAccountActions() {
  const client = useQueryClient();
  const refresh = async () => {
    await Promise.all([client.invalidateQueries({ queryKey: KEY }), client.invalidateQueries({ queryKey: queryKeys.profile })]);
  };
  const act = async (action: AccountAction) => {
    const result = await bffFetch<{ confirmationCode?: string; signedOut?: boolean }>("/api/bff/account", { method: "POST", json: action });
    if (!result.signedOut) {
      await refresh();
    }
    return result;
  };
  return { act, refresh };
}
