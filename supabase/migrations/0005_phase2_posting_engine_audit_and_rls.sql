-- =============================================================================
-- DRAFT MIGRATION 0005: PHASE 2 INDEXES, POSTING ENGINE, AUDIT LOGS & RLS
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PERFORMANCE INDEXES ACROSS ALL 4 MODULES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_branches_company ON public.branches (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_departments_company_branch ON public.departments (company_id, branch_id, is_active);
CREATE INDEX IF NOT EXISTS idx_fiscal_periods_company_dates ON public.fiscal_periods (company_id, start_date, end_date, status);
CREATE INDEX IF NOT EXISTS idx_posting_sequences_lookup ON public.posting_sequences (company_id, fiscal_year_id, document_type);
CREATE INDEX IF NOT EXISTS idx_accounting_docs_company_type ON public.accounting_documents (company_id, document_type, document_date);
CREATE INDEX IF NOT EXISTS idx_journal_entries_company_period_status ON public.journal_entries (company_id, fiscal_period_id, status, posting_date);
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_company_account ON public.journal_entry_lines (company_id, account_id, journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_company_cc ON public.journal_entry_lines (company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_company_project ON public.journal_entry_lines (company_id, project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_company_customer ON public.journal_entry_lines (company_id, customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_entry_lines_company_supplier ON public.journal_entry_lines (company_id, supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_table_record ON public.audit_logs (company_id, table_name, record_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_company_active ON public.customers (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_suppliers_company_active ON public.suppliers (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_sales_invoices_company_customer_status ON public.sales_invoices (company_id, customer_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_purchase_invoices_company_supplier_status ON public.purchase_invoices (company_id, supplier_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_company_account_date ON public.bank_transactions (company_id, bank_account_id, is_reconciled, transaction_date);
CREATE INDEX IF NOT EXISTS idx_receipts_company_customer_date ON public.receipts (company_id, customer_id, receipt_date);
CREATE INDEX IF NOT EXISTS idx_payments_company_supplier_date ON public.payments (company_id, supplier_id, payment_date);
CREATE INDEX IF NOT EXISTS idx_cost_allocations_company_period ON public.cost_allocations (company_id, fiscal_period_id, status);
CREATE INDEX IF NOT EXISTS idx_budgets_company_fy_status ON public.budgets (company_id, fiscal_year_id, status);
CREATE INDEX IF NOT EXISTS idx_budget_lines_company_period_account ON public.budget_lines (company_id, budget_id, fiscal_period_id, account_id);

-- -----------------------------------------------------------------------------
-- 2. APPEND-ONLY AUDIT LOG TRIGGER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit Integrity Violation: public.audit_logs is strictly append-only. % is prohibited.', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_audit_log_mutation ON public.audit_logs;
CREATE TRIGGER trg_prevent_audit_log_mutation
BEFORE UPDATE OR DELETE ON public.audit_logs
FOR EACH ROW
EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- -----------------------------------------------------------------------------
-- 3. ANTI-PRIVILEGE-ESCALATION TRIGGER ON company_memberships (RULE 14)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_company_membership_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_role public.company_role;
  v_existing_members_count INTEGER;
  v_company_creator UUID;
BEGIN
  IF v_actor_id IS NULL AND current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Security Violation: Unauthenticated actor cannot modify company memberships.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT COUNT(*) INTO v_existing_members_count
    FROM public.company_memberships
    WHERE company_id = NEW.company_id;

    SELECT created_by INTO v_company_creator
    FROM public.companies
    WHERE id = NEW.company_id;

    IF v_existing_members_count = 0 AND v_company_creator = v_actor_id AND NEW.user_id = v_actor_id THEN
      RETURN NEW;
    END IF;

    SELECT role INTO v_actor_role
    FROM public.company_memberships
    WHERE company_id = NEW.company_id
      AND user_id = v_actor_id
      AND is_active = true;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin') THEN
      RAISE EXCEPTION 'Security Violation: User (%) is not authorized to grant access to company (%).',
        v_actor_id, NEW.company_id;
    END IF;

    IF NEW.role = 'owner' AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Security Violation: Only a company owner can assign the owner role.';
    END IF;

    NEW.invited_by := v_actor_id;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT role INTO v_actor_role
    FROM public.company_memberships
    WHERE company_id = OLD.company_id
      AND user_id = v_actor_id
      AND is_active = true;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin') THEN
      IF OLD.user_id = v_actor_id
         AND NEW.role = OLD.role
         AND NEW.permissions = OLD.permissions
         AND NEW.is_active = OLD.is_active
         AND NEW.company_id = OLD.company_id
      THEN
        NEW.updated_at := now();
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'Security Violation: Unauthorized attempt to escalate role or permissions.';
    END IF;

    IF (OLD.role = 'owner' OR NEW.role = 'owner') AND v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Security Violation: Only an owner can modify or assign owner memberships.';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    SELECT role INTO v_actor_role
    FROM public.company_memberships
    WHERE company_id = OLD.company_id
      AND user_id = v_actor_id
      AND is_active = true;

    IF v_actor_role IS NULL OR v_actor_role <> 'owner' THEN
      RAISE EXCEPTION 'Security Violation: Only a company owner may delete membership records.';
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_company_membership_security ON public.company_memberships;
CREATE TRIGGER trg_enforce_company_membership_security
BEFORE INSERT OR UPDATE OR DELETE ON public.company_memberships
FOR EACH ROW
EXECUTE FUNCTION public.enforce_company_membership_security();

-- -----------------------------------------------------------------------------
-- 4. GAPLESS DOCUMENT SEQUENCE GENERATOR & JOURNAL IMMUTABILITY TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_next_document_number(
  p_company_id UUID,
  p_fiscal_year_id UUID,
  p_document_type TEXT,
  p_default_prefix TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq_val BIGINT;
  v_prefix TEXT;
  v_pad SMALLINT;
  v_fy_code TEXT;
BEGIN
  SELECT code INTO v_fy_code
  FROM public.fiscal_years
  WHERE company_id = p_company_id AND id = p_fiscal_year_id;

  IF v_fy_code IS NULL THEN
    RAISE EXCEPTION 'Fiscal year (%) not found for company (%).', p_fiscal_year_id, p_company_id;
  END IF;

  INSERT INTO public.posting_sequences (
    company_id, fiscal_year_id, document_type, prefix, current_value, padding_length
  )
  VALUES (
    p_company_id,
    p_fiscal_year_id,
    p_document_type,
    COALESCE(p_default_prefix, p_document_type || '-' || v_fy_code || '-'),
    0,
    6
  )
  ON CONFLICT (company_id, fiscal_year_id, document_type) DO NOTHING;

  UPDATE public.posting_sequences
  SET current_value = current_value + 1,
      updated_at = now()
  WHERE company_id = p_company_id
    AND fiscal_year_id = p_fiscal_year_id
    AND document_type = p_document_type
  RETURNING current_value, prefix, padding_length
  INTO v_seq_val, v_prefix, v_pad;

  RETURN v_prefix || lpad(v_seq_val::text, v_pad, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_journal_line_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_entry_status public.journal_status;
  v_target_company_id UUID := COALESCE(OLD.company_id, NEW.company_id);
  v_target_entry_id UUID := COALESCE(OLD.journal_entry_id, NEW.journal_entry_id);
BEGIN
  SELECT status INTO v_entry_status
  FROM public.journal_entries
  WHERE company_id = v_target_company_id
    AND id = v_target_entry_id;

  IF v_entry_status IN ('posted', 'reversed') THEN
    RAISE EXCEPTION 'Immutable Ledger Violation: Cannot % journal lines belonging to a % journal entry (%).',
      TG_OP, v_entry_status, v_target_entry_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_journal_line_immutability ON public.journal_entry_lines;
CREATE TRIGGER trg_enforce_journal_line_immutability
BEFORE INSERT OR UPDATE OR DELETE ON public.journal_entry_lines
FOR EACH ROW
EXECUTE FUNCTION public.enforce_journal_line_immutability();

CREATE OR REPLACE FUNCTION public.enforce_journal_posting_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_period_status public.accounting_period_status;
  v_period_start DATE;
  v_period_end DATE;
  v_fy_status public.fiscal_year_status;
  v_company_base_currency CHAR(3);
  v_actor_role public.company_role;
  v_line_count INTEGER;
  v_total_tx_debit NUMERIC(19, 4);
  v_total_tx_credit NUMERIC(19, 4);
  v_total_base_debit NUMERIC(19, 4);
  v_total_base_credit NUMERIC(19, 4);
  v_invalid_account_count INTEGER;
  v_missing_dimension_count INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      RAISE EXCEPTION 'Immutable Ledger Violation: Cannot delete a % journal entry (%).', OLD.status, OLD.entry_number;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'reversed' THEN
      RAISE EXCEPTION 'Immutable Ledger Violation: Reversed journal entry (%) is permanently sealed.', OLD.entry_number;
    END IF;

    IF OLD.status = 'posted' THEN
      IF NEW.status <> 'reversed'
         OR NEW.company_id <> OLD.company_id
         OR NEW.fiscal_period_id <> OLD.fiscal_period_id
         OR NEW.posting_date <> OLD.posting_date
         OR NEW.total_base_debit <> OLD.total_base_debit
         OR NEW.total_base_credit <> OLD.total_base_credit
      THEN
        RAISE EXCEPTION 'Immutable Ledger Violation: Posted journal entry (%) cannot be altered. Use a reversal entry.', OLD.entry_number;
      END IF;
    END IF;
  END IF;

  SELECT base_currency INTO v_company_base_currency
  FROM public.companies
  WHERE id = NEW.company_id;

  IF v_company_base_currency IS NOT NULL AND NEW.base_currency <> v_company_base_currency THEN
    RAISE EXCEPTION 'Currency Mismatch: Journal base_currency (%) does not match company base_currency (%).',
      NEW.base_currency, v_company_base_currency;
  END IF;

  IF NEW.status = 'posted' AND (TG_OP = 'INSERT' OR OLD.status <> 'posted') THEN
    SELECT fy.status, fp.status, fp.start_date, fp.end_date
    INTO v_fy_status, v_period_status, v_period_start, v_period_end
    FROM public.fiscal_periods fp
    JOIN public.fiscal_years fy
      ON fy.company_id = fp.company_id AND fy.id = fp.fiscal_year_id
    WHERE fp.company_id = NEW.company_id
      AND fp.id = NEW.fiscal_period_id
      AND fp.fiscal_year_id = NEW.fiscal_year_id;

    IF v_period_status IS NULL THEN
      RAISE EXCEPTION 'Fiscal Period Violation: Period (%) does not belong to fiscal year (%) and company (%).',
        NEW.fiscal_period_id, NEW.fiscal_year_id, NEW.company_id;
    END IF;

    IF v_fy_status <> 'open' THEN
      RAISE EXCEPTION 'Fiscal Year Violation: Cannot post to fiscal year in status (%).', v_fy_status;
    END IF;

    IF v_period_status = 'locked' THEN
      RAISE EXCEPTION 'Period Lock Violation: Fiscal period is permanently locked.';
    END IF;

    IF v_period_status = 'soft_closed' AND auth.uid() IS NOT NULL THEN
      SELECT role INTO v_actor_role
      FROM public.company_memberships
      WHERE company_id = NEW.company_id
        AND user_id = auth.uid()
        AND is_active = true;

      IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin', 'chief_accountant') THEN
        RAISE EXCEPTION 'Soft-Closed Period Violation: Only Chief Accountant or Admin can post to a soft-closed period.';
      END IF;
    END IF;

    IF NEW.posting_date < v_period_start OR NEW.posting_date > v_period_end THEN
      RAISE EXCEPTION 'Posting Date Violation: posting_date (%) falls outside period window (% to %).',
        NEW.posting_date, v_period_start, v_period_end;
    END IF;

    SELECT
      COUNT(*),
      COALESCE(SUM(transaction_debit), 0),
      COALESCE(SUM(transaction_credit), 0),
      COALESCE(SUM(base_debit), 0),
      COALESCE(SUM(base_credit), 0)
    INTO
      v_line_count,
      v_total_tx_debit,
      v_total_tx_credit,
      v_total_base_debit,
      v_total_base_credit
    FROM public.journal_entry_lines
    WHERE company_id = NEW.company_id
      AND journal_entry_id = NEW.id;

    IF v_line_count < 2 THEN
      RAISE EXCEPTION 'Double-Entry Violation: Journal entry (%) requires at least 2 lines before posting.', NEW.entry_number;
    END IF;

    IF v_total_base_debit <= 0 OR v_total_base_debit <> v_total_base_credit THEN
      RAISE EXCEPTION 'Unbalanced Base Journal Violation: Total Base Debit (%) != Total Base Credit (%) for entry (%).',
        v_total_base_debit, v_total_base_credit, NEW.entry_number;
    END IF;

    IF v_total_tx_debit <= 0 OR v_total_tx_debit <> v_total_tx_credit THEN
      RAISE EXCEPTION 'Unbalanced Transaction Journal Violation: Total Transaction Debit (%) != Total Transaction Credit (%) for entry (%).',
        v_total_tx_debit, v_total_tx_credit, NEW.entry_number;
    END IF;

    SELECT COUNT(*) INTO v_invalid_account_count
    FROM public.journal_entry_lines jl
    JOIN public.chart_of_accounts coa
      ON coa.company_id = jl.company_id AND coa.id = jl.account_id
    WHERE jl.company_id = NEW.company_id
      AND jl.journal_entry_id = NEW.id
      AND (coa.is_postable = false OR coa.is_active = false);

    IF v_invalid_account_count > 0 THEN
      RAISE EXCEPTION 'Chart of Accounts Violation: Journal entry (%) references non-postable control or inactive accounts.', NEW.entry_number;
    END IF;

    SELECT COUNT(*) INTO v_missing_dimension_count
    FROM public.journal_entry_lines jl
    JOIN public.chart_of_accounts coa
      ON coa.company_id = jl.company_id AND coa.id = jl.account_id
    WHERE jl.company_id = NEW.company_id
      AND jl.journal_entry_id = NEW.id
      AND (
        (coa.requires_cost_center = true AND jl.cost_center_id IS NULL)
        OR (coa.requires_project = true AND jl.project_id IS NULL)
        OR (coa.requires_partner = true AND jl.customer_id IS NULL AND jl.supplier_id IS NULL)
      );

    IF v_missing_dimension_count > 0 THEN
      RAISE EXCEPTION 'Mandatory Dimension Violation: One or more accounts on journal entry (%) require a Cost Center, Project, or Customer/Supplier.',
        NEW.entry_number;
    END IF;

    NEW.total_transaction_debit := v_total_tx_debit;
    NEW.total_transaction_credit := v_total_tx_credit;
    NEW.total_base_debit := v_total_base_debit;
    NEW.total_base_credit := v_total_base_credit;
    NEW.posted_at := COALESCE(NEW.posted_at, now());
    NEW.posted_by := COALESCE(NEW.posted_by, auth.uid());

    INSERT INTO public.audit_logs (
      company_id, actor_user_id, table_name, record_id, action, new_data, idempotency_key
    )
    VALUES (
      NEW.company_id,
      auth.uid(),
      'journal_entries',
      NEW.id,
      'POST',
      jsonb_build_object(
        'entry_number', NEW.entry_number,
        'posting_date', NEW.posting_date,
        'total_base_debit', NEW.total_base_debit,
        'total_base_credit', NEW.total_base_credit
      ),
      NEW.idempotency_key
    );
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_journal_posting_invariants ON public.journal_entries;
CREATE TRIGGER trg_enforce_journal_posting_invariants
BEFORE INSERT OR UPDATE OR DELETE ON public.journal_entries
FOR EACH ROW
EXECUTE FUNCTION public.enforce_journal_posting_invariants();

-- -----------------------------------------------------------------------------
-- 5. HARDENED RLS POLICIES ACROSS ALL 26 TABLES
-- -----------------------------------------------------------------------------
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

  IF v_member_count = 0 AND v_company_creator = v_actor_id AND target_user_id = v_actor_id THEN
    RETURN true;
  END IF;

  SELECT role INTO v_actor_role
  FROM public.company_memberships
  WHERE company_id = target_company_id
    AND user_id = v_actor_id
    AND is_active = true;

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin') THEN
    RETURN false;
  END IF;

  IF target_role = 'owner' AND v_actor_role <> 'owner' THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

DO $$
DECLARE
  t_name TEXT;
  all_erp_tables TEXT[] := ARRAY[
    'currencies', 'companies', 'company_memberships', 'branches',
    'departments', 'fiscal_years', 'fiscal_periods', 'exchange_rates',
    'chart_of_accounts', 'posting_sequences', 'accounting_documents',
    'journal_entries', 'journal_entry_lines', 'audit_logs',
    'customers', 'suppliers', 'sales_invoices', 'sales_invoice_lines',
    'purchase_invoices', 'purchase_invoice_lines', 'bank_accounts',
    'bank_transactions', 'receipts', 'payments',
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

DO $$
DECLARE
  t_name TEXT;
  scoped_tables TEXT[] := ARRAY[
    'branches', 'departments', 'fiscal_years', 'fiscal_periods', 'exchange_rates',
    'chart_of_accounts', 'posting_sequences', 'accounting_documents',
    'journal_entries', 'journal_entry_lines',
    'customers', 'suppliers', 'sales_invoices', 'sales_invoice_lines',
    'purchase_invoices', 'purchase_invoice_lines', 'bank_accounts',
    'bank_transactions', 'receipts', 'payments',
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

COMMIT;
