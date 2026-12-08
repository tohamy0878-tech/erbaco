import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { RECODED_IFRS_ASSETS_COA } from "../src/lib/accounting/recoded-assets-coa";
import { parseChartOfAccountsFromExcelBuffer } from "../src/lib/export-import/excel-engine";
import { generateFinancialStatementsAndIntelligence } from "../src/lib/accounting/financial-intelligence";
import type { ChartOfAccountNode } from "../src/types/erp";
import type { JournalEntryRecord } from "../src/lib/accounting/ledger-reports";

const outDir = path.resolve(process.cwd(), "docs", "coa");
fs.mkdirSync(outDir, { recursive: true });

// 1. Validate All 135 Accounts Integrity
assert.equal(RECODED_IFRS_ASSETS_COA.length, 135, "Expected all 135 asset accounts");

const seenCodes = new Set<string>();
const seenLegacy = new Set<string>();
for (const acc of RECODED_IFRS_ASSETS_COA) {
  assert.ok(!seenCodes.has(acc.account_code), `Duplicate account_code: ${acc.account_code}`);
  assert.ok(!seenLegacy.has(acc.legacy_code), `Duplicate legacy_code: ${acc.legacy_code}`);
  seenCodes.add(acc.account_code);
  seenLegacy.add(acc.legacy_code);
}

for (const acc of RECODED_IFRS_ASSETS_COA) {
  if (acc.parent_account_code) {
    assert.ok(
      seenCodes.has(acc.parent_account_code),
      `Missing parent_account_code ${acc.parent_account_code} for ${acc.account_code}`
    );
    assert.ok(
      acc.account_code.startsWith(acc.parent_account_code),
      `Child code ${acc.account_code} does not start with parent code ${acc.parent_account_code}`
    );
  }
  if (acc.account_type === "Contra Asset") {
    assert.equal(acc.normal_balance, "credit", `Contra Asset ${acc.account_code} must have credit normal_balance`);
  }
}

// 2. Write Excel (.xlsx) Workbook with 2 Sheets (Recoded COA + Coding Rules)
const wb = XLSX.utils.book_new();
wb.Workbook = { Views: [{ RTL: true }] };

const coaRows = RECODED_IFRS_ASSETS_COA.map((a) => ({
  account_code: a.account_code,
  legacy_code: a.legacy_code,
  parent_account_code: a.parent_account_code ?? "",
  level: a.level,
  account_name_ar: a.name_ar,
  account_name_en: a.name_en,
  account_type: a.account_type,
  normal_balance: a.normal_balance === "debit" ? "Debit" : "Credit",
  sub_ledger_type: a.sub_ledger_type,
  posting_allowed: a.is_postable ? "Yes" : "No",
  statement_section: a.statement_section,
  description_ar: a.description_ar,
}));

const wsCoa = XLSX.utils.json_to_sheet(coaRows);
wsCoa["!cols"] = [
  { wch: 14 },
  { wch: 14 },
  { wch: 18 },
  { wch: 8 },
  { wch: 44 },
  { wch: 46 },
  { wch: 14 },
  { wch: 14 },
  { wch: 22 },
  { wch: 14 },
  { wch: 22 },
  { wch: 56 },
];
XLSX.utils.book_append_sheet(wb, wsCoa, "شجرة الأصول المُعاد تكويدها");

const rulesRows = [
  {
    "المستوى": "المستوى 1 (خانة واحدة)",
    "النمط": "1",
    "النطاق المتاح": "1 للأصول (ويحجز 2–9 للالتزامات وحقوق الملكية والإيرادات والتكاليف والمصروفات)",
    "مثال": "1 — الأصول",
  },
  {
    "المستوى": "المستوى 2 (خانتان)",
    "النمط": "1X",
    "النطاق المتاح": "11 غير متداولة | 12 متداولة | 13–19 محجوز للتوسع المستقبلي (مثل أصول محتفظ بها للبيع IFRS 5)",
    "مثال": "11 الأصول غير المتداولة / 12 الأصول المتداولة",
  },
  {
    "المستوى": "المستوى 3 (4 خانات)",
    "النمط": "1XYY",
    "النطاق المتاح": "01–88 فئات رئيسية (80+ خانة للتوسع) | 89 محجوز دائماً لفئة (أخرى)",
    "مثال": "1101 الأصول الثابتة | 1189 أصول أخرى غير متداولة",
  },
  {
    "المستوى": "المستوى 4 (6 خانات)",
    "النمط": "1XYYZZ",
    "النطاق المتاح": "01–88 حسابات/مجموعات نشطة | 89 محجوز لـ (أخرى) | 90 مجمع إهلاك/إطفاء | 91 مجمع اضمحلال | 95 مخصص خسائر ائتمان/هبوط",
    "مثال": "110101 الأراضي | 110189 أصول ثابتة أخرى | 110190 مجمع الإهلاك",
  },
  {
    "المستوى": "المستوى 5 (9 خانات)",
    "النمط": "1XYYZZNNN",
    "النطاق المتاح": "001–898 حسابات تحليلية فرعية (حتى 898 حساباً!) | 899 محجوز لـ (أخرى) | 901–999 حسابات مقابلة مرآتية (001 ↔ 901)",
    "مثال": "120301001 العملاء المحليون ↔ 120301901 مخصص خسائر الائتمان – عملاء محليون",
  },
];
const wsRules = XLSX.utils.json_to_sheet(rulesRows);
wsRules["!cols"] = [{ wch: 24 }, { wch: 14 }, { wch: 68 }, { wch: 52 }];
XLSX.utils.book_append_sheet(wb, wsRules, "دليل قواعد التكويد المرن");

