import assert from "node:assert/strict";
import {
  computeComparativeStatements,
  computeControlledGroupConsolidation,
  computeFinancialForecastFromActuals,
  generateFinancialStatementsAndIntelligence,
} from "../src/lib/accounting/financial-intelligence";
import type {
  ChartOfAccountNode,
  JournalSourceModule,
  JournalStatus,
} from "../src/types/erp";
import type {
  JournalEntryRecord,
  JournalLineRecord,
} from "../src/lib/accounting/ledger-reports";

const COMPANY_A = "11111111-1111-4111-8111-111111111111";
const BRANCH_MAIN = "b1111111-1111-4111-8111-111111111111";
const PERIOD_FEB = "p2222222-2222-4222-8222-222222222222";
const CC_OPS = "c1111111-1111-4111-8111-111111111111";
const PROJ_ALPHA = "pr111111-1111-4111-8111-111111111111";

function makeAccount(
  id: string,
  code: string,
  nameEn: string,
  accountClass: ChartOfAccountNode["account_class"],
  normalBalance: ChartOfAccountNode["normal_balance"],
  subLedgerType: ChartOfAccountNode["sub_ledger_type"] = "none"
): ChartOfAccountNode {
  return {
    id,
    company_id: COMPANY_A,
    parent_account_id: null,
    account_code: code,
    name_en: nameEn,
    name_ar: nameEn,
    account_class: accountClass,
    normal_balance: normalBalance,
    sub_ledger_type: subLedgerType,
    level: 2,
    is_postable: true,
    requires_cost_center: false,
    requires_project: false,
    requires_partner: false,
    currency_code: null,
    is_active: true,
  };
}

function makeLine(params: {
  id: string;
  entryId: string;
  lineNumber: number;
  accountId: string;
  debit: string;
  credit: string;
  description: string;
  costCenterId?: string | null;
  projectId?: string | null;
}): JournalLineRecord {
  return {
    id: params.id,
    company_id: COMPANY_A,
    journal_entry_id: params.entryId,
    line_number: params.lineNumber,
    account_id: params.accountId,
    department_id: null,
    cost_center_id: params.costCenterId ?? null,
    project_id: params.projectId ?? null,
    customer_id: null,
    supplier_id: null,
    description: params.description,
    transaction_currency: "EGP",
    exchange_rate: "1.00000000",
    transaction_debit: params.debit,
    transaction_credit: params.credit,
    base_debit: params.debit,
    base_credit: params.credit,
    reporting_debit: params.debit,
    reporting_credit: params.credit,
  };
}

function makeEntry(params: {
  id: string;
  entryNumber: string;
  postingDate: string;
  status: JournalStatus;
  sourceModule: JournalSourceModule;
  referenceNumber: string | null;
  descriptionEn: string;
  totalAmount: string;
  lines: JournalLineRecord[];
}): JournalEntryRecord {
  return {
    id: params.id,
    company_id: COMPANY_A,
    branch_id: BRANCH_MAIN,
    fiscal_year_id: "fy-2026",
    fiscal_period_id: PERIOD_FEB,
    accounting_document_id: null,
    entry_number: params.entryNumber,
    idempotency_key: null,
    entry_date: params.postingDate,
    posting_date: params.postingDate,
    source_module: params.sourceModule,
    reference_number: params.referenceNumber,
    description_en: params.descriptionEn,
    description_ar: params.descriptionEn,
    transaction_currency: "EGP",
    base_currency: "EGP",
    exchange_rate: "1.00000000",
    total_transaction_debit: params.totalAmount,
    total_transaction_credit: params.totalAmount,
    total_base_debit: params.totalAmount,
    total_base_credit: params.totalAmount,
    status: params.status,
    is_adjustment: false,
    reversed_entry_id: null,
    reversal_reason: null,
    created_by: null,
    approved_by: null,
    posted_by: null,
    posted_at: params.postingDate,
    created_at: params.postingDate,
    lines: params.lines,
  };
}

