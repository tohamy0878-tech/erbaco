-- =============================================================================
-- MODULE 4: COST ACCOUNTING & BUDGETING SCHEMA DESIGN
-- Tables: cost_centers, projects, allocation_rules, cost_allocations,
--         budgets, budget_lines
-- =============================================================================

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
  CREATE TYPE public.allocation_basis_type AS ENUM (
    'fixed_percentage', 'headcount', 'floor_area', 'direct_cost_ratio', 'revenue_ratio'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.budget_status AS ENUM (
    'draft', 'approved', 'active', 'superseded', 'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 4.1 Cost Centers (Hierarchical Cost/Profit Centers)
CREATE TABLE IF NOT EXISTS public.cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
  department_id UUID,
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
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, parent_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- 4.2 Projects (Projects, Events, Manufacturing Orders, Service Contracts)
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  branch_id UUID,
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
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, default_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- 4.3 Allocation Rules (Overhead & Shared Cost Distribution Rules)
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
  -- Array of { "target_cost_center_id": UUID, "target_project_id": UUID|null, "percentage": NUMERIC }
  target_distributions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, source_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, source_expense_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, clearing_account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT
);

-- 4.4 Cost Allocations (Executed Period Cost Allocation Runs)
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
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, allocation_rule_id)
    REFERENCES public.allocation_rules (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, posted_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id)
    ON DELETE RESTRICT
);

-- 4.5 Budgets (Per-Company Fiscal Year Budgets)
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
    REFERENCES public.fiscal_years (company_id, id)
    ON DELETE RESTRICT
);

-- 4.6 Budget Lines (Period-Level Dimensional Budget Allocations)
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
    REFERENCES public.budgets (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, account_id)
    REFERENCES public.chart_of_accounts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id)
    ON DELETE RESTRICT
);
