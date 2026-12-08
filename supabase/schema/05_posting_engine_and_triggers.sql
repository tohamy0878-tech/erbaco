-- =============================================================================
-- MODULE 5: ATOMIC POSTING ENGINE, IMMUTABILITY TRIGGERS & PRIVILEGE GUARDS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 5.1 APPEND-ONLY AUDIT LOG GUARD (BLOCKS UPDATE & DELETE ON audit_logs)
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
-- 5.2 ANTI-PRIVILEGE-ESCALATION TRIGGER ON company_memberships (RULE 14)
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
  -- Allow service_role / postgres superuser migrations when auth.uid() is NULL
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

    -- Bootstrap case: Creator of a brand-new company (0 members) can become its initial 'owner'
    IF v_existing_members_count = 0 AND v_company_creator = v_actor_id AND NEW.user_id = v_actor_id THEN
      RETURN NEW;
    END IF;

    -- Otherwise, the actor must ALREADY be an active 'owner' or 'company_admin' of this company
    SELECT role INTO v_actor_role
    FROM public.company_memberships
    WHERE company_id = NEW.company_id
      AND user_id = v_actor_id
      AND is_active = true;

    IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'company_admin') THEN
      RAISE EXCEPTION 'Security Violation: User (%) is not authorized to grant access to company (%).',
        v_actor_id, NEW.company_id;
    END IF;

    -- Only an existing 'owner' can grant the 'owner' role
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

    -- A non-admin user can only toggle their own `is_default` preference; they can NEVER change role/permissions/is_active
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

    -- Prevent company_admin from modifying an owner or promoting anyone to owner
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
-- 5.3 GAPLESS DOCUMENT SEQUENCE GENERATOR (CONCURRENCY-SAFE ROW LOCKING)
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

