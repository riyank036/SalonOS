import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { z } from "zod";
import { customerSearchSchema } from "../validation/customer.schemas";

export type CustomerListItem = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  status: string;
  createdAt: string;
};

export type CustomerWorkspaceData = {
  organizationName: string;
  branchName: string;
  query: string;
  status: "all" | "active" | "inactive";
  customers: CustomerListItem[];
  canManage: boolean;
};

export type CustomerDetailData = {
  customer: CustomerListItem;
  branchName: string;
  timeZone: string;
  preferredContactChannel: string;
  preferredStaffId: string | null;
  preferredStaffName: string | null;
  canManage: boolean;
  canManageStaffPreference: boolean;
  staffOptions: { id: string; name: string }[];
  notes: { id: string; type: string; content: string; visibility: string; branchName: string; createdAt: string }[];
  consents: { id: string; channel: string; purpose: string; status: string; evidenceReference: string; recordedAt: string }[];
};

async function recordCustomerAccess(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  organizationId: string,
  branchId: string,
  customerIds: string[],
  accessType: "search" | "view",
) {
  const uniqueIds = [...new Set(customerIds)];
  if (!uniqueIds.length) return;
  const { error } = await supabase.rpc("record_customer_access", {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_customer_ids: uniqueIds,
    p_access_type: accessType,
  });
  if (error) throw new AppError("internal_error", "We could not record access to customer records.", 500);
}

export async function getCustomerWorkspace(query: string, status: string): Promise<CustomerWorkspaceData> {
  const parsed = customerSearchSchema.safeParse({ query, status });
  if (!parsed.success) throw new AppError("validation_error", "Use a shorter customer search and a valid status filter.", 400);
  const context = await requireCapability("customer.read");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("search_customers", {
    p_organization_id: context.organizationId,
    p_branch_id: context.branchId,
    p_query: parsed.data.query,
    p_status: parsed.data.status,
  });
  if (error || !data) throw new AppError("internal_error", "We could not load customer records.", 500);
  await recordCustomerAccess(supabase, context.organizationId, context.branchId, data.map((customer) => customer.customer_id), "search");
  return {
    organizationName: context.organizationName,
    branchName: context.branchName,
    query: parsed.data.query,
    status: parsed.data.status,
    canManage: hasCapability(context.role, "customer.manage"),
    customers: data.map((customer) => ({
      id: customer.customer_id,
      displayName: customer.display_name,
      email: customer.email,
      phone: customer.phone,
      status: customer.status,
      createdAt: customer.created_at,
    })),
  };
}

function localDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function getCustomerDetail(customerId: string): Promise<CustomerDetailData> {
  const parsedId = z.uuid().safeParse(customerId);
  if (!parsedId.success) throw new AppError("not_found", "Customer record not found.", 404);
  const context = await requireCapability("customer.read");
  const supabase = await createSupabaseServerClient();
  const [customerResult, profileResult, branchResult] = await Promise.all([
    supabase.from("customers").select("id, display_name, phone, email, status, created_at")
      .eq("organization_id", context.organizationId).eq("id", parsedId.data).maybeSingle(),
    supabase.from("customer_branch_profiles").select("preferred_staff_id, preferred_contact_channel")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("customer_id", parsedId.data).maybeSingle(),
    supabase.from("branches").select("time_zone").eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle(),
  ]);
  if (customerResult.error || profileResult.error || branchResult.error || !customerResult.data || !profileResult.data || !branchResult.data) {
    throw new AppError("not_found", "Customer record not found.", 404);
  }
  const customer = customerResult.data;
  const customerProfile = profileResult.data;
  const timeZone = branchResult.data.time_zone;
  await recordCustomerAccess(supabase, context.organizationId, context.branchId, [parsedId.data], "view");

  const canManageStaffPreference = hasCapability(context.role, "staff.read");
  let notesQuery = supabase.from("customer_notes").select("id, branch_id, note_type, content, visibility, created_at")
    .eq("organization_id", context.organizationId).eq("customer_id", parsedId.data).order("created_at", { ascending: false });
  if (!hasCapability(context.role, "customer.manage")) notesQuery = notesQuery.eq("branch_id", context.branchId);
  const [notesResult, consentsResult, assignmentsResult] = await Promise.all([
    notesQuery,
    supabase.from("customer_consents").select("id, channel, purpose, status, evidence_reference, recorded_at")
      .eq("organization_id", context.organizationId).eq("customer_id", parsedId.data).order("recorded_at", { ascending: false }),
    canManageStaffPreference
      ? supabase.from("staff_branch_assignments").select("staff_id, active_from, active_until")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).lte("active_from", localDate(timeZone))
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (notesResult.error || consentsResult.error || assignmentsResult.error) {
    throw new AppError("internal_error", "We could not load the customer profile details.", 500);
  }
  const activeStaffIds = (assignmentsResult.data ?? []).filter((assignment) => !assignment.active_until || assignment.active_until >= localDate(timeZone))
    .map((assignment) => assignment.staff_id);
  const staffResult = canManageStaffPreference && activeStaffIds.length
    ? await supabase.from("staff_profiles").select("id, display_name").eq("organization_id", context.organizationId)
      .eq("status", "active").in("id", activeStaffIds).order("display_name")
    : { data: [], error: null };
  if (staffResult.error) throw new AppError("internal_error", "We could not load staff preferences.", 500);
  const branchNameById = new Map(context.branches.map((branch) => [branch.id, branch.name]));
  const staffOptions = (staffResult.data ?? []).map((staff) => ({ id: staff.id, name: staff.display_name }));
  return {
    customer: {
      id: customer.id,
      displayName: customer.display_name,
      email: customer.email,
      phone: customer.phone,
      status: customer.status,
      createdAt: customer.created_at,
    },
    branchName: context.branchName,
    timeZone,
    preferredContactChannel: customerProfile.preferred_contact_channel,
    preferredStaffId: canManageStaffPreference ? customerProfile.preferred_staff_id : null,
    preferredStaffName: staffOptions.find((staff) => staff.id === customerProfile.preferred_staff_id)?.name ?? null,
    canManage: hasCapability(context.role, "customer.manage"),
    canManageStaffPreference,
    staffOptions,
    notes: (notesResult.data ?? []).map((note) => ({
      id: note.id,
      type: note.note_type,
      content: note.content,
      visibility: note.visibility,
      branchName: note.branch_id ? branchNameById.get(note.branch_id) ?? "Another branch" : "Organization-wide",
      createdAt: note.created_at,
    })),
    consents: (consentsResult.data ?? []).map((consent) => ({
      id: consent.id,
      channel: consent.channel,
      purpose: consent.purpose,
      status: consent.status,
      evidenceReference: consent.evidence_reference,
      recordedAt: consent.recorded_at,
    })),
  };
}