const xlsxPath = path.join(outDir, "assets_chart_of_accounts_recoded.xlsx");
XLSX.writeFile(wb, xlsxPath);

// 3. Write UTF-8 BOM CSV File
const csvRaw = XLSX.utils.sheet_to_csv(wsCoa);
const csvPath = path.join(outDir, "assets_chart_of_accounts_recoded.csv");
fs.writeFileSync(csvPath, "\uFEFF" + csvRaw, "utf8");

// 4. Round-Trip Test: Parse the Generated .xlsx via our ERP Importer!
const fileBuf = fs.readFileSync(xlsxPath);
const arrayBuf = fileBuf.buffer.slice(
  fileBuf.byteOffset,
  fileBuf.byteOffset + fileBuf.byteLength
);
const parsed = parseChartOfAccountsFromExcelBuffer(arrayBuf);
assert.equal(parsed.length, 135, "Round-trip Excel import must yield all 135 accounts");

const eclLocal = parsed.find((r) => r.account_code === "120301901");
assert.ok(eclLocal);
assert.equal(eclLocal.normal_balance, "credit");
assert.equal(eclLocal.is_postable, true);

const ppeHeader = parsed.find((r) => r.account_code === "1101");
assert.ok(ppeHeader);
assert.equal(ppeHeader.is_postable, false);

// 5. Verify IFRS Balance Sheet Classification (11=Non-Current, 12=Current, Contra Asset subtracts!)
const COMP_ID = "11111111-1111-4111-8111-111111111111";
const testAccounts: ChartOfAccountNode[] = [
  ...RECODED_IFRS_ASSETS_COA.map((a) => ({
    id: `acc-${a.account_code}`,
    company_id: COMP_ID,
    parent_account_id: a.parent_account_code ? `acc-${a.parent_account_code}` : null,
    account_code: a.account_code,
    name_en: a.name_en,
    name_ar: a.name_ar,
    account_class: a.account_class,
    normal_balance: a.normal_balance,
    sub_ledger_type: a.sub_ledger_type,
    level: a.level,
    is_postable: a.is_postable,
    requires_cost_center: false,
    requires_project: false,
    requires_partner: false,
    currency_code: null,
    is_active: true,
  })),
  {
    id: "acc-3101",
    company_id: COMP_ID,
    parent_account_id: null,
    account_code: "3101",
    name_en: "Share Capital",
    name_ar: "رأس المال",
    account_class: "equity",
    normal_balance: "credit",
    sub_ledger_type: "none",
    level: 2,
    is_postable: true,
    requires_cost_center: false,
    requires_project: false,
    requires_partner: false,
    currency_code: null,
    is_active: true,
  },
];

