import { describe, expect, it } from "vitest";
import { businessHoursSchema, branchSchema, categoriesSchema } from "@/modules/organization/validation/onboarding.schemas";

describe("onboarding input schemas", () => {
  it("accepts an IANA time zone and normalizes the branch code", () => {
    const result = branchSchema.safeParse({ organizationId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca", name: "Indiranagar", code: " main ", timeZone: "Asia/Kolkata" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.code).toBe("MAIN");
  });

  it("requires exactly one valid record per weekday", () => {
    const days = Array.from({ length: 7 }, (_, day) => ({ day, closed: day === 0, opensAt: day === 0 ? null : "09:00", closesAt: day === 0 ? null : "20:00" }));
    expect(businessHoursSchema.safeParse({ organizationId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca", branchId: "f50ef21d-2f81-457f-88b6-80bd12da6b2c", days }).success).toBe(true);
    expect(businessHoursSchema.safeParse({ organizationId: "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca", branchId: "f50ef21d-2f81-457f-88b6-80bd12da6b2c", days: days.slice(1) }).success).toBe(false);
  });

  it("rejects case-insensitive duplicate categories", () => {
    const organizationId = "49c3a83e-e7cf-48b9-9468-5ef9cdb7c0ca";
    expect(categoriesSchema.safeParse({ organizationId, categories: ["Hair", "hair"] }).success).toBe(false);
  });
});
