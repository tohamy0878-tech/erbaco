-- =============================================================================
-- MIGRATION 0006: FIXED ASSETS (IAS 16) & INTANGIBLE ASSETS (IAS 38) MODULES
-- =============================================================================
-- Adds multi-tenant, RLS-hardened sub-ledger tables for:
--   1. public.fixed_assets             (IAS 16 Property, Plant & Equipment Register)
--   2. public.fixed_asset_events       (Acquisitions, Depreciation, Impairment, Disposals)
--   3. public.intangible_assets        (IAS 38 Intangible Assets & Goodwill Register)
--   4. public.intangible_asset_events  (Acquisitions, Amortization, IAS 36 Impairment Tests, Disposals)
--
-- Safe to run multiple times (idempotent DDL + policies).
-- =============================================================================

BEGIN;

-- Extend journal_source_module enum if available
DO $$ BEGIN
  ALTER TYPE public.journal_source_module ADD VALUE IF NOT EXISTS 'fixed_assets';
  ALTER TYPE public.journal_source_module ADD VALUE IF NOT EXISTS 'intangible_assets';
EXCEPTION WHEN undefined_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. FIXED ASSETS REGISTER (IAS 16)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fixed_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  asset_code TEXT NOT NULL,
  serial_number TEXT,
  barcode TEXT,
  category TEXT NOT NULL CHECK (
    category IN (
      'land',
      'buildings',
      'machinery',
      'vehicles',
      'furniture',
      'computers',
      'office_equipment',
      'other'
    )
  ),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  branch_id UUID,
  department_id UUID,
  cost_center_id UUID,
  project_id UUID,
  supplier_id UUID,
  custodian_name TEXT,
  location TEXT,
  acquisition_date DATE NOT NULL,
  available_for_use_date DATE NOT NULL,
  acquisition_cost NUMERIC(19,4) NOT NULL CHECK (acquisition_cost > 0),
  salvage_value NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (salvage_value >= 0 AND salvage_value <= acquisition_cost),
  useful_life_months INTEGER NOT NULL DEFAULT 60 CHECK (useful_life_months >= 0),
  depreciation_method TEXT NOT NULL DEFAULT 'straight_line' CHECK (
    depreciation_method IN (
      'straight_line',
      'declining_balance',
      'units_of_production',
      'non_depreciable'
    )
  ),
  declining_rate_pct NUMERIC(8,4) NOT NULL DEFAULT 0 CHECK (declining_rate_pct >= 0 AND declining_rate_pct <= 100),
  total_expected_units NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (total_expected_units >= 0),
  units_consumed_to_date NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (units_consumed_to_date >= 0),
  accumulated_depreciation NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (accumulated_depreciation >= 0),
  accumulated_impairment NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (accumulated_impairment >= 0),
  net_book_value NUMERIC(19,4) NOT NULL CHECK (net_book_value >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN (
      'draft',
      'active',
      'under_maintenance',
      'fully_depreciated',
      'disposed',
      'written_off'
    )
  ),
  asset_account_id UUID NOT NULL,
  accumulated_dep_account_id UUID,
  dep_expense_account_id UUID,
  impairment_account_id UUID,
  acquisition_journal_entry_id UUID,
  disposal_date DATE,
  disposal_proceeds NUMERIC(19,4),
  disposal_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, asset_code),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, supplier_id)
    REFERENCES public.suppliers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, asset_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, accumulated_dep_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, dep_expense_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, impairment_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, acquisition_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, disposal_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 2. FIXED ASSET LIFECYCLE EVENTS (DEPRECIATION, IMPAIRMENT, DISPOSAL LEDGER)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fixed_asset_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fixed_asset_id UUID NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'acquisition',
      'depreciation',
      'impairment',
      'capital_improvement',
      'disposal',
      'transfer'
    )
  ),
  fiscal_year_id UUID,
  fiscal_period_id UUID,
  event_date DATE NOT NULL,
  amount_base NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (amount_base >= 0),
  recoverable_amount_base NUMERIC(19,4),
  units_consumed NUMERIC(19,4),
  accumulated_after NUMERIC(19,4) NOT NULL DEFAULT 0,
  nbv_after NUMERIC(19,4) NOT NULL DEFAULT 0,
  journal_entry_id UUID,
  reference_number TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, fixed_asset_id)
    REFERENCES public.fixed_assets (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

-- Prevent double depreciation of the same fixed asset in the same fiscal period
CREATE UNIQUE INDEX IF NOT EXISTS uq_fixed_asset_period_depreciation
  ON public.fixed_asset_events (company_id, fixed_asset_id, fiscal_period_id)
  WHERE event_type = 'depreciation' AND fiscal_period_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. INTANGIBLE ASSETS REGISTER (IAS 38 & IAS 36)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.intangible_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  asset_code TEXT NOT NULL,
  registration_number TEXT,
  category TEXT NOT NULL CHECK (
    category IN (
      'software',
      'license',
      'patent',
      'copyright',
      'trademark',
      'franchise',
      'goodwill',
      'other'
    )
  ),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  acquisition_mode TEXT NOT NULL DEFAULT 'purchased' CHECK (
    acquisition_mode IN (
      'purchased',
      'internally_developed',
      'business_combination'
    )
  ),
  useful_life_type TEXT NOT NULL DEFAULT 'finite' CHECK (
    useful_life_type IN ('finite', 'indefinite')
  ),
  branch_id UUID,
  department_id UUID,
  cost_center_id UUID,
  project_id UUID,
  supplier_id UUID,
  vendor_or_registrar TEXT,
  acquisition_date DATE NOT NULL,
  available_for_use_date DATE NOT NULL,
  expiry_or_renewal_date DATE,
  acquisition_cost NUMERIC(19,4) NOT NULL CHECK (acquisition_cost > 0),
  residual_value NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (residual_value >= 0 AND residual_value <= acquisition_cost),
  useful_life_months INTEGER NOT NULL DEFAULT 36 CHECK (useful_life_months >= 0),
  amortization_method TEXT NOT NULL DEFAULT 'straight_line' CHECK (
    amortization_method IN (
      'straight_line',
      'usage_based',
      'none_indefinite'
    )
  ),
  accumulated_amortization NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (accumulated_amortization >= 0),
  accumulated_impairment NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (accumulated_impairment >= 0),
  net_book_value NUMERIC(19,4) NOT NULL CHECK (net_book_value >= 0),
  last_impairment_test_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN (
      'draft',
      'active',
      'fully_amortized',
      'expired',
      'disposed',
      'impaired'
    )
  ),
  asset_account_id UUID NOT NULL,
  accumulated_amort_account_id UUID,
  amort_expense_account_id UUID,
  impairment_account_id UUID,
  acquisition_journal_entry_id UUID,
  disposal_date DATE,
  disposal_proceeds NUMERIC(19,4),
  disposal_journal_entry_id UUID,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, asset_code),
  CHECK (
    (category <> 'goodwill') OR (useful_life_type = 'indefinite' AND amortization_method = 'none_indefinite')
  ),
  CHECK (
    (useful_life_type <> 'indefinite') OR (amortization_method = 'none_indefinite')
  ),
  FOREIGN KEY (company_id, branch_id)
    REFERENCES public.branches (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, department_id)
    REFERENCES public.departments (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, supplier_id)
    REFERENCES public.suppliers (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, asset_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, accumulated_amort_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, amort_expense_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, impairment_account_id)
    REFERENCES public.chart_of_accounts (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, acquisition_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, disposal_journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

-- -----------------------------------------------------------------------------
-- 4. INTANGIBLE ASSET LIFECYCLE EVENTS (AMORTIZATION, IAS 36 TESTS, DISPOSALS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.intangible_asset_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  intangible_asset_id UUID NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'acquisition',
      'amortization',
      'impairment_test',
      'impairment_loss',
      'renewal',
      'disposal'
    )
  ),
  fiscal_year_id UUID,
  fiscal_period_id UUID,
  event_date DATE NOT NULL,
  amount_base NUMERIC(19,4) NOT NULL DEFAULT 0 CHECK (amount_base >= 0),
  recoverable_amount_base NUMERIC(19,4),
  accumulated_after NUMERIC(19,4) NOT NULL DEFAULT 0,
  nbv_after NUMERIC(19,4) NOT NULL DEFAULT 0,
  journal_entry_id UUID,
  reference_number TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, intangible_asset_id)
    REFERENCES public.intangible_assets (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, fiscal_year_id)
    REFERENCES public.fiscal_years (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, journal_entry_id)
    REFERENCES public.journal_entries (company_id, id) ON DELETE RESTRICT
);

-- Prevent double amortization of the same intangible asset in the same fiscal period
CREATE UNIQUE INDEX IF NOT EXISTS uq_intangible_asset_period_amortization
  ON public.intangible_asset_events (company_id, intangible_asset_id, fiscal_period_id)
  WHERE event_type = 'amortization' AND fiscal_period_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. PERFORMANCE INDEXES
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_fixed_assets_company_status
  ON public.fixed_assets (company_id, status, category);
CREATE INDEX IF NOT EXISTS idx_fixed_asset_events_company_asset_date
  ON public.fixed_asset_events (company_id, fixed_asset_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_intangible_assets_company_status
  ON public.intangible_assets (company_id, status, category, useful_life_type);
CREATE INDEX IF NOT EXISTS idx_intangible_asset_events_company_asset_date
  ON public.intangible_asset_events (company_id, intangible_asset_id, event_date DESC);

-- -----------------------------------------------------------------------------
-- 6. MULTI-TENANT ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t_name TEXT;
  asset_tables TEXT[] := ARRAY[
    'fixed_assets',
    'fixed_asset_events',
    'intangible_assets',
    'intangible_asset_events'
  ];
BEGIN
  FOREACH t_name IN ARRAY asset_tables
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t_name);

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
