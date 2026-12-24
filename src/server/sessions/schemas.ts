import * as z from "zod";

export const revokeSessionSchema = z.object(
  { sessionId: z.string({ error: "sessionId is required" }).min(1, "sessionId is required") },
  { error: "sessionId is required" },
);
