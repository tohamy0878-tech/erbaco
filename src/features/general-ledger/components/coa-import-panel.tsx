"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import {
  downloadChartOfAccountsTemplateXlsx,
  exportMultiSheetExcelXlsx,
  parseChartOfAccountsFromExcelBufferLazy,
  type ParsedCoaImportRow,
} from "@/lib/export-import/excel-browser-export";
import {
  FULL_MASTER_IFRS_COA,
  MASTER_IFRS_ASSETS_COA,
  MASTER_IFRS_CLASSES_4_TO_5,
  MASTER_IFRS_LIABILITIES_EQUITY_COA,
} from "@/lib/accounting/master-ifrs-coa";
import {
  bulkImportChartOfAccountsAction,
  replaceRevenuesAndExpensesChartOfAccountsAction,
  seedFullMasterIfrsChartOfAccountsAction,
  seedRecodedAssetsChartOfAccountsAction,
  seedRecodedLiabilitiesEquityChartOfAccountsAction,
} from "@/features/general-ledger/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AccountClass } from "@/types/erp";

interface CoaImportPanelProps {
  companyId: string;
  onClose: () => void;
  onImported: (result: {
    success: boolean;
    message_ar: string;
    message_en: string;
  }) => void;
}

export function CoaImportPanel({
  companyId,
  onClose,
  onImported,
}: CoaImportPanelProps) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [isParsing, setIsParsing] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<ParsedCoaImportRow[]>([]);
  const [parseNotice, setParseNotice] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setParseNotice(null);
    setRows([]);
    setIsParsing(true);

    try {
      const lower = file.name.toLowerCase();

      if (lower.endsWith(".pdf")) {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/import/parse-pdf", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as {
          success: boolean;
          rows?: ParsedCoaImportRow[];
          message_ar?: string;
          message_en?: string;
        };

        if (!res.ok || !data.success || !data.rows?.length) {
          setParseNotice({
            type: "error",
            text:
              (isAr ? data.message_ar : data.message_en) ??
              (isAr
                ? "تعذر استخراج حسابات من ملف PDF."
                : "Could not extract account rows from PDF."),
          });
          return;
        }

        setRows(data.rows);
        setParseNotice({
          type: "success",
          text:
            (isAr ? data.message_ar : data.message_en) ??
            `${data.rows.length} rows extracted`,
        });
        return;
      }

      if (
        lower.endsWith(".xlsx") ||
        lower.endsWith(".xls") ||
        lower.endsWith(".csv")
      ) {
        const buffer = await file.arrayBuffer();
        const parsedRows = await parseChartOfAccountsFromExcelBufferLazy(buffer);
        if (parsedRows.length === 0) {
          setParseNotice({
            type: "error",
            text: isAr
              ? "لم يتم العثور على صفوف حسابات صالحة في الملف. تأكد من وجود عمودي رقم الحساب (account_code) واسم الحساب (name_ar أو name_en)، أو قم بتحميل قالب Excel الجاهز."
              : "No valid account rows found. Ensure columns include account_code and name_ar/name_en, or download our ready Excel template.",
          });
          return;
        }
        setRows(parsedRows);
        setParseNotice({
          type: "success",
          text: isAr
            ? `تمت قراءة (${parsedRows.length}) حساباً من ملف Excel بنجاح. راجع الجدول أدناه ثم اضغط اعتماد الاستيراد.`
            : `Parsed ${parsedRows.length} account(s) from Excel. Review below and click Confirm Import.`,
        });
        return;
      }

      setParseNotice({
        type: "error",
        text: isAr
          ? "صيغة الملف غير مدعومة. الصيغ المدعومة هي: Excel (.xlsx, .xls, .csv) و PDF (.pdf)."
          : "Unsupported file format. Please upload Excel (.xlsx, .xls, .csv) or PDF (.pdf).",
      });
    } catch (err) {
      setParseNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : isAr
              ? "حدث خطأ أثناء قراءة الملف."
              : "Error reading uploaded file.",
      });
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function updateRowClass(index: number, nextClass: AccountClass) {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== index) return r;
        const nextBalance =
          nextClass === "asset" ||
            nextClass === "cogs" ||
            nextClass === "expense"
            ? "debit"
            : "credit";
        return {
          ...r,
          account_class: nextClass,
          normal_balance: nextBalance,
        };
      })
    );
  }

  function toggleRowPostable(index: number) {
    setRows((prev) =>
      prev.map((r, i) =>
        i === index ? { ...r, is_postable: !r.is_postable } : r
      )
    );
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  function handleDownloadRecodedAssetsExcel() {
    exportMultiSheetExcelXlsx({
      filename: "final_approved_assets_coa_131.xlsx",
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "شجرة الأصول المعتمدة 131" : "Approved IFRS Assets",
          columns: [
            { key: "account_code", header: "account_code", width: 14 },
            { key: "parent_account_code", header: "parent_account_code", width: 18 },
            { key: "level", header: "level", width: 8 },
            { key: "account_name_ar", header: "account_name_ar", width: 42 },
            { key: "account_name_en", header: "account_name_en", width: 44 },
            { key: "account_type", header: "account_type", width: 16 },
            { key: "normal_balance", header: "normal_balance", width: 14 },
            { key: "sub_ledger_type", header: "sub_ledger_type", width: 20 },
            { key: "posting_allowed", header: "posting_allowed", width: 14 },
            { key: "statement_section", header: "statement_section", width: 20 },
            { key: "description_ar", header: "description_ar", width: 52 },
          ],
          rows: MASTER_IFRS_ASSETS_COA.map((a) => ({
            account_code: a.account_code,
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
          })),
        },
      ],
    });
  }

  function handleDownloadFullMasterIfrsExcel() {
    const cols = [
      { key: "account_code", header: "account_code", width: 14 },
      { key: "parent_account_code", header: "parent_account_code", width: 18 },
      { key: "level", header: "level", width: 8 },
      { key: "account_name_ar", header: "account_name_ar", width: 42 },
      { key: "account_name_en", header: "account_name_en", width: 44 },
      { key: "account_type", header: "account_type", width: 18 },
      { key: "account_class", header: "account_class", width: 14 },
      { key: "normal_balance", header: "normal_balance", width: 14 },
      { key: "sub_ledger_type", header: "sub_ledger_type", width: 20 },
      { key: "posting_allowed", header: "posting_allowed", width: 14 },
      { key: "statement_section", header: "statement_section", width: 22 },
      { key: "description_ar", header: "description_ar", width: 52 },
    ];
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
      statement_section: a.statement_section,
      description_ar: a.description_ar,
    });

    exportMultiSheetExcelXlsx({
      filename: "final_approved_master_ifrs_coa_407_rev2.xlsx",
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "الشجرة النهائية (407)" : "Final Master COA (407)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.map(mapRow),
        },
        {
          sheetName: isAr ? "1-الأصول (132)" : "1-Assets (132)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "asset").map(mapRow),
        },
        {
          sheetName: isAr ? "2-الالتزامات (49)" : "2-Liabilities (49)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "liability").map(mapRow),
        },
        {
          sheetName: isAr ? "3-حقوق الملكية (26)" : "3-Equity (26)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "equity").map(mapRow),
        },
        {
          sheetName: isAr ? "4-الإيرادات (47)" : "4-Revenues (47)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "revenue").map(mapRow),
        },
        {
          sheetName: isAr ? "51-التكاليف (34)" : "51-COGS (34)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "cogs").map(mapRow),
        },
        {
          sheetName: isAr ? "52-58-المصروفات (119)" : "52-58-Expenses (119)",
          columns: cols,
          rows: FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "expense").map(mapRow),
        },
      ],
    });
  }

  async function handleSeedFullMasterDirectly() {
    const confirmed = window.confirm(
      isAr
        ? `سيتم اعتماد ومزامنة شجرة الحسابات النهائية الموحدة (${FULL_MASTER_IFRS_COA.length} حساباً للأقسام 1–5 عبر 6 مستويات) وحذف جميع الحسابات القديمة غير المستخدمة تلقائياً مع حماية أي حساب مرتبط بقيود مرحّلة. هل تريد المتابعة؟`
        : `This will sync the Final Approved Consolidated COA (${FULL_MASTER_IFRS_COA.length} accounts, Classes 1–5) and safely clean up all unused superseded accounts while preserving any accounts with posted journals. Continue?`
    );
    if (!confirmed) return;

    setIsImporting(true);
    setParseNotice(null);
    try {
      const res = await seedFullMasterIfrsChartOfAccountsAction(companyId);
      onImported(res);
      if (res.success) {
        onClose();
      } else {
        setParseNotice({
          type: "error",
          text: isAr ? res.message_ar : res.message_en,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  function handleDownloadRecodedLiabilitiesEquityExcel() {
    exportMultiSheetExcelXlsx({
      filename: "final_approved_liabilities_equity_coa_75.xlsx",
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "الالتزامات والملكية (75)" : "Liabilities & Equity",
          columns: [
            { key: "account_code", header: "account_code", width: 14 },
            { key: "parent_account_code", header: "parent_account_code", width: 18 },
            { key: "level", header: "level", width: 8 },
            { key: "account_name_ar", header: "account_name_ar", width: 42 },
            { key: "account_name_en", header: "account_name_en", width: 44 },
            { key: "account_type", header: "account_type", width: 16 },
            { key: "normal_balance", header: "normal_balance", width: 14 },
            { key: "sub_ledger_type", header: "sub_ledger_type", width: 20 },
            { key: "posting_allowed", header: "posting_allowed", width: 14 },
            { key: "statement_section", header: "statement_section", width: 22 },
            { key: "description_ar", header: "description_ar", width: 54 },
          ],
          rows: MASTER_IFRS_LIABILITIES_EQUITY_COA.map((a) => ({
            account_code: a.account_code,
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
          })),
        },
      ],
    });
  }

  function handleDownloadRevenuesExpensesExcel() {
    exportMultiSheetExcelXlsx({
      filename: "final_approved_revenues_expenses_coa_200.xlsx",
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr
            ? `الإيرادات والمصروفات (${MASTER_IFRS_CLASSES_4_TO_5.length})`
            : "Revenues & Expenses",
          columns: [
            { key: "account_code", header: "account_code", width: 14 },
            { key: "parent_account_code", header: "parent_account_code", width: 18 },
            { key: "level", header: "level", width: 8 },
            { key: "account_name_ar", header: "account_name_ar", width: 42 },
            { key: "account_name_en", header: "account_name_en", width: 44 },
            { key: "account_type", header: "account_type", width: 22 },
            { key: "account_class", header: "account_class", width: 14 },
            { key: "normal_balance", header: "normal_balance", width: 14 },
            { key: "posting_allowed", header: "posting_allowed", width: 14 },
            { key: "description_ar", header: "description_ar", width: 52 },
          ],
          rows: MASTER_IFRS_CLASSES_4_TO_5.map((a) => ({
            account_code: a.account_code,
            parent_account_code: a.parent_account_code ?? "",
            level: a.level,
            account_name_ar: a.name_ar,
            account_name_en: a.name_en,
            account_type: a.account_type,
            account_class: a.account_class,
            normal_balance: a.normal_balance === "debit" ? "Debit" : "Credit",
            posting_allowed: a.is_postable ? "Yes" : "No",
            description_ar: a.description_ar,
          })),
        },
      ],
    });
  }

  async function handleReplaceRevenuesExpensesDirectly() {
    const confirmed = window.confirm(
      isAr
        ? `سيتم حذف جميع حسابات الإيرادات والتكاليف والمصروفات القديمة غير المستخدمة واستبدالها فوراً بالشجرة الرسمية النهائية (${MASTER_IFRS_CLASSES_4_TO_5.length} حساباً). هل تريد المتابعة؟`
        : `This will safely remove all unused previous Revenue/COGS/Expense accounts and sync the ${MASTER_IFRS_CLASSES_4_TO_5.length} final approved accounts. Continue?`
    );
    if (!confirmed) return;

    setIsImporting(true);
    setParseNotice(null);
    try {
      const res = await replaceRevenuesAndExpensesChartOfAccountsAction(companyId);
      onImported(res);
      if (res.success) {
        onClose();
      } else {
        setParseNotice({
          type: "error",
          text: isAr ? res.message_ar : res.message_en,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  async function handleSeedRecodedLiabilitiesEquityDirectly() {
    setIsImporting(true);
    setParseNotice(null);
    try {
      const res = await seedRecodedLiabilitiesEquityChartOfAccountsAction(companyId);
      onImported(res);
      if (res.success) {
        onClose();
      } else {
        setParseNotice({
          type: "error",
          text: isAr ? res.message_ar : res.message_en,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  async function handleSeedRecodedAssetsDirectly() {
    setIsImporting(true);
    setParseNotice(null);
    try {
      const res = await seedRecodedAssetsChartOfAccountsAction(companyId);
      onImported(res);
      if (res.success) {
        onClose();
      } else {
        setParseNotice({
          type: "error",
          text: isAr ? res.message_ar : res.message_en,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  async function handleConfirmImport() {
    if (rows.length === 0) return;
    setIsImporting(true);
    try {
      const res = await bulkImportChartOfAccountsAction({
        company_id: companyId,
        rows: rows.map((r) => ({
          account_code: r.account_code,
          parent_account_code: r.parent_account_code,
          name_ar: r.name_ar,
          name_en: r.name_en,
          account_class: r.account_class,
          normal_balance: r.normal_balance,
          sub_ledger_type: r.sub_ledger_type,
          is_postable: r.is_postable,
          requires_cost_center: r.requires_cost_center,
          requires_project: r.requires_project,
        })),
      });
      onImported(res);
      if (res.success) {
        onClose();
      } else {
        setParseNotice({
          type: "error",
          text: isAr ? res.message_ar : res.message_en,
        });
      }
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <Card className="border-2 border-orange-300/90 bg-orange-50/25 shadow-md">
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3 border-b border-orange-200/60">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-orange-600 text-white">
              {isAr ? "استيراد شجرة الحسابات" : "Import Chart of Accounts"}
            </Badge>
            <Badge variant="outline" className="font-mono text-[10px]">
              .XLSX / .XLS / .CSV / .PDF
            </Badge>
          </div>
          <CardTitle className="text-base">
            {isAr
              ? "استيراد ومزامنة دليل الحسابات من ملف Excel أو PDF"
              : "Import & Sync Chart of Accounts from Excel or PDF"}
          </CardTitle>
          <CardDescription className="text-xs">
            {isAr
              ? "ارفع ملف شجرة حسابات شركتك (Excel أو PDF نصي) لمراجعته وتعديل التصنيفات قبل الحفظ الفوري في قاعدة البيانات. يتم تحديث الحسابات الموجودة بنفس الكود وإضافة الجديدة تلقائياً."
              : "Upload your company's Chart of Accounts (Excel or text-based PDF), review and adjust classifications, and bulk-upsert directly into PostgreSQL."}
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="h-8 w-8 shrink-0"
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {/* Ready-to-Import Full Unified IFRS Master COA Banner (Final Approved Release Rev2 — 407 Accounts) */}
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200/90 bg-emerald-50/70 p-4">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-emerald-950">
                {isAr
                  ? `شجرة الحسابات النهائية المعتمدة الموحدة Rev2 (${FULL_MASTER_IFRS_COA.length} حساباً — الأقسام 1 إلى 5 عبر 6 مستويات)`
                  : `Official Final Approved Consolidated COA Rev2 (${FULL_MASTER_IFRS_COA.length} Accounts — Classes 1–5, 6 Levels)`}
              </p>
              <p className="text-[11px] text-emerald-800/90">
                {isAr
                  ? "الإصدار المصحّح Rev2: الأصول (132) + الالتزامات (49) + حقوق الملكية (26) + الإيرادات والمكاسب (47) + تكلفة الإيرادات (34) + المصروفات (119). يشمل 11019008 ↔ 550107 و11019007 ↔ 550106 وإعادة ترميز 3110–3116 و110190/110290، مع حذف الأكواد القديمة غير المستخدمة تلقائياً."
                  : "Corrected Release Rev2: Assets (132) + Liabilities (49) + Equity (26) + Revenues & Gains (47) + Cost of Revenue (34) + Expenses (119). Includes 11019008 ↔ 550107, 11019007 ↔ 550106, and recoded 3110–3116 / 110190 / 110290 while preserving posted accounts."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownloadFullMasterIfrsExcel}
                className="h-8 text-xs gap-1.5 border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isAr ? "تحميل الشجرة النهائية (.xlsx)" : "Download Final COA .xlsx"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isImporting || isParsing}
                onClick={handleSeedFullMasterDirectly}
                className="h-8 text-xs gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {isImporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {isAr
                    ? `اعتماد ومزامنة الشجرة النهائية (${FULL_MASTER_IFRS_COA.length})`
                    : `Sync Final Approved COA (${FULL_MASTER_IFRS_COA.length})`}
                </span>
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-2.5 text-[11px] text-emerald-900">
            <span>
              {isAr
                ? `أو مزامنة/تحميل قسم محدد (الأصول ${MASTER_IFRS_ASSETS_COA.length} • الالتزامات والملكية ${MASTER_IFRS_LIABILITIES_EQUITY_COA.length} • الإيرادات والمصروفات ${MASTER_IFRS_CLASSES_4_TO_5.length}):`
                : `Or sync/download a section (${MASTER_IFRS_ASSETS_COA.length} Assets • ${MASTER_IFRS_LIABILITIES_EQUITY_COA.length} Liab & Equity • ${MASTER_IFRS_CLASSES_4_TO_5.length} Rev & Exp):`}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleDownloadRecodedAssetsExcel}
                className="h-7 px-2 text-[11px] text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-3 w-3" />
                <span>
                  {isAr
                    ? `Excel الأصول (${MASTER_IFRS_ASSETS_COA.length})`
                    : "Assets .xlsx"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isImporting || isParsing}
                onClick={handleSeedRecodedAssetsDirectly}
                className="h-7 px-2 text-[11px] border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
              >
                <span>
                  {isAr
                    ? `مزامنة الأصول (${MASTER_IFRS_ASSETS_COA.length})`
                    : `Sync ${MASTER_IFRS_ASSETS_COA.length} Assets`}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleDownloadRecodedLiabilitiesEquityExcel}
                className="h-7 px-2 text-[11px] text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-3 w-3" />
                <span>
                  {isAr
                    ? `Excel الالتزامات والملكية (${MASTER_IFRS_LIABILITIES_EQUITY_COA.length})`
                    : "Liab & Equity .xlsx"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isImporting || isParsing}
                onClick={handleSeedRecodedLiabilitiesEquityDirectly}
                className="h-7 px-2 text-[11px] border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
              >
                <span>
                  {isAr
                    ? `مزامنة الالتزامات والملكية (${MASTER_IFRS_LIABILITIES_EQUITY_COA.length})`
                    : `Sync ${MASTER_IFRS_LIABILITIES_EQUITY_COA.length} Liab & Equity`}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleDownloadRevenuesExpensesExcel}
                className="h-7 px-2 text-[11px] text-orange-800 hover:bg-orange-100"
              >
                <Download className="h-3 w-3" />
                <span>
                  {isAr
                    ? `Excel الإيرادات والمصروفات (${MASTER_IFRS_CLASSES_4_TO_5.length})`
                    : "Rev & Exp .xlsx"}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={isImporting || isParsing}
                onClick={handleReplaceRevenuesExpensesDirectly}
                className="h-7 px-2.5 text-[11px] bg-orange-600 text-white hover:bg-orange-700"
              >
                <span>
                  {isAr
                    ? `استبدال الإيرادات والمصروفات (${MASTER_IFRS_CLASSES_4_TO_5.length})`
                    : `Replace Rev & Exp (${MASTER_IFRS_CLASSES_4_TO_5.length})`}
                </span>
              </Button>
            </div>
          </div>
        </div>

        {/* Step 1: Template Download & Upload Dropzone */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700">
              <Upload className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-900">
                {fileName
                  ? `${isAr ? "الملف المختار:" : "Selected file:"} ${fileName}`
                  : isAr
                    ? "اختر ملف Excel (.xlsx / .csv) أو ملف PDF لرفع الحسابات"
                    : "Choose an Excel (.xlsx / .csv) or PDF file to parse accounts"}
              </p>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? "يتعرف النظام تلقائياً على الأعمدة العربية والإنجليزية ويستنتج تصنيف وطبيعة الحساب من رقم الحساب."
                  : "Automatically recognizes Arabic & English column headers and infers account class & normal balance."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.pdf"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => downloadChartOfAccountsTemplateXlsx(locale)}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {isAr ? "تحميل قالب Excel جاهز" : "Download Excel Template"}
              </span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isParsing || isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5"
            >
              {isParsing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>
                {isParsing
                  ? isAr
                    ? "جاري قراءة الملف..."
                    : "Parsing file..."
                  : isAr
                    ? "رفع ملف Excel / PDF"
                    : "Upload Excel / PDF"}
              </span>
            </Button>
          </div>
        </div>

        {parseNotice && (
          <Alert
            variant={parseNotice.type === "success" ? "success" : "destructive"}
          >
            {parseNotice.type === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )}
            <AlertDescription className="text-xs">
              {parseNotice.text}
            </AlertDescription>
          </Alert>
        )}

        {/* Step 2: Interactive Preview Table */}
        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <FileText className="h-4 w-4 text-orange-600" />
                <span>
                  {isAr
                    ? `معاينة الحسابات المستخرجة قبل الاعتماد (${rows.length} حساب)`
                    : `Preview Parsed Accounts Before Saving (${rows.length} accounts)`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isImporting}
                  onClick={() => {
                    setRows([]);
                    setFileName(null);
                    setParseNotice(null);
                  }}
                >
                  {isAr ? "مسح القائمة" : "Clear"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isImporting}
                  onClick={handleConfirmImport}
                  className="bg-emerald-600 text-white hover:bg-emerald-700 gap-1.5"
                >
                  {isImporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isImporting
                      ? isAr
                        ? "جاري الحفظ في قاعدة البيانات..."
                        : "Importing..."
                      : isAr
                        ? `اعتماد واستيراد (${rows.length}) حساب الآن`
                        : `Confirm & Import (${rows.length}) Accounts`}
                  </span>
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px] overflow-y-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-start">
                      {isAr ? "كود الحساب" : "Code"}
                    </th>
                    <th className="px-3 py-2 text-start">
                      {isAr ? "كود الأب" : "Parent"}
                    </th>
                    <th className="px-3 py-2 text-start">
                      {isAr ? "الاسم بالعربية" : "Arabic Name"}
                    </th>
                    <th className="px-3 py-2 text-start">
                      {isAr ? "الاسم بالإنجليزية" : "English Name"}
                    </th>
                    <th className="px-3 py-2 text-start">
                      {isAr ? "التصنيف" : "Class"}
                    </th>
                    <th className="px-3 py-2 text-center">
                      {isAr ? "قابل للترحيل" : "Postable"}
                    </th>
                    <th className="px-3 py-2 text-end"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, idx) => (
                    <tr key={`${r.account_code}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-mono font-bold text-orange-700">
                        {r.account_code}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-500">
                        {r.parent_account_code || "—"}
                      </td>
                      <td className="px-3 py-2 text-slate-900">{r.name_ar}</td>
                      <td className="px-3 py-2 text-slate-600">{r.name_en}</td>
                      <td className="px-3 py-2">
                        <select
                          value={r.account_class}
                          onChange={(e) =>
                            updateRowClass(idx, e.target.value as AccountClass)
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="asset">
                            {isAr ? "أصول (Asset)" : "Asset"}
                          </option>
                          <option value="liability">
                            {isAr ? "التزامات (Liability)" : "Liability"}
                          </option>
                          <option value="equity">
                            {isAr ? "حقوق ملكية (Equity)" : "Equity"}
                          </option>
                          <option value="revenue">
                            {isAr ? "إيرادات (Revenue)" : "Revenue"}
                          </option>
                          <option value="cogs">
                            {isAr ? "تكلفة مبيعات (COGS)" : "COGS"}
                          </option>
                          <option value="expense">
                            {isAr ? "مصروفات (Expense)" : "Expense"}
                          </option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => toggleRowPostable(idx)}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.is_postable
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                            }`}
                        >
                          {r.is_postable
                            ? isAr
                              ? "فرعي"
                              : "Postable"
                            : isAr
                              ? "رئيسي"
                              : "Header"}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeRow(idx)}
                          className="h-7 w-7 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
