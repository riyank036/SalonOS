import type { Role } from "../infrastructure/database.types";

export type Capability =
  | "organization.read" | "organization.manage" | "branch.read" | "branch.manage" | "branch.hours.manage"
  | "onboarding.manage" | "category.read" | "category.manage" | "membership.read" | "membership.manage"
  | "service.read" | "service.manage" | "branch.service.manage" | "service.staff.assign" | "staff.profile.manage"
  | "staff.read" | "staff.manage" | "staff.assign" | "staff.schedule.manage" | "staff.leave.manage" | "staff.self.read"
  | "customer.read" | "customer.manage" | "customer.note.manage" | "customer.consent.manage"
  | "appointment.read" | "appointment.manage" | "appointment.service.manage"
  | "customer.portal.read";

export const roleCapabilities: Record<Role, readonly Capability[]> = {
  organization_owner: ["organization.read", "organization.manage", "branch.read", "branch.manage", "onboarding.manage", "category.read", "category.manage", "membership.read", "membership.manage", "service.read", "service.manage", "branch.service.manage", "service.staff.assign", "staff.profile.manage", "staff.read", "staff.manage", "staff.assign", "staff.schedule.manage", "staff.leave.manage", "customer.read", "customer.manage", "customer.note.manage", "customer.consent.manage", "appointment.read", "appointment.manage", "appointment.service.manage"],
  organization_admin: ["organization.read", "branch.read", "branch.manage", "category.read", "category.manage", "membership.read", "membership.manage", "service.read", "service.manage", "branch.service.manage", "service.staff.assign", "staff.profile.manage", "staff.read", "staff.manage", "staff.assign", "staff.schedule.manage", "staff.leave.manage", "customer.read", "customer.manage", "customer.note.manage", "customer.consent.manage", "appointment.read", "appointment.manage", "appointment.service.manage"],
  branch_manager: ["branch.read", "branch.hours.manage", "service.read", "branch.service.manage", "service.staff.assign", "staff.read", "staff.schedule.manage", "staff.leave.manage", "customer.read", "customer.manage", "customer.note.manage", "customer.consent.manage", "appointment.read", "appointment.manage", "appointment.service.manage"],
  receptionist: ["branch.read", "service.read", "customer.read", "customer.manage", "customer.note.manage", "customer.consent.manage", "appointment.read", "appointment.manage"],
  stylist_therapist: ["branch.read", "service.read", "staff.self.read", "appointment.read", "appointment.service.manage"],
  inventory_manager: ["branch.read", "service.read"],
  customer: ["customer.portal.read"],
};

export function hasCapability(role: Role, capability: Capability) {
  return roleCapabilities[role].includes(capability);
}
