-- =============================================================================
-- MODULE 6: ROW-LEVEL SECURITY (RLS) POLICIES FOR ALL 26 ERP TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 6.1 SECURITY DEFINER MEMBERSHIP VERIFICATION FUNCTIONS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_has_company_access(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.company_id = target_company_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.user_has_company_write_access(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.company_id = target_company_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = true
      AND cm.role IN ('owner', 'company_admin', 'chief_accountant', 'accountant', 'project_manager')
  );
$$;

CREATE OR REPLACE FUNCTION public.user_has_company_admin_access(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_memberships cm
    WHERE cm.company_id = target_company_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = true
      AND cm.role IN ('owner', 'company_admin')
  );
$$;

-- Prevents unauthorized self-enrollment or role escalation in company_memberships
CREATE OR REPLACE FUNCTION public.user_can_insert_membership(
  target_company_id UUID,
  target_user_id UUID,
  target_role public.company_role
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.company_role;
  v_member_count INTEGER;
  v_company_creator UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT COUNT(*) INTO v_member_count
  FROM public.company_memberships
  WHERE company_id = target_company_id;

  SELECT created_by INTO v_company_creator
  FROM public.companies
  WHERE id = target_company_id;

  -- 1. Bootstrap: Only the creator of a newly created company with 0 members can enroll themselves
  IF v_member_count = 0 AND v_company_creator = v_actor_id AND target_user_id = v_actor_id THEN
    RETURN true;
  END IF;

  -- 2. Otherwise, actor must be an active 'owner' or 'company_admin' of target_company_id
  SELECT role INTO v_actor_role
  FROM public.company_memberships
  WHERE company_id = target_company_id
    AND user_id = v_actor_id
    AND is_active = true;

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin') THEN
    RETURN false;
  END IF;

  -- 3. Only an 'owner' can grant the 'owner' role
  IF target_role = 'owner' AND v_actor_role <> 'owner' THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6.2 ENABLE & FORCE ROW-LEVEL SECURITY ON ALL 26 TABLES
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t_name TEXT;
  all_erp_tables TEXT[] := ARRAY[
    -- Organization (8)
    'currencies', 'companies', 'company_memberships', 'branches',
    'departments', 'fiscal_years', 'fiscal_periods', 'exchange_rates',
    -- General Accounting (6)
    'chart_of_accounts', 'posting_sequences', 'accounting_documents',
    'journal_entries', 'journal_entry_lines', 'audit_logs',
    -- Commercial Operations (10)
    'customers', 'suppliers', 'sales_invoices', 'sales_invoice_lines',
    'purchase_invoices', 'purchase_invoice_lines', 'bank_accounts',
    'bank_transactions', 'receipts', 'payments',
    -- Cost Accounting (6)
    'cost_centers', 'projects', 'allocation_rules', 'cost_allocations',
    'budgets', 'budget_lines'
  ];
BEGIN
  FOREACH t_name IN ARRAY all_erp_tables
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t_name
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t_name);
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t_name);
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 6.3 CURRENCIES, COMPANIES & COMPANY_MEMBERSHIPS POLICIES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "currencies_select_all" ON public.currencies;
CREATE POLICY "currencies_select_all"
  ON public.currencies FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "companies_select_member" ON public.companies;
CREATE POLICY "companies_select_member"
  ON public.companies FOR SELECT
  TO authenticated
  USING (public.user_has_company_access(id) OR created_by = auth.uid());

DROP POLICY IF EXISTS "companies_insert_authenticated" ON public.companies;
CREATE POLICY "companies_insert_authenticated"
  ON public.companies FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL AND (created_by IS NULL OR created_by = auth.uid()));

DROP POLICY IF EXISTS "companies_update_admin" ON public.companies;
CREATE POLICY "companies_update_admin"
  ON public.companies FOR UPDATE
  TO authenticated
  USING (public.user_has_company_admin_access(id))
  WITH CHECK (public.user_has_company_admin_access(id));

-- Company Memberships (Hardened against unauthorized self-granting)
DROP POLICY IF EXISTS "memberships_select_own_or_company" ON public.company_memberships;
CREATE POLICY "memberships_select_own_or_company"
  ON public.company_memberships FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.user_has_company_access(company_id));

DROP POLICY IF EXISTS "memberships_insert_owner" ON public.company_memberships;
DROP POLICY IF EXISTS "memberships_insert_authorized" ON public.company_memberships;
CREATE POLICY "memberships_insert_authorized"
  ON public.company_memberships FOR INSERT
  TO authenticated
  WITH CHECK (public.user_can_insert_membership(company_id, user_id, role));

DROP POLICY IF EXISTS "memberships_update_admin" ON public.company_memberships;
CREATE POLICY "memberships_update_admin"
  ON public.company_memberships FOR UPDATE
  TO authenticated
  USING (public.user_has_company_admin_access(company_id))
  WITH CHECK (public.user_has_company_admin_access(company_id));

DROP POLICY IF EXISTS "memberships_delete_owner" ON public.company_memberships;
CREATE POLICY "memberships_delete_owner"
  ON public.company_memberships FOR DELETE
  TO authenticated
  USING (public.user_has_company_admin_access(company_id));

-- -----------------------------------------------------------------------------
-- 6.4 AUDIT LOGS POLICIES (APPEND-ONLY: SELECT & INSERT ONLY, NO UPDATE/DELETE)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "audit_logs_tenant_select" ON public.audit_logs;
CREATE POLICY "audit_logs_tenant_select"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.user_has_company_access(company_id));

DROP POLICY IF EXISTS "audit_logs_tenant_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_tenant_insert"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    public.user_has_company_write_access(company_id)
    AND (actor_user_id IS NULL OR actor_user_id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 6.5 TENANT-SCOPED POLICIES FOR ALL 22 OPERATIONAL & ACCOUNTING TABLES
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t_name TEXT;
  scoped_tables TEXT[] := ARRAY[
    -- Organization (5)
    'branches', 'departments', 'fiscal_years', 'fiscal_periods', 'exchange_rates',
    -- General Accounting (5)
    'chart_of_accounts', 'posting_sequences', 'accounting_documents',
    'journal_entries', 'journal_entry_lines',
    -- Commercial Operations (10)
    'customers', 'suppliers', 'sales_invoices', 'sales_invoice_lines',
    'purchase_invoices', 'purchase_invoice_lines', 'bank_accounts',
    'bank_transactions', 'receipts', 'payments',
    -- Cost Accounting (6)
    'cost_centers', 'projects', 'allocation_rules', 'cost_allocations',
    'budgets', 'budget_lines'
  ];
BEGIN
  FOREACH t_name IN ARRAY scoped_tables
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = t_name
    ) THEN
      EXECUTE format('DROP POLICY IF EXISTS "%I_tenant_select" ON public.%I;', t_name, t_name);
      EXECUTE format(
        'CREATE POLICY "%I_tenant_select" ON public.%I FOR SELECT TO authenticated USING (public.user_has_company_access(company_id));',
        t_name, t_name
      );

      EXECUTE format('DROP POLICY IF EXISTS "%I_tenant_write" ON public.%I;', t_name, t_name);
      EXECUTE format(
        'CREATE POLICY "%I_tenant_write" ON public.%I FOR ALL TO authenticated USING (public.user_has_company_write_access(company_id)) WITH CHECK (public.user_has_company_write_access(company_id));',
        t_name, t_name
      );
    END IF;
  END LOOP;
END $$;
