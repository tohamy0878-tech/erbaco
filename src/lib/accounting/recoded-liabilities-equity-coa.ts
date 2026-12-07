import type {
  AccountClass,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

export interface RecodedLiabilityEquityAccountSeed {
  account_code: string;
  legacy_code: string;
  parent_account_code: string | null;
  level: 1 | 2 | 3 | 4 | 5;
  name_ar: string;
  name_en: string;
  account_type: "Liability" | "Equity" | "Contra Equity";
  account_class: AccountClass;
  normal_balance: NormalBalance;
  balance_behavior: "credit" | "debit" | "variable";
  approval_status: "APPROVED" | "PRELIMINARY";
  sub_ledger_type: SubLedgerControlType;
  is_postable: boolean;
  statement_section:
    | "Liabilities"
    | "Non-Current Liabilities"
    | "Current Liabilities"
    | "Equity";
  description_ar: string;
}

const mkLE = (
  account_code: string,
  legacy_code: string,
  parent_account_code: string | null,
  level: 1 | 2 | 3 | 4 | 5,
  name_ar: string,
  name_en: string,
  account_type: "Liability" | "Equity" | "Contra Equity",
  account_class: "liability" | "equity",
  normal_balance: NormalBalance,
  balance_behavior: "credit" | "debit" | "variable",
  approval_status: "APPROVED" | "PRELIMINARY",
  is_postable: boolean,
  statement_section:
    | "Liabilities"
    | "Non-Current Liabilities"
    | "Current Liabilities"
    | "Equity",
  description_ar: string,
  sub_ledger_type: SubLedgerControlType = "none"
): RecodedLiabilityEquityAccountSeed => ({
  account_code,
  legacy_code,
  parent_account_code,
  level,
  name_ar,
  name_en,
  account_type,
  account_class,
  normal_balance,
  balance_behavior,
  approval_status,
  sub_ledger_type,
  is_postable,
  statement_section,
  description_ar,
});

/**
 * USER-UPLOADED & RE-CODED FLEXIBLE IFRS LIABILITIES & EQUITY COA (133 ACCOUNTS — 5 LEVELS)
 *
 * Strictly preserves 100% of the 133 uploaded accounts (101 Liabilities + 32 Equity),
 * aligned to the Unified 5-Level Expandable Coding Standard:
 * - Level 1 (1 digit):  2 Liabilities | 3 Equity
 * - Level 2 (2 digits): 21 Non-Current Liabilities | 22 Current Liabilities | 31 Equity
 * - Level 3 (4 digits): 01..88 Active Categories | 89 Reserved for "Other / أخرى" (2108 -> 2189)
 * - Level 4 (6 digits): 01..88 Active Accounts | 89 "Other / أخرى" | 90..99 Contra Equity (DEBIT)
 * - Level 5 (9 digits): 001..898 Analytical Sub-Accounts | 899 "Other / أخرى" (expanded from 8-digit 2207xxxx)
 *
 * Original uploaded CSV codes are preserved in `legacy_code`.
 */
export const RECODED_IFRS_LIABILITIES_EQUITY_COA: RecodedLiabilityEquityAccountSeed[] = [
  // ===========================================================================
  // CLASS 2 — LIABILITIES (الالتزامات — 101 ACCOUNTS)
  // ===========================================================================
  mkLE("2", "2", null, 1, "الالتزامات", "Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Liabilities", "المجموعة الرئيسية للالتزامات والخصوم."),
  mkLE("21", "21", "2", 2, "الالتزامات غير المتداولة", "Non-Current Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "الالتزامات المستحقة السداد بعد أكثر من 12 شهراً."),
  mkLE("22", "22", "2", 2, "الالتزامات المتداولة", "Current Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "الالتزامات المستحقة خلال دورة التشغيل أو خلال 12 شهراً."),

  // 2101 — Long-Term Loans & Credit Facilities
  mkLE("2101", "2101", "21", 3, "قروض وتسهيلات ائتمانية طويلة الأجل", "Long-Term Loans & Credit Facilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "القروض المصرفية والتسهيلات الائتمانية طويلة الأجل."),
  mkLE("210101", "210101", "2101", 4, "قروض بنكية طويلة الأجل", "Long-Term Bank Loans", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "أرصدة القروض البنكية طويلة الأجل."),
  mkLE("210102", "210102", "2101", 4, "تسهيلات ائتمانية بنكية طويلة الأجل", "Long-Term Bank Credit Facilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التسهيلات الائتمانية البنكية طويلة الأجل."),
  mkLE("210103", "210103", "2101", 4, "جاري المساهمين", "Shareholders' Current Account", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "يصنف غير متداول فقط إذا كان للمنشأة حق تعاقدي في تأجيل التسوية لمدة لا تقل عن 12 شهراً بعد تاريخ التقرير."),
  mkLE("210189", "210104", "2101", 4, "قروض طويلة الأجل أخرى", "Other Long-Term Loans", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "القروض والتمويلات طويلة الأجل الأخرى."),

  // 2102 — Long-Term Lease Liabilities (IFRS 16)
  mkLE("2102", "2102", "21", 3, "التزامات عقود الإيجار طويلة الأجل", "Long-Term Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "التزامات عقود الإيجار طويلة الأجل وفق IFRS 16."),
  mkLE("210201", "210201", "2102", 4, "التزامات إيجار المباني طويلة الأجل", "Building Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الجزء غير المتداول من التزامات عقود إيجار المباني."),
  mkLE("210202", "210202", "2102", 4, "التزامات إيجار الأراضي طويلة الأجل", "Land Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الجزء غير المتداول من التزامات عقود إيجار الأراضي."),
  mkLE("210203", "210203", "2102", 4, "التزامات إيجار السيارات طويلة الأجل", "Vehicles Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الجزء غير المتداول من التزامات عقود إيجار السيارات."),
  mkLE("210204", "210204", "2102", 4, "التزامات إيجار الآلات والمعدات طويلة الأجل", "Machinery & Equipment Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الجزء غير المتداول من التزامات عقود إيجار الآلات والمعدات."),
  mkLE("210205", "210205", "2102", 4, "التزامات إيجار الأثاث والتجهيزات طويلة الأجل", "Furniture & Fixtures Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الجزء غير المتداول من التزامات عقود إيجار الأثاث والتجهيزات."),
  mkLE("210289", "210206", "2102", 4, "التزامات إيجار أخرى طويلة الأجل", "Other Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التزامات عقود الإيجار طويلة الأجل الأخرى."),

  // 2103 — Long-Term Provisions (IAS 37)
  mkLE("2103", "2103", "21", 3, "المخصصات طويلة الأجل", "Long-Term Provisions", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "المخصصات طويلة الأجل المعترف بها وفق IAS 37."),
  mkLE("210301", "210301", "2103", 4, "مخصص المطالبات والقضايا القانونية", "Legal Claims & Litigation Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "مخصص المطالبات والمنازعات القانونية طويلة الأجل."),
  mkLE("210302", "210302", "2103", 4, "مخصص الضمانات", "Warranty Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "مخصص التزامات الضمانات طويلة الأجل."),
  mkLE("210303", "210303", "2103", 4, "مخصص إزالة الأصول وإعادة تأهيل المواقع", "Decommissioning & Restoration Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "مخصص تكاليف فك وإزالة الأصول وإعادة تأهيل المواقع."),
  mkLE("210304", "210304", "2103", 4, "مخصص العقود المرهقة", "Onerous Contracts Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "مخصص العقود المرهقة طويلة الأجل."),
  mkLE("210305", "210305", "2103", 4, "مخصص الالتزامات البيئية", "Environmental Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "مخصص الالتزامات والمعالجات البيئية."),
  mkLE("210389", "210306", "2103", 4, "مخصصات طويلة الأجل أخرى", "Other Long-Term Provisions", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "المخصصات طويلة الأجل الأخرى."),

  // 2104 — Deferred Tax Liabilities (IAS 12)
  mkLE("2104", "2104", "21", 3, "التزامات ضريبية مؤجلة", "Deferred Tax Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "الالتزامات الضريبية المؤجلة وفق IAS 12."),
  mkLE("210401", "210401", "2104", 4, "ضريبة مؤجلة على الأصول الثابتة", "Deferred Tax – PPE", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التزامات ضريبة مؤجلة ناشئة عن فروق مؤقتة للأصول الثابتة.", "tax_control"),
  mkLE("210402", "210402", "2104", 4, "ضريبة مؤجلة على الأصول غير الملموسة", "Deferred Tax – Intangible Assets", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التزامات ضريبة مؤجلة ناشئة عن الأصول غير الملموسة.", "tax_control"),
  mkLE("210403", "210403", "2104", 4, "ضريبة مؤجلة على الاستثمارات والعقارات", "Deferred Tax – Investments & Property", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التزامات ضريبة مؤجلة على الاستثمارات والعقارات الاستثمارية.", "tax_control"),
  mkLE("210489", "210404", "2104", 4, "التزامات ضريبية مؤجلة أخرى", "Other Deferred Tax Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الالتزامات الضريبية المؤجلة الأخرى.", "tax_control"),

  // 2105 — Long-Term Contract Liabilities (IFRS 15)
  mkLE("2105", "2105", "21", 3, "التزامات العقود طويلة الأجل", "Long-Term Contract Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "التزامات العقود المستحقة التنفيذ بعد أكثر من 12 شهراً وفق IFRS 15."),
  mkLE("210501", "210501", "2105", 4, "دفعات مقدمة من العملاء طويلة الأجل", "Long-Term Customer Advances", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الدفعات المقدمة من العملاء لعقود طويلة الأجل."),
  mkLE("210502", "210502", "2105", 4, "إيرادات مؤجلة طويلة الأجل", "Long-Term Deferred Revenue", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الإيرادات المؤجلة المستحق تحققها بعد أكثر من 12 شهراً."),
  mkLE("210589", "210503", "2105", 4, "التزامات عقود أخرى طويلة الأجل", "Other Long-Term Contract Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التزامات العقود طويلة الأجل الأخرى."),

  // 2106 — Long-Term Security Deposits Received
  mkLE("2106", "2106", "21", 3, "تأمينات وضمانات مستلمة طويلة الأجل", "Long-Term Security Deposits Received", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "التأمينات والضمانات النقدية المحتجزة للغير لأكثر من 12 شهراً."),
  mkLE("210601", "210601", "2106", 4, "تأمينات مستلمة من العملاء", "Customer Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التأمينات النقدية المستلمة من العملاء طويلة الأجل."),
  mkLE("210602", "210602", "2106", 4, "تأمينات مستلمة من المستأجرين", "Tenant Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التأمينات المستلمة من المستأجرين طويلة الأجل."),
  mkLE("210603", "210603", "2106", 4, "ضمانات نقدية مستلمة من الموردين والمقاولين", "Cash Guarantees Received from Suppliers & Contractors", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الضمانات النقدية وتأمينات الأعمال المحتجزة من الموردين والمقاولين."),
  mkLE("210689", "210604", "2106", 4, "تأمينات وضمانات أخرى طويلة الأجل", "Other Long-Term Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "التأمينات والضمانات طويلة الأجل الأخرى."),

  // 2107 — Long-Term Trade Payables
  mkLE("2107", "2107", "21", 3, "الدائنون التجاريون طويلو الأجل", "Long-Term Trade Payables", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "الذمم الدائنة التجارية والأوراق التجارية طويلة الأجل."),
  mkLE("210701", "210701", "2107", 4, "موردون – التزامات طويلة الأجل", "Suppliers – Long-Term Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "يُدار تفصيل الموردين من خلال مديول الموردين عند تفعيله.", "accounts_payable"),
  mkLE("210702", "210702", "2107", 4, "أوراق تجارية مستحقة الدفع طويلة الأجل", "Long-Term Commercial Bills Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الكمبيالات والأوراق التجارية المستحقة بعد أكثر من 12 شهراً.", "accounts_payable"),

  // 2189 (legacy 2108) — Other Non-Current Liabilities
  mkLE("2189", "2108", "21", 3, "التزامات أخرى غير متداولة", "Other Non-Current Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Non-Current Liabilities", "مجموعة الالتزامات الأخرى غير المتداولة."),
  mkLE("218901", "210801", "2189", 4, "مستحقات طويلة الأجل لأطراف ذات علاقة – غير تمويلية", "Long-Term Related Party Payables – Non-Financing", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "المستحقات غير التمويلية طويلة الأجل للأطراف ذات العلاقة."),
  mkLE("218902", "210802", "2189", 4, "مصروفات مستحقة طويلة الأجل", "Long-Term Accrued Expenses", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "المصروفات المستحقة السداد بعد أكثر من 12 شهراً."),
  mkLE("218903", "210803", "2189", 4, "إيرادات أخرى مؤجلة", "Other Deferred Income", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الإيرادات المؤجلة الأخرى طويلة الأجل."),
  mkLE("218904", "210804", "2189", 4, "منح حكومية مؤجلة", "Deferred Government Grants", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "المنح الحكومية المؤجلة وفق IAS 20."),
  mkLE("218989", "210805", "2189", 4, "التزامات أخرى غير متداولة", "Other Non-Current Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Non-Current Liabilities", "الالتزامات غير المتداولة المتنوعة الأخرى."),

  // ===========================================================================
  // 22 — CURRENT LIABILITIES (الالتزامات المتداولة)
  // ===========================================================================

  // 2201 — Trade Payables
  mkLE("2201", "2201", "22", 3, "الموردون والدائنون التجاريون", "Trade Payables", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "الالتزامات التجارية المستحقة للموردين والدائنين التجاريين."),
  mkLE("220101", "220101", "2201", 4, "موردون محليون", "Local Suppliers", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "يُفضّل ربط هذا الحساب بمديول الموردين.", "accounts_payable"),
  mkLE("220102", "220102", "2201", 4, "موردون أجانب", "Foreign Suppliers", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "يُفضّل ربط هذا الحساب بمديول الموردين.", "accounts_payable"),
  mkLE("220189", "220103", "2201", 4, "دائنون تجاريون آخرون", "Other Trade Creditors", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الدائنون التجاريون الآخرون.", "accounts_payable"),

  // 2202 — Notes Payable
  mkLE("2202", "2202", "22", 3, "أوراق الدفع", "Notes Payable", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "الكمبيالات والسندات الإذنية والأوراق التجارية المستحقة الدفع."),
  mkLE("220201", "220201", "2202", 4, "كمبيالات مستحقة الدفع", "Bills of Exchange Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الكمبيالات التجارية المستحقة الدفع.", "accounts_payable"),
  mkLE("220202", "220202", "2202", 4, "سندات إذنية مستحقة الدفع", "Promissory Notes Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "السندات الإذنية المستحقة الدفع.", "accounts_payable"),
  mkLE("220289", "220203", "2202", 4, "أوراق تجارية أخرى مستحقة الدفع", "Other Commercial Notes Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الأوراق التجارية الأخرى المستحقة الدفع.", "accounts_payable"),

  // 2203 — Short-Term Loans & Credit Facilities
  mkLE("2203", "2203", "22", 3, "قروض وتسهيلات ائتمانية قصيرة الأجل", "Short-Term Loans & Credit Facilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "القروض والسحب على المكشوف والتسهيلات قصيرة الأجل."),
  mkLE("220301", "220301", "2203", 4, "قروض بنكية قصيرة الأجل", "Short-Term Bank Loans", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "القروض البنكية المستحقة خلال 12 شهراً."),
  mkLE("220302", "220302", "2203", 4, "حسابات بنكية مكشوفة", "Bank Overdrafts", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "أرصدة الحسابات البنكية المكشوفة (السحب على المكشوف)."),
  mkLE("220303", "220303", "2203", 4, "تسهيلات ائتمانية بنكية قصيرة الأجل", "Short-Term Bank Credit Facilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التسهيلات الائتمانية الجارية قصيرة الأجل."),
  mkLE("220304", "220304", "2203", 4, "قروض قصيرة الأجل من المساهمين والأطراف ذات العلاقة", "Short-Term Loans from Shareholders & Related Parties", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التمويلات والقروض قصيرة الأجل من المساهمين والأطراف ذات العلاقة."),
  mkLE("220389", "220305", "2203", 4, "قروض قصيرة الأجل من جهات أخرى", "Short-Term Loans from Other Entities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "القروض قصيرة الأجل من جهات تمويلية أخرى."),

  // 2204 — Current Portion of Long-Term Liabilities
  mkLE("2204", "2204", "22", 3, "الجزء المتداول من الالتزامات طويلة الأجل", "Current Portion of Long-Term Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "الأقساط المستحقة خلال 12 شهراً من الالتزامات طويلة الأجل."),
  mkLE("220401", "220401", "2204", 4, "الجزء المتداول من القروض البنكية طويلة الأجل", "Current Portion of Long-Term Bank Loans", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "أقساط القروض البنكية طويلة الأجل المستحقة خلال العام القادم."),
  mkLE("220402", "220402", "2204", 4, "الجزء المتداول من التسهيلات الائتمانية طويلة الأجل", "Current Portion of Long-Term Credit Facilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "أقساط التسهيلات الائتمانية طويلة الأجل المستحقة خلال العام القادم."),
  mkLE("220403", "220403", "2204", 4, "الجزء المتداول من القروض طويلة الأجل الأخرى", "Current Portion of Other Long-Term Loans", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "أقساط القروض طويلة الأجل الأخرى المستحقة خلال 12 شهراً."),
  mkLE("220489", "220404", "2204", 4, "أجزاء متداولة أخرى من الالتزامات طويلة الأجل", "Other Current Portions of Long-Term Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الأجزاء المتداولة الأخرى من الالتزامات طويلة الأجل."),

  // 2205 — Current Lease Liabilities (IFRS 16)
  mkLE("2205", "2205", "22", 3, "التزامات عقود الإيجار المتداولة", "Current Lease Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "الجزء المتداول من التزامات عقود الإيجار وفق IFRS 16."),
  mkLE("220501", "220501", "2205", 4, "التزامات إيجار المباني – متداولة", "Building Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود إيجار المباني."),
  mkLE("220502", "220502", "2205", 4, "التزامات إيجار الأراضي – متداولة", "Land Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود إيجار الأراضي."),
  mkLE("220503", "220503", "2205", 4, "التزامات إيجار السيارات – متداولة", "Vehicles Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود إيجار السيارات."),
  mkLE("220504", "220504", "2205", 4, "التزامات إيجار الآلات والمعدات – متداولة", "Machinery & Equipment Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود إيجار الآلات والمعدات."),
  mkLE("220505", "220505", "2205", 4, "التزامات إيجار الأثاث والتجهيزات – متداولة", "Furniture & Fixtures Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود إيجار الأثاث والتجهيزات."),
  mkLE("220589", "220506", "2205", 4, "التزامات إيجار أخرى – متداولة", "Other Lease Liabilities – Current", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الجزء المتداول من التزامات عقود الإيجار الأخرى."),

  // 2206 — Contract Liabilities & Customer Advances (IFRS 15)
  mkLE("2206", "2206", "22", 3, "التزامات العقود والدفعات المقدمة من العملاء", "Contract Liabilities & Customer Advances", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "التزامات العقود والدفعات المقدمة قصيرة الأجل وفق IFRS 15."),
  mkLE("220601", "220601", "2206", 4, "دفعات مقدمة من عملاء محليين", "Advance Payments from Local Customers", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الدفعات المقدمة المستلمة من العملاء المحليين."),
  mkLE("220602", "220602", "2206", 4, "دفعات مقدمة من عملاء أجانب", "Advance Payments from International Customers", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الدفعات المقدمة المستلمة من العملاء الأجانب."),
  mkLE("220603", "220603", "2206", 4, "إيرادات مؤجلة قصيرة الأجل", "Short-Term Deferred Revenue", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الإيرادات المؤجلة المستحق تحققها خلال 12 شهراً."),
  mkLE("220689", "220604", "2206", 4, "التزامات عقود أخرى قصيرة الأجل", "Other Short-Term Contract Liabilities", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التزامات العقود قصيرة الأجل الأخرى."),

  // 2207 — Sundry Creditors (LEVEL 3 -> 4 -> 5 [9 DIGITS FLEXIBLE])
  mkLE("2207", "2207", "22", 3, "دائنون متنوعون", "Sundry Creditors", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "المصروفات المستحقة والضرائب والمخصصات والتأمينات قصيرة الأجل."),

  // 220701 — Accrued Expenses
  mkLE("220701", "220701", "2207", 4, "مصروفات مستحقة", "Accrued Expenses", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "المجموعة التجميعية للمصروفات المستحقة غير المسددة."),
  mkLE("220701001", "22070101", "220701", 5, "أجور مستحقة", "Accrued Wages", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الرواتب والأجور المستحقة للعاملين."),
  mkLE("220701002", "22070102", "220701", 5, "فوائد تمويل مستحقة", "Accrued Finance Interest", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الفوائد التمويلية المستحقة على القروض والتسهيلات."),
  mkLE("220701003", "22070103", "220701", 5, "إيجارات مستحقة", "Accrued Rent", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الإيجارات المستحقة الدفع."),
  mkLE("220701004", "22070104", "220701", 5, "مرافق وخدمات مستحقة", "Accrued Utilities & Services", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "فواتير الكهرباء والمياه والاتصالات والخدمات المستحقة."),
  mkLE("220701005", "22070105", "220701", 5, "أتعاب مهنية مستحقة", "Accrued Professional Fees", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "أتعاب المراجعة والاستشارات القانونية والمهنية المستحقة."),
  mkLE("220701899", "22070106", "220701", 5, "مصروفات تشغيلية أخرى مستحقة", "Other Accrued Operating Expenses", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "المصروفات التشغيلية الأخرى المستحقة."),

  // 220702 — Taxes & Duties Payable (tax_control)
  mkLE("220702", "220702", "2207", 4, "ضرائب ورسوم مستحقة", "Taxes & Duties Payable", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "المجموعة التجميعية للضرائب والرسوم الحكومية المستحقة."),
  mkLE("220702001", "22070201", "220702", 5, "ضريبة القيمة المضافة المستحقة", "VAT Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "ضريبة القيمة المضافة المستحقة للتوريد.", "tax_control"),
  mkLE("220702002", "22070202", "220702", 5, "ضريبة الدخل المستحقة", "Income Tax Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "ضريبة الدخل المستحقة عن أرباح المنشأة.", "tax_control"),
  mkLE("220702003", "22070203", "220702", 5, "ضريبة الخصم والتحصيل المستحقة", "Withholding Tax Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "ضريبة الخصم والتحصيل تحت حساب الضريبة المستحقة للتوريد.", "tax_control"),
  mkLE("220702004", "22070204", "220702", 5, "ضرائب كسب العمل المستحقة", "Payroll Taxes Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "ضريبة كسب العمل (المرتبات) المستقطعة والمستحقة للتوريد.", "tax_control"),
  mkLE("220702005", "22070205", "220702", 5, "ضرائب الدمغة والرسوم الحكومية المستحقة", "Stamp Taxes & Government Fees Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "ضرائب الدمغة والرسوم السيادية المستحقة.", "tax_control"),
  mkLE("220702899", "22070206", "220702", 5, "ضرائب ورسوم أخرى مستحقة", "Other Taxes & Duties Payable", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الضرائب والرسوم الحكومية الأخرى المستحقة.", "tax_control"),

  // 220703 — Current Provisions
  mkLE("220703", "220703", "2207", 4, "مخصصات متداولة", "Current Provisions", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "المخصصات المتوقع تسويتها خلال 12 شهراً."),
  mkLE("220703001", "22070301", "220703", 5, "مخصص مطالبات وقضايا قانونية متداولة", "Current Legal Claims & Litigation Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "المخصص المتداول للقضايا والمطالبات القانونية."),
  mkLE("220703002", "22070302", "220703", 5, "مخصص ضمانات متداول", "Current Warranty Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "المخصص المتداول للضمانات والصيانة."),
  mkLE("220703003", "22070303", "220703", 5, "مخصص عقود مرهقة متداول", "Current Onerous Contracts Provision", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "المخصص المتداول للعقود المرهقة."),
  mkLE("220703899", "22070304", "220703", 5, "مخصصات متداولة أخرى", "Other Current Provisions", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "المخصصات قصيرة الأجل الأخرى."),

  // 220704 — Short-Term Security Deposits Received
  mkLE("220704", "220704", "2207", 4, "تأمينات وضمانات مستلمة قصيرة الأجل", "Short-Term Security Deposits Received", "Liability", "liability", "credit", "credit", "APPROVED", false, "Current Liabilities", "التأمينات والضمانات النقدية المستلمة قصيرة الأجل."),
  mkLE("220704001", "22070401", "220704", 5, "تأمينات مستلمة من العملاء", "Customer Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التأمينات قصيرة الأجل المستلمة من العملاء."),
  mkLE("220704002", "22070402", "220704", 5, "تأمينات مستلمة من المستأجرين", "Tenant Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التأمينات قصيرة الأجل المستلمة من المستأجرين."),
  mkLE("220704003", "22070403", "220704", 5, "ضمانات نقدية مستلمة من الموردين", "Cash Guarantees Received from Suppliers", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "الضمانات النقدية قصيرة الأجل المستلمة من الموردين."),
  mkLE("220704899", "22070404", "220704", 5, "تأمينات وضمانات أخرى قصيرة الأجل", "Other Short-Term Security Deposits", "Liability", "liability", "credit", "credit", "APPROVED", true, "Current Liabilities", "التأمينات والضمانات قصيرة الأجل الأخرى."),

  // ===========================================================================
  // CLASS 3 — EQUITY (حقوق الملكية — 32 ACCOUNTS, PRELIMINARY STATUS PRESERVED)
  // ===========================================================================
  mkLE("3", "3", null, 1, "حقوق الملكية", "Equity", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "المجموعة الرئيسية لحقوق الملكية (حالة أولية PRELIMINARY)."),
  mkLE("31", "31", "3", 2, "حقوق الملكية", "Equity", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "المجموعة الفرعية لحقوق الملكية."),

  // 3101 — Share Capital
  mkLE("3101", "3101", "31", 3, "رأس المال", "Share Capital", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "رأس المال المصدر والمدفوع وغير المدفوع."),
  mkLE("310101", "310101", "3101", 4, "رأس المال المصدر والمدفوع", "Issued and Paid-up Capital", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "رأس المال المصدر والمدفوع وفق المستندات التأسيسية."),
  mkLE("310190", "310102", "3101", 4, "رأس المال المصدر وغير المدفوع", "Issued but Unpaid Capital", "Contra Equity", "equity", "debit", "debit", "PRELIMINARY", true, "Equity", "طبيعة الرصيد وطريقة العرض تخضعان للمستندات القانونية والمعالجة المحاسبية المعتمدة (حساب مقابل لحقوق الملكية)."),

  // 3102 — Share Premium & Capital Contributions
  mkLE("3102", "3102", "31", 3, "علاوة الإصدار والمساهمات الرأسمالية", "Share Premium & Capital Contributions", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "علاوة إصدار الأسهم والمساهمات الرأسمالية الإضافية."),
  mkLE("310201", "310201", "3102", 4, "علاوة إصدار الأسهم", "Share Premium", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الزيادة في قيمة إصدار الأسهم عن القيمة الاسمية."),
  mkLE("310202", "310202", "3102", 4, "مساهمات رأسمالية إضافية من المساهمين", "Additional Paid-in Capital", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "المساهمات الرأسمالية الإضافية المدفوعة من المساهمين."),
  mkLE("310289", "310203", "3102", 4, "مساهمات رأسمالية أخرى مصنفة ضمن حقوق الملكية", "Other Equity-classified Capital Contributions", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "المساهمات الرأسمالية الأخرى المصنفة ضمن حقوق الملكية."),

  // 3103 — Reserves
  mkLE("3103", "3103", "31", 3, "الاحتياطيات", "Reserves", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "الاحتياطيات القانونية والنظامية والعامة والخاصة."),
  mkLE("310301", "310301", "3103", 4, "الاحتياطي القانوني", "Legal Reserve", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الاحتياطي القانوني المحتجز طبقاً لقانون الشركات."),
  mkLE("310302", "310302", "3103", 4, "الاحتياطي النظامي", "Statutory Reserve", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الاحتياطي النظامي المكون وفق النظام الأساسي."),
  mkLE("310303", "310303", "3103", 4, "الاحتياطي العام", "General Reserve", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الاحتياطي العام المكون بقرار الجمعية العمومية."),
  mkLE("310304", "310304", "3103", 4, "الاحتياطي الخاص", "Special Reserve", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الاحتياطيات الخاصة المخصصة لأغراض محددة."),
  mkLE("310305", "310305", "3103", 4, "احتياطي التوسعات والاستثمارات", "Expansion & Investment Reserve", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "احتياطي دعم التوسعات والمشروعات الاستثمارية."),
  mkLE("310389", "310306", "3103", 4, "احتياطيات أخرى", "Other Reserves", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الاحتياطيات الأخرى."),

  // 3104 — Other Comprehensive Income Reserves (OCI — VARIABLE balance behavior)
  mkLE("3104", "3104", "31", 3, "احتياطيات الدخل الشامل الآخر", "Other Comprehensive Income Reserves", "Equity", "equity", "credit", "variable", "PRELIMINARY", false, "Equity", "مجموعة بنود واحتياطيات الدخل الشامل الآخر (OCI)."),
  mkLE("310401", "310401", "3104", 4, "فائض إعادة تقييم الأصول", "Asset Revaluation Surplus", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "فائض إعادة تقييم الأصول وفق IAS 16/IAS 38 (رصيد متغير VARIABLE)."),
  mkLE("310402", "310402", "3104", 4, "احتياطي استثمارات بالقيمة العادلة من خلال الدخل الشامل الآخر", "FVOCI Financial Assets Reserve", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "فروق تقييم الأصول المالية بالقيمة العادلة عبر OCI وفق IFRS 9 (رصيد متغير VARIABLE)."),
  mkLE("310403", "310403", "3104", 4, "احتياطي التحوط للتدفقات النقدية", "Cash Flow Hedge Reserve", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "الجزء الفعّال من مكاسب وخسائر التحوط للتدفقات النقدية (رصيد متغير VARIABLE)."),
  mkLE("310404", "310404", "3104", 4, "احتياطي فروق ترجمة العملات الأجنبية", "Foreign Currency Translation Reserve", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "فروق ترجمة القوائم المالية للعمليات الأجنبية وفق IAS 21 (رصيد متغير VARIABLE)."),
  mkLE("310405", "310405", "3104", 4, "احتياطي المدفوعات على أساس الأسهم", "Share-based Payment Reserve", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "احتياطي خطط المدفوعات على أساس الأسهم وفق IFRS 2 (رصيد متغير VARIABLE)."),
  mkLE("310489", "310406", "3104", 4, "احتياطيات دخل شامل آخر أخرى", "Other OCI Reserves", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "احتياطيات الدخل الشامل الآخر المتنوعة (رصيد متغير VARIABLE)."),

  // 3105 — Retained Earnings & Accumulated Losses
  mkLE("3105", "3105", "31", 3, "الأرباح المحتجزة والخسائر المتراكمة", "Retained Earnings & Accumulated Losses", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "الأرباح المرحلة والخسائر المتراكمة وتعديلات السنوات السابقة."),
  mkLE("310501", "310501", "3105", 4, "أرباح مرحلة من سنوات سابقة", "Retained Earnings from Previous Years", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "الأرباح المحتجزة والمرحلة من الأعوام المالية السابقة."),
  mkLE("310502", "310503", "3105", 4, "تعديلات سنوات سابقة", "Prior Period Adjustments", "Equity", "equity", "credit", "variable", "PRELIMINARY", true, "Equity", "تسويات وتعديلات السنوات السابقة وفق IAS 8 (رصيد متغير VARIABLE)."),
  mkLE("310590", "310502", "3105", 4, "خسائر متراكمة", "Accumulated Losses", "Contra Equity", "equity", "debit", "debit", "PRELIMINARY", true, "Equity", "الخسائر المتراكمة المرحلة من سنوات سابقة (حساب مقابل لحقوق الملكية)."),

  // 3106 — Current Year Result
  mkLE("3106", "3106", "31", 3, "نتيجة العام الحالي", "Current Year Result", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "نتيجة أعمال السنة المالية الجارية (ربح أو خسارة)."),
  mkLE("310601", "310601", "3106", 4, "صافي ربح العام الحالي", "Current Year Net Profit", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "صافي ربح السنة المالية الحالية."),
  mkLE("310690", "310602", "3106", 4, "صافي خسارة العام الحالي", "Current Year Net Loss", "Contra Equity", "equity", "debit", "debit", "PRELIMINARY", true, "Equity", "صافي خسارة السنة المالية الحالية (حساب مقابل لحقوق الملكية)."),

  // 3107 — Non-Controlling Interests
  mkLE("3107", "3107", "31", 3, "حقوق غير المسيطرين", "Non-Controlling Interests", "Equity", "equity", "credit", "credit", "PRELIMINARY", false, "Equity", "حقوق الأقلية / غير المسيطرين في الشركات التابعة."),
  mkLE("310701", "310701", "3107", 4, "حقوق غير المسيطرين في صافي أصول الشركات التابعة", "Non-Controlling Interests in Net Assets of Subsidiaries", "Equity", "equity", "credit", "credit", "PRELIMINARY", true, "Equity", "نصيب حقوق غير المسيطرين في صافي أصول ونتائج الشركات التابعة."),
];
