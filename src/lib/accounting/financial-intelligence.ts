/**
 * PHASE 7 — FINANCIAL STATEMENTS, FINANCIAL INTELLIGENCE KPIs,
 * COMPARATIVE REPORTING, CONTROLLED CONSOLIDATION & FORECASTING ENGINE
 *
 * CRITICAL RULES ENFORCED:
 * 1. Derived 100% from real posted General Ledger lines using exact BigInt fixed-point math.
 * 2. Zero artificial or hardcoded financial numbers.
 * 3. Balance Sheet strictly verifies: Total Assets === Total Liabilities + Total Equity
 *    (including Current Period Unclosed Net Income roll-forward).
 * 4. Legal Consolidation & Intercompany Eliminations are strictly separated from standalone
 *    company balances — never blindly sums un-eliminated or multi-currency balances.
 * 5. Forecasts are explicitly flagged (`isForecast: true`) with documented assumptions.
 */

import {
  convertTransactionToBaseAmount,
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  MONEY_SCALE,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import type { ChartOfAccountNode } from "@/types/erp";
import type { JournalEntryRecord } from "@/lib/accounting/ledger-reports";

export interface FinancialReportFilter {
  companyId: string;
  branchId?: string | null;
  fiscalPeriodId?: string | null;
  comparePeriodId?: string | null;
  costCenterId?: string | null;
  projectId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
}

export interface StatementAccountLine {
  account_id: string;
  account_code: string;
  name_en: string;
  name_ar: string;
  account_class: string;
  sub_ledger_type: string;
  amount_base: string;
}

export interface IncomeStatementReport {
  revenue_lines: StatementAccountLine[];
  cogs_lines: StatementAccountLine[];
  expense_lines: StatementAccountLine[];
  total_revenue_base: string;
  total_cogs_base: string;
  gross_profit_base: string;
  gross_profit_margin_pct: string;
  total_operating_expenses_base: string;
  operating_profit_base: string;
  operating_margin_pct: string;
  net_profit_base: string;
  net_profit_margin_pct: string;
}

export interface BalanceSheetReport {
  current_assets: StatementAccountLine[];
  non_current_assets: StatementAccountLine[];
  current_liabilities: StatementAccountLine[];
  non_current_liabilities: StatementAccountLine[];
  equity_accounts: StatementAccountLine[];
  total_current_assets_base: string;
  total_inventory_base: string;
  total_non_current_assets_base: string;
  total_assets_base: string;
  total_current_liabilities_base: string;
  total_non_current_liabilities_base: string;
  total_liabilities_base: string;
  posted_equity_accounts_base: string;
  current_period_net_profit_base: string;
  total_equity_base: string;
  total_liabilities_and_equity_base: string;
  accounting_equation_variance_base: string;
  isAccountingEquationBalanced: boolean;
}

export interface CashFlowStatementReport {
  opening_cash_base: string;
  operating_cash_inflows_base: string;
  operating_cash_outflows_base: string;
  net_cash_from_operating_base: string;
  net_cash_from_investing_base: string;
  net_cash_from_financing_base: string;
  net_change_in_cash_base: string;
  closing_cash_base: string;
  balance_sheet_cash_base: string;
  isReconciledToBalanceSheet: boolean;
}

export interface StatementOfChangesInEquityReport {
  opening_equity_base: string;
  capital_additions_base: string;
  current_period_net_profit_base: string;
  dividends_or_withdrawals_base: string;
  closing_equity_base: string;
  balance_sheet_equity_base: string;
  isReconciledToBalanceSheet: boolean;
}

export interface FinancialIntelligenceKpis {
  revenue_base: string;
  gross_profit_base: string;
  gross_profit_margin_pct: string;
  operating_profit_base: string;
  operating_margin_pct: string;
  net_profit_base: string;
  net_profit_margin_pct: string;
  working_capital_base: string;
  /**
   * Current Ratio = Current Assets / Current Liabilities (null if Current Liabilities == 0)
   */
  current_ratio: string | null;
  /**
   * Quick Ratio = (Current Assets - Inventory) / Current Liabilities (null if Current Liabilities == 0)
   */
  quick_ratio: string | null;
  /**
   * Revenue Growth % = ((Current Revenue - Prior Revenue) / Prior Revenue) * 100
   */
  revenue_growth_pct: string | null;
}

export interface ComparativeLineItem {
  metric_key: string;
  label_en: string;
  label_ar: string;
  current_period_base: string;
  prior_period_base: string;
  absolute_change_base: string;
  percentage_change_pct: string | null;
}

export interface FinancialForecastPoint {
  period_label_en: string;
  period_label_ar: string;
  isForecast: true;
  projected_revenue_base: string;
  projected_expense_base: string;
  projected_net_profit_base: string;
  assumptions: {
    historical_periods_count: number;
    historical_avg_revenue_base: string;
    historical_avg_expense_base: string;
    assumed_revenue_growth_pct: string;
    assumed_expense_growth_pct: string;
    methodology_en: string;
    methodology_ar: string;
  };
}

export interface DrillDownTransactionLine {
  line_id: string;
  journal_entry_id: string;
  entry_number: string;
  posting_date: string;
  source_module: string;
  account_id: string;
  account_code: string;
  account_name_en: string;
  account_name_ar: string;
  description: string;
  branch_id: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  base_debit: string;
  base_credit: string;
}

/**
 * Helper to determine if an Asset account is Current vs Non-Current.
 * Supports BOTH conventions seamlessly:
 * 1. IFRS Non-Current First (`11*` = Non-Current Assets, `12*` = Current Assets)
 *    detected dynamically from the company's Level-2 headers (`11` / `12`).
 * 2. Classic Current First (`11*` = Current Assets, `12*`/`13*` = Non-Current Assets).
 */
function isCurrentAssetAccount(
  acc: ChartOfAccountNode,
  isIfrsNonCurrentFirst: boolean
): boolean {
  if (isIfrsNonCurrentFirst) {
    if (acc.account_code.startsWith("11")) return false;
    if (acc.account_code.startsWith("12")) return true;
  }

  if (
    acc.sub_ledger_type === "bank_cash" ||
    acc.sub_ledger_type === "accounts_receivable" ||
    acc.sub_ledger_type === "inventory" ||
    acc.sub_ledger_type === "tax_control" ||
    acc.sub_ledger_type === "work_in_progress"
  ) {
    return true;
  }
  if (acc.account_code.startsWith("12") || acc.account_code.startsWith("13")) {
    return false;
  }
  return true;
}

/**
 * Helper to determine if a Liability account is Current vs Non-Current.
 * Supports BOTH conventions seamlessly:
 * 1. IFRS Non-Current First (`21*` = Non-Current Liabilities, `22*` = Current Liabilities)
 * 2. Classic Current First (`21*` = Current Liabilities, `22*`/`23*` = Non-Current Liabilities)
 */
function isCurrentLiabilityAccount(
  acc: ChartOfAccountNode,
  isIfrsNonCurrentFirst: boolean
): boolean {
  if (isIfrsNonCurrentFirst) {
    if (acc.account_code.startsWith("21")) return false;
    if (acc.account_code.startsWith("22")) return true;
  }

  if (
    acc.sub_ledger_type === "accounts_payable" ||
    acc.sub_ledger_type === "tax_control"
  ) {
    return true;
  }
  if (acc.account_code.startsWith("22") || acc.account_code.startsWith("23")) {
    return false;
  }
  return true;
}

/**
 * Computes complete Financial Statements (Balance Sheet, Income Statement,
 * Cash Flow Statement, Statement of Changes in Equity), Financial Intelligence KPIs,
 * and Drill-Down Transaction Lines from real posted General Ledger entries.
 */
export function generateFinancialStatementsAndIntelligence(params: {
  accounts: ChartOfAccountNode[];
  journalEntries: JournalEntryRecord[];
  filter: FinancialReportFilter;
  priorPeriodRevenueBase?: string | null;
}): {
  incomeStatement: IncomeStatementReport;
  balanceSheet: BalanceSheetReport;
  cashFlowStatement: CashFlowStatementReport;
  changesInEquity: StatementOfChangesInEquityReport;
  kpis: FinancialIntelligenceKpis;
  drillDownByAccountId: Record<string, DrillDownTransactionLine[]>;
} {
  const { accounts, journalEntries, filter } = params;
  const companyAllAccounts = accounts.filter(
    (a) => a.company_id === filter.companyId
  );

  // Detect whether this company uses IFRS Non-Current First numbering (11/21 = Non-Current, 12/22 = Current)
  const header11 = companyAllAccounts.find((a) => a.account_code === "11");
  const header12 = companyAllAccounts.find((a) => a.account_code === "12");
  const header21 = companyAllAccounts.find((a) => a.account_code === "21");
  const isIfrsNonCurrentFirst = Boolean(
    (header11 &&
      (header11.name_en.toLowerCase().includes("non-current") ||
        header11.name_ar.includes("غير متداول"))) ||
    (header12 &&
      header12.name_en.toLowerCase().includes("current") &&
      !header12.name_en.toLowerCase().includes("non-current")) ||
    (header21 &&
      (header21.name_en.toLowerCase().includes("non-current") ||
        header21.name_ar.includes("غير متداول")))
  );

  const scopedAccounts = companyAllAccounts.filter((a) => a.is_postable);

  const accountMap = new Map<string, ChartOfAccountNode>();
  for (const a of scopedAccounts) {
    accountMap.set(a.id, a);
  }

  // Filter strictly to posted entries matching company & optional filters
  const matchingEntries = journalEntries.filter((je) => {
    if (je.company_id !== filter.companyId) return false;
    if (je.status !== "posted" && je.status !== "reversed") return false;
    if (filter.branchId && je.branch_id !== filter.branchId) return false;
    if (filter.fiscalPeriodId && je.fiscal_period_id !== filter.fiscalPeriodId)
      return false;
    if (filter.fromDate && je.posting_date < filter.fromDate) return false;
    if (filter.toDate && je.posting_date > filter.toDate) return false;
    return true;
  });

  const netDebitMinusCreditByAccount = new Map<string, bigint>();
  const drillDownByAccountId: Record<string, DrillDownTransactionLine[]> = {};

  for (const a of scopedAccounts) {
    netDebitMinusCreditByAccount.set(a.id, 0n);
    drillDownByAccountId[a.id] = [];
  }

  // Cash flow categorization buckets
  let openingCash = 0n;
  let opCashIn = 0n;
  let opCashOut = 0n;
  let invCashNet = 0n;
  let finCashNet = 0n;

  // Equity movement buckets
  let openingEquity = 0n;
  let capitalAdditions = 0n;
  let dividendsOrWithdrawals = 0n;

  for (const je of matchingEntries) {
    const isOpening =
      je.reference_number?.toUpperCase() === "OPENING-BALANCE" ||
      je.description_en.toUpperCase().startsWith("[OPENING]");

    // Inspect counter-accounts in this entry for cash-flow classification
    const hasInvestingAccount = je.lines.some((l) => {
      const a = accountMap.get(l.account_id);
      return (
        a &&
        a.account_class === "asset" &&
        !isCurrentAssetAccount(a, isIfrsNonCurrentFirst)
      );
    });
    const hasFinancingAccount = je.lines.some((l) => {
      const a = accountMap.get(l.account_id);
      return (
        a &&
        (a.account_class === "equity" ||
          (a.account_class === "liability" &&
            !isCurrentLiabilityAccount(a, isIfrsNonCurrentFirst)))
      );
    });

    for (const line of je.lines) {
      if (line.company_id !== filter.companyId) continue;
      if (filter.costCenterId && line.cost_center_id !== filter.costCenterId)
        continue;
      if (filter.projectId && line.project_id !== filter.projectId) continue;

      const acc = accountMap.get(line.account_id);
      if (!acc) continue;

      const d = parseDecimalToBigInt(line.base_debit, MONEY_DECIMALS);
      const c = parseDecimalToBigInt(line.base_credit, MONEY_DECIMALS);

      netDebitMinusCreditByAccount.set(
        acc.id,
        (netDebitMinusCreditByAccount.get(acc.id) ?? 0n) + d - c
      );

      drillDownByAccountId[acc.id]?.push({
        line_id: line.id,
        journal_entry_id: je.id,
        entry_number: je.entry_number,
        posting_date: je.posting_date,
        source_module: je.source_module,
        account_id: acc.id,
        account_code: acc.account_code,
        account_name_en: acc.name_en,
        account_name_ar: acc.name_ar,
        description: line.description || je.description_ar || je.description_en,
        branch_id: je.branch_id,
        cost_center_id: line.cost_center_id,
        project_id: line.project_id,
        base_debit: formatBigIntToDecimal(d, MONEY_DECIMALS),
        base_credit: formatBigIntToDecimal(c, MONEY_DECIMALS),
      });

      // Cash & Bank movement categorization
      const isCashAccount =
        acc.sub_ledger_type === "bank_cash" ||
        (isIfrsNonCurrentFirst
          ? acc.account_code.startsWith("1201")
          : acc.account_code.startsWith("1101"));
      if (isCashAccount) {
        if (isOpening) {
          openingCash += d - c;
        } else if (hasInvestingAccount) {
          invCashNet += d - c;
        } else if (hasFinancingAccount) {
          finCashNet += d - c;
        } else {
          opCashIn += d;
          opCashOut += c;
        }
      }

      // Equity movement categorization
      if (acc.account_class === "equity") {
        if (isOpening) {
          openingEquity += c - d;
        } else {
          if (c > 0n) capitalAdditions += c;
          if (d > 0n) dividendsOrWithdrawals += d;
        }
      }
    }
  }

  // 1. Build Income Statement
  const revenueLines: StatementAccountLine[] = [];
  const cogsLines: StatementAccountLine[] = [];
  const expenseLines: StatementAccountLine[] = [];

  let totalRev = 0n;
  let totalCogs = 0n;
  let totalOpEx = 0n;

  // 2. Build Balance Sheet lists
  const currentAssets: StatementAccountLine[] = [];
  const nonCurrentAssets: StatementAccountLine[] = [];
  const currentLiabilities: StatementAccountLine[] = [];
  const nonCurrentLiabilities: StatementAccountLine[] = [];
  const equityAccounts: StatementAccountLine[] = [];

  let totCurrAssets = 0n;
  let totInventory = 0n;
  let totNonCurrAssets = 0n;
  let totCurrLiab = 0n;
  let totNonCurrLiab = 0n;
  let totPostedEquity = 0n;
  let bsCashBalance = 0n;

  for (const acc of scopedAccounts.sort((a, b) =>
    a.account_code.localeCompare(b.account_code)
  )) {
    const netDrMinusCr = netDebitMinusCreditByAccount.get(acc.id) ?? 0n;
    if (netDrMinusCr === 0n) continue;

    if (acc.account_class === "revenue") {
      const revAmt = -netDrMinusCr; // Credit positive
      totalRev += revAmt;
      revenueLines.push({
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(revAmt, MONEY_DECIMALS),
      });
    } else if (acc.account_class === "cogs") {
      const cogsAmt = netDrMinusCr; // Debit positive
      totalCogs += cogsAmt;
      cogsLines.push({
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(cogsAmt, MONEY_DECIMALS),
      });
    } else if (acc.account_class === "expense") {
      const expAmt = netDrMinusCr; // Debit positive
      totalOpEx += expAmt;
      expenseLines.push({
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(expAmt, MONEY_DECIMALS),
      });
    } else if (acc.account_class === "asset") {
      const assetAmt = netDrMinusCr; // Debit positive
      const item: StatementAccountLine = {
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(assetAmt, MONEY_DECIMALS),
      };

      if (
        acc.sub_ledger_type === "bank_cash" ||
        (isIfrsNonCurrentFirst
          ? acc.account_code.startsWith("1201")
          : acc.account_code.startsWith("1101"))
      ) {
        bsCashBalance += assetAmt;
      }
      if (
        acc.sub_ledger_type === "inventory" ||
        (isIfrsNonCurrentFirst
          ? acc.account_code.startsWith("1204")
          : acc.account_code.startsWith("1103"))
      ) {
        totInventory += assetAmt;
      }

      if (isCurrentAssetAccount(acc, isIfrsNonCurrentFirst)) {
        totCurrAssets += assetAmt;
        currentAssets.push(item);
      } else {
        totNonCurrAssets += assetAmt;
        nonCurrentAssets.push(item);
      }
    } else if (acc.account_class === "liability") {
      const liabAmt = -netDrMinusCr; // Credit positive
      const item: StatementAccountLine = {
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(liabAmt, MONEY_DECIMALS),
      };

      if (isCurrentLiabilityAccount(acc, isIfrsNonCurrentFirst)) {
        totCurrLiab += liabAmt;
        currentLiabilities.push(item);
      } else {
        totNonCurrLiab += liabAmt;
        nonCurrentLiabilities.push(item);
      }
    } else if (acc.account_class === "equity") {
      const eqAmt = -netDrMinusCr; // Credit positive
      totPostedEquity += eqAmt;
      equityAccounts.push({
        account_id: acc.id,
        account_code: acc.account_code,
        name_en: acc.name_en,
        name_ar: acc.name_ar,
        account_class: acc.account_class,
        sub_ledger_type: acc.sub_ledger_type,
        amount_base: formatBigIntToDecimal(eqAmt, MONEY_DECIMALS),
      });
    }
  }

  const grossProfit = totalRev - totalCogs;
  const operatingProfit = grossProfit - totalOpEx;
  const netProfit = operatingProfit;

  const grossMarginPct =
    totalRev > 0n
      ? (grossProfit * 100n * MONEY_SCALE + totalRev / 2n) / totalRev
      : 0n;
  const opMarginPct =
    totalRev > 0n
      ? (operatingProfit * 100n * MONEY_SCALE + totalRev / 2n) / totalRev
      : 0n;
  const netMarginPct =
    totalRev > 0n
      ? (netProfit * 100n * MONEY_SCALE + totalRev / 2n) / totalRev
      : 0n;

  const totalAssets = totCurrAssets + totNonCurrAssets;
  const totalLiabilities = totCurrLiab + totNonCurrLiab;
  const totalEquity = totPostedEquity + netProfit;
  const totalLiabAndEquity = totalLiabilities + totalEquity;
  const bsVariance = totalAssets - totalLiabAndEquity;

  // Cash Flow Statement totals
  const netOpCash = opCashIn - opCashOut;
  const netCashChange = netOpCash + invCashNet + finCashNet;
  const closingCash = openingCash + netCashChange;

  // Statement of Changes in Equity totals
  const closingEquityFromChanges =
    openingEquity + capitalAdditions + netProfit - dividendsOrWithdrawals;

  // Financial Intelligence KPIs & Ratios
  const workingCapital = totCurrAssets - totCurrLiab;
  const currentRatioStr =
    totCurrLiab > 0n
      ? formatBigIntToDecimal(
        (totCurrAssets * MONEY_SCALE + totCurrLiab / 2n) / totCurrLiab,
        MONEY_DECIMALS
      )
      : null;

  const quickAssets = totCurrAssets - totInventory;
  const quickRatioStr =
    totCurrLiab > 0n
      ? formatBigIntToDecimal(
        (quickAssets * MONEY_SCALE + totCurrLiab / 2n) / totCurrLiab,
        MONEY_DECIMALS
      )
      : null;

  let revGrowthStr: string | null = null;
  if (params.priorPeriodRevenueBase) {
    const priorRev = parseDecimalToBigInt(
      params.priorPeriodRevenueBase,
      MONEY_DECIMALS
    );
    if (priorRev > 0n) {
      const growthScaled =
        ((totalRev - priorRev) * 100n * MONEY_SCALE + priorRev / 2n) / priorRev;
      revGrowthStr = formatBigIntToDecimal(growthScaled, MONEY_DECIMALS);
    }
  }

  return {
    incomeStatement: {
      revenue_lines: revenueLines,
      cogs_lines: cogsLines,
      expense_lines: expenseLines,
      total_revenue_base: formatBigIntToDecimal(totalRev, MONEY_DECIMALS),
      total_cogs_base: formatBigIntToDecimal(totalCogs, MONEY_DECIMALS),
      gross_profit_base: formatBigIntToDecimal(grossProfit, MONEY_DECIMALS),
      gross_profit_margin_pct: formatBigIntToDecimal(
        grossMarginPct,
        MONEY_DECIMALS
      ),
      total_operating_expenses_base: formatBigIntToDecimal(
        totalOpEx,
        MONEY_DECIMALS
      ),
      operating_profit_base: formatBigIntToDecimal(
        operatingProfit,
        MONEY_DECIMALS
      ),
      operating_margin_pct: formatBigIntToDecimal(opMarginPct, MONEY_DECIMALS),
      net_profit_base: formatBigIntToDecimal(netProfit, MONEY_DECIMALS),
      net_profit_margin_pct: formatBigIntToDecimal(
        netMarginPct,
        MONEY_DECIMALS
      ),
    },
    balanceSheet: {
      current_assets: currentAssets,
      non_current_assets: nonCurrentAssets,
      current_liabilities: currentLiabilities,
      non_current_liabilities: nonCurrentLiabilities,
      equity_accounts: equityAccounts,
      total_current_assets_base: formatBigIntToDecimal(
        totCurrAssets,
        MONEY_DECIMALS
      ),
      total_inventory_base: formatBigIntToDecimal(totInventory, MONEY_DECIMALS),
      total_non_current_assets_base: formatBigIntToDecimal(
        totNonCurrAssets,
        MONEY_DECIMALS
      ),
      total_assets_base: formatBigIntToDecimal(totalAssets, MONEY_DECIMALS),
      total_current_liabilities_base: formatBigIntToDecimal(
        totCurrLiab,
        MONEY_DECIMALS
      ),
      total_non_current_liabilities_base: formatBigIntToDecimal(
        totNonCurrLiab,
        MONEY_DECIMALS
      ),
      total_liabilities_base: formatBigIntToDecimal(
        totalLiabilities,
        MONEY_DECIMALS
      ),
      posted_equity_accounts_base: formatBigIntToDecimal(
        totPostedEquity,
        MONEY_DECIMALS
      ),
      current_period_net_profit_base: formatBigIntToDecimal(
        netProfit,
        MONEY_DECIMALS
      ),
      total_equity_base: formatBigIntToDecimal(totalEquity, MONEY_DECIMALS),
      total_liabilities_and_equity_base: formatBigIntToDecimal(
        totalLiabAndEquity,
        MONEY_DECIMALS
      ),
      accounting_equation_variance_base: formatBigIntToDecimal(
        bsVariance,
        MONEY_DECIMALS
      ),
      isAccountingEquationBalanced: bsVariance === 0n,
    },
    cashFlowStatement: {
      opening_cash_base: formatBigIntToDecimal(openingCash, MONEY_DECIMALS),
      operating_cash_inflows_base: formatBigIntToDecimal(
        opCashIn,
        MONEY_DECIMALS
      ),
      operating_cash_outflows_base: formatBigIntToDecimal(
        opCashOut,
        MONEY_DECIMALS
      ),
      net_cash_from_operating_base: formatBigIntToDecimal(
        netOpCash,
        MONEY_DECIMALS
      ),
      net_cash_from_investing_base: formatBigIntToDecimal(
        invCashNet,
        MONEY_DECIMALS
      ),
      net_cash_from_financing_base: formatBigIntToDecimal(
        finCashNet,
        MONEY_DECIMALS
      ),
      net_change_in_cash_base: formatBigIntToDecimal(
        netCashChange,
        MONEY_DECIMALS
      ),
      closing_cash_base: formatBigIntToDecimal(closingCash, MONEY_DECIMALS),
      balance_sheet_cash_base: formatBigIntToDecimal(
        bsCashBalance,
        MONEY_DECIMALS
      ),
      isReconciledToBalanceSheet: closingCash === bsCashBalance,
    },
    changesInEquity: {
      opening_equity_base: formatBigIntToDecimal(openingEquity, MONEY_DECIMALS),
      capital_additions_base: formatBigIntToDecimal(
        capitalAdditions,
        MONEY_DECIMALS
      ),
      current_period_net_profit_base: formatBigIntToDecimal(
        netProfit,
        MONEY_DECIMALS
      ),
      dividends_or_withdrawals_base: formatBigIntToDecimal(
        dividendsOrWithdrawals,
        MONEY_DECIMALS
      ),
      closing_equity_base: formatBigIntToDecimal(
        closingEquityFromChanges,
        MONEY_DECIMALS
      ),
      balance_sheet_equity_base: formatBigIntToDecimal(
        totalEquity,
        MONEY_DECIMALS
      ),
      isReconciledToBalanceSheet: closingEquityFromChanges === totalEquity,
    },
    kpis: {
      revenue_base: formatBigIntToDecimal(totalRev, MONEY_DECIMALS),
      gross_profit_base: formatBigIntToDecimal(grossProfit, MONEY_DECIMALS),
      gross_profit_margin_pct: formatBigIntToDecimal(
        grossMarginPct,
        MONEY_DECIMALS
      ),
      operating_profit_base: formatBigIntToDecimal(
        operatingProfit,
        MONEY_DECIMALS
      ),
      operating_margin_pct: formatBigIntToDecimal(opMarginPct, MONEY_DECIMALS),
      net_profit_base: formatBigIntToDecimal(netProfit, MONEY_DECIMALS),
      net_profit_margin_pct: formatBigIntToDecimal(
        netMarginPct,
        MONEY_DECIMALS
      ),
      working_capital_base: formatBigIntToDecimal(
        workingCapital,
        MONEY_DECIMALS
      ),
      current_ratio: currentRatioStr,
      quick_ratio: quickRatioStr,
      revenue_growth_pct: revGrowthStr,
    },
    drillDownByAccountId,
  };
}

/**
 * Computes Comparative Financial Statement variances between two periods.
 */
export function computeComparativeStatements(params: {
  currentMetrics: Array<{
    key: string;
    labelEn: string;
    labelAr: string;
    currentAmountBase: string;
    priorAmountBase: string;
  }>;
}): ComparativeLineItem[] {
  return params.currentMetrics.map((m) => {
    const curr = parseDecimalToBigInt(m.currentAmountBase, MONEY_DECIMALS);
    const prior = parseDecimalToBigInt(m.priorAmountBase, MONEY_DECIMALS);
    const diff = curr - prior;

    let pctStr: string | null = null;
    if (prior !== 0n) {
      const absPrior = prior < 0n ? -prior : prior;
      const pctScaled =
        (diff * 100n * MONEY_SCALE + (diff >= 0n ? absPrior / 2n : -absPrior / 2n)) /
        absPrior;
      pctStr = formatBigIntToDecimal(pctScaled, MONEY_DECIMALS);
    }

    return {
      metric_key: m.key,
      label_en: m.labelEn,
      label_ar: m.labelAr,
      current_period_base: formatBigIntToDecimal(curr, MONEY_DECIMALS),
      prior_period_base: formatBigIntToDecimal(prior, MONEY_DECIMALS),
      absolute_change_base: formatBigIntToDecimal(diff, MONEY_DECIMALS),
      percentage_change_pct: pctStr,
    };
  });
}

/**
 * Controlled Multi-Company Consolidation & Intercompany Elimination Engine.
 *
 * CRITICAL GOVERNANCE RULE:
 * Never blindly add company balances in different currencies or without explicit
 * intercompany elimination entries.
 *
 * 1. Converts each entity's standalone amounts from `entity_base_currency` to
 *    `group_reporting_currency` using explicit `translation_rate`.
 * 2. Applies explicit Intercompany Elimination Adjustments (`intercompanyRevenueElimination`,
 *    `intercompanyReceivablePayableElimination`).
 * 3. Returns both Pre-Elimination Management Aggregation and Post-Elimination Consolidated Totals.
 */
export interface EntityStandaloneSummaryInput {
  company_id: string;
  company_code: string;
  company_name_en: string;
  company_name_ar: string;
  base_currency: string;
  translation_rate_to_group: string;
  assets_base: string;
  liabilities_base: string;
  equity_base: string;
  revenue_base: string;
  expenses_base: string;
}

export interface IntercompanyEliminationInput {
  description: string;
  intercompany_revenue_expense_elimination_group: string;
  intercompany_receivable_payable_elimination_group: string;
}

export interface ControlledConsolidationReport {
  group_reporting_currency: string;
  entities_translated: Array<{
    company_id: string;
    company_code: string;
    company_name_en: string;
    company_name_ar: string;
    original_currency: string;
    translation_rate: string;
    translated_assets_group: string;
    translated_liabilities_group: string;
    translated_equity_group: string;
    translated_revenue_group: string;
    translated_expenses_group: string;
    translated_net_profit_group: string;
  }>;
  pre_elimination_aggregation: {
    label_notice_en: "Management Aggregation Before Intercompany Eliminations (Not Legal Consolidated Statements)";
    assets_group: string;
    liabilities_group: string;
    equity_group: string;
    revenue_group: string;
    expenses_group: string;
    net_profit_group: string;
  };
  elimination_entries_total: {
    revenue_eliminated_group: string;
    expense_eliminated_group: string;
    receivable_eliminated_group: string;
    payable_eliminated_group: string;
  };
  post_elimination_consolidated: {
    assets_group: string;
    liabilities_group: string;
    equity_group: string;
    revenue_group: string;
    expenses_group: string;
    net_profit_group: string;
    isBalanced: boolean;
  };
}

export function computeControlledGroupConsolidation(params: {
  groupReportingCurrency: string;
  entities: EntityStandaloneSummaryInput[];
  eliminations: IntercompanyEliminationInput[];
}): ControlledConsolidationReport {
  let preAssets = 0n;
  let preLiab = 0n;
  let preEq = 0n;
  let preRev = 0n;
  let preExp = 0n;

  const entitiesTranslated = params.entities.map((ent) => {
    const tAssets = convertTransactionToBaseAmount(
      ent.assets_base,
      ent.translation_rate_to_group
    );
    const tLiab = convertTransactionToBaseAmount(
      ent.liabilities_base,
      ent.translation_rate_to_group
    );
    const tEq = convertTransactionToBaseAmount(
      ent.equity_base,
      ent.translation_rate_to_group
    );
    const tRev = convertTransactionToBaseAmount(
      ent.revenue_base,
      ent.translation_rate_to_group
    );
    const tExp = convertTransactionToBaseAmount(
      ent.expenses_base,
      ent.translation_rate_to_group
    );

    const aBig = parseDecimalToBigInt(tAssets, MONEY_DECIMALS);
    const lBig = parseDecimalToBigInt(tLiab, MONEY_DECIMALS);
    const eBig = parseDecimalToBigInt(tEq, MONEY_DECIMALS);
    const rBig = parseDecimalToBigInt(tRev, MONEY_DECIMALS);
    const xBig = parseDecimalToBigInt(tExp, MONEY_DECIMALS);
    const netBig = rBig - xBig;

    preAssets += aBig;
    preLiab += lBig;
    preEq += eBig;
    preRev += rBig;
    preExp += xBig;

    return {
      company_id: ent.company_id,
      company_code: ent.company_code,
      company_name_en: ent.company_name_en,
      company_name_ar: ent.company_name_ar,
      original_currency: ent.base_currency,
      translation_rate: ent.translation_rate_to_group,
      translated_assets_group: tAssets,
      translated_liabilities_group: tLiab,
      translated_equity_group: tEq,
      translated_revenue_group: tRev,
      translated_expenses_group: tExp,
      translated_net_profit_group: formatBigIntToDecimal(netBig, MONEY_DECIMALS),
    };
  });

  let elimRevExp = 0n;
  let elimArAp = 0n;

  for (const el of params.eliminations) {
    elimRevExp += parseDecimalToBigInt(
      el.intercompany_revenue_expense_elimination_group,
      MONEY_DECIMALS
    );
    elimArAp += parseDecimalToBigInt(
      el.intercompany_receivable_payable_elimination_group,
      MONEY_DECIMALS
    );
  }

  const postAssets = preAssets - elimArAp;
  const postLiab = preLiab - elimArAp;
  const postEq = preEq; // Symmetric intercompany revenue/expense elimination leaves group equity unchanged
  const postRev = preRev - elimRevExp;
  const postExp = preExp - elimRevExp;
  const postNetProfit = postRev - postExp;

  return {
    group_reporting_currency: params.groupReportingCurrency,
    entities_translated: entitiesTranslated,
    pre_elimination_aggregation: {
      label_notice_en:
        "Management Aggregation Before Intercompany Eliminations (Not Legal Consolidated Statements)",
      assets_group: formatBigIntToDecimal(preAssets, MONEY_DECIMALS),
      liabilities_group: formatBigIntToDecimal(preLiab, MONEY_DECIMALS),
      equity_group: formatBigIntToDecimal(preEq, MONEY_DECIMALS),
      revenue_group: formatBigIntToDecimal(preRev, MONEY_DECIMALS),
      expenses_group: formatBigIntToDecimal(preExp, MONEY_DECIMALS),
      net_profit_group: formatBigIntToDecimal(preRev - preExp, MONEY_DECIMALS),
    },
    elimination_entries_total: {
      revenue_eliminated_group: formatBigIntToDecimal(
        elimRevExp,
        MONEY_DECIMALS
      ),
      expense_eliminated_group: formatBigIntToDecimal(
        elimRevExp,
        MONEY_DECIMALS
      ),
      receivable_eliminated_group: formatBigIntToDecimal(
        elimArAp,
        MONEY_DECIMALS
      ),
      payable_eliminated_group: formatBigIntToDecimal(elimArAp, MONEY_DECIMALS),
    },
    post_elimination_consolidated: {
      assets_group: formatBigIntToDecimal(postAssets, MONEY_DECIMALS),
      liabilities_group: formatBigIntToDecimal(postLiab, MONEY_DECIMALS),
      equity_group: formatBigIntToDecimal(postEq, MONEY_DECIMALS),
      revenue_group: formatBigIntToDecimal(postRev, MONEY_DECIMALS),
      expenses_group: formatBigIntToDecimal(postExp, MONEY_DECIMALS),
      net_profit_group: formatBigIntToDecimal(postNetProfit, MONEY_DECIMALS),
      isBalanced: postAssets === postLiab + postEq,
    },
  };
}

/**
 * Deterministic Revenue & Expense Forecasting Engine.
 * Clearly distinguishes forecasts (`isForecast: true`) from actuals and documents all assumptions.
 */
export function computeFinancialForecastFromActuals(params: {
  historicalPeriods: Array<{
    period_code: string;
    actual_revenue_base: string;
    actual_expense_base: string;
  }>;
  assumedRevenueGrowthPct: string;
  assumedExpenseGrowthPct: string;
  nextPeriodLabelEn: string;
  nextPeriodLabelAr: string;
}): FinancialForecastPoint | null {
  const count = params.historicalPeriods.length;
  if (count === 0) {
    return null;
  }

  let revSum = 0n;
  let expSum = 0n;
  for (const p of params.historicalPeriods) {
    revSum += parseDecimalToBigInt(p.actual_revenue_base, MONEY_DECIMALS);
    expSum += parseDecimalToBigInt(p.actual_expense_base, MONEY_DECIMALS);
  }

  const countBig = BigInt(count);
  const avgRev = (revSum + countBig / 2n) / countBig;
  const avgExp = (expSum + countBig / 2n) / countBig;

  const revGrowthScaled = parseDecimalToBigInt(
    params.assumedRevenueGrowthPct,
    MONEY_DECIMALS
  );
  const expGrowthScaled = parseDecimalToBigInt(
    params.assumedExpenseGrowthPct,
    MONEY_DECIMALS
  );

  const hundredScale = 100n * MONEY_SCALE;
  const projRev =
    (avgRev * (hundredScale + revGrowthScaled) + hundredScale / 2n) /
    hundredScale;
  const projExp =
    (avgExp * (hundredScale + expGrowthScaled) + hundredScale / 2n) /
    hundredScale;
  const projNet = projRev - projExp;

  return {
    period_label_en: params.nextPeriodLabelEn,
    period_label_ar: params.nextPeriodLabelAr,
    isForecast: true,
    projected_revenue_base: formatBigIntToDecimal(projRev, MONEY_DECIMALS),
    projected_expense_base: formatBigIntToDecimal(projExp, MONEY_DECIMALS),
    projected_net_profit_base: formatBigIntToDecimal(projNet, MONEY_DECIMALS),
    assumptions: {
      historical_periods_count: count,
      historical_avg_revenue_base: formatBigIntToDecimal(avgRev, MONEY_DECIMALS),
      historical_avg_expense_base: formatBigIntToDecimal(avgExp, MONEY_DECIMALS),
      assumed_revenue_growth_pct: formatBigIntToDecimal(
        revGrowthScaled,
        MONEY_DECIMALS
      ),
      assumed_expense_growth_pct: formatBigIntToDecimal(
        expGrowthScaled,
        MONEY_DECIMALS
      ),
      methodology_en: `Historical Moving Average across ${count} posted period(s) adjusted by +${params.assumedRevenueGrowthPct}% revenue growth and +${params.assumedExpenseGrowthPct}% expense growth.`,
      methodology_ar: `المتوسط المتحرك الفعلي لعدد (${count}) فترة مرحّلة مع افتراض نمو الإيرادات بنسبة (${params.assumedRevenueGrowthPct}%) ونمو المصروفات بنسبة (${params.assumedExpenseGrowthPct}%).`,
    },
  };
}
