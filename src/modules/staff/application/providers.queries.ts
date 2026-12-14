import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";

export type ServiceProviderOption = { id: string; displayName: string };

function branchLocalDate(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function listServiceProvidersForBranch(): Promise<ServiceProviderOption[]> {
  const context = await requireCapability("service.staff.assign");
  const supabase = await createSupabaseServerClient();
  const { data: branch, error: branchError } = await supabase.from("branches")
    .select("time_zone").eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle();
  if (branchError || !branch) throw new AppError("internal_error", "We could not load branch staff.", 500);
  const localDate = branchLocalDate(branch.time_zone);
  const { data: assignments, error: assignmentError } = await supabase.from("staff_branch_assignments")
    .select("staff_id").eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
    .lte("active_from", localDate).or(`active_until.is.null,active_until.gte.${localDate}`);
  if (assignmentError) throw new AppError("internal_error", "We could not load branch staff.", 500);
  const staffIds = [...new Set((assignments ?? []).map((assignment) => assignment.staff_id))];
  if (staffIds.length === 0) return [];
  const { data: profiles, error: profileError } = await supabase.from("staff_profiles")
    .select("id, display_name").eq("organization_id", context.organizationId).eq("status", "active").in("id", staffIds)
    .order("display_name");
  if (profileError) throw new AppError("internal_error", "We could not load branch staff.", 500);
  return (profiles ?? []).map((profile) => ({ id: profile.id, displayName: profile.display_name }));
}
