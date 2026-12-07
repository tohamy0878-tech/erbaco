import type {
  AccountClass,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

export interface RevenueExpenseAccountSeed {
  account_code: string;
  legacy_code: string;
  parent_account_code: string | null;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  name_ar: string;
  name_en: string;
  account_type: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  sub_ledger_type: SubLedgerControlType;
  is_postable: boolean;
  requires_cost_center: boolean;
  requires_project: boolean;
  statement_section: string;
  description_ar: string;
}

const mkRE = (
  account_code: string,
  parent_account_code: string | null,
  level: 1 | 2 | 3 | 4 | 5 | 6,
  name_ar: string,
  name_en: string,
  account_type: string,
  account_class: "revenue" | "cogs" | "expense",
  normal_balance: NormalBalance,
  is_postable: boolean,
  statement_section: string,
  description_ar = "",
  requires_cost_center = false,
  requires_project = false,
  sub_ledger_type: SubLedgerControlType = "none"
): RevenueExpenseAccountSeed => ({
  account_code,
  legacy_code: account_code,
  parent_account_code,
  level,
  name_ar,
  name_en,
  account_type,
  account_class,
  normal_balance,
  sub_ledger_type,
  is_postable,
  requires_cost_center,
  requires_project,
  statement_section,
  description_ar,
});

/**
 * USER-UPLOADED OFFICIAL REVENUES, GAINS, COST OF REVENUE & EXPENSES COA
 * (211 Accounts across 6 Levels: Class 4 = 46 Revenues/Gains; Class 5 = 34 Cost of Revenue [51*] + 131 Expenses [5, 52*–58*])
 *
 * Preserves 100% of the company's exact finalized AccountCodes, bilingual names,
 * posting flags, Contra Revenue balances (43*, 44*), and IFRS cross-reference notes.
 */
export const RECODED_IFRS_REVENUES_EXPENSES_COA: RevenueExpenseAccountSeed[] = [
  // ===========================================================================
  // LEVEL 1 ROOTS (PROFIT OR LOSS)
  // ===========================================================================
  mkRE("4", null, 1, "الإيرادات والمكاسب", "Revenues & Gains", "Revenues & Gains", "revenue", "credit", false, "Profit or Loss", "المجموعة الرئيسية للإيرادات التشغيلية والمكاسب."),
  mkRE("5", null, 1, "التكاليف والمصروفات", "Costs & Expenses", "Costs & Expenses", "expense", "debit", false, "Profit or Loss", "المجموعة الرئيسية لتكلفة الإيرادات والمصروفات التشغيلية والإدارية والتمويل والضرائب."),

  // ===========================================================================
  // CLASS 4 — REVENUES & GAINS (46 ACCOUNTS)
  // ===========================================================================
  // 41 — Service Revenue
  mkRE("41", "4", 2, "إيرادات الخدمات", "Service Revenue", "Revenue", "revenue", "credit", false, "Profit or Loss"),
  mkRE("4101", "41", 3, "إيرادات خدمات الأفراد", "B2C Service Revenue", "Revenue", "revenue", "credit", false, "Profit or Loss"),
  mkRE("410101", "4101", 4, "إيرادات برامج تدريب المدربين", "TOT Programs Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),
  mkRE("410102", "4101", 4, "إيرادات الدورات والبرامج التدريبية", "Courses & Training Programs Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),
  mkRE("4102", "41", 3, "إيرادات خدمات المؤسسات التعليمية", "B2B Service Revenue", "Revenue", "revenue", "credit", false, "Profit or Loss"),
  mkRE("410201", "4102", 4, "إيرادات عقود الحلول المتكاملة", "Full Solution Contracts Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),
  mkRE("410202", "4102", 4, "إيرادات عقود STEAM Attack", "STEAM Attack Contracts Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),
  mkRE("410203", "4102", 4, "إيرادات فعاليات Tech Day", "Tech Day Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),

  // 42 — Sales Revenue
  mkRE("42", "4", 2, "إيرادات المبيعات", "Sales Revenue", "Revenue", "revenue", "credit", false, "Profit or Loss"),
  mkRE("4201", "42", 3, "إيرادات مبيعات الأفراد", "B2C Sales Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss"),
  mkRE("4202", "42", 3, "إيرادات مبيعات المؤسسات", "B2B Sales Revenue", "Revenue", "revenue", "credit", false, "Profit or Loss"),
  mkRE("420201", "4202", 4, "إيرادات عقود حلول المعامل", "Lab Solution Contracts Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss", "", false, true),

  // 43 — Service Returns, Discounts & Allowances (Contra Revenue — Debit)
  mkRE("43", "4", 2, "مردودات وخصومات ومسموحات الخدمات", "Service Returns, Discounts & Allowances", "Contra Revenue", "revenue", "debit", false, "Profit or Loss"),
  mkRE("4301", "43", 3, "مردودات وخصومات ومسموحات خدمات الأفراد", "B2C Service Returns & Allowances", "Contra Revenue", "revenue", "debit", false, "Profit or Loss"),
  mkRE("430101", "4301", 4, "مردودات وخصومات برامج تدريب المدربين", "TOT Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),
  mkRE("430102", "4301", 4, "مردودات وخصومات الدورات والبرامج التدريبية", "Courses & Training Programs Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),
  mkRE("4302", "43", 3, "مردودات وخصومات ومسموحات خدمات المؤسسات التعليمية", "B2B Service Returns & Allowances", "Contra Revenue", "revenue", "debit", false, "Profit or Loss"),
  mkRE("430201", "4302", 4, "مردودات وخصومات عقود الحلول المتكاملة", "Full Solution Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),
  mkRE("430202", "4302", 4, "مردودات وخصومات عقود STEAM Attack", "STEAM Attack Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),
  mkRE("430203", "4302", 4, "مردودات وخصومات فعاليات Tech Day", "Tech Day Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),

  // 44 — Sales Returns, Discounts & Allowances (Contra Revenue — Debit)
  mkRE("44", "4", 2, "مردودات وخصومات ومسموحات المبيعات", "Sales Returns, Discounts & Allowances", "Contra Revenue", "revenue", "debit", false, "Profit or Loss"),
  mkRE("4401", "44", 3, "مردودات وخصومات مبيعات الأفراد", "B2C Sales Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),
  mkRE("4402", "44", 3, "مردودات وخصومات مبيعات المؤسسات", "B2B Sales Returns & Allowances", "Contra Revenue", "revenue", "debit", false, "Profit or Loss"),
  mkRE("440201", "4402", 4, "مردودات وخصومات عقود حلول المعامل", "Lab Solution Returns & Allowances", "Contra Revenue", "revenue", "debit", true, "Profit or Loss"),

  // 45 — Other Operating Revenue
  mkRE("45", "4", 2, "إيرادات تشغيلية أخرى", "Other Operating Revenue", "Revenue", "revenue", "credit", true, "Profit or Loss"),

  // 46 — Other Gains & Foreign Exchange Gains
  mkRE("46", "4", 2, "مكاسب أخرى ومكاسب فروق العملة", "Other Gains & Foreign Exchange Gains", "Other Gains", "revenue", "credit", false, "Profit or Loss", "Formerly coded 47; retained foreign exchange gains and renumbered to 46."),
  mkRE("4601", "46", 3, "مكاسب بيع واستبعاد الأصول", "Gains on Disposal of Assets", "Other Gains", "revenue", "credit", false, "Profit or Loss"),
  mkRE("460101", "4601", 4, "مكاسب بيع واستبعاد الأصول الثابتة", "Gains on Disposal of PPE", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460102", "4601", 4, "مكاسب بيع واستبعاد الأصول غير الملموسة", "Gains on Disposal of Intangible Assets", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460103", "4601", 4, "مكاسب بيع واستبعاد العقارات الاستثمارية", "Gains on Disposal of Investment Property", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460104", "4601", 4, "مكاسب استبعاد أصول حق الاستخدام", "Gains on Disposal of ROU Assets", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460105", "4601", 4, "مكاسب بيع واستبعاد أصول أخرى", "Gains on Disposal of Other Assets", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("4602", "46", 3, "مكاسب أخرى", "Other Gains", "Other Gains", "revenue", "credit", false, "Profit or Loss"),
  mkRE("460201", "4602", 4, "مكاسب تسوية المنازعات والمطالبات", "Gains on Settlement of Claims", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460202", "4602", 4, "تعويضات وغرامات مستلمة", "Compensation & Penalties Received", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460203", "4602", 4, "مبالغ مستردة وتعويضات عن خسائر سابقة", "Recoveries of Previously Recognized Losses", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460204", "4602", 4, "مكاسب أخرى غير مصنفة", "Other Unclassified Gains", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("4603", "46", 3, "مكاسب فروق العملة", "Foreign Exchange Gains", "Other Gains", "revenue", "credit", false, "Profit or Loss"),
  mkRE("460301", "4603", 4, "مكاسب فروق العملة على أرصدة العملاء التجارية", "FX Gains on Trade Receivables", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460302", "4603", 4, "مكاسب فروق العملة على أرصدة الموردين والالتزامات التشغيلية", "FX Gains on Trade Payables & Operating Liabilities", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460303", "4603", 4, "مكاسب فروق العملة على النقدية والحسابات البنكية", "FX Gains on Cash & Bank Balances", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460304", "4603", 4, "مكاسب فروق العملة على الاستثمارات", "FX Gains on Investments", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460305", "4603", 4, "مكاسب فروق العملة على القروض والالتزامات التمويلية", "FX Gains on Loans & Financing Liabilities", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460306", "4603", 4, "مكاسب فروق العملة على الأرصدة الضريبية", "FX Gains on Tax Balances", "Other Gains", "revenue", "credit", true, "Profit or Loss"),
  mkRE("460307", "4603", 4, "مكاسب فروق العملة على أرصدة أخرى", "FX Gains on Other Balances", "Other Gains", "revenue", "credit", true, "Profit or Loss"),

  // ===========================================================================
  // CLASS 51 — COST OF REVENUE (34 ACCOUNTS — account_class: "cogs")
  // ===========================================================================
  mkRE("51", "5", 2, "تكلفة الإيرادات", "Cost of Revenue", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101", "51", 3, "تكلفة الخدمات", "Cost of Services", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("510101", "5101", 4, "تكلفة خدمات الأفراد", "B2C Service Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("51010101", "510101", 5, "تكلفة برامج تدريب المدربين", "TOT Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101010101", "51010101", 6, "أتعاب المحاضرين والمدربين لبرامج TOT", "TOT Lecturers & Trainers Fees", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101010102", "51010101", 6, "إيجار القاعات والأماكن لبرامج TOT", "TOT Venues & Halls Rentals", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101010103", "51010101", 6, "ضيافة المتدربين لبرامج TOT", "TOT Trainees Hospitality", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("51010102", "510101", 5, "تكلفة الدورات والبرامج التدريبية", "Courses & Training Programs Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101010201", "51010102", 6, "أتعاب المحاضرين والمدربين للدورات", "Courses Lecturers & Trainers Fees", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101010202", "51010102", 6, "إيجار القاعات والأماكن للدورات", "Courses Venues & Halls Rentals", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101010203", "51010102", 6, "ضيافة المتدربين للدورات", "Courses Trainees Hospitality", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("510102", "5101", 4, "تكلفة خدمات المؤسسات التعليمية (B2B)", "Educational Institutions Services Costs (B2B)", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("51010201", "510102", 5, "تكلفة عقود الحلول المتكاملة", "Full Solution Contract Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101020101", "51010201", 6, "أتعاب المحاضرين والمدربين", "Full Solution Lecturers & Trainers Fees", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020102", "51010201", 6, "انتقالات العاملين والمدربين", "Full Solution Staff & Trainers Transportation", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020103", "51010201", 6, "المستهلكات", "Full Solution Consumables", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020104", "51010201", 6, "إهلاك المعامل", "Full Solution Labs Depreciation", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "Do not duplicate depreciation already allocated to this service cost in account 5501.", true, true),
  mkRE("5101020105", "51010201", 6, "النقل والمناولة والشحن", "Full Solution Transportation, Handling & Freight", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("51010202", "510102", 5, "تكلفة عقود STEAM Attack", "STEAM Attack Contract Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101020201", "51010202", 6, "أتعاب المحاضرين والمدربين", "STEAM Attack Lecturers & Trainers Fees", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020202", "51010202", 6, "انتقالات العاملين والمدربين", "STEAM Attack Staff & Trainers Transportation", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020203", "51010202", 6, "المستهلكات", "STEAM Attack Consumables", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020204", "51010202", 6, "إهلاك المعامل", "STEAM Attack Labs Depreciation", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "Do not duplicate depreciation already allocated to this service cost in account 5501.", true, true),
  mkRE("5101020205", "51010202", 6, "النقل والمناولة والشحن", "STEAM Attack Transportation, Handling & Freight", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("51010203", "510102", 5, "تكلفة فعاليات Tech Day", "Tech Day Sales Costs", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("5101020301", "51010203", 6, "أتعاب المحاضرين والمدربين", "Tech Day Lecturers & Trainers Fees", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020302", "51010203", 6, "انتقالات العاملين والمدربين", "Tech Day Staff & Trainers Transportation", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020303", "51010203", 6, "المستهلكات", "Tech Day Consumables", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020304", "51010203", 6, "إيجار القاعات والأماكن", "Tech Day Venues & Halls Rental", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5101020305", "51010203", 6, "النقل والمناولة والشحن", "Tech Day Transportation, Handling & Freight", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),
  mkRE("5102", "51", 3, "تكلفة المبيعات من البضائع والمنتجات", "Cost of Sales – Goods & Products", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("510201", "5102", 4, "تكلفة المبيعات للأفراد", "B2C Cost of Sales", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss"),
  mkRE("510202", "5102", 4, "تكلفة المبيعات للمؤسسات", "B2B Cost of Sales", "Cost of Revenue", "cogs", "debit", false, "Profit or Loss"),
  mkRE("51020201", "510202", 5, "تكلفة عقود حلول المعامل", "Lab Solution Contracts Cost of Sales", "Cost of Revenue", "cogs", "debit", true, "Profit or Loss", "", true, true),

  // ===========================================================================
  // CLASS 52–58 — OPERATING, D&A, LOSSES, FINANCE & TAX EXPENSES (130 + Root 5 = 131)
  // ===========================================================================
  // 52 — Other Operating Expenses
  mkRE("52", "5", 2, "مصروفات تشغيلية أخرى", "Other Operating Expenses", "Other Operating Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("5201", "52", 3, "مصروفات الرواتب والأجور", "Salaries & Wages Expenses", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5202", "52", 3, "مصروفات الحوافز والمكافآت", "Incentives & Bonuses Expenses", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5203", "52", 3, "اشتراكات البرامج والمنصات الإلكترونية", "Software & Electronic Platforms Subscriptions", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5204", "52", 3, "مصروفات الاتصالات والإنترنت", "Telecommunications & Internet Expenses", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5205", "52", 3, "مصروفات الانتقالات", "Transportation Expenses", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5206", "52", 3, "مصروفات السفر والإقامة", "Travel & Accommodation Expenses", "Other Operating Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),

  // 53 — Selling & Marketing Expenses
  mkRE("53", "5", 2, "مصروفات البيع والتسويق", "Selling & Marketing Expenses", "Selling & Marketing Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("5301", "53", 3, "رواتب وأجور موظفي البيع والتسويق", "Selling & Marketing Staff Salaries & Wages", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5302", "53", 3, "حوافز ومكافآت موظفي البيع والتسويق", "Selling & Marketing Staff Incentives & Bonuses", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5303", "53", 3, "عمولات البيع والتسويق", "Sales & Marketing Commissions", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5304", "53", 3, "مصروفات الإعلان والدعاية", "Advertising & Publicity Expenses", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5305", "53", 3, "مصروفات التسويق الرقمي", "Digital Marketing Expenses", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5306", "53", 3, "المعارض والمؤتمرات والفعاليات التسويقية", "Exhibitions, Conferences & Marketing Events", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5307", "53", 3, "المواد الدعائية والمطبوعات والهدايا", "Promotional Materials, Printing & Gifts", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5308", "53", 3, "أبحاث ودراسات السوق", "Market Research & Studies", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5309", "53", 3, "علاقات العملاء والضيافة التجارية", "Customer Relations & Business Hospitality", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5310", "53", 3, "سفر وانتقالات موظفي البيع والتسويق", "Sales & Marketing Staff Travel & Transportation", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5311", "53", 3, "أتعاب وعمولات وكالات التسويق الخارجية", "External Marketing Agencies & Services", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5312", "53", 3, "مصروفات بيع وتسويق أخرى", "Other Selling & Marketing Expenses", "Selling & Marketing Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),

  // 54 — General & Administrative Expenses
  mkRE("54", "5", 2, "المصروفات العمومية والإدارية", "General & Administrative Expenses", "General & Administrative Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("5401", "54", 3, "رواتب وأجور العاملين بالإدارة العامة", "Administrative & General Staff Salaries & Wages", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5402", "54", 3, "حوافز ومكافآت العاملين بالإدارة العامة", "Administrative & General Staff Incentives & Bonuses", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5403", "54", 3, "مزايا العاملين والتأمينات الاجتماعية", "Employee Benefits & Social Insurance", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5404", "54", 3, "إيجارات المكاتب والمقار الإدارية", "Administrative Offices & Premises Rentals", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5405", "54", 3, "مرافق وخدمات المقار الإدارية", "Administrative Premises Utilities & Services", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5406", "54", 3, "الأدوات المكتبية والقرطاسية والمطبوعات", "Office Supplies, Stationery & Printing", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5407", "54", 3, "الأتعاب المهنية والاستشارية والمراجعة والقانونية", "Professional, Consulting, Audit & Legal Fees", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5408", "54", 3, "إصلاح وصيانة المقار الإدارية", "Administrative Repairs & Maintenance", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5409", "54", 3, "الاتصالات والإنترنت", "Administrative Telecommunications & Internet", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5410", "54", 3, "اشتراكات البرامج والمنصات الإلكترونية الإدارية", "Administrative Software & Electronic Platforms Subscriptions", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5411", "54", 3, "الانتقالات والسفر والإقامة الإدارية", "Administrative Transportation, Travel & Accommodation", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5412", "54", 3, "مصروفات التأمين الإداري والعام", "Administrative & General Insurance Expenses", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5413", "54", 3, "الاشتراكات والرسوم والتراخيص الإدارية", "Administrative Subscriptions, Fees & Licenses", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5414", "54", 3, "الضيافة والاجتماعات الإدارية", "Administrative Hospitality & Meetings", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),
  mkRE("5415", "54", 3, "مصروفات عمومية وإدارية أخرى", "Other General & Administrative Expenses", "General & Administrative Expenses", "expense", "debit", true, "Profit or Loss", "", true, false),

  // 55 — Depreciation & Amortization Expenses
  mkRE("55", "5", 2, "مصروفات الإهلاك والإطفاء", "Depreciation & Amortization Expenses", "Depreciation & Amortization", "expense", "debit", false, "Profit or Loss"),
  mkRE("5501", "55", 3, "مصروف إهلاك الأصول الثابتة", "Depreciation of PPE", "Depreciation & Amortization", "expense", "debit", false, "Profit or Loss"),
  mkRE("550101", "5501", 4, "إهلاك المباني والمنشآت والمرافق", "Buildings, Structures & Facilities Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550102", "5501", 4, "إهلاك الآلات والمعدات", "Machinery & Equipment Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550103", "5501", 4, "إهلاك السيارات ووسائل النقل", "Vehicles & Transportation Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550104", "5501", 4, "إهلاك الأثاث والتجهيزات", "Furniture & Fixtures Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550105", "5501", 4, "إهلاك أجهزة الحاسب الآلي", "Computer Equipment Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550106", "5501", 4, "إهلاك المعدات المكتبية", "Office Equipment Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550107", "5501", 4, "إهلاك الأصول الثابتة الأخرى", "Other Fixed Assets Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550108", "5501", 4, "إهلاك العقارات الاستثمارية", "Investment Property Depreciation", "Depreciation & Amortization", "expense", "debit", false, "Profit or Loss", "Use only when the cost model applies; no periodic depreciation under the fair value model."),
  mkRE("55010801", "550108", 5, "إهلاك المباني الاستثمارية", "Investment Buildings Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550109", "5501", 4, "إهلاك أصول حق الاستخدام", "ROU Assets Depreciation", "Depreciation & Amortization", "expense", "debit", false, "Profit or Loss"),
  mkRE("55010901", "550109", 5, "إهلاك أصول حق استخدام المباني", "ROU Buildings Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("55010902", "550109", 5, "إهلاك أصول حق استخدام الأراضي", "ROU Land Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("55010903", "550109", 5, "إهلاك أصول حق استخدام السيارات", "ROU Vehicles Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("55010904", "550109", 5, "إهلاك أصول حق استخدام الآلات والمعدات", "ROU Machinery & Equipment Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("55010905", "550109", 5, "إهلاك أصول حق استخدام الأثاث والتجهيزات", "ROU Furniture & Fixtures Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("55010906", "550109", 5, "إهلاك أصول حق الاستخدام الأخرى", "Other ROU Assets Depreciation", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("5502", "55", 3, "مصروف إطفاء الأصول غير الملموسة", "Amortization of Intangible Assets", "Depreciation & Amortization", "expense", "debit", false, "Profit or Loss"),
  mkRE("550201", "5502", 4, "إطفاء البرامج والتطبيقات", "Software & Applications Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550202", "5502", 4, "إطفاء تراخيص البرامج", "Software Licenses Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550203", "5502", 4, "إطفاء براءات الاختراع", "Patents Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550204", "5502", 4, "إطفاء حقوق التأليف والنشر", "Copyrights Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550205", "5502", 4, "إطفاء العلامات التجارية", "Trademarks Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550206", "5502", 4, "إطفاء حقوق الامتياز", "Franchise Rights Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),
  mkRE("550207", "5502", 4, "إطفاء التراخيص والحقوق الأخرى", "Other Licenses & Rights Amortization", "Depreciation & Amortization", "expense", "debit", true, "Profit or Loss"),

  // 56 — Other Losses & Foreign Exchange Losses
  mkRE("56", "5", 2, "الخسائر الأخرى وخسائر فروق العملة", "Other Losses & Foreign Exchange Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", false, "Profit or Loss"),
  mkRE("5601", "56", 3, "خسائر بيع واستبعاد الأصول", "Losses on Disposal of Assets", "Other Losses & Foreign Exchange Losses", "expense", "debit", false, "Profit or Loss"),
  mkRE("560101", "5601", 4, "خسائر بيع واستبعاد الأصول الثابتة", "Losses on Disposal of PPE", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560102", "5601", 4, "خسائر بيع واستبعاد الأصول غير الملموسة", "Losses on Disposal of Intangible Assets", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560103", "5601", 4, "خسائر بيع واستبعاد العقارات الاستثمارية", "Losses on Disposal of Investment Property", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560104", "5601", 4, "خسائر استبعاد أصول حق الاستخدام", "Losses on Disposal of ROU Assets", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560105", "5601", 4, "خسائر بيع واستبعاد أصول أخرى", "Losses on Disposal of Other Assets", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5602", "56", 3, "خسائر أخرى", "Other Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", false, "Profit or Loss"),
  mkRE("560201", "5602", 4, "خسائر تسوية المنازعات والمطالبات", "Claims Settlement Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560202", "5602", 4, "غرامات وجزاءات غير ضريبية", "Non-tax Penalties & Fines", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560203", "5602", 4, "خسائر سرقة أو اختلاس غير مغطاة بالتأمين", "Uninsured Theft & Fraud Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560204", "5602", 4, "خسائر أخرى غير مصنفة", "Other Unclassified Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5603", "56", 3, "خسائر فروق العملة", "Foreign Exchange Losses", "Other Losses & Foreign Exchange Losses", "expense", "debit", false, "Profit or Loss"),
  mkRE("560301", "5603", 4, "خسائر فروق العملة على أرصدة العملاء التجارية", "FX Losses on Trade Receivables", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560302", "5603", 4, "خسائر فروق العملة على أرصدة الموردين والالتزامات التشغيلية", "FX Losses on Trade Payables & Operating Liabilities", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560303", "5603", 4, "خسائر فروق العملة على النقدية والحسابات البنكية", "FX Losses on Cash & Bank Balances", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560304", "5603", 4, "خسائر فروق العملة على الاستثمارات", "FX Losses on Investments", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560305", "5603", 4, "خسائر فروق العملة على القروض والالتزامات التمويلية", "FX Losses on Loans & Financing Liabilities", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560306", "5603", 4, "خسائر فروق العملة على الأرصدة الضريبية", "FX Losses on Tax Balances", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),
  mkRE("560307", "5603", 4, "خسائر فروق العملة على أرصدة أخرى", "FX Losses on Other Balances", "Other Losses & Foreign Exchange Losses", "expense", "debit", true, "Profit or Loss"),

  // 57 — Financing Costs & Expenses
  mkRE("57", "5", 2, "تكاليف ومصروفات التمويل", "Financing Costs & Expenses", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("5701", "57", 3, "فوائد القروض البنكية", "Bank Loans Interest Expenses", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570101", "5701", 4, "فوائد القروض البنكية طويلة الأجل", "Long-Term Bank Loans Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570102", "5701", 4, "فوائد القروض البنكية قصيرة الأجل", "Short-Term Bank Loans Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570103", "5701", 4, "فوائد الجزء المتداول من القروض طويلة الأجل", "Current Portion of Long-Term Loans Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5702", "57", 3, "فوائد التسهيلات الائتمانية والسحب على المكشوف", "Credit Facilities & Overdraft Interest Expenses", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570201", "5702", 4, "فوائد التسهيلات الائتمانية البنكية", "Bank Credit Facilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570202", "5702", 4, "فوائد السحب على المكشوف", "Bank Overdraft Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570203", "5702", 4, "فوائد التسهيلات الائتمانية الأخرى", "Other Credit Facilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5703", "57", 3, "فوائد قروض المساهمين والأطراف ذات العلاقة", "Shareholders & Related Parties Loans Interest", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570301", "5703", 4, "فوائد قروض المساهمين", "Shareholders' Loans Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570302", "5703", 4, "فوائد قروض الأطراف ذات العلاقة", "Related Parties Loans Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570303", "5703", 4, "فوائد التمويلات الأخرى من الأطراف ذات العلاقة", "Other Related Parties Financing Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5704", "57", 3, "تكاليف تمويل الالتزامات الإيجارية", "Lease Finance Costs", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570401", "5704", 4, "فوائد التزامات إيجار المباني", "Building Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570402", "5704", 4, "فوائد التزامات إيجار الأراضي", "Land Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570403", "5704", 4, "فوائد التزامات إيجار السيارات", "Vehicle Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570404", "5704", 4, "فوائد التزامات إيجار الآلات والمعدات", "Machinery & Equipment Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570405", "5704", 4, "فوائد التزامات إيجار الأثاث والتجهيزات", "Furniture & Fixtures Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570406", "5704", 4, "فوائد التزامات الإيجار الأخرى", "Other Lease Liabilities Interest", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5705", "57", 3, "تكاليف التمويل على الالتزامات الأخرى", "Finance Costs on Other Liabilities", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570501", "5705", 4, "تكلفة التمويل الناتجة عن مرور الزمن على المخصصات طويلة الأجل", "Unwinding of Discount on Long-Term Provisions", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570502", "5705", 4, "فوائد الدائنين التجاريين ذات عنصر التمويل", "Interest on Trade Payables with Financing Component", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570503", "5705", 4, "تكاليف تمويل التزامات العقود ذات عنصر التمويل", "Finance Costs on Contract Liabilities", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570504", "5705", 4, "تكاليف التمويل على الالتزامات الأخرى", "Finance Costs on Other Liabilities", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5706", "57", 3, "مصروفات وعمولات ترتيب التمويل", "Financing Arrangement Fees & Commissions", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570601", "5706", 4, "مصروفات ترتيب القروض", "Loan Arrangement Fees", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570602", "5706", 4, "عمولات ورسوم التسهيلات الائتمانية", "Credit Facilities Fees & Commissions", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570603", "5706", 4, "مصروفات تعديل وإعادة هيكلة التمويل", "Financing Modification & Restructuring Fees", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570604", "5706", 4, "مصروفات وعمولات تمويل أخرى", "Other Financing Fees & Commissions", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5707", "57", 3, "خسائر تسوية وإلغاء الالتزامات التمويلية", "Losses on Settlement & Extinguishment of Financing Liabilities", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570701", "5707", 4, "خسائر السداد المبكر للقروض", "Early Loan Repayment Losses", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570702", "5707", 4, "خسائر إعادة هيكلة الالتزامات التمويلية", "Financing Liabilities Restructuring Losses", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("570703", "5707", 4, "خسائر إلغاء وتسوية الالتزامات التمويلية", "Losses on Extinguishment & Settlement of Financing Liabilities", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),
  mkRE("5708", "57", 3, "تكاليف تمويل أخرى", "Other Financing Costs", "Financing Costs & Expenses", "expense", "debit", false, "Profit or Loss"),
  mkRE("570801", "5708", 4, "تكاليف تمويل أخرى غير مصنفة", "Other Unclassified Financing Costs", "Financing Costs & Expenses", "expense", "debit", true, "Profit or Loss"),

  // 58 — Income Tax Expense
  mkRE("58", "5", 2, "مصروف ضريبة الدخل", "Income Tax Expense", "Income Tax Expense", "expense", "debit", false, "Profit or Loss"),
  mkRE("5801", "58", 3, "مصروف ضريبة الدخل الجارية", "Current Income Tax Expense", "Income Tax Expense", "expense", "debit", false, "Profit or Loss"),
  mkRE("580101", "5801", 4, "مصروف ضريبة الدخل عن العام الحالي", "Current Year Income Tax Expense", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580102", "5801", 4, "تسويات ضريبة الدخل عن السنوات السابقة", "Prior Years Current Tax Adjustments", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580103", "5801", 4, "مصروفات ضريبة دخل جارية أخرى", "Other Current Income Tax Expenses", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("5802", "58", 3, "مصروف ضريبة الدخل المؤجلة", "Deferred Income Tax Expense", "Income Tax Expense", "expense", "debit", false, "Profit or Loss"),
  mkRE("580201", "5802", 4, "ضريبة مؤجلة على الأصول الثابتة", "Deferred Tax on PPE", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580202", "5802", 4, "ضريبة مؤجلة على الأصول غير الملموسة", "Deferred Tax on Intangible Assets", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580203", "5802", 4, "ضريبة مؤجلة على الاستثمارات والعقارات الاستثمارية", "Deferred Tax on Investments & Investment Property", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580204", "5802", 4, "ضريبة مؤجلة على الفروق المؤقتة الأخرى", "Deferred Tax on Other Temporary Differences", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
  mkRE("580205", "5802", 4, "ضريبة مؤجلة على الخسائر الضريبية المرحلة والائتمانات الضريبية غير المستخدمة", "Deferred Tax on Tax Losses Carried Forward & Unused Tax Credits", "Income Tax Expense", "expense", "debit", true, "Profit or Loss", "", false, false, "tax_control"),
];
