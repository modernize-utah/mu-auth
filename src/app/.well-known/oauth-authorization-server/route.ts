import { discoveryDocument } from "@/server/oauth/runtime";

export function GET() {
  return Response.json(discoveryDocument(), {
    headers: { "cache-control": "public, max-age=300" },
  });
}
