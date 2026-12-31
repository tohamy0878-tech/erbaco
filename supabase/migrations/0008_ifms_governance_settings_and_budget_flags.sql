-- =============================================================================
-- MIGRATION 0008: IFMS GOVERNANCE FEATURE FLAGS & BUDGET MODULE CONTROLS
-- -----------------------------------------------------------------------------
-- Aligns PostgreSQL schema with IFMS READINESS_UPDATED (2026-12-27):
--   * Budget Module Settings: BUDGET_MODULE_ENABLED = FALSE (DISABLED)
--   * Budgetary Control Settings: BUDGET_CONTROL_ENABLED = FALSE (DISABLED)
--   * Enforces database-level invariant:
--       - Budgetary Control CANNOT be enabled while Budget Module is disabled.
--       - Enabling Budget Module requires approval reference & effective date.
--       - Enabling Budgetary Control requires separate approval reference.
-- Non-breaking & idempotent: safe to run on Supabase PostgreSQL 17.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ifms_company_feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  budget_module_enabled BOOLEAN NOT NULL DEFAULT false,
  budget_planning_mode TEXT NOT NULL DEFAULT 'DISABLED'
    CHECK (budget_planning_mode IN ('DISABLED', 'PLANNING_ONLY')),
  budget_control_enabled BOOLEAN NOT NULL DEFAULT false,
  budget_control_mode TEXT NOT NULL DEFAULT 'DISABLED'
    CHECK (budget_control_mode IN ('DISABLED', 'WARNING', 'BLOCK')),
  budget_control_scope TEXT NOT NULL DEFAULT 'GLOBAL'
    CHECK (budget_control_scope IN ('GLOBAL', 'LEGAL_ENTITY')),
  budget_module_effective_date DATE,
  budget_module_approval_ref TEXT,
  budget_control_effective_date DATE,
  budget_control_approval_ref TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id),
  -- Governance invariant G-34/G-35/G-36:
  CHECK (NOT (budget_control_enabled = true AND budget_module_enabled = false)),
  CHECK (NOT (budget_module_enabled = false AND budget_planning_mode <> 'DISABLED')),
  CHECK (NOT (budget_control_enabled = false AND budget_control_mode <> 'DISABLED')),
  CHECK (
    budget_module_enabled = false
    OR (
      budget_module_effective_date IS NOT NULL
      AND length(trim(coalesce(budget_module_approval_ref, ''))) > 0
    )
  ),
  CHECK (
    budget_control_enabled = false
    OR length(trim(coalesce(budget_control_approval_ref, ''))) > 0
  )
);

ALTER TABLE public.ifms_company_feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ifms_company_feature_flags_select_company ON public.ifms_company_feature_flags;
CREATE POLICY ifms_company_feature_flags_select_company
  ON public.ifms_company_feature_flags
  FOR SELECT
  USING (public.user_has_company_access(company_id));

DROP POLICY IF EXISTS ifms_company_feature_flags_insert_company ON public.ifms_company_feature_flags;
CREATE POLICY ifms_company_feature_flags_insert_company
  ON public.ifms_company_feature_flags
  FOR INSERT
  WITH CHECK (public.user_has_company_admin_access(company_id));

DROP POLICY IF EXISTS ifms_company_feature_flags_update_company ON public.ifms_company_feature_flags;
CREATE POLICY ifms_company_feature_flags_update_company
  ON public.ifms_company_feature_flags
  FOR UPDATE
  USING (public.user_has_company_admin_access(company_id))
  WITH CHECK (public.user_has_company_admin_access(company_id));

DROP POLICY IF EXISTS ifms_company_feature_flags_delete_company ON public.ifms_company_feature_flags;
CREATE POLICY ifms_company_feature_flags_delete_company
  ON public.ifms_company_feature_flags
  FOR DELETE
  USING (public.user_has_company_admin_access(company_id));
