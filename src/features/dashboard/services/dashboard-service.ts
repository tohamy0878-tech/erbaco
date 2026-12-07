import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import { generateFinancialStatementsAndIntelligence } from "@/lib/accounting/financial-intelligence";
import {
  computeLedgerReportsFromPostedJournals,
  type JournalEntryRecord,
  type JournalLineRecord,
} from "@/lib/accounting/ledger-reports";
import type { ChartOfAccountNode, FiscalPeriod } from "@/types/erp";

export interface DashboardPeriodPoint {
  name_ar: string;
  name_en: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

export interface DashboardRecentEntry {
  id: string;
  entry_number: string;
  posting_date: string;
  description_ar: string | null;
  description_en: string;
  status: string;
  total_base_debit: string;
}

export interface ExecutiveDashboardData {
  kpis: {
    revenue_base: string;
    gross_profit_margin_pct: string;
    net_profit_base: string;
    net_profit_margin_pct: string;
    working_capital_base: string;
    current_ratio: string | null;
    quick_ratio: string | null;
    total_expenses_base: string;
  };
  balanceSheet: {
    total_assets_base: string;
    total_liabilities_base: string;
    total_equity_base: string;
    closing_cash_base: string;
    isAccountingEquationBalanced: boolean;
  };
  isTrialBalanceBalanced: boolean;
  periodChartData: DashboardPeriodPoint[];
  recentEntries: DashboardRecentEntry[];
  postedEntriesCount: number;
  counts: {
    accountsCount: number;
    partnersCount: number;
    costAndProjectsCount: number;
    fiscalPeriodsCount: number;
    bankAccountsCount: number;
  };
}

const EMPTY_DASHBOARD_DATA: ExecutiveDashboardData = {
  kpis: {
    revenue_base: "0.0000",
    gross_profit_margin_pct: "0.00",
    net_profit_base: "0.0000",
    net_profit_margin_pct: "0.00",
    working_capital_base: "0.0000",
    current_ratio: null,
    quick_ratio: null,
    total_expenses_base: "0.0000",
  },
  balanceSheet: {
    total_assets_base: "0.0000",
    total_liabilities_base: "0.0000",
    total_equity_base: "0.0000",
    closing_cash_base: "0.0000",
    isAccountingEquationBalanced: true,
  },
  isTrialBalanceBalanced: true,
  periodChartData: [],
  recentEntries: [],
  postedEntriesCount: 0,
  counts: {
    accountsCount: 0,
    partnersCount: 0,
    costAndProjectsCount: 0,
    fiscalPeriodsCount: 0,
    bankAccountsCount: 0,
  },
};

/**
 * Lean, single-wave server loader for the Executive Dashboard (`/`).
 * Computes KPIs, Balance Sheet totals, and period series on the server
 * so zero heavy ledger arrays are serialized to the browser.
 */
export async function getExecutiveDashboardData(
  activeCompanyId: string | null
): Promise<ExecutiveDashboardData> {
  if (!activeCompanyId) return EMPTY_DASHBOARD_DATA;

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) return EMPTY_DASHBOARD_DATA;

