import { z } from "zod";

const durationField = z.string().trim().regex(/^\d{1,4}$/, "Enter a whole number of minutes.")
  .transform(Number).pipe(z.number().int().min(1, "Duration must be at least one minute.").max(1440, "Duration cannot exceed 24 hours."));

const bufferField = z.string().trim().regex(/^\d{1,3}$/, "Enter a whole number of minutes.")
  .transform(Number).pipe(z.number().int().min(0).max(240, "Buffer cannot exceed four hours."));

const priceField = z.string().trim().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/, "Use a non-negative amount with up to four decimal places.");
const optionalPriceField = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  priceField.nullable(),
);
const optionalDurationField = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : value,
  durationField.nullable(),
);

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2, "Use at least two characters.").max(80, "Use 80 characters or fewer."),
});

export const categoryUpdateSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().trim().min(2, "Use at least two characters.").max(80, "Use 80 characters or fewer."),
  status: z.enum(["active", "archived"]),
});

const serviceFields = {
  categoryId: z.uuid(),
  name: z.string().trim().min(2, "Use at least two characters.").max(120, "Use 120 characters or fewer."),
  description: z.string().trim().max(2000, "Use 2,000 characters or fewer."),
  durationMinutes: durationField,
  priceAmount: priceField,
  bufferMinutes: bufferField,
  status: z.enum(["active", "inactive"]),
};

export const serviceCreateSchema = z.object(serviceFields);
export const serviceUpdateSchema = z.object({ serviceId: z.uuid(), ...serviceFields });

export const branchServiceUpdateSchema = z.object({
  serviceId: z.uuid(),
  isEnabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  priceOverrideAmount: optionalPriceField,
  durationOverrideMinutes: optionalDurationField,
});

export const serviceStaffAssignmentSchema = z.object({
  serviceId: z.uuid(),
  staffIds: z.array(z.uuid()).max(100),
}).refine((value) => new Set(value.staffIds).size === value.staffIds.length, {
  message: "Choose each staff member once.",
  path: ["staffIds"],
});
