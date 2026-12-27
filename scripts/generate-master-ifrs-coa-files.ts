import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import {
  FULL_MASTER_IFRS_COA,
  MASTER_IFRS_ASSETS_COA,
  MASTER_IFRS_CLASSES_4_TO_5,
  MASTER_IFRS_LIABILITIES_EQUITY_COA,
} from "../src/lib/accounting/master-ifrs-coa";
import { parseChartOfAccountsFromExcelBuffer } from "../src/lib/export-import/excel-engine";
import { generateFinancialStatementsAndIntelligence } from "../src/lib/accounting/financial-intelligence";
import type { ChartOfAccountNode } from "../src/types/erp";
import type { JournalEntryRecord } from "../src/lib/accounting/ledger-reports";

const outDir = path.resolve(process.cwd(), "docs", "coa");
fs.mkdirSync(outDir, { recursive: true });

// 1. Validate Entire Final Approved Consolidated COA (407 Accounts — Corrected Rev2, Classes 1–5, Levels 1–6)
const seenCodes = new Set<string>();
for (const acc of FULL_MASTER_IFRS_COA) {
  assert.ok(
    !seenCodes.has(acc.account_code),
    `Duplicate account_code: ${acc.account_code}`
  );
  seenCodes.add(acc.account_code);
}

for (const acc of FULL_MASTER_IFRS_COA) {
  if (acc.parent_account_code) {
    assert.ok(
      seenCodes.has(acc.parent_account_code),
      `Missing parent_account_code ${acc.parent_account_code} for ${acc.account_code}`
    );
    assert.ok(
      acc.account_code.startsWith(acc.parent_account_code),
      `Child code ${acc.account_code} must start with parent code ${acc.parent_account_code}`
    );
  }
}

const countsByClass = {
  asset: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "asset").length,
  liability: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "liability")
    .length,
  equity: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "equity")
    .length,
  revenue: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "revenue")
    .length,
  cogs: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "cogs").length,
  expense: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "expense")
    .length,
};

assert.equal(FULL_MASTER_IFRS_COA.length, 407);
assert.deepEqual(countsByClass, {
  asset: 132,
  liability: 49,
  equity: 26,
  revenue: 47,
  cogs: 34,
  expense: 119,
});

// 2. Write Multi-Sheet Excel (.xlsx) Workbook (7 RTL Tabs)
const wb = XLSX.utils.book_new();
wb.Workbook = { Views: [{ RTL: true }] };

const mapRow = (a: (typeof FULL_MASTER_IFRS_COA)[number]) => ({
  account_code: a.account_code,
  parent_account_code: a.parent_account_code ?? "",
  level: a.level,
  account_name_ar: a.name_ar,
  account_name_en: a.name_en,
  account_type: a.account_type,
  account_class: a.account_class,
  normal_balance: a.normal_balance === "debit" ? "Debit" : "Credit",
  sub_ledger_type: a.sub_ledger_type,
  posting_allowed: a.is_postable ? "Yes" : "No",
  requires_cost_center: a.requires_cost_center ? "Yes" : "No",
  requires_project: a.requires_project ? "Yes" : "No",
  statement_section: a.statement_section,
  approval_status: a.approval_status ?? "APPROVED",
  decision_date: a.decision_date ?? "2026-12-07",
  description_ar: a.description_ar,
});

const colWidths = [
  { wch: 14 },
  { wch: 18 },
  { wch: 8 },
  { wch: 44 },
  { wch: 46 },
  { wch: 20 },
  { wch: 14 },
  { wch: 14 },
  { wch: 22 },
  { wch: 14 },
  { wch: 16 },
  { wch: 14 },
  { wch: 24 },
  { wch: 14 },
  { wch: 14 },
  { wch: 56 },
];

const addSheet = (
  workbook: XLSX.WorkBook,
  name: string,
  list: typeof FULL_MASTER_IFRS_COA
) => {
  const ws = XLSX.utils.json_to_sheet(list.map(mapRow));
  ws["!cols"] = colWidths;
  XLSX.utils.book_append_sheet(workbook, ws, name.slice(0, 31));
  return ws;
};

const wsAll = addSheet(wb, "الشجرة النهائية (407)", FULL_MASTER_IFRS_COA);
addSheet(
  wb,
  "1-الأصول (132)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "asset")
);
addSheet(
  wb,
  "2-الالتزامات (49)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "liability")
);
addSheet(
  wb,
  "3-حقوق الملكية (26)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "equity")
);
addSheet(
  wb,
  "4-الإيرادات (47)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "revenue")
);
addSheet(
  wb,
  "51-التكاليف (34)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "cogs")
);
addSheet(
  wb,
  "52-58-المصروفات (119)",
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "expense")
);

const xlsxPath = path.join(outDir, "master_ifrs_chart_of_accounts_full.xlsx");
XLSX.writeFile(wb, xlsxPath);

const finalXlsxPath = path.join(
  outDir,
  "final_approved_chart_of_accounts.xlsx"
);
XLSX.writeFile(wb, finalXlsxPath);

