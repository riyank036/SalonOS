import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { resolveTenantContext } from "@/modules/identity-access/application/tenant-context";
import type { Json } from "@/modules/identity-access/infrastructure/database.types";
import { getStaffAccess } from "./staff.actions";

export type StaffBreak = { starts_at: string; ends_at: string };
export type StaffScheduleDay = {
  day_of_week: number;
  is_day_off: boolean;
  opens_at: string | null;
  closes_at: string | null;
  breaks: StaffBreak[];
};

export type StaffException = {
  id: string;
  exceptionType: string;
  startsAt: string;
  endsAt: string;
  status: string;
  isAllDay: boolean;
  reason: string;
};

export type StaffMember = {
  id: string;
  displayName: string;
  jobTitle: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  activeBranchIds: string[];
  assignedToActiveBranch: boolean;
  scheduleConfigured: boolean;
  schedule: StaffScheduleDay[];
  exceptions: StaffException[];
};

export type StaffWorkspaceData = {
  organizationName: string;
  branchName: string;
  timeZone: string;
  canManageProfiles: boolean;
  canManageAssignments: boolean;
  canManageSchedule: boolean;
  canManageLeave: boolean;
  canViewOwnSchedule: boolean;
  branchClosedDays: number[];
  branches: { id: string; name: string }[];
  staff: StaffMember[];
};

function branchLocalDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function timeOnly(value: string | null) {
  return value?.slice(0, 5) ?? null;
}

function parseBreaks(value: Json): StaffBreak[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const start = entry.starts_at;
    const end = entry.ends_at;
    if (typeof start !== "string" || typeof end !== "string") return [];
    return [{ starts_at: start.slice(0, 5), ends_at: end.slice(0, 5) }];
  });
}

