import { describe, expect, it } from "vitest";
import { hasCapability, roleCapabilities } from "@/modules/identity-access/domain/permissions";

describe("role capability templates", () => {
  it("limits organization configuration to owner and admin roles", () => {
    expect(hasCapability("organization_owner", "organization.manage")).toBe(true);
    expect(hasCapability("organization_admin", "organization.manage")).toBe(false);
    expect(hasCapability("branch_manager", "organization.manage")).toBe(false);
    expect(hasCapability("receptionist", "category.manage")).toBe(false);
  });

  it("gives branch managers only branch-local setup access", () => {
    expect(roleCapabilities.branch_manager).toEqual([
      "branch.read", "branch.hours.manage", "service.read", "branch.service.manage", "service.staff.assign",
      "staff.read", "staff.schedule.manage", "staff.leave.manage", "customer.read", "customer.manage",
      "customer.note.manage", "customer.consent.manage", "appointment.read", "appointment.manage", "appointment.service.manage",
    ]);
    expect(hasCapability("branch_manager", "branch.hours.manage")).toBe(true);
    expect(hasCapability("branch_manager", "membership.manage")).toBe(false);
    expect(hasCapability("branch_manager", "service.manage")).toBe(false);
    expect(hasCapability("branch_manager", "branch.service.manage")).toBe(true);
    expect(hasCapability("branch_manager", "staff.schedule.manage")).toBe(true);
    expect(hasCapability("branch_manager", "staff.manage")).toBe(false);
    expect(hasCapability("branch_manager", "customer.manage")).toBe(true);
    expect(hasCapability("receptionist", "customer.note.manage")).toBe(true);
    expect(hasCapability("stylist_therapist", "customer.read")).toBe(false);
    expect(hasCapability("receptionist", "appointment.manage")).toBe(true);
    expect(hasCapability("stylist_therapist", "appointment.service.manage")).toBe(true);
    expect(hasCapability("stylist_therapist", "appointment.manage")).toBe(false);
    expect(hasCapability("inventory_manager", "appointment.read")).toBe(false);
  });

  it("keeps service definition and provider creation organization-wide", () => {
    expect(hasCapability("organization_owner", "service.manage")).toBe(true);
    expect(hasCapability("organization_admin", "staff.profile.manage")).toBe(true);
    expect(hasCapability("branch_manager", "staff.profile.manage")).toBe(false);
    expect(hasCapability("receptionist", "service.read")).toBe(true);
    expect(hasCapability("receptionist", "service.manage")).toBe(false);
    expect(hasCapability("stylist_therapist", "staff.self.read")).toBe(true);
    expect(hasCapability("stylist_therapist", "staff.manage")).toBe(false);
  });

  it("does not grant customer portal roles access to the staff workspace", () => {
    expect(roleCapabilities.customer).toEqual(["customer.portal.read"]);
    expect(hasCapability("customer", "branch.read")).toBe(false);
  });
});
