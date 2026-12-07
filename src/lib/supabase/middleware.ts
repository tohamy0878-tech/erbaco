import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { inspectEnvironmentStatus } from "@/config/env";

/**
 * Refreshes the user's Supabase Auth session cookie on incoming requests.
 * Gracefully degrades if Supabase environment variables are not yet configured,
 * allowing the Phase 1 setup & diagnostic shell to render without crashing.
 */
export async function updateSupabaseSession(
  request: NextRequest
): Promise<NextResponse> {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const envStatus = inspectEnvironmentStatus();
  if (!envStatus.isPublicEnvValid) {
    return supabaseResponse;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: Array<{
          name: string;
          value: string;
          options: CookieOptions;
        }>
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh session token if needed; errors are caught so unconfigured projects do not crash
  try {
    await supabase.auth.getUser();
  } catch {
    // Ignore transient network errors when offline or unconfigured
  }

  return supabaseResponse;
}
