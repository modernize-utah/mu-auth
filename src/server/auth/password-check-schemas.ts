import * as z from "zod";

export const checkPasswordSchema = z.object({
  password: z.string(),
});
