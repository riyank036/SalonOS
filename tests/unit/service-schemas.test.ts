import { describe, expect, it } from "vitest";
import {
  branchServiceUpdateSchema,
  serviceCreateSchema,
  serviceStaffAssignmentSchema,
} from "@/modules/catalog/validation/service.schemas";

const baseService = {
  categoryId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca",
  name: "Signature cut",
  description: "",
  durationMinutes: "45",
  priceAmount: "1234.5000",
  bufferMinutes: "10",
  status: "active",
};

describe("service input schemas", () => {
  it("keeps prices as decimal strings and accepts four fractional digits", () => {
    const result = serviceCreateSchema.safeParse(baseService);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.priceAmount).toBe("1234.5000");
  });

  it.each(["-1", "01.00", "12.12345", "1000000000000000", "1e3", "NaN"])(
    "rejects unsafe or invalid price format %s",
    (priceAmount) => expect(serviceCreateSchema.safeParse({ ...baseService, priceAmount }).success).toBe(false),
  );

  it("enforces duration and buffer bounds", () => {
    expect(serviceCreateSchema.safeParse({ ...baseService, durationMinutes: "1", bufferMinutes: "0" }).success).toBe(true);
    expect(serviceCreateSchema.safeParse({ ...baseService, durationMinutes: "0" }).success).toBe(false);
    expect(serviceCreateSchema.safeParse({ ...baseService, durationMinutes: "1441" }).success).toBe(false);
    expect(serviceCreateSchema.safeParse({ ...baseService, bufferMinutes: "241" }).success).toBe(false);
    expect(serviceCreateSchema.safeParse({ ...baseService, durationMinutes: "45.5" }).success).toBe(false);
  });

  it("allows blank branch overrides and rejects negative values", () => {
    const values = { serviceId: baseService.categoryId, isEnabled: "true", priceOverrideAmount: "", durationOverrideMinutes: "" };
    expect(branchServiceUpdateSchema.safeParse(values).success).toBe(true);
    expect(branchServiceUpdateSchema.safeParse({ ...values, priceOverrideAmount: "-0.01" }).success).toBe(false);
    expect(branchServiceUpdateSchema.safeParse({ ...values, durationOverrideMinutes: "1441" }).success).toBe(false);
  });

  it("rejects duplicate or malformed staff assignments", () => {
    const firstStaff = "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca";
    const secondStaff = "f50ef21d-2f81-457f-88b6-80bd12da6b2c";
    expect(serviceStaffAssignmentSchema.safeParse({ serviceId: firstStaff, staffIds: [firstStaff, secondStaff] }).success).toBe(true);
    expect(serviceStaffAssignmentSchema.safeParse({ serviceId: firstStaff, staffIds: [firstStaff, firstStaff] }).success).toBe(false);
    expect(serviceStaffAssignmentSchema.safeParse({ serviceId: firstStaff, staffIds: ["not-a-uuid"] }).success).toBe(false);
  });
});
