-- =============================================================================
-- MULTI-COMPANY FINANCIAL ERP — COMPLETE PHASE 2 SCHEMA UPGRADE (ALL-IN-ONE)
-- =============================================================================
-- Run this script ONCE in the Supabase SQL Editor to upgrade from Phase 1 to
-- the full 26-table Phase 2 architecture, triggers, functions, and RLS policies.
-- After running this script, `scripts/test-phase2-schema.sql` will run cleanly.
-- =============================================================================

ALTER TYPE public.journal_source_module ADD VALUE IF NOT EXISTS 'cost_allocation';

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. NEW PHASE 2 ENUMERATED TYPES
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.commercial_doc_status AS ENUM (
    'draft', 'approved', 'posted', 'partially_settled', 'settled', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method_type AS ENUM (
    'bank_transfer', 'check', 'cash', 'card', 'online'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.allocation_basis_type AS ENUM (
    'fixed_percentage', 'headcount', 'floor_area', 'direct_cost_ratio', 'revenue_ratio'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.budget_status AS ENUM (
    'draft', 'approved', 'active', 'superseded', 'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 2. ORGANIZATION MODULE UPGRADES (branches, departments, fiscal_periods)
-- -----------------------------------------------------------------------------
ALTER TABLE public.company_memberships
  ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.company_memberships
    ADD CONSTRAINT company_memberships_company_id_id_key UNIQUE (company_id, id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

ALTER TABLE public.exchange_rates
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';

DO $$ BEGIN
  ALTER TABLE public.exchange_rates
    ADD CONSTRAINT exchange_rates_company_id_id_key UNIQUE (company_id, id);
EXCEPTION WHEN duplicate_table OR duplicate_object THEN NULL; END $$;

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
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, parent_department_id)
    REFERENCES public.departments (company_id, id) ON DELETE RESTRICT
);

ALTER TABLE public.fiscal_years
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Rename accounting_periods -> fiscal_periods if needed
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
    REFERENCES public.fiscal_years (company_id, id) ON DELETE CASCADE
);

ALTER TABLE public.fiscal_periods
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- -----------------------------------------------------------------------------
-- 3. GENERAL ACCOUNTING UPGRADES (posting_sequences, accounting_documents,
--    journal_entries, journal_entry_lines, audit_logs)
-- -----------------------------------------------------------------------------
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
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT
);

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

-- Rename journal_lines -> journal_entry_lines if needed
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

-- -----------------------------------------------------------------------------
-- 4. COMMERCIAL OPERATIONS & BANKING (customers, suppliers, sales_invoices,
--    sales_invoice_lines, purchase_invoices, purchase_invoice_lines,
--    bank_accounts, bank_transactions, receipts, payments)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  tax_number TEXT,
  commercial_registration TEXT,
  email TEXT,
  phone TEXT,
  billing_address TEXT,
  default_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  receivable_account_id UUID NOT NULL,
  credit_limit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, receivable_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  tax_number TEXT,
  commercial_registration TEXT,
  email TEXT,
  phone TEXT,
  remittance_address TEXT,
  default_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  payable_account_id UUID NOT NULL,
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, payable_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

DO $$ BEGIN
  ALTER TABLE public.journal_entry_lines
    ADD CONSTRAINT journal_entry_lines_company_id_customer_id_fkey
    FOREIGN KEY (company_id, customer_id) REFERENCES public.customers (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.journal_entry_lines
    ADD CONSTRAINT journal_entry_lines_company_id_supplier_id_fkey
    FOREIGN KEY (company_id, supplier_id) REFERENCES public.suppliers (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.sales_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  invoice_number TEXT NOT NULL,
  idempotency_key TEXT,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  subtotal_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (subtotal_transaction >= 0),
  tax_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (tax_transaction >= 0),
  total_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction >= 0),
  subtotal_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (subtotal_base >= 0),
  tax_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (tax_base >= 0),
  total_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base >= 0),
  settled_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (settled_transaction >= 0),
  status public.commercial_doc_status NOT NULL DEFAULT 'draft',
  posted_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (due_date >= invoice_date),
  CHECK (total_transaction = subtotal_transaction + tax_transaction),
  CHECK (total_base = subtotal_base + tax_base),
  CHECK (settled_transaction <= total_transaction),
  UNIQUE (company_id, id),
  UNIQUE (company_id, invoice_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.sales_invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  sales_invoice_id UUID NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number >= 1),
  description_en TEXT NOT NULL,
  description_ar TEXT,
  revenue_account_id UUID NOT NULL,
  tax_account_id UUID,
  cost_center_id UUID,
  project_id UUID,
  quantity NUMERIC(19, 4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (unit_price_transaction >= 0),
  tax_rate NUMERIC(9, 4) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  line_subtotal_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_subtotal_transaction >= 0),
  line_tax_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_tax_transaction >= 0),
  line_total_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_total_transaction >= 0),
  line_subtotal_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_subtotal_base >= 0),
  line_tax_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_tax_base >= 0),
  line_total_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_total_base >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (line_total_transaction = line_subtotal_transaction + line_tax_transaction),
  CHECK (line_total_base = line_subtotal_base + line_tax_base),
  UNIQUE (company_id, id),
  UNIQUE (company_id, sales_invoice_id, line_number),
  FOREIGN KEY (company_id, sales_invoice_id)
    REFERENCES public.sales_invoices (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, revenue_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, tax_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.purchase_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  invoice_number TEXT NOT NULL,
  supplier_reference_number TEXT,
  idempotency_key TEXT,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  subtotal_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (subtotal_transaction >= 0),
  tax_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (tax_transaction >= 0),
  total_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_transaction >= 0),
  subtotal_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (subtotal_base >= 0),
  tax_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (tax_base >= 0),
  total_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_base >= 0),
  settled_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (settled_transaction >= 0),
  status public.commercial_doc_status NOT NULL DEFAULT 'draft',
  posted_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (due_date >= invoice_date),
  CHECK (total_transaction = subtotal_transaction + tax_transaction),
  CHECK (total_base = subtotal_base + tax_base),
  CHECK (settled_transaction <= total_transaction),
  UNIQUE (company_id, id),
  UNIQUE (company_id, invoice_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, supplier_id)
    REFERENCES public.suppliers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.purchase_invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  purchase_invoice_id UUID NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number >= 1),
  description_en TEXT NOT NULL,
  description_ar TEXT,
  expense_or_asset_account_id UUID NOT NULL,
  tax_account_id UUID,
  cost_center_id UUID,
  project_id UUID,
  quantity NUMERIC(19, 4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (unit_price_transaction >= 0),
  tax_rate NUMERIC(9, 4) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  line_subtotal_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_subtotal_transaction >= 0),
  line_tax_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_tax_transaction >= 0),
  line_total_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_total_transaction >= 0),
  line_subtotal_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_subtotal_base >= 0),
  line_tax_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_tax_base >= 0),
  line_total_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (line_total_base >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (line_total_transaction = line_subtotal_transaction + line_tax_transaction),
  CHECK (line_total_base = line_subtotal_base + line_tax_base),
  UNIQUE (company_id, id),
  UNIQUE (company_id, purchase_invoice_id, line_number),
  FOREIGN KEY (company_id, purchase_invoice_id)
    REFERENCES public.purchase_invoices (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, expense_or_asset_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, tax_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  code TEXT NOT NULL,
  account_name_en TEXT NOT NULL,
  account_name_ar TEXT NOT NULL,
  bank_name_en TEXT NOT NULL,
  bank_name_ar TEXT,
  account_number TEXT,
  iban TEXT,
  swift_code TEXT,
  currency_code CHAR(3) NOT NULL REFERENCES public.currencies(code),
  gl_account_id UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, gl_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  bank_account_id UUID NOT NULL,
  transaction_date DATE NOT NULL,
  value_date DATE,
  reference_number TEXT,
  description TEXT NOT NULL,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  debit_amount_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (debit_amount_transaction >= 0),
  credit_amount_transaction NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (credit_amount_transaction >= 0),
  debit_amount_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (debit_amount_base >= 0),
  credit_amount_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (credit_amount_base >= 0),
  is_reconciled BOOLEAN NOT NULL DEFAULT false,
  reconciled_journal_entry_id UUID,
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT (debit_amount_transaction > 0 AND credit_amount_transaction > 0)),
  CHECK (debit_amount_transaction > 0 OR credit_amount_transaction > 0),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, bank_account_id)
    REFERENCES public.bank_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, reconciled_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  customer_id UUID NOT NULL,
  bank_account_id UUID NOT NULL,
  sales_invoice_id UUID,
  receipt_number TEXT NOT NULL,
  idempotency_key TEXT,
  receipt_date DATE NOT NULL,
  payment_method public.payment_method_type NOT NULL DEFAULT 'bank_transfer',
  reference_number TEXT,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  amount_transaction NUMERIC(19, 4) NOT NULL CHECK (amount_transaction > 0),
  amount_base NUMERIC(19, 4) NOT NULL CHECK (amount_base > 0),
  status public.commercial_doc_status NOT NULL DEFAULT 'draft',
  posted_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, receipt_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, bank_account_id)
    REFERENCES public.bank_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, sales_invoice_id)
    REFERENCES public.sales_invoices (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  supplier_id UUID NOT NULL,
  bank_account_id UUID NOT NULL,
  purchase_invoice_id UUID,
  payment_number TEXT NOT NULL,
  idempotency_key TEXT,
  payment_date DATE NOT NULL,
  payment_method public.payment_method_type NOT NULL DEFAULT 'bank_transfer',
  reference_number TEXT,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  amount_transaction NUMERIC(19, 4) NOT NULL CHECK (amount_transaction > 0),
  amount_base NUMERIC(19, 4) NOT NULL CHECK (amount_base > 0),
  status public.commercial_doc_status NOT NULL DEFAULT 'draft',
  posted_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, payment_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, supplier_id)
    REFERENCES public.suppliers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, bank_account_id)
    REFERENCES public.bank_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, purchase_invoice_id)
    REFERENCES public.purchase_invoices (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 5. COST ACCOUNTING & BUDGETING (cost_centers, projects, allocation_rules,
--    cost_allocations, budgets, budget_lines)
-- -----------------------------------------------------------------------------
ALTER TABLE public.cost_centers
  ADD COLUMN IF NOT EXISTS branch_id UUID,
  ADD COLUMN IF NOT EXISTS department_id UUID;

DO $$ BEGIN
  ALTER TABLE public.cost_centers
    ADD CONSTRAINT cost_centers_company_id_branch_id_fkey
    FOREIGN KEY (company_id, branch_id) REFERENCES public.branches (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.cost_centers
    ADD CONSTRAINT cost_centers_company_id_department_id_fkey
    FOREIGN KEY (company_id, department_id) REFERENCES public.departments (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS branch_id UUID;

DO $$ BEGIN
  ALTER TABLE public.projects
    ADD CONSTRAINT projects_company_id_branch_id_fkey
    FOREIGN KEY (company_id, branch_id) REFERENCES public.branches (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_company_id_customer_id_fkey;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_company_id_customer_id_fkey
  FOREIGN KEY (company_id, customer_id) REFERENCES public.customers (company_id, id) ON DELETE RESTRICT;

ALTER TABLE public.journal_entry_lines
  DROP CONSTRAINT IF EXISTS journal_lines_company_id_partner_id_fkey;

DO $$ BEGIN
  ALTER TABLE public.sales_invoice_lines
    ADD CONSTRAINT sales_invoice_lines_company_id_cost_center_id_fkey
    FOREIGN KEY (company_id, cost_center_id) REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.sales_invoice_lines
    ADD CONSTRAINT sales_invoice_lines_company_id_project_id_fkey
    FOREIGN KEY (company_id, project_id) REFERENCES public.projects (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.purchase_invoice_lines
    ADD CONSTRAINT purchase_invoice_lines_company_id_cost_center_id_fkey
    FOREIGN KEY (company_id, cost_center_id) REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.purchase_invoice_lines
    ADD CONSTRAINT purchase_invoice_lines_company_id_project_id_fkey
    FOREIGN KEY (company_id, project_id) REFERENCES public.projects (company_id, id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.allocation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  source_cost_center_id UUID NOT NULL,
  source_expense_account_id UUID,
  clearing_account_id UUID NOT NULL,
  allocation_basis public.allocation_basis_type NOT NULL DEFAULT 'fixed_percentage',
  target_distributions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, source_cost_center_id)
    REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, source_expense_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, clearing_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  allocation_rule_id UUID NOT NULL,
  allocation_number TEXT NOT NULL,
  idempotency_key TEXT,
  allocation_date DATE NOT NULL,
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  total_allocated_base NUMERIC(19, 4) NOT NULL CHECK (total_allocated_base > 0),
  status public.journal_status NOT NULL DEFAULT 'draft',
  posted_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, allocation_number),
  UNIQUE (company_id, idempotency_key),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, allocation_rule_id)
    REFERENCES public.allocation_rules (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  version_number SMALLINT NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  status public.budget_status NOT NULL DEFAULT 'draft',
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code, version_number),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.budget_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  budget_id UUID NOT NULL,
  fiscal_period_id UUID NOT NULL,
  account_id UUID NOT NULL,
  cost_center_id UUID,
  project_id UUID,
  department_id UUID,
  budgeted_debit_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (budgeted_debit_base >= 0),
  budgeted_credit_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (budgeted_credit_base >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT (budgeted_debit_base > 0 AND budgeted_credit_base > 0)),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, budget_id)
    REFERENCES public.budgets (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 6. PERFORMANCE INDEXES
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
-- 7. TRIGGERS, FUNCTIONS & POSTING ENGINE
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

  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_existing_reversal_id
    FROM public.journal_entries
    WHERE company_id = p_company_id
      AND idempotency_key = p_idempotency_key;

    IF v_existing_reversal_id IS NOT NULL THEN
      RETURN v_existing_reversal_id;
    END IF;
  END IF;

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

  UPDATE public.journal_entries
  SET status = 'posted'
  WHERE company_id = p_company_id
    AND id = v_new_entry_id;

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

-- -----------------------------------------------------------------------------
-- 8. ROW-LEVEL SECURITY (RLS) ACROSS ALL 26 TABLES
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
