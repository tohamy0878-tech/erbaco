-- =============================================================================
-- DRAFT MIGRATION 0002: PHASE 2 ORGANIZATION & GENERAL ACCOUNTING UPGRADE
-- =============================================================================
-- Upgrades Phase 1 tables and adds:
--   Organization      : branches, departments, fiscal_periods (from accounting_periods)
--   General Accounting: journal_entry_lines (from journal_lines),
--                       accounting_documents, posting_sequences, audit_logs
-- =============================================================================

BEGIN;

-- 1. Extend journal_source_module enum if needed
ALTER TYPE public.journal_source_module ADD VALUE IF NOT EXISTS 'cost_allocation';

-- 2. Enhance company_memberships with invited_by & composite unique key
ALTER TABLE public.company_memberships
  ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.company_memberships
    ADD CONSTRAINT company_memberships_company_id_id_key UNIQUE (company_id, id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

-- 3. Enhance exchange_rates with source & composite unique key
ALTER TABLE public.exchange_rates
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';

DO $$ BEGIN
  ALTER TABLE public.exchange_rates
    ADD CONSTRAINT exchange_rates_company_id_id_key UNIQUE (company_id, id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

-- 4. Create branches
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  city TEXT,
  address TEXT,
  is_headquarters BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code)
);

-- 5. Create departments
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  parent_department_id UUID,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, parent_department_id)
    REFERENCES public.departments (company_id, id)
    ON DELETE RESTRICT
);

-- 6. Enhance fiscal_years & rename accounting_periods -> fiscal_periods
ALTER TABLE public.fiscal_years
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'accounting_periods'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'fiscal_periods'
  ) THEN
    ALTER TABLE public.accounting_periods RENAME TO fiscal_periods;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.fiscal_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL,
  period_number SMALLINT NOT NULL CHECK (period_number BETWEEN 1 AND 16),
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status public.accounting_period_status NOT NULL DEFAULT 'open',
  is_adjustment_period BOOLEAN NOT NULL DEFAULT false,
  locked_at TIMESTAMPTZ,
  locked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, fiscal_year_id, period_number),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE CASCADE
);

ALTER TABLE public.fiscal_periods
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- 7. Create posting_sequences
CREATE TABLE IF NOT EXISTS public.posting_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('JE', 'SINV', 'PINV', 'RCV', 'PAY', 'ALLOC')),
  prefix TEXT NOT NULL,
  current_value BIGINT NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  padding_length SMALLINT NOT NULL DEFAULT 6 CHECK (padding_length BETWEEN 3 AND 12),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, fiscal_year_id, document_type),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE RESTRICT
);

-- 8. Create accounting_documents
CREATE TABLE IF NOT EXISTS public.accounting_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_number TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (
    document_type IN (
      'journal_voucher', 'sales_invoice', 'purchase_invoice',
      'receipt_voucher', 'payment_voucher', 'bank_statement',
      'cost_allocation', 'contract'
    )
  ),
  title_en TEXT NOT NULL,
  title_ar TEXT,
  document_date DATE NOT NULL,
  storage_path TEXT,
  file_hash_sha256 TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, document_number)
);

-- 9. Upgrade journal_entries
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'journal_entries' AND column_name = 'accounting_period_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'journal_entries' AND column_name = 'fiscal_period_id'
  ) THEN
    ALTER TABLE public.journal_entries RENAME COLUMN accounting_period_id TO fiscal_period_id;
  END IF;
END $$;

ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS branch_id UUID,
  ADD COLUMN IF NOT EXISTS accounting_document_id UUID,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS source_document_id UUID,
  ADD COLUMN IF NOT EXISTS transaction_currency CHAR(3) NOT NULL DEFAULT 'SAR' REFERENCES public.currencies(code),
  ADD COLUMN IF NOT EXISTS base_currency CHAR(3) NOT NULL DEFAULT 'SAR' REFERENCES public.currencies(code),
  ADD COLUMN IF NOT EXISTS exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  ADD COLUMN IF NOT EXISTS total_transaction_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction_debit >= 0),
  ADD COLUMN IF NOT EXISTS total_transaction_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction_credit >= 0),
  ADD COLUMN IF NOT EXISTS total_base_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base_debit >= 0),
  ADD COLUMN IF NOT EXISTS total_base_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base_credit >= 0),
  ADD COLUMN IF NOT EXISTS is_adjustment BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reversal_reason TEXT;

DO $$ BEGIN
  ALTER TABLE public.journal_entries
    ADD CONSTRAINT journal_entries_company_id_idempotency_key_key UNIQUE (company_id, idempotency_key);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.journal_entries
    ADD CONSTRAINT journal_entries_company_id_branch_id_fkey
    FOREIGN KEY (company_id, branch_id) REFERENCES public.branches (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.journal_entries
    ADD CONSTRAINT journal_entries_company_id_accounting_document_id_fkey
    FOREIGN KEY (company_id, accounting_document_id) REFERENCES public.accounting_documents (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 10. Rename journal_lines -> journal_entry_lines & standardize base_debit / base_credit
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'journal_lines'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'journal_entry_lines'
  ) THEN
    ALTER TABLE public.journal_lines RENAME TO journal_entry_lines;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'journal_entry_lines' AND column_name = 'functional_debit'
  ) THEN
    ALTER TABLE public.journal_entry_lines RENAME COLUMN functional_debit TO base_debit;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'journal_entry_lines' AND column_name = 'functional_credit'
  ) THEN
    ALTER TABLE public.journal_entry_lines RENAME COLUMN functional_credit TO base_credit;
  END IF;
END $$;

ALTER TABLE public.journal_entry_lines
  ADD COLUMN IF NOT EXISTS department_id UUID,
  ADD COLUMN IF NOT EXISTS customer_id UUID,
  ADD COLUMN IF NOT EXISTS supplier_id UUID;

DO $$ BEGIN
  ALTER TABLE public.journal_entry_lines
    ADD CONSTRAINT journal_entry_lines_company_id_id_key UNIQUE (company_id, id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.journal_entry_lines
    ADD CONSTRAINT journal_entry_lines_company_id_department_id_fkey
    FOREIGN KEY (company_id, department_id) REFERENCES public.departments (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 11. Create audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (
    action IN ('INSERT', 'UPDATE', 'DELETE', 'POST', 'REVERSE', 'LOCK_PERIOD', 'APPROVE')
  ),
  old_data JSONB,
  new_data JSONB,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
