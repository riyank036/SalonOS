import { z } from "zod";

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.").refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Choose a valid date.");

const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use a valid 24-hour time.");

const appointmentService = z.object({ serviceId: z.uuid(), staffId: z.uuid() });

const walkInService = z.object({ serviceId: z.uuid(), staffId: z.uuid().nullable() });

export const walkInCreateSchema = z.object({
  customerId: z.uuid("Choose an active customer at this branch."),
  idempotencyKey: z.uuid(),
  mode: z.enum(["assign", "queue"]),
  services: z.array(walkInService).min(1, "Select at least one service.").max(10, "A walk-in can include up to ten services."),
}).superRefine((value, context) => {
  const ids = value.services.map((service) => service.serviceId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Choose each service once.", path: ["services"] });
  }
  if (value.mode === "assign" && value.services.some((service) => service.staffId === null)) {
    context.addIssue({ code: "custom", message: "Choose an eligible team member for every service, or add the walk-in to the queue.", path: ["services"] });
  }
  if (value.mode === "queue" && value.services.some((service) => service.staffId !== null)) {
    context.addIssue({ code: "custom", message: "Queued walk-ins wait without staff assignments.", path: ["services"] });
  }
});

export const walkInAssignmentSchema = z.object({
  appointmentId: z.uuid(),
  services: z.array(z.object({ serviceId: z.uuid(), staffId: z.uuid() }))
    .min(1).max(10),
}).superRefine((value, context) => {
  const ids = value.services.map((service) => service.serviceId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Each queued service can be assigned once.", path: ["services"] });
  }
});

export const appointmentCreateSchema = z.object({
  customerId: z.uuid("Choose an active customer at this branch."),
  businessDate: localDate,
  startTime: localTime,
  services: z.array(appointmentService).min(1, "Select at least one service.").max(10, "An appointment can contain up to ten services."),
}).superRefine((value, context) => {
  const ids = value.services.map((service) => service.serviceId);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: "custom", message: "Choose each service once.", path: ["services"] });
  }
});

export const appointmentRescheduleSchema = z.object({
  appointmentId: z.uuid(),
  businessDate: localDate,
  startTime: localTime,
  reason: z.string().trim().max(300, "Use 300 characters or fewer."),
});

export const appointmentCancelSchema = z.object({
  appointmentId: z.uuid(),
  reason: z.string().trim().min(3, "Enter a cancellation reason.").max(300, "Use 300 characters or fewer."),
});

export const appointmentActionSchema = z.object({ appointmentId: z.uuid() });

export const appointmentServiceActionSchema = z.object({
  appointmentId: z.uuid(),
  appointmentServiceId: z.uuid(),
});

export const appointmentWorkspaceSearchSchema = z.object({
  businessDate: localDate,
  customerQuery: z.string().trim().max(120, "Use 120 characters or fewer."),
});
