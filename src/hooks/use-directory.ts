"use client";

import { useQuery } from "@tanstack/react-query";
import { bffFetch } from "@/lib/bff-client";
import type { DirectoryResponse } from "@/lib/bff-types";
import { queryKeys } from "@/lib/query-keys";

export function useDirectory() {
  return useQuery({
    queryKey: queryKeys.directory,
    queryFn: () => bffFetch<DirectoryResponse>("/api/bff/directory"),
  });
}
