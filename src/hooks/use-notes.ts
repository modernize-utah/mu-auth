"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";

export type Note = {
  id: string;
  tenantId: string;
  title: string;
  body: string;
  createdAt: string;
};

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Request failed");
  }
  return body;
}

export function useNotes() {
  return useQuery({
    queryKey: queryKeys.notes,
    queryFn: async () => {
      const response = await fetch("/api/bff/notes");
      return readJson<{ notes: Note[] }>(response);
    },
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; body: string }) => {
      const response = await fetch("/api/bff/notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      return readJson<{ note: Note }>(response);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
  });
}
