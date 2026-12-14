import { z } from "zod";

const optionalEmail = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim().toLowerCase() : value,
  z.email("Enter a valid email address.").max(254).nullable(),
);

const optionalPhone = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? null : typeof value === "string" ? value.trim() : value,
  z.string().min(7, "Enter at least seven phone digits.").max(30)
    .regex(/^[+0-9(). -]+$/, "Use digits and common phone formatting characters.")
    .refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15, "Enter 7 to 15 phone digits.")
    .nullable(),
);

export function normalizeCustomerPhone(value: string | null) {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return (value.trim().startsWith("+") ? "+" : "") + digits;
}

const customerIdentityFields = {
  displayName: z.string().trim().min(2, "Use at least two characters.").max(120, "Use 120 characters or fewer."),
  email: optionalEmail,
  phone: optionalPhone,
};

export const customerCreateSchema = z.object(customerIdentityFields);

export const customerUpdateSchema = z.object({
  customerId: z.uuid(),
  ...customerIdentityFields,
  status: z.enum(["active", "inactive"]),
  preferredContactChannel: z.enum(["none", "phone", "email", "whatsapp"]),
  preferredStaffId: z.preprocess(
    (value) => value === "" || value === "none" || value === null ? null : value,
    z.uuid().nullable(),
  ),
});

export const customerSearchSchema = z.object({
  query: z.string().trim().max(120, "Search terms must be 120 characters or fewer."),
  status: z.enum(["all", "active", "inactive"]),
});

export const customerNoteSchema = z.object({
  customerId: z.uuid(),
  noteType: z.enum(["preference", "service", "general"]),
  content: z.string().trim().min(1, "Enter a note.").max(1000, "Use 1,000 characters or fewer."),
});

export const customerConsentSchema = z.object({
  customerId: z.uuid(),
  channel: z.enum(["phone", "email", "whatsapp"]),
  purpose: z.enum(["appointment_updates", "marketing"]),
  status: z.enum(["granted", "revoked"]),
  evidenceReference: z.string().trim().max(200, "Use 200 characters or fewer."),
});

