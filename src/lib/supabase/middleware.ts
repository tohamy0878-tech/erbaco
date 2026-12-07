import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { inspectEnvironmentStatus } from "@/config/env";

const PUBLIC_AUTH_PATHS = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
];

function isPublicAuthPath(pathname: string): boolean {
  return (
    PUBLIC_AUTH_PATHS.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`)
    ) || pathname.startsWith("/api/")
  );
}

/**
 * Refreshes the user's Supabase Auth session cookie and enforces strict
 * login-first access (no Guest Mode / Public Preview).
 */
export async function updateSupabaseSession(
  request: NextRequest
): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const isPublic = isPublicAuthPath(pathname);

  let supabaseResponse = NextResponse.next({
    request,
  });

  const envStatus = inspectEnvironmentStatus();
  if (!envStatus.isPublicEnvValid) {
    if (!isPublic) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return NextResponse.redirect(loginUrl);
    }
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

  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  // Unauthenticated visitor trying to open any ERP route -> redirect straight to /login
  if (!user && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    const redirectResponse = NextResponse.redirect(loginUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  // Already authenticated user opening /login -> redirect straight to dashboard /
  if (user && pathname === "/login") {
    const nextParam = request.nextUrl.searchParams.get("next");
    const safeNext =
      nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
        ? nextParam
        : "/";
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = safeNext.split("?")[0] || "/";
    homeUrl.search = safeNext.includes("?")
      ? `?${safeNext.split("?").slice(1).join("?")}`
      : "";
    const redirectResponse = NextResponse.redirect(homeUrl);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
