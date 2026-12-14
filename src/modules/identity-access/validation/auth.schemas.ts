import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));

export const registerOwnerSchema = z.object({ email, password: z.string().min(8, "Use at least 8 characters.").max(128) });
export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password.").max(128) });
