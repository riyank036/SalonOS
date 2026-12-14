"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/shared/action-state";
import { AppError, safeErrorMessage } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUserId, requireOnboardingOwner } from "@/modules/identity-access/application/tenant-context";
import { branchSchema, businessHoursSchema, categoriesSchema, organizationInfoSchema, organizationStartSchema } from "../validation/onboarding.schemas";

function fieldErrors(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return { message: "Check the highlighted details and try again.", errors: error.flatten().fieldErrors as Record<string, string[]> };
}

function errorState(error: unknown, event: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const errorCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  logEvent("error", event, { errorCode });
  return { message: safeErrorMessage(error) };
}

export async function startOrganizationAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = organizationStartSchema.safeParse({ ownerName: formData.get("ownerName"), organizationName: formData.get("organizationName") });
  if (!parsed.success) return fieldErrors(parsed.error);
  const userId = await getCurrentUserId();
  if (!userId) return { message: "Your session expired. Sign in and continue." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("start_organization_onboarding", { owner_name: parsed.data.ownerName, organization_name: parsed.data.organizationName });
  if (error) {
    logEvent("error", "onboarding.start_failed", { errorCode: error.code ?? "database_error" });
    return { message: "We could not save the organization. Please try again." };
  }
  redirect("/onboarding");
}

export async function saveOrganizationInfoAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = organizationInfoSchema.safeParse({ organizationId: formData.get("organizationId"), displayName: formData.get("displayName"), legalName: formData.get("legalName") });
  if (!parsed.success) return fieldErrors(parsed.error);
  try {
    const { supabase, organizationId } = await requireOnboardingOwner(parsed.data.organizationId);
    const { error } = await supabase.from("organizations").update({ display_name: parsed.data.displayName, legal_name: parsed.data.legalName })
      .eq("id", organizationId);
    if (error) throw error;
    const { error: progressError } = await supabase.from("organization_onboarding").update({ current_step: 3 }).eq("organization_id", organizationId);
    if (progressError) throw progressError;
  } catch (error) { return errorState(error, "onboarding.organization_details_failed"); }
  redirect("/onboarding");
}

export async function saveInitialBranchAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = branchSchema.safeParse({
    organizationId: formData.get("organizationId"), name: formData.get("name"), code: formData.get("code"), timeZone: formData.get("timeZone"),
    address1: formData.get("address1"), address2: formData.get("address2"), city: formData.get("city"), state: formData.get("state"), postal: formData.get("postal"), phone: formData.get("phone"),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  try {
    const { supabase, organizationId } = await requireOnboardingOwner(parsed.data.organizationId);
    const { error } = await supabase.rpc("save_initial_branch", {
      target_organization: organizationId, branch_name: parsed.data.name, branch_code: parsed.data.code, branch_time_zone: parsed.data.timeZone,
      address1: parsed.data.address1, address2: parsed.data.address2, city_name: parsed.data.city, state_name: parsed.data.state,
      postal: parsed.data.postal, phone_number: parsed.data.phone,
    });
    if (error) throw error;
  } catch (error) { return errorState(error, "onboarding.first_branch_failed"); }
  redirect("/onboarding");
}

export async function saveBusinessHoursAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const rawDays = Array.from({ length: 7 }, (_, day) => {
    const closed = formData.get(`closed-${day}`) === "on";
    return { day, closed, opensAt: closed ? null : formData.get(`opensAt-${day}`), closesAt: closed ? null : formData.get(`closesAt-${day}`) };
  });
  const parsed = businessHoursSchema.safeParse({ organizationId: formData.get("organizationId"), branchId: formData.get("branchId"), days: rawDays });
  if (!parsed.success) return fieldErrors(parsed.error);
  try {
    const { supabase, organizationId, onboarding } = await requireOnboardingOwner(parsed.data.organizationId);
    if (onboarding.branch_id !== parsed.data.branchId) throw new AppError("forbidden", "Choose the branch created during this setup.", 403);
    const { error } = await supabase.rpc("save_onboarding_business_hours", {
      target_organization: organizationId,
      target_branch: parsed.data.branchId,
      hours: parsed.data.days.map((day) => ({ day: day.day, closed: day.closed, opensAt: day.opensAt, closesAt: day.closesAt })),
    });
    if (error) throw error;
  } catch (error) { return errorState(error, "onboarding.business_hours_failed"); }
  redirect("/onboarding");
}

export async function moveOnboardingStepAction(formData: FormData) {
  const organizationId = String(formData.get("organizationId") ?? "");
  const targetStep = Number(formData.get("targetStep"));
  const parsedTarget = Number.isInteger(targetStep) && targetStep >= 2 && targetStep <= 5 ? targetStep : null;
  if (!parsedTarget) throw new AppError("validation_error", "Choose a valid setup step.", 400);
  const { supabase, organizationId: verifiedId, onboarding } = await requireOnboardingOwner(organizationId);
  if (parsedTarget >= onboarding.current_step) throw new AppError("validation_error", "Setup can only return to a completed step.", 400);
  const { error } = await supabase.from("organization_onboarding").update({ current_step: parsedTarget }).eq("organization_id", verifiedId);
  if (error) throw new AppError("internal_error", "We could not reopen that setup step.", 500);
  redirect("/onboarding");
}

export async function saveServiceCategoriesAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const names = String(formData.get("categories") ?? "").split(/[\n,]/).map((name) => name.trim()).filter(Boolean);
  const parsed = categoriesSchema.safeParse({ organizationId: formData.get("organizationId"), categories: names });
  if (!parsed.success) return fieldErrors(parsed.error);
  try {
    const { supabase, organizationId, onboarding } = await requireOnboardingOwner(parsed.data.organizationId);
    if (!onboarding.branch_id) throw new AppError("forbidden", "Create the first branch before adding categories.", 403);
    const { error } = await supabase.rpc("save_onboarding_categories", { target_organization: organizationId, category_names: parsed.data.categories });
    if (error) throw error;
  } catch (error) { return errorState(error, "onboarding.service_categories_failed"); }
  redirect("/onboarding");
}

export async function completeOnboardingAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const organizationId = String(formData.get("organizationId") ?? "");
  try {
    const { supabase } = await requireOnboardingOwner(organizationId);
    const { error } = await supabase.rpc("complete_organization_onboarding", { target_organization: organizationId });
    if (error) throw error;
  } catch (error) { return errorState(error, "onboarding.completion_failed"); }
  redirect("/dashboard");
}
