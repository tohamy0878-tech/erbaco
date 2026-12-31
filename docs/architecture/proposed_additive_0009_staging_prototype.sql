-- =============================================================================
-- PROPOSAL ONLY — NOT APPLIED TO LIVE DATABASE — NOT PRODUCTION AUTHORIZATION
-- -----------------------------------------------------------------------------
-- Proposed Additive Migration 0009 (WS-21 Technical Architecture Proposal):
--   1. public.ifms_external_inventory_events  (EXT-01..EXT-07 Staging & Quarantine — NO GL Posting)
--   2. public.ifms_production_orders          (Internal Production WIP Cost Build-up Prototype)
--   3. public.ifms_payroll_worksheets         (Actual Hours Traceability — OD-03 / OD-06 / LAB-05)
--   4. public.ifms_payroll_worksheet_lines    (Employee × Cost Center × Activity × Optional Project)
--   5. public.ifms_product_activities         (Product × Activity M:N — NO Cost Center on Product!)
--   6. Additive enum compatibility values on public.project_status (NEVER drops 'planning')
--
-- Governance Boundary:
--   * Strictly additive: zero DROP TABLE, zero RENAME COLUMN, zero destructive edits.
--   * External inventory sends movements, quantities, and valuation amounts ONLY — NEVER journals.
--   * Dependent GL postings remain HELD pending closure of G-08..G-15, G-45..G-50.
-- =============================================================================

-- 1. Non-breaking additive enum expansion for Project Status (Update 3: Draft..Closed)
-- Preserves existing 'planning' value for 100% backward compatibility with existing rows.
ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS 'draft';
ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS 'planned';
ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS 'closed';

-- 2. External Inventory Interface Event Staging & Quarantine (OD-INV-03, G-10..G-15)
-- Explicitly stores movement/quantity/valuation payload ONLY; NEVER accepts journal entries.
CREATE TABLE IF NOT EXISTS public.ifms_external_inventory_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  external_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('EXT-01', 'EXT-02', 'EXT-04', 'EXT-05', 'EXT-06', 'EXT-07')
  ),
  source_document_number TEXT NOT NULL,
  item_sku_code TEXT NOT NULL CHECK (item_sku_code ~ '^SKU-[0-9]{6}$'),
  warehouse_code TEXT NOT NULL,
  production_order_code TEXT,
  event_date DATE NOT NULL,
  quantity NUMERIC(19, 4) NOT NULL,
  uom TEXT NOT NULL,
  unit_valuation_amount NUMERIC(19, 4),
  total_valuation_amount NUMERIC(19, 4),
  currency_code CHAR(3) NOT NULL REFERENCES public.currencies(code),
  accounting_classification TEXT CHECK (
    accounting_classification IS NULL OR accounting_classification IN ('AC01', 'AC02', 'AC03', 'AC04')
  ),
  -- Strictly rejects any payload attempting to send journal lines from External Inventory (OD-INV-03)
  contains_prohibited_journal_payload BOOLEAN NOT NULL DEFAULT false
    CHECK (contains_prohibited_journal_payload = false),
  processing_status TEXT NOT NULL DEFAULT 'staged_non_posting' CHECK (
    processing_status IN (
      'staged_non_posting',
      'quarantined_duplicate',
      'quarantined_validation_error',
      'reconciled_awaiting_policy_gate'
    )
  ),
  quarantine_reason TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Mandatory Idempotency Constraint: same external event can NEVER be processed twice
  UNIQUE (company_id, external_event_id)
);

-- 3. Internal Production Orders & WIP Cost Build-Up (IFMS-Owned, Non-Posting Prototype)
CREATE TABLE IF NOT EXISTS public.ifms_production_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL,
  finished_item_sku TEXT NOT NULL CHECK (finished_item_sku ~ '^SKU-[0-9]{6}$'),
  cost_center_id UUID NOT NULL,
  activity_code TEXT NOT NULL DEFAULT '202' CHECK (activity_code = '202'),
  planned_quantity NUMERIC(19, 4) NOT NULL CHECK (planned_quantity > 0),
  completed_quantity NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (completed_quantity >= 0),
  accumulated_material_cost_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (accumulated_material_cost_base >= 0),
  -- Direct Labor & Overhead buckets remain 0.0000 / HELD until G-09 and G-11 are closed
  accumulated_direct_labor_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (accumulated_direct_labor_base >= 0),
  accumulated_overhead_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (accumulated_overhead_base >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'released', 'in_progress', 'completed_pending_receipt', 'closed', 'cancelled')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, order_code),
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- 4. Payroll Work Sheet Actual-Hours Traceability (OD-03, OD-06, LAB-05 — Non-Posting while G-08/G-09 HOLD)
CREATE TABLE IF NOT EXISTS public.ifms_payroll_worksheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  fiscal_period_id UUID NOT NULL,
  worksheet_number TEXT NOT NULL,
  original_total_labor_cost_base NUMERIC(19, 4) NOT NULL CHECK (original_total_labor_cost_base >= 0),
  distributed_cost_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (distributed_cost_base >= 0),
  undistributed_cost_base NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (undistributed_cost_base >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved_non_posting')),
  created_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  approved_by UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Mandatory PAY/PA & OD-06 Reconciliation Invariant:
  CHECK (original_total_labor_cost_base = distributed_cost_base + undistributed_cost_base),
  -- SOD-08 Maker != Approver when approved
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  UNIQUE (company_id, id),
  UNIQUE (company_id, worksheet_number),
  FOREIGN KEY (company_id, fiscal_period_id)
    REFERENCES public.fiscal_periods (company_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.ifms_payroll_worksheet_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  worksheet_id UUID NOT NULL,
  employee_ref TEXT NOT NULL,
  original_cost_center_id UUID NOT NULL,
  target_cost_center_id UUID NOT NULL,
  activity_code TEXT,
  project_id UUID,
  production_order_code TEXT,
  approved_actual_hours NUMERIC(10, 2) NOT NULL CHECK (approved_actual_hours > 0),
  allocated_cost_base NUMERIC(19, 4) NOT NULL CHECK (allocated_cost_base >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (company_id, worksheet_id)
    REFERENCES public.ifms_payroll_worksheets (company_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (company_id, original_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, target_cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id)
    ON DELETE RESTRICT
);

-- 5. Product × Activity M:N Relationship with Effective Dates (Approved Reference PDF §5)
-- NOTE: Intentionally omits cost_center_id because Cost Center must NEVER be fixed on Product Master!
CREATE TABLE IF NOT EXISTS public.ifms_product_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  product_sku_code TEXT NOT NULL CHECK (product_sku_code ~ '^SKU-[0-9]{6}$'),
  activity_code TEXT NOT NULL CHECK (activity_code ~ '^[0-9]{3}$'),
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  UNIQUE (company_id, product_sku_code, activity_code, effective_from)
);
