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
import type { JournalEntryDetailModel } from "@/features/general-ledger/components/journal-entry-detail-dialog";
import type { ChartOfAccountNode, FiscalPeriod } from "@/types/erp";

export interface DashboardPeriodPoint {
  name_ar: string;
  name_en: string;
  revenue: number;
  expenses: number;
  netProfit: number;
}

export type DashboardRecentEntry = JournalEntryDetailModel;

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

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const periodById = new Map(fiscalPeriods.map((fp) => [fp.id, fp]));

  const recentEntries: DashboardRecentEntry[] = journalEntries
    .slice(0, 8)
    .map((je) => {
      const fp = je.fiscal_period_id ? periodById.get(je.fiscal_period_id) : null;
      return {
        id: je.id,
        entry_number: je.entry_number,
        entry_date: je.entry_date,
        posting_date: je.posting_date,
        status: je.status,
        source_module: je.source_module,
        reference_number: je.reference_number,
        description_ar: je.description_ar,
        description_en: je.description_en,
        transaction_currency: je.transaction_currency,
        base_currency: je.base_currency,
        exchange_rate: je.exchange_rate,
        total_base_debit: je.total_base_debit,
        total_base_credit: je.total_base_credit,
        reversal_reason: je.reversal_reason,
        fiscal_period_label: fp ? `${fp.name_ar} / ${fp.name_en}` : null,
        posted_at: je.posted_at,
        lines: je.lines.map((l) => {
          const acc = accountById.get(l.account_id);
          return {
            id: l.id,
            line_number: l.line_number,
            account_code: acc?.account_code ?? l.account_id,
            account_name_ar: acc?.name_ar ?? l.account_id,
            account_name_en: acc?.name_en ?? "",
            description: l.description,
            transaction_currency: l.transaction_currency,
            transaction_debit: l.transaction_debit,
            transaction_credit: l.transaction_credit,
            base_debit: l.base_debit,
            base_credit: l.base_credit,
          };
        }),
      };
    });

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
