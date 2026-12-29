import * as z from "zod";

export const checkPasswordSchema = z.object({
  password: z.string(),
  userId: z.string().optional(),
  username: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string(),
  newPassword: z.string(),
  userId: z.string().optional(),
  username: z.string().optional(),
});

export const setPasswordSchema = z.object({
  password: z.string(),
  userId: z.string().optional(),
  username: z.string().optional(),
});
