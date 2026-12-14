"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/shared/action-state";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { serviceProviderSchema } from "../validation/provider.schemas";

export async function createServiceProviderAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = serviceProviderSchema.safeParse({ displayName: formData.get("displayName") });
  if (!parsed.success) return { message: "Check the highlighted details and try again.", errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  try {
    const context = await requireCapability("staff.profile.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("create_staff_provider_for_branch", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_display_name: parsed.data.displayName,
    });
    if (error) throw error;
  } catch (error) {
    if (error instanceof AppError) return { message: error.message };
    const errorCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : "unknown";
    logEvent("error", "staff.service_provider_create_failed", { errorCode });
    return { message: "We could not add this provider. Check your access and try again." };
  }
  revalidatePath("/services");
  return { success: true, message: "Provider added to this branch." };
}
