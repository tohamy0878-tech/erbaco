-- =============================================================================
-- MODULE 2: GENERAL ACCOUNTING SCHEMA DESIGN
-- Tables: chart_of_accounts, posting_sequences, accounting_documents,
--         journal_entries, journal_entry_lines, audit_logs
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.account_class AS ENUM (
    'asset', 'liability', 'equity', 'revenue', 'cogs', 'expense'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.normal_balance AS ENUM ('debit', 'credit');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.sub_ledger_control_type AS ENUM (
    'none', 'accounts_receivable', 'accounts_payable',
    'bank_cash', 'tax_control', 'inventory', 'work_in_progress'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.journal_status AS ENUM (
    'draft', 'pending_approval', 'posted', 'reversed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.journal_source_module AS ENUM (
    'manual_gl', 'accounts_receivable', 'accounts_payable',
    'cash_bank', 'inventory_manufacturing', 'projects_events',
    'cost_allocation', 'period_closing'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2.1 Chart of Accounts
CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  parent_account_id UUID,
  account_code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  account_class public.account_class NOT NULL,
  normal_balance public.normal_balance NOT NULL,
  sub_ledger_type public.sub_ledger_control_type NOT NULL DEFAULT 'none',
  level SMALLINT NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 10),
  is_postable BOOLEAN NOT NULL DEFAULT true,
  requires_cost_center BOOLEAN NOT NULL DEFAULT false,
  requires_project BOOLEAN NOT NULL DEFAULT false,
  requires_partner BOOLEAN NOT NULL DEFAULT false,
  currency_code CHAR(3) REFERENCES public.currencies(code),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, account_code),
  FOREIGN KEY (company_id, parent_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

-- Link fiscal_years.retained_earnings_account_id to chart_of_accounts via composite FK
ALTER TABLE public.fiscal_years
  DROP CONSTRAINT IF EXISTS fiscal_years_company_id_retained_earnings_account_id_fkey;
ALTER TABLE public.fiscal_years
  ADD CONSTRAINT fiscal_years_company_id_retained_earnings_account_id_fkey
  FOREIGN KEY (company_id, retained_earnings_account_id)
  REFERENCES public.chart_of_accounts (company_id, id)
  ON DELETE RESTRICT;

-- 2.2 Posting Sequences (Gapless Sequence Generator)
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

-- 2.3 Accounting Documents (Source Vouchers & Attachments)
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

-- 2.4 Journal Entries (General Ledger Headers)
CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  accounting_document_id UUID,
  entry_number TEXT NOT NULL,
  idempotency_key TEXT,
  entry_date DATE NOT NULL,
  posting_date DATE NOT NULL,
  source_module public.journal_source_module NOT NULL DEFAULT 'manual_gl',
  source_document_id UUID,
  reference_number TEXT,
  description_en TEXT NOT NULL,
  description_ar TEXT,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  total_transaction_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction_debit >= 0),
  total_transaction_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction_credit >= 0),
  total_base_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base_debit >= 0),
  total_base_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base_credit >= 0),
  status public.journal_status NOT NULL DEFAULT 'draft',
  is_adjustment BOOLEAN NOT NULL DEFAULT false,
  reversed_entry_id UUID,
  reversal_reason TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  approved_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  posted_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, entry_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, accounting_document_id)
    REFERENCES public.accounting_documents (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, reversed_entry_id)
    REFERENCES public.journal_entries (company_id, id)
    ON DELETE RESTRICT
);

-- 2.5 Journal Entry Lines (Double-Entry Lines)
CREATE TABLE IF NOT EXISTS public.journal_entry_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  journal_entry_id UUID NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number >= 1),
  account_id UUID NOT NULL,
  department_id UUID,
  cost_center_id UUID,
  project_id UUID,
  customer_id UUID,
  supplier_id UUID,
  description TEXT,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  transaction_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (transaction_debit >= 0),
  transaction_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (transaction_credit >= 0),
  base_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (base_debit >= 0),
  base_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (base_credit >= 0),
  reporting_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (reporting_debit >= 0),
  reporting_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (reporting_credit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Strict Single-Sided Non-Zero Line Invariants
  CHECK (NOT (base_debit > 0 AND base_credit > 0)),
  CHECK (base_debit > 0 OR base_credit > 0),
  CHECK (NOT (transaction_debit > 0 AND transaction_credit > 0)),
  CHECK (transaction_debit > 0 OR transaction_credit > 0),
  UNIQUE (company_id, id),
  UNIQUE (company_id, journal_entry_id, line_number),
  FOREIGN KEY (company_id, journal_entry_id)
    REFERENCES public.journal_entries (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id)
    ON DELETE RESTRICT
);

-- 2.6 Audit Logs (Immutable Append-Only Financial Audit Trail)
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
