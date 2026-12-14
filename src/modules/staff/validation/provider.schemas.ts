import { z } from "zod";

export const serviceProviderSchema = z.object({
  displayName: z.string().trim().min(2, "Use at least two characters.").max(120, "Use 120 characters or fewer."),
});
