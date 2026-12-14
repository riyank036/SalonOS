import { NextResponse } from "next/server";
import { resolveTenantContext } from "@/modules/identity-access/application/tenant-context";
import { AppError } from "@/shared/errors";
import { logEvent } from "@/shared/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await resolveTenantContext();
    return NextResponse.json({
      data: {
        userId: context.userId,
        organization: { id: context.organizationId, name: context.organizationName },
        branch: { id: context.branchId, name: context.branchName },
        role: context.role,
        allowedBranches: context.branches,
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const requestId = crypto.randomUUID();
    if (error instanceof AppError) {
      return NextResponse.json({ error: { code: error.code, message: error.message, requestId } }, {
        status: error.status,
        headers: { "Cache-Control": "private, no-store", "X-Correlation-ID": requestId },
      });
    }
    logEvent("error", "api.tenant_context_failed", { requestId, errorCode: "internal_error" });
    return NextResponse.json({ error: { code: "internal_error", message: "We could not load your workspace.", requestId } }, {
      status: 500,
      headers: { "Cache-Control": "private, no-store", "X-Correlation-ID": requestId },
    });
  }
}
