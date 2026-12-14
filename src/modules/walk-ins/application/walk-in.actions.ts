"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import type { ActionState } from "@/shared/action-state";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { walkInAssignmentSchema, walkInCreateSchema } from "@/modules/appointments/validation/appointment.schemas";

function validationError(error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): ActionState {
  return { message: "Check the walk-in details and try again.", errors: error.flatten().fieldErrors as Record<string, string[]> };
}

function safeError(error: unknown, event: string): ActionState {
  if (error instanceof AppError) return { message: error.message };
  const code = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
  const message = typeof error === "object" && error !== null && "message" in error && typeof error.message === "string" ? error.message : "";
  if (code === "23P01") return { message: "That team member’s time was just reserved. Choose another person or add this visit to the waiting queue." };
  if (code === "42501") return { message: "You do not have permission to manage walk-ins at this branch." };
  if (code === "WALKIN_BRANCH_CLOSED" || message.includes("WALKIN_BRANCH_CLOSED")) return { message: "Walk-ins can be confirmed only while this branch is open." };
  if (message.includes("BOOKING_STAFF_BREAK")) return { message: "The selected team member is on a break. Choose another person or add this visit to the waiting queue." };
  if (message.includes("BOOKING_STAFF_EXCEPTION")) return { message: "The selected team member is unavailable. Choose another person or add this visit to the waiting queue." };
  if (message.includes("BOOKING_STAFF_UNAVAILABLE") || message.includes("BOOKING_STAFF_NOT_ELIGIBLE")) {
    return { message: "That team member is not available for this service right now. Choose another person or add this visit to the waiting queue." };
  }
  if (message.includes("BOOKING_CUSTOMER_UNAVAILABLE")) return { message: "Choose an active customer linked to this branch." };
  if (message.includes("BOOKING_SERVICE_UNAVAILABLE")) return { message: "One or more services are no longer offered at this branch." };
  if (message.includes("WALKIN_QUEUE_ENTRY_UNAVAILABLE")) return { message: "This walk-in has changed. Refresh the queue and try again." };
  if (code === "22023" || code === "22P02" || code === "23503" || code === "23514") {
    return { message: "The selected customer, service, or team member is no longer available. Refresh and try again." };
  }
  logEvent("error", event, { errorCode: code });
  return { message: "We could not save this walk-in change. Refresh the queue and try again." };
}

export async function createWalkInAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const mode = formData.get("mode");
  const assigned = mode === "assign";
  const parsed = walkInCreateSchema.safeParse({
    customerId: formData.get("customerId"),
    idempotencyKey: formData.get("idempotencyKey"),
    mode,
    services: formData.getAll("serviceId").map((serviceId) => ({
      serviceId,
      staffId: assigned ? formData.get(`staff-${String(serviceId)}`) || null : null,
    })),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("appointment.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_walk_in_appointment", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_customer_id: parsed.data.customerId,
      p_services: parsed.data.services,
      p_idempotency_key: parsed.data.idempotencyKey,
    });
    if (error) throw error;
    revalidatePath("/walk-ins");
    revalidatePath("/appointments");
    revalidatePath("/dashboard");
    return { success: true, message: assigned ? "Walk-in confirmed and staff time reserved." : "Walk-in added to the waiting queue." };
  } catch (error) {
    return safeError(error, "walk_ins.create_failed");
  }
}

export async function assignWalkInQueueStaffAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = walkInAssignmentSchema.safeParse({
    appointmentId: formData.get("appointmentId"),
    services: formData.getAll("serviceId").map((serviceId) => ({
      serviceId,
      staffId: formData.get(`staff-${String(serviceId)}`),
    })),
  });
  if (!parsed.success) return validationError(parsed.error);
  try {
    const context = await requireCapability("appointment.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("assign_walk_in_queue_staff", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_appointment_id: parsed.data.appointmentId,
      p_services: parsed.data.services,
    });
    if (error) throw error;
    revalidatePath("/walk-ins");
    revalidatePath(`/appointments/${parsed.data.appointmentId}`);
    revalidatePath("/dashboard");
    return { success: true, message: "Team members assigned and their time reserved." };
  } catch (error) {
    return safeError(error, "walk_ins.assignment_failed");
  }
}
