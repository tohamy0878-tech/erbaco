"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  GitCompare,
  Layers,
  LineChart as LineChartIcon,
  Printer,
  Scale,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";

import { useLocale } from "@/lib/i18n/locale-context";
import { formatBilingualAccountName } from "@/lib/utils";
import {
  JournalEntryDetailDialog,
  type JournalEntryDetailModel,
} from "@/features/general-ledger/components/journal-entry-detail-dialog";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  computeComparativeStatements,
  computeControlledGroupConsolidation,
  computeFinancialForecastFromActuals,
  generateFinancialStatementsAndIntelligence,
  type DrillDownTransactionLine,
  type EntityStandaloneSummaryInput,
  type IntercompanyEliminationInput,
  type StatementAccountLine,
} from "@/lib/accounting/financial-intelligence";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import type { FinancialIntelligenceWorkspaceSnapshot } from "@/features/reports/services/financial-intelligence-service";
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

interface FinancialIntelligenceHubProps {
  authContext: ErpAuthSessionContext;
  workspace: FinancialIntelligenceWorkspaceSnapshot;
  initialTab?:
  | "statements"
  | "analytics"
  | "comparative-forecast"
  | "consolidation";
}

export function FinancialIntelligenceHub({
  authContext,
  workspace,
  initialTab = "statements",
}: FinancialIntelligenceHubProps) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const {
    accountingSnapshot,
    costSnapshot,
    multiCompanySummaries,
    groupReportingCurrency,
  } = workspace;

  const activeCompany = authContext.activeCompany;
  const baseCurrency = activeCompany?.base_currency ?? groupReportingCurrency;

  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<
    "statements" | "analytics" | "comparative-forecast" | "consolidation"
  >(initialTab);

  // Dimensional Filters
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("all");
  const [comparePeriodId, setComparePeriodId] = useState<string>("none");
  const [selectedBranchId, setSelectedBranchId] = useState<string>("all");
  const [selectedCostCenterId, setSelectedCostCenterId] =
    useState<string>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  // Drill-down state (Account ID clicked from statements or charts)
  const [drillDownAccountId, setDrillDownAccountId] = useState<string | null>(
    null
  );
  const [selectedJournalNumber, setSelectedJournalNumber] = useState<
    string | null
  >(null);

  // Forecasting Assumptions state
  const [assumedRevGrowthPct, setAssumedRevGrowthPct] =
    useState<string>("8.0000");
  const [assumedExpGrowthPct, setAssumedExpGrowthPct] =
    useState<string>("5.0000");

  // Controlled Consolidation state
  const [entityRates, setEntityRates] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const ent of multiCompanySummaries) {
      initial[ent.company_id] = ent.translation_rate_to_group;
    }
    return initial;
  });

  const [eliminations, setEliminations] = useState<
    IntercompanyEliminationInput[]
  >([]);
  const [newElimDesc, setNewElimDesc] = useState<string>("");
  const [newElimRevExp, setNewElimRevExp] = useState<string>("0.0000");
  const [newElimArAp, setNewElimArAp] = useState<string>("0.0000");

  const activeCompanyId = authContext.activeCompanyId ?? "";

  // Prior period report (if comparative period is selected)
  const priorPeriodReport = useMemo(() => {
    if (!activeCompanyId || comparePeriodId === "none") return null;
    return generateFinancialStatementsAndIntelligence({
      accounts: accountingSnapshot.accounts,
      journalEntries: accountingSnapshot.journalEntries,
      filter: {
        companyId: activeCompanyId,
        branchId: selectedBranchId === "all" ? null : selectedBranchId,
        fiscalPeriodId: comparePeriodId,
        costCenterId:
          selectedCostCenterId === "all" ? null : selectedCostCenterId,
        projectId: selectedProjectId === "all" ? null : selectedProjectId,
      },
    });
  }, [
    activeCompanyId,
    comparePeriodId,
    accountingSnapshot.accounts,
    accountingSnapshot.journalEntries,
    selectedBranchId,
    selectedCostCenterId,
    selectedProjectId,
  ]);

  // Current period / filtered report
  const currentReport = useMemo(() => {
    if (!activeCompanyId) return null;
    return generateFinancialStatementsAndIntelligence({
      accounts: accountingSnapshot.accounts,
      journalEntries: accountingSnapshot.journalEntries,
      filter: {
        companyId: activeCompanyId,
        branchId: selectedBranchId === "all" ? null : selectedBranchId,
        fiscalPeriodId: selectedPeriodId === "all" ? null : selectedPeriodId,
        costCenterId:
          selectedCostCenterId === "all" ? null : selectedCostCenterId,
        projectId: selectedProjectId === "all" ? null : selectedProjectId,
        fromDate: fromDate || null,
        toDate: toDate || null,
      },
      priorPeriodRevenueBase:
        priorPeriodReport?.incomeStatement.total_revenue_base ?? null,
    });
  }, [
    activeCompanyId,
    accountingSnapshot.accounts,
    accountingSnapshot.journalEntries,
    selectedBranchId,
    selectedPeriodId,
    selectedCostCenterId,
    selectedProjectId,
    fromDate,
    toDate,
    priorPeriodReport,
  ]);

  // Historical Actuals by Fiscal Period (for Trend Chart & Forecasting)
  const periodHistoricalActuals = useMemo(() => {
    if (!activeCompanyId) return [];
    const results: Array<{
      period_id: string;
      period_code: string;
      name_en: string;
      name_ar: string;
      actual_revenue_base: string;
      actual_expense_base: string;
      actual_net_profit_base: string;
      revenue_num: number;
      expense_num: number;
      net_profit_num: number;
      isForecast: false;
    }> = [];

    for (const fp of accountingSnapshot.fiscalPeriods) {
      const rep = generateFinancialStatementsAndIntelligence({
        accounts: accountingSnapshot.accounts,
        journalEntries: accountingSnapshot.journalEntries,
        filter: {
          companyId: activeCompanyId,
          fiscalPeriodId: fp.id,
          branchId: selectedBranchId === "all" ? null : selectedBranchId,
          costCenterId:
            selectedCostCenterId === "all" ? null : selectedCostCenterId,
          projectId: selectedProjectId === "all" ? null : selectedProjectId,
        },
      });

      const revBig = parseDecimalToBigInt(
        rep.incomeStatement.total_revenue_base,
        MONEY_DECIMALS
      );
      const cogsBig = parseDecimalToBigInt(
        rep.incomeStatement.total_cogs_base,
        MONEY_DECIMALS
      );
      const opExBig = parseDecimalToBigInt(
        rep.incomeStatement.total_operating_expenses_base,
        MONEY_DECIMALS
      );
      const totalExpBig = cogsBig + opExBig;
      const netBig = revBig - totalExpBig;

      if (revBig !== 0n || totalExpBig !== 0n) {
        const expStr = formatBigIntToDecimal(totalExpBig, MONEY_DECIMALS);
        const netStr = formatBigIntToDecimal(netBig, MONEY_DECIMALS);
        results.push({
          period_id: fp.id,
          period_code: `P${fp.period_number}`,
          name_en: fp.name_en,
          name_ar: fp.name_ar,
          actual_revenue_base: rep.incomeStatement.total_revenue_base,
          actual_expense_base: expStr,
          actual_net_profit_base: netStr,
          revenue_num: Number(rep.incomeStatement.total_revenue_base),
          expense_num: Number(expStr),
          net_profit_num: Number(netStr),
          isForecast: false,
        });
      }
    }

    return results;
  }, [
    activeCompanyId,
    accountingSnapshot.fiscalPeriods,
    accountingSnapshot.accounts,
    accountingSnapshot.journalEntries,
    selectedBranchId,
    selectedCostCenterId,
    selectedProjectId,
  ]);

  // Deterministic Forecast Point from Historical Actuals
  const forecastPoint = useMemo(() => {
    return computeFinancialForecastFromActuals({
      historicalPeriods: periodHistoricalActuals.map((p) => ({
        period_code: p.period_code,
        actual_revenue_base: p.actual_revenue_base,
        actual_expense_base: p.actual_expense_base,
      })),
      assumedRevenueGrowthPct: assumedRevGrowthPct || "0.0000",
      assumedExpenseGrowthPct: assumedExpGrowthPct || "0.0000",
      nextPeriodLabelEn: "Next Period Forecast (Estimate)",
      nextPeriodLabelAr: "توقعات الفترة القادمة (تقديري)",
    });
  }, [periodHistoricalActuals, assumedRevGrowthPct, assumedExpGrowthPct]);

  // Comparative Statements Rows
  const comparativeRows = useMemo(() => {
    if (!currentReport || !priorPeriodReport) return [];
    return computeComparativeStatements({
      currentMetrics: [
        {
          key: "revenue",
          labelEn: "Total Revenue",
          labelAr: "إجمالي الإيرادات",
          currentAmountBase: currentReport.incomeStatement.total_revenue_base,
          priorAmountBase: priorPeriodReport.incomeStatement.total_revenue_base,
        },
        {
          key: "cogs",
          labelEn: "Cost of Goods / Services Sold (COGS)",
          labelAr: "تكلفة المبيعات / الإيرادات",
          currentAmountBase: currentReport.incomeStatement.total_cogs_base,
          priorAmountBase: priorPeriodReport.incomeStatement.total_cogs_base,
        },
        {
          key: "gross_profit",
          labelEn: "Gross Profit",
          labelAr: "مجمل الربح",
          currentAmountBase: currentReport.incomeStatement.gross_profit_base,
          priorAmountBase: priorPeriodReport.incomeStatement.gross_profit_base,
        },
        {
          key: "operating_expenses",
          labelEn: "Total Operating Expenses",
          labelAr: "إجمالي المصروفات التشغيلية",
          currentAmountBase:
            currentReport.incomeStatement.total_operating_expenses_base,
          priorAmountBase:
            priorPeriodReport.incomeStatement.total_operating_expenses_base,
        },
        {
          key: "net_profit",
          labelEn: "Net Profit / (Loss)",
          labelAr: "صافي الربح / (الخسارة)",
          currentAmountBase: currentReport.incomeStatement.net_profit_base,
          priorAmountBase: priorPeriodReport.incomeStatement.net_profit_base,
        },
        {
          key: "total_assets",
          labelEn: "Total Assets",
          labelAr: "إجمالي الأصول",
          currentAmountBase: currentReport.balanceSheet.total_assets_base,
          priorAmountBase: priorPeriodReport.balanceSheet.total_assets_base,
        },
        {
          key: "total_liabilities",
          labelEn: "Total Liabilities",
          labelAr: "إجمالي الالتزامات",
          currentAmountBase: currentReport.balanceSheet.total_liabilities_base,
          priorAmountBase:
            priorPeriodReport.balanceSheet.total_liabilities_base,
        },
        {
          key: "total_equity",
          labelEn: "Total Equity",
          labelAr: "إجمالي حقوق الملكية",
          currentAmountBase: currentReport.balanceSheet.total_equity_base,
          priorAmountBase: priorPeriodReport.balanceSheet.total_equity_base,
        },
        {
          key: "working_capital",
          labelEn: "Working Capital (Current Assets - Current Liabilities)",
          labelAr: "رأس المال العامل (الأصول المتداولة - الالتزامات المتداولة)",
          currentAmountBase: currentReport.kpis.working_capital_base,
          priorAmountBase: priorPeriodReport.kpis.working_capital_base,
        },
      ],
    });
  }, [currentReport, priorPeriodReport]);

  // Controlled Group Consolidation Report
  const consolidationReport = useMemo(() => {
    const entitiesWithRates: EntityStandaloneSummaryInput[] =
      multiCompanySummaries.map((ent) => ({
        ...ent,
        translation_rate_to_group:
          entityRates[ent.company_id] || ent.translation_rate_to_group,
      }));
    return computeControlledGroupConsolidation({
      groupReportingCurrency,
      entities: entitiesWithRates,
      eliminations,
    });
  }, [multiCompanySummaries, entityRates, eliminations, groupReportingCurrency]);

  // Selected Account for Drill-Down
  const drillDownTransactions: DrillDownTransactionLine[] = useMemo(() => {
    if (!drillDownAccountId || !currentReport) return [];
    return currentReport.drillDownByAccountId[drillDownAccountId] ?? [];
  }, [drillDownAccountId, currentReport]);

  const drillDownAccountInfo = useMemo(() => {
    if (!drillDownAccountId) return null;
    return (
      accountingSnapshot.accounts.find((a) => a.id === drillDownAccountId) ??
      null
    );
  }, [drillDownAccountId, accountingSnapshot.accounts]);

  // Expense Breakdown Chart Data (with account_id for interactive click drill-down)
  const expenseChartData = useMemo(() => {
    if (!currentReport) return [];
    const allExpenses = [
      ...currentReport.incomeStatement.cogs_lines,
      ...currentReport.incomeStatement.expense_lines,
    ];
    return allExpenses.map((line) => ({
      account_id: line.account_id,
      account_code: line.account_code,
      name: `${line.account_code} — ${formatBilingualAccountName(line, locale)}`,
      amount: Number(line.amount_base),
      amount_base: line.amount_base,
    }));
  }, [currentReport, locale]);

  // Export All 4 Statutory Financial Statements + KPIs into a genuine Multi-Sheet .xlsx Excel Workbook
  function handleExportToExcelCsv() {
    if (!currentReport) return;

    const compLabel = isAr
      ? activeCompany?.name_ar ?? activeCompany?.name_en ?? "ERP"
      : activeCompany?.name_en ?? "ERP";

    const stmtCols = [
      { key: "section", header: isAr ? "البند / القسم" : "Section", width: 28 },
      { key: "code", header: isAr ? "كود الحساب" : "Account Code", width: 16 },
      { key: "name", header: isAr ? "اسم الحساب" : "Account / Line Name", width: 34 },
      { key: "amount", header: isAr ? `المبلغ (${baseCurrency})` : `Amount (${baseCurrency})`, width: 20 },
    ];

    const incomeRows = [
      ...currentReport.incomeStatement.revenue_lines.map((l) => ({
        section: isAr ? "الإيرادات" : "Revenue",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "الإجمالي" : "Subtotal",
        code: "TOTAL-REV",
        name: isAr ? "إجمالي الإيرادات" : "Total Revenue",
        amount: currentReport.incomeStatement.total_revenue_base,
      },
      ...currentReport.incomeStatement.cogs_lines.map((l) => ({
        section: isAr ? "تكلفة المبيعات" : "COGS",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "الإجمالي" : "Subtotal",
        code: "GROSS-PROFIT",
        name: isAr ? "مجمل الربح" : "Gross Profit",
        amount: currentReport.incomeStatement.gross_profit_base,
      },
      ...currentReport.incomeStatement.expense_lines.map((l) => ({
        section: isAr ? "المصروفات التشغيلية" : "Operating Expenses",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "صافي النتيجة" : "Bottom Line",
        code: "NET-PROFIT",
        name: isAr ? "صافي الربح / (الخسارة)" : "Net Profit / (Loss)",
        amount: currentReport.incomeStatement.net_profit_base,
      },
    ];

    const balanceRows = [
      ...currentReport.balanceSheet.current_assets.map((l) => ({
        section: isAr ? "الأصول المتداولة" : "Current Assets",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      ...currentReport.balanceSheet.non_current_assets.map((l) => ({
        section: isAr ? "الأصول غير المتداولة" : "Non-Current Assets",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "الإجمالي" : "Total",
        code: "TOTAL-ASSETS",
        name: isAr ? "إجمالي الأصول" : "Total Assets",
        amount: currentReport.balanceSheet.total_assets_base,
      },
      ...currentReport.balanceSheet.current_liabilities.map((l) => ({
        section: isAr ? "الالتزامات المتداولة" : "Current Liabilities",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      ...currentReport.balanceSheet.non_current_liabilities.map((l) => ({
        section: isAr ? "الالتزامات غير المتداولة" : "Non-Current Liabilities",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "الإجمالي" : "Total",
        code: "TOTAL-LIAB",
        name: isAr ? "إجمالي الالتزامات" : "Total Liabilities",
        amount: currentReport.balanceSheet.total_liabilities_base,
      },
      ...currentReport.balanceSheet.equity_accounts.map((l) => ({
        section: isAr ? "حقوق الملكية" : "Equity",
        code: l.account_code,
        name: formatBilingualAccountName(l, locale),
        amount: l.amount_base,
      })),
      {
        section: isAr ? "حقوق الملكية" : "Equity",
        code: "UNCLOSED-NET",
        name: isAr ? "صافي ربح الفترة الجارية" : "Current Period Net Income",
        amount: currentReport.balanceSheet.current_period_net_profit_base,
      },
      {
        section: isAr ? "الإجمالي" : "Total",
        code: "TOTAL-EQUITY",
        name: isAr ? "إجمالي حقوق الملكية" : "Total Equity",
        amount: currentReport.balanceSheet.total_equity_base,
      },
    ];

    const cashFlowRows = [
      {
        section: isAr ? "التدفقات النقدية" : "Cash Flow",
        code: "CF-OPEN",
        name: isAr ? "الرصيد النقدي الافتتاحي" : "Opening Cash Balance",
        amount: currentReport.cashFlowStatement.opening_cash_base,
      },
      {
        section: isAr ? "الأنشطة التشغيلية" : "Operating",
        code: "CF-OP-IN",
        name: isAr ? "المقبوضات التشغيلية" : "Operating Cash Inflows",
        amount: currentReport.cashFlowStatement.operating_cash_inflows_base,
      },
      {
        section: isAr ? "الأنشطة التشغيلية" : "Operating",
        code: "CF-OP-OUT",
        name: isAr ? "المدفوعات التشغيلية" : "Operating Cash Outflows",
        amount: currentReport.cashFlowStatement.operating_cash_outflows_base,
      },
      {
        section: isAr ? "الأنشطة التشغيلية" : "Operating",
        code: "CF-OP-NET",
        name: isAr ? "صافي التدفقات التشغيلية" : "Net Cash from Operating",
        amount: currentReport.cashFlowStatement.net_cash_from_operating_base,
      },
      {
        section: isAr ? "الأنشطة الاستثمارية" : "Investing",
        code: "CF-INV",
        name: isAr ? "صافي التدفقات الاستثمارية" : "Net Cash from Investing",
        amount: currentReport.cashFlowStatement.net_cash_from_investing_base,
      },
      {
        section: isAr ? "الأنشطة التمويلية" : "Financing",
        code: "CF-FIN",
        name: isAr ? "صافي التدفقات التمويلية" : "Net Cash from Financing",
        amount: currentReport.cashFlowStatement.net_cash_from_financing_base,
      },
      {
        section: isAr ? "الإجمالي" : "Closing",
        code: "CF-CLOSE",
        name: isAr ? "الرصيد النقدي الختامي" : "Closing Cash Balance",
        amount: currentReport.cashFlowStatement.closing_cash_base,
      },
    ];

    const equityKpiRows = [
      {
        section: isAr ? "التغيرات في الملكية" : "Changes in Equity",
        code: "EQ-OPEN",
        name: isAr ? "حقوق الملكية الافتتاحية" : "Opening Equity",
        amount: currentReport.changesInEquity.opening_equity_base,
      },
      {
        section: isAr ? "التغيرات في الملكية" : "Changes in Equity",
        code: "EQ-ADD",
        name: isAr ? "إضافات رأس المال" : "Capital Additions",
        amount: currentReport.changesInEquity.capital_additions_base,
      },
      {
        section: isAr ? "التغيرات في الملكية" : "Changes in Equity",
        code: "EQ-NET",
        name: isAr ? "صافي ربح الفترة" : "Current Period Net Profit",
        amount: currentReport.changesInEquity.current_period_net_profit_base,
      },
      {
        section: isAr ? "التغيرات في الملكية" : "Changes in Equity",
        code: "EQ-CLOSE",
        name: isAr ? "حقوق الملكية الختامية" : "Closing Equity",
        amount: currentReport.changesInEquity.closing_equity_base,
      },
      {
        section: isAr ? "مؤشرات مالية KPI" : "Financial KPIs",
        code: "KPI-GPM",
        name: isAr ? "هامش مجمل الربح (%)" : "Gross Profit Margin (%)",
        amount: `${currentReport.kpis.gross_profit_margin_pct}%`,
      },
      {
        section: isAr ? "مؤشرات مالية KPI" : "Financial KPIs",
        code: "KPI-NPM",
        name: isAr ? "هامش صافي الربح (%)" : "Net Profit Margin (%)",
        amount: `${currentReport.kpis.net_profit_margin_pct}%`,
      },
      {
        section: isAr ? "مؤشرات مالية KPI" : "Financial KPIs",
        code: "KPI-WC",
        name: isAr ? "رأس المال العامل" : "Working Capital",
        amount: currentReport.kpis.working_capital_base,
      },
      {
        section: isAr ? "مؤشرات مالية KPI" : "Financial KPIs",
        code: "KPI-CR",
        name: isAr ? "نسبة التداول" : "Current Ratio",
        amount: currentReport.kpis.current_ratio ?? "N/A",
      },
    ];

    exportMultiSheetExcelXlsx({
      filename: `Financial_Statements_${activeCompany?.code ?? "ERP"}_${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "قائمة الدخل" : "Income Statement",
          title: `${compLabel} — ${isAr ? "قائمة الدخل" : "Income Statement"}`,
          columns: stmtCols,
          rows: incomeRows,
        },
        {
          sheetName: isAr ? "المركز المالي" : "Balance Sheet",
          title: `${compLabel} — ${isAr ? "قائمة المركز المالي" : "Balance Sheet"}`,
          columns: stmtCols,
          rows: balanceRows,
        },
        {
          sheetName: isAr ? "التدفقات النقدية" : "Cash Flow",
          title: `${compLabel} — ${isAr ? "قائمة التدفقات النقدية" : "Cash Flow Statement"}`,
          columns: stmtCols,
          rows: cashFlowRows,
        },
        {
          sheetName: isAr ? "حقوق الملكية وKPI" : "Equity & KPIs",
          title: `${compLabel} — ${isAr ? "التغيرات في حقوق الملكية والمؤشرات" : "Equity & Financial KPIs"}`,
          columns: stmtCols,
          rows: equityKpiRows,
        },
      ],
    });
  }

  function handlePrintPdf() {
    if (!currentReport) return;
    const compLabel = isAr
      ? activeCompany?.name_ar ?? activeCompany?.name_en ?? "ERP"
      : activeCompany?.name_en ?? "ERP";

    exportBrandedPdfDocument({
      title: isAr
        ? "القوائم المالية الختامية ومؤشرات الذكاء المالي"
        : "Statutory Financial Statements & Intelligence Pack",
      subtitle: isAr
        ? "قائمة الدخل • المركز المالي • التدفقات النقدية • التغيرات في حقوق الملكية"
        : "Income Statement • Balance Sheet • Cash Flow • Changes in Equity",
      companyName: compLabel,
      companyCode: activeCompany?.code,
      currency: baseCurrency,
      locale,
      summaryCards: [
        {
          label: isAr ? "إجمالي الإيرادات" : "Total Revenue",
          value: `${currentReport.kpis.revenue_base} ${baseCurrency}`,
        },
        {
          label: isAr ? "صافي الربح" : "Net Profit",
          value: `${currentReport.kpis.net_profit_base} ${baseCurrency}`,
        },
        {
          label: isAr ? "إجمالي الأصول" : "Total Assets",
          value: `${currentReport.balanceSheet.total_assets_base} ${baseCurrency}`,
        },
        {
          label: isAr ? "رأس المال العامل" : "Working Capital",
          value: `${currentReport.kpis.working_capital_base} ${baseCurrency}`,
        },
      ],
      tables: [
        {
          sectionTitle: isAr ? "1. قائمة الدخل (الأرباح والخسائر)" : "1. Income Statement",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "الحساب / البند" : "Account / Item" },
            { key: "amount", header: `${isAr ? "المبلغ" : "Amount"} (${baseCurrency})`, align: "end", mono: true },
          ],
          rows: [
            ...currentReport.incomeStatement.revenue_lines.map((l) => ({
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            ...currentReport.incomeStatement.cogs_lines.map((l) => ({
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: `(${l.amount_base})`,
            })),
            ...currentReport.incomeStatement.expense_lines.map((l) => ({
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: `(${l.amount_base})`,
            })),
          ],
          footerRow: {
            code: "NET",
            name: isAr ? "صافي الربح / (الخسارة)" : "Net Profit / (Loss)",
            amount: currentReport.incomeStatement.net_profit_base,
          },
        },
        {
          sectionTitle: isAr ? "2. قائمة المركز المالي (الميزانية العمومية)" : "2. Balance Sheet",
          columns: [
            { key: "section", header: isAr ? "الفئة" : "Category" },
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "الحساب" : "Account" },
            { key: "amount", header: `${isAr ? "الرصيد" : "Balance"} (${baseCurrency})`, align: "end", mono: true },
          ],
          rows: [
            ...currentReport.balanceSheet.current_assets.map((l) => ({
              section: isAr ? "أصول متداولة" : "Current Asset",
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            ...currentReport.balanceSheet.non_current_assets.map((l) => ({
              section: isAr ? "أصول غير متداولة" : "Non-Current Asset",
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            ...currentReport.balanceSheet.current_liabilities.map((l) => ({
              section: isAr ? "التزامات متداولة" : "Current Liability",
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            ...currentReport.balanceSheet.non_current_liabilities.map((l) => ({
              section: isAr ? "التزامات غير متداولة" : "Non-Current Liability",
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            ...currentReport.balanceSheet.equity_accounts.map((l) => ({
              section: isAr ? "حقوق ملكية" : "Equity",
              code: l.account_code,
              name: formatBilingualAccountName(l, locale),
              amount: l.amount_base,
            })),
            {
              section: isAr ? "حقوق ملكية" : "Equity",
              code: "CURR-NI",
              name: isAr ? "صافي ربح الفترة الحالية" : "Current Period Net Profit",
              amount: currentReport.balanceSheet.current_period_net_profit_base,
            },
          ],
          footerRow: {
            section: isAr ? "المعادلة" : "Check",
            code: "A = L+E",
            name: isAr ? "إجمالي الأصول = الالتزامات + الملكية" : "Total Assets = Liab + Equity",
            amount: currentReport.balanceSheet.total_assets_base,
          },
        },
        {
          sectionTitle: isAr ? "3. قائمة التدفقات النقدية" : "3. Cash Flow Statement",
          columns: [
            { key: "item", header: isAr ? "النشاط" : "Cash Flow Line" },
            { key: "amount", header: `${isAr ? "المبلغ" : "Amount"} (${baseCurrency})`, align: "end", mono: true },
          ],
          rows: [
            { item: isAr ? "الرصيد النقدي الافتتاحي" : "Opening Cash", amount: currentReport.cashFlowStatement.opening_cash_base },
            { item: isAr ? "صافي التدفقات التشغيلية" : "Net Operating Cash", amount: currentReport.cashFlowStatement.net_cash_from_operating_base },
            { item: isAr ? "صافي التدفقات الاستثمارية" : "Net Investing Cash", amount: currentReport.cashFlowStatement.net_cash_from_investing_base },
            { item: isAr ? "صافي التدفقات التمويلية" : "Net Financing Cash", amount: currentReport.cashFlowStatement.net_cash_from_financing_base },
          ],
          footerRow: {
            item: isAr ? "الرصيد النقدي الختامي" : "Closing Cash Balance",
            amount: currentReport.cashFlowStatement.closing_cash_base,
          },
        },
      ],
    });
  }

  function handleAddEliminationEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!newElimDesc.trim()) return;
    setEliminations((prev) => [
      ...prev,
      {
        description: newElimDesc.trim(),
        intercompany_revenue_expense_elimination_group:
          newElimRevExp || "0.0000",
        intercompany_receivable_payable_elimination_group:
          newElimArAp || "0.0000",
      },
    ]);
    setNewElimDesc("");
    setNewElimRevExp("0.0000");
    setNewElimArAp("0.0000");
  }

  function renderAccountStatementRow(line: StatementAccountLine) {
    const isSelected = drillDownAccountId === line.account_id;
    return (
      <tr
        key={line.account_id}
        onClick={() => setDrillDownAccountId(line.account_id)}
        className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-orange-50/70 ${isSelected ? "bg-orange-50 font-medium" : ""
          }`}
        title={
          isAr
            ? "اضغط لعرض القيود المحاسبية التفصيلية لهذا الحساب"
            : "Click to drill down to underlying posted journal lines"
        }
      >
        <td className="px-3 py-2 font-mono text-xs text-slate-600">
          {line.account_code}
        </td>
        <td className="px-3 py-2 text-sm text-slate-800">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="font-medium text-slate-900">{line.name_ar}</div>
              <div className="text-xs text-slate-500" dir="ltr">
                {line.name_en}
              </div>
            </div>
            <ArrowUpRight className="h-3.5 w-3.5 text-orange-500 opacity-75 shrink-0 mt-1" />
          </div>
        </td>
        <td className="px-3 py-2 text-end font-mono text-sm text-slate-900">
          {line.amount_base} {baseCurrency}
        </td>
      </tr>
    );
  }

  if (!activeCompanyId || !currentReport) {
    return (
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>
            {isAr
              ? "التقارير المالية والذكاء المالي"
              : "Financial Statements & Financial Intelligence"}
          </CardTitle>
          <CardDescription>
            {isAr
              ? "يرجى اختيار شركة نشطة لعرض القوائم المالية والتحليلات."
              : "Please select an active company to view financial statements and analytics."}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const {
    incomeStatement,
    balanceSheet,
    cashFlowStatement,
    changesInEquity,
    kpis,
  } = currentReport;

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Header Banner & Export Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-orange-600 text-white hover:bg-orange-700">
              {isAr ? "المرحلة 7 — الذكاء المالي" : "Phase 7 — Financial Intelligence"}
            </Badge>
            <Badge variant="outline" className="border-slate-300 font-mono">
              {activeCompany?.code} ({baseCurrency})
            </Badge>
            <Badge
              variant="outline"
              className={
                balanceSheet.isAccountingEquationBalanced
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-red-300 bg-red-50 text-red-800"
              }
            >
              {balanceSheet.isAccountingEquationBalanced
                ? isAr
                  ? "معادلة الميزانية متزنة 100% (الأصول = الالتزامات + حقوق الملكية)"
                  : "Accounting Equation Balanced (Assets = Liabilities + Equity)"
                : isAr
                  ? "تحذير: فرق في معادلة الميزانية"
                  : "Equation Variance Detected"}
            </Badge>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {isAr
              ? "منصة القوائم المالية الختامية والذكاء المالي المتقدم"
              : "Statutory Financial Statements & Financial Intelligence Suite"}
          </h1>
          <p className="text-sm text-slate-600">
            {isAr
              ? "جميع الأرقام مشتقة لحظياً بدقة عشرية كاملة من قيود اليومية المرحّلة فعلياً مع إمكانية التتبع التفصيلي (Drill-Down) لكل حساب."
              : "100% derived in real time from posted General Ledger entries using exact fixed-point decimal math with full transaction drill-down."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportToExcelCsv}
            className="gap-1.5 border-slate-300"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {isAr ? "تصدير إلى Excel (.xlsx)" : "Export Excel (.xlsx)"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrintPdf}
            className="gap-1.5 border-slate-300"
          >
            <Printer className="h-4 w-4 text-slate-700" />
            {isAr ? "تصدير PDF رسمي" : "Export Branded PDF"}
          </Button>
        </div>
      </div>

      {/* Multi-Dimensional Filter Bar */}
      <Card className="border-slate-200 bg-slate-50/60 print:hidden">
        <CardContent className="pt-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-700 uppercase">
              <Filter className="h-3.5 w-3.5 text-orange-600" />
              {isAr
                ? "فلاتر التحليل المالي متعدد الأبعاد"
                : "Multi-Dimensional Financial Filters"}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-slate-600"
              onClick={() => {
                setSelectedPeriodId("all");
                setComparePeriodId("none");
                setSelectedBranchId("all");
                setSelectedCostCenterId("all");
                setSelectedProjectId("all");
                setFromDate("");
                setToDate("");
              }}
            >
              {isAr ? "إعادة تعيين الفلاتر" : "Reset Filters"}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {isAr ? "الفترة المالية" : "Fiscal Period"}
              </label>
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="all">
                  {isAr ? "كل الفترات المالية" : "All Fiscal Periods"}
                </option>
                {accountingSnapshot.fiscalPeriods.map((fp) => (
                  <option key={fp.id} value={fp.id}>
                    {isAr ? fp.name_ar : fp.name_en} ({fp.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {isAr ? "فترة المقارنة (السابقة)" : "Comparative Period"}
              </label>
              <select
                value={comparePeriodId}
                onChange={(e) => setComparePeriodId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="none">
                  {isAr ? "بدون فترة مقارنة" : "None"}
                </option>
                {accountingSnapshot.fiscalPeriods.map((fp) => (
                  <option key={fp.id} value={fp.id}>
                    {isAr ? fp.name_ar : fp.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {isAr ? "الفرع" : "Branch"}
              </label>
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="all">
                  {isAr ? "كل الفروع" : "All Branches"}
                </option>
                {accountingSnapshot.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {isAr ? b.name_ar : b.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {isAr ? "مركز التكلفة" : "Cost Center"}
              </label>
              <select
                value={selectedCostCenterId}
                onChange={(e) => setSelectedCostCenterId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="all">
                  {isAr ? "كل مراكز التكلفة" : "All Cost Centers"}
                </option>
                {accountingSnapshot.costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {isAr ? "المشروع" : "Project"}
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="all">
                  {isAr ? "كل المشاريع" : "All Projects"}
                </option>
                {accountingSnapshot.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {isAr ? p.name_ar : p.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  {isAr ? "من تاريخ" : "From Date"}
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  {isAr ? "إلى تاريخ" : "To Date"}
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              {isAr ? "إجمالي الإيرادات ونمو الإيرادات" : "Total Revenue & Growth"}
            </CardDescription>
            <CardTitle className="font-mono text-xl text-slate-900">
              {kpis.revenue_base} {baseCurrency}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            {kpis.revenue_growth_pct !== null ? (
              <span className="font-semibold text-emerald-700">
                {isAr ? "معدل النمو: " : "Revenue Growth: "}
                {kpis.revenue_growth_pct}%
              </span>
            ) : (
              <span>
                {isAr
                  ? "اختر فترة مقارنة لحساب نسبة النمو"
                  : "Select a comparative period for growth %"}
              </span>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              {isAr
                ? "مجمل الربح وهامش مجمل الربح"
                : "Gross Profit & Gross Margin"}
            </CardDescription>
            <CardTitle className="font-mono text-xl text-slate-900">
              {kpis.gross_profit_base} {baseCurrency}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            <span className="font-semibold text-orange-700">
              {isAr ? "هامش مجمل الربح: " : "Gross Margin: "}
              {kpis.gross_profit_margin_pct}%
            </span>{" "}
            |{" "}
            <span>
              {isAr ? "هامش التشغيل: " : "Operating Margin: "}
              {kpis.operating_margin_pct}%
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              {isAr ? "صافي الربح وهامش الصافي" : "Net Profit & Net Margin"}
            </CardDescription>
            <CardTitle className="font-mono text-xl text-slate-900">
              {kpis.net_profit_base} {baseCurrency}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            <span className="font-semibold text-emerald-700">
              {isAr ? "هامش صافي الربح: " : "Net Profit Margin: "}
              {kpis.net_profit_margin_pct}%
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              {isAr
                ? "رأس المال العامل ونسب السيولة"
                : "Working Capital & Liquidity Ratios"}
            </CardDescription>
            <CardTitle className="font-mono text-xl text-slate-900">
              {kpis.working_capital_base} {baseCurrency}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            <span>
              {isAr ? "التداول: " : "Current Ratio: "}
              <strong>{kpis.current_ratio ?? "N/A"}x</strong>
            </span>{" "}
            |{" "}
            <span>
              {isAr ? "السيولة السريعة: " : "Quick Ratio: "}
              <strong>{kpis.quick_ratio ?? "N/A"}x</strong>
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 print:hidden">
        <Button
          variant={activeTab === "statements" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("statements")}
          className={
            activeTab === "statements"
              ? "bg-orange-600 text-white hover:bg-orange-700"
              : ""
          }
        >
          <Scale className="me-1.5 h-4 w-4" />
          {isAr
            ? "1. القوائم المالية الختامية (4 قوائم)"
            : "1. Statutory Financial Statements"}
        </Button>

        <Button
          variant={activeTab === "analytics" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("analytics")}
          className={
            activeTab === "analytics"
              ? "bg-orange-600 text-white hover:bg-orange-700"
              : ""
          }
        >
          <LineChartIcon className="me-1.5 h-4 w-4" />
          {isAr
            ? "2. التحليلات المالية والرسوم البيانية التفاعلية"
            : "2. Financial Analytics & Interactive Charts"}
        </Button>

        <Button
          variant={activeTab === "comparative-forecast" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("comparative-forecast")}
          className={
            activeTab === "comparative-forecast"
              ? "bg-orange-600 text-white hover:bg-orange-700"
              : ""
          }
        >
          <GitCompare className="me-1.5 h-4 w-4" />
          {isAr
            ? "3. القوائم المقارنة والتنبؤ المالي (Forecasting)"
            : "3. Comparative Statements & Forecasting"}
        </Button>

        <Button
          variant={activeTab === "consolidation" ? "default" : "outline"}
          size="sm"
          onClick={() => setActiveTab("consolidation")}
          className={
            activeTab === "consolidation"
              ? "bg-orange-600 text-white hover:bg-orange-700"
              : ""
          }
        >
          <Layers className="me-1.5 h-4 w-4" />
          {isAr
            ? "4. التجميع المالي للمجموعة واستبعادات الأطراف ذات العلاقة"
            : "4. Controlled Group Consolidation & Eliminations"}
        </Button>
      </div>

      {/* Interactive Drill-Down Panel (shown whenever an account is clicked) */}
      {drillDownAccountId && (
        <Card className="border-2 border-orange-400 bg-orange-50/40 shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <Badge className="mb-1 bg-orange-600 text-white">
                {isAr
                  ? "تتبع القيود المحاسبية المرحّلة (Drill-Down)"
                  : "Underlying Posted General Ledger Transactions Drill-Down"}
              </Badge>
              <CardTitle className="text-base text-slate-900">
                {drillDownAccountInfo
                  ? `${drillDownAccountInfo.account_code} — ${formatBilingualAccountName(
                      drillDownAccountInfo,
                      locale
                    )}`
                  : drillDownAccountId}
              </CardTitle>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDrillDownAccountId(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {drillDownTransactions.length === 0 ? (
              <p className="text-xs text-slate-600">
                {isAr
                  ? "لا توجد سطور قيود مرحّلة مطابقة للفلاتر الحالية."
                  : "No posted journal lines match the active filters."}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "رقم القيد" : "Entry #"}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "تاريخ الترحيل" : "Posting Date"}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "المصدر" : "Source Module"}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "البيان" : "Description"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? `مدين (${baseCurrency})` : `Debit (${baseCurrency})`}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? `دائن (${baseCurrency})` : `Credit (${baseCurrency})`}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {drillDownTransactions.map((tx) => (
                      <tr
                        key={tx.line_id}
                        onClick={() => setSelectedJournalNumber(tx.entry_number)}
                        className="group cursor-pointer border-b border-slate-100 hover:bg-orange-50/50 transition-colors"
                        title={
                          isAr
                            ? "اضغط لعرض كامل تفاصيل قيد اليومية"
                            : "Click to inspect full journal voucher details"
                        }
                      >
                        <td className="px-3 py-2 font-mono font-semibold text-orange-700 group-hover:underline">
                          {tx.entry_number}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">
                          {tx.posting_date}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant="outline" className="text-[10px]">
                            {tx.source_module}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-800">
                          {tx.description}
                        </td>
                        <td className="px-3 py-2 text-end font-mono text-emerald-700">
                          {tx.base_debit}
                        </td>
                        <td className="px-3 py-2 text-end font-mono text-slate-900">
                          {tx.base_credit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 1: STATUTORY FINANCIAL STATEMENTS */}
      {activeTab === "statements" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. INCOME STATEMENT */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900">
                    {isAr
                      ? "قائمة الدخل (الأرباح والخسائر)"
                      : "Income Statement (Statement of Profit or Loss)"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "اضغط على أي حساب لعرض القيود التفصيلية (Drill-Down)"
                      : "Click any account row to drill down into posted journal lines"}
                  </CardDescription>
                </div>
                <Badge variant="outline" className="font-mono">
                  {baseCurrency}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="overflow-x-auto">
                <table className="w-full text-start">
                  <tbody>
                    {/* Revenue */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "الإيرادات التشغيلية" : "Operating Revenue"}
                      </td>
                    </tr>
                    {incomeStatement.revenue_lines.map(renderAccountStatementRow)}
                    <tr className="border-b border-slate-200 bg-emerald-50/50 font-semibold">
                      <td colSpan={2} className="px-3 py-2 text-sm text-slate-900">
                        {isAr ? "إجمالي الإيرادات" : "Total Revenue"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-sm text-emerald-800">
                        {incomeStatement.total_revenue_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* COGS */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr
                          ? "تكلفة المبيعات / الإيرادات (COGS)"
                          : "Cost of Goods / Services Sold (COGS)"}
                      </td>
                    </tr>
                    {incomeStatement.cogs_lines.map(renderAccountStatementRow)}
                    <tr className="border-b border-slate-200 font-medium">
                      <td colSpan={2} className="px-3 py-2 text-sm text-slate-700">
                        {isAr ? "إجمالي تكلفة المبيعات" : "Total COGS"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-sm text-slate-800">
                        ({incomeStatement.total_cogs_base}) {baseCurrency}
                      </td>
                    </tr>

                    {/* Gross Profit */}
                    <tr className="border-b-2 border-slate-300 bg-orange-50/60 font-bold">
                      <td colSpan={2} className="px-3 py-2.5 text-sm text-slate-900">
                        {isAr ? "مجمل الربح" : "Gross Profit"}{" "}
                        <span className="text-xs font-normal text-slate-600">
                          ({incomeStatement.gross_profit_margin_pct}%)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-sm text-orange-800">
                        {incomeStatement.gross_profit_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* Operating Expenses */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "المصروفات التشغيلية" : "Operating Expenses"}
                      </td>
                    </tr>
                    {incomeStatement.expense_lines.map(renderAccountStatementRow)}
                    <tr className="border-b border-slate-200 font-medium">
                      <td colSpan={2} className="px-3 py-2 text-sm text-slate-700">
                        {isAr
                          ? "إجمالي المصروفات التشغيلية"
                          : "Total Operating Expenses"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-sm text-slate-800">
                        ({incomeStatement.total_operating_expenses_base}){" "}
                        {baseCurrency}
                      </td>
                    </tr>

                    {/* Net Profit */}
                    <tr className="bg-slate-900 font-bold text-white">
                      <td colSpan={2} className="px-3 py-3 text-sm">
                        {isAr
                          ? "صافي الربح / (الخسارة) للفترة"
                          : "Net Profit / (Loss) for the Period"}{" "}
                        <span className="text-xs font-normal text-orange-300">
                          ({incomeStatement.net_profit_margin_pct}%)
                        </span>
                      </td>
                      <td className="px-3 py-3 text-end font-mono text-sm text-orange-300">
                        {incomeStatement.net_profit_base} {baseCurrency}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* 2. BALANCE SHEET */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900">
                    {isAr
                      ? "قائمة المركز المالي (الميزانية العمومية)"
                      : "Balance Sheet (Statement of Financial Position)"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "الأصول = الالتزامات + حقوق الملكية (شاملاً صافي ربح الفترة)"
                      : "Assets = Liabilities + Equity (including unclosed current period net profit)"}
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={
                    balanceSheet.isAccountingEquationBalanced
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-red-300 bg-red-50 text-red-800"
                  }
                >
                  {balanceSheet.isAccountingEquationBalanced
                    ? isAr
                      ? "متزنة"
                      : "Balanced"
                    : isAr
                      ? "غير متزنة"
                      : "Unbalanced"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="overflow-x-auto">
                <table className="w-full text-start">
                  <tbody>
                    {/* Current Assets */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "الأصول المتداولة" : "Current Assets"}
                      </td>
                    </tr>
                    {balanceSheet.current_assets.map(renderAccountStatementRow)}
                    <tr className="border-b border-slate-200 font-medium">
                      <td colSpan={2} className="px-3 py-2 text-xs text-slate-700">
                        {isAr ? "إجمالي الأصول المتداولة" : "Total Current Assets"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-xs text-slate-900">
                        {balanceSheet.total_current_assets_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* Non-Current Assets */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "الأصول غير المتداولة" : "Non-Current Assets"}
                      </td>
                    </tr>
                    {balanceSheet.non_current_assets.map(
                      renderAccountStatementRow
                    )}
                    <tr className="border-b border-slate-200 font-medium">
                      <td colSpan={2} className="px-3 py-2 text-xs text-slate-700">
                        {isAr
                          ? "إجمالي الأصول غير المتداولة"
                          : "Total Non-Current Assets"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-xs text-slate-900">
                        {balanceSheet.total_non_current_assets_base}{" "}
                        {baseCurrency}
                      </td>
                    </tr>

                    {/* Total Assets */}
                    <tr className="border-b-2 border-slate-300 bg-emerald-50/70 font-bold">
                      <td colSpan={2} className="px-3 py-2.5 text-sm text-slate-900">
                        {isAr ? "إجمالي الأصول" : "TOTAL ASSETS"}
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-sm text-emerald-900">
                        {balanceSheet.total_assets_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* Liabilities */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "الالتزامات المتداولة" : "Current Liabilities"}
                      </td>
                    </tr>
                    {balanceSheet.current_liabilities.map(
                      renderAccountStatementRow
                    )}
                    {balanceSheet.non_current_liabilities.map(
                      renderAccountStatementRow
                    )}
                    <tr className="border-b border-slate-200 font-semibold">
                      <td colSpan={2} className="px-3 py-2 text-xs text-slate-800">
                        {isAr ? "إجمالي الالتزامات" : "Total Liabilities"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-xs text-slate-900">
                        {balanceSheet.total_liabilities_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* Equity */}
                    <tr className="bg-slate-50">
                      <td
                        colSpan={3}
                        className="px-3 py-1.5 text-xs font-bold tracking-wider text-slate-700 uppercase"
                      >
                        {isAr ? "حقوق الملكية" : "Shareholders' Equity"}
                      </td>
                    </tr>
                    {balanceSheet.equity_accounts.map(renderAccountStatementRow)}
                    <tr className="border-b border-slate-100 bg-orange-50/30">
                      <td className="px-3 py-2 font-mono text-xs text-slate-500">
                        RET-CURR
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-700">
                        {isAr
                          ? "صافي ربح / (خسارة) الفترة الجارية"
                          : "Current Period Unclosed Net Income"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-xs text-slate-900">
                        {balanceSheet.current_period_net_profit_base}{" "}
                        {baseCurrency}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-200 font-semibold">
                      <td colSpan={2} className="px-3 py-2 text-xs text-slate-800">
                        {isAr ? "إجمالي حقوق الملكية" : "Total Equity"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-xs text-slate-900">
                        {balanceSheet.total_equity_base} {baseCurrency}
                      </td>
                    </tr>

                    {/* Total Liabilities + Equity */}
                    <tr className="bg-slate-900 font-bold text-white">
                      <td colSpan={2} className="px-3 py-3 text-sm">
                        {isAr
                          ? "إجمالي الالتزامات وحقوق الملكية"
                          : "TOTAL LIABILITIES & EQUITY"}
                      </td>
                      <td className="px-3 py-3 text-end font-mono text-sm text-orange-300">
                        {balanceSheet.total_liabilities_and_equity_base}{" "}
                        {baseCurrency}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* 3. CASH FLOW STATEMENT */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900">
                    {isAr ? "قائمة التدفقات النقدية" : "Cash Flow Statement"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "مطابقة 100% مع أرصدة النقدية والبنوك في المركز المالي"
                      : "Reconciled directly to Balance Sheet Cash & Bank balances"}
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={
                    cashFlowStatement.isReconciledToBalanceSheet
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-amber-300 bg-amber-50 text-amber-800"
                  }
                >
                  {cashFlowStatement.isReconciledToBalanceSheet
                    ? isAr
                      ? "مطابق للميزانية"
                      : "Reconciled to Balance Sheet"
                    : isAr
                      ? "تحت التسوية"
                      : "Pending"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <table className="w-full text-start text-sm">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "الرصيد النقدي الافتتاحي"
                        : "Opening Cash & Bank Balance"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono">
                      {cashFlowStatement.opening_cash_base} {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "المقبوضات النقدية التشغيلية"
                        : "Operating Cash Inflows"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-emerald-700">
                      +{cashFlowStatement.operating_cash_inflows_base}{" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "المدفوعات النقدية التشغيلية"
                        : "Operating Cash Outflows"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-red-700">
                      ({cashFlowStatement.operating_cash_outflows_base}){" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold">
                    <td className="px-3 py-2 text-slate-900">
                      {isAr
                        ? "صافي التدفقات النقدية من الأنشطة التشغيلية"
                        : "Net Cash from Operating Activities"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono">
                      {cashFlowStatement.net_cash_from_operating_base}{" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "صافي التدفقات النقدية من الأنشطة الاستثمارية"
                        : "Net Cash from Investing Activities"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono">
                      {cashFlowStatement.net_cash_from_investing_base}{" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "صافي التدفقات النقدية من الأنشطة التمويلية"
                        : "Net Cash from Financing Activities"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono">
                      {cashFlowStatement.net_cash_from_financing_base}{" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="bg-slate-900 font-bold text-white">
                    <td className="px-3 py-3">
                      {isAr
                        ? "الرصيد النقدي الختامي"
                        : "Closing Cash & Bank Balance"}
                    </td>
                    <td className="px-3 py-3 text-end font-mono text-orange-300">
                      {cashFlowStatement.closing_cash_base} {baseCurrency}
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* 4. STATEMENT OF CHANGES IN EQUITY */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="border-b border-slate-100 pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base text-slate-900">
                    {isAr
                      ? "قائمة التغيرات في حقوق الملكية"
                      : "Statement of Changes in Equity"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "حركة رأس المال والأرباح المحتجزة وصافي ربح الفترة"
                      : "Roll-forward of Opening Equity, Capital Additions, Net Profit, and Withdrawals"}
                  </CardDescription>
                </div>
                <Badge
                  variant="outline"
                  className={
                    changesInEquity.isReconciledToBalanceSheet
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-amber-300 bg-amber-50 text-amber-800"
                  }
                >
                  {changesInEquity.isReconciledToBalanceSheet
                    ? isAr
                      ? "مطابق للميزانية"
                      : "Reconciled to Balance Sheet"
                    : isAr
                      ? "تحت التسوية"
                      : "Pending"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <table className="w-full text-start text-sm">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "رصيد حقوق الملكية الافتتاحي"
                        : "Opening Equity Balance"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono">
                      {changesInEquity.opening_equity_base} {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "إضافات رأس المال والاحتياطيات"
                        : "Capital Contributions & Additions"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-emerald-700">
                      +{changesInEquity.capital_additions_base} {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "صافي ربح / (خسارة) الفترة"
                        : "Current Period Net Profit / (Loss)"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-orange-700">
                      {changesInEquity.current_period_net_profit_base}{" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="px-3 py-2 text-slate-700">
                      {isAr
                        ? "التوزيعات والمسحوبات"
                        : "Dividends & Owner Withdrawals"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-red-700">
                      ({changesInEquity.dividends_or_withdrawals_base}){" "}
                      {baseCurrency}
                    </td>
                  </tr>
                  <tr className="bg-slate-900 font-bold text-white">
                    <td className="px-3 py-3">
                      {isAr
                        ? "رصيد حقوق الملكية الختامي"
                        : "Closing Total Equity"}
                    </td>
                    <td className="px-3 py-3 text-end font-mono text-orange-300">
                      {changesInEquity.closing_equity_base} {baseCurrency}
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: FINANCIAL ANALYTICS & INTERACTIVE CHARTS */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Period Revenue vs Expenses vs Net Profit Chart */}
            <Card className="border-slate-200 bg-white">
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr
                    ? "اتجاهات الإيرادات والمصروفات وصافي الربح حسب الفترة"
                    : "Revenue, Expense & Net Profit Trends by Period"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {isAr
                    ? "بيانات فعلية مرحّلة من الأستاذ العام لكل فترة محاسبية"
                    : "Actual posted General Ledger performance across fiscal periods"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {periodHistoricalActuals.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {isAr
                      ? "لا توجد قيود مرحّلة مرتبطة بفترات محاسبية لعرض الرسم البياني."
                      : "No period-linked posted entries available to chart."}
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={periodHistoricalActuals}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey={isAr ? "name_ar" : "name_en"}
                          tick={{ fontSize: 11 }}
                        />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="revenue_num"
                          name={isAr ? "الإيرادات" : "Revenue"}
                          fill="#10b981"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="expense_num"
                          name={isAr ? "المصروفات" : "Expenses"}
                          fill="#f97316"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="net_profit_num"
                          name={isAr ? "صافي الربح" : "Net Profit"}
                          fill="#0f172a"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Expense Trends & Interactive Account Drill-Down Chart */}
            <Card className="border-slate-200 bg-white">
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr
                    ? "تحليل هيكل المصروفات وتكلفة المبيعات (تفاعلي مع Drill-Down)"
                    : "Expense & COGS Breakdown (Click Bar to Drill Down)"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {isAr
                    ? "اضغط على أي عمود في الرسم البياني لفتح القيود المحاسبية التفصيلية للحساب"
                    : "Click any bar to inspect the underlying posted journal lines for that expense account"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {expenseChartData.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {isAr
                      ? "لا توجد مصروفات مرحّلة ضمن الفلاتر المختارة."
                      : "No posted expenses in the current filter selection."}
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={expenseChartData}
                        onClick={(state) => {
                          const payload =
                            state?.activePayload?.[0]?.payload as
                            | { account_id?: string }
                            | undefined;
                          if (payload?.account_id) {
                            setDrillDownAccountId(payload.account_id);
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="account_code" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="amount"
                          name={
                            isAr
                              ? `المبلغ (${baseCurrency})`
                              : `Amount (${baseCurrency})`
                          }
                          fill="#ea580c"
                          cursor="pointer"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Project Profitability, Break-Even & Cost Center Intelligence */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 bg-white">
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr
                    ? "ربحية المشاريع، هامش المساهمة، ونقطة التعادل (Break-Even)"
                    : "Project Profitability, Contribution Margin & Break-Even Analysis"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="px-2.5 py-2 text-start">
                          {isAr ? "المشروع" : "Project"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "الإيراد" : "Revenue"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "إجمالي التكلفة" : "Total Cost"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "هامش المساهمة" : "Contribution Margin"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "نقطة التعادل" : "Break-Even Revenue"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "ربح التشغيل" : "Operating Profit"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {costSnapshot.projectProfitability.map((row) => (
                        <tr
                          key={row.project.id}
                          className="border-b border-slate-100"
                        >
                          <td className="px-2.5 py-2 font-medium text-slate-900">
                            {row.project.code} —{" "}
                            {isAr ? row.project.name_ar : row.project.name_en}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono">
                            {row.metrics.revenue_base}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono">
                            {row.metrics.total_cost_base}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono text-emerald-700">
                            {row.metrics.contribution_margin_base} (
                            {row.metrics.contribution_margin_ratio_pct}%)
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono text-orange-700">
                            {row.metrics.break_even_revenue_base ?? "N/A"}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono font-semibold">
                            {row.metrics.operating_profit_base}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr
                    ? "أداء مراكز التكلفة والموازنة التقديرية مقابل الفعلي"
                    : "Cost Center Performance & Budget vs. Actual"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="px-2.5 py-2 text-start">
                          {isAr ? "مركز التكلفة" : "Cost Center"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "مباشر" : "Direct Cost"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "غير مباشر" : "Indirect Overhead"}
                        </th>
                        <th className="px-2.5 py-2 text-end">
                          {isAr ? "الإجمالي الصافي" : "Total Net Cost"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {costSnapshot.costCenterPerformance.map((cc) => {
                        const directSum = formatBigIntToDecimal(
                          parseDecimalToBigInt(
                            cc.direct_material_base,
                            MONEY_DECIMALS
                          ) +
                          parseDecimalToBigInt(
                            cc.direct_labor_base,
                            MONEY_DECIMALS
                          ) +
                          parseDecimalToBigInt(
                            cc.direct_other_base,
                            MONEY_DECIMALS
                          ),
                          MONEY_DECIMALS
                        );
                        return (
                          <tr
                            key={cc.cost_center_id}
                            className="border-b border-slate-100"
                          >
                            <td className="px-2.5 py-2 font-medium text-slate-900">
                              {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                            </td>
                            <td className="px-2.5 py-2 text-end font-mono">
                              {directSum}
                            </td>
                            <td className="px-2.5 py-2 text-end font-mono">
                              {cc.indirect_overhead_base}
                            </td>
                            <td className="px-2.5 py-2 text-end font-mono font-semibold">
                              {cc.total_net_cost_base}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: COMPARATIVE STATEMENTS & FORECASTING */}
      {activeTab === "comparative-forecast" && (
        <div className="space-y-6">
          {/* Comparative Financial Statements */}
          <Card className="border-slate-200 bg-white">
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "القوائم المالية المقارنة وتحليل الانحرافات بين الفترات"
                  : "Comparative Financial Statements (Period-over-Period Variance)"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "اختر (فترة المقارنة) من شريط الفلاتر العلوي لمقارنة الفترة الحالية بالفترة السابقة"
                  : "Select a Comparative Period in the filter bar above to compare Current vs. Prior Period"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {comparativeRows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
                  {isAr
                    ? "يرجى اختيار (فترة المقارنة) من شريط الفلاتر العلوي لتفعيل جدول المقارنة."
                    : "Please select a Comparative Period in the filter bar above to view period-over-period variances."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="px-3 py-2 text-start">
                          {isAr ? "البند المالي" : "Financial Metric"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "الفترة الحالية" : "Current Period"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "فترة المقارنة" : "Prior Period"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "التغير المطلق" : "Absolute Change"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr ? "نسبة التغير %" : "Change %"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparativeRows.map((r) => (
                        <tr
                          key={r.metric_key}
                          className="border-b border-slate-100"
                        >
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {isAr ? r.label_ar : r.label_en}
                          </td>
                          <td className="px-3 py-2 text-end font-mono">
                            {r.current_period_base} {baseCurrency}
                          </td>
                          <td className="px-3 py-2 text-end font-mono text-slate-600">
                            {r.prior_period_base} {baseCurrency}
                          </td>
                          <td className="px-3 py-2 text-end font-mono font-semibold">
                            {r.absolute_change_base} {baseCurrency}
                          </td>
                          <td className="px-3 py-2 text-end font-mono">
                            {r.percentage_change_pct !== null
                              ? `${r.percentage_change_pct}%`
                              : "N/A"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Deterministic Financial Forecasting */}
          <Card className="border-2 border-indigo-200 bg-white">
            <CardHeader className="border-b border-indigo-100 bg-indigo-50/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="mb-1 flex items-center gap-2">
                    <Badge className="bg-indigo-600 text-white">
                      <Sparkles className="me-1 h-3 w-3" />
                      {isAr
                        ? "تقديرات مستقبلية — ليست نتائج فعلية مرحّلة"
                        : "FORECAST (ESTIMATE) — NOT ACTUAL POSTED RESULTS"}
                    </Badge>
                  </div>
                  <CardTitle className="text-base text-slate-900">
                    {isAr
                      ? "التنبؤ المالي بالإيرادات والمصروفات للفترة القادمة"
                      : "Deterministic Revenue & Expense Forecasting"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "يعتمد على المتوسط التاريخي للفترات المحاسبية المرحّلة فعلياً مع افتراضات نمو شفافة قابلة للتعديل"
                      : "Computed from historical posted period averages and explicit, transparent growth assumptions"}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      {isAr
                        ? "افتراض نمو الإيرادات (%)"
                        : "Assumed Revenue Growth (%)"}
                    </label>
                    <Input
                      type="text"
                      value={assumedRevGrowthPct}
                      onChange={(e) => setAssumedRevGrowthPct(e.target.value)}
                      className="h-8 w-28 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600">
                      {isAr
                        ? "افتراض نمو المصروفات (%)"
                        : "Assumed Expense Growth (%)"}
                    </label>
                    <Input
                      type="text"
                      value={assumedExpGrowthPct}
                      onChange={(e) => setAssumedExpGrowthPct(e.target.value)}
                      className="h-8 w-28 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {!forecastPoint ? (
                <p className="text-xs text-slate-600">
                  {isAr
                    ? "لا توجد فترات تاريخية مرحّلة كافية لحساب التوقعات المالية."
                    : "Insufficient historical posted periods to compute a forecast."}
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-3">
                      <div className="text-xs text-slate-600">
                        {isAr
                          ? "الإيرادات المتوقعة (تقديري)"
                          : "Projected Revenue (Forecast)"}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-indigo-900">
                        {forecastPoint.projected_revenue_base} {baseCurrency}
                      </div>
                    </div>

                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-3">
                      <div className="text-xs text-slate-600">
                        {isAr
                          ? "المصروفات المتوقعة (تقديري)"
                          : "Projected Expenses (Forecast)"}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-indigo-900">
                        {forecastPoint.projected_expense_base} {baseCurrency}
                      </div>
                    </div>

                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 p-3">
                      <div className="text-xs text-slate-600">
                        {isAr
                          ? "صافي الربح المتوقع (تقديري)"
                          : "Projected Net Profit (Forecast)"}
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-indigo-900">
                        {forecastPoint.projected_net_profit_base} {baseCurrency}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900">
                      {isAr
                        ? "منهجية التوقع والافتراضات الموثقة:"
                        : "Documented Forecast Methodology & Assumptions:"}
                    </div>
                    <p className="mt-1">
                      {isAr
                        ? forecastPoint.assumptions.methodology_ar
                        : forecastPoint.assumptions.methodology_en}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-slate-600">
                      <span>
                        {isAr ? "عدد الفترات الفعلية:" : "Historical Periods:"}{" "}
                        {forecastPoint.assumptions.historical_periods_count}
                      </span>
                      <span>
                        {isAr ? "متوسط الإيراد الفعلي:" : "Historical Avg Rev:"}{" "}
                        {forecastPoint.assumptions.historical_avg_revenue_base}{" "}
                        {baseCurrency}
                      </span>
                      <span>
                        {isAr
                          ? "متوسط المصروف الفعلي:"
                          : "Historical Avg Exp:"}{" "}
                        {forecastPoint.assumptions.historical_avg_expense_base}{" "}
                        {baseCurrency}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: CONTROLLED GROUP CONSOLIDATION & INTERCOMPANY ELIMINATIONS */}
      {activeTab === "consolidation" && (
        <div className="space-y-6">
          {/* Governance Banner */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="space-y-1">
              <div className="font-bold">
                {isAr
                  ? "ضوابط التجميع المالي للمجموعة واستبعادات المعاملات البينية (Controlled Group Consolidation)"
                  : "Controlled Multi-Company Consolidation & Intercompany Elimination Governance"}
              </div>
              <p>
                {isAr
                  ? "وفقاً للمعايير المحاسبية، لا يجوز جمع أرصدة الشركات معاً بشكل أعمى وتسميتها قوائم موحدة. يفصل هذا النظام بصرامة بين: (1) الأرصدة المستقلة لكل شركة وتحويل العملة بسعر صرف صريح، (2) التجميع الإداري قبل الاستبعادات، و(3) قيود استبعاد المعاملات والأرصدة البينية للوصول إلى الأرقام الموحدة."
                  : "Legal consolidation, currency translation, and intercompany eliminations are strictly separated. This engine translates standalone entity balances at explicit FX rates, reports Pre-Elimination Management Aggregation with an explicit warning, and applies controlled Intercompany Elimination entries."}
              </p>
            </div>
          </div>

          {/* Stage 1: Standalone Entities & FX Translation */}
          <Card className="border-slate-200 bg-white">
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? `المرحلة 1: الشركات المستقلة وتحويل العملة إلى عملة تقرير المجموعة (${groupReportingCurrency})`
                  : `Stage 1: Standalone Entity Balances & Translation to Group Currency (${groupReportingCurrency})`}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "الشركة" : "Company"}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "العملة الأساسية" : "Entity Currency"}
                      </th>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "سعر التحويل للمجموعة" : "Translation Rate"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? "الأصول المحولة" : "Translated Assets"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? "الالتزامات المحولة" : "Translated Liabilities"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? "حقوق الملكية المحولة" : "Translated Equity"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? "الإيرادات المحولة" : "Translated Revenue"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr ? "صافي الربح المحول" : "Translated Net Profit"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {consolidationReport.entities_translated.map((ent) => (
                      <tr
                        key={ent.company_id}
                        className="border-b border-slate-100"
                      >
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {ent.company_code} —{" "}
                          {isAr ? ent.company_name_ar : ent.company_name_en}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {ent.original_currency}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="text"
                            value={
                              entityRates[ent.company_id] ??
                              ent.translation_rate
                            }
                            onChange={(e) =>
                              setEntityRates((prev) => ({
                                ...prev,
                                [ent.company_id]: e.target.value,
                              }))
                            }
                            className="h-7 w-28 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-end font-mono">
                          {ent.translated_assets_group}
                        </td>
                        <td className="px-3 py-2 text-end font-mono">
                          {ent.translated_liabilities_group}
                        </td>
                        <td className="px-3 py-2 text-end font-mono">
                          {ent.translated_equity_group}
                        </td>
                        <td className="px-3 py-2 text-end font-mono">
                          {ent.translated_revenue_group}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-semibold">
                          {ent.translated_net_profit_group}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Stage 2: Controlled Intercompany Eliminations */}
          <Card className="border-slate-200 bg-white">
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "المرحلة 2: قيود استبعاد المعاملات والأرصدة البينية (Intercompany Eliminations)"
                  : "Stage 2: Controlled Intercompany Elimination Entries"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "أدخل استبعادات المبيعات/المشتريات البينية واستبعادات الذمم المدينة/الدائنة البينية بين شركات المجموعة"
                  : "Record explicit intercompany revenue/expense and receivable/payable eliminations"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleAddEliminationEntry}
                className="grid grid-cols-1 gap-3 sm:grid-cols-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    {isAr ? "بيان قيد الاستبعاد" : "Elimination Description"}
                  </label>
                  <Input
                    value={newElimDesc}
                    onChange={(e) => setNewElimDesc(e.target.value)}
                    placeholder={
                      isAr
                        ? "مثال: استبعاد مبيعات بينية شركة A وشركة B"
                        : "e.g. Eliminate IC management fee A -> B"
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    {isAr
                      ? `استبعاد إيرادات/مصروفات بينية (${groupReportingCurrency})`
                      : `IC Revenue/Expense Elimination (${groupReportingCurrency})`}
                  </label>
                  <Input
                    value={newElimRevExp}
                    onChange={(e) => setNewElimRevExp(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    {isAr
                      ? `استبعاد ذمم مدينة/دائنة بينية (${groupReportingCurrency})`
                      : `IC AR/AP Balance Elimination (${groupReportingCurrency})`}
                  </label>
                  <Input
                    value={newElimArAp}
                    onChange={(e) => setNewElimArAp(e.target.value)}
                    className="h-8 font-mono text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="submit"
                    size="sm"
                    className="bg-orange-600 text-white hover:bg-orange-700"
                  >
                    {isAr ? "إضافة قيد استبعاد" : "Add Elimination Entry"}
                  </Button>
                </div>
              </form>

              {eliminations.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50">
                      <tr>
                        <th className="px-3 py-2 text-start">
                          {isAr ? "البيان" : "Description"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr
                            ? "استبعاد إيراد/مصروف"
                            : "IC Revenue/Expense Eliminated"}
                        </th>
                        <th className="px-3 py-2 text-end">
                          {isAr
                            ? "استبعاد أصول/التزامات بينية"
                            : "IC Receivable/Payable Eliminated"}
                        </th>
                        <th className="px-3 py-2 text-end"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {eliminations.map((el, idx) => (
                        <tr key={idx} className="border-b border-slate-100">
                          <td className="px-3 py-2">{el.description}</td>
                          <td className="px-3 py-2 text-end font-mono text-red-700">
                            ({el.intercompany_revenue_expense_elimination_group})
                          </td>
                          <td className="px-3 py-2 text-end font-mono text-red-700">
                            (
                            {
                              el.intercompany_receivable_payable_elimination_group
                            }
                            )
                          </td>
                          <td className="px-3 py-2 text-end">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setEliminations((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Stage 3: Pre-Elimination vs. Post-Elimination Consolidated Summary */}
          <Card className="border-slate-200 bg-white">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {isAr
                    ? "المرحلة 3: مقارنة التجميع الإداري (قبل الاستبعاد) مع القوائم الموحدة (بعد الاستبعاد)"
                    : "Stage 3: Pre-Elimination Aggregation vs. Post-Elimination Consolidated Totals"}
                </CardTitle>
                <Badge
                  variant="outline"
                  className={
                    consolidationReport.post_elimination_consolidated.isBalanced
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-red-300 bg-red-50 text-red-800"
                  }
                >
                  {consolidationReport.post_elimination_consolidated.isBalanced
                    ? isAr
                      ? "الميزانية الموحدة متزنة 100%"
                      : "Consolidated Equation Balanced"
                    : isAr
                      ? "غير متزنة"
                      : "Unbalanced"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-start">
                        {isAr ? "البند" : "Consolidation Line Item"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr
                          ? "تجميع إداري (قبل الاستبعادات)"
                          : "Pre-Elimination Management Aggregation"}
                      </th>
                      <th className="px-3 py-2 text-end">
                        {isAr
                          ? "استبعادات المعاملات البينية"
                          : "Intercompany Eliminations"}
                      </th>
                      <th className="px-3 py-2 text-end font-bold">
                        {isAr
                          ? "الرصيد الموحد بعد الاستبعادات"
                          : "Post-Elimination Consolidated Balance"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium">
                        {isAr ? "إجمالي الأصول" : "Total Assets"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .assets_group
                        }
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-red-700">
                        (
                        {
                          consolidationReport.elimination_entries_total
                            .receivable_eliminated_group
                        }
                        )
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-slate-900">
                        {
                          consolidationReport.post_elimination_consolidated
                            .assets_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium">
                        {isAr ? "إجمالي الالتزامات" : "Total Liabilities"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .liabilities_group
                        }
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-red-700">
                        (
                        {
                          consolidationReport.elimination_entries_total
                            .payable_eliminated_group
                        }
                        )
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-slate-900">
                        {
                          consolidationReport.post_elimination_consolidated
                            .liabilities_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium">
                        {isAr ? "إجمالي حقوق الملكية" : "Total Equity"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .equity_group
                        }
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-slate-500">
                        0.0000
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-slate-900">
                        {
                          consolidationReport.post_elimination_consolidated
                            .equity_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium">
                        {isAr ? "إجمالي الإيرادات" : "Total Revenue"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .revenue_group
                        }
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-red-700">
                        (
                        {
                          consolidationReport.elimination_entries_total
                            .revenue_eliminated_group
                        }
                        )
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-emerald-800">
                        {
                          consolidationReport.post_elimination_consolidated
                            .revenue_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium">
                        {isAr ? "إجمالي المصروفات" : "Total Expenses"}
                      </td>
                      <td className="px-3 py-2 text-end font-mono">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .expenses_group
                        }
                      </td>
                      <td className="px-3 py-2 text-end font-mono text-red-700">
                        (
                        {
                          consolidationReport.elimination_entries_total
                            .expense_eliminated_group
                        }
                        )
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-bold text-slate-900">
                        {
                          consolidationReport.post_elimination_consolidated
                            .expenses_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                    <tr className="bg-slate-900 font-bold text-white">
                      <td className="px-3 py-2.5">
                        {isAr
                          ? "صافي ربح المجموعة الموحد"
                          : "Consolidated Group Net Profit"}
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-slate-300">
                        {
                          consolidationReport.pre_elimination_aggregation
                            .net_profit_group
                        }
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-slate-300">
                        0.0000
                      </td>
                      <td className="px-3 py-2.5 text-end font-mono text-orange-300">
                        {
                          consolidationReport.post_elimination_consolidated
                            .net_profit_group
                        }{" "}
                        {groupReportingCurrency}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {selectedJournalNumber &&
        (() => {
          const je = accountingSnapshot.journalEntries.find(
            (e) => e.entry_number === selectedJournalNumber
          );
          if (!je) return null;
          const accMap = new Map(
            accountingSnapshot.accounts.map((a) => [a.id, a])
          );
          const period = je.fiscal_period_id
            ? accountingSnapshot.fiscalPeriods.find(
                (p) => p.id === je.fiscal_period_id
              )
            : null;
          const branch = je.branch_id
            ? accountingSnapshot.branches.find((b) => b.id === je.branch_id)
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
              ? isAr
                ? period.name_ar
                : period.name_en
              : null,
            branch_label: branch
              ? isAr
                ? branch.name_ar
                : branch.name_en
              : null,
            posted_at: je.posted_at,
            lines: je.lines.map((l) => {
              const acc = accMap.get(l.account_id);
              return {
                id: l.id,
                line_number: l.line_number,
                account_code: acc?.account_code ?? l.account_id,
                account_name_ar: acc?.name_ar ?? l.account_id,
                account_name_en: acc?.name_en ?? "",
                description: l.description,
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
                  ? isAr
                    ? activeCompany.name_ar
                    : activeCompany.name_en
                  : undefined
              }
              companyCode={activeCompany?.code}
              showRegisterLink
              onClose={() => setSelectedJournalNumber(null)}
            />
          );
        })()}
    </div>
  );
}
