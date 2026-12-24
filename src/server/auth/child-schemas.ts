import * as z from "zod";

export const createChildSchema = z.object({
  username: z.string(),
  password: z.string(),
  parentAccountEmail: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  allowOauth: z.boolean().optional(),
  childAccountEmail: z.string().optional(),
});
