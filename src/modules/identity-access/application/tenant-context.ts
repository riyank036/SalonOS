import { cookies } from "next/headers";
import { z } from "zod";
import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Role } from "../infrastructure/database.types";

const organizationCookie = "salonos_organization";
const branchCookie = "salonos_branch";
const uuidSchema = z.uuid();

export type TenantContext = {
  userId: string;
  profileId: string;
  displayName: string;
  organizationId: string;
  organizationName: string;
  organizationStatus: string;
  membershipId: string;
  role: Role;
  branches: { id: string; name: string }[];
  branchId: string;
  branchName: string;
  organizations: { id: string; name: string }[];
};

export async function getCurrentUserId() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || typeof data?.claims?.sub !== "string") return null;
  return data.claims.sub;
}

export async function requireOnboardingOwner(organizationId: string) {
  const parsedId = uuidSchema.safeParse(organizationId);
  if (!parsedId.success) throw new AppError("validation_error", "Choose a valid organization.", 400);
  const supabase = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") throw new AppError("unauthenticated", "Sign in to continue.", 401);
  const { data: membership, error } = await supabase.from("organization_memberships")
    .select("id, organization_id, role").eq("organization_id", parsedId.data)
    .eq("role", "organization_owner").eq("status", "active").maybeSingle();
  if (error || !membership) throw new AppError("forbidden", "You cannot continue this organization setup.", 403);
  const { data: onboarding, error: onboardingError } = await supabase.from("organization_onboarding")
    .select("organization_id, branch_id, current_step, status").eq("organization_id", parsedId.data)
    .eq("created_by", userId).eq("status", "in_progress").maybeSingle();
  if (onboardingError || !onboarding) throw new AppError("forbidden", "This organization setup is unavailable.", 403);
  return { supabase, userId, organizationId: parsedId.data, membership, onboarding };
}

export async function resolveTenantContext(): Promise<TenantContext> {
  const supabase = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (claimsError || typeof userId !== "string") throw new AppError("unauthenticated", "Sign in to continue.", 401);

  const [{ data: profile, error: profileError }, { data: memberships, error: membershipsError }] = await Promise.all([
    supabase.from("user_profiles").select("id, display_name").eq("auth_user_id", userId).maybeSingle(),
    supabase.from("organization_memberships").select("id, organization_id, role").eq("status", "active"),
  ]);
  if (profileError || membershipsError) throw new AppError("internal_error", "We could not load your workspace.", 500);
  if (!profile || !memberships?.length) throw new AppError("not_found", "No organization is available for this account.", 404);

  const { data: organizations, error: organizationsError } = await supabase.from("organizations")
    .select("id, display_name, status").in("id", memberships.map((item) => item.organization_id)).eq("status", "active").order("display_name");
  if (organizationsError || !organizations?.length) throw new AppError("not_found", "No active organization is available.", 404);

  const cookieStore = await cookies();
  const requestedOrg = uuidSchema.safeParse(cookieStore.get(organizationCookie)?.value);
  const activeOrganization = organizations.find((item) => requestedOrg.success && item.id === requestedOrg.data) ?? organizations[0];
  const membership = memberships.find((item) => item.organization_id === activeOrganization.id);
  if (!membership) throw new AppError("forbidden", "You do not have access to this organization.", 403);

  const { data: branches, error: branchesError } = await supabase.from("branches")
    .select("id, name").eq("organization_id", activeOrganization.id).eq("status", "active").order("name");
  if (branchesError || !branches?.length) throw new AppError("forbidden", "No active branch is available in this organization.", 403);
  const requestedBranch = uuidSchema.safeParse(cookieStore.get(branchCookie)?.value);
  const branch = branches.find((item) => requestedBranch.success && item.id === requestedBranch.data) ?? branches[0];

  return {
    userId,
    profileId: profile.id,
    displayName: profile.display_name,
    organizationId: activeOrganization.id,
    organizationName: activeOrganization.display_name,
    organizationStatus: activeOrganization.status,
    membershipId: membership.id,
    role: membership.role,
    branches,
    branchId: branch.id,
    branchName: branch.name,
    organizations: organizations.map(({ id, display_name }) => ({ id, name: display_name })),
  };
}

export async function requireCapability(capability: string) {
  const context = await resolveTenantContext();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("role_capabilities").select("capability")
    .eq("role", context.role).eq("capability", capability).maybeSingle();
  if (error || !data) throw new AppError("forbidden", "You do not have permission to perform this action.", 403);
  return context;
}

export const tenantContextCookies = { organizationCookie, branchCookie };
