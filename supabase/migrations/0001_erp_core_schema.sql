-- =============================================================================
-- MULTI-COMPANY ACCOUNTING & FINANCIAL MANAGEMENT ERP
-- SUPABASE POSTGRESQL 17 CORE SCHEMA, CONSTRAINTS, TRIGGERS & RLS POLICIES
-- =============================================================================
-- Safe to run directly in the Supabase SQL Editor (Idempotent).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. EXTENSIONS
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -----------------------------------------------------------------------------
-- 2. ENUMERATED TYPES
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.business_activity_type AS ENUM (
    'services', 'trading', 'manufacturing', 'projects', 'events'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.company_role AS ENUM (
    'owner', 'company_admin', 'chief_accountant', 'accountant',
    'project_manager', 'auditor', 'viewer'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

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
  CREATE TYPE public.fiscal_year_status AS ENUM ('draft', 'open', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.accounting_period_status AS ENUM ('open', 'soft_closed', 'locked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.partner_type AS ENUM ('customer', 'supplier', 'both');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.project_kind AS ENUM (
    'project', 'event', 'manufacturing_order', 'service_contract'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.project_status AS ENUM (
    'planning', 'active', 'on_hold', 'completed', 'cancelled'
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
    'cash_bank', 'inventory_manufacturing', 'projects_events', 'period_closing'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 3. ISO-4217 CURRENCIES REFERENCE TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.currencies (
  code CHAR(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  symbol TEXT NOT NULL,
  decimal_places SMALLINT NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 4),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.currencies (code, name_en, name_ar, symbol, decimal_places)
VALUES
  ('SAR', 'Saudi Riyal', 'ريال سعودي', 'ر.س', 2),
  ('EGP', 'Egyptian Pound', 'جنيه مصري', 'ج.م', 2),
  ('AED', 'UAE Dirham', 'درهم إماراتي', 'د.إ', 2),
  ('USD', 'US Dollar', 'دولار أمريكي', '$', 2),
  ('EUR', 'Euro', 'يورو', '€', 2),
  ('GBP', 'British Pound', 'جنيه إسترليني', '£', 2),
  ('KWD', 'Kuwaiti Dinar', 'دينار كويتي', 'د.ك', 3),
  ('QAR', 'Qatari Riyal', 'ريال قطري', 'ر.ق', 2),
  ('BHD', 'Bahraini Dinar', 'دينار بحريني', 'د.ب', 3),
  ('OMR', 'Omani Rial', 'ريال عماني', 'ر.ع', 3)
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. COMPANIES (LEGALLY INDEPENDENT ENTITIES) & MEMBERSHIPS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  legal_name_en TEXT NOT NULL,
  legal_name_ar TEXT NOT NULL,
  business_activity public.business_activity_type NOT NULL DEFAULT 'services',
  secondary_activities public.business_activity_type[] NOT NULL DEFAULT '{}',
  tax_registration_number TEXT,
  commercial_registration TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'SA',
  base_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  reporting_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.company_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role public.company_role NOT NULL DEFAULT 'viewer',
  permissions TEXT[] NOT NULL DEFAULT '{}',
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, company_id)
);

-- -----------------------------------------------------------------------------
-- 5. EXCHANGE RATES (PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  from_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  to_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  rate_date DATE NOT NULL,
  exchange_rate NUMERIC(19, 8) NOT NULL CHECK (exchange_rate > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, from_currency, to_currency, rate_date)
);

-- -----------------------------------------------------------------------------
-- 6. CHART OF ACCOUNTS (HIERARCHICAL, PER COMPANY)
-- -----------------------------------------------------------------------------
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
  level SMALLINT NOT NULL DEFAULT 1 CHECK (level >= 1),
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

-- -----------------------------------------------------------------------------
-- 7. FISCAL YEARS & ACCOUNTING PERIODS (PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fiscal_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status public.fiscal_year_status NOT NULL DEFAULT 'draft',
  retained_earnings_account_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, retained_earnings_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.accounting_periods (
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, fiscal_year_id, period_number),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE CASCADE
);

-- -----------------------------------------------------------------------------
-- 8. COST CENTERS (HIERARCHICAL, PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  parent_cost_center_id UUID,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  is_postable BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, parent_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 9. CUSTOMERS & SUPPLIERS / BUSINESS PARTNERS (PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  partner_type public.partner_type NOT NULL DEFAULT 'customer',
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  tax_number TEXT,
  email TEXT,
  phone TEXT,
  default_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  receivable_account_id UUID,
  payable_account_id UUID,
  credit_limit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  payment_terms_days INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms_days >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, receivable_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, payable_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 10. PROJECTS, EVENTS & MANUFACTURING ORDERS (PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  project_kind public.project_kind NOT NULL DEFAULT 'project',
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  customer_id UUID,
  default_cost_center_id UUID,
  contract_value NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (contract_value >= 0),
  budget_cost NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (budget_cost >= 0),
  currency_code CHAR(3) NOT NULL REFERENCES public.currencies(code),
  start_date DATE NOT NULL,
  end_date DATE,
  status public.project_status NOT NULL DEFAULT 'planning',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.business_partners (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, default_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 11. GENERAL LEDGER JOURNAL ENTRIES & DOUBLE-ENTRY LINES (PER COMPANY)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_year_id UUID NOT NULL,
  accounting_period_id UUID NOT NULL,
  entry_number TEXT NOT NULL,
  entry_date DATE NOT NULL,
  posting_date DATE NOT NULL,
  source_module public.journal_source_module NOT NULL DEFAULT 'manual_gl',
  reference_number TEXT,
  description_en TEXT NOT NULL,
  description_ar TEXT,
  status public.journal_status NOT NULL DEFAULT 'draft',
  reversed_entry_id UUID,
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  posted_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, entry_number),
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, accounting_period_id)
    REFERENCES public.accounting_periods (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, reversed_entry_id)
    REFERENCES public.journal_entries (company_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  journal_entry_id UUID NOT NULL,
  line_number INTEGER NOT NULL CHECK (line_number >= 1),
  account_id UUID NOT NULL,
  description TEXT,
  partner_id UUID,
  cost_center_id UUID,
  project_id UUID,
  transaction_currency CHAR(3) NOT NULL REFERENCES public.currencies(code),
  exchange_rate NUMERIC(19, 8) NOT NULL DEFAULT 1.00000000 CHECK (exchange_rate > 0),
  transaction_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (transaction_debit >= 0),
  transaction_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (transaction_credit >= 0),
  functional_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (functional_debit >= 0),
  functional_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (functional_credit >= 0),
  reporting_debit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (reporting_debit >= 0),
  reporting_credit NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (reporting_credit >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Strict Single-Sided Non-Zero Line Constraint
  CHECK (NOT (functional_debit > 0 AND functional_credit > 0)),
  CHECK (functional_debit > 0 OR functional_credit > 0),
  CHECK (NOT (transaction_debit > 0 AND transaction_credit > 0)),
  UNIQUE (company_id, journal_entry_id, line_number),
  FOREIGN KEY (company_id, journal_entry_id)
    REFERENCES public.journal_entries (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, partner_id)
    REFERENCES public.business_partners (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id)
    ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 12. PERFORMANCE INDEXES FOR MULTI-COMPANY QUERIES & FINANCIAL STATEMENTS
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_company_memberships_user ON public.company_memberships (user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_company_memberships_company ON public.company_memberships (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_coa_company_class ON public.chart_of_accounts (company_id, account_class, is_postable);
CREATE INDEX IF NOT EXISTS idx_coa_company_parent ON public.chart_of_accounts (company_id, parent_account_id);
CREATE INDEX IF NOT EXISTS idx_periods_company_dates ON public.accounting_periods (company_id, start_date, end_date, status);
CREATE INDEX IF NOT EXISTS idx_partners_company_type ON public.business_partners (company_id, partner_type, is_active);
CREATE INDEX IF NOT EXISTS idx_projects_company_status ON public.projects (company_id, project_kind, status);
CREATE INDEX IF NOT EXISTS idx_journal_entries_company_period ON public.journal_entries (company_id, accounting_period_id, status, posting_date);
CREATE INDEX IF NOT EXISTS idx_journal_lines_company_account ON public.journal_lines (company_id, account_id, journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_company_cost_center ON public.journal_lines (company_id, cost_center_id) WHERE cost_center_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_lines_company_project ON public.journal_lines (company_id, project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_journal_lines_company_partner ON public.journal_lines (company_id, partner_id) WHERE partner_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 13. DOUBLE-ENTRY BALANCE & PERIOD LOCK ENFORCEMENT TRIGGER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_journal_posting_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_period_status public.accounting_period_status;
  v_line_count INTEGER;
  v_total_debit NUMERIC(19, 4);
  v_total_credit NUMERIC(19, 4);
  v_non_postable_count INTEGER;
BEGIN
  -- Prevent deleting posted or reversed entries
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('posted', 'reversed') THEN
      RAISE EXCEPTION 'Immutable Ledger Violation: Cannot delete a % journal entry (%).', OLD.status, OLD.entry_number;
    END IF;
    RETURN OLD;
  END IF;

  -- Prevent mutating an already posted entry (only transition to 'reversed' is permitted)
  IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status <> 'reversed' THEN
    RAISE EXCEPTION 'Immutable Ledger Violation: Posted journal entry (%) cannot be modified. Create a reversal entry instead.', OLD.entry_number;
  END IF;

  -- When posting a journal entry, verify accounting period and double-entry balance
  IF NEW.status = 'posted' AND (TG_OP = 'INSERT' OR OLD.status <> 'posted') THEN
    SELECT status INTO v_period_status
    FROM public.accounting_periods
    WHERE company_id = NEW.company_id
      AND id = NEW.accounting_period_id;

    IF v_period_status IS NULL THEN
      RAISE EXCEPTION 'Accounting period not found for company.';
    END IF;

    IF v_period_status = 'locked' THEN
      RAISE EXCEPTION 'Period Lock Violation: Accounting period is permanently locked.';
    END IF;

    SELECT
      COUNT(*),
      COALESCE(SUM(functional_debit), 0),
      COALESCE(SUM(functional_credit), 0)
    INTO v_line_count, v_total_debit, v_total_credit
    FROM public.journal_lines
    WHERE company_id = NEW.company_id
      AND journal_entry_id = NEW.id;

    IF v_line_count < 2 THEN
      RAISE EXCEPTION 'Double-Entry Violation: Journal entry (%) must contain at least 2 lines before posting.', NEW.entry_number;
    END IF;

    IF v_total_debit <= 0 OR v_total_Debit <> v_total_credit THEN
      RAISE EXCEPTION 'Unbalanced Journal Violation: Total Debit (%) does not equal Total Credit (%) for entry (%).',
        v_total_debit, v_total_credit, NEW.entry_number;
    END IF;

    -- Verify all accounts are postable leaf accounts
    SELECT COUNT(*) INTO v_non_postable_count
    FROM public.journal_lines jl
    JOIN public.chart_of_accounts coa
      ON coa.company_id = jl.company_id AND coa.id = jl.account_id
    WHERE jl.company_id = NEW.company_id
      AND jl.journal_entry_id = NEW.id
      AND (coa.is_postable = false OR coa.is_active = false);

    IF v_non_postable_count > 0 THEN
      RAISE EXCEPTION 'Chart of Accounts Violation: Journal entry (%) references non-postable header or inactive accounts.', NEW.entry_number;
    END IF;

    NEW.posted_at := COALESCE(NEW.posted_at, now());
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
-- 14. ROW-LEVEL SECURITY (RLS) HELPER FUNCTIONS & POLICIES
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

-- Enable RLS across all ERP tables
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_lines ENABLE ROW LEVEL SECURITY;

-- Currencies: readable by all authenticated & anon users
DROP POLICY IF EXISTS "currencies_select_all" ON public.currencies;
CREATE POLICY "currencies_select_all"
  ON public.currencies FOR SELECT
  USING (true);

-- Companies policies
DROP POLICY IF EXISTS "companies_select_member" ON public.companies;
CREATE POLICY "companies_select_member"
  ON public.companies FOR SELECT
  TO authenticated
  USING (public.user_has_company_access(id) OR created_by = auth.uid());

DROP POLICY IF EXISTS "companies_insert_authenticated" ON public.companies;
CREATE POLICY "companies_insert_authenticated"
  ON public.companies FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "companies_update_admin" ON public.companies;
CREATE POLICY "companies_update_admin"
  ON public.companies FOR UPDATE
  TO authenticated
  USING (public.user_has_company_write_access(id));

-- Company Memberships policies
DROP POLICY IF EXISTS "memberships_select_own_or_company" ON public.company_memberships;
CREATE POLICY "memberships_select_own_or_company"
  ON public.company_memberships FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.user_has_company_access(company_id));

DROP POLICY IF EXISTS "memberships_insert_owner" ON public.company_memberships;
CREATE POLICY "memberships_insert_owner"
  ON public.company_memberships FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR public.user_has_company_write_access(company_id)
  );

-- Macro policies for company-isolated operational & financial tables
DO $$
DECLARE
  t_name TEXT;
  scoped_tables TEXT[] := ARRAY[
    'exchange_rates',
    'chart_of_accounts',
    'fiscal_years',
    'accounting_periods',
    'cost_centers',
    'business_partners',
    'projects',
    'journal_entries',
    'journal_lines'
  ];
BEGIN
  FOREACH t_name IN ARRAY scoped_tables
  LOOP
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
  END LOOP;
END $$;

COMMIT;