export async function getStaffWorkspace(): Promise<StaffWorkspaceData> {
  const { context, canManage, canReadTeam, canReadSelf } = await getStaffAccess();
  const supabase = await createSupabaseServerClient();
  const allowedBranchIds = context.branches.map((branch) => branch.id);
  const [organizationResult, branchResult, profileResult, assignmentResult, branchHoursResult] = await Promise.all([
    supabase.from("organizations").select("display_name").eq("id", context.organizationId).maybeSingle(),
    supabase.from("branches").select("time_zone").eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle(),
    (() => {
      let query = supabase.from("staff_profiles")
        .select("id, display_name, job_title, email, phone, status")
        .eq("organization_id", context.organizationId)
        .order("display_name");
      if (canReadSelf && !canReadTeam && !canManage) query = query.eq("user_profile_id", context.profileId);
      return query;
    })(),
    supabase.from("staff_branch_assignments").select("staff_id, branch_id, active_from, active_until")
      .eq("organization_id", context.organizationId).in("branch_id", allowedBranchIds),
    supabase.from("branch_business_hours").select("day_of_week, opens_at, closes_at, is_closed")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId),
  ]);

  if (organizationResult.error || !organizationResult.data || branchResult.error || !branchResult.data
    || profileResult.error || assignmentResult.error || branchHoursResult.error) {
    throw new AppError("internal_error", "We could not load the staff workspace.", 500);
  }
  const profiles = profileResult.data ?? [];
  const staffIds = profiles.map((profile) => profile.id);
  const [scheduleResult, exceptionResult] = staffIds.length
    ? await Promise.all([
      supabase.from("staff_schedule_rules").select("staff_id, day_of_week, is_day_off, opens_at, closes_at, breaks")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).in("staff_id", staffIds),
      supabase.from("staff_schedule_exceptions").select("id, staff_id, exception_type, is_all_day, starts_at, ends_at, status, reason")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("status", "active")
        .in("staff_id", staffIds).order("starts_at"),
    ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (scheduleResult.error || exceptionResult.error) {
    throw new AppError("internal_error", "We could not load staff schedules.", 500);
  }

  const localDate = branchLocalDate(branchResult.data.time_zone);
  const assignmentsByStaff = new Map<string, string[]>();
  for (const assignment of assignmentResult.data ?? []) {
    if (assignment.active_from <= localDate && (!assignment.active_until || assignment.active_until >= localDate)) {
      const assigned = assignmentsByStaff.get(assignment.staff_id) ?? [];
      assigned.push(assignment.branch_id);
      assignmentsByStaff.set(assignment.staff_id, assigned);
    }
  }
  const hoursByDay = new Map((branchHoursResult.data ?? []).map((hours) => [hours.day_of_week, hours]));
  const scheduleByStaff = new Map<string, Map<number, StaffScheduleDay>>();
  for (const rule of scheduleResult.data ?? []) {
    const staffRules = scheduleByStaff.get(rule.staff_id) ?? new Map<number, StaffScheduleDay>();
    staffRules.set(rule.day_of_week, {
      day_of_week: rule.day_of_week,
      is_day_off: rule.is_day_off,
      opens_at: timeOnly(rule.opens_at),
      closes_at: timeOnly(rule.closes_at),
      breaks: parseBreaks(rule.breaks),
    });
    scheduleByStaff.set(rule.staff_id, staffRules);
  }
  const exceptionsByStaff = new Map<string, StaffException[]>();
  for (const exception of exceptionResult.data ?? []) {
    const entries = exceptionsByStaff.get(exception.staff_id) ?? [];
    entries.push({
      id: exception.id,
      exceptionType: exception.exception_type,
      startsAt: exception.starts_at,
      endsAt: exception.ends_at,
      status: exception.status,
      isAllDay: exception.is_all_day,
      reason: exception.reason,
    });
    exceptionsByStaff.set(exception.staff_id, entries);
  }

  const currentBranchStaffIds = new Set(
    (assignmentResult.data ?? [])
      .filter((assignment) => assignment.branch_id === context.branchId
        && assignment.active_from <= localDate && (!assignment.active_until || assignment.active_until >= localDate))
      .map((assignment) => assignment.staff_id),
  );
  const staff = profiles.map((profile): StaffMember => {
    const rules = scheduleByStaff.get(profile.id) ?? new Map<number, StaffScheduleDay>();
    const schedule = Array.from({ length: 7 }, (_, day) => {
      const saved = rules.get(day);
      if (saved) return saved;
      const branchHours = hoursByDay.get(day);
      return {
        day_of_week: day,
        is_day_off: branchHours?.is_closed ?? true,
        opens_at: timeOnly(branchHours?.opens_at ?? null),
        closes_at: timeOnly(branchHours?.closes_at ?? null),
        breaks: [],
      };
    });
    return {
      id: profile.id,
      displayName: profile.display_name,
      jobTitle: profile.job_title,
      email: profile.email,
      phone: profile.phone,
      status: profile.status,
      activeBranchIds: assignmentsByStaff.get(profile.id) ?? [],
      assignedToActiveBranch: currentBranchStaffIds.has(profile.id),
      scheduleConfigured: rules.size === 7,
      schedule,
      exceptions: exceptionsByStaff.get(profile.id) ?? [],
    };
  });

  return {
    organizationName: organizationResult.data.display_name,
    branchName: context.branchName,
    timeZone: branchResult.data.time_zone,
    canManageProfiles: canManage,
    canManageAssignments: hasCapability(context.role, "staff.assign"),
    canManageSchedule: hasCapability(context.role, "staff.schedule.manage"),
    canManageLeave: hasCapability(context.role, "staff.leave.manage"),
    canViewOwnSchedule: canReadSelf && !canReadTeam && !canManage,
    branchClosedDays: (branchHoursResult.data ?? []).filter((hours) => hours.is_closed).map((hours) => hours.day_of_week),
    branches: context.branches,
    staff,
  };
}

export function getStaffWorkspaceContext() {
  return resolveTenantContext();
}
