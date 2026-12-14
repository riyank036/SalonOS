import { z } from "zod";

export const organizationStartSchema = z.object({
  ownerName: z.string().trim().min(1, "Enter your name.").max(120),
  organizationName: z.string().trim().min(2, "Use at least 2 characters.").max(120),
});

export const organizationInfoSchema = z.object({
  organizationId: z.uuid("Choose a valid organization."),
  displayName: z.string().trim().min(2, "Use at least 2 characters.").max(120),
  legalName: z.string().trim().max(160, "Use 160 characters or fewer.").optional().transform((value) => value || null),
});

export const branchSchema = z.object({
  organizationId: z.uuid(),
  name: z.string().trim().min(2, "Use at least 2 characters.").max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,19}$/, "Use 2–20 letters, numbers, dashes, or underscores."),
  timeZone: z.string().trim().min(1).refine((value) => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }, "Enter a valid time zone, such as Asia/Kolkata."),
  address1: z.string().trim().max(180).optional().transform((value) => value || null),
  address2: z.string().trim().max(180).optional().transform((value) => value || null),
  city: z.string().trim().max(100).optional().transform((value) => value || null),
  state: z.string().trim().max(100).optional().transform((value) => value || null),
  postal: z.string().trim().max(16).optional().transform((value) => value || null),
  phone: z.string().trim().max(24).optional().transform((value) => value || null),
});

export const dayHoursSchema = z.object({
  day: z.number().int().min(0).max(6),
  closed: z.boolean(),
  opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
  closesAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
}).refine((value) => value.closed ? value.opensAt === null && value.closesAt === null : Boolean(value.opensAt && value.closesAt && value.opensAt < value.closesAt), {
  message: "Choose valid opening and closing times, or mark this day closed.",
});

export const businessHoursSchema = z.object({
  organizationId: z.uuid(),
  branchId: z.uuid(),
  days: z.array(dayHoursSchema).length(7),
}).refine((value) => new Set(value.days.map((day) => day.day)).size === 7, { message: "Include each day of the week once." });

export const categoriesSchema = z.object({
  organizationId: z.uuid(),
  categories: z.array(z.string().trim().min(2).max(80)).min(1, "Add at least one category.").max(20, "Add no more than 20 categories."),
}).refine((value) => new Set(value.categories.map((name) => name.toLowerCase())).size === value.categories.length, {
  message: "Category names must be unique.",
});
