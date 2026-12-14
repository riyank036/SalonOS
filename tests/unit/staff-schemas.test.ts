import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  staffBranchAssignmentsSchema,
  staffCreateSchema,
  staffExceptionSchema,
  staffWeeklyScheduleSchema,
} from "@/modules/staff/validation/staff.schemas";

type WeeklySchedule = z.input<typeof staffWeeklyScheduleSchema>;

function schedule(): WeeklySchedule {
  return Array.from({ length: 7 }, (_, day_of_week) => day_of_week === 0
    ? { day_of_week, is_day_off: true, opens_at: null, closes_at: null, breaks: [] }
    : { day_of_week, is_day_off: false, opens_at: "09:00", closes_at: "18:00", breaks: [] });
}

describe("staff validation schemas", () => {
  it("normalizes optional contact data and validates employee fields", () => {
    const result = staffCreateSchema.safeParse({
      displayName: "  Avery Stylist ",
      jobTitle: " Stylist ",
      email: "  AVERY@EXAMPLE.TEST ",
      phone: " +91 98765 43210 ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.displayName).toBe("Avery Stylist");
      expect(result.data.email).toBe("avery@example.test");
      expect(result.data.phone).toBe("+91 98765 43210");
    }
    expect(staffCreateSchema.safeParse({ displayName: "A", jobTitle: "", email: "bad", phone: "" }).success).toBe(false);
  });

  it("rejects duplicate branch assignments", () => {
    const staffId = "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca";
    const branchId = "f50ef21d-2f81-457f-88b6-80bd12da6b2c";
    expect(staffBranchAssignmentsSchema.safeParse({ staffId, branchIds: [branchId] }).success).toBe(true);
    expect(staffBranchAssignmentsSchema.safeParse({ staffId, branchIds: [branchId, branchId] }).success).toBe(false);
  });

  it("requires one schedule per weekday and rejects invalid breaks", () => {
    const days = schedule();
    days[1] = { ...days[1], breaks: [{ starts_at: "12:30", ends_at: "13:00" }] };
    expect(staffWeeklyScheduleSchema.safeParse(days).success).toBe(true);
    expect(staffWeeklyScheduleSchema.safeParse(days.slice(1)).success).toBe(false);
    expect(staffWeeklyScheduleSchema.safeParse([{ ...days[0], day_of_week: 1 }, ...days.slice(1)]).success).toBe(false);
    expect(staffWeeklyScheduleSchema.safeParse(schedule().map((day) => day.day_of_week === 1
      ? { ...day, breaks: [{ starts_at: "12:00", ends_at: "13:00" }, { starts_at: "12:30", ends_at: "13:30" }] }
      : day)).success).toBe(false);
    expect(staffWeeklyScheduleSchema.safeParse(schedule().map((day) => day.day_of_week === 1
      ? { ...day, breaks: [{ starts_at: "08:00", ends_at: "09:30" }] }
      : day)).success).toBe(false);
  });

  it("validates branch-local all-day and timed leave ranges", () => {
    const base = {
      staffId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca",
      exceptionType: "leave",
      startDate: "2026-12-10",
      endDate: "2026-12-11",
      isAllDay: "true",
      startTime: "",
      endTime: "",
      reason: "",
    };
    expect(staffExceptionSchema.safeParse(base).success).toBe(true);
    expect(staffExceptionSchema.safeParse({ ...base, endDate: "2026-12-09" }).success).toBe(false);
    expect(staffExceptionSchema.safeParse({ ...base, startDate: "2026-02-30" }).success).toBe(false);
    expect(staffExceptionSchema.safeParse({
      ...base, endDate: base.startDate, isAllDay: "false", startTime: "15:00", endTime: "14:00",
    }).success).toBe(false);
  });
});
