"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getValidatedPublicEnv, inspectEnvironmentStatus } from "@/config/env";

let browserClientInstance: SupabaseClient | null = null;

/**
 * Returns a singleton Supabase browser client configured via `@supabase/ssr`.
 * Throws a descriptive validation error if public Supabase credentials are missing.
 */
export function createSupabaseBrowserClient(): SupabaseClient {
  if (browserClientInstance) {
    return browserClientInstance;
  }

  const env = getValidatedPublicEnv();
  browserClientInstance = createBrowserClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  return browserClientInstance;
}

/**
 * Safe variant that returns `null` instead of throwing when Supabase credentials
 * have not yet been configured in `.env.local`.
 */
export function tryCreateSupabaseBrowserClient(): SupabaseClient | null {
  const status = inspectEnvironmentStatus();
  if (!status.isPublicEnvValid) {
    return null;
  }
  return createSupabaseBrowserClient();
}
