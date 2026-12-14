import { z } from "zod";

const optionalEmail = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim().toLowerCase() : value,
  z.email("Enter a valid email address.").max(254).nullable(),
);

const optionalPhone = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim() : value,
  z.string().min(7, "Enter a valid contact number.").max(30).regex(/^[+0-9(). -]+$/, "Use digits and common phone formatting characters.").nullable(),
);

const optionalText = (maximum: number) => z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim() : value,
  z.string().max(maximum).nullable(),
);

const staffFields = {
  displayName: z.string().trim().min(2, "Use at least two characters.").max(120, "Use 120 characters or fewer."),
  jobTitle: optionalText(80),
  email: optionalEmail,
  phone: optionalPhone,
};

export const staffCreateSchema = z.object(staffFields);

export const staffUpdateSchema = z.object({
  staffId: z.uuid(),
  ...staffFields,
  status: z.enum(["active", "inactive"]),
});

export const staffBranchAssignmentsSchema = z.object({
  staffId: z.uuid(),
  branchIds: z.array(z.uuid()).max(100),
}).refine((value) => new Set(value.branchIds).size === value.branchIds.length, {
  message: "Choose each branch once.",
  path: ["branchIds"],
});

const timeValue = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use a valid 24-hour time.");

const breakSchema = z.object({ starts_at: timeValue, ends_at: timeValue });

const scheduleDaySchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  is_day_off: z.boolean(),
  opens_at: timeValue.nullable(),
  closes_at: timeValue.nullable(),
  breaks: z.array(breakSchema).max(5),
}).superRefine((day, context) => {
  if (day.is_day_off) {
    if (day.opens_at !== null || day.closes_at !== null || day.breaks.length > 0) {
      context.addIssue({ code: "custom", message: "Weekly days off cannot have shift or break times." });
    }
    return;
  }
  if (!day.opens_at || !day.closes_at || day.opens_at >= day.closes_at) {
    context.addIssue({ code: "custom", message: "A working day needs a start time before its end time." });
    return;
  }
  const orderedBreaks = [...day.breaks].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  orderedBreaks.forEach((breakTime, index) => {
    if (breakTime.starts_at >= breakTime.ends_at || breakTime.starts_at < day.opens_at! || breakTime.ends_at > day.closes_at!) {
      context.addIssue({ code: "custom", message: "Breaks must be inside working hours.", path: ["breaks", index] });
    }
    if (index > 0 && orderedBreaks[index - 1].ends_at > breakTime.starts_at) {
      context.addIssue({ code: "custom", message: "Breaks cannot overlap.", path: ["breaks", index] });
    }
  });
});

export const staffWeeklyScheduleSchema = z.array(scheduleDaySchema).length(7).superRefine((days, context) => {
  const uniqueDays = new Set(days.map((day) => day.day_of_week));
  if (uniqueDays.size !== 7) {
    context.addIssue({ code: "custom", message: "Include each weekday exactly once." });
  }
});

const dateValue = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
  .refine((value) => !Number.isNaN(Date.parse(value + "T00:00:00.000Z")) && new Date(value + "T00:00:00.000Z").toISOString().slice(0, 10) === value, "Choose a valid date.");

const optionalTime = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  timeValue.nullable(),
);

export const staffExceptionSchema = z.object({
  staffId: z.uuid(),
  exceptionType: z.enum(["leave", "unavailable", "training"]),
  startDate: dateValue,
  endDate: dateValue,
  isAllDay: z.enum(["true", "false"]).transform((value) => value === "true"),
  startTime: optionalTime,
  endTime: optionalTime,
  reason: z.string().trim().max(500, "Use 500 characters or fewer."),
}).superRefine((value, context) => {
  if (value.endDate < value.startDate) {
    context.addIssue({ code: "custom", message: "End date must be on or after start date.", path: ["endDate"] });
  }
  if (value.isAllDay && (value.startTime !== null || value.endTime !== null)) {
    context.addIssue({ code: "custom", message: "All-day entries cannot include times.", path: ["isAllDay"] });
  }
  if (!value.isAllDay && (!value.startTime || !value.endTime)) {
    context.addIssue({ code: "custom", message: "Enter both start and end times.", path: ["startTime"] });
  }
  if (!value.isAllDay && value.startDate === value.endDate && value.startTime && value.endTime && value.startTime >= value.endTime) {
    context.addIssue({ code: "custom", message: "End time must be after start time.", path: ["endTime"] });
  }
});

export const staffExceptionIdSchema = z.object({ exceptionId: z.uuid() });
