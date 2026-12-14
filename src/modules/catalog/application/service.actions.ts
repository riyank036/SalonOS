"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/shared/action-state";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import {
  branchServiceUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  serviceCreateSchema,
  serviceStaffAssignmentSchema,
  serviceUpdateSchema,
} from "../validation/service.schemas";

function invalidFields(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return { message: "Check the highlighted details and try again.", errors: error.flatten().fieldErrors as Record<string, string[]> };
}

function actionError(error: unknown, event: string, duplicateMessage: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const errorCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  if (errorCode === "23505") return { message: duplicateMessage };
  if (errorCode === "23503" || errorCode === "23514") return { message: "One of the selected records is no longer available. Refresh and try again." };
  logEvent("error", event, { errorCode });
  return { message: "We could not save these changes. Check your access and try again." };
}

export async function createServiceCategoryAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = categoryCreateSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("category.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("service_categories").insert({
      organization_id: context.organizationId,
      name: parsed.data.name,
    });
    if (error) throw error;
  } catch (error) {
    return actionError(error, "catalog.category_create_failed", "A category with this name already exists.");
  }
  revalidatePath("/services");
  return { success: true, message: "Category added." };
}

export async function updateServiceCategoryAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = categoryUpdateSchema.safeParse({
    categoryId: formData.get("categoryId"),
    name: formData.get("name"),
    status: formData.get("status"),
  });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("category.manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("service_categories").update({ name: parsed.data.name, status: parsed.data.status })
      .eq("organization_id", context.organizationId).eq("id", parsed.data.categoryId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return { message: "Category is unavailable in this organization." };
  } catch (error) {
    return actionError(error, "catalog.category_update_failed", "A category with this name already exists.");
  }
  revalidatePath("/services");
  return { success: true, message: "Category updated." };
}

export async function createServiceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = serviceCreateSchema.safeParse({
    categoryId: formData.get("categoryId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    priceAmount: formData.get("priceAmount"),
    bufferMinutes: formData.get("bufferMinutes"),
    status: formData.get("status"),
  });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("service.manage");
    const supabase = await createSupabaseServerClient();
    const { data: category, error: categoryError } = await supabase.from("service_categories").select("id")
      .eq("organization_id", context.organizationId).eq("id", parsed.data.categoryId).eq("status", "active").maybeSingle();
    if (categoryError || !category) return { message: "Choose an active category from this organization." };
    const { data: organization, error: organizationError } = await supabase.from("organizations").select("default_currency")
      .eq("id", context.organizationId).maybeSingle();
    if (organizationError || !organization) throw new AppError("internal_error", "We could not load organization settings.", 500);
    const { error } = await supabase.rpc("create_service_with_branch", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_category_id: parsed.data.categoryId,
      p_name: parsed.data.name,
      p_description: parsed.data.description,
      p_duration_minutes: parsed.data.durationMinutes,
      p_price_amount: parsed.data.priceAmount,
      p_currency: organization.default_currency,
      p_buffer_minutes: parsed.data.bufferMinutes,
      p_status: parsed.data.status,
    });
    if (error) throw error;
  } catch (error) {
    return actionError(error, "catalog.service_create_failed", "A service with this name already exists.");
  }
  revalidatePath("/services");
  return { success: true, message: "Service added and enabled for this branch." };
}

export async function updateServiceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = serviceUpdateSchema.safeParse({
    serviceId: formData.get("serviceId"),
    categoryId: formData.get("categoryId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    durationMinutes: formData.get("durationMinutes"),
    priceAmount: formData.get("priceAmount"),
    bufferMinutes: formData.get("bufferMinutes"),
    status: formData.get("status"),
  });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("service.manage");
    const supabase = await createSupabaseServerClient();
    const { data: category, error: categoryError } = await supabase.from("service_categories").select("id")
      .eq("organization_id", context.organizationId).eq("id", parsed.data.categoryId).eq("status", "active").maybeSingle();
    if (categoryError || !category) return { message: "Choose an active category from this organization." };
    const { data, error } = await supabase.from("services").update({
      category_id: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description,
      default_duration_minutes: parsed.data.durationMinutes,
      default_price_amount: parsed.data.priceAmount,
      buffer_minutes: parsed.data.bufferMinutes,
      status: parsed.data.status,
    }).eq("organization_id", context.organizationId).eq("id", parsed.data.serviceId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return { message: "Service is unavailable in this organization." };
  } catch (error) {
    return actionError(error, "catalog.service_update_failed", "A service with this name already exists.");
  }
  revalidatePath("/services");
  return { success: true, message: "Service details updated." };
}

export async function updateBranchServiceAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = branchServiceUpdateSchema.safeParse({
    serviceId: formData.get("serviceId"),
    isEnabled: formData.get("isEnabled"),
    priceOverrideAmount: formData.get("priceOverrideAmount"),
    durationOverrideMinutes: formData.get("durationOverrideMinutes"),
  });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("branch.service.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("update_branch_service", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_service_id: parsed.data.serviceId,
      p_is_enabled: parsed.data.isEnabled,
      p_price_override_amount: parsed.data.priceOverrideAmount,
      p_duration_override_minutes: parsed.data.durationOverrideMinutes,
    });
    if (error) throw error;
  } catch (error) {
    return actionError(error, "catalog.branch_service_update_failed", "Unable to update branch availability.");
  }
  revalidatePath("/services");
  return { success: true, message: "Branch availability updated." };
}

export async function updateServiceStaffAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = serviceStaffAssignmentSchema.safeParse({
    serviceId: formData.get("serviceId"),
    staffIds: formData.getAll("staffIds"),
  });
  if (!parsed.success) return invalidFields(parsed.error);
  try {
    const context = await requireCapability("service.staff.assign");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("set_service_staff_eligibility", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_service_id: parsed.data.serviceId,
      p_staff_ids: parsed.data.staffIds,
    });
    if (error) throw error;
  } catch (error) {
    return actionError(error, "catalog.service_staff_update_failed", "Unable to update service staff.");
  }
  revalidatePath("/services");
  return { success: true, message: "Service staff assignments updated." };
}