// Post: Land (110101) DR 500,000 + Buildings (110102) DR 300,000 + Acc Dep (110190) CR 50,000
//     + Cairo Treasury (120101001) DR 200,000 + Share Capital (3101) CR 950,000
// Expected: Non-Current Assets = 750,000.0000 (Net of Acc Dep!), Current Assets = 200,000.0000, Total Assets = 950,000.0000 === Equity 950,000.0000!
const sampleEntry: JournalEntryRecord = {
  id: "je-ifrs-1",
  company_id: COMP_ID,
  branch_id: null,
  fiscal_year_id: "fy-1",
  fiscal_period_id: "fp-1",
  accounting_document_id: null,
  entry_number: "JE-IFRS-001",
  idempotency_key: null,
  entry_date: "2026-01-01",
  posting_date: "2026-01-01",
  source_module: "manual_gl",
  reference_number: "OPENING-BALANCE",
  description_en: "[OPENING] IFRS Assets Opening",
  description_ar: "قيد افتتاحي للأصول",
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
    {
      id: "l1",
      company_id: COMP_ID,
      journal_entry_id: "je-ifrs-1",
      line_number: 1,
      account_id: "acc-110101",
      department_id: null,
      cost_center_id: null,
      project_id: null,
      customer_id: null,
      supplier_id: null,
      description: "Land",
      transaction_currency: "EGP",
      exchange_rate: "1.00000000",
      transaction_debit: "500000.0000",
      transaction_credit: "0.0000",
      base_debit: "500000.0000",
      base_credit: "0.0000",
      reporting_debit: "500000.0000",
      reporting_credit: "0.0000",
    },
    {
      id: "l2",
      company_id: COMP_ID,
      journal_entry_id: "je-ifrs-1",
      line_number: 2,
      account_id: "acc-110102",
      department_id: null,
      cost_center_id: null,
      project_id: null,
      customer_id: null,
      supplier_id: null,
      description: "Buildings",
      transaction_currency: "EGP",
      exchange_rate: "1.00000000",
      transaction_debit: "300000.0000",
      transaction_credit: "0.0000",
      base_debit: "300000.0000",
      base_credit: "0.0000",
      reporting_debit: "300000.0000",
      reporting_credit: "0.0000",
    },
    {
      id: "l3",
      company_id: COMP_ID,
      journal_entry_id: "je-ifrs-1",
      line_number: 3,
      account_id: "acc-110190",
      department_id: null,
      cost_center_id: null,
      project_id: null,
      customer_id: null,
      supplier_id: null,
      description: "Accumulated Depreciation",
      transaction_currency: "EGP",
      exchange_rate: "1.00000000",
      transaction_debit: "0.0000",
      transaction_credit: "50000.0000",
      base_debit: "0.0000",
      base_credit: "50000.0000",
      reporting_debit: "0.0000",
      reporting_credit: "50000.0000",
    },
    {
      id: "l4",
      company_id: COMP_ID,
      journal_entry_id: "je-ifrs-1",
      line_number: 4,
      account_id: "acc-120101001",
      department_id: null,
      cost_center_id: null,
      project_id: null,
      customer_id: null,
      supplier_id: null,
      description: "Cairo Treasury",
      transaction_currency: "EGP",
      exchange_rate: "1.00000000",
      transaction_debit: "200000.0000",
      transaction_credit: "0.0000",
      base_debit: "200000.0000",
      base_credit: "0.0000",
      reporting_debit: "200000.0000",
      reporting_credit: "0.0000",
    },
    {
      id: "l5",
      company_id: COMP_ID,
      journal_entry_id: "je-ifrs-1",
      line_number: 5,
      account_id: "acc-3101",
      department_id: null,
      cost_center_id: null,
      project_id: null,
      customer_id: null,
      supplier_id: null,
      description: "Share Capital",
      transaction_currency: "EGP",
      exchange_rate: "1.00000000",
      transaction_debit: "0.0000",
      transaction_credit: "950000.0000",
      base_debit: "0.0000",
      base_credit: "950000.0000",
      reporting_debit: "0.0000",
      reporting_credit: "950000.0000",
    },
  ],
};

const stmt = generateFinancialStatementsAndIntelligence({
  accounts: testAccounts,
  journalEntries: [sampleEntry],
  filter: { companyId: COMP_ID },
});

assert.equal(stmt.balanceSheet.total_non_current_assets_base, "750000.0000");
assert.equal(stmt.balanceSheet.total_current_assets_base, "200000.0000");
assert.equal(stmt.balanceSheet.total_assets_base, "950000.0000");
assert.equal(stmt.balanceSheet.isAccountingEquationBalanced, true);
assert.equal(stmt.cashFlowStatement.closing_cash_base, "200000.0000");
assert.equal(stmt.cashFlowStatement.isReconciledToBalanceSheet, true);

console.log("✅ Generated:", xlsxPath);
console.log("✅ Generated:", csvPath);
console.log("✅ Verified all 135 Re-Coded IFRS Asset accounts (5 levels, 0 duplicates, 100% parent integrity)");
console.log("✅ Verified Round-Trip Excel (.xlsx) Import & IFRS Balance Sheet (Non-Current 750,000 net of Acc. Dep + Current 200,000 = 950,000 Balanced!)");
