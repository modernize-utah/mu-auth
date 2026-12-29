import * as z from "zod";

export const pincodeSchema = z.object({
  pincode: z.string(),
  userId: z.string().optional(),
  username: z.string().optional(),
});

export const pincodeStatusSchema = z.object({
  userId: z.string().optional(),
  username: z.string().optional(),
});
