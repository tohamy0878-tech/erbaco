"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderKanban,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  PieChart,
  Play,
  Plus,
  Printer,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { formatBilingualAccountOption, getLocalizedName } from "@/lib/utils";
import { hasMembershipPermission } from "@/features/auth/roles";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { formatDisplayAmount } from "@/lib/accounting/decimal";
import { computeCostObjectProfitability } from "@/lib/accounting/cost-accounting";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  createAllocationRuleAction,
  createBudgetWithLineAction,
  createCostCenterAction,
  createProjectAction,
  executeAndPostCostAllocationAction,
  seedIfmsApprovedCostCentersAction,
} from "@/features/cost-centers/actions";
import {
  IFMS_APPROVED_ACTIVITIES,
  IFMS_APPROVED_COST_CENTERS,
  IFMS_APPROVED_COST_CENTER_CODES,
  getIfmsCostCenterByCode,
} from "@/lib/accounting/ifms-cost-dimensions";
import {
  IfmsDimensionsPanel,
  exportIfmsDimensionsWorkbook,
} from "@/features/cost-centers/components/ifms-dimensions-panel";
import {
  IFMS_BUDGET_ACTIVATION_CONDITIONS,
  IFMS_BUDGET_MODULE_SETTINGS,
} from "@/lib/accounting/ifms-readiness-governance";
import type { CostAccountingWorkspaceSnapshot } from "@/features/cost-centers/services/cost-accounting-service";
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
import type { ProjectKind } from "@/types/erp";

interface CostAccountingHubProps {
  authContext: ErpAuthSessionContext;
  snapshot: CostAccountingWorkspaceSnapshot;
}

