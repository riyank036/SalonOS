"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/shared/action-state";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import {
  appointmentActionSchema,
  appointmentCancelSchema,
  appointmentCreateSchema,
  appointmentRescheduleSchema,
  appointmentServiceActionSchema,
} from "../validation/appointment.schemas";

function validationError(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return { message: "Check the appointment details and try again.", errors: error.flatten().fieldErrors as Record<string, string[]> };
}

function safeError(error: unknown, event: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  const message = typeof error === "object" && error !== null && "message" in error && typeof error.message === "string" ? error.message : "";

  if (code === "23P01") return { message: "That team member’s time was just reserved. Choose another time or eligible team member." };
  if (code === "42501") return { message: "You do not have permission to change this appointment." };
  if (code === "22023" || code === "22P02" || code === "23503" || code === "23514") {
    return { message: "The selected customer, service, staff member or branch is no longer available. Refresh and try again." };
  }
  if (message.includes("BOOKING_BRANCH_UNAVAILABLE") || message.includes("BOOKING_OUTSIDE_BRANCH_HOURS")) {
    return { message: "Choose a time within this branch’s opening hours." };
  }
  if (message.includes("BOOKING_CUSTOMER_UNAVAILABLE")) return { message: "Choose an active customer linked to this branch." };
  if (message.includes("BOOKING_SERVICE_UNAVAILABLE")) return { message: "One or more services are no longer offered at this branch." };
  if (message.includes("BOOKING_STAFF_NOT_ELIGIBLE")) return { message: "That team member is not assigned to one of the selected services." };
  if (message.includes("BOOKING_STAFF_BREAK")) return { message: "The selected time overlaps a team member’s break." };
  if (message.includes("BOOKING_STAFF_EXCEPTION")) return { message: "The selected time overlaps approved leave or unavailability." };
  if (message.includes("BOOKING_STAFF_UNAVAILABLE")) return { message: "That team member is not scheduled for the selected time." };
  if (message.includes("BOOKING_START_INVALID")) return { message: "Choose a future date and time in the branch time zone." };
  if (message.includes("APPOINTMENT_STATUS_INVALID")) return { message: "This appointment has changed and that action is no longer available." };
  if (message.includes("APPOINTMENT_SERVICE_STATUS_INVALID") || message.includes("APPOINTMENT_SERVICE_ORDER_INVALID")) {
    return { message: "Complete the previous service before changing this service’s status." };
  }
  if (message.includes("APPOINTMENT_SERVICE_UNASSIGNED")) return { message: "Assign a team member before starting this service." };
  logEvent("error", event, { errorCode: code });
  return { message: "We could not save this appointment change. Refresh and try again." };
}

function serviceSelections(formData: FormData) {
  return formData.getAll("serviceId").map((value) => ({
    serviceId: value,
    staffId: formData.get(`staff-${String(value)}`),
  }));
}

export async function createAppointmentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = appointmentCreateSchema.safeParse({
    customerId: formData.get("customerId"),
    businessDate: formData.get("businessDate"),
    startTime: formData.get("startTime"),
    services: serviceSelections(formData),
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const context = await requireCapability("appointment.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_appointment", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_customer_id: parsed.data.customerId,
      p_business_date: parsed.data.businessDate,
      p_start_time: parsed.data.startTime,
      p_services: parsed.data.services,
    });
    if (error) throw error;
    revalidatePath("/appointments");
    revalidatePath("/dashboard");
    return { success: true, message: "Appointment booked. The estimate includes service buffers." };
  } catch (error) {
    return safeError(error, "appointments.create_failed");
  }
}

export async function rescheduleAppointmentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = appointmentRescheduleSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    businessDate: formData.get("businessDate"),
    startTime: formData.get("startTime"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("appointment.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("reschedule_appointment", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_appointment_id: parsed.data.appointmentId,
      p_business_date: parsed.data.businessDate,
      p_start_time: parsed.data.startTime,
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
    revalidatePath("/appointments");
    revalidatePath(`/appointments/${parsed.data.appointmentId}`);
    revalidatePath("/dashboard");
    return { success: true, message: "Appointment rescheduled." };
  } catch (error) {
    return safeError(error, "appointments.reschedule_failed");
  }
}

export async function cancelAppointmentAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = appointmentCancelSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("appointment.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("cancel_appointment", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_appointment_id: parsed.data.appointmentId,
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
    revalidatePath("/appointments");
    revalidatePath(`/appointments/${parsed.data.appointmentId}`);
    revalidatePath("/dashboard");
    return { success: true, message: "Appointment cancelled and its team time released." };
  } catch (error) {
    return safeError(error, "appointments.cancel_failed");
  }
}

async function appointmentCommand(
  formData: FormData,
  capability: "appointment.manage" | "appointment.service.manage",
  command: "check_in_appointment" | "mark_appointment_no_show",
): Promise<ActionState> {
  const parsed = appointmentActionSchema.safeParse({ appointmentId: formData.get("appointmentId") });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability(capability);
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc(command, {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_appointment_id: parsed.data.appointmentId,
    });
    if (error) throw error;
    revalidatePath("/appointments");
    revalidatePath(`/appointments/${parsed.data.appointmentId}`);
    revalidatePath("/dashboard");
    return { success: true, message: command === "check_in_appointment" ? "Customer checked in." : "Appointment marked as no-show." };
  } catch (error) {
    return safeError(error, `appointments.${command}_failed`);
  }
}

export async function checkInAppointmentAction(_previous: ActionState, formData: FormData) {
  return appointmentCommand(formData, "appointment.manage", "check_in_appointment");
}

export async function markAppointmentNoShowAction(_previous: ActionState, formData: FormData) {
  return appointmentCommand(formData, "appointment.manage", "mark_appointment_no_show");
}

async function serviceCommand(
  formData: FormData,
  command: "start_appointment_service" | "complete_appointment_service",
): Promise<ActionState> {
  const parsed = appointmentServiceActionSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    appointmentServiceId: formData.get("appointmentServiceId"),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("appointment.service.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc(command, {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_appointment_id: parsed.data.appointmentId,
      p_appointment_service_id: parsed.data.appointmentServiceId,
    });
    if (error) throw error;
    revalidatePath("/appointments");
    revalidatePath(`/appointments/${parsed.data.appointmentId}`);
    revalidatePath("/dashboard");
    return { success: true, message: command === "start_appointment_service" ? "Service started." : "Service completed." };
  } catch (error) {
    return safeError(error, `appointments.${command}_failed`);
  }
}

export async function startAppointmentServiceAction(_previous: ActionState, formData: FormData) {
  return serviceCommand(formData, "start_appointment_service");
}

export async function completeAppointmentServiceAction(_previous: ActionState, formData: FormData) {
  return serviceCommand(formData, "complete_appointment_service");
}
