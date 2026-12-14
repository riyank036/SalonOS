"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AppError } from "@/shared/errors";
import { tenantContextCookies } from "./tenant-context";

const uuidSchema = z.uuid();
const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export async function switchOrganizationContextAction(formData: FormData) {
  const parsed = uuidSchema.safeParse(formData.get("organizationId"));
  if (!parsed.success) throw new AppError("validation_error", "Choose a valid organization.", 400);
  const supabase = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") throw new AppError("unauthenticated", "Sign in to continue.", 401);
  const { data: memberships, error } = await supabase.from("organization_memberships").select("organization_id")
    .eq("status", "active").eq("organization_id", parsed.data).maybeSingle();
  if (error || !memberships) throw new AppError("forbidden", "You do not have access to that organization.", 403);
  const cookieStore = await cookies();
  cookieStore.set(tenantContextCookies.organizationCookie, parsed.data, cookieOptions);
  cookieStore.delete(tenantContextCookies.branchCookie);
  redirect("/dashboard");
}

export async function switchBranchContextAction(formData: FormData) {
  const branchId = uuidSchema.safeParse(formData.get("branchId"));
  const organizationId = uuidSchema.safeParse(formData.get("organizationId"));
  if (!branchId.success || !organizationId.success) throw new AppError("validation_error", "Choose a valid branch.", 400);
  const supabase = await createSupabaseServerClient();
  const { data: branch, error } = await supabase.from("branches").select("id")
    .eq("id", branchId.data).eq("organization_id", organizationId.data).eq("status", "active").maybeSingle();
  if (error || !branch) throw new AppError("forbidden", "You do not have access to that branch.", 403);
  const cookieStore = await cookies();
  cookieStore.set(tenantContextCookies.organizationCookie, organizationId.data, cookieOptions);
  cookieStore.set(tenantContextCookies.branchCookie, branchId.data, cookieOptions);
  redirect("/dashboard");
}
