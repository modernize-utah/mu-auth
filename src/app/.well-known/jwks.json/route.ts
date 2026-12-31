import { connection } from "next/server";
import { oauthUnavailable } from "@/server/oauth/http";
import { getOauthService, oauthSigningKey } from "@/server/oauth/runtime";

export async function GET() {
  await connection();
  if (!getOauthService()) {
    return oauthUnavailable();
  }
  const key = await oauthSigningKey();
  return Response.json({ keys: [key.publicJwk] }, { headers: { "cache-control": "public, max-age=300" } });
}
