import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  getValidatedPublicEnv,
  getValidatedServerEnv,
  inspectEnvironmentStatus,
} from "@/config/env";

/**
 * Creates a request-scoped Supabase Server Client using `@supabase/ssr`
 * for Next.js App Router Server Components, Server Actions, and Route Handlers.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const env = getValidatedPublicEnv();
  const cookieStore = await cookies();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options: CookieOptions;
          }>
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // `setAll` may be called inside a Server Component where mutating
            // cookies is disallowed. Middleware handles session refresh.
          }
        },
      },
    }
  );
}

/**
 * Non-throwing server client creator that returns `null` when `.env.local`
 * does not yet have valid Supabase credentials.
 */
export async function tryCreateSupabaseServerClient(): Promise<SupabaseClient | null> {
  const status = inspectEnvironmentStatus();
  if (!status.isPublicEnvValid) {
    return null;
  }
  return createSupabaseServerClient();
}

/**
 * Server-only privileged client using `SUPABASE_SERVICE_ROLE_KEY`.
 * Protected by `import "server-only"` so it can never be bundled for the browser.
 * Use strictly for verified administrative tasks where RLS bypass is explicitly required.
 */
export function createSupabaseServiceRoleClient(): SupabaseClient {
  const publicEnv = getValidatedPublicEnv();
  const serverEnv = getValidatedServerEnv();

  if (!serverEnv.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "[ERP Security Error] SUPABASE_SERVICE_ROLE_KEY is not configured in server environment."
    );
  }

  return createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );
}
