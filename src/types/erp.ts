/**
 * Core Domain Contracts for the Multi-Company Accounting & Financial Management ERP.
 */

export type Locale = "ar" | "en";
export type Direction = "rtl" | "ltr";

export type BusinessActivityType =
  | "services"
  | "trading"
  | "manufacturing"
  | "projects"
  | "events";

/**
 * Underlying PostgreSQL `public.company_role` enum values.
 */
export type DbCompanyRole =
  | "owner"
  | "company_admin"
  | "chief_accountant"
  | "accountant"
  | "project_manager"
  | "auditor"
  | "viewer";

/**
 * Phase 3 Canonical Business Roles exposed in the ERP UI and RBAC engine:
 * - organization_admin -> Organization Administrator (مدير المنظمة) [DB: owner]
 * - company_admin      -> Company Administrator (مدير الشركة) [DB: company_admin]
 * - finance_manager    -> Finance Manager (المدير المالي) [DB: chief_accountant]
 * - accountant         -> Accountant (محاسب عام) [DB: accountant]
 * - cost_accountant    -> Cost Accountant (محاسب تكاليف) [DB: project_manager]
 * - viewer             -> Viewer (مستعرض) [DB: viewer / auditor]
 */
export type ErpBusinessRole =
  | "organization_admin"
  | "company_admin"
  | "finance_manager"
  | "accountant"
  | "cost_accountant"
  | "viewer";

export type CompanyRole = DbCompanyRole;

export type ErpPermission =
  | "company.manage"
  | "branch.manage"
  | "fiscal.manage"
  | "memberships.manage"
  | "coa.manage"
  | "coa.view"
  | "gl.create_draft"
  | "gl.approve"
  | "gl.post"
  | "gl.reverse"
  | "sales.manage"
  | "purchases.manage"
  | "treasury.manage"
  | "cost_accounting.manage"
  | "assets.manage"
  | "reports.view"
  | "settings.manage";

export interface Currency {
  code: string;
  name_en: string;
  name_ar: string;
  symbol: string;
  decimal_places: number;
  is_active: boolean;
}

export interface ExchangeRate {
  id: string;
  company_id: string;
  from_currency: string;
  to_currency: string;
  rate_date: string;
  exchange_rate: string;
  source: string;
  created_at: string;
}

export interface Company {
  id: string;
  code: string;
  name_en: string;
  name_ar: string;
  legal_name_en: string;
  legal_name_ar: string;
  business_activity: BusinessActivityType;
  secondary_activities: BusinessActivityType[];
  tax_registration_number: string | null;
  commercial_registration: string | null;
  country_code: string;
  base_currency: string;
  reporting_currency: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyMembership {
  id: string;
  user_id: string;
  company_id: string;
  role: DbCompanyRole;
  permissions: string[];
  is_default: boolean;
  is_active: boolean;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
  company?: Company;
}

export interface Branch {
  id: string;
  company_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  city: string | null;
  address: string | null;
  is_headquarters: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  branch_id: string | null;
  parent_department_id: string | null;
  code: string;
  name_en: string;
  name_ar: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type FiscalYearStatus = "draft" | "open" | "closed";
export type AccountingPeriodStatus = "open" | "soft_closed" | "locked";

export interface FiscalYear {
  id: string;
  company_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  start_date: string;
  end_date: string;
  status: FiscalYearStatus;
  retained_earnings_account_id: string | null;
  closed_at?: string | null;
  closed_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FiscalPeriod {
  id: string;
  company_id: string;
  fiscal_year_id: string;
  period_number: number;
  name_en: string;
  name_ar: string;
  start_date: string;
  end_date: string;
  status: AccountingPeriodStatus;
  is_adjustment_period: boolean;
  locked_at?: string | null;
  locked_by?: string | null;
}

export type AccountingPeriod = FiscalPeriod;

export type AccountClass =
  | "asset"
  | "liability"
  | "equity"
  | "revenue"
  | "cogs"
  | "expense";

export type NormalBalance = "debit" | "credit";

export type SubLedgerControlType =
  | "none"
  | "accounts_receivable"
  | "accounts_payable"
  | "bank_cash"
  | "tax_control"
  | "inventory"
  | "work_in_progress";

export interface ChartOfAccountNode {
  id: string;
  company_id: string;
  parent_account_id: string | null;
  account_code: string;
  name_en: string;
  name_ar: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  sub_ledger_type: SubLedgerControlType;
  level: number;
  is_postable: boolean;
  requires_cost_center: boolean;
  requires_project: boolean;
  requires_partner: boolean;
  currency_code: string | null;
  is_active: boolean;
}

export type PartnerType = "customer" | "supplier" | "both";

export interface BusinessPartner {
  id: string;
  company_id: string;
  code: string;
  partner_type: PartnerType;
  name_en: string;
  name_ar: string;
  tax_number: string | null;
  default_currency: string;
  receivable_account_id: string | null;
  payable_account_id: string | null;
  credit_limit: string;
  payment_terms_days: number;
  is_active: boolean;
}

export interface CostCenter {
  id: string;
  company_id: string;
  branch_id?: string | null;
  department_id?: string | null;
  parent_cost_center_id: string | null;
  code: string;
  name_en: string;
  name_ar: string;
  is_postable: boolean;
  is_active: boolean;
}

export type ProjectKind =
  | "project"
  | "event"
  | "manufacturing_order"
  | "service_contract";

export type ProjectStatus =
  | "planning"
  | "active"
  | "on_hold"
  | "completed"
  | "cancelled";

export interface ErpProject {
  id: string;
  company_id: string;
  branch_id?: string | null;
  code: string;
  project_kind: ProjectKind;
  name_en: string;
  name_ar: string;
  customer_id: string | null;
  default_cost_center_id: string | null;
  contract_value: string;
  budget_cost: string;
  currency_code: string;
  start_date: string;
  end_date: string | null;
  status: ProjectStatus;
}

export type JournalStatus =
  | "draft"
  | "pending_approval"
  | "posted"
  | "reversed";

export type JournalSourceModule =
  | "manual_gl"
  | "accounts_receivable"
  | "accounts_payable"
  | "cash_bank"
  | "inventory_manufacturing"
  | "projects_events"
  | "cost_allocation"
  | "period_closing";

export interface JournalLine {
  id: string;
  company_id: string;
  journal_entry_id: string;
  line_number: number;
  account_id: string;
  description: string | null;
  customer_id?: string | null;
  supplier_id?: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  transaction_currency: string;
  exchange_rate: string;
  transaction_debit: string;
  transaction_credit: string;
  base_debit: string;
  base_credit: string;
  reporting_debit: string;
  reporting_credit: string;
}

export interface JournalEntry {
  id: string;
  company_id: string;
  branch_id?: string | null;
  fiscal_year_id: string;
  fiscal_period_id: string;
  entry_number: string;
  entry_date: string;
  posting_date: string;
  source_module: JournalSourceModule;
  reference_number: string | null;
  description_en: string;
  description_ar: string | null;
  status: JournalStatus;
  reversed_entry_id: string | null;
  created_by: string;
  approved_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  lines: JournalLine[];
}
