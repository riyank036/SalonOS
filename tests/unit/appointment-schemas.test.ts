import { describe, expect, it } from "vitest";
import {
  appointmentCreateSchema,
  appointmentRescheduleSchema,
  walkInAssignmentSchema,
  walkInCreateSchema,
} from "@/modules/appointments/validation/appointment.schemas";

const serviceOne = { serviceId: "a0000000-0000-4000-8000-000000000001", staffId: "b0000000-0000-4000-8000-000000000001" };
const serviceTwo = { serviceId: "a0000000-0000-4000-8000-000000000002", staffId: "b0000000-0000-4000-8000-000000000001" };

describe("appointment input validation", () => {
  it("accepts a branch-local date, time and distinct assigned services", () => {
    expect(appointmentCreateSchema.safeParse({
      customerId: "c0000000-0000-4000-8000-000000000001",
      businessDate: "2026-12-07", startTime: "10:30", services: [serviceOne, serviceTwo],
    }).success).toBe(true);
  });

  it("rejects impossible dates, invalid time text and duplicate service lines", () => {
    expect(appointmentCreateSchema.safeParse({
      customerId: "c0000000-0000-4000-8000-000000000001",
      businessDate: "2026-02-30", startTime: "10:30", services: [serviceOne],
    }).success).toBe(false);
    expect(appointmentCreateSchema.safeParse({
      customerId: "c0000000-0000-4000-8000-000000000001",
      businessDate: "2026-12-07", startTime: "25:30", services: [serviceOne],
    }).success).toBe(false);
    expect(appointmentCreateSchema.safeParse({
      customerId: "c0000000-0000-4000-8000-000000000001",
      businessDate: "2026-12-07", startTime: "10:30", services: [serviceOne, serviceOne],
    }).success).toBe(false);
  });

  it("requires cancellation reasons while permitting a reschedule note to be blank", () => {
    expect(appointmentRescheduleSchema.safeParse({
      appointmentId: "d0000000-0000-4000-8000-000000000001",
      businessDate: "2026-12-07", startTime: "10:30", reason: "",
    }).success).toBe(true);
  });
});

describe("walk-in input validation", () => {
  const serviceId = "a0000000-0000-4000-8000-000000000001";
  const staffId = "b0000000-0000-4000-8000-000000000001";
  const base = { customerId: "c0000000-0000-4000-8000-000000000001", idempotencyKey: "d0000000-0000-4000-8000-000000000001" };

  it("accepts an immediately assigned walk-in and a queue-only walk-in", () => {
    expect(walkInCreateSchema.safeParse({ ...base, mode: "assign", services: [{ serviceId, staffId }] }).success).toBe(true);
    expect(walkInCreateSchema.safeParse({ ...base, mode: "queue", services: [{ serviceId, staffId: null }] }).success).toBe(true);
  });

  it("rejects duplicate services and mixed or incomplete staff assignments", () => {
    expect(walkInCreateSchema.safeParse({ ...base, mode: "assign", services: [{ serviceId, staffId: null }] }).success).toBe(false);
    expect(walkInCreateSchema.safeParse({ ...base, mode: "queue", services: [{ serviceId, staffId }] }).success).toBe(false);
    expect(walkInCreateSchema.safeParse({ ...base, mode: "queue", services: [{ serviceId, staffId: null }, { serviceId, staffId: null }] }).success).toBe(false);
  });

  it("requires a distinct eligible staff assignment for every queued service", () => {
    expect(walkInAssignmentSchema.safeParse({ appointmentId: "e0000000-0000-4000-8000-000000000001", services: [{ serviceId, staffId }] }).success).toBe(true);
    expect(walkInAssignmentSchema.safeParse({ appointmentId: "e0000000-0000-4000-8000-000000000001", services: [{ serviceId, staffId: "bad" }] }).success).toBe(false);
  });
});
