import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { AppError } from "@/shared/errors";
import { listServiceProvidersForBranch } from "@/modules/staff/application/providers.queries";

export type ServiceCatalogData = {
  organizationName: string;
  branchName: string;
  currency: string;
  canManageServices: boolean;
  canManageBranchServices: boolean;
  canAssignStaff: boolean;
  canAddProviders: boolean;
  categories: Array<{ id: string; name: string; status: string }>;
  providers: Array<{ id: string; displayName: string }>;
  services: Array<{
    id: string;
    categoryId: string;
    categoryName: string;
    name: string;
    description: string;
    durationMinutes: number;
    priceAmount: string;
    currency: string;
    bufferMinutes: number;
    status: string;
    branchEnabled: boolean;
    priceOverrideAmount: string | null;
    durationOverrideMinutes: number | null;
    assignedStaffIds: string[];
  }>;
};

export async function getServiceCatalog(): Promise<ServiceCatalogData> {
  const context = await requireCapability("service.read");
  const supabase = await createSupabaseServerClient();
  const canManageServices = hasCapability(context.role, "service.manage");
  const canManageBranchServices = hasCapability(context.role, "branch.service.manage");
  const canAssignStaff = hasCapability(context.role, "service.staff.assign");

  const [organizationResult, categoryResult, serviceResult, branchServiceResult, eligibilityResult, providerResult] = await Promise.all([
    supabase.from("organizations").select("display_name, default_currency").eq("id", context.organizationId).maybeSingle(),
    supabase.from("service_categories").select("id, name, status").eq("organization_id", context.organizationId).order("name"),
    supabase.from("services").select("id, category_id, name, description, default_duration_minutes, default_price_amount::text, currency, buffer_minutes, status")
      .eq("organization_id", context.organizationId).order("name"),
    supabase.from("branch_services").select("service_id, is_enabled, price_override_amount::text, duration_override_minutes")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId),
    canAssignStaff
      ? supabase.from("staff_service_eligibility").select("service_id, staff_id")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
    canAssignStaff ? listServiceProvidersForBranch() : Promise.resolve([]),
  ]);

  if (organizationResult.error || !organizationResult.data || categoryResult.error || serviceResult.error || branchServiceResult.error || eligibilityResult.error) {
    throw new AppError("internal_error", "We could not load the service catalogue.", 500);
  }
  const categories = categoryResult.data ?? [];
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const branchServices = new Map((branchServiceResult.data ?? []).map((item) => [item.service_id, item]));
  const assignedStaff = new Map<string, string[]>();
  for (const eligibility of eligibilityResult.data ?? []) {
    const assigned = assignedStaff.get(eligibility.service_id) ?? [];
    assigned.push(eligibility.staff_id);
    assignedStaff.set(eligibility.service_id, assigned);
  }

  return {
    organizationName: organizationResult.data.display_name,
    branchName: context.branchName,
    currency: organizationResult.data.default_currency,
    canManageServices,
    canManageBranchServices,
    canAssignStaff,
    canAddProviders: hasCapability(context.role, "staff.profile.manage"),
    categories: categories.map((category) => ({ id: category.id, name: category.name, status: category.status })),
    providers: providerResult,
    services: (serviceResult.data ?? []).map((service) => {
      const branchService = branchServices.get(service.id);
      return {
        id: service.id,
        categoryId: service.category_id,
        categoryName: categoryNames.get(service.category_id) ?? "Archived category",
        name: service.name,
        description: service.description,
        durationMinutes: service.default_duration_minutes,
        priceAmount: service.default_price_amount,
        currency: service.currency.trim(),
        bufferMinutes: service.buffer_minutes,
        status: service.status,
        branchEnabled: branchService?.is_enabled ?? false,
        priceOverrideAmount: branchService?.price_override_amount ?? null,
        durationOverrideMinutes: branchService?.duration_override_minutes ?? null,
        assignedStaffIds: assignedStaff.get(service.id) ?? [],
      };
    }),
  };
}
