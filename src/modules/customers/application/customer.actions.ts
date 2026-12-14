"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/shared/action-state";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { normalizeCustomerPhone, customerConsentSchema, customerCreateSchema, customerNoteSchema, customerUpdateSchema } from "../validation/customer.schemas";

function validationError(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return { message: "Check the highlighted details and try again.", errors: error.flatten().fieldErrors as Record<string, string[]> };
}

function safeError(error: unknown, event: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  if (code === "23505") return { message: "These contact details are already registered in this organization. Search the permitted customer records or ask an organization admin." };
  if (code === "23503" || code === "23514" || code === "22023" || code === "22P02") {
    return { message: "The customer, contact preference or branch is no longer valid. Refresh and try again." };
  }
  if (code === "42501") return { message: "You do not have permission to change this customer record." };
  logEvent("error", event, { errorCode: code });
  return { message: "We could not save these customer changes. Check your access and try again." };
}

async function recordDuplicateCheck(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  organizationId: string,
  branchId: string,
  customerIds: string[],
) {
  const uniqueIds = [...new Set(customerIds)];
  if (!uniqueIds.length) return;
  const { error } = await supabase.rpc("record_customer_access", {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_customer_ids: uniqueIds,
    p_access_type: "duplicate_check",
  });
  if (error) throw error;
}

export async function createCustomerAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = customerCreateSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("customer.manage");
    const supabase = await createSupabaseServerClient();
    const duplicateTerms = [...new Set([
      parsed.data.email,
      normalizeCustomerPhone(parsed.data.phone),
    ].filter((term): term is string => Boolean(term)))];
    const duplicateResults = await Promise.all(duplicateTerms.map((query) => supabase.rpc("search_customers", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_query: query,
      p_status: "all",
    })));
    const queryError = duplicateResults.find((result) => result.error)?.error;
    if (queryError) throw queryError;
    const candidates = duplicateResults.flatMap((result) => result.data ?? []);
    const normalizedPhone = normalizeCustomerPhone(parsed.data.phone);
    const matches = candidates.filter((customer) =>
      (parsed.data.email && customer.email?.toLowerCase() === parsed.data.email)
      || (normalizedPhone && normalizeCustomerPhone(customer.phone) === normalizedPhone));
    if (matches.length) {
      await recordDuplicateCheck(supabase, context.organizationId, context.branchId, matches.map((customer) => customer.customer_id));
      return { message: "A possible matching customer already exists at this branch. Search and review that record; SalonOS never merges customers automatically." };
    }
    const { error } = await supabase.rpc("create_customer_for_branch", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_display_name: parsed.data.displayName,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone,
    });
    if (error) throw error;
    revalidatePath("/customers");
    return { success: true, message: "Customer added to this branch." };
  } catch (error) {
    return safeError(error, "customer.create_failed");
  }
}

export async function updateCustomerAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = customerUpdateSchema.safeParse({
    customerId: formData.get("customerId"),
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    status: formData.get("status"),
    preferredContactChannel: formData.get("preferredContactChannel"),
    preferredStaffId: formData.get("preferredStaffId"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("customer.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("update_customer_for_branch", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_customer_id: parsed.data.customerId,
      p_display_name: parsed.data.displayName,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone,
      p_status: parsed.data.status,
      p_preferred_contact_channel: parsed.data.preferredContactChannel,
      p_preferred_staff_id: parsed.data.preferredStaffId,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "customer.update_failed");
  }
  revalidatePath("/customers");
  revalidatePath(`/customers/${parsed.data.customerId}`);
  return { success: true, message: "Customer profile updated." };
}

export async function addCustomerNoteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = customerNoteSchema.safeParse({
    customerId: formData.get("customerId"),
    noteType: formData.get("noteType"),
    content: formData.get("content"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("customer.note.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("customer_notes").insert({
      organization_id: context.organizationId,
      branch_id: context.branchId,
      customer_id: parsed.data.customerId,
      note_type: parsed.data.noteType,
      content: parsed.data.content,
      visibility: "branch",
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "customer.note_create_failed");
  }
  revalidatePath(`/customers/${parsed.data.customerId}`);
  return { success: true, message: "Customer note saved." };
}

export async function recordCustomerConsentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = customerConsentSchema.safeParse({
    customerId: formData.get("customerId"),
    channel: formData.get("channel"),
    purpose: formData.get("purpose"),
    status: formData.get("status"),
    evidenceReference: formData.get("evidenceReference") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("customer.consent.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("customer_consents").insert({
      organization_id: context.organizationId,
      customer_id: parsed.data.customerId,
      channel: parsed.data.channel,
      purpose: parsed.data.purpose,
      status: parsed.data.status,
      evidence_reference: parsed.data.evidenceReference,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "customer.consent_record_failed");
  }
  revalidatePath(`/customers/${parsed.data.customerId}`);
  return { success: true, message: "Consent event recorded. No message was sent." };
}

