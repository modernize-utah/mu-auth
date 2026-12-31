import * as z from "zod";

export const updateUsernameSchema = z.object({
  username: z.string(),
});
