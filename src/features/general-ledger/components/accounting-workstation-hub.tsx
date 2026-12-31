"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  GitBranch,
  History,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import {
  formatBilingualAccountName,
  formatBilingualAccountOption,
  getLocalizedName,
} from "@/lib/utils";
import { hasMembershipPermission } from "@/features/auth/roles";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import {
  convertTransactionToBaseAmount,
  evaluateJournalLinesBalance,
  formatDisplayAmount,
} from "@/lib/accounting/decimal";
import { exportTableToExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  createChartOfAccountAction,
  createJournalEntryAction,
  deleteChartOfAccountAction,
  postJournalEntryAction,
  reverseJournalEntryAction,
  seedStandardChartOfAccountsAction,
  submitJournalForApprovalAction,
  toggleChartOfAccountStatusAction,
  updateChartOfAccountAction,
} from "@/features/general-ledger/actions";
import type { AccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import {
  getJournalStatusMeta,
  JournalEntryDetailDialog,
  type JournalEntryDetailModel,
} from "@/features/general-ledger/components/journal-entry-detail-dialog";
import {
  formatLineWithIfmsDimensions,
  getIfmsActivitiesForCostCenter,
  getIfmsActivityByCode,
  validateIfmsActivityDimensions,
} from "@/lib/accounting/ifms-cost-dimensions";

const MASTER_IFRS_COA_COUNT = 407;

const CoaImportPanel = dynamic(
  () =>
    import("@/features/general-ledger/components/coa-import-panel").then(
      (mod) => mod.CoaImportPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 w-full animate-pulse rounded-2xl border border-slate-200/80 bg-white/80" />
    ),
  }
);
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  AccountClass,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

interface AccountingWorkstationHubProps {
  authContext: ErpAuthSessionContext;
  snapshot: AccountingWorkspaceSnapshot;
  initialTab?: string;
  initialEntryId?: string;
}

interface DraftLineState {
  key: string;
  account_id: string;
  description: string;
  cost_center_id: string;
  project_id: string;
  activity_code: string;
  school_code: string;
  academic_year: string;
  contract_code: string;
  course_code: string;
  course_type: string;
  support_type: string;
  inspection_type: string;
  project_classification: string;
  product_sku: string;
  transaction_debit: string;
  transaction_credit: string;
}

function isContraAccount(
  accountClass: AccountClass,
  normalBalance: NormalBalance
): boolean {
  const defaultNormal: NormalBalance =
    accountClass === "asset" ||
      accountClass === "cogs" ||
      accountClass === "expense"
      ? "debit"
      : "credit";
  return normalBalance !== defaultNormal;
}

function getSubLedgerLabel(
  subLedger: SubLedgerControlType,
  locale: "ar" | "en"
): string | null {
  switch (subLedger) {
    case "bank_cash":
      return locale === "ar" ? "نقدية وبنوك" : "Bank / Cash";
    case "accounts_receivable":
      return locale === "ar" ? "ذمم عملاء (AR)" : "AR Control";
    case "accounts_payable":
      return locale === "ar" ? "ذمم موردين (AP)" : "AP Control";
    case "tax_control":
      return locale === "ar" ? "رقابة ضريبية" : "Tax Control";
    case "inventory":
      return locale === "ar" ? "مخزون" : "Inventory";
    default:
      return null;
  }
}