export function CostAccountingHub({
  authContext,
  snapshot,
}: CostAccountingHubProps) {
  const { locale } = useLocale();
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState("centers-depts");
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isSyncingIfms, setIsSyncingIfms] = React.useState(false);

  const syncedIfmsCenterCodes = React.useMemo(
    () =>
      new Set(
        snapshot.costCenters
          .map((c) => c.code.trim())
          .filter((code) => IFMS_APPROVED_COST_CENTER_CODES.has(code))
      ),
    [snapshot.costCenters]
  );

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;
  const canManageCost = hasMembershipPermission(
    activeMembership,
    "cost_accounting.manage"
  );

  const openPeriod =
    snapshot.fiscalPeriods.find((p) => p.status === "open") ??
    snapshot.fiscalPeriods[0] ??
    null;

  const expenseAccounts = React.useMemo(() => {
    const filtered = snapshot.accounts.filter(
      (a) =>
        a.is_postable &&
        a.is_active &&
        (a.account_class === "expense" || a.account_class === "cogs")
    );
    return filtered.length > 0
      ? filtered
      : snapshot.accounts.filter((a) => a.is_postable && a.is_active);
  }, [snapshot.accounts]);

  // --- Cost Center Form State ---
  const [ccCode, setCcCode] = React.useState("");
  const [ccNameAr, setCcNameAr] = React.useState("");
  const [ccNameEn, setCcNameEn] = React.useState("");
  const [ccDeptId, setCcDeptId] = React.useState("");
  const [ccParentId, setCcParentId] = React.useState("");

  // --- Project / Job / Event / Educational / Mfg Form State ---
  const [projCode, setProjCode] = React.useState("");
  const [projKind, setProjKind] = React.useState<ProjectKind>("project");
  const [projNameAr, setProjNameAr] = React.useState("");
  const [projNameEn, setProjNameEn] = React.useState("");
  const [projCcId, setProjCcId] = React.useState(
    snapshot.costCenters[0]?.id ?? ""
  );
  const [projContractVal, setProjContractVal] = React.useState("100000.0000");
  const [projBudgetCost, setProjBudgetCost] = React.useState("75000.0000");
  const [projStartDate, setProjStartDate] = React.useState(
    openPeriod?.start_date ?? "2026-01-01"
  );

  // --- Unit Cost & Break-Even Analysis Simulator State ---
  const [simRevenue, setSimRevenue] = React.useState("120000.0000");
  const [simDirectMat, setSimDirectMat] = React.useState("30000.0000");
  const [simDirectLab, setSimDirectLab] = React.useState("25000.0000");
  const [simDirectOther, setSimDirectOther] = React.useState("5000.0000");
  const [simIndirectFixed, setSimIndirectFixed] = React.useState("24000.0000");
  const [simUnits, setSimUnits] = React.useState("400.0000");

  const simMetrics = React.useMemo(() => {
    try {
      return computeCostObjectProfitability({
        revenueBase: simRevenue || "0",
        directMaterialBase: simDirectMat || "0",
        directLaborBase: simDirectLab || "0",
        directOtherBase: simDirectOther || "0",
        indirectOverheadBase: simIndirectFixed || "0",
        outputUnitsQuantity: simUnits || "1",
      });
    } catch {
      return null;
    }
  }, [
    simRevenue,
    simDirectMat,
    simDirectLab,
    simDirectOther,
    simIndirectFixed,
    simUnits,
  ]);

  // --- Allocation Rule & Run State ---
  const [ruleCode, setRuleCode] = React.useState("");
  const [ruleNameAr, setRuleNameAr] = React.useState("");
  const [ruleNameEn, setRuleNameEn] = React.useState("");
  const [ruleSourceCcId, setRuleSourceCcId] = React.useState(
    snapshot.costCenters[0]?.id ?? ""
  );
  const [ruleClearingAccId, setRuleClearingAccId] = React.useState(
    expenseAccounts[0]?.id ?? ""
  );
  const [ruleBasis, setRuleBasis] = React.useState<
    | "fixed_percentage"
    | "headcount"
    | "floor_area"
    | "direct_cost_ratio"
    | "revenue_ratio"
  >("fixed_percentage");
  const [ruleTarget1CcId, setRuleTarget1CcId] = React.useState(
    snapshot.costCenters[1]?.id ?? snapshot.costCenters[0]?.id ?? ""
  );
  const [ruleTarget1Val, setRuleTarget1Val] = React.useState("60.0000");
  const [ruleTarget2CcId, setRuleTarget2CcId] = React.useState(
    snapshot.costCenters[2]?.id ?? snapshot.costCenters[0]?.id ?? ""
  );
  const [ruleTarget2Val, setRuleTarget2Val] = React.useState("40.0000");

  const [execRuleId, setExecRuleId] = React.useState(
    snapshot.allocationRules[0]?.id ?? ""
  );
  const [execPoolAmount, setExecPoolAmount] = React.useState("10000.0000");
  const [execDate, setExecDate] = React.useState(
    openPeriod?.end_date ?? "2026-01-31"
  );

  // --- Budget Form State ---
  const [budgetCode, setBudgetCode] = React.useState("BDG-2026");
  const [budgetNameAr, setBudgetNameAr] = React.useState(
    "الموازنة التشغيلية المعتمدة 2026"
  );
  const [budgetNameEn, setBudgetNameEn] = React.useState(
    "Approved Operating Budget 2026"
  );
  const [budgetAccId, setBudgetAccId] = React.useState(
    expenseAccounts[0]?.id ?? ""
  );
  const [budgetCcId, setBudgetCcId] = React.useState(
    snapshot.costCenters[0]?.id ?? ""
  );
  const [budgetAmount, setBudgetAmount] = React.useState("25000.0000");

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
                ? "اختر أو أنشئ شركة أولاً لتشغيل محاسبة التكاليف والموازنات"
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

  function handleExportCostExcel() {
    if (!activeCompany) return;
    const isAr = locale === "ar";
    exportMultiSheetExcelXlsx({
      filename: `Cost_Accounting_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "مراكز التكلفة" : "Cost Centers",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "name", header: isAr ? "مركز التكلفة" : "Cost Center" },
            { key: "dm", header: isAr ? "مواد مباشرة" : "Direct Material" },
            { key: "dl", header: isAr ? "أجور مباشرة" : "Direct Labor" },
            { key: "oh", header: isAr ? "تكاليف غير مباشرة" : "Indirect Overhead" },
            { key: "total", header: isAr ? "إجمالي التكلفة" : "Total Net Cost" },
          ],
          rows: snapshot.costCenterPerformance.map((cc) => ({
            code: cc.code,
            name: isAr ? cc.name_ar : cc.name_en,
            dm: cc.direct_material_base,
            dl: cc.direct_labor_base,
            oh: cc.indirect_overhead_base,
            total: cc.total_net_cost_base,
          })),
        },
        {
          sheetName: isAr ? "ربحية المشاريع" : "Project Profitability",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "name", header: isAr ? "المشروع" : "Project" },
            { key: "revenue", header: isAr ? "الإيراد" : "Revenue" },
            { key: "total_cost", header: isAr ? "إجمالي التكلفة" : "Total Cost" },
            { key: "contrib", header: isAr ? "هامش المساهمة" : "Contribution Margin" },
            { key: "op_profit", header: isAr ? "ربح التشغيل" : "Operating Profit" },
            { key: "breakeven", header: isAr ? "نقطة التعادل" : "Break-Even" },
          ],
          rows: snapshot.projectProfitability.map((p) => ({
            code: p.project.code,
            name: isAr ? p.project.name_ar : p.project.name_en,
            revenue: p.metrics.revenue_base,
            total_cost: p.metrics.total_cost_base,
            contrib: p.metrics.contribution_margin_base,
            op_profit: p.metrics.operating_profit_base,
            breakeven: p.metrics.break_even_revenue_base ?? "N/A",
          })),
        },
        {
          sheetName: isAr ? "الموازنة مقابل الفعلي" : "Budget vs Actual",
          columns: [
            { key: "label", header: isAr ? "الحساب / البند" : "Account / Line" },
            { key: "budget", header: isAr ? "الموازنة" : "Budget" },
            { key: "actual", header: isAr ? "الفعلي" : "Actual" },
            { key: "variance", header: isAr ? "الانحراف" : "Variance" },
          ],
          rows: snapshot.budgetVariances.map((bv) => ({
            label: isAr ? bv.dimension_label_ar : bv.dimension_label_en,
            budget: bv.budget_amount_base,
            actual: bv.actual_amount_base,
            variance: bv.variance_amount_base,
          })),
        },
      ],
    });
  }

  function handleExportCostPdf() {
    if (!activeCompany) return;
    const isAr = locale === "ar";
    exportBrandedPdfDocument({
      title: isAr
        ? "تقرير محاسبة التكاليف وربحية المشاريع والموازنات"
        : "Cost Accounting, Project Profitability & Budget Variance Report",
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency: activeCompany.base_currency,
      locale,
      summaryCards: [
        {
          label: isAr ? "مصروفات الأستاذ العام" : "Total GL Expense",
          value: `${formatDisplayAmount(snapshot.reconciliation.total_gl_expense_base, 2)} ${activeCompany.base_currency}`,
        },
        {
          label: isAr ? "محمل على المراكز" : "Allocated Costs",
          value: `${formatDisplayAmount(snapshot.reconciliation.allocated_to_cost_centers_base, 2)} ${activeCompany.base_currency}`,
        },
        {
          label: isAr ? "غير موزع" : "Unallocated Pool",
          value: `${formatDisplayAmount(snapshot.reconciliation.unallocated_expense_pool_base, 2)} ${activeCompany.base_currency}`,
        },
        {
          label: isAr ? "المشاريع النشطة" : "Projects",
          value: String(snapshot.projects.length),
        },
      ],
      tables: [
        {
          sectionTitle: isAr ? "أداء مراكز التكلفة" : "Cost Center Performance",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "المركز" : "Cost Center" },
            { key: "oh", header: isAr ? "غير مباشر" : "Indirect", align: "end", mono: true },
            { key: "total", header: isAr ? "الإجمالي الصافي" : "Total Cost", align: "end", mono: true },
          ],
          rows: snapshot.costCenterPerformance.map((cc) => ({
            code: cc.code,
            name: isAr ? cc.name_ar : cc.name_en,
            oh: formatDisplayAmount(cc.indirect_overhead_base, 2),
            total: formatDisplayAmount(cc.total_net_cost_base, 2),
          })),
        },
        {
          sectionTitle: isAr ? "ربحية المشاريع ونقطة التعادل" : "Project Profitability & Break-Even",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "المشروع" : "Project" },
            { key: "rev", header: isAr ? "الإيراد" : "Revenue", align: "end", mono: true },
            { key: "cost", header: isAr ? "التكلفة" : "Cost", align: "end", mono: true },
            { key: "profit", header: isAr ? "ربح التشغيل" : "Operating Profit", align: "end", mono: true },
          ],
          rows: snapshot.projectProfitability.map((p) => ({
            code: p.project.code,
            name: isAr ? p.project.name_ar : p.project.name_en,
            rev: formatDisplayAmount(p.metrics.revenue_base, 2),
            cost: formatDisplayAmount(p.metrics.total_cost_base, 2),
            profit: formatDisplayAmount(p.metrics.operating_profit_base, 2),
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
            ? "تصدير تقارير التكاليف ومراكز التكلفة وربحية المشاريع"
            : "Export Cost Accounting & Project Profitability Reports"}
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportCostExcel}
            className="h-8 text-xs gap-1.5"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>{locale === "ar" ? "تصدير Excel (.xlsx)" : "Export Excel (.xlsx)"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportCostPdf}
            className="h-8 text-xs gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-slate-700" />
            <span>{locale === "ar" ? "تصدير PDF" : "Export PDF"}</span>
          </Button>
        </div>
      </div>

      {/* Top Financial-to-Cost Accounting Reconciliation Banner */}
      <Card>
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-primary" />
              <span className="font-bold text-sm text-foreground">
                {locale === "ar"
                  ? "مطابقة محاسبة التكاليف مع المحاسبة المالية (الأستاذ العام)"
                  : "Cost Accounting to Financial Accounting (GL) Reconciliation"}
              </span>
              <Badge
                variant={
                  snapshot.reconciliation.isReconciled
                    ? "success"
                    : "destructive"
                }
              >
                {snapshot.reconciliation.isReconciled
                  ? locale === "ar"
                    ? "متطابق 100% — لا يوجد ازدواجية"
                    : "100% RECONCILED — ZERO DOUBLE-COUNTING"
                  : "VARIANCE DETECTED"}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              {locale === "ar"
                ? "إجمالي مصروفات الأستاذ العام = التكاليف المحملة على مراكز التكلفة والمشاريع + مجمع التكاليف غير الموزعة."
                : "Total Posted GL Expenses = Costs Allocated to Cost Centers & Projects + Explicit Unallocated Cost Pool."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
            <div className="rounded-lg border bg-muted/30 px-3 py-1.5">
              <span className="text-muted-foreground block text-[10px]">
                {locale === "ar" ? "مصروفات الأستاذ العام" : "Total GL Expense"}
              </span>
              <span className="font-bold">
                {formatDisplayAmount(
                  snapshot.reconciliation.total_gl_expense_base,
                  2
                )}{" "}
                {activeCompany.base_currency}
              </span>
            </div>
            <div className="rounded-lg border bg-muted/30 px-3 py-1.5">
              <span className="text-muted-foreground block text-[10px]">
                {locale === "ar" ? "محمّل على المراكز/المشاريع" : "Allocated"}
              </span>
              <span className="font-bold text-emerald-600">
                {formatDisplayAmount(
                  snapshot.reconciliation.allocated_to_cost_centers_base,
                  2
                )}{" "}
                {activeCompany.base_currency}
              </span>
            </div>
            <div className="rounded-lg border bg-muted/30 px-3 py-1.5">
              <span className="text-muted-foreground block text-[10px]">
                {locale === "ar"
                  ? "مجمع غير موزع (Unallocated)"
                  : "Unallocated Pool"}
              </span>
              <span className="font-bold text-amber-600">
                {formatDisplayAmount(
                  snapshot.reconciliation.unallocated_expense_pool_base,
                  2
                )}{" "}
                {activeCompany.base_currency}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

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
              ? "تنبيه الرقابة على التكاليف"
              : "Cost Control Alert"}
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
          <TabsTrigger value="centers-depts" className="gap-1.5 text-xs">
            <Layers className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `شجرة مراكز التكلفة (${snapshot.costCenters.length})`
                : `Cost Centers Tree (${snapshot.costCenters.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="ifms-dimensions" className="gap-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-orange-600" />
            <span>
              {locale === "ar"
                ? `الأنشطة والأبعاد التحليلية (${IFMS_APPROVED_ACTIVITIES.length} • F13)`
                : `Activities & Analytical Dimensions (${IFMS_APPROVED_ACTIVITIES.length} • F13)`}
            </span>
          </TabsTrigger>
          <TabsTrigger
            value="projects-profitability"
            className="gap-1.5 text-xs"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `المشاريع والربحية ونقطة التعادل (${snapshot.projects.length})`
                : `Projects, Events, Mfg & Break-Even (${snapshot.projects.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="allocations-abc" className="gap-1.5 text-xs">
            <GitBranch className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? `قواعد التوزيع وABC (${snapshot.allocationRules.length})`
                : `Allocation Rules & ABC (${snapshot.allocationRules.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="budgets-variance" className="gap-1.5 text-xs">
            <PieChart className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? "الموازنات التقديرية"
                : "Budgets & Variance"}
            </span>
            {!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED && (
              <Badge
                variant="secondary"
                className="text-[9px] px-1.5 py-0 bg-amber-100 text-amber-900"
              >
                {locale === "ar" ? "معطّل (OFF)" : "OFF"}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            TAB 1: COST CENTERS & DEPARTMENTAL COST ANALYSIS
        =================================================================== */}
        <TabsContent value="centers-depts" className="space-y-6">
          {/* IFMS Approved Cost Centers Tree (01–10) One-Click Sync Banner */}
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/90 bg-gradient-to-l from-emerald-50/80 via-white to-orange-50/40 p-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span className="text-xs font-bold text-emerald-950">
                    {locale === "ar"
                      ? `شجرة مراكز التكلفة المعتمدة IFMS (10 مراكز رئيسية مستقلة 01–10 — لا توجد مراكز فرعية)`
                      : `IFMS Approved Cost Centers Tree (10 Independent Main Centers 01–10 — No Sub-Centers)`}
                  </span>
                  <Badge
                    variant={syncedIfmsCenterCodes.size === 10 ? "success" : "secondary"}
                    className="text-[10px] font-mono"
                  >
                    {syncedIfmsCenterCodes.size} / 10{" "}
                    {locale === "ar" ? "متزامن" : "Synced"}
                  </Badge>
                </div>
                <p className="text-[11px] text-emerald-900/80 leading-relaxed">
                  {locale === "ar"
                    ? "01 التشغيل (101–106) • 02 الإدارة التكنولوجية (201–204) • 03 تطوير البرمجيات (301–303) • 04 تطوير المناهج (401–404 • F13) • 05 المبيعات والتسويق • 06 المالية • 07 الموارد البشرية • 08 الشؤون الإدارية • 09 تكنولوجيا المعلومات الداخلية • 10 الإدارة التنفيذية."
                    : "01 Operations (101–106) • 02 Technology Mgmt (201–204) • 03 Software Dev (301–303) • 04 Curriculum Dev (401–404 • F13) • 05 Sales & Marketing • 06 Finance • 07 HR • 08 Admin Affairs • 09 Internal IT • 10 Executive Mgmt."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => exportIfmsDimensionsWorkbook(locale)}
                  className="h-8 text-xs gap-1.5 border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {locale === "ar"
                      ? "تحميل الدليل (.xlsx)"
                      : "Download Reference .xlsx"}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!canManageCost || isSyncingIfms}
                  onClick={async () => {
                    setIsSyncingIfms(true);
                    try {
                      const res = await seedIfmsApprovedCostCentersAction(
                        activeCompany.id
                      );
                      showResult(res);
                    } finally {
                      setIsSyncingIfms(false);
                    }
                  }}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {isSyncingIfms ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {locale === "ar"
                      ? "اعتماد ومزامنة المراكز الـ 10 (01–10)"
                      : "Sync Approved 10 Cost Centers (01–10)"}
                  </span>
                </Button>
              </div>
            </div>

            {/* Compact 10-Center Visual Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-emerald-200/70">
              {IFMS_APPROVED_COST_CENTERS.map((cc) => {
                const isSynced = syncedIfmsCenterCodes.has(cc.code);
                return (
                  <div
                    key={cc.code}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
                      isSynced
                        ? "border-emerald-200 bg-white"
                        : "border-dashed border-amber-300 bg-amber-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-slate-900">
                        {cc.code}
                      </span>
                      <span
                        className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${
                          isSynced
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isSynced
                          ? locale === "ar"
                            ? "مفعّل"
                            : "Active"
                          : locale === "ar"
                            ? "بانتظار المزامنة"
                            : "Pending Sync"}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 mt-1 truncate">
                      {cc.name_ar}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate" dir="ltr">
                      {cc.name_en}
                    </p>
                    <p className="text-[9.5px] text-slate-500 mt-1 font-mono">
                      {cc.activity_codes.length > 0
                        ? `${locale === "ar" ? "الأنشطة" : "Acts"}: ${cc.activity_codes.join(", ")}`
                        : locale === "ar"
                          ? "على مستوى المركز"
                          : "Center-level only"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Create Cost Center */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "إضافة مركز تكلفة هرمي"
                    : "New Hierarchical Cost Center"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createCostCenterAction({
                        company_id: activeCompany.id,
                        department_id: ccDeptId || null,
                        parent_cost_center_id: ccParentId || null,
                        code: ccCode,
                        name_ar: ccNameAr,
                        name_en: ccNameEn,
                        is_postable: true,
                      });
                      showResult(res);
                      if (res.success) {
                        setCcCode("");
                        setCcNameAr("");
                        setCcNameEn("");
                      }
                    } finally {
                      setIsSubmitting(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "كود مركز التكلفة" : "Code"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageCost}
                      placeholder="CC-OPS-01"
                      value={ccCode}
                      onChange={(e) => setCcCode(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم المركز (عربي)"
                        : "Cost Center Name (AR)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManageCost}
                      placeholder="مركز تكلفة العمليات والتنفيذ"
                      value={ccNameAr}
                      onChange={(e) => setCcNameAr(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "اسم المركز (EN)"
                        : "Cost Center Name (EN)"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageCost}
                      placeholder="Operations & Delivery Center"
                      value={ccNameEn}
                      onChange={(e) => setCcNameEn(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "القسم المرتبط (اختياري)"
                        : "Linked Department"}
                    </Label>
                    <select
                      value={ccDeptId}
                      disabled={!canManageCost}
                      onChange={(e) => setCcDeptId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {snapshot.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} - {getLocalizedName(d, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "مركز التكلفة الأب (اختياري)"
                        : "Parent Cost Center"}
                    </Label>
                    <select
                      value={ccParentId}
                      disabled={!canManageCost}
                      onChange={(e) => setCcParentId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">
                        {locale === "ar" ? "-- جذري --" : "-- Root --"}
                      </option>
                      {snapshot.costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code} - {getLocalizedName(cc, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageCost || isSubmitting}
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "حفظ مركز التكلفة"
                        : "Create Cost Center"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Cost Center Performance Dashboard */}
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "لوحة أداء مراكز التكلفة (مواد مباشرة، أجور مباشرة، وتكاليف غير مباشرة)"
                    : "Cost Center Performance Dashboard (Direct Material, Labor, Other & Overhead)"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {snapshot.costCenterPerformance.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "لم يتم تعريف مراكز تكلفة بعد."
                      : "No cost centers configured yet."}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b bg-muted/50 text-muted-foreground">
                          <th className="py-2 px-2 text-start">Code</th>
                          <th className="py-2 px-2 text-start">
                            {locale === "ar" ? "مركز التكلفة" : "Cost Center"}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {locale === "ar" ? "مواد مباشرة" : "Direct Mat."}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {locale === "ar" ? "أجور مباشرة" : "Direct Labor"}
                          </th>
                          <th className="py-2 px-2 text-end">
                            {locale === "ar"
                              ? "غير مباشرة (Overhead)"
                              : "Overhead"}
                          </th>
                          <th className="py-2 px-2 text-end font-bold">
                            {locale === "ar" ? "صافي التكلفة" : "Net Cost"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-mono tabular-nums">
                        {snapshot.costCenterPerformance.map((row) => {
                          const ifmsSpec = getIfmsCostCenterByCode(row.code);
                          return (
                            <tr key={row.cost_center_id}>
                              <td className="py-2 px-2 font-semibold text-primary">
                                {row.code}
                              </td>
                              <td className="py-2 px-2 font-sans">
                                <span className="font-semibold text-slate-900 block">
                                  {row.name_ar}
                                </span>
                                <span
                                  className="text-[10.5px] text-slate-500 block"
                                  dir="ltr"
                                >
                                  {row.name_en}
                                </span>
                                {ifmsSpec && (
                                  <span className="inline-block mt-0.5 text-[10px] font-mono text-orange-700">
                                    {ifmsSpec.activity_codes.length > 0
                                      ? `${locale === "ar" ? "الأنشطة:" : "Activities:"} ${ifmsSpec.activity_codes.join(" • ")}`
                                      : locale === "ar"
                                        ? "مركز مستقل بلا أنشطة فرعية"
                                        : "Independent center — no sub-activities"}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-end">
                                {formatDisplayAmount(
                                  row.direct_material_base,
                                  2
                                )}
                              </td>
                              <td className="py-2 px-2 text-end">
                                {formatDisplayAmount(row.direct_labor_base, 2)}
                              </td>
                              <td className="py-2 px-2 text-end">
                                {formatDisplayAmount(
                                  row.indirect_overhead_base,
                                  2
                                )}
                              </td>
                              <td className="py-2 px-2 text-end font-bold text-primary">
                                {formatDisplayAmount(row.total_net_cost_base, 2)}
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

          {/* Cost by Department Dashboard */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {locale === "ar"
                  ? "تحليل التكاليف حسب القسم والإدارة (Cost by Department)"
                  : "Departmental Cost Analysis"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {snapshot.departmentCostSummary.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  {locale === "ar"
                    ? "يمكنك إضافة الأقسام من قسم الإعدادات لربطها بمراكز التكلفة."
                    : "Add departments in Settings to view departmental cost breakdowns."}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {snapshot.departmentCostSummary.map((d) => (
                    <div
                      key={d.department_id}
                      className="rounded-xl border p-4 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">
                          {d.code} — {locale === "ar" ? d.name_ar : d.name_en}
                        </span>
                        <Badge variant="secondary" className="font-mono">
                          {formatDisplayAmount(d.total_cost_base, 2)}{" "}
                          {activeCompany.base_currency}
                        </Badge>
                      </div>
                      <div className="flex justify-between text-[11px] text-muted-foreground font-mono">
                        <span>
                          Direct: {formatDisplayAmount(d.direct_cost_base, 2)}
                        </span>
                        <span>
                          Indirect:{" "}
                          {formatDisplayAmount(d.indirect_cost_base, 2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 1B: IFMS APPROVED ACTIVITIES & ANALYTICAL DIMENSIONS (F13)
        =================================================================== */}
        <TabsContent value="ifms-dimensions" className="space-y-6">
          <IfmsDimensionsPanel />
        </TabsContent>

        {/* ===================================================================
            TAB 2: PROJECTS, EVENTS, EDUCATIONAL PROGRAMS, MFG & BREAK-EVEN
        =================================================================== */}
        <TabsContent value="projects-profitability" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Create Project / Job / Event / Educational Program / Mfg Order */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "إضافة مشروع / فعالية / برنامج تعليمي / أمر تصنيع"
                    : "Create Project, Event, Program or Mfg Order"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createProjectAction({
                        company_id: activeCompany.id,
                        code: projCode,
                        project_kind: projKind,
                        name_ar: projNameAr,
                        name_en: projNameEn,
                        default_cost_center_id: projCcId || null,
                        contract_value: projContractVal,
                        budget_cost: projBudgetCost,
                        currency_code: activeCompany.base_currency,
                        start_date: projStartDate,
                        status: "active",
                      });
                      showResult(res);
                      if (res.success) {
                        setProjCode("");
                        setProjNameAr("");
                        setProjNameEn("");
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
                        {locale === "ar" ? "الكود" : "Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        disabled={!canManageCost}
                        placeholder="PRJ-2026-01"
                        value={projCode}
                        onChange={(e) => setProjCode(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "نوع النشاط" : "Activity Type"}
                      </Label>
                      <select
                        value={projKind}
                        disabled={!canManageCost}
                        onChange={(e) =>
                          setProjKind(e.target.value as ProjectKind)
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="project">
                          {locale === "ar"
                            ? "مشروع عميل / مقاولات"
                            : "Client Project"}
                        </option>
                        <option value="service_contract">
                          {locale === "ar"
                            ? "عقد خدمات / برنامج تعليمي"
                            : "Service / Educational Program"}
                        </option>
                        <option value="event">
                          {locale === "ar"
                            ? "فعالية / معرض / مؤتمر"
                            : "Event / Exhibition"}
                        </option>
                        <option value="manufacturing_order">
                          {locale === "ar"
                            ? "أمر تشغيل وتصنيع"
                            : "Manufacturing Order"}
                        </option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "الاسم (عربي)" : "Title (AR)"}
                    </Label>
                    <Input
                      required
                      dir="rtl"
                      disabled={!canManageCost}
                      placeholder="برنامج التحول المالي / معرض التقنية"
                      value={projNameAr}
                      onChange={(e) => setProjNameAr(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "الاسم (EN)" : "Title (EN)"}
                    </Label>
                    <Input
                      required
                      dir="ltr"
                      disabled={!canManageCost}
                      placeholder="Financial Transformation Program"
                      value={projNameEn}
                      onChange={(e) => setProjNameEn(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الإيراد / قيمة العقد"
                          : "Contract Revenue"}
                      </Label>
                      <Input
                        dir="ltr"
                        disabled={!canManageCost}
                        value={projContractVal}
                        onChange={(e) => setProjContractVal(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "التكلفة التقديرية (Budget)"
                          : "Budgeted Cost"}
                      </Label>
                      <Input
                        dir="ltr"
                        disabled={!canManageCost}
                        value={projBudgetCost}
                        onChange={(e) => setProjBudgetCost(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">
                      {locale === "ar" ? "تاريخ البدء" : "Start Date"}
                    </Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={projStartDate}
                      onChange={(e) => setProjStartDate(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageCost || isSubmitting}
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "إنشاء المشروع / الفعالية"
                        : "Create Project / Job"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Unit Economics, Contribution Margin & Break-Even Analyzer */}
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-primary">
                  <Calculator className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "محرك حساب هامش المساهمة، تكلفة الوحدة، ونقطة التعادل (Break-Even & Unit Cost Engine)"
                      : "Contribution Margin, Cost per Unit & Break-Even Point Analyzer"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "يحسب التكاليف المباشرة، غير المباشرة، هامش المساهمة، مجمل الربح، الربح التشغيلي، تكلفة الوحدة، ونقطة التعادل بدقة NUMERIC(19,4)."
                    : "Computes Direct Costs, Indirect Costs, Contribution Margin, Gross Profit, Operating Profit, Cost per Unit, and Break-Even Point."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar" ? "الإيراد الكلي" : "Total Revenue"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simRevenue}
                      onChange={(e) => setSimRevenue(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar" ? "مواد مباشرة" : "Direct Material"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simDirectMat}
                      onChange={(e) => setSimDirectMat(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar" ? "أجور مباشرة" : "Direct Labor"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simDirectLab}
                      onChange={(e) => setSimDirectLab(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar" ? "مباشرة أخرى" : "Direct Other"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simDirectOther}
                      onChange={(e) => setSimDirectOther(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar" ? "ثابتة / غير مباشرة" : "Fixed Overhead"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simIndirectFixed}
                      onChange={(e) => setSimIndirectFixed(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      {locale === "ar"
                        ? "عدد الوحدات / الساعات"
                        : "Output Units / Hrs"}
                    </Label>
                    <Input
                      dir="ltr"
                      value={simUnits}
                      onChange={(e) => setSimUnits(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                </div>

                {simMetrics && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "إجمالي التكاليف المباشرة"
                          : "Total Direct Costs"}
                      </span>
                      <span className="text-sm font-bold">
                        {formatDisplayAmount(
                          simMetrics.total_direct_cost_base,
                          2
                        )}
                      </span>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "إجمالي تكلفة المشروع"
                          : "Total Project Cost"}
                      </span>
                      <span className="text-sm font-bold">
                        {formatDisplayAmount(simMetrics.total_cost_base, 2)}
                      </span>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "هامش المساهمة (Contribution Margin)"
                          : "Contribution Margin"}
                      </span>
                      <span className="text-sm font-bold text-emerald-600">
                        {formatDisplayAmount(
                          simMetrics.contribution_margin_base,
                          2
                        )}{" "}
                        ({formatDisplayAmount(simMetrics.contribution_margin_ratio_pct, 1)}%)
                      </span>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "مجمل الربح (Gross Profit)"
                          : "Gross Profit"}
                      </span>
                      <span className="text-sm font-bold">
                        {formatDisplayAmount(simMetrics.gross_profit_base, 2)} (
                        {formatDisplayAmount(simMetrics.gross_margin_pct, 1)}%)
                      </span>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "الربح التشغيلي (Operating Profit)"
                          : "Operating Profit"}
                      </span>
                      <span className="text-sm font-bold text-primary">
                        {formatDisplayAmount(
                          simMetrics.operating_profit_base,
                          2
                        )}{" "}
                        ({formatDisplayAmount(simMetrics.operating_margin_pct, 1)}%)
                      </span>
                    </div>
                    <div className="rounded-lg border bg-muted/20 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "تكلفة الوحدة (Cost per Unit)"
                          : "Cost per Unit"}
                      </span>
                      <span className="text-sm font-bold">
                        {formatDisplayAmount(simMetrics.cost_per_unit_base, 2)}
                      </span>
                    </div>
                    <div className="rounded-lg border bg-primary/10 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "نقطة التعادل (بالقيمة)"
                          : "Break-Even Revenue"}
                      </span>
                      <span className="text-sm font-bold text-primary">
                        {simMetrics.break_even_revenue_base
                          ? formatDisplayAmount(
                              simMetrics.break_even_revenue_base,
                              2
                            )
                          : "N/A"}
                      </span>
                    </div>
                    <div className="rounded-lg border bg-primary/10 p-3">
                      <span className="text-muted-foreground font-sans block text-[11px]">
                        {locale === "ar"
                          ? "نقطة التعادل (بالوحدات)"
                          : "Break-Even Units"}
                      </span>
                      <span className="text-sm font-bold text-primary">
                        {simMetrics.break_even_units
                          ? formatDisplayAmount(simMetrics.break_even_units, 2)
                          : "N/A"}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Project & Activity Profitability Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "لوحة ربحية المشاريع، الفعاليات، البرامج التعليمية، وأوامر التصنيع"
                    : "Project, Event, Program & Manufacturing Profitability Dashboard"}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {snapshot.projectProfitability.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لا توجد مشاريع أو فعاليات مسجلة بعد."
                    : "No projects or events created yet."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-2 text-start">Code</th>
                        <th className="py-2 px-2 text-start">
                          {locale === "ar" ? "المشروع / النشاط" : "Project"}
                        </th>
                        <th className="py-2 px-2 text-end">Revenue</th>
                        <th className="py-2 px-2 text-end">Direct Cost</th>
                        <th className="py-2 px-2 text-end">Indirect Cost</th>
                        <th className="py-2 px-2 text-end">Total Cost</th>
                        <th className="py-2 px-2 text-end">Gross Profit</th>
                        <th className="py-2 px-2 text-end font-bold">
                          Operating Profit
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y font-mono tabular-nums">
                      {snapshot.projectProfitability.map(
                        ({ project, metrics }) => (
                          <tr key={project.id}>
                            <td className="py-2 px-2 font-semibold text-primary">
                              {project.code}
                            </td>
                            <td className="py-2 px-2 font-sans">
                              <span className="font-medium">
                                {getLocalizedName(project, locale)}
                              </span>
                              <Badge
                                variant="secondary"
                                className="ms-2 text-[10px]"
                              >
                                {project.project_kind}
                              </Badge>
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(metrics.revenue_base, 2)}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(
                                metrics.total_direct_cost_base,
                                2
                              )}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(
                                metrics.indirect_overhead_base,
                                2
                              )}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(metrics.total_cost_base, 2)}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(
                                metrics.gross_profit_base,
                                2
                              )}
                            </td>
                            <td className="py-2 px-2 text-end font-bold text-primary">
                              {formatDisplayAmount(
                                metrics.operating_profit_base,
                                2
                              )}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 3: OVERHEAD ALLOCATION RULES & ACTIVITY-BASED COSTING (ABC)
        =================================================================== */}
        <TabsContent value="allocations-abc" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Create Configurable Allocation Rule */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "إنشاء قاعدة توزيع التكاليف غير المباشرة / ABC"
                    : "Create Overhead / ABC Cost Allocation Rule"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "التوزيع بالساعات، الوحدات، الإيرادات، التكلفة المباشرة، أو النسب الثابتة مع منع التوزيع الدائري أو المزدوج."
                    : "Allocate by hours/headcount, units/area, direct cost, revenue, or fixed %."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setIsSubmitting(true);
                    try {
                      const res = await createAllocationRuleAction({
                        company_id: activeCompany.id,
                        code: ruleCode,
                        name_ar: ruleNameAr,
                        name_en: ruleNameEn,
                        source_cost_center_id: ruleSourceCcId,
                        clearing_account_id: ruleClearingAccId,
                        allocation_basis: ruleBasis,
                        targets: [
                          {
                            target_cost_center_id: ruleTarget1CcId,
                            driver_value: ruleTarget1Val,
                          },
                          {
                            target_cost_center_id: ruleTarget2CcId,
                            driver_value: ruleTarget2Val,
                          },
                        ],
                      });
                      showResult(res);
                      if (res.success) {
                        setRuleCode("");
                        setRuleNameAr("");
                        setRuleNameEn("");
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
                        {locale === "ar" ? "كود القاعدة" : "Rule Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        disabled={!canManageCost}
                        placeholder="RULE-IT-OH"
                        value={ruleCode}
                        onChange={(e) => setRuleCode(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "أساس التوزيع" : "Driver Basis"}
                      </Label>
                      <select
                        value={ruleBasis}
                        onChange={(e) =>
                          setRuleBasis(
                            e.target.value as
                              | "fixed_percentage"
                              | "headcount"
                              | "floor_area"
                              | "direct_cost_ratio"
                              | "revenue_ratio"
                          )
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="fixed_percentage">
                          {locale === "ar"
                            ? "نسبة ثابتة (100%)"
                            : "Fixed Percentage (100%)"}
                        </option>
                        <option value="headcount">
                          {locale === "ar"
                            ? "ساعات العمل / عدد الموظفين"
                            : "Labor Hours / Headcount"}
                        </option>
                        <option value="floor_area">
                          {locale === "ar"
                            ? "عدد الوحدات / المساحة"
                            : "Output Units / Floor Area"}
                        </option>
                        <option value="direct_cost_ratio">
                          {locale === "ar"
                            ? "نسبة التكلفة المباشرة"
                            : "Direct Cost Ratio"}
                        </option>
                        <option value="revenue_ratio">
                          {locale === "ar" ? "نسبة الإيرادات" : "Revenue Ratio"}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "الاسم (عربي)" : "Rule Name (AR)"}
                      </Label>
                      <Input
                        required
                        dir="rtl"
                        placeholder="توزيع تكاليف تقنية المعلومات"
                        value={ruleNameAr}
                        onChange={(e) => setRuleNameAr(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "الاسم (EN)" : "Rule Name (EN)"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        placeholder="IT Shared Overhead Allocation"
                        value={ruleNameEn}
                        onChange={(e) => setRuleNameEn(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "مركز التكلفة المصدر (Overhead)"
                          : "Source Cost Center"}
                      </Label>
                      <select
                        value={ruleSourceCcId}
                        onChange={(e) => setRuleSourceCcId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {snapshot.costCenters.map((cc) => (
                          <option key={cc.id} value={cc.id}>
                            {cc.code} - {getLocalizedName(cc, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "حساب تسوية التحميل"
                          : "Clearing GL Account"}
                      </Label>
                      <select
                        value={ruleClearingAccId}
                        onChange={(e) => setRuleClearingAccId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {expenseAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Target #1 Cost Center</Label>
                      <select
                        value={ruleTarget1CcId}
                        onChange={(e) => setRuleTarget1CcId(e.target.value)}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {snapshot.costCenters.map((cc) => (
                          <option key={cc.id} value={cc.id}>
                            {cc.code} - {getLocalizedName(cc, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Target #1 Driver Value</Label>
                      <Input
                        dir="ltr"
                        value={ruleTarget1Val}
                        onChange={(e) => setRuleTarget1Val(e.target.value)}
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">Target #2 Cost Center</Label>
                      <select
                        value={ruleTarget2CcId}
                        onChange={(e) => setRuleTarget2CcId(e.target.value)}
                        className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {snapshot.costCenters.map((cc) => (
                          <option key={cc.id} value={cc.id}>
                            {cc.code} - {getLocalizedName(cc, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">Target #2 Driver Value</Label>
                      <Input
                        dir="ltr"
                        value={ruleTarget2Val}
                        onChange={(e) => setRuleTarget2Val(e.target.value)}
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      !canManageCost ||
                      isSubmitting ||
                      snapshot.costCenters.length < 2
                    }
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "حفظ قاعدة التوزيع"
                        : "Save Allocation Rule"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Execute Period Cost Allocation Run */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "تشغيل وترحيل توزيع التكاليف للفترة المحاسبية"
                    : "Execute & Post Period Cost Allocation Run"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "يمنع النظام تشغيل نفس القاعدة مرتين في نفس الفترة، ولا يخلق مصروفاً وهمياً إضافياً في الأستاذ العام."
                    : "Prevents duplicate period runs and creates a zero-net-expense GL reclassification entry."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!openPeriod || !execRuleId) return;
                    setIsSubmitting(true);
                    try {
                      const res = await executeAndPostCostAllocationAction({
                        company_id: activeCompany.id,
                        fiscal_year_id: openPeriod.fiscal_year_id,
                        fiscal_period_id: openPeriod.id,
                        allocation_rule_id: execRuleId,
                        allocation_date: execDate,
                        total_pool_base: execPoolAmount,
                        base_currency: activeCompany.base_currency,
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
                      {locale === "ar" ? "قاعدة التوزيع" : "Allocation Rule"}
                    </Label>
                    <select
                      value={execRuleId}
                      onChange={(e) => setExecRuleId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">--</option>
                      {snapshot.allocationRules.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code} - {locale === "ar" ? r.name_ar : r.name_en} (
                          {r.allocation_basis})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "إجمالي مجمع التكلفة للتوزيع"
                          : "Cost Pool to Allocate"}
                      </Label>
                      <Input
                        dir="ltr"
                        value={execPoolAmount}
                        onChange={(e) => setExecPoolAmount(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "تاريخ التوزيع"
                          : "Allocation Date"}
                      </Label>
                      <Input
                        type="date"
                        dir="ltr"
                        value={execDate}
                        onChange={(e) => setExecDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={!canManageCost || isSubmitting || !execRuleId}
                  >
                    <Play className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "تشغيل التوزيع وترحيل القيد"
                        : "Execute Allocation & Post GL Entry"}
                    </span>
                  </Button>
                </form>

                <div className="space-y-2 pt-2 border-t">
                  <p className="text-xs font-semibold">
                    {locale === "ar"
                      ? `سجل عمليات التوزيع المنفذة (${snapshot.costAllocations.length})`
                      : `Executed Allocation Runs (${snapshot.costAllocations.length})`}
                  </p>
                  {snapshot.costAllocations.map((ca) => (
                    <div
                      key={ca.id}
                      className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-mono"
                    >
                      <span>
                        {ca.allocation_number} ({ca.allocation_date})
                      </span>
                      <Badge variant="success">
                        {formatDisplayAmount(ca.total_allocated_base, 2)}{" "}
                        {ca.base_currency}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 4: BUDGETS & BUDGET VARIANCE ANALYSIS (DISABLED PER OWNER DIRECTIVE)
        =================================================================== */}
        <TabsContent value="budgets-variance" className="space-y-6">
          {!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED && (
            <Alert variant="warning">
              <Lock className="h-4 w-4" />
              <AlertTitle className="text-xs font-bold">
                {locale === "ar"
                  ? "موديول الموازنة والرقابة الموازنية معطّلان حالياً بقرار مالك المشروع (BUDGET_MODULE_ENABLED = FALSE • BUDGET_CONTROL_ENABLED = FALSE)"
                  : "Budget Module & Budgetary Control Disabled per Owner Directive (BUDGET_MODULE_ENABLED = FALSE • BUDGET_CONTROL_ENABLED = FALSE)"}
              </AlertTitle>
              <AlertDescription className="text-xs mt-1 space-y-1.5">
                <p>
                  {locale === "ar"
                    ? IFMS_BUDGET_MODULE_SETTINGS.policy_note_ar
                    : IFMS_BUDGET_MODULE_SETTINGS.policy_note_en}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    BUDGET_PLANNING_MODE: {IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE}
                  </Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    BUDGET_CONTROL_MODE: {IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_MODE}
                  </Badge>
                  <Link
                    href="/settings?tab=ifms-governance"
                    className="text-[11px] font-bold text-orange-700 underline underline-offset-2"
                  >
                    {locale === "ar"
                      ? "عرض شروط التفعيل وسجل بوابات G-34 إلى G-36 ←"
                      : "View Activation Preconditions & Gates G-34..G-36 →"}
                  </Link>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card className="xl:col-span-1">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  {!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED && (
                    <Lock className="h-4 w-4 text-amber-600" />
                  )}
                  <span>
                    {!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED
                      ? locale === "ar"
                        ? "إدخال واعتماد الموازنات (مغلق حالياً)"
                        : "Budget Entry & Approval (Disabled)"
                      : locale === "ar"
                        ? "إضافة موازنة تقديرية وبند حساب"
                        : "Add Budget & Account Baseline"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED ? (
                  <div className="space-y-3 text-xs text-slate-600">
                    <p className="leading-relaxed">
                      {locale === "ar"
                        ? "لا يُسمح بإعداد أو إدخال أو اعتماد موازنات تشغيلية جديدة حالياً (G-34 إلى G-36). تبقى المشتريات (PR/PO) والعقود والقيود المحاسبية تعمل بصورة طبيعية كاملة دون أي حجز أو منع موازني."
                        : "Operational budget creation and approval are locked (G-34..G-36). PR/PO/Contracts and GL postings continue operating normally without budget checks or reservations."}
                    </p>
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 space-y-1.5">
                      <p className="text-[11px] font-bold text-amber-950">
                        {locale === "ar"
                          ? "شروط التفعيل المستقبلية (6 ضوابط):"
                          : "Future Activation Preconditions (6 Controls):"}
                      </p>
                      <ol className="list-decimal ps-4 space-y-1 text-[11px] text-amber-900">
                        {IFMS_BUDGET_ACTIVATION_CONDITIONS.map((c) => (
                          <li key={c.step}>{locale === "ar" ? c.ar : c.en}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!openPeriod) return;
                      setIsSubmitting(true);
                      try {
                        const res = await createBudgetWithLineAction({
                          company_id: activeCompany.id,
                          fiscal_year_id: openPeriod.fiscal_year_id,
                          fiscal_period_id: openPeriod.id,
                          code: budgetCode,
                          name_ar: budgetNameAr,
                          name_en: budgetNameEn,
                          base_currency: activeCompany.base_currency,
                          account_id: budgetAccId,
                          cost_center_id: budgetCcId || null,
                          budgeted_debit_base: budgetAmount,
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
                        {locale === "ar" ? "كود الموازنة" : "Budget Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        value={budgetCode}
                        onChange={(e) => setBudgetCode(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "الحساب" : "Expense Account"}
                      </Label>
                      <select
                        value={budgetAccId}
                        onChange={(e) => setBudgetAccId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {expenseAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "المبلغ المعتمد في الموازنة"
                          : "Budgeted Amount"}
                      </Label>
                      <Input
                        dir="ltr"
                        value={budgetAmount}
                        onChange={(e) => setBudgetAmount(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={!canManageCost || isSubmitting || !openPeriod}
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {locale === "ar"
                          ? "اعتماد وحفظ بند الموازنة"
                          : "Save Budget Line"}
                      </span>
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "السجل التاريخي لانحرافات الموازنة (للقراءة والتدقيق فقط)"
                    : "Historical Budget vs. Actual Audit Register (Read-Only)"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {snapshot.budgetVariances.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "لم يتم تسجيل بنود موازنة تقديرية بعد."
                      : "No budget baselines recorded yet."}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b bg-muted/50 text-muted-foreground">
                          <th className="py-2 px-2 text-start">Account</th>
                          <th className="py-2 px-2 text-end">Budget</th>
                          <th className="py-2 px-2 text-end">Actual (GL)</th>
                          <th className="py-2 px-2 text-end">Variance</th>
                          <th className="py-2 px-2 text-end">Utilization %</th>
                          <th className="py-2 px-2 text-end">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y font-mono tabular-nums">
                        {snapshot.budgetVariances.map((bv) => (
                          <tr key={bv.dimension_key}>
                            <td className="py-2 px-2 font-sans font-medium">
                              {locale === "ar"
                                ? bv.dimension_label_ar
                                : bv.dimension_label_en}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(bv.budget_amount_base, 2)}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(bv.actual_amount_base, 2)}
                            </td>
                            <td className="py-2 px-2 text-end font-bold">
                              {formatDisplayAmount(bv.variance_amount_base, 2)}
                            </td>
                            <td className="py-2 px-2 text-end">
                              {formatDisplayAmount(bv.utilization_pct, 1)}%
                            </td>
                            <td className="py-2 px-2 text-end">
                              <Badge
                                variant={
                                  bv.status === "favorable"
                                    ? "success"
                                    : bv.status === "on_budget"
                                    ? "secondary"
                                    : "destructive"
                                }
                              >
                                {bv.status.toUpperCase()}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
