import * as z from "zod";

export const factorSettingsSchema = z.object(
  {
    singleFactors: z.unknown(),
    secondFactor: z.unknown(),
  },
  { error: "Choose a sign-in method from the list." },
);
