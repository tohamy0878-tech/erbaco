-- =============================================================================
-- MIGRATION 0007: IFMS APPROVED COST CENTERS, ACTIVITIES & ANALYTICAL DIMENSIONS
-- -----------------------------------------------------------------------------
-- Aligns PostgreSQL schema with IFMS Antigravity Design Package v0.1 (2026-12-26):
--   * 02_Cost_Centers_Activities_Analytical_Dimensions_Approved_Reference.pdf
--   * 03_Analytical_Dimension_Rules_F13_Rev7.docx (OD-01 to OD-07)
--   * 04_Activity_Dimension_Matrix_F13_Rev7_1.xlsx
--   * 05_Project_Reference_Register_v115_Update123.xlsx (Updates 1–22, 88–101)
--
-- Non-breaking & idempotent: safe to run multiple times on Supabase PostgreSQL 17.
-- =============================================================================

-- 1. Enums for Academic Year lifecycle (Update 5) & School Participation Status (Update 18)
DO $$ BEGIN
  CREATE TYPE public.academic_year_status AS ENUM (
    'draft', 'planned', 'active', 'on_hold', 'completed', 'closed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.school_participation_status AS ENUM (
    'PS01', 'PS02', 'PS03', 'PS04', 'PS05', 'PS06'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Approved Independent Activities Master (101–106, 201–204, 301–303, 401–404)
CREATE TABLE IF NOT EXISTS public.ifms_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  cost_center_id UUID NOT NULL,
  code TEXT NOT NULL CHECK (code ~ '^[0-9]{3}$'),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  purpose_ar TEXT,
  purpose_en TEXT,
  authority_reference TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, cost_center_id)
    REFERENCES public.cost_centers (company_id, id)
    ON DELETE RESTRICT
);

-- 3. Approved Reference Code Sets (ST, IN, RD, CT, AC, PS, PURPOSE, LAB_STATE)
CREATE TABLE IF NOT EXISTS public.ifms_reference_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  group_code TEXT NOT NULL CHECK (
    group_code IN ('ST', 'IN', 'RD', 'CT', 'AC', 'PS', 'PURPOSE', 'LAB_STATE')
  ),
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  authority_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, group_code, code)
);

-- 4. Company-Wide Academic Year Master (Updates 4–15: strictly AYYYYY-YYYY, independent of Fiscal Year)
CREATE TABLE IF NOT EXISTS public.academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^AY[0-9]{4}-[0-9]{4}$'),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status public.academic_year_status NOT NULL DEFAULT 'draft',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date > start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code)
);

-- 5. Schools Master (SCH-000001) — Independent from Academic Year (Update 7)
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^SCH-[0-9]{6}$'),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  customer_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE RESTRICT
);

-- 6. School × Academic Year M:N Participation Bridge (Updates 7, 16, 17, 18)
CREATE TABLE IF NOT EXISTS public.school_academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  school_id UUID NOT NULL,
  academic_year_id UUID NOT NULL,
  participation_start_date DATE NOT NULL,
  participation_end_date DATE NOT NULL,
  participation_status public.school_participation_status NOT NULL DEFAULT 'PS01',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (participation_end_date > participation_start_date),
  UNIQUE (company_id, school_id, academic_year_id),
  FOREIGN KEY (company_id, school_id)
    REFERENCES public.schools (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, academic_year_id)
    REFERENCES public.academic_years (company_id, id)
    ON DELETE RESTRICT
);

-- 7. Courses Master (CRS-000001, CT01 TOT / CT02 Student Courses)
CREATE TABLE IF NOT EXISTS public.ifms_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^CRS-[0-9]{6}$'),
  course_type_code TEXT NOT NULL CHECK (course_type_code IN ('CT01', 'CT02')),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code)
);

-- 8. Contracts Master (CTR-000001) + M:N Bridges (Updates 8 & 101)
CREATE TABLE IF NOT EXISTS public.ifms_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL CHECK (code ~ '^CTR-[0-9]{6}$'),
  customer_id UUID,
  school_id UUID,
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  total_contract_value NUMERIC(19, 4) NOT NULL DEFAULT 0 CHECK (total_contract_value >= 0),
  currency_code CHAR(3) NOT NULL REFERENCES public.currencies(code),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date),
  UNIQUE (company_id, id),
  UNIQUE (company_id, code),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, school_id)
    REFERENCES public.schools (company_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.contract_academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL,
  academic_year_id UUID NOT NULL,
  period_start_date DATE,
  period_end_date DATE,
  annual_allocated_value NUMERIC(19, 4) CHECK (annual_allocated_value IS NULL OR annual_allocated_value >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, contract_id, academic_year_id),
  FOREIGN KEY (company_id, contract_id)
    REFERENCES public.ifms_contracts (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, academic_year_id)
    REFERENCES public.academic_years (company_id, id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.project_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  contract_id UUID NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, project_id, contract_id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects (company_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (company_id, contract_id)
    REFERENCES public.ifms_contracts (company_id, id)
    ON DELETE RESTRICT
);

-- 9. Optional non-breaking analytical dimension columns on projects & journal_entry_lines
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS activity_code TEXT,
  ADD COLUMN IF NOT EXISTS project_purpose TEXT CHECK (project_purpose IS NULL OR project_purpose IN ('INT', 'EXT')),
  ADD COLUMN IF NOT EXISTS project_classification TEXT CHECK (project_classification IS NULL OR project_classification IN ('RD01', 'RD02')),
  ADD COLUMN IF NOT EXISTS original_project_id UUID,
  ADD COLUMN IF NOT EXISTS course_code TEXT;

ALTER TABLE public.journal_entry_lines
  ADD COLUMN IF NOT EXISTS activity_code TEXT,
  ADD COLUMN IF NOT EXISTS school_code TEXT,
  ADD COLUMN IF NOT EXISTS academic_year_code TEXT,
  ADD COLUMN IF NOT EXISTS contract_code TEXT,
  ADD COLUMN IF NOT EXISTS course_code TEXT,
  ADD COLUMN IF NOT EXISTS course_type_code TEXT,
  ADD COLUMN IF NOT EXISTS support_type_code TEXT,
  ADD COLUMN IF NOT EXISTS inspection_type_code TEXT,
  ADD COLUMN IF NOT EXISTS project_classification_code TEXT,
  ADD COLUMN IF NOT EXISTS product_sku_code TEXT;

-- 10. Multi-Company Row Level Security (RLS) on all newly added tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'ifms_activities',
    'ifms_reference_codes',
    'academic_years',
    'schools',
    'school_academic_years',
    'ifms_courses',
    'ifms_contracts',
    'contract_academic_years',
    'project_contracts'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_select_company', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (public.user_has_company_access(company_id));',
      tbl || '_select_company', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_insert_company', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (public.user_has_company_write_access(company_id));',
      tbl || '_insert_company', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_update_company', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (public.user_has_company_write_access(company_id)) WITH CHECK (public.user_has_company_write_access(company_id));',
      tbl || '_update_company', tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_delete_company', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (public.user_has_company_admin_access(company_id));',
      tbl || '_delete_company', tbl
    );
  END LOOP;
END $$;
