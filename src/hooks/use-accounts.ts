"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import type { Authenticator } from "@/lib/providers";

export type PortalAccount = {
  id: string;
  slug: string;
  title: string;
  description: string;
  imageUrl: string | null;
  clientId: string;
  providers: Authenticator[];
  domains: string[];
  callbacks: string[];
  allowlist: string[];
  role: "owner" | "admin" | "member";
  hasClientSecret: boolean;
  clientSecret?: string;
};

function accountForm(input: { title: string; slug: string; description: string; image: File }) {
  const body = new FormData();
  body.set("title", input.title);
  body.set("slug", input.slug);
  body.set("description", input.description);
  body.set("file", input.image);
  return body;
}

type AccountUpdate = Omit<PortalAccount, "id" | "slug" | "clientId" | "role" | "hasClientSecret"> & {
  rotateSecret?: boolean;
  image?: File | null;
};

function accountUpdateForm(input: AccountUpdate & { image: File }) {
  const body = new FormData();
  const { image, ...config } = input;
  body.set("config", JSON.stringify({ ...config, imageUrl: null }));
  body.set("file", image);
  return body;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Request failed");
  }
  return body;
}

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: async () => readJson<{ accounts: PortalAccount[] }>(await fetch("/api/bff/accounts")),
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; slug: string; description: string; imageUrl?: string; image?: File | null }) => {
      const image = input.image;
      const response = image
        ? await fetch("/api/bff/accounts", {
            method: "POST",
            body: accountForm({ ...input, image }),
          })
        : await fetch("/api/bff/accounts", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              title: input.title,
              slug: input.slug,
              description: input.description,
              imageUrl: input.imageUrl || null,
            }),
          });
      return readJson<{ account: PortalAccount }>(response);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
    },
  });
}

export function useAccount(accountId: string) {
  return useQuery({
    queryKey: queryKeys.account(accountId),
    queryFn: async () => readJson<{ account: PortalAccount }>(await fetch(`/api/bff/accounts/${accountId}`)),
  });
}

export function useUpdateAccount(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: AccountUpdate) => {
      const image = input.image;
      const response = image
        ? await fetch(`/api/bff/accounts/${accountId}`, {
            method: "PUT",
            body: accountUpdateForm({ ...input, image }),
          })
        : await fetch(`/api/bff/accounts/${accountId}`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              title: input.title,
              description: input.description,
              imageUrl: input.imageUrl,
              providers: input.providers,
              domains: input.domains,
              callbacks: input.callbacks,
              allowlist: input.allowlist,
              rotateSecret: input.rotateSecret,
            }),
          });
      return readJson<{ account: PortalAccount }>(response);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.account(accountId) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
    },
  });
}
