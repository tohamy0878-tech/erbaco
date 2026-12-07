import * as XLSX from "xlsx";
import type {
  AccountClass,
  Locale,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

export interface ExcelColumnDef {
  key: string;
  header: string;
  width?: number;
}

export interface ExcelSheetInput {
  sheetName: string;
  title?: string;
  subtitle?: string;
  columns: ExcelColumnDef[];
  rows: Array<Record<string, string | number | boolean | null | undefined>>;
}

export interface ParsedCoaImportRow {
  account_code: string;
  parent_account_code: string | null;
  name_ar: string;
  name_en: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  sub_ledger_type: SubLedgerControlType;
  is_postable: boolean;
  requires_cost_center: boolean;
  requires_project: boolean;
  source_note?: string;
}

function sanitizeSheetName(name: string): string {
  return name.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet1";
}

/**
 * Exports one or more structured tables into a genuine `.xlsx` Excel workbook
 * with proper Arabic RTL sheet views, auto-fitted column widths, and optional titles.
 */
export function exportMultiSheetExcelXlsx(params: {
  filename: string;
  sheets: ExcelSheetInput[];
  rtl?: boolean;
}): void {
  const wb = XLSX.utils.book_new();
  wb.Workbook = {
    Views: [{ RTL: Boolean(params.rtl) }],
  };

  for (const sheet of params.sheets) {
    const aoa: Array<Array<string | number | boolean>> = [];

    if (sheet.title) {
      aoa.push([sheet.title]);
    }
    if (sheet.subtitle) {
      aoa.push([sheet.subtitle]);
    }
    if (sheet.title || sheet.subtitle) {
      aoa.push([]);
    }

    aoa.push(sheet.columns.map((c) => c.header));

    for (const row of sheet.rows) {
      aoa.push(
        sheet.columns.map((c) => {
          const val = row[c.key];
          if (val === null || val === undefined) return "";
          return val;
        })
      );
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = sheet.columns.map((c) => {
      const headerLen = c.header.length;
      let maxLen = headerLen;
      for (const r of sheet.rows.slice(0, 200)) {
        const len = String(r[c.key] ?? "").length;
        if (len > maxLen) maxLen = len;
      }
      return { wch: c.width ?? Math.min(Math.max(maxLen + 4, 14), 48) };
    });

    const safeName = sanitizeSheetName(sheet.sheetName);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }

  const finalName = params.filename.endsWith(".xlsx")
    ? params.filename
    : `${params.filename}.xlsx`;

  XLSX.writeFile(wb, finalName);
}

/**
 * Convenience wrapper for exporting a single table to `.xlsx`.
 */
export function exportTableToExcelXlsx(params: {
  filename: string;
  sheetName: string;
  title?: string;
  subtitle?: string;
  columns: ExcelColumnDef[];
  rows: Array<Record<string, string | number | boolean | null | undefined>>;
  rtl?: boolean;
}): void {
  exportMultiSheetExcelXlsx({
    filename: params.filename,
    rtl: params.rtl,
    sheets: [
      {
        sheetName: params.sheetName,
        title: params.title,
        subtitle: params.subtitle,
        columns: params.columns,
        rows: params.rows,
      },
    ],
  });
}

/**
 * Downloads a ready-to-fill Bilingual Chart of Accounts Excel template (`.xlsx`)
 * so accountants can edit their company's Chart of Accounts in Excel and import it.
 */
export function downloadChartOfAccountsTemplateXlsx(locale: Locale): void {
  const isAr = locale === "ar";
  exportTableToExcelXlsx({
    filename: "chart_of_accounts_import_template.xlsx",
    sheetName: isAr ? "قالب دليل الحسابات" : "COA Template",
    rtl: isAr,
    columns: [
      { key: "account_code", header: "account_code", width: 16 },
      { key: "parent_account_code", header: "parent_account_code", width: 20 },
      { key: "name_ar", header: "name_ar", width: 32 },
      { key: "name_en", header: "name_en", width: 32 },
      { key: "account_class", header: "account_class", width: 16 },
      { key: "normal_balance", header: "normal_balance", width: 16 },
      { key: "sub_ledger_type", header: "sub_ledger_type", width: 20 },
      { key: "is_postable", header: "is_postable", width: 14 },
      { key: "requires_cost_center", header: "requires_cost_center", width: 20 },
      { key: "requires_project", header: "requires_project", width: 18 },
    ],
    rows: [
      {
        account_code: "1",
        parent_account_code: "",
        name_ar: "الأصول",
        name_en: "Assets",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "11",
        parent_account_code: "1",
        name_ar: "الأصول غير المتداولة",
        name_en: "Non-Current Assets",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "1101",
        parent_account_code: "11",
        name_ar: "الأصول الثابتة (الممتلكات والآلات والمعدات)",
        name_en: "Property, Plant & Equipment",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "110101",
        parent_account_code: "1101",
        name_ar: "الأراضي والمباني",
        name_en: "Land & Buildings",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "110191",
        parent_account_code: "1101",
        name_ar: "مجمع إهلاك المباني (حساب مقابل)",
        name_en: "Accumulated Depreciation – Buildings (Contra)",
        account_class: "asset",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "12",
        parent_account_code: "1",
        name_ar: "الأصول المتداولة",
        name_en: "Current Assets",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "1201",
        parent_account_code: "12",
        name_ar: "النقدية وما في حكمها",
        name_en: "Cash & Cash Equivalents",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "120101",
        parent_account_code: "1201",
        name_ar: "النقدية بالصناديق",
        name_en: "Cash on Hand",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "120101001",
        parent_account_code: "120101",
        name_ar: "الصندوق الرئيسي",
        name_en: "Main Cashbox",
        account_class: "asset",
        normal_balance: "debit",
        sub_ledger_type: "bank_cash",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "2",
        parent_account_code: "",
        name_ar: "الالتزامات",
        name_en: "Liabilities",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "22",
        parent_account_code: "2",
        name_ar: "الالتزامات المتداولة",
        name_en: "Current Liabilities",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "2201",
        parent_account_code: "22",
        name_ar: "الموردون والدائنون التجاريون",
        name_en: "Trade Payables",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "220101",
        parent_account_code: "2201",
        name_ar: "موردون محليون",
        name_en: "Local Suppliers",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "accounts_payable",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "2207",
        parent_account_code: "22",
        name_ar: "دائنون متنوعون",
        name_en: "Sundry Creditors",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "220702",
        parent_account_code: "2207",
        name_ar: "ضرائب ورسوم مستحقة",
        name_en: "Taxes & Duties Payable",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "220702001",
        parent_account_code: "220702",
        name_ar: "ضريبة القيمة المضافة المستحقة",
        name_en: "VAT Payable",
        account_class: "liability",
        normal_balance: "credit",
        sub_ledger_type: "tax_control",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "4",
        parent_account_code: "",
        name_ar: "الإيرادات والمكاسب",
        name_en: "Revenues & Gains",
        account_class: "revenue",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "41",
        parent_account_code: "4",
        name_ar: "إيرادات الخدمات",
        name_en: "Service Revenue",
        account_class: "revenue",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "4101",
        parent_account_code: "41",
        name_ar: "إيرادات خدمات الأفراد",
        name_en: "B2C Service Revenue",
        account_class: "revenue",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "410101",
        parent_account_code: "4101",
        name_ar: "إيرادات برامج تدريب المدربين",
        name_en: "TOT Programs Revenue",
        account_class: "revenue",
        normal_balance: "credit",
        sub_ledger_type: "none",
        is_postable: "YES",
        requires_cost_center: "NO",
        requires_project: "YES",
      },
      {
        account_code: "5",
        parent_account_code: "",
        name_ar: "التكاليف والمصروفات",
        name_en: "Costs & Expenses",
        account_class: "expense",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "54",
        parent_account_code: "5",
        name_ar: "المصروفات العمومية والإدارية",
        name_en: "General & Administrative Expenses",
        account_class: "expense",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "NO",
        requires_cost_center: "NO",
        requires_project: "NO",
      },
      {
        account_code: "5401",
        parent_account_code: "54",
        name_ar: "رواتب وأجور العاملين بالإدارة العامة",
        name_en: "Administrative & General Staff Salaries & Wages",
        account_class: "expense",
        normal_balance: "debit",
        sub_ledger_type: "none",
        is_postable: "YES",
        requires_cost_center: "YES",
        requires_project: "NO",
      },
    ],
  });
}

// -----------------------------------------------------------------------------
// SMART PARSING HELPERS (EXCEL / CSV / PDF -> Chart of Accounts Rows)
// -----------------------------------------------------------------------------

export function inferAccountClassFromTextOrCode(
  rawClass: string | null | undefined,
  code: string
): AccountClass {
  const c = (rawClass ?? "").trim().toLowerCase();
  if (
    c.includes("asset") ||
    c.includes("أصل") ||
    c.includes("أصول") ||
    c.includes("اصول") ||
    c.includes("موجودات")
  ) {
    return "asset";
  }
  if (
    c.includes("liab") ||
    c.includes("التزام") ||
    c.includes("خصوم") ||
    c.includes("مطلوبات")
  ) {
    return "liability";
  }
  if (
    c.includes("equit") ||
    c.includes("ملكي") ||
    c.includes("حقوق") ||
    c.includes("رأس مال")
  ) {
    return "equity";
  }
  if (
    c.includes("cogs") ||
    c.includes("cost of") ||
    c.includes("تكلفة الإيراد") ||
    c.includes("تكلفة المبيعات")
  ) {
    return "cogs";
  }
  if (
    c.includes("rev") ||
    c.includes("gain") ||
    c.includes("إيراد") ||
    c.includes("ايراد") ||
    c.includes("مكاسب") ||
    c.includes("مبيعات")
  ) {
    return "revenue";
  }
  if (
    c.includes("exp") ||
    c.includes("loss") ||
    c.includes("depreciation") ||
    c.includes("amortization") ||
    c.includes("financing") ||
    c.includes("tax") ||
    c.includes("مصروف") ||
    c.includes("مصاريف") ||
    c.includes("خسائر") ||
    c.includes("إهلاك") ||
    c.includes("إطفاء") ||
    c.includes("تمويل")
  ) {
    return "expense";
  }

  const digits = code.replace(/\D/g, "");
  if (digits.startsWith("51")) return "cogs";
  if (digits.startsWith("5")) return "expense";
  const firstDigit = digits.charAt(0);
  switch (firstDigit) {
    case "1":
      return "asset";
    case "2":
      return "liability";
    case "3":
      return "equity";
    case "4":
      return "revenue";
    default:
      return "expense";
  }
}

export function inferNormalBalance(
  rawBalance: string | null | undefined,
  accountClass: AccountClass
): NormalBalance {
  const b = (rawBalance ?? "").trim().toLowerCase();
  if (b === "debit" || b === "dr" || b === "مدين") return "debit";
  if (b === "credit" || b === "cr" || b === "دائن") return "credit";
  if (b.startsWith("دائن")) return "credit";
  if (b.startsWith("مدين أو دائن")) {
    return accountClass === "equity" ? "credit" : "debit";
  }
  if (b.includes("مدين") && !b.includes("دائن")) return "debit";
  if (b.includes("دائن") && !b.includes("مدين")) return "credit";
  // "VARIABLE" (e.g., OCI Reserves / Prior Period Adjustments) defaults to the class natural balance
  return accountClass === "asset" ||
    accountClass === "cogs" ||
    accountClass === "expense"
    ? "debit"
    : "credit";
}

function parseSubLedgerType(raw: string | null | undefined): SubLedgerControlType {
  const v = (raw ?? "").trim().toLowerCase();
  if (v.includes("receivable") || v === "ar" || v.includes("عملاء")) {
    return "accounts_receivable";
  }
  if (v.includes("payable") || v === "ap" || v.includes("مورد")) {
    return "accounts_payable";
  }
  if (v.includes("bank") || v.includes("cash") || v.includes("بنك") || v.includes("نقد")) {
    return "bank_cash";
  }
  if (v.includes("tax") || v.includes("vat") || v.includes("ضريب")) {
    return "tax_control";
  }
  if (v.includes("inv") || v.includes("مخزون")) {
    return "inventory";
  }
  if (v.includes("wip") || v.includes("work_in_progress")) {
    return "work_in_progress";
  }
  return "none";
}

function parseBooleanFlag(
  raw: unknown,
  defaultValue: boolean
): boolean {
  if (typeof raw === "boolean") return raw;
  if (raw === null || raw === undefined || raw === "") return defaultValue;
  const s = String(raw).trim().toLowerCase();
  if (
    ["true", "1", "yes", "y", "نعم", "فرعي", "postable", "leaf"].includes(s)
  ) {
    return true;
  }
  if (
    ["false", "0", "no", "n", "لا", "رئيسي", "header", "parent", "تحكم"].includes(
      s
    )
  ) {
    return false;
  }
  return defaultValue;
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s\-_/()]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function pickField(
  normalizedRow: Record<string, unknown>,
  candidates: string[]
): string {
  for (const cand of candidates) {
    const val = normalizedRow[cand];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  // Fuzzy substring match for Arabic/English headers
  for (const [k, v] of Object.entries(normalizedRow)) {
    if (v === undefined || v === null || String(v).trim() === "") continue;
    for (const cand of candidates) {
      if (k.includes(cand)) {
        return String(v).trim();
      }
    }
  }
  return "";
}

/**
 * Parses an uploaded `.xlsx`, `.xls`, or `.csv` ArrayBuffer into structured
 * Chart of Accounts rows ready for user preview and database bulk upsert.
 */
export function parseChartOfAccountsFromExcelBuffer(
  buffer: ArrayBuffer
): ParsedCoaImportRow[] {
  const wb = XLSX.read(buffer, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];

  const ws = wb.Sheets[firstSheetName];
  if (!ws) return [];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: "",
  });

  const parsed: ParsedCoaImportRow[] = [];
  const seenCodes = new Set<string>();

  for (const rawRow of rawRows) {
    const norm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawRow)) {
      norm[normalizeHeaderKey(k)] = v;
    }

    const code = pickField(norm, [
      "account_code",
      "accountcode",
      "code",
      "acc_code",
      "رقم_الحساب",
      "كود_الحساب",
      "الرقم",
      "الكود",
    ]);

    if (!code || code.length > 30) continue;

    const cleanCode = code.replace(/\s+/g, "");
    if (seenCodes.has(cleanCode)) continue;

    const nameAr = pickField(norm, [
      "account_name_ar",
      "accountnamearabic",
      "name_ar",
      "arabic_name",
      "اسم_الحساب_عربي",
      "اسم_الحساب",
      "الاسم_العربي",
      "الاسم",
    ]);
    const nameEn = pickField(norm, [
      "account_name_en",
      "accountnameenglish",
      "name_en",
      "english_name",
      "account_name",
      "name",
      "اسم_الحساب_انجليزي",
      "اسم_الحساب_إنجليزي",
    ]);

    if (!nameAr && !nameEn) continue;

    const parentCodeRaw = pickField(norm, [
      "parent_account_code",
      "parentaccountcode",
      "parent_code",
      "parent",
      "الحساب_الأب",
      "الحساب_الاب",
      "كود_الأب",
      "حساب_أب",
    ]);

    const classRaw = pickField(norm, [
      "account_class",
      "accountclass",
      "classification",
      "account_family",
      "account_type",
      "class",
      "type",
      "category",
      "التصنيف",
      "نوع_الحساب",
      "الفئة",
    ]);

    const balanceRaw = pickField(norm, [
      "normal_balance",
      "normalbalance",
      "balance_type",
      "nature",
      "الطبيعة",
      "طبيعة_الحساب",
    ]);

    const subLedgerRaw = pickField(norm, [
      "sub_ledger_type",
      "sub_ledger",
      "control_type",
      "النوع_الرقابي",
    ]);

    const postableRaw = pickField(norm, [
      "is_postable",
      "allow_posting",
      "allowposting",
      "posting_allowed",
      "postable",
      "قابل_للترحيل",
      "فرعي",
      "نوع_الترحيل",
    ]);

    const reqCcRaw = pickField(norm, [
      "requires_cost_center",
      "cost_center_required",
      "مركز_تكلفة",
    ]);

    const reqProjRaw = pickField(norm, [
      "requires_project",
      "project_required",
      "مشروع",
    ]);

    const accountClass = inferAccountClassFromTextOrCode(classRaw, cleanCode);
    // Preserve Contra Asset credit normal balance even if normal_balance column is blank
    const effectiveBalanceHint =
      balanceRaw || (classRaw.toLowerCase().includes("contra") ? "credit" : "");
    const normalBalance = inferNormalBalance(effectiveBalanceHint, accountClass);

    // Heuristic: single-digit, 2-digit, or 4-digit root codes ending in "000" default to header if omitted
    const defaultPostable =
      cleanCode.length > 2 && !/^[1-9]000$/.test(cleanCode);

    const isPostable = parseBooleanFlag(postableRaw, defaultPostable);

    // Smart sub-ledger inference when column is omitted on postable asset accounts
    let resolvedSubLedger = parseSubLedgerType(subLedgerRaw);
    if (resolvedSubLedger === "none" && isPostable && accountClass === "asset") {
      const combinedName = `${nameAr} ${nameEn}`.toLowerCase();
      if (
        !classRaw.toLowerCase().includes("contra") &&
        (combinedName.includes("خزينة") ||
          combinedName.includes("خزائن") ||
          combinedName.includes("بنك") ||
          combinedName.includes("bank") ||
          combinedName.includes("cash") ||
          combinedName.includes("treasury"))
      ) {
        if (
          !combinedName.includes("طويلة") &&
          !combinedName.includes("long-term") &&
          !combinedName.includes("ضمانات") &&
          !combinedName.includes("collateral") &&
          !combinedName.includes("استثمارية")
        ) {
          resolvedSubLedger = "bank_cash";
        }
      } else if (
        !classRaw.toLowerCase().includes("contra") &&
        (combinedName.includes("عملاء") ||
          combinedName.includes("customers") ||
          combinedName.includes("receivable")) &&
        !combinedName.includes("مخصص") &&
        !combinedName.includes("allowance") &&
        !combinedName.includes("tax") &&
        !combinedName.includes("loan")
      ) {
        resolvedSubLedger = "accounts_receivable";
      } else if (
        combinedName.includes("مخزون") ||
        combinedName.includes("inventory") ||
        combinedName.includes("raw materials") ||
        combinedName.includes("finished goods")
      ) {
        resolvedSubLedger =
          combinedName.includes("تحت التشغيل") ||
            combinedName.includes("work in progress")
            ? "work_in_progress"
            : "inventory";
      } else if (
        combinedName.includes("ضريب") ||
        combinedName.includes("vat") ||
        combinedName.includes("tax")
      ) {
        resolvedSubLedger = "tax_control";
      }
    }

    seenCodes.add(cleanCode);
    parsed.push({
      account_code: cleanCode,
      parent_account_code: parentCodeRaw
        ? parentCodeRaw.replace(/\s+/g, "")
        : null,
      name_ar: nameAr || nameEn,
      name_en: nameEn || nameAr,
      account_class: accountClass,
      normal_balance: normalBalance,
      sub_ledger_type: resolvedSubLedger,
      is_postable: isPostable,
      requires_cost_center: parseBooleanFlag(reqCcRaw, false),
      requires_project: parseBooleanFlag(reqProjRaw, false),
    });
  }

  return parsed;
}

