"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarRange,
  Database,
  Eye,
  FileSpreadsheet,
  HardDrive,
  Landmark,
  Layers,
  PieChart,
  Plus,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { BRAND } from "@/config/brand";
import type { EnvValidationDiagnostic } from "@/config/env";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import type {
  DashboardRecentEntry,
  ExecutiveDashboardData,
} from "@/features/dashboard/services/dashboard-service";
import { JournalEntryDetailDialog } from "@/features/general-ledger/components/journal-entry-detail-dialog";
import { getRoleLabel } from "@/features/auth/roles";
import { useLocale } from "@/lib/i18n/locale-context";
import { getLocalizedName } from "@/lib/utils";
import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const DashboardPerformanceChart = dynamic(
  () => import("./dashboard-performance-chart"),
  {
    ssr: false,
    loading: () => (
      <div className="h-[300px] w-full animate-pulse rounded-xl bg-slate-100/80" />
    ),
  }
);

interface ExecutiveDashboardProps {
  envStatus: EnvValidationDiagnostic;
  authContext: ErpAuthSessionContext;
  dashboardData: ExecutiveDashboardData;
}

function formatDisplayMoney(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getJournalStatusLabel(status: string, isAr: boolean): string {
  switch (status) {
    case "posted":
      return isAr ? "مرحّل" : "Posted";
    case "draft":
      return isAr ? "مسودة" : "Draft";
    case "pending_approval":
      return isAr ? "قيد الاعتماد" : "Pending";
    case "reversed":
      return isAr ? "معكوس" : "Reversed";
    case "void":
      return isAr ? "ملغي" : "Void";
    default:
      return status;
  }
}

export function ExecutiveDashboard({
  envStatus,
  authContext,
  dashboardData,
}: ExecutiveDashboardProps) {
  const { locale, dir } = useLocale();
  const isAr = locale === "ar";
  const ArrowDirIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  const isDbConnected =
    envStatus.isPublicEnvValid &&
    (envStatus.isDatabaseUrlConfigured || authContext.areCoreTablesPresent);

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;
  const baseCurrency = activeCompany?.base_currency ?? "EGP";

  const { kpis, balanceSheet: bs, counts, recentEntries } = dashboardData;
  const [selectedEntry, setSelectedEntry] =
    React.useState<DashboardRecentEntry | null>(null);

  const chartData = React.useMemo(
    () =>
      dashboardData.periodChartData.map((pt) => ({
        name: isAr ? pt.name_ar : pt.name_en,
        revenue: pt.revenue,
        expenses: pt.expenses,
        netProfit: pt.netProfit,
      })),
    [dashboardData.periodChartData, isAr]
  );

  // Proportional Financial Position bars for instant visual clarity when period P&L series is empty
  const positionBars = React.useMemo(() => {
    const assetsVal = Math.max(0, Number(bs.total_assets_base) || 0);
    const liabVal = Math.max(0, Number(bs.total_liabilities_base) || 0);
    const equityVal = Math.max(0, Number(bs.total_equity_base) || 0);
    const cashVal = Math.max(0, Number(bs.closing_cash_base) || 0);
    const maxVal = Math.max(assetsVal, liabVal, equityVal, cashVal, 1);

    return [
      {
        label: isAr ? "إجمالي الأصول" : "Total Assets",
        amount: bs.total_assets_base,
        pct: Math.round((assetsVal / maxVal) * 100),
        barClass: "bg-gradient-to-l from-blue-600 to-blue-500",
        dotClass: "bg-blue-600",
      },
      {
        label: isAr ? "إجمالي الالتزامات" : "Total Liabilities",
        amount: bs.total_liabilities_base,
        pct: Math.round((liabVal / maxVal) * 100),
        barClass: "bg-gradient-to-l from-orange-600 to-orange-500",
        dotClass: "bg-orange-600",
      },
      {
        label: isAr ? "إجمالي حقوق الملكية" : "Total Equity",
        amount: bs.total_equity_base,
        pct: Math.round((equityVal / maxVal) * 100),
        barClass: "bg-gradient-to-l from-emerald-600 to-emerald-500",
        dotClass: "bg-emerald-600",
      },
      {
        label: isAr ? "النقدية والأرصدة البنكية" : "Cash & Bank Liquidity",
        amount: bs.closing_cash_base,
        pct: Math.round((cashVal / maxVal) * 100),
        barClass: "bg-gradient-to-l from-indigo-600 to-indigo-500",
        dotClass: "bg-indigo-600",
      },
    ];
  }, [bs, isAr]);

  const netProfitNumeric = Number(kpis.net_profit_base) || 0;

  const moduleDock = [
    {
      href: "/accounting",
      icon: BookOpen,
      accent: "bg-orange-50 text-orange-700 ring-orange-200/70",
      title: isAr ? "المحاسبة العامة" : "General Ledger",
      desc: isAr
        ? "شجرة الحسابات، قيود اليومية، ميزان المراجعة، وكشف الحساب"
        : "Chart of Accounts, Journals, Trial Balance & Statements",
    },
    {
      href: "/sales",
      icon: Receipt,
      accent: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
      title: isAr ? "المبيعات والعملاء" : "Sales & AR",
      desc: isAr
        ? "الفواتير، الإشعارات الدائنة، التحصيلات، وأعمار الذمم"
        : "Sales Invoices, Credit Notes, Receipts & AR Aging",
    },
    {
      href: "/purchases",
      icon: ShoppingCart,
      accent: "bg-blue-50 text-blue-700 ring-blue-200/70",
      title: isAr ? "المشتريات والموردون" : "Purchases & AP",
      desc: isAr
        ? "فواتير الموردين، الإشعارات المدينة، المدفوعات، وأعمار الموردين"
        : "Purchase Bills, Debit Notes, Payments & AP Aging",
    },
    {
      href: "/treasury",
      icon: Landmark,
      accent: "bg-amber-50 text-amber-700 ring-amber-200/70",
      title: isAr ? "الخزينة والبنوك" : "Cash & Treasury",
      desc: isAr
        ? "الصناديق، الحسابات البنكية، التحويلات الداخلية، والتسوية البنكية"
        : "Cashboxes, Bank Accounts, Transfers & Reconciliation",
    },
    {
      href: "/cost-accounting",
      icon: Layers,
      accent: "bg-purple-50 text-purple-700 ring-purple-200/70",
      title: isAr ? "محاسبة التكاليف" : "Cost Accounting",
      desc: isAr
        ? "مراكز التكلفة، ربحية المشاريع، توزيع المصروفات، ونقطة التعادل"
        : "Cost Centers, Project Profitability, Allocations & Break-Even",
    },
    {
      href: "/fixed-assets",
      icon: HardDrive,
      accent: "bg-orange-50 text-orange-700 ring-orange-200/70",
      title: isAr ? "الأصول الثابتة (IAS 16)" : "Fixed Assets (IAS 16)",
      desc: isAr
        ? "سجل الأصول (1101)، الإهلاك الشهري الآلي، الاضمحلال، والاستبعاد"
        : "PPE Register (1101), Auto Depreciation, Impairment & Disposals",
    },
    {
      href: "/intangible-assets",
      icon: Award,
      accent: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
      title: isAr ? "الأصول غير الملموسة (IAS 38)" : "Intangible Assets (IAS 38)",
      desc: isAr
        ? "البرامج، التراخيص، العلامات، الشهرة (1102)، الإطفاء واختبار IAS 36"
        : "Software, Licenses, Patents & Goodwill (1102), Amortization & IAS 36",
    },
    {
      href: "/reports",
      icon: FileSpreadsheet,
      accent: "bg-slate-100 text-slate-800 ring-slate-200",
      title: isAr ? "القوائم المالية الختامية" : "Financial Statements",
      desc: isAr
        ? "الميزانية، قائمة الدخل، التدفقات النقدية، والتجميع الموحد"
        : "Balance Sheet, Income, Cash Flow & Group Consolidation",
    },
    {
      href: "/analytics",
      icon: PieChart,
      accent: "bg-indigo-50 text-indigo-700 ring-indigo-200/70",
      title: isAr ? "الذكاء المالي والتنبؤ" : "Financial Intelligence",
      desc: isAr
        ? "نسب السيولة، القوائم المقارنة، التوقعات، والتتبع التفصيلي"
        : "Liquidity Ratios, Comparative Variance, Forecasting & Drill-Down",
    },
    {
      href: "/settings",
      icon: Settings,
      accent: "bg-rose-50 text-rose-700 ring-rose-200/70",
      title: isAr ? "الشركات والحوكمة" : "Entities & RBAC",
      desc: isAr
        ? "إدارة الشركات، الفروع، السنوات المالية، وصلاحيات المستخدمين"
        : "Companies, Branches, Fiscal Calendars & Role Security",
    },
  ];

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={isDbConnected}
      userEmail={authContext.user?.email ?? null}
    >
      {/* 1. EXECUTIVE COMMAND HERO BANNER */}
      <section className="erp-fade-up relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#070B14] via-slate-900 to-slate-950 p-6 sm:p-8 text-white shadow-xl ring-1 ring-slate-800/90">
        <div className="pointer-events-none absolute inset-0 erp-hero-grid opacity-50" />
        <div className="pointer-events-none absolute -top-24 -end-16 h-80 w-80 rounded-full bg-orange-600/25 blur-3xl erp-float-slow" />
        <div className="pointer-events-none absolute -bottom-28 -start-16 h-64 w-64 rounded-full bg-amber-500/12 blur-3xl erp-float-reverse" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 max-w-2xl">
            <div className="shrink-0 self-start sm:self-center">
              <BrandLogoMark size="lg" darkSurface priority />
            </div>

            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/15 px-3 py-1 text-[11px] font-bold text-orange-300">
                  <Sparkles className="h-3 w-3" />
                  {isAr ? BRAND.nameAr : BRAND.nameEn}
                </span>

                <BrandWordmark pill height={16} width={86} className="hidden sm:inline-flex py-1 px-2.5" />

                {activeCompany && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] font-semibold text-slate-200">
                    {activeCompany.code} • {activeCompany.base_currency}
                  </span>
                )}

                {activeMembership && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    {getRoleLabel(
                      activeMembership.role,
                      locale,
                      activeMembership.permissions
                    )}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {activeCompany
                  ? getLocalizedName(activeCompany, locale)
                  : isAr
                    ? `منظومة ${BRAND.nameAr} المالية`
                    : `${BRAND.nameEn} Financial ERP`}
              </h1>

              <p className="text-xs sm:text-sm text-slate-300/95 leading-relaxed">
                {activeCompany
                  ? isAr
                    ? `${activeCompany.legal_name_ar} — مؤشرات مالية وقوائم محدثة لحظياً من قيود الأستاذ العام المرحّلة (${dashboardData.postedEntriesCount} قيد مرحّل).`
                    : `${activeCompany.legal_name_en} — Live KPIs and statutory statements computed from posted General Ledger journals (${dashboardData.postedEntriesCount} posted).`
                  : isAr
                    ? "منظومة الإدارة المالية والمحاسبية المتكاملة للشركات المتعددة بدقة القيد المزدوج ومعايير IFRS."
                    : "Enterprise multi-company financial platform powered by exact double-entry accounting and IFRS reporting."}
              </p>
            </div>
          </div>

          {/* Quick Command Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {authContext.isAuthenticated ? (
              activeCompany ? (
                <>
                  <Button
                    asChild
                    size="default"
                    className="erp-btn-sheen bg-gradient-to-l from-orange-600 to-amber-600 text-white hover:from-orange-500 hover:to-orange-600 shadow-lg shadow-orange-950/40"
                  >
                    <Link href="/accounting">
                      <Plus className="h-4 w-4" />
                      <span>{isAr ? "قيد يومية جديد" : "New Journal Entry"}</span>
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="default"
                    variant="outline"
                    className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                  >
                    <Link href="/sales">
                      <Receipt className="h-4 w-4 text-orange-300" />
                      <span>{isAr ? "فاتورة مبيعات" : "Sales Invoice"}</span>
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="default"
                    variant="outline"
                    className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                  >
                    <Link href="/reports">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-300" />
                      <span>{isAr ? "القوائم المالية" : "Statements"}</span>
                    </Link>
                  </Button>
                </>
              ) : (
                <Button
                  asChild
                  size="lg"
                  className="bg-orange-600 text-white hover:bg-orange-500"
                >
                  <Link href="/settings?tab=companies">
                    <Building2 className="h-4 w-4" />
                    <span>
                      {isAr ? "إنشاء أول شركة الآن" : "Create Your First Company"}
                    </span>
                  </Link>
                </Button>
              )
            ) : (
              <Button
                asChild
                size="lg"
                className="bg-orange-600 text-white hover:bg-orange-500 shadow-md"
              >
                <Link href="/login">
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {isAr
                      ? "تسجيل الدخول أو إنشاء حساب"
                      : "Sign In or Create Account"}
                  </span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* 2. EXECUTIVE FINANCIAL KPI CARDS */}
      <section className="erp-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Revenue Card */}
        <Card className="relative overflow-hidden hover:erp-card-shadow-hover hover:border-slate-300/90 hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-400" />
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {isAr ? "إجمالي الإيرادات المرحّلة" : "Posted Operating Revenue"}
                </p>
                <p className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 truncate">
                  {formatDisplayMoney(kpis.revenue_base)}{" "}
                  <span className="text-xs font-semibold text-slate-400">
                    {baseCurrency}
                  </span>
                </p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70">
                <TrendingUp className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">
                {isAr ? "هامش مجمل الربح" : "Gross Margin"}
              </span>
              <Badge variant="success" className="font-mono text-[11px]">
                {kpis.gross_profit_margin_pct}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Net Profit Card */}
        <Card className="relative overflow-hidden hover:erp-card-shadow-hover hover:border-slate-300/90 hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-orange-500 to-amber-400" />
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {isAr ? "صافي الربح / (الخسارة)" : "Net Profit / (Loss)"}
                </p>
                <p
                  className={`font-mono text-2xl font-extrabold tabular-nums truncate ${netProfitNumeric < 0 ? "text-red-700" : "text-slate-900"
                    }`}
                >
                  {formatDisplayMoney(kpis.net_profit_base)}{" "}
                  <span className="text-xs font-semibold text-slate-400">
                    {baseCurrency}
                  </span>
                </p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-orange-200/70">
                <Scale className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">
                {isAr ? "هامش صافي الربح" : "Net Profit Margin"}
              </span>
              <Badge
                variant="outline"
                className="font-mono text-[11px] border-orange-200 bg-orange-50 text-orange-700"
              >
                {kpis.net_profit_margin_pct}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Total Assets & Cash Card */}
        <Card className="relative overflow-hidden hover:erp-card-shadow-hover hover:border-slate-300/90 hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-blue-600 to-sky-400" />
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {isAr ? "إجمالي الأصول (المركز المالي)" : "Total Assets"}
                </p>
                <p className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 truncate">
                  {formatDisplayMoney(bs.total_assets_base)}{" "}
                  <span className="text-xs font-semibold text-slate-400">
                    {baseCurrency}
                  </span>
                </p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
                <Landmark className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">
                {isAr ? "رصيد النقدية والبنوك" : "Cash & Bank Balance"}
              </span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {formatDisplayMoney(bs.closing_cash_base)} {baseCurrency}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Working Capital & Liquidity Card */}
        <Card className="relative overflow-hidden hover:erp-card-shadow-hover hover:border-slate-300/90 hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-indigo-600 to-violet-400" />
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {isAr ? "رأس المال العامل والسيولة" : "Working Capital"}
                </p>
                <p className="font-mono text-2xl font-extrabold tabular-nums text-slate-900 truncate">
                  {formatDisplayMoney(kpis.working_capital_base)}{" "}
                  <span className="text-xs font-semibold text-slate-400">
                    {baseCurrency}
                  </span>
                </p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70">
                <Wallet className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              <span className="text-slate-500">
                {isAr ? "نسبة التداول / السريعة" : "Current / Quick Ratio"}
              </span>
              <span className="font-mono font-bold text-indigo-700 tabular-nums">
                {kpis.current_ratio ?? "—"}x / {kpis.quick_ratio ?? "—"}x
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 3. MAIN ASYMMETRIC EXECUTIVE ROW: PERFORMANCE / POSITION + CONTROLS */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Live Financial Trend Chart OR Financial Position Breakdown */}
        <Card className="lg:col-span-8 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                <BarChart3 className="h-5 w-5 text-orange-400" />
              </span>
              <div className="min-w-0">
                <CardTitle className="text-base truncate">
                  {chartData.length > 0
                    ? isAr
                      ? "الأداء المالي الفعلي حسب الفترات المحاسبية"
                      : "Actual Financial Performance by Fiscal Period"
                    : isAr
                      ? "ملخص المركز المالي وهيكل رأس المال"
                      : "Financial Position & Capital Structure"}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5 truncate">
                  {chartData.length > 0
                    ? isAr
                      ? "إيرادات، مصروفات، وصافي ربح مشتق لحظياً من القيود المرحّلة"
                      : "Revenue, expenses, and net profit derived live from posted GL journals"
                    : isAr
                      ? "توزيع الأصول والالتزامات وحقوق الملكية والسيولة وفق الأرصدة المرحّلة"
                      : "Live breakdown of Assets, Liabilities, Equity, and Cash Liquidity from posted GL"}
                </CardDescription>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={chartData.length > 0 ? "/analytics" : "/reports"}>
                <span>
                  {chartData.length > 0
                    ? isAr
                      ? "التحليلات المتقدمة"
                      : "Full Analytics"
                    : isAr
                      ? "القوائم المالية"
                      : "Financial Reports"}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-orange-600" />
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="pt-5">
            {chartData.length > 0 ? (
              <DashboardPerformanceChart data={chartData} isAr={isAr} />
            ) : (
              <div className="space-y-5">
                {/* Clean Proportional Balance Sheet Breakdown */}
                <div className="space-y-3.5">
                  {positionBars.map((item) => (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${item.dotClass}`}
                          />
                          {item.label}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatDisplayMoney(item.amount)}{" "}
                          <span className="text-[11px] font-medium text-slate-400">
                            {baseCurrency}
                          </span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${item.barClass}`}
                          style={{
                            width: `${Math.max(item.pct, Number(item.amount) > 0 ? 4 : 0)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Compact P&L Summary Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">
                      {isAr ? "الإيرادات التشغيلية" : "Operating Revenue"}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                      {formatDisplayMoney(kpis.revenue_base)} {baseCurrency}
                    </p>
                  </div>
                  <div className="sm:border-s sm:border-slate-200/90 sm:ps-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      {isAr ? "إجمالي التكاليف والمصروفات" : "Total Costs & Expenses"}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-orange-700 tabular-nums">
                      {formatDisplayMoney(kpis.total_expenses_base)} {baseCurrency}
                    </p>
                  </div>
                  <div className="sm:border-s sm:border-slate-200/90 sm:ps-3">
                    <p className="text-[11px] font-medium text-slate-500">
                      {isAr ? "القيود المرحّلة" : "Posted Journals"}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {dashboardData.postedEntriesCount}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right 4 Cols: Accounting Integrity & Structure Summary */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-orange-600" />
              <span>
                {isAr ? "الرقابة المحاسبية وهيكل الشركة" : "Controls & Entity Summary"}
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isAr
                ? "فحص لحظي لتوازن الأستاذ العام وبيانات الكيان النشط"
                : "Real-time ledger integrity and active entity master counts"}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {/* Integrity Verification Badges */}
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-600">
                  {isAr ? "توازن ميزان المراجعة" : "Trial Balance Integrity"}
                </span>
                <Badge
                  variant={
                    dashboardData.isTrialBalanceBalanced
                      ? "success"
                      : "destructive"
                  }
                  className="text-[11px]"
                >
                  {dashboardData.isTrialBalanceBalanced
                    ? isAr
                      ? "متزن 100%"
                      : "Balanced"
                    : isAr
                      ? "فرق توازن"
                      : "Variance"}
                </Badge>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-600">
                  {isAr ? "معادلة المركز المالي" : "Balance Sheet Equation"}
                </span>
                <Badge
                  variant={
                    bs.isAccountingEquationBalanced ? "success" : "destructive"
                  }
                  className="text-[11px]"
                >
                  {bs.isAccountingEquationBalanced
                    ? isAr
                      ? "الأصول = الالتزامات + الملكية"
                      : "A = L + E Verified"
                    : isAr
                      ? "تحت المراجعة"
                      : "Check Required"}
                </Badge>
              </div>
            </div>

            {/* Compact 2x2 Master Counts */}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/accounting"
                className="group rounded-xl border border-slate-200/80 bg-white p-3 hover:border-orange-300 hover:bg-orange-50/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-slate-500">
                    {isAr ? "حسابات الدليل" : "COA Accounts"}
                  </p>
                  <BookOpen className="h-3.5 w-3.5 text-orange-500/80" />
                </div>
                <p className="mt-1.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  {counts.accountsCount}
                </p>
              </Link>

              <Link
                href="/sales"
                className="group rounded-xl border border-slate-200/80 bg-white p-3 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-slate-500">
                    {isAr ? "العملاء والموردون" : "Partners (AR/AP)"}
                  </p>
                  <Users className="h-3.5 w-3.5 text-emerald-600/80" />
                </div>
                <p className="mt-1.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  {counts.partnersCount}
                </p>
              </Link>

              <Link
                href="/cost-accounting"
                className="group rounded-xl border border-slate-200/80 bg-white p-3 hover:border-purple-300 hover:bg-purple-50/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-slate-500">
                    {isAr ? "التكلفة والمشاريع" : "Cost & Projects"}
                  </p>
                  <Layers className="h-3.5 w-3.5 text-purple-600/80" />
                </div>
                <p className="mt-1.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  {counts.costAndProjectsCount}
                </p>
              </Link>

              <Link
                href="/settings?tab=fiscal-years"
                className="group rounded-xl border border-slate-200/80 bg-white p-3 hover:border-blue-300 hover:bg-blue-50/30 transition-all"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-medium text-slate-500">
                    {isAr ? "الفترات والبنوك" : "Periods & Banks"}
                  </p>
                  <CalendarRange className="h-3.5 w-3.5 text-blue-600/80" />
                </div>
                <p className="mt-1.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                  {counts.fiscalPeriodsCount} / {counts.bankAccountsCount}
                </p>
              </Link>
            </div>

            {/* Clean Database Health Strip */}
            <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-[11px]">
              <div className="flex items-center gap-2 font-semibold text-emerald-900">
                <Database className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  {isAr ? "قاعدة البيانات السحابية" : "Cloud PostgreSQL"}
                </span>
              </div>
              <span className="font-mono font-bold text-emerald-700">
                {isDbConnected ? "RLS ON" : "OFFLINE"}
              </span>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* 4. RECENT JOURNAL ENTRIES TABLE */}
      {recentEntries.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <CardTitle className="text-base">
                {isAr ? "أحدث قيود اليومية المسجلة" : "Recent General Ledger Entries"}
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                {isAr
                  ? "اضغط على أي قيد لعرض كافة تفاصيله وسطره المحاسبية أو طباعته بصيغة PDF"
                  : "Click any journal entry row to inspect full debit/credit lines or print PDF"}
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/accounting?tab=register">
                <span>{isAr ? "سجل اليومية الكامل" : "View Full Register"}</span>
                <ArrowDirIcon className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/90 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 text-start font-semibold">
                      {isAr ? "رقم القيد" : "Entry #"}
                    </th>
                    <th className="px-4 py-3 text-start font-semibold">
                      {isAr ? "تاريخ الترحيل" : "Posting Date"}
                    </th>
                    <th className="px-4 py-3 text-start font-semibold">
                      {isAr ? "البيان" : "Description"}
                    </th>
                    <th className="px-4 py-3 text-start font-semibold">
                      {isAr ? "الحالة" : "Status"}
                    </th>
                    <th className="px-5 py-3 text-end font-semibold">
                      {isAr ? `الإجمالي (${baseCurrency})` : `Amount (${baseCurrency})`}
                    </th>
                    <th className="px-4 py-3 text-end font-semibold">
                      {isAr ? "التفاصيل" : "Details"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentEntries.map((je) => (
                    <tr
                      key={je.id}
                      onClick={() => setSelectedEntry(je)}
                      className="group cursor-pointer hover:bg-orange-50/50 transition-colors"
                      title={
                        isAr
                          ? "اضغط لعرض تفاصيل القيد"
                          : "Click to view full journal entry details"
                      }
                    >
                      <td className="px-5 py-3 font-mono font-bold text-orange-700 group-hover:underline">
                        {je.entry_number}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {je.posting_date}
                      </td>
                      <td className="px-4 py-3 text-slate-800 max-w-xs truncate">
                        {isAr
                          ? je.description_ar || je.description_en
                          : je.description_en}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            je.status === "posted"
                              ? "success"
                              : je.status === "reversed" || je.status === "void"
                                ? "destructive"
                                : "warning"
                          }
                          className="text-[10px]"
                        >
                          {getJournalStatusLabel(je.status, isAr)}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-end font-mono font-bold text-slate-900 tabular-nums">
                        {formatDisplayMoney(je.total_base_debit)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 group-hover:border-orange-300 group-hover:bg-orange-50 group-hover:text-orange-700 transition-colors">
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isAr ? "عرض" : "View"}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <JournalEntryDetailDialog
        entry={selectedEntry}
        companyName={
          activeCompany ? getLocalizedName(activeCompany, locale) : undefined
        }
        companyCode={activeCompany?.code}
        showRegisterLink
        onClose={() => setSelectedEntry(null)}
      />

      {/* 5. ENTERPRISE MODULES QUICK-LAUNCH DOCK */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isAr ? "وحدات المنظومة المالية" : "Enterprise Financial Modules"}
            </h2>
            <p className="text-xs text-slate-500">
              {isAr
                ? "وصول مباشر لجميع الوحدات المحاسبية والتشغيلية والتحليلية"
                : "Direct access to every accounting, commercial, treasury, and intelligence workspace"}
            </p>
          </div>
        </div>

        <div className="erp-stagger grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {moduleDock.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group rounded-2xl border border-slate-200/80 bg-white p-4 erp-card-shadow transition-all duration-200 hover:-translate-y-1 hover:border-orange-300/90 hover:erp-card-shadow-hover"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 transition-transform duration-150 group-hover:scale-105 ${mod.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <ArrowDirIcon className="h-4 w-4 text-slate-300 transition-transform duration-150 group-hover:text-orange-600 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                </div>
                <h3 className="text-[13px] font-bold text-slate-900 group-hover:text-orange-700 transition-colors">
                  {mod.title}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500 leading-relaxed line-clamp-2">
                  {mod.desc}
                </p>
              </Link>
            );
          })}
        </div>
      </section>
    </ErpAppShell>
  );
}
