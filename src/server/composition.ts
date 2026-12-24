import "server-only";
import { getAuth } from "@/server/auth/auth";
import { authenticateRequest } from "@/server/auth/authenticate";
import type { Actor } from "@/server/auth/actor";
import { createNotesService } from "@/server/notes/notes-service";
import { hasDatabase } from "@/server/db/client";
import {
  confirmMembership,
  createTenantNote,
  findActiveApiKey,
  listTenantNotes,
} from "@/server/db/records";

export async function verifyAccessToken(token: string) {
  const current = getAuth();
  if (!current) {
    return null;
  }
  try {
    const result = await current.api.verifyJWT({ body: { token } });
    const tenantId = result?.payload?.tenantId;
    const userId = result?.payload?.sub;
    if (!userId || typeof tenantId !== "string" || tenantId.length === 0) {
      return null;
    }
    return { userId, tenantId };
  } catch {
    return null;
  }
}

export async function authenticateProduction(request: Request): Promise<Actor | "unavailable" | null> {
  if (!hasDatabase() || !getAuth()) {
    return "unavailable";
  }
  return authenticateRequest(request, {
    findApiKey: findActiveApiKey,
    verifyJwt: verifyAccessToken,
    confirmMembership,
  });
}

export function getNotesService() {
  return createNotesService({
    list: listTenantNotes,
    create: createTenantNote,
  });
}