/**
 * Parses extracted text from an uploaded PDF Chart of Accounts into structured rows.
 * Recognizes lines starting with numeric/hierarchical account codes (e.g., `1101`, `11-01`, `410101`)
 * followed by Arabic and/or English account names.
 */
export function parseChartOfAccountsFromPdfText(
  rawText: string
): ParsedCoaImportRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length >= 4);

  const parsed: ParsedCoaImportRow[] = [];
  const seenCodes = new Set<string>();

  // Match account code at start or end of line (handles both LTR and RTL PDF extraction order)
  const leadingCodeRegex = /^([0-9]{2,12}(?:[-.][0-9]{1,6})*)\s+(.+)$/;
  const trailingCodeRegex = /^(.+?)\s+([0-9]{2,12}(?:[-.][0-9]{1,6})*)$/;

  for (const line of lines) {
    let code = "";
    let rest = "";

    const mStart = line.match(leadingCodeRegex);
    if (mStart) {
      code = mStart[1]!.trim();
      rest = mStart[2]!.trim();
    } else {
      const mEnd = line.match(trailingCodeRegex);
      if (mEnd) {
        rest = mEnd[1]!.trim();
        code = mEnd[2]!.trim();
      }
    }

    if (!code || !rest) continue;
    // Skip dates like 2026-11-25 or page numbers
    if (/^(19|20)\d{2}[-/.]\d{2}/.test(code)) continue;
    if (seenCodes.has(code)) continue;

    // Strip common trailing status/class tags if separated by | or -
    const parts = rest
      .split(/\s*[|]\s*|\s+-\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    let nameAr = "";
    let nameEn = "";
    let classHint = "";

    for (const part of parts) {
      if (
        /^(asset|liability|equity|revenue|cogs|expense|debit|credit|dr|cr|active|inactive|postable|header)$/i.test(
          part
        )
      ) {
        if (!classHint) classHint = part;
        continue;
      }
      const hasArabic = /[\u0600-\u06FF]/.test(part);
      const hasLatin = /[A-Za-z]/.test(part);

      if (hasArabic && !nameAr) {
        nameAr = part;
      } else if (hasLatin && !nameEn) {
        nameEn = part;
      } else if (!nameAr && !nameEn) {
        nameAr = part;
      }
    }

    if (!nameAr && !nameEn) {
      // Fallback: separate Arabic tokens from Latin tokens in `rest`
      const arabicOnly = rest.replace(/[A-Za-z0-9()[\]|/\\_-]+/g, " ").replace(/\s+/g, " ").trim();
      const englishOnly = rest.replace(/[\u0600-\u06FF]+/g, " ").replace(/\s+/g, " ").trim();
      nameAr = arabicOnly || rest;
      nameEn = englishOnly || nameAr;
    }

    const finalNameAr = (nameAr || nameEn).slice(0, 180);
    const finalNameEn = (nameEn || nameAr).slice(0, 180);
    if (finalNameAr.length < 2) continue;

    const accountClass = inferAccountClassFromTextOrCode(
      classHint || `${finalNameAr} ${finalNameEn}`,
      code
    );
    const normalBalance = inferNormalBalance("", accountClass);
    const defaultPostable = !/^[1-9]000$/.test(code);

    seenCodes.add(code);
    parsed.push({
      account_code: code,
      parent_account_code: null,
      name_ar: finalNameAr,
      name_en: finalNameEn,
      account_class: accountClass,
      normal_balance: normalBalance,
      sub_ledger_type: "none",
      is_postable: defaultPostable,
      requires_cost_center: false,
      requires_project: false,
      source_note: "PDF",
    });
  }

  return parsed;
}
