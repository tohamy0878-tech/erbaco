import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  parseChartOfAccountsFromExcelBuffer,
  parseChartOfAccountsFromPdfText,
} from "../src/lib/export-import/excel-engine";
import {
  bulkImportChartOfAccountsSchema,
  updateChartOfAccountSchema,
} from "../src/features/general-ledger/validators";

console.log("==================================================================");
console.log("EXPORT & IMPORT ENGINE (EXCEL .XLSX + PDF) AUTOMATED TEST SUITE");
console.log("==================================================================");

// TEST 1: Round-trip Excel (.xlsx) with Arabic Headers -> Parser
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.json_to_sheet([
  {
    "رقم الحساب": "1000",
    "الحساب الأب": "",
    "اسم الحساب": "الأصول",
    "Account Name": "Assets",
    التصنيف: "أصول",
    "قابل للترحيل": "لا",
  },
  {
    "رقم الحساب": "1101",
    "الحساب الأب": "1000",
    "اسم الحساب": "النقدية بالبنك الأهلي",
    "Account Name": "NBE Bank Cash",
    التصنيف: "",
    "النوع الرقابي": "بنك",
    "قابل للترحيل": "نعم",
  },
  {
    "رقم الحساب": "4101",
    "الحساب الأب": "",
    "اسم الحساب": "إيرادات الاستشارات الهندسية",
    "Account Name": "",
    التصنيف: "",
    "قابل للترحيل": "نعم",
  },
]);
XLSX.utils.book_append_sheet(wb, ws, "COA");
const arrayBuf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

const parsedExcel = parseChartOfAccountsFromExcelBuffer(arrayBuf);
assert.equal(parsedExcel.length, 3);
assert.equal(parsedExcel[0]?.account_code, "1000");
assert.equal(parsedExcel[0]?.account_class, "asset");
assert.equal(parsedExcel[0]?.is_postable, false);

assert.equal(parsedExcel[1]?.account_code, "1101");
assert.equal(parsedExcel[1]?.parent_account_code, "1000");
assert.equal(parsedExcel[1]?.sub_ledger_type, "bank_cash");
assert.equal(parsedExcel[1]?.is_postable, true);

assert.equal(parsedExcel[2]?.account_code, "4101");
assert.equal(parsedExcel[2]?.account_class, "revenue");
assert.equal(parsedExcel[2]?.normal_balance, "credit");
assert.equal(parsedExcel[2]?.name_en, "إيرادات الاستشارات الهندسية");
console.log("✅ [PASS] Test 1: Bilingual Excel (.xlsx) Parsing & Automatic Account Class/Balance Inference");

// TEST 2: PDF Text Extraction -> Structured Chart of Accounts Parser
const samplePdfText = `
شجرة الحسابات — شركة النيل للخدمات
تاريخ الإصدار: 2026-11-25
1000 الأصول | Assets
1101 النقدية بالخزينة والبنوك - Cash and Banks
2101 الموردون والذمم الدائنة | Accounts Payable
4101 إيرادات المبيعات والخدمات
6101 الرواتب والأجور
`;

const parsedPdf = parseChartOfAccountsFromPdfText(samplePdfText);
assert.equal(parsedPdf.length, 5);
assert.equal(parsedPdf[0]?.account_code, "1000");
assert.equal(parsedPdf[0]?.is_postable, false);
assert.equal(parsedPdf[1]?.account_code, "1101");
assert.equal(parsedPdf[1]?.account_class, "asset");
assert.equal(parsedPdf[2]?.account_code, "2101");
assert.equal(parsedPdf[2]?.account_class, "liability");
assert.equal(parsedPdf[3]?.account_code, "4101");
assert.equal(parsedPdf[3]?.account_class, "revenue");
assert.equal(parsedPdf[4]?.account_code, "6101");
assert.equal(parsedPdf[4]?.account_class, "expense");
console.log("✅ [PASS] Test 2: PDF Text-Table Extraction & Bilingual Account Parsing");

// TEST 3: Bulk Import & Arabic-Only Update Validators
const COMP_ID = "11111111-1111-4111-8111-111111111111";
const ACC_ID = "22222222-2222-4222-8222-222222222222";

const bulkCheck = bulkImportChartOfAccountsSchema.safeParse({
  company_id: COMP_ID,
  rows: parsedExcel,
});
assert.equal(bulkCheck.success, true);

const updateArOnlyCheck = updateChartOfAccountSchema.safeParse({
  company_id: COMP_ID,
  account_id: ACC_ID,
  account_code: "1109",
  name_ar: "عهدة مشروع القاهرة",
  name_en: "",
  account_class: "asset",
  normal_balance: "debit",
  sub_ledger_type: "none",
  is_postable: true,
});
assert.equal(updateArOnlyCheck.success, true);
console.log("✅ [PASS] Test 3: Bulk Import & Arabic-Only COA Update Zod Validators");

console.log("==================================================================");
console.log("ALL 3 EXCEL & PDF EXPORT/IMPORT TESTS PASSED (100% SUCCESS)");
console.log("==================================================================");
