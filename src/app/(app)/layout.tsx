import { AppShell } from "@/components/shell/app-shell";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/shared/errors";
import { resolveTenantContext } from "@/modules/identity-access/application/tenant-context";

export const dynamic = "force-dynamic";

export default async function ApplicationLayout({ children }: { children: React.ReactNode }) {
  let context;
  try {
    context = await resolveTenantContext();
  } catch (error) {
    if (error instanceof AppError && error.code === "unauthenticated") redirect("/auth/sign-in");
    if (error instanceof AppError && error.code === "not_found") redirect("/onboarding");
    throw error;
  }
  if (context.role === "customer") notFound();
  return <AppShell context={context}>{children}</AppShell>;
}
