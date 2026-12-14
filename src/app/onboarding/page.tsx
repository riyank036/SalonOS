import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUserId } from "@/modules/identity-access/application/tenant-context";
import { OnboardingWizard } from "@/modules/organization/presentation/onboarding-wizard";
import { AppError } from "@/shared/errors";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const userId = await getCurrentUserId();
  if (!userId) redirect("/auth/sign-in");
  const supabase = await createSupabaseServerClient();

  const { data: setup, error: setupError } = await supabase.from("organization_onboarding")
    .select("organization_id, branch_id, current_step, status").eq("created_by", userId).eq("status", "in_progress").maybeSingle();
  if (setupError) throw new AppError("internal_error", "We could not load your setup progress.", 500);
  if (!setup) {
    const { data: activeMemberships, error: membershipError } = await supabase.from("organization_memberships")
      .select("organization_id").eq("status", "active");
    if (membershipError) throw new AppError("internal_error", "We could not load your account.", 500);
    const organizationIds = activeMemberships?.map((membership) => membership.organization_id) ?? [];
    if (organizationIds.length) {
      const { data: activeOrganization, error: organizationError } = await supabase.from("organizations")
        .select("id").in("id", organizationIds).eq("status", "active").limit(1).maybeSingle();
      if (organizationError) throw new AppError("internal_error", "We could not load your account.", 500);
      if (activeOrganization) redirect("/dashboard");
    }
    return <OnboardingWizard data={{ step: 1, organizationId: null, organizationName: "", legalName: "", ownerName: "", branch: null, hours: [], categories: [] }}/>;
  }

  const [{ data: organization, error: organizationError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from("organizations").select("id, display_name, legal_name").eq("id", setup.organization_id).maybeSingle(),
    supabase.from("user_profiles").select("display_name").eq("auth_user_id", userId).maybeSingle(),
  ]);
  if (organizationError || !organization || profileError) throw new AppError("internal_error", "We could not load your organization setup.", 500);

  let branch = null;
  let hours: { day_of_week: number; opens_at: string | null; closes_at: string | null; is_closed: boolean }[] = [];
  if (setup.branch_id) {
    const [{ data: savedBranch, error: branchError }, { data: savedHours, error: hoursError }] = await Promise.all([
      supabase.from("branches").select("id, name, code, time_zone, address_line_1, address_line_2, city, state, postal_code, phone")
        .eq("id", setup.branch_id).eq("organization_id", setup.organization_id).maybeSingle(),
      supabase.from("branch_business_hours").select("day_of_week, opens_at, closes_at, is_closed")
        .eq("organization_id", setup.organization_id).eq("branch_id", setup.branch_id).order("day_of_week"),
    ]);
    if (branchError || hoursError) throw new AppError("internal_error", "We could not load your branch setup.", 500);
    branch = savedBranch;
    hours = savedHours ?? [];
  }
  const { data: categories, error: categoryError } = await supabase.from("service_categories")
    .select("name").eq("organization_id", setup.organization_id).eq("status", "active").order("name");
  if (categoryError) throw new AppError("internal_error", "We could not load your service categories.", 500);

  return <OnboardingWizard data={{
    step: setup.current_step,
    organizationId: setup.organization_id,
    organizationName: organization.display_name,
    legalName: organization.legal_name ?? "",
    ownerName: profile?.display_name ?? "",
    branch,
    hours,
    categories: categories?.map((category) => category.name) ?? [],
  }}/>;
}
