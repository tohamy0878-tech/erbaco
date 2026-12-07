import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasMembershipPermission } from "@/features/auth/roles";
import type { CompanyMembership, ErpPermission } from "@/types/erp";

export interface AuthorizedCompanyContext {
  supabase: SupabaseClient;
  user: User;
  membership: CompanyMembership;
}

/**
 * Verifies on the server that the current request has a valid authenticated Supabase user.
 */
export async function requireAuthenticatedUser(): Promise<{
  supabase: SupabaseClient;
  user: User;
}> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error(
      "Unauthorized: You must be signed in to perform this operation. / غير مصرح: يجب تسجيل الدخول أولاً."
    );
  }

  return { supabase, user };
}

/**
 * Verifies on the server that the authenticated user has an active membership in `companyId`
 * AND possesses the required `permission`. Never relies on client-side checks.
 */
export async function requireCompanyPermission(
  companyId: string,
  permission: ErpPermission
): Promise<AuthorizedCompanyContext> {
  const { supabase, user } = await requireAuthenticatedUser();

  const { data: membershipRow, error: membershipError } = await supabase
    .from("company_memberships")
    .select(
      "id, user_id, company_id, role, permissions, is_default, is_active, invited_by, created_at, updated_at"
    )
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .single();

  if (membershipError || !membershipRow) {
    throw new Error(
      "Forbidden: You do not have active access to the selected company. / ممنوع: ليس لديك صلاحية وصول نشطة لهذه الشركة."
    );
  }

  const membership = membershipRow as unknown as CompanyMembership;

  if (!hasMembershipPermission(membership, permission)) {
    throw new Error(
      `Forbidden: Your role (${membership.role}) in this company does not grant the '${permission}' permission. / ممنوع: دورك الوظيفي في هذه الشركة لا يمنحك صلاحية (${permission}).`
    );
  }

  return { supabase, user, membership };
}