const csvPath = path.join(outDir, "master_ifrs_chart_of_accounts_full.csv");
fs.writeFileSync(csvPath, "\uFEFF" + XLSX.utils.sheet_to_csv(wsAll), "utf8");

// Section Workbooks
const wbAssets = XLSX.utils.book_new();
wbAssets.Workbook = { Views: [{ RTL: true }] };
const wsAssets = addSheet(wbAssets, "الأصول المعتمدة (132)", MASTER_IFRS_ASSETS_COA);
XLSX.writeFile(wbAssets, path.join(outDir, "assets_coa_recoded.xlsx"));
fs.writeFileSync(
  path.join(outDir, "assets_coa_recoded.csv"),
  "\uFEFF" + XLSX.utils.sheet_to_csv(wsAssets),
  "utf8"
);

const wbLE = XLSX.utils.book_new();
wbLE.Workbook = { Views: [{ RTL: true }] };
const wsLE = addSheet(
  wbLE,
  "الالتزامات والملكية (75)",
  MASTER_IFRS_LIABILITIES_EQUITY_COA
);
XLSX.writeFile(wbLE, path.join(outDir, "liabilities_equity_coa_recoded.xlsx"));
fs.writeFileSync(
  path.join(outDir, "liabilities_equity_coa_recoded.csv"),
  "\uFEFF" + XLSX.utils.sheet_to_csv(wsLE),
  "utf8"
);

const wbRE = XLSX.utils.book_new();
wbRE.Workbook = { Views: [{ RTL: true }] };
const wsRE = addSheet(
  wbRE,
  "الإيرادات والمصروفات (200)",
  MASTER_IFRS_CLASSES_4_TO_5
);
XLSX.writeFile(wbRE, path.join(outDir, "revenues_expenses_coa_official.xlsx"));
fs.writeFileSync(
  path.join(outDir, "revenues_expenses_coa_official.csv"),
  "\uFEFF" + XLSX.utils.sheet_to_csv(wsRE),
  "utf8"
);

// 3. Round-Trip Excel Importer Verification
const fileBuf = fs.readFileSync(xlsxPath);
const arrayBuf = fileBuf.buffer.slice(
  fileBuf.byteOffset,
  fileBuf.byteOffset + fileBuf.byteLength
);
const parsed = parseChartOfAccountsFromExcelBuffer(arrayBuf);
assert.equal(parsed.length, FULL_MASTER_IFRS_COA.length);

// 4. Full IFRS End-to-End Financial Statements Verification using Official Final Approved Postable Codes!
// Opening: Cairo Treasury (12010101) DR 400,000 + Machinery & Equipment (110103) DR 600,000
//        = Non-Current Lease Liabilities (210201) CR 250,000 + Local Suppliers (220101) CR 150,000 + Issued & Paid-up Capital (311001) CR 600,000
// Period Activity:
//   TOT Revenue (410101) CR 300,000; TOT Returns Contra Revenue (430101) DR 20,000 => Net Revenue = 280,000
//   TOT Lecturers Cost (5101010101 COGS) DR 100,000; Admin Salaries (5401) DR 50,000; Lab Equipment Dep Expense (550107) DR 30,000 / Accum Dep (11019008 Contra Asset) CR 30,000
//   Cash received from sales: DR 280,000; Cash paid for COGS & Salaries: CR 150,000 => Closing Cash = 530,000
const COMP_ID = "11111111-1111-4111-8111-111111111111";
const testAccounts: ChartOfAccountNode[] = FULL_MASTER_IFRS_COA.map((a) => ({
  id: `acc-${a.account_code}`,
  company_id: COMP_ID,
  parent_account_id: a.parent_account_code
    ? `acc-${a.parent_account_code}`
    : null,
  account_code: a.account_code,
  name_en: a.name_en,
  name_ar: a.name_ar,
  account_class: a.account_class,
  normal_balance: a.normal_balance,
  sub_ledger_type: a.sub_ledger_type,
  level: a.level,
  is_postable: a.is_postable,
  requires_cost_center: Boolean(a.requires_cost_center),
  requires_project: Boolean(a.requires_project),
  requires_partner: false,
  currency_code: null,
  is_active: true,
}));

const mkLine = (
  jeId: string,
  n: number,
  code: string,
  dr: string,
  cr: string
) => ({
  id: `${jeId}-${n}`,
  company_id: COMP_ID,
  journal_entry_id: jeId,
  line_number: n,
  account_id: `acc-${code}`,
  department_id: null,
  cost_center_id: null,
  project_id: null,
  customer_id: null,
  supplier_id: null,
  description: code,
  transaction_currency: "EGP",
  exchange_rate: "1.00000000",
  transaction_debit: dr,
  transaction_credit: cr,
  base_debit: dr,
  base_credit: cr,
  reporting_debit: dr,
  reporting_credit: cr,
});