const ACCOUNTS: ChartOfAccountNode[] = [
  makeAccount("acc-cash", "1101", "Cash and Banks", "asset", "debit", "bank_cash"),
  makeAccount("acc-ar", "1102", "Accounts Receivable", "asset", "debit", "accounts_receivable"),
  makeAccount("acc-inv", "1103", "Merchandise Inventory", "asset", "debit", "inventory"),
  makeAccount("acc-equip", "1201", "Property & Equipment", "asset", "debit", "none"),
  makeAccount("acc-ap", "2101", "Accounts Payable", "liability", "credit", "accounts_payable"),
  makeAccount("acc-loan", "2201", "Long-Term Bank Loan", "liability", "credit", "none"),
  makeAccount("acc-cap", "3101", "Share Capital", "equity", "credit", "none"),
  makeAccount("acc-rev", "4101", "Operating Sales Revenue", "revenue", "credit", "none"),
  makeAccount("acc-cogs", "5101", "Cost of Goods Sold", "cogs", "debit", "none"),
  makeAccount("acc-rent", "5201", "Rent & Admin Expense", "expense", "debit", "none"),
];

const JOURNAL_ENTRIES: JournalEntryRecord[] = [
  // 1. Opening Balance Entry: Cash 500,000 + Inventory 100,000 = Share Capital 600,000
  makeEntry({
    id: "je-1",
    entryNumber: "JE-2026-0001",
    postingDate: "2026-02-01",
    status: "posted",
    sourceModule: "manual_gl",
    referenceNumber: "OPENING-BALANCE",
    descriptionEn: "[OPENING] Initial Capital & Inventory",
    totalAmount: "600000.0000",
    lines: [
      makeLine({
        id: "l-1",
        entryId: "je-1",
        lineNumber: 1,
        accountId: "acc-cash",
        debit: "500000.0000",
        credit: "0.0000",
        description: "Opening cash",
      }),
      makeLine({
        id: "l-2",
        entryId: "je-1",
        lineNumber: 2,
        accountId: "acc-inv",
        debit: "100000.0000",
        credit: "0.0000",
        description: "Opening inventory",
      }),
      makeLine({
        id: "l-3",
        entryId: "je-1",
        lineNumber: 3,
        accountId: "acc-cap",
        debit: "0.0000",
        credit: "600000.0000",
        description: "Opening share capital",
      }),
    ],
  }),
  // 2. Investing Activity: Purchase Equipment for 80,000 Cash
  makeEntry({
    id: "je-2",
    entryNumber: "JE-2026-0002",
    postingDate: "2026-02-05",
    status: "posted",
    sourceModule: "manual_gl",
    referenceNumber: "CAPEX-01",
    descriptionEn: "Purchase Equipment",
    totalAmount: "80000.0000",
    lines: [
      makeLine({
        id: "l-4",
        entryId: "je-2",
        lineNumber: 1,
        accountId: "acc-equip",
        debit: "80000.0000",
        credit: "0.0000",
        description: "Equipment purchase",
      }),
      makeLine({
        id: "l-5",
        entryId: "je-2",
        lineNumber: 2,
        accountId: "acc-cash",
        debit: "0.0000",
        credit: "80000.0000",
        description: "Cash paid for equipment",
      }),
    ],
  }),
  // 3. Operating Revenue & AR: Revenue 200,000 (120,000 Cash + 80,000 AR)
  makeEntry({
    id: "je-3",
    entryNumber: "JE-2026-0003",
    postingDate: "2026-02-10",
    status: "posted",
    sourceModule: "accounts_receivable",
    referenceNumber: "INV-001",
    descriptionEn: "Sales Revenue",
    totalAmount: "200000.0000",
    lines: [
      makeLine({
        id: "l-6",
        entryId: "je-3",
        lineNumber: 1,
        accountId: "acc-cash",
        debit: "120000.0000",
        credit: "0.0000",
        description: "Cash received from customer",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
      makeLine({
        id: "l-7",
        entryId: "je-3",
        lineNumber: 2,
        accountId: "acc-ar",
        debit: "80000.0000",
        credit: "0.0000",
        description: "Receivable from customer",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
      makeLine({
        id: "l-8",
        entryId: "je-3",
        lineNumber: 3,
        accountId: "acc-rev",
        debit: "0.0000",
        credit: "200000.0000",
        description: "Sales revenue",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
    ],
  }),
  // 4. COGS & Operating Expenses: COGS 50,000 (on AP) + Rent Expense 30,000 (paid in Cash)
  makeEntry({
    id: "je-4",
    entryNumber: "JE-2026-0004",
    postingDate: "2026-02-15",
    status: "posted",
    sourceModule: "accounts_payable",
    referenceNumber: "EXP-001",
    descriptionEn: "COGS and Rent Expense",
    totalAmount: "80000.0000",
    lines: [
      makeLine({
        id: "l-9",
        entryId: "je-4",
        lineNumber: 1,
        accountId: "acc-cogs",
        debit: "50000.0000",
        credit: "0.0000",
        description: "Direct cost of goods sold",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
      makeLine({
        id: "l-10",
        entryId: "je-4",
        lineNumber: 2,
        accountId: "acc-rent",
        debit: "30000.0000",
        credit: "0.0000",
        description: "Office rent expense",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
      makeLine({
        id: "l-11",
        entryId: "je-4",
        lineNumber: 3,
        accountId: "acc-ap",
        debit: "0.0000",
        credit: "50000.0000",
        description: "Payable to supplier",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
      makeLine({
        id: "l-12",
        entryId: "je-4",
        lineNumber: 4,
        accountId: "acc-cash",
        debit: "0.0000",
        credit: "30000.0000",
        description: "Cash paid for rent",
        costCenterId: CC_OPS,
        projectId: PROJ_ALPHA,
      }),
    ],
  }),
  // 5. Draft Entry (MUST BE IGNORED BY ALL FINANCIAL STATEMENTS)
  makeEntry({
    id: "je-draft",
    entryNumber: "JE-DRAFT-999",
    postingDate: "2026-02-20",
    status: "draft",
    sourceModule: "manual_gl",
    referenceNumber: null,
    descriptionEn: "Unposted draft",
    totalAmount: "999999.0000",
    lines: [
      makeLine({
        id: "l-draft-1",
        entryId: "je-draft",
        lineNumber: 1,
        accountId: "acc-cash",
        debit: "999999.0000",
        credit: "0.0000",
        description: "Fake draft cash",
      }),
      makeLine({
        id: "l-draft-2",
        entryId: "je-draft",
        lineNumber: 2,
        accountId: "acc-rev",
        debit: "0.0000",
        credit: "999999.0000",
        description: "Fake draft revenue",
      }),
    ],
  }),
];

console.log("==================================================================");
console.log("PHASE 7 — FINANCIAL STATEMENTS & FINANCIAL INTELLIGENCE TEST SUITE");
console.log("==================================================================");

const report = generateFinancialStatementsAndIntelligence({
  accounts: ACCOUNTS,
  journalEntries: JOURNAL_ENTRIES,
  filter: { companyId: COMPANY_A },
  priorPeriodRevenueBase: "160000.0000",
});

// TEST 1: Income Statement & Profitability Margins (Drafts Ignored)
assert.equal(report.incomeStatement.total_revenue_base, "200000.0000");
assert.equal(report.incomeStatement.total_cogs_base, "50000.0000");
assert.equal(report.incomeStatement.gross_profit_base, "150000.0000");
assert.equal(report.incomeStatement.gross_profit_margin_pct, "75.0000");
assert.equal(
  report.incomeStatement.total_operating_expenses_base,
  "30000.0000"
);
assert.equal(report.incomeStatement.operating_profit_base, "120000.0000");
assert.equal(report.incomeStatement.operating_margin_pct, "60.0000");
assert.equal(report.incomeStatement.net_profit_base, "120000.0000");
assert.equal(report.incomeStatement.net_profit_margin_pct, "60.0000");
console.log(
  "✅ [PASS] Test 1: Income Statement & Profitability Margins (Gross 75%, Net 60%, Drafts Ignored)"
);

// TEST 2: Balance Sheet Accounting Equation & Unclosed Net Income Roll-Forward
assert.equal(report.balanceSheet.total_current_assets_base, "690000.0000");
assert.equal(report.balanceSheet.total_inventory_base, "100000.0000");
assert.equal(report.balanceSheet.total_non_current_assets_base, "80000.0000");
assert.equal(report.balanceSheet.total_assets_base, "770000.0000");
assert.equal(report.balanceSheet.total_current_liabilities_base, "50000.0000");
assert.equal(report.balanceSheet.total_liabilities_base, "50000.0000");
assert.equal(report.balanceSheet.posted_equity_accounts_base, "600000.0000");
assert.equal(report.balanceSheet.current_period_net_profit_base, "120000.0000");
assert.equal(report.balanceSheet.total_equity_base, "720000.0000");
assert.equal(
  report.balanceSheet.total_liabilities_and_equity_base,
  "770000.0000"
);
assert.equal(report.balanceSheet.accounting_equation_variance_base, "0.0000");
assert.equal(report.balanceSheet.isAccountingEquationBalanced, true);
console.log(
  "✅ [PASS] Test 2: Balance Sheet Accounting Equation (Assets 770,000.0000 === Liabilities 50,000.0000 + Equity 720,000.0000)"
);

// TEST 3: Cash Flow Statement & Statement of Changes in Equity Reconciliation
assert.equal(report.cashFlowStatement.opening_cash_base, "500000.0000");
assert.equal(
  report.cashFlowStatement.operating_cash_inflows_base,
  "120000.0000"
);
assert.equal(
  report.cashFlowStatement.operating_cash_outflows_base,
  "30000.0000"
);
assert.equal(
  report.cashFlowStatement.net_cash_from_operating_base,
  "90000.0000"
);
assert.equal(
  report.cashFlowStatement.net_cash_from_investing_base,
  "-80000.0000"
);
assert.equal(
  report.cashFlowStatement.net_cash_from_financing_base,
  "0.0000"
);
assert.equal(report.cashFlowStatement.closing_cash_base, "510000.0000");
assert.equal(report.cashFlowStatement.balance_sheet_cash_base, "510000.0000");
assert.equal(report.cashFlowStatement.isReconciledToBalanceSheet, true);

assert.equal(report.changesInEquity.opening_equity_base, "600000.0000");
assert.equal(
  report.changesInEquity.current_period_net_profit_base,
  "120000.0000"
);
assert.equal(report.changesInEquity.closing_equity_base, "720000.0000");
assert.equal(report.changesInEquity.isReconciledToBalanceSheet, true);
console.log(
  "✅ [PASS] Test 3: Cash Flow Statement (Closing Cash 510,000.0000) & Statement of Changes in Equity (Closing Equity 720,000.0000) Reconciled 100%"
);

// TEST 4: Liquidity, Working Capital & Revenue Growth KPIs
assert.equal(report.kpis.working_capital_base, "640000.0000");
assert.equal(report.kpis.current_ratio, "13.8000");
assert.equal(report.kpis.quick_ratio, "11.8000");
assert.equal(report.kpis.revenue_growth_pct, "25.0000");
console.log(
  "✅ [PASS] Test 4: Financial Intelligence KPIs (Working Capital 640,000.0000, Current Ratio 13.8000x, Quick Ratio 11.8000x, Revenue Growth +25.0000%)"
);

// TEST 5: Multi-Dimensional Filtering & Drill-Down Transaction Traceability
assert.equal(report.drillDownByAccountId["acc-cash"]?.length, 4);
assert.equal(report.drillDownByAccountId["acc-rev"]?.length, 1);
assert.equal(
  report.drillDownByAccountId["acc-rev"]?.[0]?.entry_number,
  "JE-2026-0003"
);

const projectScoped = generateFinancialStatementsAndIntelligence({
  accounts: ACCOUNTS,
  journalEntries: JOURNAL_ENTRIES,
  filter: {
    companyId: COMPANY_A,
    costCenterId: CC_OPS,
    projectId: PROJ_ALPHA,
  },
});
assert.equal(projectScoped.incomeStatement.total_revenue_base, "200000.0000");
assert.equal(projectScoped.incomeStatement.net_profit_base, "120000.0000");
console.log(
  "✅ [PASS] Test 5: Multi-Dimensional Filtering (Cost Center + Project) & Underlying GL Transaction Drill-Down Traceability"
);

// TEST 6: Comparative Financial Statements (Period-over-Period Variances)
const comp = computeComparativeStatements({
  currentMetrics: [
    {
      key: "rev",
      labelEn: "Total Revenue",
      labelAr: "إجمالي الإيرادات",
      currentAmountBase: "200000.0000",
      priorAmountBase: "160000.0000",
    },
    {
      key: "exp",
      labelEn: "Operating Expenses",
      labelAr: "المصروفات التشغيلية",
      currentAmountBase: "30000.0000",
      priorAmountBase: "40000.0000",
    },
  ],
});
assert.equal(comp[0]?.absolute_change_base, "40000.0000");
assert.equal(comp[0]?.percentage_change_pct, "25.0000");
assert.equal(comp[1]?.absolute_change_base, "-10000.0000");
assert.equal(comp[1]?.percentage_change_pct, "-25.0000");
console.log(
  "✅ [PASS] Test 6: Comparative Financial Statements Variances (Absolute & Percentage Change)"
);

// TEST 7: Controlled Multi-Company Group Consolidation & Intercompany Eliminations
const consolidation = computeControlledGroupConsolidation({
  groupReportingCurrency: "EGP",
  entities: [
    {
      company_id: COMPANY_A,
      company_code: "COMP-A",
      company_name_en: "Egyptian Holding Co.",
      company_name_ar: "الشركة المصرية القابضة",
      base_currency: "EGP",
      translation_rate_to_group: "1.00000000",
      assets_base: "770000.0000",
      liabilities_base: "50000.0000",
      equity_base: "720000.0000",
      revenue_base: "200000.0000",
      expenses_base: "80000.0000",
    },
    {
      company_id: "22222222-2222-4222-8222-222222222222",
      company_code: "COMP-B",
      company_name_en: "International Subsidiary LLC",
      company_name_ar: "الشركة التابعة الدولية",
      base_currency: "USD",
      translation_rate_to_group: "50.00000000",
      assets_base: "10000.0000",
      liabilities_base: "2000.0000",
      equity_base: "8000.0000",
      revenue_base: "5000.0000",
      expenses_base: "3000.0000",
    },
  ],
  eliminations: [
    {
      description: "Eliminate intercompany management services & AR/AP balance",
      intercompany_revenue_expense_elimination_group: "25000.0000",
      intercompany_receivable_payable_elimination_group: "15000.0000",
    },
  ],
});

assert.equal(
  consolidation.pre_elimination_aggregation.assets_group,
  "1270000.0000"
);
assert.equal(
  consolidation.pre_elimination_aggregation.revenue_group,
  "450000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.assets_group,
  "1255000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.liabilities_group,
  "135000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.equity_group,
  "1120000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.revenue_group,
  "425000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.expenses_group,
  "205000.0000"
);
assert.equal(
  consolidation.post_elimination_consolidated.net_profit_group,
  "220000.0000"
);
assert.equal(consolidation.post_elimination_consolidated.isBalanced, true);
console.log(
  "✅ [PASS] Test 7: Controlled Multi-Company Consolidation (Currency Translation + Pre-Elimination vs. Post-Elimination Consolidated Balances Verified)"
);

// TEST 8: Deterministic Forecasting Engine & Zero-Fabrication Guard
const emptyForecast = computeFinancialForecastFromActuals({
  historicalPeriods: [],
  assumedRevenueGrowthPct: "10.0000",
  assumedExpenseGrowthPct: "5.0000",
  nextPeriodLabelEn: "Q2 Forecast",
  nextPeriodLabelAr: "توقعات الربع الثاني",
});
assert.equal(emptyForecast, null);

const validForecast = computeFinancialForecastFromActuals({
  historicalPeriods: [
    {
      period_code: "P1",
      actual_revenue_base: "180000.0000",
      actual_expense_base: "70000.0000",
    },
    {
      period_code: "P2",
      actual_revenue_base: "220000.0000",
      actual_expense_base: "90000.0000",
    },
  ],
  assumedRevenueGrowthPct: "10.0000",
  assumedExpenseGrowthPct: "5.0000",
  nextPeriodLabelEn: "P3 Forecast",
  nextPeriodLabelAr: "توقعات الفترة الثالثة",
});
assert.ok(validForecast);
assert.equal(validForecast.isForecast, true);
assert.equal(validForecast.projected_revenue_base, "220000.0000");
assert.equal(validForecast.projected_expense_base, "84000.0000");
assert.equal(validForecast.projected_net_profit_base, "136000.0000");
console.log(
  "✅ [PASS] Test 8: Deterministic Financial Forecasting (Explicitly Flagged isForecast=true with Documented Assumptions & Zero-Data Guard)"
);

console.log("==================================================================");
console.log("ALL 8 PHASE 7 FINANCIAL INTELLIGENCE TESTS PASSED (100% SUCCESS)");
console.log("==================================================================");
