"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/shared/action-state";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { requireCapability, resolveTenantContext } from "@/modules/identity-access/application/tenant-context";
import {
  staffBranchAssignmentsSchema,
  staffCreateSchema,
  staffExceptionIdSchema,
  staffExceptionSchema,
  staffUpdateSchema,
  staffWeeklyScheduleSchema,
} from "../validation/staff.schemas";

function validationError(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return {
    message: "Check the highlighted details and try again.",
    errors: error.flatten().fieldErrors as Record<string, string[]>,
  };
}

function safeError(error: unknown, event: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  if (code === "23505") return { message: "A record with these details already exists." };
  if (code === "23503" || code === "23514" || code === "22023" || code === "22P02") {
    return { message: "The staff, branch or time details are no longer valid. Refresh and try again." };
  }
  logEvent("error", event, { errorCode: code });
  return { message: "We could not save these staff changes. Check your access and try again." };
}

function parseWeeklySchedule(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string") return staffWeeklyScheduleSchema.safeParse(null);
  try {
    return staffWeeklyScheduleSchema.safeParse(JSON.parse(raw) as unknown);
  } catch {
    return staffWeeklyScheduleSchema.safeParse(null);
  }
}

export async function createStaffMemberAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = staffCreateSchema.safeParse({
    displayName: formData.get("displayName"),
    jobTitle: formData.get("jobTitle"),
    email: formData.get("email"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("staff.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_staff_member_for_branch", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_display_name: parsed.data.displayName,
      p_job_title: parsed.data.jobTitle,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "staff.member_create_failed");
  }
  revalidatePath("/staff");
  revalidatePath("/services");
  return { success: true, message: "Staff profile added to this branch." };
}

export async function updateStaffMemberAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = staffUpdateSchema.safeParse({
    staffId: formData.get("staffId"),
    displayName: formData.get("displayName"),
    jobTitle: formData.get("jobTitle"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    status: formData.get("status"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("staff.manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("staff_profiles").update({
      display_name: parsed.data.displayName,
      job_title: parsed.data.jobTitle,
      email: parsed.data.email,
      phone: parsed.data.phone,
      status: parsed.data.status,
    }).eq("organization_id", context.organizationId).eq("id", parsed.data.staffId).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return { message: "That staff profile is unavailable in this organization." };
  } catch (error) {
    return safeError(error, "staff.member_update_failed");
  }
  revalidatePath("/staff");
  revalidatePath("/services");
  return { success: true, message: "Staff profile updated." };
}

export async function saveStaffBranchAssignmentsAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = staffBranchAssignmentsSchema.safeParse({
    staffId: formData.get("staffId"),
    branchIds: formData.getAll("branchIds"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("staff.assign");
    const allowedBranchIds = new Set(context.branches.map((branch) => branch.id));
    if (parsed.data.branchIds.some((branchId) => !allowedBranchIds.has(branchId))) {
      return { message: "Choose branches available to your account." };
    }
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("save_staff_branch_assignments", {
      p_organization_id: context.organizationId,
      p_staff_id: parsed.data.staffId,
      p_branch_ids: parsed.data.branchIds,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "staff.assignment_save_failed");
  }
  revalidatePath("/staff");
  revalidatePath("/services");
  return { success: true, message: "Branch assignments updated." };
}

export async function saveStaffWeeklyScheduleAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const staffId = formData.get("staffId");
  const parsedId = staffExceptionIdSchema.shape.exceptionId.safeParse(staffId);
  const parsedDays = parseWeeklySchedule(formData.get("schedule"));
  if (!parsedId.success || !parsedDays.success) {
    return { message: "Check the weekly schedule and try again." };
  }
  try {
    const context = await requireCapability("staff.schedule.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("save_staff_weekly_schedule", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_staff_id: parsedId.data,
      p_days: parsedDays.data,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "staff.schedule_save_failed");
  }
  revalidatePath("/staff");
  return { success: true, message: "Weekly schedule saved." };
}

export async function createStaffExceptionAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = staffExceptionSchema.safeParse({
    staffId: formData.get("staffId"),
    exceptionType: formData.get("exceptionType"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    isAllDay: formData.get("isAllDay") === "on" ? "true" : "false",
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("staff.leave.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_staff_schedule_exception", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_staff_id: parsed.data.staffId,
      p_exception_type: parsed.data.exceptionType,
      p_start_date: parsed.data.startDate,
      p_end_date: parsed.data.endDate,
      p_is_all_day: parsed.data.isAllDay,
      p_start_time: parsed.data.isAllDay ? null : parsed.data.startTime,
      p_end_time: parsed.data.isAllDay ? null : parsed.data.endTime,
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
  } catch (error) {
    return safeError(error, "staff.exception_create_failed");
  }
  revalidatePath("/staff");
  return { success: true, message: "Leave or unavailability saved." };
}

export async function cancelStaffExceptionAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = staffExceptionIdSchema.safeParse({ exceptionId: formData.get("exceptionId") });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("staff.leave.manage");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("staff_schedule_exceptions").update({ status: "cancelled" })
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
      .eq("id", parsed.data.exceptionId).eq("status", "active").select("id").maybeSingle();
    if (error) throw error;
    if (!data) return { message: "That leave record is unavailable or already cancelled." };
  } catch (error) {
    return safeError(error, "staff.exception_cancel_failed");
  }
  revalidatePath("/staff");
  return { success: true, message: "Leave or unavailability cancelled." };
}

export async function getStaffAccess() {
  const candidate = await resolveTenantContext();
  const canManage = hasCapability(candidate.role, "staff.manage");
  const canReadTeam = hasCapability(candidate.role, "staff.read");
  const canReadSelf = hasCapability(candidate.role, "staff.self.read");
  if (!canManage && !canReadTeam && !canReadSelf) {
    throw new AppError("forbidden", "You do not have permission to view staff records.", 403);
  }
  const capability = canManage ? "staff.manage" : canReadTeam ? "staff.read" : "staff.self.read";
  const context = await requireCapability(capability);
  return { context, canManage, canReadTeam, canReadSelf };
}
