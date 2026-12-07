import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { inspectEnvironmentStatus } from "@/config/env";
import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import type { Company, CompanyMembership } from "@/types/erp";

export const ACTIVE_COMPANY_COOKIE_NAME = "ERP_ACTIVE_COMPANY_ID";

export type SchemaReadinessState =
  | "env_unconfigured"
  | "unauthenticated"
  | "auth_only_tables_missing"
  | "ready";

export interface ErpAuthSessionContext {
  isConfigured: boolean;
  isAuthenticated: boolean;
  areCoreTablesPresent: boolean;
  currenciesCount: number;
  schemaReadiness: SchemaReadinessState;
  user: Pick<User, "id" | "email" | "created_at" | "last_sign_in_at"> | null;
  memberships: CompanyMembership[];
  activeCompanyId: string | null;
  activeCompany: Company | null;
  activeMembership: CompanyMembership | null;
  diagnosticMessage?: string;
}

/**
 * Resolves the current user's authentication state, active company cookie,
 * and multi-company memberships on the server.
 */
export const getErpAuthSessionContext = cache(
  async (): Promise<ErpAuthSessionContext> => {
  const envStatus = inspectEnvironmentStatus();
  if (!envStatus.isPublicEnvValid) {
    return {
      isConfigured: false,
      isAuthenticated: false,
      areCoreTablesPresent: false,
      currenciesCount: 0,
      schemaReadiness: "env_unconfigured",
      user: null,
      memberships: [],
      activeCompanyId: null,
      activeCompany: null,
      activeMembership: null,
      diagnosticMessage:
        "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured.",
    };
  }

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    return {
      isConfigured: false,
      isAuthenticated: false,
      areCoreTablesPresent: false,
      currenciesCount: 0,
      schemaReadiness: "env_unconfigured",
      user: null,
      memberships: [],
      activeCompanyId: null,
      activeCompany: null,
      activeMembership: null,
    };
  }

  try {
    const [
      { count: currenciesCount, error: currenciesError },
      { error: fpError },
      {
        data: { user },
        error: authError,
      },
    ] = await Promise.all([
      supabase.from("currencies").select("*", { count: "exact", head: true }),
      supabase.from("fiscal_periods").select("id").limit(1),
      supabase.auth.getUser(),
    ]);

    const areCoreTablesPresent = !currenciesError && !fpError;

    if (authError || !user) {
      return {
        isConfigured: true,
        isAuthenticated: false,
        areCoreTablesPresent,
        currenciesCount: currenciesCount ?? 0,
        schemaReadiness: areCoreTablesPresent ? "ready" : "unauthenticated",
        user: null,
        memberships: [],
        activeCompanyId: null,
        activeCompany: null,
        activeMembership: null,
      };
    }

    const { data: membershipRows, error: membershipError } = await supabase
      .from("company_memberships")
      .select(
        "id, user_id, company_id, role, permissions, is_default, is_active, invited_by, created_at, updated_at, company:companies(*)"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (membershipError) {
      const isMissingTable =
        membershipError.code === "42P01" ||
        membershipError.code === "PGRST205" ||
        membershipError.message.toLowerCase().includes("does not exist") ||
        membershipError.message.toLowerCase().includes("schema cache");

      return {
        isConfigured: true,
        isAuthenticated: true,
        areCoreTablesPresent: !isMissingTable && areCoreTablesPresent,
        currenciesCount: currenciesCount ?? 0,
        schemaReadiness: "auth_only_tables_missing",
        user: {
          id: user.id,
          email: user.email,
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at,
        },
        memberships: [],
        activeCompanyId: null,
        activeCompany: null,
        activeMembership: null,
        diagnosticMessage: membershipError.message,
      };
    }

    const memberships = (membershipRows ?? []) as unknown as CompanyMembership[];
    const cookieStore = await cookies();
    const cookieCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE_NAME)?.value;

    const matchedFromCookie = cookieCompanyId
      ? memberships.find((m) => m.company_id === cookieCompanyId)
      : undefined;

    const activeMembership =
      matchedFromCookie ??
      memberships.find((m) => m.is_default) ??
      memberships[0] ??
      null;

    return {
      isConfigured: true,
      isAuthenticated: true,
      areCoreTablesPresent: true,
      currenciesCount: currenciesCount ?? 0,
      schemaReadiness: "ready",
      user: {
        id: user.id,
        email: user.email,
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at,
      },
      memberships,
      activeCompanyId: activeMembership?.company_id ?? null,
      activeCompany: activeMembership?.company ?? null,
      activeMembership,
    };
  } catch (err) {
    return {
      isConfigured: true,
      isAuthenticated: false,
      areCoreTablesPresent: false,
      currenciesCount: 0,
      schemaReadiness: "unauthenticated",
      user: null,
      memberships: [],
      activeCompanyId: null,
      activeCompany: null,
      activeMembership: null,
      diagnosticMessage:
        err instanceof Error ? err.message : "Authentication check failed",
    };
  }
});