const entries: JournalEntryRecord[] = [
  {
    id: "je-open",
    company_id: COMP_ID,
    branch_id: null,
    fiscal_year_id: "fy-1",
    fiscal_period_id: "fp-1",
    accounting_document_id: null,
    entry_number: "JE-001",
    idempotency_key: null,
    entry_date: "2026-01-01",
    posting_date: "2026-01-01",
    source_module: "manual_gl",
    reference_number: "OPENING-BALANCE",
    description_en: "[OPENING] Full Final IFRS Opening",
    description_ar: "قيد افتتاحي",
    transaction_currency: "EGP",
    base_currency: "EGP",
    exchange_rate: "1.00000000",
    total_transaction_debit: "1000000.0000",
    total_transaction_credit: "1000000.0000",
    total_base_debit: "1000000.0000",
    total_base_credit: "1000000.0000",
    status: "posted",
    is_adjustment: false,
    reversed_entry_id: null,
    reversal_reason: null,
    created_by: null,
    approved_by: null,
    posted_by: null,
    posted_at: "2026-01-01",
    created_at: "2026-01-01",
    lines: [
      mkLine("je-open", 1, "12010101", "400000.0000", "0.0000"),
      mkLine("je-open", 2, "110103", "600000.0000", "0.0000"),
      mkLine("je-open", 3, "210201", "0.0000", "250000.0000"),
      mkLine("je-open", 4, "220101", "0.0000", "150000.0000"),
      mkLine("je-open", 5, "311001", "0.0000", "600000.0000"),
    ],
  },
  {
    id: "je-ops",
    company_id: COMP_ID,
    branch_id: null,
    fiscal_year_id: "fy-1",
    fiscal_period_id: "fp-1",
    accounting_document_id: null,
    entry_number: "JE-002",
    idempotency_key: null,
    entry_date: "2026-01-15",
    posting_date: "2026-01-15",
    source_module: "manual_gl",
    reference_number: "OPS-001",
    description_en: "Sales, Returns, COGS, Salaries & Depreciation",
    description_ar: "مبيعات ومردودات وتكاليف وإهلاك",
    transaction_currency: "EGP",
    base_currency: "EGP",
    exchange_rate: "1.00000000",
    total_transaction_debit: "480000.0000",
    total_transaction_credit: "480000.0000",
    total_base_debit: "480000.0000",
    total_base_credit: "480000.0000",
    status: "posted",
    is_adjustment: false,
    reversed_entry_id: null,
    reversal_reason: null,
    created_by: null,
    approved_by: null,
    posted_by: null,
    posted_at: "2026-01-15",
    created_at: "2026-01-15",
    lines: [
      mkLine("je-ops", 1, "12010101", "280000.0000", "0.0000"),
      mkLine("je-ops", 2, "430101", "20000.0000", "0.0000"),
      mkLine("je-ops", 3, "410101", "0.0000", "300000.0000"),
      mkLine("je-ops", 4, "5101010101", "100000.0000", "0.0000"),
      mkLine("je-ops", 5, "5401", "50000.0000", "0.0000"),
      mkLine("je-ops", 6, "12010101", "0.0000", "150000.0000"),
      mkLine("je-ops", 7, "550107", "30000.0000", "0.0000"),
      mkLine("je-ops", 8, "11019008", "0.0000", "30000.0000"),
    ],
  },
];

const stmt = generateFinancialStatementsAndIntelligence({
  accounts: testAccounts,
  journalEntries: entries,
  filter: { companyId: COMP_ID },
});

assert.equal(stmt.incomeStatement.total_revenue_base, "280000.0000");
assert.equal(stmt.incomeStatement.gross_profit_base, "180000.0000");
assert.equal(stmt.incomeStatement.net_profit_base, "100000.0000");
assert.equal(stmt.balanceSheet.total_non_current_assets_base, "570000.0000");
assert.equal(stmt.balanceSheet.total_current_assets_base, "530000.0000");
assert.equal(stmt.balanceSheet.total_assets_base, "1100000.0000");
assert.equal(
  stmt.balanceSheet.total_non_current_liabilities_base,
  "250000.0000"
);
assert.equal(stmt.balanceSheet.total_current_liabilities_base, "150000.0000");
assert.equal(stmt.balanceSheet.total_liabilities_base, "400000.0000");
assert.equal(stmt.balanceSheet.total_equity_base, "700000.0000");
assert.equal(stmt.balanceSheet.isAccountingEquationBalanced, true);
assert.equal(stmt.cashFlowStatement.closing_cash_base, "530000.0000");
assert.equal(stmt.cashFlowStatement.isReconciledToBalanceSheet, true);

console.log("✅ Generated:", finalXlsxPath);
console.log("✅ Generated:", xlsxPath);
console.log("✅ Generated:", csvPath);
console.log(
  `✅ Verified Final Approved Consolidated COA: ${FULL_MASTER_IFRS_COA.length} Accounts`,
  countsByClass
);
console.log(
  "✅ Verified IFRS Balance Sheet (NCA 570k + CA 530k = 1,100k === NCL 250k + CL 150k + Equity 700k) & Net Revenue after Returns (280k)!"
);