-- -----------------------------------------------------------------------------
-- 5.4 JOURNAL LINE IMMUTABILITY TRIGGER (BLOCKS SILENT CHANGES ON POSTED LINES)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 5.5 JOURNAL HEADER DOUBLE-ENTRY, PERIOD CONTROL & IMMUTABILITY TRIGGER
-- -----------------------------------------------------------------------------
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
  -- 1. Block deletion of posted or reversed entries
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      RAISE EXCEPTION 'Immutable Ledger Violation: Cannot delete a % journal entry (%).', OLD.status, OLD.entry_number;
    END IF;
    RETURN OLD;
  END IF;

  -- 2. Block mutation of posted or reversed entries (only 'posted' -> 'reversed' allowed)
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

  -- 3. Verify base currency matches company base_currency
  SELECT base_currency INTO v_company_base_currency
  FROM public.companies
  WHERE id = NEW.company_id;

  IF v_company_base_currency IS NOT NULL AND NEW.base_currency <> v_company_base_currency THEN
    RAISE EXCEPTION 'Currency Mismatch: Journal base_currency (%) does not match company base_currency (%).',
      NEW.base_currency, v_company_base_currency;
  END IF;

  -- 4. When transitioning to 'posted', enforce strict period, dimension, and double-entry checks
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

    -- Aggregate journal lines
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

    -- Check postable & active accounts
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

    -- Check mandatory account dimensions (cost center, project, partner)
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
-- 5.6 TRANSACTIONAL IDEMPOTENT REVERSAL RPC (RULE 8, 10, 13)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.erp_reverse_journal_entry(
  p_company_id UUID,
  p_original_entry_id UUID,
  p_reversal_date DATE,
  p_target_fiscal_period_id UUID,
  p_reversal_reason TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_orig public.journal_entries%ROWTYPE;
  v_existing_reversal_id UUID;
  v_new_entry_id UUID;
  v_new_entry_number TEXT;
  v_target_fy_id UUID;
BEGIN
  IF p_reversal_reason IS NULL OR length(trim(p_reversal_reason)) < 3 THEN
    RAISE EXCEPTION 'Reversal reason is mandatory (minimum 3 characters).';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_reversal_id
    FROM public.journal_entries
    WHERE company_id = p_company_id
      AND idempotency_key = p_idempotency_key;

    IF v_existing_reversal_id IS NOT NULL THEN
      RETURN v_existing_reversal_id;
    END IF;
  END IF;

  -- Lock original journal entry row
  SELECT * INTO v_orig
  FROM public.journal_entries
  WHERE company_id = p_company_id
    AND id = p_original_entry_id
  FOR UPDATE;

  IF v_orig.id IS NULL THEN
    RAISE EXCEPTION 'Original journal entry (%) not found in company (%).', p_original_entry_id, p_company_id;
  END IF;

  IF v_orig.status <> 'posted' THEN
    RAISE EXCEPTION 'Only a posted journal entry can be reversed (current status: %).', v_orig.status;
  END IF;

  SELECT fiscal_year_id INTO v_target_fy_id
  FROM public.fiscal_periods
  WHERE company_id = p_company_id
    AND id = p_target_fiscal_period_id;

  IF v_target_fy_id IS NULL THEN
    RAISE EXCEPTION 'Target fiscal period (%) not found for company (%).', p_target_fiscal_period_id, p_company_id;
  END IF;

  v_new_entry_number := public.erp_next_document_number(p_company_id, v_target_fy_id, 'JE');

  -- 1. Insert draft reversal header
  INSERT INTO public.journal_entries (
    company_id, branch_id, fiscal_year_id, fiscal_period_id,
    entry_number, idempotency_key, entry_date, posting_date,
    source_module, source_document_id, reference_number,
    description_en, description_ar,
    transaction_currency, base_currency, exchange_rate,
    status, reversed_entry_id, reversal_reason
  )
  VALUES (
    p_company_id, v_orig.branch_id, v_target_fy_id, p_target_fiscal_period_id,
    v_new_entry_number, p_idempotency_key, p_reversal_date, p_reversal_date,
    v_orig.source_module, v_orig.id, v_orig.entry_number,
    'Reversal of ' || v_orig.entry_number || ': ' || p_reversal_reason,
    COALESCE('عكس القيد ' || v_orig.entry_number || ': ' || p_reversal_reason, v_orig.description_ar),
    v_orig.transaction_currency, v_orig.base_currency, v_orig.exchange_rate,
    'draft', v_orig.id, p_reversal_reason
  )
  RETURNING id INTO v_new_entry_id;

  -- 2. Insert swapped debit/credit lines
  INSERT INTO public.journal_entry_lines (
    company_id, journal_entry_id, line_number, account_id,
    department_id, cost_center_id, project_id, customer_id, supplier_id,
    description, transaction_currency, exchange_rate,
    transaction_debit, transaction_credit,
    base_debit, base_credit,
    reporting_debit, reporting_credit
  )
  SELECT
    company_id, v_new_entry_id, line_number, account_id,
    department_id, cost_center_id, project_id, customer_id, supplier_id,
    'Reversal: ' || COALESCE(description, ''),
    transaction_currency, exchange_rate,
    transaction_credit, transaction_debit,
    base_credit, base_debit,
    reporting_credit, reporting_debit
  FROM public.journal_entry_lines
  WHERE company_id = p_company_id
    AND journal_entry_id = v_orig.id
  ORDER BY line_number;

  -- 3. Post the reversal entry (triggers full period & balance validation)
  UPDATE public.journal_entries
  SET status = 'posted'
  WHERE company_id = p_company_id
    AND id = v_new_entry_id;

  -- 4. Mark original entry as 'reversed'
  UPDATE public.journal_entries
  SET status = 'reversed',
      reversal_reason = p_reversal_reason
  WHERE company_id = p_company_id
    AND id = v_orig.id;

  INSERT INTO public.audit_logs (
    company_id, actor_user_id, table_name, record_id, action, old_data, new_data, idempotency_key
  )
  VALUES (
    p_company_id,
    auth.uid(),
    'journal_entries',
    v_orig.id,
    'REVERSE',
    jsonb_build_object('original_entry_id', v_orig.id, 'original_status', 'posted'),
    jsonb_build_object('reversal_entry_id', v_new_entry_id, 'reversal_entry_number', v_new_entry_number, 'reason', p_reversal_reason),
    p_idempotency_key
  );

  RETURN v_new_entry_id;
END;
$$;