  const [
    coaRes,
    jeRes,
    jelRes,
    fpRes,
    custCountRes,
    suppCountRes,
    bankCountRes,
    ccCountRes,
    projCountRes,
  ] = await Promise.all([
    supabase
      .from("chart_of_accounts")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("account_code", { ascending: true }),
    supabase
      .from("journal_entries")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("posting_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("journal_entry_lines")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("line_number", { ascending: true }),
    supabase
      .from("fiscal_periods")
      .select("id, name_ar, name_en, period_number")
      .eq("company_id", activeCompanyId)
      .order("period_number", { ascending: true }),
    supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("company_id", activeCompanyId),
    supabase
      .from("suppliers")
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
  ]);

  const accounts = (coaRes.data ?? []) as ChartOfAccountNode[];
  const rawEntries = (jeRes.data ?? []) as Omit<JournalEntryRecord, "lines">[];
  const rawLines = (jelRes.data ?? []) as JournalLineRecord[];
  const fiscalPeriods = (fpRes.data ?? []) as Pick<
    FiscalPeriod,
    "id" | "name_ar" | "name_en" | "period_number"
  >[];

  const linesByEntryId = new Map<string, JournalLineRecord[]>();
  for (const line of rawLines) {
    const arr = linesByEntryId.get(line.journal_entry_id) ?? [];
    arr.push(line);
    linesByEntryId.set(line.journal_entry_id, arr);
  }

  const journalEntries: JournalEntryRecord[] = rawEntries.map((je) => ({
    ...je,
    lines: linesByEntryId.get(je.id) ?? [],
  }));

  const { trialBalance } = computeLedgerReportsFromPostedJournals(
    accounts,
    journalEntries,
    activeCompanyId
  );

  const financialReport = generateFinancialStatementsAndIntelligence({
    accounts,
    journalEntries,
    filter: { companyId: activeCompanyId },
  });

  const periodChartData: DashboardPeriodPoint[] = [];
  for (const fp of fiscalPeriods) {
    const rep = generateFinancialStatementsAndIntelligence({
      accounts,
      journalEntries,
      filter: { companyId: activeCompanyId, fiscalPeriodId: fp.id },
    });

    const revBig = parseDecimalToBigInt(
      rep.incomeStatement.total_revenue_base,
      MONEY_DECIMALS
    );
    const cogsBig = parseDecimalToBigInt(
      rep.incomeStatement.total_cogs_base,
      MONEY_DECIMALS
    );
    const opExBig = parseDecimalToBigInt(
      rep.incomeStatement.total_operating_expenses_base,
      MONEY_DECIMALS
    );
    const expBig = cogsBig + opExBig;

    if (revBig !== 0n || expBig !== 0n) {
      periodChartData.push({
        name_ar: fp.name_ar,
        name_en: fp.name_en,
        revenue: Number(rep.incomeStatement.total_revenue_base),
        expenses: Number(formatBigIntToDecimal(expBig, MONEY_DECIMALS)),
        netProfit: Number(
          formatBigIntToDecimal(revBig - expBig, MONEY_DECIMALS)
        ),
      });
    }
  }

  const totalCogsBig = parseDecimalToBigInt(
    financialReport.incomeStatement.total_cogs_base,
    MONEY_DECIMALS
  );
  const totalOpExBig = parseDecimalToBigInt(
    financialReport.incomeStatement.total_operating_expenses_base,
    MONEY_DECIMALS
  );

  const recentEntries: DashboardRecentEntry[] = journalEntries
    .slice(0, 6)
    .map((je) => ({
      id: je.id,
      entry_number: je.entry_number,
      posting_date: je.posting_date,
      description_ar: je.description_ar,
      description_en: je.description_en,
      status: je.status,
      total_base_debit: je.total_base_debit,
    }));

  const postedEntriesCount = journalEntries.filter(
    (je) => je.status === "posted"
  ).length;

  return {
    kpis: {
      revenue_base: financialReport.kpis.revenue_base,
      gross_profit_margin_pct: financialReport.kpis.gross_profit_margin_pct,
      net_profit_base: financialReport.kpis.net_profit_base,
      net_profit_margin_pct: financialReport.kpis.net_profit_margin_pct,
      working_capital_base: financialReport.kpis.working_capital_base,
      current_ratio: financialReport.kpis.current_ratio,
      quick_ratio: financialReport.kpis.quick_ratio,
      total_expenses_base: formatBigIntToDecimal(
        totalCogsBig + totalOpExBig,
        MONEY_DECIMALS
      ),
    },
    balanceSheet: {
      total_assets_base: financialReport.balanceSheet.total_assets_base,
      total_liabilities_base:
        financialReport.balanceSheet.total_liabilities_base,
      total_equity_base: financialReport.balanceSheet.total_equity_base,
      closing_cash_base: financialReport.cashFlowStatement.closing_cash_base,
      isAccountingEquationBalanced:
        financialReport.balanceSheet.isAccountingEquationBalanced,
    },
    isTrialBalanceBalanced: trialBalance.totals.isBalanced,
    periodChartData,
    recentEntries,
    postedEntriesCount,
    counts: {
      accountsCount: accounts.length,
      partnersCount: (custCountRes.count ?? 0) + (suppCountRes.count ?? 0),
      costAndProjectsCount:
        (ccCountRes.count ?? 0) + (projCountRes.count ?? 0),
      fiscalPeriodsCount: fiscalPeriods.length,
      bankAccountsCount: bankCountRes.count ?? 0,
    },
  };
}
