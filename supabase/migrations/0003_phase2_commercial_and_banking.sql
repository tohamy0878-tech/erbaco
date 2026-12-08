-- =============================================================================
-- DRAFT MIGRATION 0003: PHASE 2 COMMERCIAL OPERATIONS & BANKING
-- =============================================================================
-- Creates: customers, suppliers, sales_invoices, sales_invoice_lines,
--          purchase_invoices, purchase_invoice_lines, bank_accounts,
--          bank_transactions, receipts, payments
-- =============================================================================

BEGIN;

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

-- 1. Customers (AR Master)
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
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

-- 2. Suppliers (AP Master)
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
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

-- Link journal_entry_lines to customers & suppliers via composite FKs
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

-- 3. Sales Invoices & Lines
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

-- 4. Purchase Invoices & Lines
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

-- 5. Bank Accounts & Bank Transactions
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

-- 6. Receipts & Payments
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

COMMIT;
