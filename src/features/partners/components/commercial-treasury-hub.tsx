"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  FileSpreadsheet,
  Landmark,
  Lock,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { formatBilingualAccountOption, getLocalizedName } from "@/lib/utils";
import { hasMembershipPermission } from "@/features/auth/roles";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { formatDisplayAmount } from "@/lib/accounting/decimal";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  cancelOrReverseSalesDocumentAction,
  createBankAccountAction,
  createBankStatementLineAction,
  createCustomerAction,
  createCustomerReceiptAction,
  createInternalTreasuryTransferAction,
  createPurchaseDocumentAction,
  createSalesDocumentAction,
  createSupplierAction,
  createSupplierPaymentAction,
  postPurchaseDocumentAction,
  postSalesDocumentAction,
  reconcileBankTransactionAction,
} from "@/features/partners/actions";
import type { CommercialWorkspaceSnapshot } from "@/features/partners/services/commercial-workspace-service";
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

interface CommercialTreasuryHubProps {
  authContext: ErpAuthSessionContext;
  snapshot: CommercialWorkspaceSnapshot;
  initialSection?: "ar" | "ap" | "treasury";
}

export function CommercialTreasuryHub({
  authContext,
  snapshot,
  initialSection = "ar",
}: CommercialTreasuryHubProps) {
  const { locale } = useLocale();
  const router = useRouter();
  const [section, setSection] = React.useState<"ar" | "ap" | "treasury">(
    initialSection
  );
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;

  const canManageSales = hasMembershipPermission(
    activeMembership,
    "sales.manage"
  );
  const canManagePurchases = hasMembershipPermission(
    activeMembership,
    "purchases.manage"
  );
  const canManageTreasury = hasMembershipPermission(
    activeMembership,
    "treasury.manage"
  );

  const postableAccounts = React.useMemo(
    () => snapshot.accounts.filter((a) => a.is_postable && a.is_active),
    [snapshot.accounts]
  );

  const arControlAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) =>
        a.sub_ledger_type === "accounts_receivable" ||
        a.account_class === "asset"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const apControlAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) =>
        a.sub_ledger_type === "accounts_payable" ||
        a.account_class === "liability"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const revenueAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) => a.account_class === "revenue"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const expenseOrAssetAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) =>
        a.account_class === "expense" ||
        a.account_class === "cogs" ||
        a.account_class === "asset"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const taxAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) => a.sub_ledger_type === "tax_control"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const bankGlAccounts = React.useMemo(() => {
    const filtered = postableAccounts.filter(
      (a) => a.sub_ledger_type === "bank_cash" || a.account_class === "asset"
    );
    return filtered.length > 0 ? filtered : postableAccounts;
  }, [postableAccounts]);

  const openPeriod =
    snapshot.fiscalPeriods.find((p) => p.status === "open") ??
    snapshot.fiscalPeriods[0] ??
    null;

  // --- Customer State ---
  const [custCode, setCustCode] = React.useState("");
  const [custNameAr, setCustNameAr] = React.useState("");
  const [custNameEn, setCustNameEn] = React.useState("");
  const [custTax, setCustTax] = React.useState("");
  const [custCreditLimit, setCustCreditLimit] = React.useState("50000.0000");
  const [custArAccountId, setCustArAccountId] = React.useState(
    arControlAccounts[0]?.id ?? ""
  );
  const [selectedCustStatementId, setSelectedCustStatementId] = React.useState(
    snapshot.customers[0]?.id ?? ""
  );

  // --- Sales Invoice / Credit Note State ---
  const [salesDocKind, setSalesDocKind] = React.useState<
    "sales_invoice" | "credit_note"
  >("sales_invoice");
  const [sinvCustomerId, setSinvCustomerId] = React.useState(
    snapshot.customers[0]?.id ?? ""
  );
  const [sinvDate, setSinvDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-15"
  );
  const [sinvDueDate, setSinvDueDate] = React.useState(
    openPeriod?.end_date ?? "2026-01-31"
  );
  const [sinvDescEn, setSinvDescEn] = React.useState("");
  const [sinvDescAr, setSinvDescAr] = React.useState("");
  const [sinvRevAccountId, setSinvRevAccountId] = React.useState(
    revenueAccounts[0]?.id ?? ""
  );
  const [sinvTaxAccountId, setSinvTaxAccountId] = React.useState(
    taxAccounts[0]?.id ?? ""
  );
  const [sinvQty, setSinvQty] = React.useState("1.0000");
  const [sinvUnitPrice, setSinvUnitPrice] = React.useState("1000.0000");
  const [sinvTaxRate, setSinvTaxRate] = React.useState("0.0000");

  // --- Supplier State ---
  const [suppCode, setSuppCode] = React.useState("");
  const [suppNameAr, setSuppNameAr] = React.useState("");
  const [suppNameEn, setSuppNameEn] = React.useState("");
  const [suppTax, setSuppTax] = React.useState("");
  const [suppApAccountId, setSuppApAccountId] = React.useState(
    apControlAccounts[0]?.id ?? ""
  );
  const [selectedSuppStatementId, setSelectedSuppStatementId] = React.useState(
    snapshot.suppliers[0]?.id ?? ""
  );

  // --- Purchase Invoice / Debit Note State ---
  const [purchDocKind, setPurchDocKind] = React.useState<
    "purchase_invoice" | "debit_note"
  >("purchase_invoice");
  const [pinvSupplierId, setPinvSupplierId] = React.useState(
    snapshot.suppliers[0]?.id ?? ""
  );
  const [pinvDate, setPinvDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-15"
  );
  const [pinvDueDate, setPinvDueDate] = React.useState(
    openPeriod?.end_date ?? "2026-01-31"
  );
  const [pinvDescEn, setPinvDescEn] = React.useState("");
  const [pinvDescAr, setPinvDescAr] = React.useState("");
  const [pinvExpAccountId, setPinvExpAccountId] = React.useState(
    expenseOrAssetAccounts[0]?.id ?? ""
  );
  const [pinvTaxAccountId, setPinvTaxAccountId] = React.useState(
    taxAccounts[0]?.id ?? ""
  );
  const [pinvQty, setPinvQty] = React.useState("1.0000");
  const [pinvUnitPrice, setPinvUnitPrice] = React.useState("500.0000");
  const [pinvTaxRate, setPinvTaxRate] = React.useState("0.0000");

  // --- Treasury State ---
  const [bankCode, setBankCode] = React.useState("");
  const [bankNameAr, setBankNameAr] = React.useState("");
  const [bankNameEn, setBankNameEn] = React.useState("");
  const [bankInstEn, setBankInstEn] = React.useState("Main Corporate Bank");
  const [bankIban, setBankIban] = React.useState("");
  const [bankGlId, setBankGlId] = React.useState(bankGlAccounts[0]?.id ?? "");

  const [rcvCustomerId, setRcvCustomerId] = React.useState(
    snapshot.customers[0]?.id ?? ""
  );
  const [rcvBankId, setRcvBankId] = React.useState(
    snapshot.bankAccounts[0]?.id ?? ""
  );
  const [rcvInvoiceId, setRcvInvoiceId] = React.useState("");
  const [rcvDate, setRcvDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-18"
  );
  const [rcvAmount, setRcvAmount] = React.useState("500.0000");

  const [paySupplierId, setPaySupplierId] = React.useState(
    snapshot.suppliers[0]?.id ?? ""
  );
  const [payBankId, setPayBankId] = React.useState(
    snapshot.bankAccounts[0]?.id ?? ""
  );
  const [payInvoiceId, setPayInvoiceId] = React.useState("");
  const [payDate, setPayDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-18"
  );
  const [payAmount, setPayAmount] = React.useState("250.0000");

  const [trfFromBankId, setTrfFromBankId] = React.useState(
    snapshot.bankAccounts[0]?.id ?? ""
  );
  const [trfToBankId, setTrfToBankId] = React.useState(
    snapshot.bankAccounts[1]?.id ?? snapshot.bankAccounts[0]?.id ?? ""
  );
  const [trfDate, setTrfDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-20"
  );
  const [trfAmount, setTrfAmount] = React.useState("100.0000");
  const [trfDesc, setTrfDesc] = React.useState("Petty cash replenishment");

  const [stmtBankId, setStmtBankId] = React.useState(
    snapshot.bankAccounts[0]?.id ?? ""
  );
  const [stmtDate, setStmtDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-20"
  );
  const [stmtDirection, setStmtDirection] = React.useState<
    "deposit" | "withdrawal"
  >("deposit");
  const [stmtAmount, setStmtAmount] = React.useState("100.0000");
  const [stmtDesc, setStmtDesc] = React.useState("");

  function showResult(res: {
    success: boolean;
    message_en: string;
    message_ar: string;
  }) {
    setFeedback({
      type: res.success ? "success" : "error",
      message: locale === "ar" ? res.message_ar : res.message_en,
    });
    if (res.success) router.refresh();
  }

  if (!activeCompany) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-5 w-5" />
            <CardTitle className="text-base">
              {locale === "ar"
                ? "اختر أو أنشئ شركة أولاً لتشغيل المبيعات والمشتريات والخزينة"
                : "Select or Create a Company First"}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/settings?tab=companies">
              {locale === "ar" ? "إعداد الشركة" : "Company Setup"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  function handleExportCommercialExcel() {
    if (!activeCompany) return;
    const isAr = locale === "ar";
    exportMultiSheetExcelXlsx({
      filename: `Commercial_Treasury_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "فواتير المبيعات" : "Sales Invoices",
          columns: [
            { key: "number", header: isAr ? "رقم الفاتورة" : "Invoice #" },
            { key: "date", header: isAr ? "التاريخ" : "Date" },
            { key: "due", header: isAr ? "الاستحقاق" : "Due Date" },
            { key: "status", header: isAr ? "الحالة" : "Status" },
            { key: "currency", header: isAr ? "العملة" : "Currency" },
            { key: "total_base", header: isAr ? `الإجمالي (${activeCompany.base_currency})` : `Total (${activeCompany.base_currency})` },
          ],
          rows: snapshot.salesInvoices.map((inv) => ({
            number: inv.invoice_number,
            date: inv.invoice_date,
            due: inv.due_date,
            status: inv.status,
            currency: inv.transaction_currency,
            total_base: inv.total_base,
          })),
        },
        {
          sheetName: isAr ? "فواتير المشتريات" : "Purchase Invoices",
          columns: [
            { key: "number", header: isAr ? "رقم الفاتورة" : "Bill #" },
            { key: "date", header: isAr ? "التاريخ" : "Date" },
            { key: "due", header: isAr ? "الاستحقاق" : "Due Date" },
            { key: "status", header: isAr ? "الحالة" : "Status" },
            { key: "currency", header: isAr ? "العملة" : "Currency" },
            { key: "total_base", header: isAr ? `الإجمالي (${activeCompany.base_currency})` : `Total (${activeCompany.base_currency})` },
          ],
          rows: snapshot.purchaseInvoices.map((inv) => ({
            number: inv.invoice_number,
            date: inv.invoice_date,
            due: inv.due_date,
            status: inv.status,
            currency: inv.transaction_currency,
            total_base: inv.total_base,
          })),
        },
        {
          sheetName: isAr ? "العملاء والموردون" : "Customers & Suppliers",
          columns: [
            { key: "type", header: isAr ? "النوع" : "Type" },
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "name_ar", header: isAr ? "الاسم عربي" : "Arabic Name" },
            { key: "name_en", header: isAr ? "الاسم إنجليزي" : "English Name" },
            { key: "tax", header: isAr ? "الرقم الضريبي" : "Tax ID" },
          ],
          rows: [
            ...snapshot.customers.map((c) => ({
              type: isAr ? "عميل" : "Customer",
              code: c.code,
              name_ar: c.name_ar,
              name_en: c.name_en,
              tax: c.tax_number ?? "",
            })),
            ...snapshot.suppliers.map((s) => ({
              type: isAr ? "مورد" : "Supplier",
              code: s.code,
              name_ar: s.name_ar,
              name_en: s.name_en,
              tax: s.tax_number ?? "",
            })),
          ],
        },
        {
          sheetName: isAr ? "الخزينة والبنوك" : "Bank & Cash Accounts",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "name", header: isAr ? "اسم الحساب / البنك" : "Bank / Cash Name" },
            { key: "currency", header: isAr ? "العملة" : "Currency" },
            { key: "iban", header: "IBAN / Account #" },
          ],
          rows: snapshot.bankAccounts.map((b) => ({
            code: b.code,
            name: isAr ? b.account_name_ar : b.account_name_en,
            currency: b.currency_code,
            iban: b.iban ?? b.account_number ?? "",
          })),
        },
      ],
    });
  }

  function handleExportCommercialPdf() {
    if (!activeCompany) return;
    const isAr = locale === "ar";
    exportBrandedPdfDocument({
      title: isAr
        ? "تقرير العمليات التجارية والخزينة (العملاء والموردون والبنوك)"
        : "Commercial Operations & Treasury Summary (AR / AP / Cash)",
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      summaryCards: [
        {
          label: isAr ? "العملاء" : "Customers",
          value: String(snapshot.customers.length),
        },
        {
          label: isAr ? "فواتير المبيعات" : "Sales Invoices",
          value: String(snapshot.salesInvoices.length),
        },
        {
          label: isAr ? "الموردون" : "Suppliers",
          value: String(snapshot.suppliers.length),
        },
        {
          label: isAr ? "الحسابات البنكية" : "Bank Accounts",
          value: String(snapshot.bankAccounts.length),
        },
      ],
      tables: [
        {
          sectionTitle: isAr ? "فواتير المبيعات والإشعارات الدائنة" : "Sales Invoices & Credit Notes",
          columns: [
            { key: "number", header: isAr ? "الرقم" : "Invoice #", mono: true },
            { key: "date", header: isAr ? "التاريخ" : "Date", mono: true },
            { key: "status", header: isAr ? "الحالة" : "Status" },
            { key: "total", header: isAr ? "الإجمالي" : "Total Base", align: "end", mono: true },
          ],
          rows: snapshot.salesInvoices.map((inv) => ({
            number: inv.invoice_number,
            date: inv.invoice_date,
            status: inv.status,
            total: formatDisplayAmount(inv.total_base, 2),
          })),
        },
        {
          sectionTitle: isAr ? "فواتير المشتريات والإشعارات المدينة" : "Purchase Invoices & Debit Notes",
          columns: [
            { key: "number", header: isAr ? "الرقم" : "Bill #", mono: true },
            { key: "date", header: isAr ? "التاريخ" : "Date", mono: true },
            { key: "status", header: isAr ? "الحالة" : "Status" },
            { key: "total", header: isAr ? "الإجمالي" : "Total Base", align: "end", mono: true },
          ],
          rows: snapshot.purchaseInvoices.map((inv) => ({
            number: inv.invoice_number,
            date: inv.invoice_date,
            status: inv.status,
            total: formatDisplayAmount(inv.total_base, 2),
          })),
        },
      ],
    });
  }

  return (
    <div className="space-y-6">
      {/* Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 shadow-xs">
        <span className="text-xs font-bold text-slate-800">
          {locale === "ar"
            ? "تصدير بيانات المبيعات والمشتريات والخزينة"
            : "Export AR, AP & Treasury Data"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportCommercialExcel}
            className="h-8 text-xs gap-1.5"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>{locale === "ar" ? "تصدير Excel (.xlsx)" : "Export Excel (.xlsx)"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportCommercialPdf}
            className="h-8 text-xs gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-slate-700" />
            <span>{locale === "ar" ? "تصدير PDF" : "Export PDF"}</span>
          </Button>
        </div>
      </div>

      {/* Control Account Reconciliation Status Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                {locale === "ar"
                  ? "مطابقة الأستاذ الفرعي للعملاء (AR) مع الأستاذ العام"
                  : "AR Sub-Ledger vs. GL Control Account Reconciliation"}
              </p>
              <p className="font-mono text-muted-foreground">
                AR Sub-Ledger:{" "}
                {formatDisplayAmount(
                  snapshot.arReconciliation.subLedgerBalance,
                  2
                )}{" "}
                {activeCompany.base_currency} | GL Control:{" "}
                {formatDisplayAmount(
                  snapshot.arReconciliation.glControlBalance,
                  2
                )}{" "}
                {activeCompany.base_currency}
              </p>
            </div>
            <Badge
              variant={
                snapshot.arReconciliation.isReconciled ? "success" : "warning"
              }
            >
              {snapshot.arReconciliation.isReconciled
                ? locale === "ar"
                  ? "متطابق 100%"
                  : "RECONCILED"
                : `Diff: ${formatDisplayAmount(snapshot.arReconciliation.variance, 2)}`}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                {locale === "ar"
                  ? "مطابقة الأستاذ الفرعي للموردين (AP) مع الأستاذ العام"
                  : "AP Sub-Ledger vs. GL Control Account Reconciliation"}
              </p>
              <p className="font-mono text-muted-foreground">
                AP Sub-Ledger:{" "}
                {formatDisplayAmount(
                  snapshot.apReconciliation.subLedgerBalance,
                  2
                )}{" "}
                {activeCompany.base_currency} | GL Control:{" "}
                {formatDisplayAmount(
                  snapshot.apReconciliation.glControlBalance,
                  2
                )}{" "}
                {activeCompany.base_currency}
              </p>
            </div>
            <Badge
              variant={
                snapshot.apReconciliation.isReconciled ? "success" : "warning"
              }
            >
              {snapshot.apReconciliation.isReconciled
                ? locale === "ar"
                  ? "متطابق 100%"
                  : "RECONCILED"
                : `Diff: ${formatDisplayAmount(snapshot.apReconciliation.variance, 2)}`}
            </Badge>
          </CardContent>
        </Card>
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
                ? "تمت العملية بنجاح"
                : "Success"
              : locale === "ar"
                ? "تنبيه الرقابة المالية"
                : "Financial Control Notice"}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {feedback.message}
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={section}
        onValueChange={(v) => setSection(v as "ar" | "ap" | "treasury")}
        className="space-y-6"
      >
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="ar" className="gap-1.5 text-xs">
            <Receipt className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `المبيعات والعملاء (${snapshot.salesInvoices.length})`
                : `Accounts Receivable & Sales (${snapshot.salesInvoices.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="ap" className="gap-1.5 text-xs">
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `المشتريات والموردون (${snapshot.purchaseInvoices.length})`
                : `Accounts Payable & Purchases (${snapshot.purchaseInvoices.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="treasury" className="gap-1.5 text-xs">
            <Landmark className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `الخزينة والبنوك والتسويات (${snapshot.bankAccounts.length})`
                : `Treasury, Receipts, Payments & Reconciliation (${snapshot.bankAccounts.length})`}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            SECTION 1: ACCOUNTS RECEIVABLE (CUSTOMERS, INVOICES, CREDIT NOTES, AGING)
        =================================================================== */}
        <TabsContent value="ar" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Create Customer */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <div className="flex items-center gap-2 text-primary">
                  <Users className="h-4 w-4" />
                  <CardTitle className="text-base">
                    {locale === "ar" ? "إضافة عميل جديد" : "New Customer"}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createCustomerAction({
                        company_id: activeCompany.id,
                        code: custCode,
                        name_ar: custNameAr,
                        name_en: custNameEn,
                        tax_number: custTax || null,
                        default_currency: activeCompany.base_currency,
                        receivable_account_id: custArAccountId,
                        credit_limit: custCreditLimit,
                        payment_terms_days: 30,
                      });
                      showResult(res);
                      if (res.success) {
                        setCustCode("");
                        setCustNameAr("");
                        setCustNameEn("");
                      }
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "كود العميل" : "Customer Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        disabled={!canManageSales}
                        placeholder="CUST-001"
                        value={custCode}
                        onChange={(e) => setCustCode(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "الحد الائتماني" : "Credit Limit"}
                      </Label>
                      <Input
                        dir="ltr"
                        disabled={!canManageSales}
                        value={custCreditLimit}
                        onChange={(e) => setCustCreditLimit(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم العميل (عربي)"
                        : "Customer Name (AR)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManageSales}
                      placeholder="شركة الأفق للتجارة"
                      value={custNameAr}
                      onChange={(e) => setCustNameAr(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم العميل (EN)"
                        : "Customer Name (EN)"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageSales}
                      placeholder="Horizon Trading Co"
                      value={custNameEn}
                      onChange={(e) => setCustNameEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "حساب مراقبة الذمم المدينة (AR Account)"
                        : "AR Control Account"}
                    </Label>
                    <select
                      value={custArAccountId}
                      disabled={!canManageSales}
                      onChange={(e) => setCustArAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {arControlAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageSales || isSubmitting}
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar" ? "حفظ العميل" : "Create Customer"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Create Sales Invoice or Credit Note */}
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {salesDocKind === "credit_note"
                      ? locale === "ar"
                        ? "إصدار إشعار دائن للمبيعات (Sales Credit Note)"
                        : "Issue Sales Credit Note"
                      : locale === "ar"
                        ? "إصدار فاتورة مبيعات (Sales Invoice)"
                        : "Issue Sales Invoice"}
                  </CardTitle>
                  <div className="flex gap-1 rounded-lg bg-muted p-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        salesDocKind === "sales_invoice" ? "default" : "ghost"
                      }
                      onClick={() => setSalesDocKind("sales_invoice")}
                    >
                      {locale === "ar" ? "فاتورة مبيعات" : "Sales Invoice"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        salesDocKind === "credit_note" ? "default" : "ghost"
                      }
                      onClick={() => setSalesDocKind("credit_note")}
                    >
                      {locale === "ar" ? "إشعار دائن (مرتجع)" : "Credit Note"}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "العميل" : "Customer"}
                    </Label>
                    <select
                      value={sinvCustomerId}
                      onChange={(e) => setSinvCustomerId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">
                        {locale === "ar"
                          ? "-- اختر العميل --"
                          : "-- Select Customer --"}
                      </option>
                      {snapshot.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} - {getLocalizedName(c, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ الفاتورة" : "Invoice Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={sinvDate}
                      onChange={(e) => setSinvDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ الاستحقاق" : "Due Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={sinvDueDate}
                      onChange={(e) => setSinvDueDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "بيان الخدمة / الصنف (EN)"
                        : "Item / Service Description (EN)"}
                    </Label>
                    <Input
                      dir="ltr"
                      placeholder="Advisory & Implementation Services"
                      value={sinvDescEn}
                      onChange={(e) => setSinvDescEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "بيان الخدمة / الصنف (عربي)"
                        : "Description (AR)"}
                    </Label>
                    <Input
                      dir="rtl"
                      placeholder="خدمات استشارية وتنفيذية"
                      value={sinvDescAr}
                      onChange={(e) => setSinvDescAr(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="col-span-2">
                    <Label className="text-xs">
                      {locale === "ar" ? "حساب الإيراد" : "Revenue Account"}
                    </Label>
                    <select
                      value={sinvRevAccountId}
                      onChange={(e) => setSinvRevAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {revenueAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "الكمية" : "Quantity"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={sinvQty}
                      onChange={(e) => setSinvQty(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "سعر الوحدة" : "Unit Price"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={sinvUnitPrice}
                      onChange={(e) => setSinvUnitPrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "نسبة الضريبة % (اختياري)"
                        : "Tax Rate % (Configurable)"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={sinvTaxRate}
                      onChange={(e) => setSinvTaxRate(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                {Number(sinvTaxRate) > 0 && (
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "حساب الضريبة (Tax Account)"
                        : "Tax Control Account"}
                    </Label>
                    <select
                      value={sinvTaxAccountId}
                      onChange={(e) => setSinvTaxAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {taxAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      !canManageSales ||
                      isSubmitting ||
                      !sinvCustomerId ||
                      !openPeriod
                    }
                    onClick={async () => {
                      if (!openPeriod) return;
                      setIsSubmitting(true);
                      try {
                        const res = await createSalesDocumentAction({
                          company_id: activeCompany.id,
                          doc_kind: salesDocKind,
                          fiscal_year_id: openPeriod.fiscal_year_id,
                          fiscal_period_id: openPeriod.id,
                          customer_id: sinvCustomerId,
                          invoice_date: sinvDate,
                          due_date: sinvDueDate,
                          transaction_currency: activeCompany.base_currency,
                          base_currency: activeCompany.base_currency,
                          exchange_rate: "1.00000000",
                          initial_action: "save_draft",
                          lines: [
                            {
                              description_en:
                                sinvDescEn || "Consulting Services",
                              description_ar: sinvDescAr || null,
                              account_id: sinvRevAccountId,
                              tax_account_id:
                                Number(sinvTaxRate) > 0
                                  ? sinvTaxAccountId
                                  : null,
                              quantity: sinvQty,
                              unit_price_transaction: sinvUnitPrice,
                              tax_rate: sinvTaxRate,
                            },
                          ],
                        });
                        showResult(res);
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                  >
                    {locale === "ar"
                      ? "حفظ كمسودة (لا تؤثر على الأستاذ العام)"
                      : "Save as Draft (No GL Impact)"}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !canManageSales ||
                      isSubmitting ||
                      !sinvCustomerId ||
                      !openPeriod
                    }
                    onClick={async () => {
                      if (!openPeriod) return;
                      setIsSubmitting(true);
                      try {
                        const res = await createSalesDocumentAction({
                          company_id: activeCompany.id,
                          doc_kind: salesDocKind,
                          fiscal_year_id: openPeriod.fiscal_year_id,
                          fiscal_period_id: openPeriod.id,
                          customer_id: sinvCustomerId,
                          invoice_date: sinvDate,
                          due_date: sinvDueDate,
                          transaction_currency: activeCompany.base_currency,
                          base_currency: activeCompany.base_currency,
                          exchange_rate: "1.00000000",
                          initial_action: "post_immediately",
                          lines: [
                            {
                              description_en:
                                sinvDescEn || "Consulting Services",
                              description_ar: sinvDescAr || null,
                              account_id: sinvRevAccountId,
                              tax_account_id:
                                Number(sinvTaxRate) > 0
                                  ? sinvTaxAccountId
                                  : null,
                              quantity: sinvQty,
                              unit_price_transaction: sinvUnitPrice,
                              tax_rate: sinvTaxRate,
                            },
                          ],
                        });
                        showResult(res);
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "إصدار وترحيل للأستاذ العام"
                        : "Issue & Post to General Ledger"}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sales Invoices & Credit Notes Register */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {locale === "ar"
                  ? `سجل فواتير المبيعات والإشعارات الدائنة (${snapshot.salesInvoices.length})`
                  : `Sales Invoices & Credit Notes Register (${snapshot.salesInvoices.length})`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {snapshot.salesInvoices.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لم يتم إصدار فواتير مبيعات بعد."
                    : "No sales invoices recorded yet."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-3 text-start">#</th>
                        <th className="py-2 px-3 text-start">
                          {locale === "ar" ? "التاريخ" : "Date"}
                        </th>
                        <th className="py-2 px-3 text-end">
                          {locale === "ar" ? "الإجمالي" : "Total"}
                        </th>
                        <th className="py-2 px-3 text-end">
                          {locale === "ar" ? "المحصل" : "Settled"}
                        </th>
                        <th className="py-2 px-3 text-start">
                          {locale === "ar" ? "الحالة" : "Status"}
                        </th>
                        <th className="py-2 px-3 text-end">
                          {locale === "ar" ? "إجراءات" : "Actions"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {snapshot.salesInvoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-muted/20">
                          <td className="py-2 px-3 font-mono font-semibold text-primary">
                            {inv.invoice_number}
                          </td>
                          <td className="py-2 px-3 font-mono">
                            {inv.invoice_date} (Due: {inv.due_date})
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(inv.total_base, 2)}{" "}
                            {inv.base_currency}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(inv.settled_transaction, 2)}
                          </td>
                          <td className="py-2 px-3">
                            <Badge
                              variant={
                                inv.status === "posted" ||
                                  inv.status === "settled"
                                  ? "success"
                                  : inv.status === "partially_settled"
                                    ? "warning"
                                    : inv.status === "cancelled"
                                      ? "destructive"
                                      : "secondary"
                              }
                            >
                              {inv.status.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-2 px-3 text-end space-x-1">
                            {inv.status === "draft" && canManageSales && (
                              <Button
                                size="sm"
                                variant="default"
                                className="h-7 text-[11px]"
                                onClick={async () => {
                                  const res = await postSalesDocumentAction(
                                    activeCompany.id,
                                    inv.id
                                  );
                                  showResult(res);
                                }}
                              >
                                {locale === "ar"
                                  ? "ترحيل للأستاذ"
                                  : "Post to GL"}
                              </Button>
                            )}
                            {(inv.status === "draft" ||
                              inv.status === "posted") &&
                              Number(inv.settled_transaction) === 0 &&
                              canManageSales && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-[11px] text-destructive"
                                  onClick={async () => {
                                    const res =
                                      await cancelOrReverseSalesDocumentAction(
                                        activeCompany.id,
                                        inv.id,
                                        "Cancelled by authorized user"
                                      );
                                    showResult(res);
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>
                                    {locale === "ar"
                                      ? "إلغاء / عكس"
                                      : "Cancel/Reverse"}
                                  </span>
                                </Button>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* AR Aging Schedule & Customer Statement */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "تقرير أعمار ديون العملاء (AR Aging Report)"
                    : "Accounts Receivable Aging Schedule"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-2 text-start">
                          {locale === "ar" ? "العميل" : "Customer"}
                        </th>
                        <th className="py-2 px-2 text-end">Current</th>
                        <th className="py-2 px-2 text-end">1-30d</th>
                        <th className="py-2 px-2 text-end">31-60d</th>
                        <th className="py-2 px-2 text-end">61-90d</th>
                        <th className="py-2 px-2 text-end">90+d</th>
                        <th className="py-2 px-2 text-end font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums">
                      {snapshot.arAging.rows.map((r) => (
                        <tr key={r.partner_id}>
                          <td className="py-2 px-2 font-sans font-medium">
                            {locale === "ar"
                              ? r.partner_name_ar
                              : r.partner_name_en}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.current_not_due, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_1_to_30, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_31_to_60, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_61_to_90, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_over_90, 2)}
                          </td>
                          <td className="py-2 px-2 text-end font-bold text-primary">
                            {formatDisplayAmount(r.total_outstanding_base, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "كشف حساب العميل (Customer Statement)"
                      : "Customer Account Statement"}
                  </CardTitle>
                  <select
                    value={selectedCustStatementId}
                    onChange={(e) => setSelectedCustStatementId(e.target.value)}
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    {snapshot.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {getLocalizedName(c, locale)}
                      </option>
                    ))}
                  </select>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-2 text-start">Date</th>
                        <th className="py-2 px-2 text-start">Document</th>
                        <th className="py-2 px-2 text-end">Debit</th>
                        <th className="py-2 px-2 text-end">Credit</th>
                        <th className="py-2 px-2 text-end">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums">
                      {(
                        snapshot.customerStatements[selectedCustStatementId] ??
                        []
                      ).map((line) => (
                        <tr key={line.doc_id}>
                          <td className="py-2 px-2">{line.doc_date}</td>
                          <td className="py-2 px-2 font-semibold">
                            {line.doc_number} ({line.doc_type})
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(line.debit_base, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(line.credit_base, 2)}
                          </td>
                          <td className="py-2 px-2 text-end font-bold">
                            {formatDisplayAmount(line.running_balance_base, 2)}{" "}
                            {line.running_side}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            SECTION 2: ACCOUNTS PAYABLE (SUPPLIERS, PURCHASE INVOICES, DEBIT NOTES, AGING)
        =================================================================== */}
        <TabsContent value="ap" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Create Supplier */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar" ? "إضافة مورد جديد" : "New Supplier"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createSupplierAction({
                        company_id: activeCompany.id,
                        code: suppCode,
                        name_ar: suppNameAr,
                        name_en: suppNameEn,
                        tax_number: suppTax || null,
                        default_currency: activeCompany.base_currency,
                        payable_account_id: suppApAccountId,
                        payment_terms_days: 30,
                      });
                      showResult(res);
                      if (res.success) {
                        setSuppCode("");
                        setSuppNameAr("");
                        setSuppNameEn("");
                      }
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "كود المورد" : "Supplier Code"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManagePurchases}
                      placeholder="SUPP-001"
                      value={suppCode}
                      onChange={(e) => setSuppCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم المورد (عربي)"
                        : "Supplier Name (AR)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManagePurchases}
                      placeholder="شركة الإمداد الصناعي"
                      value={suppNameAr}
                      onChange={(e) => setSuppNameAr(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم المورد (EN)"
                        : "Supplier Name (EN)"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManagePurchases}
                      placeholder="Industrial Supply Co"
                      value={suppNameEn}
                      onChange={(e) => setSuppNameEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "حساب مراقبة الموردين (AP Account)"
                        : "AP Control Account"}
                    </Label>
                    <select
                      value={suppApAccountId}
                      disabled={!canManagePurchases}
                      onChange={(e) => setSuppApAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {apControlAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManagePurchases || isSubmitting}
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar" ? "حفظ المورد" : "Create Supplier"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Create Purchase Invoice / Debit Note */}
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {purchDocKind === "debit_note"
                      ? locale === "ar"
                        ? "إصدار إشعار مدين لمورد (Purchase Debit Note)"
                        : "Issue Purchase Debit Note"
                      : locale === "ar"
                        ? "تسجيل فاتورة مشتريات (Purchase Invoice)"
                        : "Record Purchase Invoice"}
                  </CardTitle>
                  <div className="flex gap-1 rounded-lg bg-muted p-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        purchDocKind === "purchase_invoice"
                          ? "default"
                          : "ghost"
                      }
                      onClick={() => setPurchDocKind("purchase_invoice")}
                    >
                      {locale === "ar" ? "فاتورة مشتريات" : "Purchase Invoice"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        purchDocKind === "debit_note" ? "default" : "ghost"
                      }
                      onClick={() => setPurchDocKind("debit_note")}
                    >
                      {locale === "ar" ? "إشعار مدين (مرتجع)" : "Debit Note"}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "المورد" : "Supplier"}
                    </Label>
                    <select
                      value={pinvSupplierId}
                      onChange={(e) => setPinvSupplierId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">
                        {locale === "ar"
                          ? "-- اختر المورد --"
                          : "-- Select Supplier --"}
                      </option>
                      {snapshot.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} - {getLocalizedName(s, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ الفاتورة" : "Bill Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={pinvDate}
                      onChange={(e) => setPinvDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ الاستحقاق" : "Due Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={pinvDueDate}
                      onChange={(e) => setPinvDueDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "البيان (EN)" : "Description (EN)"}
                    </Label>
                    <Input
                      dir="ltr"
                      placeholder="Equipment & Office Supplies"
                      value={pinvDescEn}
                      onChange={(e) => setPinvDescEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "البيان (عربي)" : "Description (AR)"}
                    </Label>
                    <Input
                      dir="rtl"
                      placeholder="توريدات ومستلزمات تشغيل"
                      value={pinvDescAr}
                      onChange={(e) => setPinvDescAr(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="col-span-2">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "حساب المصروف / الأصل"
                        : "Expense / Asset Account"}
                    </Label>
                    <select
                      value={pinvExpAccountId}
                      onChange={(e) => setPinvExpAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {expenseOrAssetAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "الكمية" : "Qty"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={pinvQty}
                      onChange={(e) => setPinvQty(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "سعر الوحدة" : "Unit Cost"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={pinvUnitPrice}
                      onChange={(e) => setPinvUnitPrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "الضريبة %" : "Tax Rate %"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={pinvTaxRate}
                      onChange={(e) => setPinvTaxRate(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !canManagePurchases ||
                      isSubmitting ||
                      !pinvSupplierId ||
                      !openPeriod
                    }
                    onClick={async () => {
                      if (!openPeriod) return;
                      setIsSubmitting(true);
                      try {
                        const res = await createPurchaseDocumentAction({
                          company_id: activeCompany.id,
                          doc_kind: purchDocKind,
                          fiscal_year_id: openPeriod.fiscal_year_id,
                          fiscal_period_id: openPeriod.id,
                          supplier_id: pinvSupplierId,
                          invoice_date: pinvDate,
                          due_date: pinvDueDate,
                          transaction_currency: activeCompany.base_currency,
                          base_currency: activeCompany.base_currency,
                          exchange_rate: "1.00000000",
                          initial_action: "post_immediately",
                          lines: [
                            {
                              description_en:
                                pinvDescEn || "Operational Supplies",
                              description_ar: pinvDescAr || null,
                              account_id: pinvExpAccountId,
                              tax_account_id:
                                Number(pinvTaxRate) > 0
                                  ? pinvTaxAccountId
                                  : null,
                              quantity: pinvQty,
                              unit_price_transaction: pinvUnitPrice,
                              tax_rate: pinvTaxRate,
                            },
                          ],
                        });
                        showResult(res);
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "تسجيل وترحيل للأستاذ العام"
                        : "Record & Post to General Ledger"}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* AP Aging & Supplier Statement */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "تقرير أعمار ديون الموردين (Payables Aging)"
                    : "Accounts Payable Aging Schedule"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-2 text-start">
                          {locale === "ar" ? "المورد" : "Supplier"}
                        </th>
                        <th className="py-2 px-2 text-end">Current</th>
                        <th className="py-2 px-2 text-end">1-30d</th>
                        <th className="py-2 px-2 text-end">31-60d</th>
                        <th className="py-2 px-2 text-end">61-90d</th>
                        <th className="py-2 px-2 text-end">90+d</th>
                        <th className="py-2 px-2 text-end font-bold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums">
                      {snapshot.apAging.rows.map((r) => (
                        <tr key={r.partner_id}>
                          <td className="py-2 px-2 font-sans font-medium">
                            {locale === "ar"
                              ? r.partner_name_ar
                              : r.partner_name_en}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.current_not_due, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_1_to_30, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_31_to_60, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_61_to_90, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(r.days_over_90, 2)}
                          </td>
                          <td className="py-2 px-2 text-end font-bold text-primary">
                            {formatDisplayAmount(r.total_outstanding_base, 2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "كشف حساب المورد (Supplier Statement)"
                      : "Supplier Account Statement"}
                  </CardTitle>
                  <select
                    value={selectedSuppStatementId}
                    onChange={(e) => setSelectedSuppStatementId(e.target.value)}
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    {snapshot.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} - {getLocalizedName(s, locale)}
                      </option>
                    ))}
                  </select>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-2 text-start">Date</th>
                        <th className="py-2 px-2 text-start">Document</th>
                        <th className="py-2 px-2 text-end">Debit</th>
                        <th className="py-2 px-2 text-end">Credit</th>
                        <th className="py-2 px-2 text-end">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums">
                      {(
                        snapshot.supplierStatements[selectedSuppStatementId] ??
                        []
                      ).map((line) => (
                        <tr key={line.doc_id}>
                          <td className="py-2 px-2">{line.doc_date}</td>
                          <td className="py-2 px-2 font-semibold">
                            {line.doc_number} ({line.doc_type})
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(line.debit_base, 2)}
                          </td>
                          <td className="py-2 px-2 text-end">
                            {formatDisplayAmount(line.credit_base, 2)}
                          </td>
                          <td className="py-2 px-2 text-end font-bold">
                            {formatDisplayAmount(line.running_balance_base, 2)}{" "}
                            {line.running_side}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            SECTION 3: TREASURY (BANKS, RECEIPTS, PAYMENTS, INTERNAL TRANSFERS, RECONCILIATION)
        =================================================================== */}
        <TabsContent value="treasury" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* 1. Create Bank or Cash Account */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "إضافة حساب بنكي أو خزينة نقدية"
                    : "Add Bank or Cash Account"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createBankAccountAction({
                        company_id: activeCompany.id,
                        code: bankCode,
                        account_name_ar: bankNameAr,
                        account_name_en: bankNameEn,
                        bank_name_en: bankInstEn,
                        iban: bankIban || null,
                        currency_code: activeCompany.base_currency,
                        gl_account_id: bankGlId,
                      });
                      showResult(res);
                      if (res.success) {
                        setBankCode("");
                        setBankNameAr("");
                        setBankNameEn("");
                        setBankIban("");
                      }
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "كود الحساب" : "Code"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageTreasury}
                      placeholder="BNK-MAIN / CASH-01"
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم الحساب / الخزينة (عربي)"
                        : "Account Name (AR)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManageTreasury}
                      placeholder="البنك الرئيسي - جاري"
                      value={bankNameAr}
                      onChange={(e) => setBankNameAr(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم الحساب / الخزينة (EN)"
                        : "Account Name (EN)"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageTreasury}
                      placeholder="Main Corporate Checking"
                      value={bankNameEn}
                      onChange={(e) => setBankNameEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "حساب الأستاذ العام المرتبط"
                        : "Linked GL Account"}
                    </Label>
                    <select
                      value={bankGlId}
                      disabled={!canManageTreasury}
                      onChange={(e) => setBankGlId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {bankGlAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageTreasury || isSubmitting}
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar" ? "إضافة الحساب" : "Create Account"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* 2. Customer Receipt Voucher (Full & Partial Settlement) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "سند قبض من عميل (تحصيل كلي / جزئي)"
                    : "Customer Payment Receipt (Full / Partial)"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!openPeriod) return;
                    setIsSubmitting(true);
                    try {
                      const res = await createCustomerReceiptAction({
                        company_id: activeCompany.id,
                        fiscal_year_id: openPeriod.fiscal_year_id,
                        fiscal_period_id: openPeriod.id,
                        customer_id: rcvCustomerId,
                        bank_account_id: rcvBankId,
                        sales_invoice_id: rcvInvoiceId || null,
                        receipt_date: rcvDate,
                        payment_method: "bank_transfer",
                        transaction_currency: activeCompany.base_currency,
                        base_currency: activeCompany.base_currency,
                        exchange_rate: "1.00000000",
                        amount_transaction: rcvAmount,
                      });
                      showResult(res);
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "العميل" : "Customer"}
                    </Label>
                    <select
                      value={rcvCustomerId}
                      onChange={(e) => setRcvCustomerId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">--</option>
                      {snapshot.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} - {getLocalizedName(c, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "الإيداع في حساب البنك / الخزينة"
                        : "Deposit into Bank/Cash"}
                    </Label>
                    <select
                      value={rcvBankId}
                      onChange={(e) => setRcvBankId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">--</option>
                      {snapshot.bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} - {b.account_name_ar}{b.account_name_en && b.account_name_en !== b.account_name_ar ? ` — ${b.account_name_en}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "تسوية فاتورة محددة (اختياري)"
                        : "Settle Invoice (Optional)"}
                    </Label>
                    <select
                      value={rcvInvoiceId}
                      onChange={(e) => setRcvInvoiceId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">
                        {locale === "ar"
                          ? "-- دفعة على الحساب --"
                          : "-- On Account --"}
                      </option>
                      {snapshot.salesInvoices
                        .filter(
                          (inv) =>
                            inv.customer_id === rcvCustomerId &&
                            (inv.status === "posted" ||
                              inv.status === "partially_settled")
                        )
                        .map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoice_number} (Total: {inv.total_transaction}{" "}
                            / Settled: {inv.settled_transaction})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "التاريخ" : "Receipt Date"}
                      </Label>
                      <Input
                        type="date"
                        dir="ltr"
                        value={rcvDate}
                        onChange={(e) => setRcvDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "المبلغ المحصل" : "Amount"}
                      </Label>
                      <Input
                        dir="ltr"
                        value={rcvAmount}
                        onChange={(e) => setRcvAmount(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      !canManageTreasury ||
                      isSubmitting ||
                      !rcvCustomerId ||
                      !rcvBankId
                    }
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "إصدار وترحيل سند القبض"
                        : "Post Customer Receipt"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* 3. Supplier Payment Voucher & Internal Transfer */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "سند صرف لمورد / تحويل داخلي"
                    : "Supplier Payment & Internal Transfer"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!openPeriod) return;
                    setIsSubmitting(true);
                    try {
                      const res = await createSupplierPaymentAction({
                        company_id: activeCompany.id,
                        fiscal_year_id: openPeriod.fiscal_year_id,
                        fiscal_period_id: openPeriod.id,
                        supplier_id: paySupplierId,
                        bank_account_id: payBankId,
                        purchase_invoice_id: payInvoiceId || null,
                        payment_date: payDate,
                        payment_method: "bank_transfer",
                        transaction_currency: activeCompany.base_currency,
                        base_currency: activeCompany.base_currency,
                        exchange_rate: "1.00000000",
                        amount_transaction: payAmount,
                      });
                      showResult(res);
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-2.5 border-b pb-4"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "المورد" : "Supplier"}
                      </Label>
                      <select
                        value={paySupplierId}
                        onChange={(e) => setPaySupplierId(e.target.value)}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">--</option>
                        {snapshot.suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} - {getLocalizedName(s, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "من حساب البنك" : "From Bank"}
                      </Label>
                      <select
                        value={payBankId}
                        onChange={(e) => setPayBankId(e.target.value)}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">--</option>
                        {snapshot.bankAccounts.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} - {b.account_name_ar}{b.account_name_en && b.account_name_en !== b.account_name_ar ? ` — ${b.account_name_en}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="date"
                      dir="ltr"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Input
                      dir="ltr"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={
                      !canManageTreasury ||
                      isSubmitting ||
                      !paySupplierId ||
                      !payBankId
                    }
                  >
                    {locale === "ar"
                      ? "إصدار وترحيل سند صرف للمورد"
                      : "Post Supplier Payment"}
                  </Button>
                </form>

                {/* Internal Transfer Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!openPeriod) return;
                    setIsSubmitting(true);
                    try {
                      const res = await createInternalTreasuryTransferAction({
                        company_id: activeCompany.id,
                        fiscal_year_id: openPeriod.fiscal_year_id,
                        fiscal_period_id: openPeriod.id,
                        from_bank_account_id: trfFromBankId,
                        to_bank_account_id: trfToBankId,
                        transfer_date: trfDate,
                        amount_base: trfAmount,
                        description: trfDesc,
                      });
                      showResult(res);
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-2"
                >
                  <p className="text-xs font-semibold flex items-center gap-1.5">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {locale === "ar"
                        ? "تحويل داخلي بين الخزائن والبنوك"
                        : "Internal Bank/Cash Transfer"}
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={trfFromBankId}
                      onChange={(e) => setTrfFromBankId(e.target.value)}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">From</option>
                      {snapshot.bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code}
                        </option>
                      ))}
                    </select>
                    <select
                      value={trfToBankId}
                      onChange={(e) => setTrfToBankId(e.target.value)}
                      className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">To</option>
                      {snapshot.bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      dir="ltr"
                      value={trfAmount}
                      onChange={(e) => setTrfAmount(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={!canManageTreasury || isSubmitting}
                    >
                      {locale === "ar" ? "تحويل" : "Transfer"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Bank Statement & Reconciliation Workstation */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "كشف البنك والتسوية البنكية (Bank Reconciliation Workstation)"
                      : "Bank Statement & Reconciliation Workstation"}
                  </CardTitle>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!stmtBankId) return;
                    setIsSubmitting(true);
                    try {
                      const res = await createBankStatementLineAction({
                        company_id: activeCompany.id,
                        bank_account_id: stmtBankId,
                        transaction_date: stmtDate,
                        description: stmtDesc || "Statement Line",
                        direction: stmtDirection,
                        amount_base: stmtAmount,
                        currency_code: activeCompany.base_currency,
                      });
                      showResult(res);
                      if (res.success) setStmtDesc("");
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <select
                    value={stmtBankId}
                    onChange={(e) => setStmtBankId(e.target.value)}
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    {snapshot.bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} - {b.account_name_ar}{b.account_name_en && b.account_name_en !== b.account_name_ar ? ` — ${b.account_name_en}` : ""}
                      </option>
                    ))}
                  </select>
                  <select
                    value={stmtDirection}
                    onChange={(e) =>
                      setStmtDirection(
                        e.target.value as "deposit" | "withdrawal"
                      )
                    }
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="deposit">
                      {locale === "ar" ? "إيداع" : "Deposit"}
                    </option>
                    <option value="withdrawal">
                      {locale === "ar" ? "سحب" : "Withdrawal"}
                    </option>
                  </select>
                  <Input
                    dir="ltr"
                    value={stmtAmount}
                    onChange={(e) => setStmtAmount(e.target.value)}
                    className="h-8 w-28 font-mono text-xs"
                  />
                  <Input
                    placeholder={
                      locale === "ar" ? "بيان الكشف..." : "Statement desc..."
                    }
                    value={stmtDesc}
                    onChange={(e) => setStmtDesc(e.target.value)}
                    className="h-8 w-40 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={!canManageTreasury || isSubmitting}
                  >
                    + {locale === "ar" ? "سطر كشف" : "Add Line"}
                  </Button>
                </form>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Reconciliation Summary per Bank Account */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {snapshot.bankAccounts.map((b) => {
                  const rec = snapshot.bankReconciliations[b.id];
                  if (!rec) return null;
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">
                          {b.code} — {b.account_name_ar}{b.account_name_en && b.account_name_en !== b.account_name_ar ? ` — ${b.account_name_en}` : ""}
                        </span>
                        <Badge
                          variant={rec.isReconciled ? "success" : "warning"}
                        >
                          {rec.isReconciled
                            ? locale === "ar"
                              ? "مسوّى بالكامل"
                              : "RECONCILED"
                            : locale === "ar"
                              ? "يوجد بنود غير مسواة"
                              : "UNRECONCILED ITEMS"}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted-foreground">
                        <span>
                          GL Book:{" "}
                          {formatDisplayAmount(rec.glBookBalanceBase, 2)}
                        </span>
                        <span>•</span>
                        <span>
                          Reconciled Statement:{" "}
                          {formatDisplayAmount(
                            rec.reconciledStatementBalanceBase,
                            2
                          )}
                        </span>
                        <span>•</span>
                        <span>
                          Variance:{" "}
                          {formatDisplayAmount(rec.reconciledVarianceBase, 2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bank Transactions List */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/50 text-muted-foreground">
                      <th className="py-2 px-3 text-start">Date</th>
                      <th className="py-2 px-3 text-start">Description</th>
                      <th className="py-2 px-3 text-end">Deposit (+)</th>
                      <th className="py-2 px-3 text-end">Withdrawal (-)</th>
                      <th className="py-2 px-3 text-end">Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono tabular-nums">
                    {snapshot.bankTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-3">{tx.transaction_date}</td>
                        <td className="py-2 px-3 font-sans">
                          {tx.description}
                        </td>
                        <td className="py-2 px-3 text-end">
                          {formatDisplayAmount(tx.debit_amount_base, 2)}
                        </td>
                        <td className="py-2 px-3 text-end">
                          {formatDisplayAmount(tx.credit_amount_base, 2)}
                        </td>
                        <td className="py-2 px-3 text-end">
                          {tx.is_reconciled ? (
                            <Badge variant="success">
                              {locale === "ar" ? "تمت المطابقة" : "Reconciled"}
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] font-sans"
                              disabled={!canManageTreasury || isSubmitting}
                              onClick={async () => {
                                const res =
                                  await reconcileBankTransactionAction(
                                    activeCompany.id,
                                    tx.id,
                                    null
                                  );
                                showResult(res);
                              }}
                            >
                              {locale === "ar"
                                ? "مطابقة وتسوية"
                                : "Reconcile Now"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
