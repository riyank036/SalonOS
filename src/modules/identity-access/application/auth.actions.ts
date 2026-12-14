"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/shared/action-state";
import { getAppBaseUrl } from "@/shared/env";
import { logEvent } from "@/shared/logger";
import { registerOwnerSchema, signInSchema } from "../validation/auth.schemas";

export async function registerOwnerAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = registerOwnerSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { message: "Check the fields and try again.", errors: parsed.error.flatten().fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: `${getAppBaseUrl()}/auth/callback?next=%2Fonboarding` },
  });
  if (error) {
    logEvent("warn", "auth.owner_registration_rejected", { errorCode: error.code ?? "auth_error" });
    return { message: "We could not complete registration. Check your details or try signing in." };
  }
  if (!data.session) {
    return { success: true, message: "Check your email for a confirmation link. You can continue onboarding after confirming your address." };
  }
  redirect("/onboarding");
}

export async function signInAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { message: "Check the fields and try again.", errors: parsed.error.flatten().fieldErrors };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logEvent("warn", "auth.sign_in_rejected", { errorCode: error.code ?? "auth_error" });
    return { message: "Email or password was not recognized." };
  }
  redirect("/onboarding");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) logEvent("warn", "auth.sign_out_failed", { errorCode: error.code ?? "auth_error" });
  redirect("/auth/sign-in");
}
