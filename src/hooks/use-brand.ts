"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TenantBrand } from "@/lib/brand";
import { queryKeys } from "@/lib/query-keys";

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Request failed");
  }
  return body;
}

export function useBrand() {
  return useQuery({
    queryKey: queryKeys.brand,
    queryFn: async () => {
      const response = await fetch("/api/bff/brand");
      return readJson<{ brand: TenantBrand | null }>(response);
    },
  });
}

export function useSaveBrand() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (brand: TenantBrand) => {
      const response = await fetch("/api/bff/brand", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(brand),
      });
      return readJson<{ brand: TenantBrand }>(response);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.brand });
    },
  });
}
