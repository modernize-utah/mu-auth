"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bffFetch, multipartBody } from "@/lib/bff-client";
import type { AccountResponse, AccountsResponse, PortalAccount } from "@/lib/bff-types";
import { queryKeys } from "@/lib/query-keys";

export type { PortalAccount } from "@/lib/bff-types";

export type AccountCreate = { title: string; slug: string; description: string; imageUrl?: string; image?: File | null };

export type AccountUpdate = Omit<PortalAccount, "id" | "slug" | "clientId" | "role" | "hasClientSecret" | "clientSecret"> & {
  rotateSecret?: boolean;
  image?: File | null;
};

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => bffFetch<AccountsResponse>("/api/bff/accounts"),
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ image, imageUrl, ...input }: AccountCreate) =>
      bffFetch<AccountResponse>("/api/bff/accounts", {
        method: "POST",
        body: multipartBody({ ...input, imageUrl: image ? null : imageUrl || null }, image),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
    },
  });
}

export function useAccount(accountId: string) {
  return useQuery({
    queryKey: queryKeys.account(accountId),
    queryFn: () => bffFetch<AccountResponse>(`/api/bff/accounts/${accountId}`),
  });
}

export function useUpdateAccount(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ image, ...config }: AccountUpdate) =>
      bffFetch<AccountResponse>(`/api/bff/accounts/${accountId}`, {
        method: "PUT",
        body: multipartBody({ ...config, imageUrl: image ? null : config.imageUrl }, image),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.account(accountId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
    },
  });
}
