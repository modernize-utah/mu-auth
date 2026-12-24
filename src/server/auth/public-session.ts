import "server-only";
import { headers } from "next/headers";
import { getAuth } from "@/server/auth/auth";

export async function readPublicSession(): Promise<{ email: string } | null> {
  const current = getAuth();
  if (!current) {
    return null;
  }
  const session = await current.api.getSession({ headers: await headers() });
  const email = session?.user.email;
  if (!email) {
    return null;
  }
  return { email };
}
