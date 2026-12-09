export type PrismaProfile = {
  id: string;
  email: string;
  name: string;
  emailVerified: false;
};

export function readPrismaProfile(body: unknown): PrismaProfile | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as { data?: { user?: unknown }; user?: unknown };
  const user = record.data?.user ?? record.user;
  if (!user || typeof user !== "object") {
    return null;
  }
  const profile = user as { id?: unknown; email?: unknown; name?: unknown };
  const id = typeof profile.id === "string" ? profile.id : "";
  const email = typeof profile.email === "string" ? profile.email : "";
  const name = typeof profile.name === "string" && profile.name ? profile.name : email;
  if (!id || !email) {
    return null;
  }
  return { id, email, name, emailVerified: false };
}
