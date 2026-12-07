import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Branch,
  CompanyMembership,
  Currency,
  Department,
  ExchangeRate,
  FiscalPeriod,
  FiscalYear,
} from "@/types/erp";

export interface ActiveCompanyWorkspaceData {
  currencies: Currency[];
  branches: Branch[];
  departments: Department[];
  fiscalYears: FiscalYear[];
  fiscalPeriods: FiscalPeriod[];
  companyMembers: CompanyMembership[];
  exchangeRates: ExchangeRate[];
  moduleCounts: {
    accountsCount: number;
    journalsCount: number;
    customersCount: number;
    suppliersCount: number;
    salesInvoicesCount: number;
    purchaseInvoicesCount: number;
    bankAccountsCount: number;
    costCentersCount: number;
    projectsCount: number;
    budgetsCount: number;
  };
}

const emptyWorkspaceData: ActiveCompanyWorkspaceData = {
  currencies: [],
  branches: [],
  departments: [],
  fiscalYears: [],
  fiscalPeriods: [],
  companyMembers: [],
  exchangeRates: [],
  moduleCounts: {
    accountsCount: 0,
    journalsCount: 0,
    customersCount: 0,
    suppliersCount: 0,
    salesInvoicesCount: 0,
    purchaseInvoicesCount: 0,
    bankAccountsCount: 0,
    costCentersCount: 0,
    projectsCount: 0,
    budgetsCount: 0,
  },
};

/**
 * Fetches live organization, fiscal calendar, RBAC membership, currency,
 * and module metrics for the active company from Supabase PostgreSQL.
 */
export async function getActiveCompanyWorkspaceData(
  activeCompanyId: string | null
): Promise<ActiveCompanyWorkspaceData> {
  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    return emptyWorkspaceData;
  }

  if (!activeCompanyId) {
    const { data: currencyRows } = await supabase
      .from("currencies")
      .select("code, name_en, name_ar, symbol, decimal_places, is_active")
      .eq("is_active", true)
      .order("code", { ascending: true });

    return {
      ...emptyWorkspaceData,
      currencies: (currencyRows ?? []) as Currency[],
    };
  }

  const [
    currencyRes,
    branchesRes,
    departmentsRes,
    fiscalYearsRes,
    fiscalPeriodsRes,
    membersRes,
    ratesRes,
    coaCountRes,
    jeCountRes,
    custCountRes,
    suppCountRes,
    sinvCountRes,
    pinvCountRes,
    bankCountRes,
    ccCountRes,
    projCountRes,
    budgetCountRes,
  ] = await Promise.all([
    supabase
      .from("currencies")
      .select("code, name_en, name_ar, symbol, decimal_places, is_active")
      .eq("is_active", true)
      .order("code", { ascending: true }),
    supabase
      .from("branches")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("is_headquarters", { ascending: false })
      .order("code", { ascending: true }),
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code", { ascending: true }),
    supabase
      .from("fiscal_years")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("start_date", { ascending: false }),
    supabase
      .from("fiscal_periods")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("period_number", { ascending: true }),
    supabase
      .from("company_memberships")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("created_at", { ascending: true }),
    supabase
      .from("exchange_rates")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("rate_date", { ascending: false })
      .limit(20),
    supabase
      .from("chart_of_accounts")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("journal_entries")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("suppliers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("sales_invoices")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("purchase_invoices")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("bank_accounts")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("cost_centers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("budgets")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
  ]);

  return {
    currencies: (currencyRes.data ?? []) as Currency[],
    branches: (branchesRes.data ?? []) as Branch[],
    departments: (departmentsRes.data ?? []) as Department[],
    fiscalYears: (fiscalYearsRes.data ?? []) as FiscalYear[],
    fiscalPeriods: (fiscalPeriodsRes.data ?? []) as FiscalPeriod[],
    companyMembers: (membersRes.data ?? []) as CompanyMembership[],
    exchangeRates: (ratesRes.data ?? []) as ExchangeRate[],
    moduleCounts: {
      accountsCount: coaCountRes.count ?? 0,
      journalsCount: jeCountRes.count ?? 0,
      customersCount: custCountRes.count ?? 0,
      suppliersCount: suppCountRes.count ?? 0,
      salesInvoicesCount: sinvCountRes.count ?? 0,
      purchaseInvoicesCount: pinvCountRes.count ?? 0,
      bankAccountsCount: bankCountRes.count ?? 0,
      costCentersCount: ccCountRes.count ?? 0,
      projectsCount: projCountRes.count ?? 0,
      budgetsCount: budgetCountRes.count ?? 0,
    },
  };
}
