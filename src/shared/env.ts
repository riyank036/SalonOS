import "server-only";
import { z } from "zod";

const publicSupabaseEnvironment = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol)),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export function getSupabaseEnvironment() {
  const result = publicSupabaseEnvironment.safeParse(process.env);
  if (!result.success) {
    throw new Error("Supabase connection is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
  return result.data;
}

export function getAppBaseUrl() {
  const configured = process.env.APP_BASE_URL;
  if (configured) {
    const parsed = z.url().refine((value) => ["http:", "https:"].includes(new URL(value).protocol)).safeParse(configured);
    if (!parsed.success) throw new Error("APP_BASE_URL must be an absolute URL.");
    return parsed.data.replace(/\/$/, "");
  }
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new Error("APP_BASE_URL must be configured in production.");
}
