import { describe, expect, it } from "vitest";
import {
  customerConsentSchema,
  customerCreateSchema,
  customerNoteSchema,
  customerSearchSchema,
  customerUpdateSchema,
  normalizeCustomerPhone,
} from "@/modules/customers/validation/customer.schemas";

describe("customer validation schemas", () => {
  it("normalizes optional contact data without assuming a country prefix", () => {
    const parsed = customerCreateSchema.safeParse({
      displayName: "  Priya Shah ",
      email: " PRIYA@EXAMPLE.TEST ",
      phone: " +91 (98765) 43210 ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.displayName).toBe("Priya Shah");
      expect(parsed.data.email).toBe("priya@example.test");
      expect(parsed.data.phone).toBe("+91 (98765) 43210");
    }
    expect(normalizeCustomerPhone("+91 (98765) 43210")).toBe("+919876543210");
    expect(normalizeCustomerPhone("98765-43210")).toBe("9876543210");
    expect(customerCreateSchema.safeParse({ displayName: "A", email: "bad", phone: "12" }).success).toBe(false);
  });

  it("allows missing identifiers but validates branch preferences and status", () => {
    expect(customerCreateSchema.safeParse({ displayName: "Walk-in Guest", email: "", phone: "" }).success).toBe(true);
    expect(customerUpdateSchema.safeParse({
      customerId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca",
      displayName: "Priya Shah", email: "", phone: "", status: "active",
      preferredContactChannel: "email", preferredStaffId: "none",
    }).success).toBe(true);
    expect(customerUpdateSchema.safeParse({
      customerId: "not-a-uuid", displayName: "Priya Shah", email: "", phone: "", status: "deleted",
      preferredContactChannel: "fax", preferredStaffId: "none",
    }).success).toBe(false);
  });

  it("validates scoped notes, consent events, and bounded search", () => {
    const customerId = "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca";
    expect(customerNoteSchema.safeParse({ customerId, noteType: "preference", content: "Prefers a quieter appointment." }).success).toBe(true);
    expect(customerNoteSchema.safeParse({ customerId, noteType: "medical", content: "Details" }).success).toBe(false);
    expect(customerConsentSchema.safeParse({ customerId, channel: "whatsapp", purpose: "marketing", status: "revoked", evidenceReference: "Front desk request" }).success).toBe(true);
    expect(customerConsentSchema.safeParse({ customerId, channel: "sms", purpose: "marketing", status: "granted", evidenceReference: "" }).success).toBe(false);
    expect(customerSearchSchema.safeParse({ query: "  Priya ", status: "active" }).success).toBe(true);
    expect(customerSearchSchema.safeParse({ query: "x".repeat(121), status: "all" }).success).toBe(false);
  });
});