export function AccountingWorkstationHub({
  authContext,
  snapshot,
  initialTab = "coa",
  initialEntryId,
}: AccountingWorkstationHubProps) {
  const { locale } = useLocale();
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState(initialTab);
  const [selectedEntryId, setSelectedEntryId] = React.useState<string | null>(
    initialEntryId ?? null
  );
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;

  const canManageCoa = hasMembershipPermission(activeMembership, "coa.manage");
  const canCreateDraft = hasMembershipPermission(
    activeMembership,
    "gl.create_draft"
  );
  const canPostGl = hasMembershipPermission(activeMembership, "gl.post");
  const canReverseGl = hasMembershipPermission(activeMembership, "gl.reverse");

  const postableAccounts = React.useMemo(
    () => snapshot.accounts.filter((a) => a.is_postable && a.is_active),
    [snapshot.accounts]
  );

  const openPeriods = React.useMemo(
    () => snapshot.fiscalPeriods.filter((p) => p.status !== "locked"),
    [snapshot.fiscalPeriods]
  );

  // --- COA State ---
  const [showCoaImport, setShowCoaImport] = React.useState(false);
  const [editingAccountId, setEditingAccountId] = React.useState<string | null>(
    null
  );
  const [coaSearch, setCoaSearch] = React.useState("");
  const [coaClassFilter, setCoaClassFilter] = React.useState<string>("all");
  const [coaLevelFilter, setCoaLevelFilter] = React.useState<string>("all");
  const [coaTypeFilter, setCoaTypeFilter] = React.useState<string>("all");
  const [parentAccId, setParentAccId] = React.useState("");
  const [accCode, setAccCode] = React.useState("");
  const [accNameAr, setAccNameAr] = React.useState("");
  const [accNameEn, setAccNameEn] = React.useState("");
  const [accClass, setAccClass] = React.useState<AccountClass>("asset");
  const [accNormalBalance, setAccNormalBalance] =
    React.useState<NormalBalance>("debit");
  const [accSubLedger, setAccSubLedger] =
    React.useState<SubLedgerControlType>("none");
  const [accIsPostable, setAccIsPostable] = React.useState(true);
  const [accReqCc, setAccReqCc] = React.useState(false);
  const [accReqProj, setAccReqProj] = React.useState(false);

  // Auto-update normal balance when account_class changes
  function handleAccountClassChange(nextClass: AccountClass) {
    setAccClass(nextClass);
    if (
      nextClass === "asset" ||
      nextClass === "cogs" ||
      nextClass === "expense"
    ) {
      setAccNormalBalance("debit");
    } else {
      setAccNormalBalance("credit");
    }
  }

  // --- Journal Entry Creation State ---
  const defaultPeriod = openPeriods[0] ?? snapshot.fiscalPeriods[0] ?? null;
  const [isOpeningBalanceMode, setIsOpeningBalanceMode] = React.useState(false);
  const [jePeriodId, setJePeriodId] = React.useState(defaultPeriod?.id ?? "");
  const [jeBranchId, setJeBranchId] = React.useState(
    snapshot.branches[0]?.id ?? ""
  );
  const [jeEntryDate, setJeEntryDate] = React.useState(
    defaultPeriod?.start_date ?? "2026-01-15"
  );
  const [jePostingDate, setJePostingDate] = React.useState(
    defaultPeriod?.start_date ?? "2026-01-15"
  );
  const [jeTxCurrency, setJeTxCurrency] = React.useState(
    activeCompany?.base_currency ?? "SAR"
  );
  const [jeExchangeRate, setJeExchangeRate] = React.useState("1.00000000");
  const [jeRefNumber, setJeRefNumber] = React.useState("");
  const [jeDescAr, setJeDescAr] = React.useState("");
  const [jeDescEn, setJeDescEn] = React.useState("");
  const [jeDocNumber, setJeDocNumber] = React.useState("");
  const [jeDocTitle, setJeDocTitle] = React.useState("");

  const [lines, setLines] = React.useState<DraftLineState[]>([
    {
      key: "line-1",
      account_id: postableAccounts[0]?.id ?? "",
      description: "",
      cost_center_id: "",
      project_id: "",
      activity_code: "",
      school_code: "",
      academic_year: "",
      contract_code: "",
      course_code: "",
      course_type: "",
      support_type: "",
      inspection_type: "",
      project_classification: "",
      product_sku: "",
      transaction_debit: "0.0000",
      transaction_credit: "0.0000",
    },
    {
      key: "line-2",
      account_id: postableAccounts[1]?.id ?? postableAccounts[0]?.id ?? "",
      description: "",
      cost_center_id: "",
      project_id: "",
      activity_code: "",
      school_code: "",
      academic_year: "",
      contract_code: "",
      course_code: "",
      course_type: "",
      support_type: "",
      inspection_type: "",
      project_classification: "",
      product_sku: "",
      transaction_debit: "0.0000",
      transaction_credit: "0.0000",
    },
  ]);

  React.useEffect(() => {
    if (defaultPeriod && !jePeriodId) {
      setJePeriodId(defaultPeriod.id);
      setJeEntryDate(defaultPeriod.start_date);
      setJePostingDate(defaultPeriod.start_date);
    }
  }, [defaultPeriod, jePeriodId]);

  React.useEffect(() => {
    if (postableAccounts.length > 0) {
      setLines((prev) =>
        prev.map((l, idx) => ({
          ...l,
          account_id:
            l.account_id ||
            postableAccounts[idx % postableAccounts.length]?.id ||
            "",
        }))
      );
    }
  }, [postableAccounts]);

  // Real-time exact BigInt balance evaluation
  const balanceEval = React.useMemo(
    () =>
      evaluateJournalLinesBalance(
        lines.map((l) => ({
          transaction_debit: l.transaction_debit || "0",
          transaction_credit: l.transaction_credit || "0",
          exchange_rate: jeExchangeRate || "1.00000000",
        }))
      ),
    [lines, jeExchangeRate]
  );

  // --- Journal Register Filter & Pagination State ---
  const [regSearch, setRegSearch] = React.useState("");
  const [regStatusFilter, setRegStatusFilter] = React.useState("all");
  const [regPage, setRegPage] = React.useState(1);
  const PAGE_SIZE = 10;

  // --- Reversal Modal State ---
  const [reversingEntryId, setReversingEntryId] = React.useState<string | null>(
    null
  );
  const [reversalReason, setReversalReason] = React.useState("");
  const [reversalDate, setReversalDate] = React.useState(
    defaultPeriod?.start_date ?? "2026-01-20"
  );
  const [reversalPeriodId, setReversalPeriodId] = React.useState(
    defaultPeriod?.id ?? ""
  );

  // --- Trial Balance Filter State ---
  const [tbHideZero, setTbHideZero] = React.useState(false);

  // --- Account Statement State ---
  const [selectedStatementAccId, setSelectedStatementAccId] = React.useState(
    postableAccounts[0]?.id ?? ""
  );

  React.useEffect(() => {
    if (!selectedStatementAccId && postableAccounts[0]?.id) {
      setSelectedStatementAccId(postableAccounts[0].id);
    }
  }, [postableAccounts, selectedStatementAccId]);

  function showResult(res: {
    success: boolean;
    message_en: string;
    message_ar: string;
  }) {
    setFeedback({
      type: res.success ? "success" : "error",
      message: locale === "ar" ? res.message_ar : res.message_en,
    });
    if (res.success) {
      router.refresh();
    }
  }

  async function handleSeedStandardCoa() {
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await seedStandardChartOfAccountsAction(activeCompany.id);
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  function startEditAccount(acc: (typeof snapshot.accounts)[number]) {
    setEditingAccountId(acc.id);
    setParentAccId(acc.parent_account_id ?? "");
    setAccCode(acc.account_code);
    setAccNameAr(acc.name_ar);
    setAccNameEn(acc.name_en);
    setAccClass(acc.account_class);
    setAccNormalBalance(acc.normal_balance);
    setAccSubLedger(acc.sub_ledger_type);
    setAccIsPostable(acc.is_postable);
    setAccReqCc(acc.requires_cost_center);
    setAccReqProj(acc.requires_project);
  }

  function cancelEditAccount() {
    setEditingAccountId(null);
    setParentAccId("");
    setAccCode("");
    setAccNameAr("");
    setAccNameEn("");
    setAccClass("asset");
    setAccNormalBalance("debit");
    setAccSubLedger("none");
    setAccIsPostable(true);
    setAccReqCc(false);
    setAccReqProj(false);
  }

  async function handleCreateOrUpdateAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      if (editingAccountId) {
        const res = await updateChartOfAccountAction({
          company_id: activeCompany.id,
          account_id: editingAccountId,
          parent_account_id: parentAccId || null,
          account_code: accCode,
          name_ar: accNameAr,
          name_en: accNameEn,
          account_class: accClass,
          normal_balance: accNormalBalance,
          sub_ledger_type: accSubLedger,
          is_postable: accIsPostable,
          requires_cost_center: accReqCc,
          requires_project: accReqProj,
          requires_partner: false,
        });
        showResult(res);
        if (res.success) {
          cancelEditAccount();
        }
      } else {
        const res = await createChartOfAccountAction({
          company_id: activeCompany.id,
          parent_account_id: parentAccId || null,
          account_code: accCode,
          name_ar: accNameAr,
          name_en: accNameEn,
          account_class: accClass,
          normal_balance: accNormalBalance,
          sub_ledger_type: accSubLedger,
          is_postable: accIsPostable,
          requires_cost_center: accReqCc,
          requires_project: accReqProj,
          requires_partner: false,
        });
        showResult(res);
        if (res.success) {
          cancelEditAccount();
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteAccount(accId: string, accLabel: string) {
    if (!activeCompany) return;
    const confirmed = window.confirm(
      locale === "ar"
        ? `هل أنت متأكد من حذف الحساب (${accLabel})؟ لا يمكن حذف الحساب إذا كان مستخدماً في قيود.`
        : `Are you sure you want to delete account (${accLabel})? Accounts with journal entries cannot be deleted.`
    );
    if (!confirmed) return;

    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await deleteChartOfAccountAction(activeCompany.id, accId);
      showResult(res);
      if (res.success && editingAccountId === accId) {
        cancelEditAccount();
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  // --- EXCEL (.XLSX) & BRANDED PDF EXPORT HANDLERS ---
  function handleExportCoaExcel() {
    if (!activeCompany) return;
    const idToCode = new Map(snapshot.accounts.map((a) => [a.id, a.account_code]));
    exportTableToExcelXlsx({
      filename: `COA_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: locale === "ar" ? "دليل الحسابات" : "Chart of Accounts",
      rtl: locale === "ar",
      columns: [
        { key: "account_code", header: "account_code", width: 16 },
        { key: "parent_account_code", header: "parent_account_code", width: 20 },
        { key: "level", header: "level", width: 10 },
        { key: "name_ar", header: "name_ar", width: 34 },
        { key: "name_en", header: "name_en", width: 34 },
        { key: "account_class", header: "account_class", width: 16 },
        { key: "normal_balance", header: "normal_balance", width: 16 },
        { key: "is_contra", header: "is_contra", width: 12 },
        { key: "sub_ledger_type", header: "sub_ledger_type", width: 20 },
        { key: "is_postable", header: "is_postable", width: 14 },
        { key: "requires_cost_center", header: "requires_cost_center", width: 20 },
        { key: "requires_project", header: "requires_project", width: 18 },
      ],
      rows: filteredAccounts.map((a) => ({
        account_code: a.account_code,
        parent_account_code: a.parent_account_id
          ? idToCode.get(a.parent_account_id) ?? ""
          : "",
        level: a.level,
        name_ar: a.name_ar,
        name_en: a.name_en,
        account_class: a.account_class,
        normal_balance: a.normal_balance,
        is_contra: isContraAccount(a.account_class, a.normal_balance) ? "YES" : "NO",
        sub_ledger_type: a.sub_ledger_type,
        is_postable: a.is_postable ? "YES" : "NO",
        requires_cost_center: a.requires_cost_center ? "YES" : "NO",
        requires_project: a.requires_project ? "YES" : "NO",
      })),
    });
  }

  function handleExportCoaPdf() {
    if (!activeCompany) return;
    exportBrandedPdfDocument({
      title: locale === "ar" ? "شجرة ودليل الحسابات" : "Chart of Accounts",
      subtitle:
        locale === "ar"
          ? `إجمالي الحسابات المعروضة: ${filteredAccounts.length}`
          : `Total accounts listed: ${filteredAccounts.length}`,
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      tables: [
        {
          columns: [
            { key: "code", header: locale === "ar" ? "كود الحساب" : "Code", mono: true },
            { key: "name_ar", header: locale === "ar" ? "الاسم بالعربية" : "Arabic Name" },
            { key: "name_en", header: locale === "ar" ? "الاسم بالإنجليزية" : "English Name" },
            { key: "class", header: locale === "ar" ? "التصنيف" : "Class" },
            { key: "type", header: locale === "ar" ? "النوع" : "Type" },
            { key: "status", header: locale === "ar" ? "الحالة" : "Status" },
          ],
          rows: filteredAccounts.map((a) => ({
            code: a.account_code,
            name_ar: a.name_ar,
            name_en: a.name_en,
            class: `${a.account_class.toUpperCase()} (${a.normal_balance === "debit" ? "DR" : "CR"})`,
            type: a.is_postable
              ? locale === "ar"
                ? "فرعي (قابل للترحيل)"
                : "Postable"
              : locale === "ar"
                ? "رئيسي (تحكم)"
                : "Header",
            status: a.is_active
              ? locale === "ar"
                ? "نشط"
                : "Active"
              : locale === "ar"
                ? "موقوف"
                : "Inactive",
          })),
        },
      ],
    });
  }

  function handleExportJournalRegisterExcel() {
    if (!activeCompany) return;
    const flatRows: Array<Record<string, string | number>> = [];
    for (const je of filteredJournals) {
      for (const l of je.lines) {
        const acc = accountMap.get(l.account_id);
        flatRows.push({
          entry_number: je.entry_number,
          posting_date: je.posting_date,
          status: je.status,
          header_desc:
            locale === "ar"
              ? je.description_ar || je.description_en
              : je.description_en,
          account_code: acc?.account_code ?? l.account_id,
          account_name_ar: acc?.name_ar ?? "",
          account_name_en: acc?.name_en ?? "",
          line_desc: l.description ?? "",
          debit: l.base_debit,
          credit: l.base_credit,
        });
      }
    }
    exportTableToExcelXlsx({
      filename: `Journal_Register_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: locale === "ar" ? "سجل القيود" : "Journal Register",
      title: `${getLocalizedName(activeCompany, locale)} — ${locale === "ar" ? "سجل قيود اليومية" : "Journal Register"}`,
      rtl: locale === "ar",
      columns: [
        { key: "entry_number", header: locale === "ar" ? "رقم القيد" : "Entry #" },
        { key: "posting_date", header: locale === "ar" ? "تاريخ الترحيل" : "Posting Date" },
        { key: "status", header: locale === "ar" ? "الحالة" : "Status" },
        { key: "header_desc", header: locale === "ar" ? "بيان القيد" : "Journal Narration" },
        { key: "account_code", header: locale === "ar" ? "رقم الحساب" : "Account Code" },
        { key: "account_name_ar", header: "اسم الحساب (عربي)" },
        { key: "account_name_en", header: "Account Name (English)" },
        { key: "line_desc", header: locale === "ar" ? "بيان السطر" : "Line Note" },
        { key: "debit", header: locale === "ar" ? `مدين (${activeCompany.base_currency})` : `Debit (${activeCompany.base_currency})` },
        { key: "credit", header: locale === "ar" ? `دائن (${activeCompany.base_currency})` : `Credit (${activeCompany.base_currency})` },
      ],
      rows: flatRows,
    });
  }

  function handleExportJournalRegisterPdf() {
    if (!activeCompany) return;
    exportBrandedPdfDocument({
      title: locale === "ar" ? "سجل قيود اليومية" : "General Ledger Journal Register",
      subtitle:
        locale === "ar"
          ? `عدد القيود: ${filteredJournals.length}`
          : `Entries included: ${filteredJournals.length}`,
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      tables: [
        {
          columns: [
            { key: "entry", header: locale === "ar" ? "رقم القيد" : "Entry #", mono: true },
            { key: "date", header: locale === "ar" ? "التاريخ" : "Date", mono: true },
            { key: "status", header: locale === "ar" ? "الحالة" : "Status" },
            { key: "desc", header: locale === "ar" ? "البيان" : "Narration" },
            { key: "debit", header: locale === "ar" ? "إجمالي مدين" : "Total DR", align: "end", mono: true },
            { key: "credit", header: locale === "ar" ? "إجمالي دائن" : "Total CR", align: "end", mono: true },
          ],
          rows: filteredJournals.map((je) => ({
            entry: je.entry_number,
            date: je.posting_date,
            status: je.status,
            desc:
              locale === "ar"
                ? je.description_ar || je.description_en
                : je.description_en,
            debit: formatDisplayAmount(je.total_base_debit, 2),
            credit: formatDisplayAmount(je.total_base_credit, 2),
          })),
        },
      ],
    });
  }

  function handleExportTrialBalanceExcel() {
    if (!activeCompany) return;
    const tbRows = snapshot.trialBalance.rows.filter((r) => {
      if (!tbHideZero) return true;
      return (
        r.opening_debit !== "0.0000" ||
        r.opening_credit !== "0.0000" ||
        r.period_debit !== "0.0000" ||
        r.period_credit !== "0.0000" ||
        r.closing_debit !== "0.0000" ||
        r.closing_credit !== "0.0000"
      );
    });
    exportTableToExcelXlsx({
      filename: `Trial_Balance_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: locale === "ar" ? "ميزان المراجعة" : "Trial Balance",
      title: `${getLocalizedName(activeCompany, locale)} — ${locale === "ar" ? "ميزان المراجعة" : "Trial Balance"} (${activeCompany.base_currency})`,
      rtl: locale === "ar",
      columns: [
        { key: "code", header: locale === "ar" ? "رقم الحساب" : "Code" },
        { key: "name_ar", header: "اسم الحساب (عربي)" },
        { key: "name_en", header: "Account Name (English)" },
        { key: "open_dr", header: locale === "ar" ? "افتتاحي مدين" : "Opening DR" },
        { key: "open_cr", header: locale === "ar" ? "افتتاحي دائن" : "Opening CR" },
        { key: "mov_dr", header: locale === "ar" ? "حركة مدين" : "Period DR" },
        { key: "mov_cr", header: locale === "ar" ? "حركة دائن" : "Period CR" },
        { key: "close_dr", header: locale === "ar" ? "ختامي مدين" : "Closing DR" },
        { key: "close_cr", header: locale === "ar" ? "ختامي دائن" : "Closing CR" },
      ],
      rows: [
        ...tbRows.map((r) => ({
          code: r.account_code,
          name_ar: r.name_ar,
          name_en: r.name_en,
          open_dr: r.opening_debit,
          open_cr: r.opening_credit,
          mov_dr: r.period_debit,
          mov_cr: r.period_credit,
          close_dr: r.closing_debit,
          close_cr: r.closing_credit,
        })),
        {
          code: "TOTAL",
          name_ar: "الإجمالي الكلي",
          name_en: "Grand Totals",
          open_dr: snapshot.trialBalance.totals.opening_debit,
          open_cr: snapshot.trialBalance.totals.opening_credit,
          mov_dr: snapshot.trialBalance.totals.period_debit,
          mov_cr: snapshot.trialBalance.totals.period_credit,
          close_dr: snapshot.trialBalance.totals.closing_debit,
          close_cr: snapshot.trialBalance.totals.closing_credit,
        },
      ],
    });
  }

  function handleExportTrialBalancePdf() {
    if (!activeCompany) return;
    const tbRows = snapshot.trialBalance.rows.filter((r) => {
      if (!tbHideZero) return true;
      return (
        r.opening_debit !== "0.0000" ||
        r.opening_credit !== "0.0000" ||
        r.period_debit !== "0.0000" ||
        r.period_credit !== "0.0000" ||
        r.closing_debit !== "0.0000" ||
        r.closing_credit !== "0.0000"
      );
    });
    exportBrandedPdfDocument({
      title: locale === "ar" ? "ميزان المراجعة بالمجاميع والأرصدة" : "Trial Balance",
      subtitle: `${locale === "ar" ? "الحالة:" : "Status:"} ${snapshot.trialBalance.totals.isBalanced
          ? locale === "ar"
            ? "متوازن 100%"
            : "Balanced (DR = CR)"
          : "Out of Balance"
        }`,
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      tables: [
        {
          columns: [
            { key: "code", header: locale === "ar" ? "الكود" : "Code", mono: true },
            { key: "name", header: locale === "ar" ? "اسم الحساب" : "Account Name" },
            { key: "open_dr", header: locale === "ar" ? "افتتاحي مدين" : "Open DR", align: "end", mono: true },
            { key: "open_cr", header: locale === "ar" ? "افتتاحي دائن" : "Open CR", align: "end", mono: true },
            { key: "mov_dr", header: locale === "ar" ? "حركة مدين" : "Move DR", align: "end", mono: true },
            { key: "mov_cr", header: locale === "ar" ? "حركة دائن" : "Move CR", align: "end", mono: true },
            { key: "close_dr", header: locale === "ar" ? "ختامي مدين" : "Close DR", align: "end", mono: true },
            { key: "close_cr", header: locale === "ar" ? "ختامي دائن" : "Close CR", align: "end", mono: true },
          ],
          rows: tbRows.map((r) => ({
            code: r.account_code,
            name: formatBilingualAccountName(r, locale),
            open_dr: formatDisplayAmount(r.opening_debit, 2),
            open_cr: formatDisplayAmount(r.opening_credit, 2),
            mov_dr: formatDisplayAmount(r.period_debit, 2),
            mov_cr: formatDisplayAmount(r.period_credit, 2),
            close_dr: formatDisplayAmount(r.closing_debit, 2),
            close_cr: formatDisplayAmount(r.closing_credit, 2),
          })),
          footerRow: {
            code: "",
            name: locale === "ar" ? "الإجمالي الكلي" : "Grand Totals",
            open_dr: formatDisplayAmount(snapshot.trialBalance.totals.opening_debit, 2),
            open_cr: formatDisplayAmount(snapshot.trialBalance.totals.opening_credit, 2),
            mov_dr: formatDisplayAmount(snapshot.trialBalance.totals.period_debit, 2),
            mov_cr: formatDisplayAmount(snapshot.trialBalance.totals.period_credit, 2),
            close_dr: formatDisplayAmount(snapshot.trialBalance.totals.closing_debit, 2),
            close_cr: formatDisplayAmount(snapshot.trialBalance.totals.closing_credit, 2),
          },
        },
      ],
    });
  }

  function handleExportAccountStatementExcel() {
    if (!activeCompany) return;
    const acc = accountMap.get(selectedStatementAccId);
    const accLabel = acc
      ? formatBilingualAccountOption(acc, locale)
      : "Account";
    exportTableToExcelXlsx({
      filename: `Account_Statement_${acc?.account_code ?? "GL"}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: locale === "ar" ? "كشف الحساب" : "Account Statement",
      title: `${getLocalizedName(activeCompany, locale)} — ${accLabel}`,
      rtl: locale === "ar",
      columns: [
        { key: "date", header: locale === "ar" ? "التاريخ" : "Date" },
        { key: "entry", header: locale === "ar" ? "رقم القيد" : "Journal #" },
        { key: "desc", header: locale === "ar" ? "البيان" : "Description" },
        { key: "debit", header: locale === "ar" ? "مدين" : "Debit" },
        { key: "credit", header: locale === "ar" ? "دائن" : "Credit" },
        { key: "balance", header: locale === "ar" ? "الرصيد التراكمي" : "Running Balance" },
        { key: "side", header: locale === "ar" ? "الجانب" : "Side" },
      ],
      rows: activeStatementLines.map((item) => ({
        date: item.posting_date,
        entry: item.entry_number,
        desc: item.description,
        debit: item.base_debit,
        credit: item.base_credit,
        balance: item.running_balance,
        side: item.running_side,
      })),
    });
  }

  function handleExportAccountStatementPdf() {
    if (!activeCompany) return;
    const acc = accountMap.get(selectedStatementAccId);
    exportBrandedPdfDocument({
      title: locale === "ar" ? "كشف حساب تفصيلي" : "Detailed Account Statement",
      subtitle: acc ? formatBilingualAccountOption(acc, locale) : "",
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      tables: [
        {
          columns: [
            { key: "date", header: locale === "ar" ? "التاريخ" : "Date", mono: true },
            { key: "entry", header: locale === "ar" ? "رقم القيد" : "Journal #", mono: true },
            { key: "desc", header: locale === "ar" ? "البيان" : "Description" },
            { key: "debit", header: locale === "ar" ? "مدين" : "Debit", align: "end", mono: true },
            { key: "credit", header: locale === "ar" ? "دائن" : "Credit", align: "end", mono: true },
            { key: "balance", header: locale === "ar" ? "الرصيد" : "Balance", align: "end", mono: true },
          ],
          rows: activeStatementLines.map((item) => ({
            date: item.posting_date,
            entry: item.entry_number,
            desc: item.description,
            debit: formatDisplayAmount(item.base_debit, 2),
            credit: formatDisplayAmount(item.base_credit, 2),
            balance: `${formatDisplayAmount(item.running_balance, 2)} ${item.running_side}`,
          })),
        },
      ],
    });
  }

  function addJournalLine() {
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        account_id: postableAccounts[0]?.id ?? "",
        description: "",
        cost_center_id: "",
        project_id: "",
        activity_code: "",
        school_code: "",
        academic_year: "",
        contract_code: "",
        course_code: "",
        course_type: "",
        support_type: "",
        inspection_type: "",
        project_classification: "",
        product_sku: "",
        transaction_debit: "0.0000",
        transaction_credit: "0.0000",
      },
    ]);
  }

  function removeJournalLine(key: string) {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  function updateJournalLine(
    key: string,
    field: keyof DraftLineState,
    value: string
  ) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const updated = { ...l, [field]: value };
        // Enforce single-sided entry in UI: typing Debit > 0 resets Credit to 0.0000 and vice versa
        if (field === "transaction_debit" && Number(value) > 0) {
          updated.transaction_credit = "0.0000";
        } else if (field === "transaction_credit" && Number(value) > 0) {
          updated.transaction_debit = "0.0000";
        } else if (field === "cost_center_id") {
          // Reset IFMS activity & analytical dimensions when Cost Center changes
          updated.activity_code = "";
          updated.school_code = "";
          updated.academic_year = "";
          updated.contract_code = "";
          updated.course_code = "";
          updated.course_type = "";
          updated.support_type = "";
          updated.inspection_type = "";
          updated.project_classification = "";
          updated.product_sku = "";
        } else if (field === "activity_code") {
          // Reset dimension fields cleanly when switching Activity (prevents OD-01/02/05/07 leftovers)
          updated.school_code = "";
          updated.academic_year = "";
          updated.contract_code = "";
          updated.course_code = "";
          updated.course_type = "";
          updated.support_type = "";
          updated.inspection_type = "";
          updated.project_classification = "";
          updated.product_sku = "";
        }
        return updated;
      })
    );
  }

  async function handleSubmitJournal(
    initialAction: "save_draft" | "submit_for_approval" | "post_immediately"
  ) {
    if (!activeCompany) return;
    const selectedPeriod = snapshot.fiscalPeriods.find(
      (p) => p.id === jePeriodId
    );
    if (!selectedPeriod) {
      setFeedback({
        type: "error",
        message:
          locale === "ar"
            ? "يرجى اختيار الفترة المحاسبية أولاً (أو إنشاء سنة مالية من قسم الإعدادات)."
            : "Please select a fiscal period first (or create a fiscal year in Settings).",
      });
      return;
    }

    const effectiveRef = isOpeningBalanceMode
      ? "OPENING-BALANCE"
      : jeRefNumber || null;
    const effectiveDescEn = isOpeningBalanceMode
      ? `[OPENING] ${jeDescEn.trim() || jeDescAr.trim() || "Opening Balances Entry"}`
      : jeDescEn.trim() || jeDescAr.trim();
    const effectiveDescAr = isOpeningBalanceMode
      ? `[أرصدة افتتاحية] ${jeDescAr.trim() || jeDescEn.trim() || "قيد الأرصدة الافتتاحية"}`
      : jeDescAr.trim() || jeDescEn.trim() || null;

    if (effectiveDescEn.length < 2) {
      setFeedback({
        type: "error",
        message:
          locale === "ar"
            ? "يرجى إدخال بيان/شرح القيد (بالعربية أو الإنجليزية) بحرفين على الأقل."
            : "Please enter a journal narration (in Arabic or English, at least 2 characters).",
      });
      return;
    }

    // Validate IFMS Activity & Analytical Dimensions rules (F13 Rev7 / OD-01–OD-07 + Account-Class Guard)
    for (let idx = 0; idx < lines.length; idx++) {
      const l = lines[idx];
      if (!l) continue;
      const acc = snapshot.accounts.find((a) => a.id === l.account_id);
      const cc = snapshot.costCenters.find((c) => c.id === l.cost_center_id);
      const check = validateIfmsActivityDimensions({
        account_code: acc?.account_code ?? null,
        cost_center_code: cc?.code ?? null,
        activity_code: l.activity_code || null,
        school_code: l.school_code || null,
        academic_year_code: l.academic_year || null,
        contract_code: l.contract_code || null,
        course_code: l.course_code || null,
        course_type_code: l.course_type || null,
        support_type_code: l.support_type || null,
        inspection_type_code: l.inspection_type || null,
        project_classification_code: l.project_classification || null,
        product_sku: l.product_sku || null,
      });
      if (!check.valid) {
        setFeedback({
          type: "error",
          message:
            locale === "ar"
              ? `سطر #${idx + 1}: ${check.errors_ar.join(" | ")}`
              : `Line #${idx + 1}: ${check.errors_en.join(" | ")}`,
        });
        return;
      }
    }

    setFeedback(null);
    setIsSubmitting(true);
    try {

      const res = await createJournalEntryAction({
        company_id: activeCompany.id,
        branch_id: jeBranchId || null,
        fiscal_year_id: selectedPeriod.fiscal_year_id,
        fiscal_period_id: selectedPeriod.id,
        entry_date: jeEntryDate,
        posting_date: jePostingDate,
        source_module: "manual_gl",
        reference_number: effectiveRef,
        description_en: effectiveDescEn,
        description_ar: effectiveDescAr,
        transaction_currency: jeTxCurrency,
        base_currency: activeCompany.base_currency,
        exchange_rate: jeExchangeRate,
        is_adjustment: false,
        initial_action: initialAction,
        document_attachment: jeDocNumber.trim()
          ? {
            document_number: jeDocNumber.trim(),
            document_type: "journal_voucher",
            title_en: jeDocTitle.trim() || `Voucher ${jeDocNumber.trim()}`,
            title_ar: jeDocTitle.trim() || `مستند ${jeDocNumber.trim()}`,
          }
          : null,
        lines: lines.map((l) => {
          const formattedDesc = formatLineWithIfmsDimensions(l.description, {
            activityCode: l.activity_code,
            schoolCode: l.school_code,
            academicYear: l.academic_year,
            contractCode: l.contract_code,
            courseCode: l.course_code,
            courseType: l.course_type,
            supportType: l.support_type,
            inspectionType: l.inspection_type,
            projectClassification: l.project_classification,
            productSku: l.product_sku,
          });
          return {
            account_id: l.account_id,
            description: formattedDesc || null,
            cost_center_id: l.cost_center_id || null,
            project_id: l.project_id || null,
            transaction_currency: jeTxCurrency,
            exchange_rate: jeExchangeRate,
            transaction_debit: l.transaction_debit || "0.0000",
            transaction_credit: l.transaction_credit || "0.0000",
          };
        }),
      });

      showResult(res);
      if (res.success) {
        setJeDescAr("");
        setJeDescEn("");
        setJeRefNumber("");
        setJeDocNumber("");
        setJeDocTitle("");
        setLines((prev) =>
          prev.map((l) => ({
            ...l,
            description: "",
            activity_code: "",
            school_code: "",
            academic_year: "",
            contract_code: "",
            course_code: "",
            course_type: "",
            support_type: "",
            inspection_type: "",
            project_classification: "",
            product_sku: "",
            transaction_debit: "0.0000",
            transaction_credit: "0.0000",
          }))
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmReverse() {
    if (!activeCompany || !reversingEntryId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await reverseJournalEntryAction({
        company_id: activeCompany.id,
        original_entry_id: reversingEntryId,
        reversal_date: reversalDate,
        target_fiscal_period_id: reversalPeriodId,
        reversal_reason: reversalReason,
      });
      showResult(res);
      if (res.success) {
        setReversingEntryId(null);
        setReversalReason("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const filteredAccounts = React.useMemo(
    () =>
      snapshot.accounts
        .filter((a) => {
          if (coaClassFilter !== "all" && a.account_class !== coaClassFilter) {
            return false;
          }
          if (coaLevelFilter !== "all" && String(a.level) !== coaLevelFilter) {
            return false;
          }
          if (coaTypeFilter === "header" && a.is_postable) {
            return false;
          }
          if (coaTypeFilter === "postable" && !a.is_postable) {
            return false;
          }
          if (
            coaTypeFilter === "contra" &&
            !isContraAccount(a.account_class, a.normal_balance)
          ) {
            return false;
          }
          if (!coaSearch.trim()) return true;
          const q = coaSearch.toLowerCase();
          return (
            a.account_code.toLowerCase().includes(q) ||
            a.name_en.toLowerCase().includes(q) ||
            a.name_ar.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => a.account_code.localeCompare(b.account_code)),
    [
      snapshot.accounts,
      coaClassFilter,
      coaLevelFilter,
      coaTypeFilter,
      coaSearch,
    ]
  );

  const filteredJournals = snapshot.journalEntries.filter((je) => {
    if (regStatusFilter !== "all" && je.status !== regStatusFilter) {
      return false;
    }
    if (!regSearch.trim()) return true;
    const q = regSearch.toLowerCase();
    return (
      je.entry_number.toLowerCase().includes(q) ||
      (je.reference_number ?? "").toLowerCase().includes(q) ||
      je.description_en.toLowerCase().includes(q) ||
      (je.description_ar ?? "").toLowerCase().includes(q)
    );
  });

  const totalRegPages = Math.max(
    1,
    Math.ceil(filteredJournals.length / PAGE_SIZE)
  );
  const paginatedJournals = filteredJournals.slice(
    (regPage - 1) * PAGE_SIZE,
    regPage * PAGE_SIZE
  );

  const accountMap = React.useMemo(() => {
    const map = new Map<string, (typeof snapshot.accounts)[number]>();
    for (const a of snapshot.accounts) map.set(a.id, a);
    return map;
  }, [snapshot.accounts]);

  const activeStatementLines =
    snapshot.accountStatementsByAccountId[selectedStatementAccId] ?? [];

  if (!activeCompany) {
    return (
      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-5 w-5" />
            <CardTitle className="text-lg">
              {locale === "ar"
                ? "يرجى اختيار أو تأسيس شركة أولاً لتشغيل المحاسبة العامة"
                : "Select or Create a Company First to Access General Accounting"}
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            {locale === "ar"
              ? "لكل شركة مستقلة دليل حسابات وسنوات مالية ودفتر أستاذ عام معزول بالكامل."
              : "Every legal entity maintains its own isolated Chart of Accounts, Fiscal Calendar, and General Ledger."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/settings?tab=companies">
              {locale === "ar"
                ? "الانتقال لتأسيس أو اختيار شركة"
                : "Go to Company Setup"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="font-mono">
              {activeCompany.code}
            </Badge>
            <Badge variant="secondary" className="font-mono">
              Base: {activeCompany.base_currency}
            </Badge>
            <Badge
              variant={
                snapshot.trialBalance.totals.isBalanced
                  ? "success"
                  : "destructive"
              }
            >
              {snapshot.trialBalance.totals.isBalanced
                ? locale === "ar"
                  ? "ميزان المراجعة متوازن (Debit = Credit)"
                  : "Trial Balance in Equilibrium (Debit = Credit)"
                : locale === "ar"
                  ? "غير متوازن"
                  : "Out of Balance"}
            </Badge>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {locale === "ar"
              ? `المحاسبة العامة والأستاذ العام — ${getLocalizedName(activeCompany, locale)}`
              : `General Ledger & Double-Entry Accounting — ${getLocalizedName(activeCompany, locale)}`}
          </h2>
          <p className="text-xs text-muted-foreground">
            {locale === "ar"
              ? "حسابات عشرية دقيقة (Fixed-Point NUMERIC(19,4))، ترحيل ذري، منع الترحيل في الفترات المغلقة، ومعالجة التصحيحات عبر القيود العكسية."
              : "Exact fixed-point NUMERIC(19,4) arithmetic, atomic posting, period lock enforcement, and reversal-only adjustments."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageCoa && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleSeedStandardCoa}
            >
              <Sparkles className="h-4 w-4 text-primary" />
              <span>
                {locale === "ar"
                  ? `تحميل الشجرة الموحدة IFRS (${MASTER_IFRS_COA_COUNT} حساباً)`
                  : `Load Unified IFRS COA (${MASTER_IFRS_COA_COUNT} Accounts)`}
              </span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={() => setActiveTab("new-journal")}
          >
            <Plus className="h-4 w-4" />
            <span>
              {locale === "ar" ? "قيد يومية جديد" : "New Journal Entry"}
            </span>
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <AlertTitle className="text-xs font-semibold">
            {feedback.type === "success"
              ? locale === "ar"
                ? "تمت العملية المحاسبية بنجاح"
                : "Accounting Operation Completed"
              : locale === "ar"
                ? "تنبيه الرقابة المحاسبية"
                : "Accounting Control Alert"}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {feedback.message}
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="coa" className="gap-1.5 text-xs">
            <GitBranch className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `دليل الحسابات (${snapshot.accounts.length})`
                : `Chart of Accounts (${snapshot.accounts.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="new-journal" className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? "قيد يومية / أرصدة افتتاحية"
                : "New Journal / Opening Balances"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="register" className="gap-1.5 text-xs">
            <BookOpen className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `سجل القيود والاعتماد (${snapshot.journalEntries.length})`
                : `Journal Register (${snapshot.journalEntries.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="trial-balance" className="gap-1.5 text-xs">
            <Scale className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? "ميزان المراجعة والأستاذ العام"
                : "Trial Balance & GL"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="account-statement" className="gap-1.5 text-xs">
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>
              {locale === "ar" ? "كشف حساب تفصيلي" : "Account Statement"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5 text-xs">
            <History className="h-3.5 w-3.5" />
            <span>
              {locale === "ar" ? "سجل المراجعة الرقابي" : "Audit Trail"}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            TAB 1: HIERARCHICAL CHART OF ACCOUNTS
        =================================================================== */}
        <TabsContent value="coa" className="space-y-6">
          {showCoaImport && canManageCoa && (
            <CoaImportPanel
              companyId={activeCompany.id}
              onClose={() => setShowCoaImport(false)}
              onImported={(res) => showResult(res)}
            />
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Add / Edit Account Form */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {editingAccountId
                      ? locale === "ar"
                        ? "تعديل بيانات الحساب"
                        : "Edit Chart Account"
                      : locale === "ar"
                        ? "إضافة حساب جديد في الدليل"
                        : "Add Account to Chart of Accounts"}
                  </CardTitle>
                  {editingAccountId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={cancelEditAccount}
                      className="h-7 px-2 text-xs text-slate-500"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{locale === "ar" ? "إلغاء" : "Cancel"}</span>
                    </Button>
                  )}
                </div>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "يدعم الحسابات الرئيسية (التحكم) والحسابات الفرعية القابلة للترحيل."
                    : "Supports parent header accounts and postable leaf accounts."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateOrUpdateAccount}
                  className="space-y-3.5"
                >
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "الحساب الأب (اختياري)"
                        : "Parent Account (Optional)"}
                    </Label>
                    <select
                      disabled={!canManageCoa}
                      value={parentAccId}
                      onChange={(e) => setParentAccId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
                    >
                      <option value="">
                        {locale === "ar"
                          ? "-- حساب جذري (المستوى 1) --"
                          : "-- Root Account (Level 1) --"}
                      </option>
                      {snapshot.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "رقم الحساب" : "Account Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        disabled={!canManageCoa}
                        placeholder="1105"
                        value={accCode}
                        onChange={(e) => setAccCode(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "التصنيف" : "Account Class"}
                      </Label>
                      <select
                        disabled={!canManageCoa}
                        value={accClass}
                        onChange={(e) =>
                          handleAccountClassChange(
                            e.target.value as AccountClass
                          )
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="asset">
                          {locale === "ar" ? "الأصول (Asset)" : "Asset"}
                        </option>
                        <option value="liability">
                          {locale === "ar"
                            ? "الالتزامات (Liability)"
                            : "Liability"}
                        </option>
                        <option value="equity">
                          {locale === "ar"
                            ? "حقوق الملكية (Equity)"
                            : "Equity"}
                        </option>
                        <option value="revenue">
                          {locale === "ar" ? "الإيرادات (Revenue)" : "Revenue"}
                        </option>
                        <option value="cogs">
                          {locale === "ar"
                            ? "تكلفة المبيعات (COGS)"
                            : "Cost of Sales (COGS)"}
                        </option>
                        <option value="expense">
                          {locale === "ar" ? "المصروفات (Expense)" : "Expense"}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم الحساب (عربي)"
                        : "Account Name (Arabic)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManageCoa}
                      placeholder="عهدة نقدية فرعية"
                      value={accNameAr}
                      onChange={(e) => setAccNameAr(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم الحساب (English — اختياري)"
                        : "Account Name (English — Optional)"}
                    </Label>
                    <Input
                      dir="ltr"
                      disabled={!canManageCoa}
                      placeholder="Petty Cash Imprest"
                      value={accNameEn}
                      onChange={(e) => setAccNameEn(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "الطبيعة" : "Normal Balance"}
                      </Label>
                      <select
                        disabled={!canManageCoa}
                        value={accNormalBalance}
                        onChange={(e) =>
                          setAccNormalBalance(e.target.value as NormalBalance)
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="debit">
                          {locale === "ar" ? "مدين (Debit)" : "Debit"}
                        </option>
                        <option value="credit">
                          {locale === "ar" ? "دائن (Credit)" : "Credit"}
                        </option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "الدفتر الفرعي" : "Sub-Ledger"}
                      </Label>
                      <select
                        disabled={!canManageCoa}
                        value={accSubLedger}
                        onChange={(e) =>
                          setAccSubLedger(
                            e.target.value as SubLedgerControlType
                          )
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
                      >
                        <option value="none">None</option>
                        <option value="bank_cash">Bank / Cash</option>
                        <option value="accounts_receivable">
                          Accounts Receivable
                        </option>
                        <option value="accounts_payable">
                          Accounts Payable
                        </option>
                        <option value="tax_control">Tax Control</option>
                        <option value="inventory">Inventory</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={accIsPostable}
                        disabled={!canManageCoa}
                        onChange={(e) => setAccIsPostable(e.target.checked)}
                      />
                      <span>
                        {locale === "ar"
                          ? "حساب فرعي قابل للترحيل المباشر (Postable)"
                          : "Postable Leaf Account (Accepts Journal Lines)"}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={accReqCc}
                        disabled={!canManageCoa}
                        onChange={(e) => setAccReqCc(e.target.checked)}
                      />
                      <span>
                        {locale === "ar"
                          ? "يلزم تحديد مركز تكلفة عند الترحيل"
                          : "Require Cost Center on Posting"}
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={accReqProj}
                        disabled={!canManageCoa}
                        onChange={(e) => setAccReqProj(e.target.checked)}
                      />
                      <span>
                        {locale === "ar"
                          ? "يلزم تحديد مشروع عند الترحيل"
                          : "Require Project on Posting"}
                      </span>
                    </label>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageCoa || isSubmitting}
                  >
                    {editingAccountId ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>
                      {editingAccountId
                        ? locale === "ar"
                          ? "حفظ التعديلات على الحساب"
                          : "Save Account Changes"
                        : locale === "ar"
                          ? "إضافة الحساب للدليل"
                          : "Create Account"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Hierarchical Chart of Accounts Table */}
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">
                      {locale === "ar"
                        ? `شجرة الحسابات (${filteredAccounts.length})`
                        : `Hierarchical Chart of Accounts (${filteredAccounts.length})`}
                    </CardTitle>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canManageCoa && (
                      <Button
                        type="button"
                        size="sm"
                        variant={showCoaImport ? "default" : "outline"}
                        onClick={() => setShowCoaImport((v) => !v)}
                        className="h-8 text-xs gap-1.5"
                      >
                        <Upload className="h-3.5 w-3.5 text-orange-600" />
                        <span>
                          {locale === "ar"
                            ? "استيراد Excel / PDF"
                            : "Import Excel / PDF"}
                        </span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleExportCoaExcel}
                      className="h-8 text-xs gap-1.5"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{locale === "ar" ? "تصدير Excel" : "Excel"}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleExportCoaPdf}
                      className="h-8 text-xs gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5 text-slate-700" />
                      <span>{locale === "ar" ? "تصدير PDF" : "PDF"}</span>
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={coaClassFilter}
                    onChange={(e) => setCoaClassFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {locale === "ar" ? "كل التصنيفات (1–5)" : "All Classes (1–5)"}
                    </option>
                    <option value="asset">
                      {locale === "ar" ? "1 — الأصول" : "1 — Assets"}
                    </option>
                    <option value="liability">
                      {locale === "ar" ? "2 — الالتزامات" : "2 — Liabilities"}
                    </option>
                    <option value="equity">
                      {locale === "ar" ? "3 — حقوق الملكية" : "3 — Equity"}
                    </option>
                    <option value="revenue">
                      {locale === "ar" ? "4 — الإيرادات والمكاسب" : "4 — Revenues & Gains"}
                    </option>
                    <option value="cogs">
                      {locale === "ar" ? "51 — تكلفة الإيرادات (COGS)" : "51 — Cost of Revenue"}
                    </option>
                    <option value="expense">
                      {locale === "ar" ? "52–58 — المصروفات التشغيلية والأخرى" : "52–58 — Operating & Other Expenses"}
                    </option>
                  </select>

                  <select
                    value={coaLevelFilter}
                    onChange={(e) => setCoaLevelFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {locale === "ar" ? "كل المستويات (1–6)" : "All Levels (1–6)"}
                    </option>
                    <option value="1">
                      {locale === "ar" ? "المستوى 1 (الأقسام)" : "Level 1 (Classes)"}
                    </option>
                    <option value="2">
                      {locale === "ar" ? "المستوى 2 (المجموعات)" : "Level 2 (Groups)"}
                    </option>
                    <option value="3">
                      {locale === "ar" ? "المستوى 3 (الفئات)" : "Level 3 (Categories)"}
                    </option>
                    <option value="4">
                      {locale === "ar" ? "المستوى 4 (الحسابات)" : "Level 4 (Accounts)"}
                    </option>
                    <option value="5">
                      {locale === "ar" ? "المستوى 5 (التحليلي)" : "Level 5 (Analytical)"}
                    </option>
                    <option value="6">
                      {locale === "ar" ? "المستوى 6 (التفصيلي)" : "Level 6 (Detailed)"}
                    </option>
                  </select>

                  <select
                    value={coaTypeFilter}
                    onChange={(e) => setCoaTypeFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {locale === "ar" ? "كل الأنواع" : "All Account Types"}
                    </option>
                    <option value="postable">
                      {locale === "ar" ? "قابلة للترحيل فقط" : "Postable Only"}
                    </option>
                    <option value="header">
                      {locale === "ar" ? "رئيسية / تجميعية فقط" : "Headers Only"}
                    </option>
                    <option value="contra">
                      {locale === "ar" ? "حسابات مقابلة (Contra)" : "Contra Accounts"}
                    </option>
                  </select>

                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="h-4 w-4 text-muted-foreground absolute top-2.5 start-3" />
                    <Input
                      value={coaSearch}
                      onChange={(e) => setCoaSearch(e.target.value)}
                      placeholder={
                        locale === "ar" ? "بحث برقم أو اسم..." : "Search code or name..."
                      }
                      className="ps-9 text-xs"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredAccounts.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center space-y-3">
                    {snapshot.accounts.length > 0 ? (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {locale === "ar"
                            ? "لا توجد حسابات مطابقة للفلاتر أو نص البحث الحالي."
                            : "No accounts match the current search or filter criteria."}
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setCoaSearch("");
                            setCoaClassFilter("all");
                            setCoaLevelFilter("all");
                            setCoaTypeFilter("all");
                          }}
                        >
                          {locale === "ar" ? "إعادة ضبط الفلاتر" : "Reset Filters"}
                        </Button>
                      </>
                    ) : (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {locale === "ar"
                            ? `لا توجد حسابات مسجلة بعد. اضغط على الزر أدناه لتحميل الشجرة المحاسبية الموحدة IFRS (${MASTER_IFRS_COA_COUNT} حساباً عبر 6 مستويات مرنة بالعربية والإنجليزية).`
                            : `No accounts found. Click below to load the Unified Flexible IFRS Chart of Accounts (${MASTER_IFRS_COA_COUNT} bilingual accounts across 6 levels).`}
                        </p>
                        {canManageCoa && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={handleSeedStandardCoa}
                            disabled={isSubmitting}
                          >
                            <Sparkles className="h-4 w-4" />
                            <span>
                              {locale === "ar"
                                ? `تحميل الشجرة الموحدة IFRS (${MASTER_IFRS_COA_COUNT} حساباً)`
                                : `Load Unified IFRS COA (${MASTER_IFRS_COA_COUNT} Accounts)`}
                            </span>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-card border-b">
                        <tr className="text-muted-foreground">
                          <th className="py-2 px-3 text-start">
                            {locale === "ar" ? "رقم الحساب" : "Code"}
                          </th>
                          <th className="py-2 px-3 text-start">
                            اسم الحساب (عربي)
                          </th>
                          <th className="py-2 px-3 text-start" dir="ltr">
                            Account Name (English)
                          </th>
                          <th className="py-2 px-3 text-start">
                            {locale === "ar" ? "التصنيف" : "Class"}
                          </th>
                          <th className="py-2 px-3 text-start">
                            {locale === "ar" ? "النوع" : "Type"}
                          </th>
                          <th className="py-2 px-3 text-end">
                            {locale === "ar" ? "الحالة" : "Status"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {filteredAccounts.map((acc) => {
                          const isContra = isContraAccount(
                            acc.account_class,
                            acc.normal_balance
                          );
                          const subLedgerLabel = getSubLedgerLabel(
                            acc.sub_ledger_type,
                            locale
                          );
                          return (
                            <tr
                              key={acc.id}
                              className={
                                acc.level === 1
                                  ? "bg-slate-100/90 font-bold"
                                  : !acc.is_postable
                                    ? "bg-muted/40 font-semibold"
                                    : "hover:bg-muted/20"
                              }
                            >
                              <td className="py-2 px-3 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-primary font-semibold">
                                    {acc.account_code}
                                  </span>
                                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                    L{acc.level}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <div
                                  style={{
                                    paddingInlineStart: `${Math.max(0, acc.level - 1) * 14}px`,
                                  }}
                                  className="space-y-0.5"
                                >
                                  <div className="text-foreground">
                                    {acc.name_ar}
                                  </div>
                                  {(subLedgerLabel ||
                                    acc.requires_cost_center ||
                                    acc.requires_project) && (
                                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                        {subLedgerLabel && (
                                          <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 ring-1 ring-blue-200/70">
                                            {subLedgerLabel}
                                          </span>
                                        )}
                                        {acc.requires_cost_center && (
                                          <span className="inline-flex items-center rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 ring-1 ring-purple-200/70">
                                            {locale === "ar" ? "مركز تكلفة" : "Cost Center"}
                                          </span>
                                        )}
                                        {acc.requires_project && (
                                          <span className="inline-flex items-center rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 ring-1 ring-teal-200/70">
                                            {locale === "ar" ? "مشروع" : "Project"}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                </div>
                              </td>
                              <td
                                className="py-2 px-3 text-start text-slate-700"
                                dir="ltr"
                              >
                                <div
                                  style={{
                                    paddingLeft: `${Math.max(0, acc.level - 1) * 10}px`,
                                  }}
                                >
                                  {acc.name_en}
                                </div>
                              </td>
                              <td className="py-2 px-3">
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge variant="outline" className="text-[10px]">
                                    {acc.account_class.toUpperCase()} (
                                    {acc.normal_balance === "debit" ? "DR" : "CR"})
                                  </Badge>
                                  {isContra && (
                                    <Badge
                                      variant="warning"
                                      className="text-[10px]"
                                    >
                                      {locale === "ar" ? "حساب مقابل" : "Contra"}
                                    </Badge>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <Badge
                                  variant={
                                    acc.is_postable ? "secondary" : "default"
                                  }
                                  className="text-[10px]"
                                >
                                  {acc.is_postable
                                    ? locale === "ar"
                                      ? "فرعي (يرحل)"
                                      : "Postable"
                                    : locale === "ar"
                                      ? "رئيسي (تحكم)"
                                      : "Parent Header"}
                                </Badge>
                              </td>
                              <td className="py-2 px-3 text-end">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {canManageCoa && (
                                    <>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        disabled={isSubmitting}
                                        className="h-7 w-7 text-slate-500 hover:text-orange-600"
                                        title={locale === "ar" ? "تعديل الحساب" : "Edit Account"}
                                        onClick={() => startEditAccount(acc)}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        disabled={isSubmitting}
                                        className="h-7 w-7 text-slate-400 hover:text-red-600"
                                        title={locale === "ar" ? "حذف الحساب (إذا كان غير مستخدم)" : "Delete unused account"}
                                        onClick={() =>
                                          handleDeleteAccount(
                                            acc.id,
                                            formatBilingualAccountOption(acc, locale)
                                          )
                                        }
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={!canManageCoa || isSubmitting}
                                    className="h-7 px-2 text-[11px]"
                                    onClick={async () => {
                                      const res =
                                        await toggleChartOfAccountStatusAction({
                                          company_id: activeCompany.id,
                                          account_id: acc.id,
                                          is_active: !acc.is_active,
                                        });
                                      showResult(res);
                                    }}
                                  >
                                    <Badge
                                      variant={
                                        acc.is_active ? "success" : "destructive"
                                      }
                                    >
                                      {acc.is_active
                                        ? locale === "ar"
                                          ? "نشط"
                                          : "Active"
                                        : locale === "ar"
                                          ? "موقوف"
                                          : "Inactive"}
                                    </Badge>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 2: NEW JOURNAL ENTRY & OPENING BALANCES WORKSTATION
        =================================================================== */}
        <TabsContent value="new-journal" className="space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {isOpeningBalanceMode
                      ? locale === "ar"
                        ? "إثبات قيد الأرصدة الافتتاحية للسنة المالية"
                        : "Record Opening Balances Journal Entry"
                      : locale === "ar"
                        ? "محطة إدخال قيود اليومية المزدوجة (Double-Entry Workstation)"
                        : "Double-Entry Journal Entry Workstation"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "أضف عدداً غير محدود من السطور المدينة والدائنة. يتم التحقق من التوازن في العملة الأساسية وعملة المعاملة بدقة NUMERIC(19,4)."
                      : "Add unlimited debit and credit lines. Validated in both transaction and base currencies using exact NUMERIC(19,4) arithmetic."}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-muted p-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={!isOpeningBalanceMode ? "default" : "ghost"}
                    onClick={() => setIsOpeningBalanceMode(false)}
                  >
                    {locale === "ar" ? "قيد يومية عام" : "Standard Journal"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={isOpeningBalanceMode ? "default" : "ghost"}
                    onClick={() => setIsOpeningBalanceMode(true)}
                  >
                    {locale === "ar"
                      ? "قيد أرصدة افتتاحية"
                      : "Opening Balances"}
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              {openPeriods.length === 0 || postableAccounts.length < 2 ? (
                <Alert variant="warning">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle className="text-xs font-semibold">
                    {locale === "ar"
                      ? "متطلبات تسبقه قبل تسجيل القيود"
                      : "Prerequisites Required Before Recording Journals"}
                  </AlertTitle>
                  <AlertDescription className="text-xs mt-1 space-y-2">
                    <p>
                      {locale === "ar"
                        ? "لتسجيل قيد يومية، يجب توفر فترة محاسبية مفتوحة (Open Fiscal Period) وحسابين فرعيين على الأقل في دليل الحسابات."
                        : "To record a journal entry, you need at least one Open Fiscal Period and two postable accounts in the Chart of Accounts."}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {postableAccounts.length < 2 && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSeedStandardCoa}
                        >
                          {locale === "ar"
                            ? `1. تحميل الشجرة الموحدة IFRS (${MASTER_IFRS_COA_COUNT} حساباً)`
                            : `1. Load Unified IFRS COA (${MASTER_IFRS_COA_COUNT} Accounts)`}
                        </Button>
                      )}
                      {openPeriods.length === 0 && (
                        <Button asChild size="sm" variant="outline">
                          <Link href="/settings?tab=fiscal-years">
                            {locale === "ar"
                              ? "2. إنشاء سنة مالية و12 فترة مفتوحة"
                              : "2. Create Fiscal Year & 12 Open Periods"}
                          </Link>
                        </Button>
                      )}
                    </div>
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  {/* Journal Header Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border bg-muted/20 p-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الفترة المحاسبية"
                          : "Fiscal Period"}
                      </Label>
                      <select
                        value={jePeriodId}
                        onChange={(e) => {
                          const pId = e.target.value;
                          setJePeriodId(pId);
                          const p = snapshot.fiscalPeriods.find(
                            (x) => x.id === pId
                          );
                          if (p) {
                            setJeEntryDate(p.start_date);
                            setJePostingDate(p.start_date);
                          }
                        }}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      >
                        {openPeriods.map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.period_number} - {getLocalizedName(p, locale)} (
                            {p.status})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "تاريخ الترحيل (Posting Date)"
                          : "Posting Date"}
                      </Label>
                      <Input
                        type="date"
                        dir="ltr"
                        value={jePostingDate}
                        onChange={(e) => {
                          setJePostingDate(e.target.value);
                          setJeEntryDate(e.target.value);
                        }}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "عملة المعاملة (Transaction Currency)"
                          : "Transaction Currency"}
                      </Label>
                      <select
                        value={jeTxCurrency}
                        onChange={(e) => {
                          const nextCurr = e.target.value;
                          setJeTxCurrency(nextCurr);
                          if (nextCurr === activeCompany.base_currency) {
                            setJeExchangeRate("1.00000000");
                          }
                        }}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs font-mono"
                      >
                        {snapshot.currencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} - {locale === "ar" ? c.name_ar : c.name_en}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? `سعر الصرف إلى (${activeCompany.base_currency})`
                          : `Exchange Rate to (${activeCompany.base_currency})`}
                      </Label>
                      <Input
                        dir="ltr"
                        disabled={jeTxCurrency === activeCompany.base_currency}
                        value={jeExchangeRate}
                        onChange={(e) => setJeExchangeRate(e.target.value)}
                        className="font-mono"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "البيان / الشرح (عربي)"
                          : "Narration (Arabic)"}
                      </Label>
                      <Input
                        dir="rtl"
                        placeholder={
                          isOpeningBalanceMode
                            ? "إثبات الأرصدة الافتتاحية لبداية الفترة المالية"
                            : "إثبات تحصيل إيرادات خدمات استشارية"
                        }
                        value={jeDescAr}
                        onChange={(e) => setJeDescAr(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "البيان / الشرح (English — اختياري عند كتابة البيان بالعربية)"
                          : "Narration (English — optional if Arabic is provided)"}
                      </Label>
                      <Input
                        dir="ltr"
                        placeholder={
                          isOpeningBalanceMode
                            ? "Opening balance entry for fiscal year"
                            : "Record consulting services revenue"
                        }
                        value={jeDescEn}
                        onChange={(e) => setJeDescEn(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "الفرع" : "Branch"}
                      </Label>
                      <select
                        value={jeBranchId}
                        onChange={(e) => setJeBranchId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                      >
                        <option value="">
                          {locale === "ar" ? "-- عام --" : "-- General --"}
                        </option>
                        {snapshot.branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} - {getLocalizedName(b, locale)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "رقم المرجع (Reference)"
                          : "Reference Number"}
                      </Label>
                      <Input
                        dir="ltr"
                        disabled={isOpeningBalanceMode}
                        placeholder={
                          isOpeningBalanceMode ? "OPENING-BALANCE" : "REF-001"
                        }
                        value={
                          isOpeningBalanceMode ? "OPENING-BALANCE" : jeRefNumber
                        }
                        onChange={(e) => setJeRefNumber(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "رقم المستند المرفق (اختياري)"
                          : "Attachment Voucher #"}
                      </Label>
                      <Input
                        dir="ltr"
                        placeholder="DOC-2026-01"
                        value={jeDocNumber}
                        onChange={(e) => setJeDocNumber(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "عنوان المستند المرفق"
                          : "Attachment Title"}
                      </Label>
                      <Input
                        placeholder={
                          locale === "ar"
                            ? "سند قيد موقع / عقد"
                            : "Signed Voucher / Contract"
                        }
                        value={jeDocTitle}
                        onChange={(e) => setJeDocTitle(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Unlimited Dynamic Journal Lines Table */}
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-muted/60 border-b text-muted-foreground">
                          <th className="py-2.5 px-2.5 text-start w-10">#</th>
                          <th className="py-2.5 px-2.5 text-start min-w-[220px]">
                            {locale === "ar"
                              ? "الحساب الفرعي (Account)"
                              : "Postable Account"}
                          </th>
                          <th className="py-2.5 px-2.5 text-start min-w-[180px]">
                            {locale === "ar"
                              ? "بيان السطر"
                              : "Line Description"}
                          </th>
                          <th className="py-2.5 px-2.5 text-start min-w-[130px]">
                            {locale === "ar" ? "مركز التكلفة" : "Cost Center"}
                          </th>
                          <th className="py-2.5 px-2.5 text-end min-w-[130px]">
                            {locale === "ar"
                              ? `مدين (${jeTxCurrency})`
                              : `Debit (${jeTxCurrency})`}
                          </th>
                          <th className="py-2.5 px-2.5 text-end min-w-[130px]">
                            {locale === "ar"
                              ? `دائن (${jeTxCurrency})`
                              : `Credit (${jeTxCurrency})`}
                          </th>
                          <th className="py-2.5 px-2.5 text-end min-w-[120px]">
                            {locale === "ar"
                              ? `المعادل (${activeCompany.base_currency})`
                              : `Base (${activeCompany.base_currency})`}
                          </th>
                          <th className="py-2.5 px-2.5 text-center w-12"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {lines.map((line, index) => {
                          let baseEquivalent = "0.0000";
                          try {
                            const activeAmt =
                              Number(line.transaction_debit) > 0
                                ? line.transaction_debit
                                : line.transaction_credit;
                            baseEquivalent = convertTransactionToBaseAmount(
                              activeAmt || "0",
                              jeExchangeRate || "1.00000000"
                            );
                          } catch {
                            baseEquivalent = "0.0000";
                          }

                          return (
                            <tr key={line.key} className="hover:bg-muted/20">
                              <td className="py-2 px-2.5 font-mono text-muted-foreground">
                                {index + 1}
                              </td>
                              <td className="py-2 px-2.5">
                                <select
                                  value={line.account_id}
                                  onChange={(e) =>
                                    updateJournalLine(
                                      line.key,
                                      "account_id",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                >
                                  {postableAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {formatBilingualAccountOption(acc, locale)}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2.5">
                                <Input
                                  value={line.description}
                                  onChange={(e) =>
                                    updateJournalLine(
                                      line.key,
                                      "description",
                                      e.target.value
                                    )
                                  }
                                  placeholder={
                                    locale === "ar"
                                      ? "شرح السطر..."
                                      : "Line note..."
                                  }
                                  className="h-8 text-xs"
                                />
                              </td>
                              <td className="py-2 px-2.5 align-top space-y-1.5 min-w-[200px]">
                                <select
                                  value={line.cost_center_id}
                                  onChange={(e) =>
                                    updateJournalLine(
                                      line.key,
                                      "cost_center_id",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                >
                                  <option value="">
                                    {locale === "ar"
                                      ? "— مركز التكلفة —"
                                      : "— Cost Center —"}
                                  </option>
                                  {snapshot.costCenters.map((cc) => (
                                    <option key={cc.id} value={cc.id}>
                                      {cc.code} — {cc.name_ar} | {cc.name_en}
                                    </option>
                                  ))}
                                </select>
                                {(() => {
                                  const selectedCc = snapshot.costCenters.find(
                                    (c) => c.id === line.cost_center_id
                                  );
                                  const ccActivities = selectedCc
                                    ? getIfmsActivitiesForCostCenter(selectedCc.code)
                                    : [];
                                  if (!selectedCc || ccActivities.length === 0) {
                                    return null;
                                  }
                                  const selectedAct = getIfmsActivityByCode(
                                    line.activity_code
                                  );
                                  const allowsDim = (dim: string) =>
                                    selectedAct?.dimensions.some(
                                      (d) =>
                                        d.dimension === dim &&
                                        d.requirement !== "not_applicable"
                                    ) ?? false;

                                  return (
                                    <div className="space-y-1">
                                      <select
                                        value={line.activity_code}
                                        onChange={(e) =>
                                          updateJournalLine(
                                            line.key,
                                            "activity_code",
                                            e.target.value
                                          )
                                        }
                                        className="h-7 w-full rounded-md border border-orange-200 bg-orange-50/40 px-1.5 text-[11px]"
                                      >
                                        <option value="">
                                          {locale === "ar"
                                            ? "— النشاط (Activity) —"
                                            : "— Activity —"}
                                        </option>
                                        {ccActivities.map((act) => (
                                          <option key={act.code} value={act.code}>
                                            {act.code} —{" "}
                                            {locale === "ar"
                                              ? act.name_ar
                                              : act.name_en}
                                          </option>
                                        ))}
                                      </select>

                                      {selectedAct && (
                                        <div className="grid grid-cols-2 gap-1">
                                          {allowsDim("contract") && (
                                            <Input
                                              dir="ltr"
                                              value={line.contract_code}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "contract_code",
                                                  e.target.value
                                                )
                                              }
                                              placeholder="CTR-000001"
                                              className="h-6 px-1.5 text-[10px] font-mono"
                                            />
                                          )}
                                          {allowsDim("school") && (
                                            <Input
                                              dir="ltr"
                                              value={line.school_code}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "school_code",
                                                  e.target.value
                                                )
                                              }
                                              placeholder="SCH-000001"
                                              className="h-6 px-1.5 text-[10px] font-mono"
                                            />
                                          )}
                                          {allowsDim("academic_year") && (
                                            <Input
                                              dir="ltr"
                                              value={line.academic_year}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "academic_year",
                                                  e.target.value
                                                )
                                              }
                                              placeholder="AY2026-2027"
                                              className="h-6 px-1.5 text-[10px] font-mono"
                                            />
                                          )}
                                          {allowsDim("course_type") && (
                                            <select
                                              value={line.course_type}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "course_type",
                                                  e.target.value
                                                )
                                              }
                                              className="h-6 rounded border border-input bg-background px-1 text-[10px] font-mono"
                                            >
                                              <option value="">CT01/CT02</option>
                                              <option value="CT01">CT01 TOT</option>
                                              <option value="CT02">CT02 Students</option>
                                            </select>
                                          )}
                                          {allowsDim("course") && (
                                            <Input
                                              dir="ltr"
                                              value={line.course_code}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "course_code",
                                                  e.target.value
                                                )
                                              }
                                              placeholder="CRS-000001"
                                              className="h-6 px-1.5 text-[10px] font-mono"
                                            />
                                          )}
                                          {allowsDim("product_sku") && (
                                            <Input
                                              dir="ltr"
                                              value={line.product_sku}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "product_sku",
                                                  e.target.value
                                                )
                                              }
                                              placeholder="SKU-000001"
                                              className="h-6 px-1.5 text-[10px] font-mono"
                                            />
                                          )}
                                          {allowsDim("project_classification") && (
                                            <select
                                              value={line.project_classification}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "project_classification",
                                                  e.target.value
                                                )
                                              }
                                              className="h-6 rounded border border-input bg-background px-1 text-[10px] font-mono"
                                            >
                                              <option value="">RD01/RD02</option>
                                              <option value="RD01">RD01 Research</option>
                                              <option value="RD02">RD02 Dev</option>
                                            </select>
                                          )}
                                          {allowsDim("support_type") && (
                                            <select
                                              value={line.support_type}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "support_type",
                                                  e.target.value
                                                )
                                              }
                                              className="h-6 rounded border border-input bg-background px-1 text-[10px] font-mono"
                                            >
                                              <option value="">ST01–ST03</option>
                                              <option value="ST01">ST01 Internal</option>
                                              <option value="ST02">ST02 Contract</option>
                                              <option value="ST03">ST03 General</option>
                                            </select>
                                          )}
                                          {allowsDim("inspection_type") && (
                                            <select
                                              value={line.inspection_type}
                                              onChange={(e) =>
                                                updateJournalLine(
                                                  line.key,
                                                  "inspection_type",
                                                  e.target.value
                                                )
                                              }
                                              className="h-6 rounded border border-input bg-background px-1 text-[10px] font-mono"
                                            >
                                              <option value="">IN01–IN03</option>
                                              <option value="IN01">IN01 Incoming</option>
                                              <option value="IN02">IN02 Pre-Dispatch</option>
                                              <option value="IN03">IN03 Rental Return</option>
                                            </select>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                              <td className="py-2 px-2.5">
                                <Input
                                  dir="ltr"
                                  value={line.transaction_debit}
                                  onChange={(e) =>
                                    updateJournalLine(
                                      line.key,
                                      "transaction_debit",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 text-end font-mono tabular-nums text-xs"
                                />
                              </td>
                              <td className="py-2 px-2.5">
                                <Input
                                  dir="ltr"
                                  value={line.transaction_credit}
                                  onChange={(e) =>
                                    updateJournalLine(
                                      line.key,
                                      "transaction_credit",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 text-end font-mono tabular-nums text-xs"
                                />
                              </td>
                              <td className="py-2 px-2.5 text-end font-mono tabular-nums text-muted-foreground">
                                {formatDisplayAmount(baseEquivalent, 2)}
                              </td>
                              <td className="py-2 px-2.5 text-center">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={lines.length <= 2}
                                  onClick={() => removeJournalLine(line.key)}
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Sticky Double-Entry Balance Verification Bar */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={addJournalLine}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {locale === "ar"
                            ? "إضافة سطر جديد"
                            : "Add Journal Line"}
                        </span>
                      </Button>

                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <div>
                          <span className="text-muted-foreground me-1">
                            {locale === "ar" ? "إجمالي المدين:" : "Total Debit:"}
                          </span>
                          <span className="font-bold text-foreground">
                            {formatDisplayAmount(
                              balanceEval.totalBaseDebit,
                              4
                            )}{" "}
                            {activeCompany.base_currency}
                          </span>
                        </div>
                        <span>•</span>
                        <div>
                          <span className="text-muted-foreground me-1">
                            {locale === "ar"
                              ? "إجمالي الدائن:"
                              : "Total Credit:"}
                          </span>
                          <span className="font-bold text-foreground">
                            {formatDisplayAmount(
                              balanceEval.totalBaseCredit,
                              4
                            )}{" "}
                            {activeCompany.base_currency}
                          </span>
                        </div>
                        <span>•</span>
                        <div>
                          <span className="text-muted-foreground me-1">
                            {locale === "ar" ? "الفرق:" : "Diff:"}
                          </span>
                          <Badge
                            variant={
                              balanceEval.isBalanced ? "success" : "destructive"
                            }
                          >
                            {formatDisplayAmount(
                              balanceEval.baseDifference,
                              4
                            )}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          !canCreateDraft ||
                          !balanceEval.isBalanced ||
                          isSubmitting
                        }
                        onClick={() => handleSubmitJournal("save_draft")}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          {locale === "ar" ? "حفظ كمسودة" : "Save Draft"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={
                          !canCreateDraft ||
                          !balanceEval.isBalanced ||
                          isSubmitting
                        }
                        onClick={() =>
                          handleSubmitJournal("submit_for_approval")
                        }
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {locale === "ar"
                            ? "إرسال للاعتماد"
                            : "Submit for Approval"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        disabled={
                          !canPostGl || !balanceEval.isBalanced || isSubmitting
                        }
                        onClick={() => handleSubmitJournal("post_immediately")}
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>
                          {locale === "ar"
                            ? "اعتماد وترحيل فوري للأستاذ العام"
                            : "Approve & Post to General Ledger"}
                        </span>
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 3: JOURNAL REGISTER, APPROVAL & REVERSAL WORKFLOW
        =================================================================== */}
        <TabsContent value="register" className="space-y-6">
          {/* Reversal Dialog Card when reversingEntryId is active */}
          {reversingEntryId && (
            <Card className="border-primary">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-primary">
                  <RotateCcw className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "عكس قيد يومية مرحّل (Atomic Reversal Entry)"
                      : "Reverse Posted Journal Entry"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "لا يُسمح بتعديل أو حذف القيود المرحّلة. سيقوم النظام بتوليد قيد عكسي جديد مع قلب الأطراف المدينة والدائنة."
                    : "Posted entries are immutable. This creates and posts a new reversing entry with swapped debits and credits."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "فترة القيد العكسي"
                        : "Target Fiscal Period"}
                    </Label>
                    <select
                      value={reversalPeriodId}
                      onChange={(e) => setReversalPeriodId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      {openPeriods.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.period_number} - {getLocalizedName(p, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ العكس" : "Reversal Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={reversalDate}
                      onChange={(e) => setReversalDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "سبب عكس القيد (إلزامي)"
                        : "Mandatory Reversal Reason"}
                    </Label>
                    <Input
                      required
                      placeholder={
                        locale === "ar"
                          ? "تصحيح توجيه محاسبي..."
                          : "Account classification correction..."
                      }
                      value={reversalReason}
                      onChange={(e) => setReversalReason(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setReversingEntryId(null)}
                  >
                    {locale === "ar" ? "إلغاء" : "Cancel"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={isSubmitting || reversalReason.trim().length < 3}
                    onClick={handleConfirmReverse}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {locale === "ar"
                        ? "تأكيد وترحيل القيد العكسي"
                        : "Confirm & Post Reversal"}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? `سجل قيود اليومية (${filteredJournals.length})`
                      : `Journal Register (${filteredJournals.length})`}
                  </CardTitle>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={regStatusFilter}
                    onChange={(e) => {
                      setRegStatusFilter(e.target.value);
                      setRegPage(1);
                    }}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {locale === "ar" ? "كل الحالات" : "All Statuses"}
                    </option>
                    <option value="draft">
                      {locale === "ar" ? "مسودة (Draft)" : "Draft"}
                    </option>
                    <option value="pending_approval">
                      {locale === "ar"
                        ? "بانتظار الاعتماد"
                        : "Pending Approval"}
                    </option>
                    <option value="posted">
                      {locale === "ar" ? "مرحّل (Posted)" : "Posted"}
                    </option>
                    <option value="reversed">
                      {locale === "ar" ? "معكوس (Reversed)" : "Reversed"}
                    </option>
                  </select>
                  <div className="relative w-56">
                    <Search className="h-4 w-4 text-muted-foreground absolute top-2.5 start-3" />
                    <Input
                      value={regSearch}
                      onChange={(e) => {
                        setRegSearch(e.target.value);
                        setRegPage(1);
                      }}
                      placeholder={
                        locale === "ar"
                          ? "بحث برقم القيد أو البيان..."
                          : "Search journals..."
                      }
                      className="ps-9 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportJournalRegisterExcel}
                    className="h-9 text-xs gap-1.5"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Excel</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportJournalRegisterPdf}
                    className="h-9 text-xs gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-700" />
                    <span>PDF</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {paginatedJournals.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لا توجد قيود يومية مطابقة للفلتر الحالي."
                    : "No journal entries match the current filter."}
                </div>
              ) : (
                <div className="space-y-4">
                  {paginatedJournals.map((je) => {
                    const statusMeta = getJournalStatusMeta(
                      je.status,
                      locale === "ar"
                    );
                    return (
                    <div
                      key={je.id}
                      onClick={() => setSelectedEntryId(je.id)}
                      className="group cursor-pointer rounded-2xl border border-slate-200/85 bg-card p-4 space-y-3 text-xs transition-all duration-150 hover:border-orange-300/90 hover:shadow-md"
                      title={
                        locale === "ar"
                          ? "اضغط لعرض كامل تفاصيل القيد أو طباعته"
                          : "Click to inspect full journal voucher details or print PDF"
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-primary text-sm group-hover:underline">
                            {je.entry_number}
                          </span>
                          <Badge variant={statusMeta.variant}>
                            {statusMeta.label}
                          </Badge>
                          <span className="font-mono text-muted-foreground">
                            {je.posting_date}
                          </span>
                          {je.reference_number && (
                            <Badge variant="outline" className="font-mono">
                              Ref: {je.reference_number}
                            </Badge>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="font-mono font-semibold">
                            {formatDisplayAmount(je.total_base_debit, 2)}{" "}
                            {je.base_currency}
                          </span>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] gap-1 border-orange-200/80 text-orange-700 hover:bg-orange-50"
                            onClick={() => setSelectedEntryId(je.id)}
                          >
                            <Eye className="h-3 w-3" />
                            <span>
                              {locale === "ar" ? "التفاصيل" : "Details"}
                            </span>
                          </Button>

                          {je.status === "draft" && canCreateDraft && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              disabled={isSubmitting}
                              onClick={async () => {
                                const res =
                                  await submitJournalForApprovalAction(
                                    activeCompany.id,
                                    je.id
                                  );
                                showResult(res);
                              }}
                            >
                              <Send className="h-3 w-3" />
                              <span>
                                {locale === "ar"
                                  ? "إرسال للاعتماد"
                                  : "Submit"}
                              </span>
                            </Button>
                          )}

                          {(je.status === "draft" ||
                            je.status === "pending_approval") &&
                            canPostGl && (
                              <Button
                                type="button"
                                size="sm"
                                variant="default"
                                className="h-7 text-[11px]"
                                disabled={isSubmitting}
                                onClick={async () => {
                                  const res = await postJournalEntryAction(
                                    activeCompany.id,
                                    je.id
                                  );
                                  showResult(res);
                                }}
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                <span>
                                  {locale === "ar"
                                    ? "اعتماد وترحيل"
                                    : "Approve & Post"}
                                </span>
                              </Button>
                            )}

                          {je.status === "posted" && canReverseGl && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] text-destructive hover:text-destructive"
                              onClick={() => setReversingEntryId(je.id)}
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>
                                {locale === "ar" ? "عكس القيد" : "Reverse"}
                              </span>
                            </Button>
                          )}
                        </div>
                      </div>

                      <p className="text-foreground font-medium">
                        {locale === "ar"
                          ? je.description_ar || je.description_en
                          : je.description_en}
                      </p>

                      {/* Lines Breakdown */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-[11px] border-collapse">
                          <thead>
                            <tr className="text-muted-foreground bg-muted/40">
                              <th className="py-1.5 px-2 text-start">#</th>
                              <th className="py-1.5 px-2 text-start">
                                {locale === "ar" ? "الحساب" : "Account"}
                              </th>
                              <th className="py-1.5 px-2 text-start">
                                {locale === "ar" ? "البيان" : "Description"}
                              </th>
                              <th className="py-1.5 px-2 text-end">
                                {locale === "ar"
                                  ? `مدين (${je.base_currency})`
                                  : `Debit (${je.base_currency})`}
                              </th>
                              <th className="py-1.5 px-2 text-end">
                                {locale === "ar"
                                  ? `دائن (${je.base_currency})`
                                  : `Credit (${je.base_currency})`}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {je.lines.map((l) => {
                              const acc = accountMap.get(l.account_id);
                              return (
                                <tr key={l.id}>
                                  <td className="py-1.5 px-2 font-mono">
                                    {l.line_number}
                                  </td>
                                  <td className="py-1.5 px-2 font-medium">
                                    {acc ? (
                                      <div className="space-y-0.5">
                                        <div>
                                          <span className="font-mono text-primary me-1.5">
                                            {acc.account_code}
                                          </span>
                                          <span>{acc.name_ar}</span>
                                        </div>
                                        <div
                                          className="text-[11px] text-muted-foreground font-normal"
                                          dir="ltr"
                                        >
                                          {acc.name_en}
                                        </div>
                                      </div>
                                    ) : (
                                      l.account_id
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2 text-muted-foreground">
                                    {l.description || "—"}
                                  </td>
                                  <td className="py-1.5 px-2 text-end font-mono tabular-nums">
                                    {formatDisplayAmount(l.base_debit, 2)}
                                  </td>
                                  <td className="py-1.5 px-2 text-end font-mono tabular-nums">
                                    {formatDisplayAmount(l.base_credit, 2)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    );
                  })}

                  {/* Pagination Bar */}
                  <div className="flex items-center justify-between pt-2 text-xs">
                    <span className="text-muted-foreground">
                      {locale === "ar"
                        ? `صفحة ${regPage} من ${totalRegPages}`
                        : `Page ${regPage} of ${totalRegPages}`}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={regPage <= 1}
                        onClick={() => setRegPage((p) => p - 1)}
                      >
                        {locale === "ar" ? "السابق" : "Previous"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={regPage >= totalRegPages}
                        onClick={() => setRegPage((p) => p + 1)}
                      >
                        {locale === "ar" ? "التالي" : "Next"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 4: TRIAL BALANCE & GENERAL LEDGER
        =================================================================== */}
        <TabsContent value="trial-balance" className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? `ميزان المراجعة بالمجاميع والأرصدة (${activeCompany.base_currency})`
                      : `Trial Balance — Opening, Movement & Closing (${activeCompany.base_currency})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "مشتق 100% من القيود المرحّلة فعلياً في قاعدة البيانات دون أي أرقام افتراضية."
                      : "Computed 100% from real posted database journal lines using fixed-point decimal arithmetic."}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tbHideZero}
                      onChange={(e) => setTbHideZero(e.target.checked)}
                    />
                    <span>
                      {locale === "ar"
                        ? "إخفاء الحسابات الصفرية"
                        : "Hide Zero-Balance Accounts"}
                    </span>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportTrialBalanceExcel}
                    className="h-8 text-xs gap-1.5"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{locale === "ar" ? "تصدير Excel" : "Excel"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportTrialBalancePdf}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-700" />
                    <span>{locale === "ar" ? "تصدير PDF" : "PDF"}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/70 border-b text-muted-foreground">
                      <th className="py-2.5 px-3 text-start">
                        {locale === "ar" ? "الكود" : "Code"}
                      </th>
                      <th className="py-2.5 px-3 text-start">
                        {locale === "ar"
                          ? "اسم الحساب (عربي / إنجليزي)"
                          : "Account Name (AR / EN)"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "افتتاحي مدين" : "Opening DR"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "افتتاحي دائن" : "Opening CR"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "حركة مدين" : "Period DR"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "حركة دائن" : "Period CR"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "ختامي مدين" : "Closing DR"}
                      </th>
                      <th className="py-2.5 px-3 text-end">
                        {locale === "ar" ? "ختامي دائن" : "Closing CR"}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {snapshot.trialBalance.rows
                      .filter((r) => {
                        if (!tbHideZero) return true;
                        return (
                          r.opening_debit !== "0.0000" ||
                          r.opening_credit !== "0.0000" ||
                          r.period_debit !== "0.0000" ||
                          r.period_credit !== "0.0000" ||
                          r.closing_debit !== "0.0000" ||
                          r.closing_credit !== "0.0000"
                        );
                      })
                      .map((row) => (
                        <tr
                          key={row.account_id}
                          className={
                            !row.is_postable
                              ? "bg-muted/30 font-semibold"
                              : "hover:bg-muted/20"
                          }
                        >
                          <td className="py-2 px-3 font-mono text-primary">
                            {row.account_code}
                          </td>
                          <td className="py-2 px-3">
                            <div className="font-medium text-foreground">
                              {row.name_ar}
                            </div>
                            <div
                              className="text-[11px] text-muted-foreground"
                              dir="ltr"
                            >
                              {row.name_en}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.opening_debit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.opening_credit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.period_debit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.period_credit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums font-semibold">
                            {formatDisplayAmount(row.closing_debit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums font-semibold">
                            {formatDisplayAmount(row.closing_credit, 2)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 bg-primary/10 font-bold text-foreground font-mono tabular-nums">
                      <td colSpan={2} className="py-3 px-3 font-sans">
                        {locale === "ar"
                          ? "الإجمالي الكلي لميزان المراجعة"
                          : "Trial Balance Grand Totals"}
                      </td>
                      <td className="py-3 px-3 text-end">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.opening_debit,
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-end">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.opening_credit,
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-end">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.period_debit,
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-end">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.period_credit,
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-end text-primary">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.closing_debit,
                          2
                        )}
                      </td>
                      <td className="py-3 px-3 text-end text-primary">
                        {formatDisplayAmount(
                          snapshot.trialBalance.totals.closing_credit,
                          2
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 5: DETAILED ACCOUNT STATEMENT (WITH RUNNING BALANCE)
        =================================================================== */}
        <TabsContent value="account-statement" className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "كشف حساب تفصيلي بالأرصدة التراكمية (Account Statement)"
                      : "Detailed Account Statement with Running Balance"}
                  </CardTitle>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedStatementAccId}
                    onChange={(e) => setSelectedStatementAccId(e.target.value)}
                    className="h-9 min-w-[260px] rounded-md border border-input bg-background px-3 text-xs"
                  >
                    {postableAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {formatBilingualAccountOption(acc, locale)}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportAccountStatementExcel}
                    className="h-9 text-xs gap-1.5"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{locale === "ar" ? "تصدير Excel" : "Excel"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleExportAccountStatementPdf}
                    className="h-9 text-xs gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-700" />
                    <span>{locale === "ar" ? "تصدير PDF" : "PDF"}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {activeStatementLines.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لا توجد حركات مرحّلة على هذا الحساب حتى الآن."
                    : "No posted journal movements found for this account yet."}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-muted/60 border-b text-muted-foreground">
                        <th className="py-2.5 px-3 text-start">
                          {locale === "ar" ? "التاريخ" : "Date"}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {locale === "ar" ? "رقم القيد" : "Journal #"}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {locale === "ar" ? "البيان" : "Description"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {locale === "ar" ? "مدين" : "Debit"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {locale === "ar" ? "دائن" : "Credit"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {locale === "ar"
                            ? "الرصيد التراكمي"
                            : "Running Balance"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {activeStatementLines.map((item) => {
                        const linkedJe = snapshot.journalEntries.find(
                          (j) => j.entry_number === item.entry_number
                        );
                        return (
                        <tr
                          key={item.line_id}
                          onClick={() => {
                            if (linkedJe) setSelectedEntryId(linkedJe.id);
                          }}
                          className={
                            linkedJe
                              ? "group cursor-pointer hover:bg-orange-50/45 transition-colors"
                              : "hover:bg-muted/20"
                          }
                          title={
                            linkedJe
                              ? locale === "ar"
                                ? "اضغط لعرض تفاصيل قيد اليومية الكامل"
                                : "Click to view full journal entry details"
                              : undefined
                          }
                        >
                          <td className="py-2 px-3 font-mono">
                            {item.posting_date}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-primary group-hover:underline">
                            {item.entry_number}
                          </td>
                          <td className="py-2 px-3">{item.description}</td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(item.base_debit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(item.base_credit, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums font-semibold">
                            {formatDisplayAmount(item.running_balance, 2)}{" "}
                            <Badge variant="outline" className="text-[10px]">
                              {item.running_side}
                            </Badge>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 6: IMMUTABLE FINANCIAL AUDIT LOGS
        =================================================================== */}
        <TabsContent value="audit" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {locale === "ar"
                  ? `سجل المراجعة الرقابي غير القابل للتعديل (${snapshot.auditLogs.length})`
                  : `Immutable Financial Audit Trail (${snapshot.auditLogs.length})`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {snapshot.auditLogs.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لم يتم تسجيل أحداث مراجعة بعد."
                    : "No audit events recorded for this company yet."}
                </div>
              ) : (
                <div className="space-y-2">
                  {snapshot.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Badge variant="default" className="font-mono">
                          {log.action}
                        </Badge>
                        <span className="font-mono font-semibold">
                          {log.table_name}
                        </span>
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {JSON.stringify(log.new_data)}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {selectedEntryId &&
        (() => {
          const je = snapshot.journalEntries.find(
            (e) => e.id === selectedEntryId
          );
          if (!je) return null;
          const period = je.fiscal_period_id
            ? snapshot.fiscalPeriods.find((p) => p.id === je.fiscal_period_id)
            : null;
          const branch = je.branch_id
            ? snapshot.branches.find((b) => b.id === je.branch_id)
            : null;
          const detailModel: JournalEntryDetailModel = {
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
            fiscal_period_label: period
              ? getLocalizedName(period, locale)
              : null,
            branch_label: branch ? getLocalizedName(branch, locale) : null,
            posted_at: je.posted_at,
            lines: je.lines.map((l) => {
              const acc = accountMap.get(l.account_id);
              const cc = l.cost_center_id
                ? snapshot.costCenters.find((c) => c.id === l.cost_center_id)
                : null;
              const proj = l.project_id
                ? snapshot.projects.find((p) => p.id === l.project_id)
                : null;
              return {
                id: l.id,
                line_number: l.line_number,
                account_code: acc?.account_code ?? l.account_id,
                account_name_ar: acc?.name_ar ?? l.account_id,
                account_name_en: acc?.name_en ?? "",
                description: l.description,
                cost_center_label: cc
                  ? `${cc.code} - ${getLocalizedName(cc, locale)}`
                  : null,
                project_label: proj
                  ? `${proj.code} - ${getLocalizedName(proj, locale)}`
                  : null,
                transaction_currency: l.transaction_currency,
                transaction_debit: l.transaction_debit,
                transaction_credit: l.transaction_credit,
                base_debit: l.base_debit,
                base_credit: l.base_credit,
              };
            }),
          };

          return (
            <JournalEntryDetailDialog
              entry={detailModel}
              companyName={
                activeCompany
                  ? getLocalizedName(activeCompany, locale)
                  : undefined
              }
              companyCode={activeCompany?.code}
              isSubmitting={isSubmitting}
              canSubmit={canCreateDraft}
              canPost={canPostGl}
              canReverse={canReverseGl}
              onSubmitForApproval={async (id) => {
                if (!activeCompany) return;
                setIsSubmitting(true);
                try {
                  const res = await submitJournalForApprovalAction(
                    activeCompany.id,
                    id
                  );
                  showResult(res);
                } finally {
                  setIsSubmitting(false);
                }
              }}
              onApproveAndPost={async (id) => {
                if (!activeCompany) return;
                setIsSubmitting(true);
                try {
                  const res = await postJournalEntryAction(
                    activeCompany.id,
                    id
                  );
                  showResult(res);
                } finally {
                  setIsSubmitting(false);
                }
              }}
              onRequestReverse={(id) => {
                setActiveTab("register");
                setReversingEntryId(id);
              }}
              onClose={() => setSelectedEntryId(null)}
            />
          );
        })()}
    </div>
  );
}
