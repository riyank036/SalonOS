import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAppBaseUrl } from "@/shared/env";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const requestedPath = url.searchParams.get("next") ?? "/onboarding";
  const nextPath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !requestedPath.includes("\\") ? requestedPath : "/onboarding";
  if (!code) return NextResponse.redirect(new URL("/auth/sign-in?error=confirmation", getAppBaseUrl()));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/auth/sign-in?error=confirmation", getAppBaseUrl()));
  return NextResponse.redirect(new URL(nextPath, getAppBaseUrl()));
}
