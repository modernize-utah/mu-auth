import * as z from "zod";

const optionalImageUrl = z.string().nullish();
const list = z.array(z.string()).default([]);

export const createAccountSchema = z.object(
  {
    title: z.string({ error: "Title is required" }).trim().min(1, "Title is required"),
    slug: z.string({ error: "Slug is required" }).trim().min(1, "Slug is required"),
    description: z.string().default(""),
    imageUrl: optionalImageUrl,
  },
  { error: "Enter a title and slug for the account." },
);

export const updateAccountSchema = z.object(
  {
    title: z.string({ error: "Title is required" }),
    description: z.string().default(""),
    imageUrl: optionalImageUrl,
    domains: list,
    callbacks: list,
    allowlist: list,
    rotateSecret: z.boolean().optional(),
  },
  { error: "Send the account settings to save." },
);
