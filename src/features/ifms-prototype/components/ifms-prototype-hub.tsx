"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Database,
  Download,
  FileWarning,
  FlaskConical,
  GitBranch,
  Lock,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { FINAL_APPROVED_COA_STATS } from "@/lib/accounting/final-approved-coa";
import {
  IFMS_BUDGET_MODULE_SETTINGS,
  IFMS_CFO_SIT_UAT_FINAL_ORDER,
  IFMS_FIELD_PILOT_MODE,
  IFMS_HOLD_GATES_REGISTER,
  IFMS_MODULE_READINESS_MATRIX,
  IFMS_RELEASE_GOVERNANCE_SUMMARY,
} from "@/lib/accounting/ifms-readiness-governance";
import {
  IFMS_GAP_CONFLICT_MATRIX,
  checkCoaPostingEligibility,
  evaluateExternalInventoryEventBoundary,
  validateAcademicYearPrototype,
  validateCurriculumProjectPrototype,
  validateSchoolParticipationPrototype,
  type AcademicYearState,
  type ExternalInventoryBoundaryEvaluation,
  type ExternalInventoryEventType,
  type GapCategory,
} from "@/lib/accounting/ifms-gaps-conflicts";
import {
  IFMS_COA_CHANGE_REQUEST_ACCOUNTS,
  IFMS_COA_CHANGE_REQUEST_METADATA,
  IFMS_EXISTING_ACCOUNT_SCOPE_CONTROLS,
  IFMS_GATED_INVENTORY_RULES,
  IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS,
  IFMS_INV013_REFERENCE_COGS_MAPPINGS,
  IFMS_PROTECTED_NON_POSTABLE_CODES,
  evaluateTax001MonthCloseReconciliation,
  simulateFa001LabEquipmentEvent,
  simulateInv010MaterialIssueToWip,
  simulateInv011OverheadAllocation,
  simulateInv012FinishedGoodsTransfer,
  simulateInv013CogsRecognition,
  simulatePay009LaborClearing,
  simulateTax001VatControl,
  simulateTax001WhtControl,
  validateEmployerSocialInsuranceRouting,
  type Fa001EquipmentPurpose,
  type Inv011DriverMode,
  type Inv011TimingTrigger,
  type Inv013RecognitionTrigger,
  type Tax001LineTaxCode,
} from "@/lib/accounting/ifms-coa-change-request";
import {
  IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE,
  IFMS_PILOT_APPROVED_ASSET_PAIRS,
  evaluatePay009MonthCloseLaborGate,
  evaluateTwoStagePilotApproval,
  runIsolatedPilotScenario,
  validatePilotAssetAssignment,
  type PilotApprovalRole,
} from "@/lib/accounting/ifms-pilot-sandbox";
import { runIsolatedSitUatMonthCycle } from "@/lib/accounting/ifms-isolated-sit-uat";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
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

interface SimulatedEventLog {
  id: string;
  event_id: string;
  event_type: ExternalInventoryEventType;
  sku: string;
  order_code: string;
  qty: number;
  amount: number;
  currency: string;
  result: ExternalInventoryBoundaryEvaluation;
}

const COMPATIBILITY_WARNINGS = [
  {
    code: "W-01",
    titleAr: "توسيع Enum حالة المشروع دون حذف planning",
    titleEn: "Additive project_status Enum Expansion (Preserve 'planning')",
    detailAr:
      "استخدام ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS ('draft', 'planned', 'closed') دون حذف أو إعادة تسمية القيمة القائمة 'planning'.",
    detailEn:
      "Use ALTER TYPE ADD VALUE IF NOT EXISTS for draft/planned/closed without dropping legacy 'planning'.",
  },
  {
    code: "W-02",
    titleAr: "حظر الترحيل للحسابات النشطة غير القابلة للترحيل (COA-CHK-01/02)",
    titleEn: "Block Active Non-Postable COA Accounts (COA-CHK-01/02)",
    detailAr:
      "حسابات مثل 110101، 110102، 110104، 110203/05/06، 110301، 120602، 311501/02، 510202، 550101/03 نشطة ولكن posting_allowed=False.",
    detailEn:
      "110101, 110102, 110104, 110203/05/06, 110301, 120602, 311501/02, 510202, 550101/03 are Active yet non-postable.",
  },
  {
    code: "W-03",
    titleAr: "الإبقاء على جداول الموازنة القائمة للقراءة والتدقيق فقط",
    titleEn: "Retain Existing budgets/budget_lines Read-Only",
    detailAr:
      "لا تُحذف جداول budgets وbudget_lines؛ يتم قفل الإدخال التشغيلي عبر BUDGET_MODULE_ENABLED=FALSE وifms_company_feature_flags.",
    detailEn:
      "Never drop budgets/budget_lines; enforce lock via BUDGET_MODULE_ENABLED=FALSE & ifms_company_feature_flags.",
  },
  {
    code: "W-04",
    titleAr: "الإبقاء على parent_cost_center_id قابلاً للفراغ مع منع التفرّع تحت 01–10",
    titleEn: "Keep parent_cost_center_id Nullable; Block Sub-Centers under 01–10",
    detailAr:
      "يظل العمود للحفاظ على التوافق التاريخي مع حظر إنشاء مراكز فرعية تحت المراكز الـ 10 المستقلة.",
    detailEn:
      "Keep column for historical compatibility while enforcing zero sub-cost-centers under independent centers 01–10.",
  },
  {
    code: "W-05",
    titleAr: "فصل سجل العقود (ifms_contracts) عن المشروعات (projects) بعلاقة M:N",
    titleEn: "Separate Contracts (ifms_contracts) from Projects via M:N Bridge",
    detailAr:
      "عدم حذف project_kind='service_contract' القائم؛ استخدام ifms_contracts وproject_contracts للكيان التعاقدي CTR-000001.",
    detailEn:
      "Retain legacy project_kind while routing approved CTR-000001 contracts through ifms_contracts & project_contracts.",
  },
  {
    code: "W-06",
    titleAr: "عدم اختراع أكواد مجمعات إهلاك خارج 11019007 و11019008",
    titleEn: "Do Not Invent Accum. Depreciation Codes Beyond 11019007 & 11019008",
    detailAr:
      "تبقى فجوة مجمعات إهلاك فئات الأصول الأخرى مسجّلة تحت G-16 / PFA-02 لحين إصدار تحديث COA معتمد.",
    detailEn:
      "Other PPE accumulated depreciation classes remain tracked under G-16 / PFA-02 until formal COA update.",
  },
];

export function IfmsPrototypeHub() {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  // --- Tab 2A: COA Eligibility Live Guard ---
  const [coaCodeInput, setCoaCodeInput] = React.useState("110101");
  const [includeCrAddendum, setIncludeCrAddendum] = React.useState(true);
  const coaCheck = React.useMemo(
    () =>
      checkCoaPostingEligibility(coaCodeInput, {
        includeApprovedCrAddendum: includeCrAddendum,
      }),
    [coaCodeInput, includeCrAddendum]
  );

  // --- Tab 2D: Employer SI (5207 / 5313 / 5403) & 220405 Split Validator ---
  const [siCc, setSiCc] = React.useState("01");
  const [siAcc, setSiAcc] = React.useState("5207");
  const [siEmp, setSiEmp] = React.useState("4500.0000");
  const [siEmployer, setSiEmployer] = React.useState("7800.0000");
  const [siSplitRecorded, setSiSplitRecorded] = React.useState(true);
  const siValidation = React.useMemo(
    () =>
      validateEmployerSocialInsuranceRouting({
        costCenterCode: siCc,
        expenseAccountCode: siAcc,
        employeePortionBase: siEmp,
        employerPortionBase: siEmployer,
        isSubledgerSplitRecorded: siSplitRecorded,
      }),
    [siCc, siAcc, siEmp, siEmployer, siSplitRecorded]
  );

  // --- Tab 3B: PAY-009 (Labor Clearing), INV-010 & INV-012 Non-Posting Simulators ---
  const [payPrepUser, setPayPrepUser] = React.useState("cost.accountant@pyramakerz");
  const [payApprUser, setPayApprUser] = React.useState("finance.manager@pyramakerz");
  const [payOrigTotal, setPayOrigTotal] = React.useState("100000.0000");
  const [payDistDirect, setPayDistDirect] = React.useState("35000.0000");
  const [payUndist, setPayUndist] = React.useState("65000.0000");
  const [payHours, setPayHours] = React.useState("280");
  const [paySrcAcc, setPaySrcAcc] = React.useState<"5201" | "5401">("5201");
  const [payRecognizedFirst, setPayRecognizedFirst] = React.useState(true);
  const [payEscEnabled, setPayEscEnabled] = React.useState(false);
  const [payEscCfo, setPayEscCfo] = React.useState("cfo.pilot@pyramakerz");
  const [payEscReason, setPayEscReason] = React.useState(
    "تأجيل توزيع المتبقي لحين اعتماد ساعات الفرق الميدانية"
  );
  const [payEscExpectedDate, setPayEscExpectedDate] = React.useState("2027-01-05");

  const pay009Result = React.useMemo(
    () =>
      simulatePay009LaborClearing({
        worksheetNumber: "PWS-2026-12-01",
        productionOrderCode: "PRD-2026-001",
        preparerUserId: payPrepUser,
        approverUserId: payApprUser,
        originalTotalLaborBase: payOrigTotal,
        distributedDirectLaborBase: payDistDirect,
        undistributedLaborBase: payUndist,
        approvedActualHours: Number(payHours) || 0,
        initialPayrollAlreadyRecognized: payRecognizedFirst,
        sourceExpenseAccount: paySrcAcc,
        periodEndDate: "2026-12-31",
        cfoDeferralEscalation: payEscEnabled
          ? {
              cfoUserId: payEscCfo,
              deferralReason: payEscReason,
              expectedSettlementDate: payEscExpectedDate,
            }
          : null,
      }),
    [
      payPrepUser,
      payApprUser,
      payOrigTotal,
      payDistDirect,
      payUndist,
      payHours,
      payRecognizedFirst,
      paySrcAcc,
      payEscEnabled,
      payEscCfo,
      payEscReason,
      payEscExpectedDate,
    ]
  );

  const [inv10Src, setInv10Src] = React.useState("120401");
  const [inv10Amt, setInv10Amt] = React.useState("18500.0000");
  const [inv12CompletedQty, setInv12CompletedQty] = React.useState("25");
  const [inv12ReceivedQty, setInv12ReceivedQty] = React.useState("25");
  const [inv12Confirmed, setInv12Confirmed] = React.useState(true);

  const inv010Result = React.useMemo(
    () =>
      simulateInv010MaterialIssueToWip({
        externalEventId: "EXT-EVT-2026-0001",
        productionOrderApproved: true,
        productionOrderCode: "PRD-2026-001",
        sourceInventoryAccount: inv10Src,
        valuationAmountBase: inv10Amt,
        eventStagedWithoutDuplicate: true,
      }),
    [inv10Src, inv10Amt]
  );

  const inv012Result = React.useMemo(
    () =>
      simulateInv012FinishedGoodsTransfer({
        productionOrderApproved: true,
        productionOrderCode: "PRD-2026-001",
        ext04ReceiptConfirmed: inv12Confirmed,
        ext04ReceiptId: inv12Confirmed ? "EXT04-RCPT-2026-01" : "",
        completedQuantity: Number(inv12CompletedQty) || 0,
        receivedQuantity: Number(inv12ReceivedQty) || 0,
        approvedCompletionCostBase: String(
          (Number(inv10Amt) || 0) + (pay009Result.valid ? Number(payDistDirect) || 0 : 0)
        ),
      }),
    [inv12Confirmed, inv12CompletedQty, inv12ReceivedQty, inv10Amt, pay009Result.valid, payDistDirect]
  );

  // --- Tab 3C: INV-011 (Overhead Allocation — Option B Simulation Only) & INV-013 (COGS on POD — Option B Simulation Only) ---
  const [inv11Timing, setInv11Timing] = React.useState<Inv011TimingTrigger>("MONTHLY_CLOSE");
  const [inv11DriverMode, setInv11DriverMode] = React.useState<Inv011DriverMode>(
    "DIRECT_LABOR_HOURS_FIXED_RATE"
  );
  const [inv11DriverQty, setInv11DriverQty] = React.useState("280");
  const [inv11Rate, setInv11Rate] = React.useState("45.0000");
  const [inv11MatPct, setInv11MatPct] = React.useState("25");
  const [inv11ActualPool, setInv11ActualPool] = React.useState("13200.0000");
  const [inv11CfoAck, setInv11CfoAck] = React.useState(true);

  const inv011Result = React.useMemo(
    () =>
      simulateInv011OverheadAllocation({
        productionOrderApproved: true,
        productionOrderCode: "PRD-2026-001",
        timingTrigger: inv11Timing,
        driverMode: inv11DriverMode,
        driverBasisLabel:
          inv11DriverMode === "DIRECT_MATERIALS_FIXED_PERCENT"
            ? `${inv11MatPct}% of Direct Materials (Simulation Only)`
            : "Direct Labor Hours (Simulation Only)",
        driverQuantity: Number(inv11DriverQty) || 0,
        simulatedOverheadRateBase: inv11Rate,
        directMaterialsBase: inv10Amt,
        fixedPercentOfMaterials: Number(inv11MatPct) || 0,
        actualPoolOverheadBase: inv11ActualPool,
        cfoVarianceReviewAcknowledged: inv11CfoAck,
      }),
    [inv11Timing, inv11DriverMode, inv11DriverQty, inv11Rate, inv10Amt, inv11MatPct, inv11ActualPool, inv11CfoAck]
  );

  // --- Tab 5: Isolated Pilot Sandbox (2-Stage Approval, Assets Review Queue & Scenario Runner) ---
  const pilotScenario = React.useMemo(() => runIsolatedPilotScenario(), []);
  // --- Tab 6: Wider Isolated SIT/UAT Full-Month Accounting & Financial Statements (GL Posted = FALSE) ---
  const sitUatMonth = React.useMemo(() => runIsolatedSitUatMonthCycle(), []);

  // --- Tab 6A-3: Interactive TAX-001 Simulator (VAT 220401/12060701, WHT 220402/12060702, Monthly Reconciliation) ---
  const [taxVatDir, setTaxVatDir] = React.useState<"OUTPUT_SALES_220401" | "INPUT_PURCHASE_12060701">(
    "INPUT_PURCHASE_12060701"
  );
  const [taxVatCode, setTaxVatCode] = React.useState<Tax001LineTaxCode>("VAT_14_LAB_SUPPLY_LEASE");
  const [taxVatMixedLine, setTaxVatMixedLine] = React.useState(false);
  const [taxVatBucket, setTaxVatBucket] = React.useState<"FIXED_ASSET_LAB_110103" | "DAILY_OPERATIONS">(
    "FIXED_ASSET_LAB_110103"
  );
  const [taxVatNet, setTaxVatNet] = React.useState("180000.0000");
  const [taxVatHasEInv, setTaxVatHasEInv] = React.useState(true);
  const [taxVatHasPay, setTaxVatHasPay] = React.useState(true);
  const [taxVatLinkedTaxable, setTaxVatLinkedTaxable] = React.useState(true);

  const tax001VatLive = React.useMemo(
    () =>
      simulateTax001VatControl({
        direction: taxVatDir,
        lineTaxCode: taxVatCode,
        containsMixedTaxableAndExempt: taxVatMixedLine,
        purchaseTaxBucket: taxVatBucket,
        netAmountBase: taxVatNet,
        hasCompliantTaxEInvoice: taxVatHasEInv,
        hasPaymentOrSettlementProof: taxVatHasPay,
        linkedToTaxableActivity: taxVatLinkedTaxable,
      }),
    [
      taxVatDir,
      taxVatCode,
      taxVatMixedLine,
      taxVatBucket,
      taxVatNet,
      taxVatHasEInv,
      taxVatHasPay,
      taxVatLinkedTaxable,
    ]
  );

  const [taxWhtAutoReq, setTaxWhtAutoReq] = React.useState(false);
  const [taxWhtManualRev, setTaxWhtManualRev] = React.useState(true);
  const [taxWhtMixed, setTaxWhtMixed] = React.useState(true);
  const [taxWhtSeparated, setTaxWhtSeparated] = React.useState(true);
  const [taxWhtSupply, setTaxWhtSupply] = React.useState("120000.0000");
  const [taxWhtInstall, setTaxWhtInstall] = React.useState("30000.0000");

  const tax001WhtLive = React.useMemo(
    () =>
      simulateTax001WhtControl({
        automaticDeductionRequested: taxWhtAutoReq,
        manuallyReviewedBeforePosting: taxWhtManualRev,
        isMixedContract: taxWhtMixed,
        componentsSeparatedByContractOrInvoice: taxWhtSeparated,
        supplyComponentBase: taxWhtSupply,
        serviceInstallComponentBase: taxWhtInstall,
      }),
    [taxWhtAutoReq, taxWhtManualRev, taxWhtMixed, taxWhtSeparated, taxWhtSupply, taxWhtInstall]
  );

  const [taxRecVatLedger, setTaxRecVatLedger] = React.useState("24500.0000");
  const [taxRecVatReturn, setTaxRecVatReturn] = React.useState("23000.0000");
  const [taxRecWhtPayLedger, setTaxRecWhtPayLedger] = React.useState("4200.0000");
  const [taxRecWhtForms, setTaxRecWhtForms] = React.useState("4200.0000");
  const [taxRecWhtRecLedger, setTaxRecWhtRecLedger] = React.useState("1800.0000");
  const [taxRecWhtCerts, setTaxRecWhtCerts] = React.useState("1800.0000");
  const [taxRecTimingDoc, setTaxRecTimingDoc] = React.useState(true);
  const [taxRecTimingNote, setTaxRecTimingNote] = React.useState(
    "فرق زمني لفاتورة مورد 1,500 جنيه ترحّل لإقرار الشهر التالي"
  );

  const tax001ReconLive = React.useMemo(
    () =>
      evaluateTax001MonthCloseReconciliation({
        vatLedgerNet220401Minus12060701: taxRecVatLedger,
        vatReturnDeclaredNet: taxRecVatReturn,
        whtPayableLedger220402: taxRecWhtPayLedger,
        whtSubmittedFormsTotal: taxRecWhtForms,
        whtReceivableLedger12060702: taxRecWhtRecLedger,
        whtReceivedCertificatesTotal: taxRecWhtCerts,
        timingDifferenceDocumented: taxRecTimingDoc,
        timingDifferenceNote: taxRecTimingNote,
      }),
    [
      taxRecVatLedger,
      taxRecVatReturn,
      taxRecWhtPayLedger,
      taxRecWhtForms,
      taxRecWhtRecLedger,
      taxRecWhtCerts,
      taxRecTimingDoc,
      taxRecTimingNote,
    ]
  );

  function handleExportSitUatStatementsExcel() {
    exportMultiSheetExcelXlsx({
      filename: `IFMS_Isolated_SIT_UAT_Statements_${sitUatMonth.periodLabel}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: "Trial Balance (Non-Posting)",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "name", header: isAr ? "اسم الحساب" : "Account" },
            { key: "openDr", header: isAr ? "افتتاحي مدين" : "Opening DR" },
            { key: "openCr", header: isAr ? "افتتاحي دائن" : "Opening CR" },
            { key: "perDr", header: isAr ? "حركة مدين" : "Period DR" },
            { key: "perCr", header: isAr ? "حركة دائن" : "Period CR" },
            { key: "endDr", header: isAr ? "ختامي مدين" : "Ending DR" },
            { key: "endCr", header: isAr ? "ختامي دائن" : "Ending CR" },
          ],
          rows: sitUatMonth.trialBalance.rows.map((r) => ({
            code: r.account_code,
            name: isAr ? r.account_name_ar : r.account_name_en,
            openDr: r.opening_debit,
            openCr: r.opening_credit,
            perDr: r.period_debit,
            perCr: r.period_credit,
            endDr: r.ending_debit,
            endCr: r.ending_credit,
          })),
        },
        {
          sheetName: "Income Statement",
          columns: [
            { key: "item", header: isAr ? "البند" : "Line Item" },
            { key: "code", header: isAr ? "الكود" : "Code" },
            { key: "amount", header: isAr ? "المبلغ (EGP)" : "Amount (EGP)" },
          ],
          rows: [
            { item: isAr ? "إيرادات عقود حلول المعامل (B2B)" : "B2B Lab Solution Revenue", code: "420201", amount: sitUatMonth.incomeStatement.channels.b2b_lab_solution.revenue_base },
            { item: isAr ? "إيرادات مبيعات الأفراد (B2C)" : "B2C Individual Sales Revenue", code: "4201", amount: sitUatMonth.incomeStatement.channels.b2c_individual_sales.revenue_base },
            { item: isAr ? "تكلفة عقود حلول المعامل (B2B)" : "B2B Lab Solution COGS", code: "51020201", amount: `-${sitUatMonth.incomeStatement.channels.b2b_lab_solution.cogs_base}` },
            { item: isAr ? "تكلفة مبيعات الأفراد (B2C)" : "B2C Individual Sales COGS", code: "510201", amount: `-${sitUatMonth.incomeStatement.channels.b2c_individual_sales.cogs_base}` },
            { item: isAr ? "مجمل الربح" : "Gross Profit", code: "GP", amount: sitUatMonth.incomeStatement.gross_profit_base },
            { item: isAr ? "إجمالي المصروفات التشغيلية والإهلاك" : "Total Operating Expenses & Dep", code: "OPEX", amount: `-${sitUatMonth.incomeStatement.total_operating_expenses_base}` },
            { item: isAr ? "صافي الربح التجريبي (غير مرحّل)" : "Simulated Net Profit (Non-Posting)", code: "NP", amount: sitUatMonth.incomeStatement.net_profit_base },
          ],
        },
        {
          sheetName: "Balance Sheet",
          columns: [
            { key: "section", header: isAr ? "القسم" : "Section" },
            { key: "amount", header: isAr ? "الإجمالي (EGP)" : "Total (EGP)" },
          ],
          rows: [
            { section: isAr ? "إجمالي الأصول" : "Total Assets", amount: sitUatMonth.balanceSheet.total_assets_base },
            { section: isAr ? "إجمالي الالتزامات" : "Total Liabilities", amount: sitUatMonth.balanceSheet.total_liabilities_base },
            { section: isAr ? "رأس المال (311001)" : "Share Capital (311001)", amount: sitUatMonth.balanceSheet.base_equity_base },
            { section: isAr ? "صافي ربح الفترة (عرض تحليلي)" : "Current Period Net Profit (Analytical)", amount: sitUatMonth.balanceSheet.current_period_net_profit_analytical_base },
            { section: isAr ? "إجمالي الالتزامات وحقوق الملكية" : "Total Liabilities & Equity", amount: sitUatMonth.balanceSheet.total_liabilities_and_equity_base },
          ],
        },
        {
          sheetName: "Pending Decisions (7)",
          columns: [
            { key: "id", header: "ID" },
            { key: "gates", header: "Gates" },
            { key: "topic", header: isAr ? "البند المعلّق" : "Pending Topic" },
            { key: "decision", header: isAr ? "القرار المالي المطلوب" : "Required Decision" },
          ],
          rows: sitUatMonth.pendingFinancialDecisionsBeforeLive.map((d) => ({
            id: d.id,
            gates: d.gates,
            topic: isAr ? d.topic_ar : d.topic_en,
            decision: isAr ? d.decision_needed_ar : d.decision_needed_en,
          })),
        },
      ],
    });
  }
  const [pilotPrepUser, setPilotPrepUser] = React.useState("accountant.pilot@pyramakerz");
  const [pilotPrepRole, setPilotPrepRole] = React.useState<PilotApprovalRole>("ACCOUNTANT");
  const [pilotApprUser, setPilotApprUser] = React.useState("cfo.pilot@pyramakerz");
  const [pilotApprRole, setPilotApprRole] = React.useState<PilotApprovalRole>("CFO");
  const pilotApprovalCheck = React.useMemo(
    () =>
      evaluateTwoStagePilotApproval({
        documentRef: "PILOT-TEST-2026-12",
        preparerUserId: pilotPrepUser,
        preparerRole: pilotPrepRole,
        preparedAtIso: "2026-12-28T12:00:00Z",
        approverUserId: pilotApprUser,
        approverRole: pilotApprRole,
        approvedAtIso: "2026-12-28T12:05:00Z",
      }),
    [pilotPrepUser, pilotPrepRole, pilotApprUser, pilotApprRole]
  );
  const [pilotAssetCodeInput, setPilotAssetCodeInput] = React.useState("110104");
  const pilotAssetCheck = React.useMemo(
    () => validatePilotAssetAssignment(pilotAssetCodeInput),
    [pilotAssetCodeInput]
  );

  // --- Tab 5D: PAY-009 100% Distribution Month-Close Gate + Documented CFO Escalation ---
  const [mcOrigPayroll, setMcOrigPayroll] = React.useState("90000.0000");
  const [mcAlloc01, setMcAlloc01] = React.useState("30000.0000");
  const [mcAlloc02, setMcAlloc02] = React.useState("20000.0000");
  const [mcAlloc05, setMcAlloc05] = React.useState("0.0000");
  const [mcAlloc06, setMcAlloc06] = React.useState("0.0000");
  const [mcUseEscalation, setMcUseEscalation] = React.useState(false);
  const [mcEscCfo, setMcEscCfo] = React.useState("cfo.pilot@pyramakerz");
  const [mcEscReason, setMcEscReason] = React.useState(
    "تأجيل استكمال كشوف ساعات التشغيل الميداني لحين مراجعة مديري المشروعات"
  );
  const [mcEscTargetDate, setMcEscTargetDate] = React.useState("2027-01-05");

  // --- Tab 5E: FA-001 CFO Closure Interactive Simulator (110103 + 11019008/550107 vs Resale 120405/120404) ---
  const [faPurpose, setFaPurpose] = React.useState<Fa001EquipmentPurpose>("SCHOOL_LAB_LEASE_CONTRACT");
  const [faAmount, setFaAmount] = React.useState("180000.0000");
  const [faLifeMonths, setFaLifeMonths] = React.useState("60");
  const [faActivity, setFaActivity] = React.useState("104");
  const [faContract, setFaContract] = React.useState("CTR-000104");
  const [faSchool, setFaSchool] = React.useState("SCH-000015");
  const [faAcademicYear, setFaAcademicYear] = React.useState("AY2026-2027");
  const [faResaleInvAcc, setFaResaleInvAcc] = React.useState<"120405" | "120404">("120405");
  const [faResalePodConfirmed, setFaResalePodConfirmed] = React.useState(false);
  const [faResalePodRef, setFaResalePodRef] = React.useState("POD-PILOT-FA-SALE-01");

  const fa001LiveCheck = React.useMemo(
    () =>
      simulateFa001LabEquipmentEvent({
        assetDescription: "معدات معامل وأجهزة علمية جاهزة للاستخدام (FA-001)",
        purpose: faPurpose,
        readyForUseConfirmed: true,
        amountBase: faAmount,
        simulatedUsefulLifeMonths: Number(faLifeMonths) || 60,
        costCenterCode: "01",
        activityCode: faActivity,
        contractCode: faContract,
        schoolCode: faSchool,
        academicYearCode: faAcademicYear,
        resaleInventoryAccount: faResaleInvAcc,
        resaleDeliveryPodConfirmed: faResalePodConfirmed,
        resalePodRef: faResalePodRef,
        resaleCogsAccountCode: "51020201",
      }),
    [
      faPurpose,
      faAmount,
      faLifeMonths,
      faActivity,
      faContract,
      faSchool,
      faAcademicYear,
      faResaleInvAcc,
      faResalePodConfirmed,
      faResalePodRef,
    ]
  );

  const pay009MonthCloseCheck = React.useMemo(
    () =>
      evaluatePay009MonthCloseLaborGate({
        fiscalPeriodLabel: "2026-12",
        periodEndDate: "2026-12-31",
        originalTotalPayrollBase: mcOrigPayroll,
        allocations: [
          { costCenterCode: "01", activityCode: "104", amountBase: mcAlloc01 },
          { costCenterCode: "02", activityCode: "202", amountBase: mcAlloc02 },
          { costCenterCode: "05", amountBase: mcAlloc05 },
          { costCenterCode: "06", amountBase: mcAlloc06 },
        ],
        cfoDeferralEscalation: mcUseEscalation
          ? {
              cfoUserId: mcEscCfo,
              deferralReason: mcEscReason,
              targetSettlementDate: mcEscTargetDate,
            }
          : null,
      }),
    [mcOrigPayroll, mcAlloc01, mcAlloc02, mcAlloc05, mcAlloc06, mcUseEscalation, mcEscCfo, mcEscReason, mcEscTargetDate]
  );

  const [inv13Trigger, setInv13Trigger] = React.useState<Inv013RecognitionTrigger>("DELIVERY_POD_CONFIRMED");
  const [inv13PodRef, setInv13PodRef] = React.useState("POD-2026-0042");
  const [inv13ContractType, setInv13ContractType] = React.useState("B2B_LAB_SOLUTION");
  const [inv13DebitAcc, setInv13DebitAcc] = React.useState("51020201");
  const [inv13CreditAcc, setInv13CreditAcc] = React.useState("120404");
  const [inv13Qty, setInv13Qty] = React.useState("10");
  const [inv13UnitCost, setInv13UnitCost] = React.useState("2500.0000");

  const inv013Result = React.useMemo(
    () =>
      simulateInv013CogsRecognition({
        contractOrActivityType: inv13ContractType,
        recognitionTrigger: inv13Trigger,
        podOrDeliveryNoteRef: inv13PodRef,
        cogsDebitAccountCode: inv13DebitAcc,
        inventoryCreditAccountCode: inv13CreditAcc,
        deliveredQuantity: Number(inv13Qty) || 0,
        unitCostBase: inv13UnitCost,
      }),
    [inv13ContractType, inv13Trigger, inv13PodRef, inv13DebitAcc, inv13CreditAcc, inv13Qty, inv13UnitCost]
  );

  // --- Tab 2B: Academic Year & School Participation Prototype ---
  const [ayCode, setAyCode] = React.useState("AY2026-2027");
  const [ayStart, setAyStart] = React.useState("2026-09-01");
  const [ayEnd, setAyEnd] = React.useState("2027-06-30");
  const [ayFrom, setAyFrom] = React.useState<AcademicYearState>("Active");
  const [ayTo, setAyTo] = React.useState<AcademicYearState>("On Hold");
  const [schCode, setSchCode] = React.useState("SCH-000001");
  const [partStart, setPartStart] = React.useState("2026-09-15");
  const [partEnd, setPartEnd] = React.useState("2027-06-01");
  const [partStatus, setPartStatus] = React.useState("PS02");

  const ayResult = React.useMemo(
    () =>
      validateAcademicYearPrototype({
        code: ayCode,
        startDate: ayStart,
        endDate: ayEnd,
        fromStatus: ayFrom,
        toStatus: ayTo,
      }),
    [ayCode, ayStart, ayEnd, ayFrom, ayTo]
  );

  const partResult = React.useMemo(
    () =>
      validateSchoolParticipationPrototype({
        schoolCode: schCode,
        ayStartDate: ayStart,
        ayEndDate: ayEnd,
        participationStart: partStart,
        participationEnd: partEnd,
        participationStatus: partStatus,
      }),
    [schCode, ayStart, ayEnd, partStart, partEnd, partStatus]
  );

  // --- Tab 2C: Curriculum / Training PREP-DEV Project Prototype ---
  const [prjCode, setPrjCode] = React.useState("PRJ-000002-DEV");
  const [prjAct, setPrjAct] = React.useState<"401" | "402" | "403" | "404">("402");
  const [prjOrig, setPrjOrig] = React.useState("PRJ-000001-PREP");
  const [prjCourse, setPrjCourse] = React.useState("");
  const [prjCourseSpecific, setPrjCourseSpecific] = React.useState(false);
  const [prjSchool, setPrjSchool] = React.useState("");
  const [prjContract, setPrjContract] = React.useState("");

  const prjResult = React.useMemo(
    () =>
      validateCurriculumProjectPrototype({
        projectCode: prjCode,
        activityCode: prjAct,
        originalProjectCode: prjOrig,
        courseCode: prjCourse,
        isCourseSpecific: prjCourseSpecific,
        schoolCode: prjSchool,
        contractCode: prjContract,
      }),
    [prjCode, prjAct, prjOrig, prjCourse, prjCourseSpecific, prjSchool, prjContract]
  );

  // --- Tab 3: External Inventory / Internal Production Non-Posting Simulator ---
  const [evId, setEvId] = React.useState("EXT-EVT-2026-0001");
  const [evType, setEvType] = React.useState<ExternalInventoryEventType>("EXT-01");
  const [evSku, setEvSku] = React.useState("SKU-000101");
  const [evWh, setEvWh] = React.useState("WH-MAIN-01");
  const [evPo, setEvPo] = React.useState("PRD-2026-001");
  const [evQty, setEvQty] = React.useState("25");
  const [evAmount, setEvAmount] = React.useState("18500");
  const [evIncludeProhibitedJournal, setEvIncludeProhibitedJournal] =
    React.useState(false);
  const [simLogs, setSimLogs] = React.useState<SimulatedEventLog[]>([]);

  const seenEventIds = React.useMemo(
    () =>
      new Set(
        simLogs
          .filter((l) => l.result.accepted)
          .map((l) => l.event_id.trim())
      ),
    [simLogs]
  );

  const totalStagedWipMaterial = React.useMemo(() => {
    let total = 0;
    for (const l of simLogs) {
      if (!l.result.accepted) continue;
      if (l.event_type === "EXT-01") total += l.amount;
      else if (l.event_type === "EXT-02") total -= l.amount;
    }
    return Math.max(0, total);
  }, [simLogs]);

  function handleSimulateExternalEvent(e: React.FormEvent) {
    e.preventDefault();
    const qtyNum = Number(evQty);
    const amtNum = Number(evAmount);
    const res = evaluateExternalInventoryEventBoundary(
      {
        external_event_id: evId,
        event_type: evType,
        item_sku: evSku,
        warehouse_code: evWh,
        production_order_code: evPo,
        quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
        valuation_amount: Number.isFinite(amtNum) ? amtNum : -1,
        currency: "EGP",
        includes_journal_entries: evIncludeProhibitedJournal,
      },
      seenEventIds
    );
    setSimLogs((prev) => [
      {
        id: `${Date.now()}-${prev.length}`,
        event_id: evId,
        event_type: evType,
        sku: evSku,
        order_code: evPo,
        qty: qtyNum,
        amount: amtNum,
        currency: "EGP",
        result: res,
      },
      ...prev,
    ]);
  }

  // --- Tab 4: Gap & Conflict Matrix Filters ---
  const [gapCategory, setGapCategory] = React.useState<GapCategory | "ALL">("ALL");
  const [gapSearch, setGapSearch] = React.useState("");

  const filteredGaps = React.useMemo(() => {
    const q = gapSearch.trim().toLowerCase();
    return IFMS_GAP_CONFLICT_MATRIX.filter((g) => {
      if (gapCategory !== "ALL" && g.category !== gapCategory) return false;
      if (!q) return true;
      return `${g.id} ${g.linked_gates.join(" ")} ${g.dependent_module} ${g.title_ar} ${g.title_en} ${g.business_question_ar}`
        .toLowerCase()
        .includes(q);
    });
  }, [gapCategory, gapSearch]);

  function handleExportGapMatrixExcel() {
    exportMultiSheetExcelXlsx({
      filename: `IFMS_Gap_Conflict_Matrix_v0_1_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: "Gaps & Conflicts (18)",
          columns: [
            { key: "id", header: "ID" },
            { key: "severity", header: isAr ? "الخطورة" : "Severity" },
            { key: "gates", header: isAr ? "البوابات المرتبطة" : "Linked Gates" },
            { key: "module", header: isAr ? "الموديول المتأثر" : "Dependent Module" },
            { key: "title", header: isAr ? "الفجوة / التعارض" : "Gap / Conflict" },
            { key: "question", header: isAr ? "السؤال التجاري/التقني" : "Business Question" },
            { key: "status", header: isAr ? "الحالة" : "Status" },
            { key: "evidence", header: isAr ? "الدليل المطلوب" : "Required Evidence" },
            { key: "owner", header: isAr ? "المعتمد" : "Owner" },
            { key: "blocked", header: isAr ? "محجوب؟" : "Blocked?" },
            { key: "safe_rule", header: isAr ? "القاعدة التوافقية" : "Safe Non-Breaking Rule" },
          ],
          rows: IFMS_GAP_CONFLICT_MATRIX.map((g) => ({
            id: g.id,
            severity: g.severity.toUpperCase(),
            gates: g.linked_gates.join(", "),
            module: g.dependent_module,
            title: isAr ? g.title_ar : g.title_en,
            question: isAr ? g.business_question_ar : g.business_question_en,
            status: g.current_status,
            evidence: g.evidence_required_ar,
            owner: g.owner_approver,
            blocked: g.implementation_blocked ? "YES (HOLD)" : "NO (PROPOSAL)",
            safe_rule: g.safe_non_breaking_rule_ar,
          })),
        },
        {
          sheetName: "Compatibility Warnings (6)",
          columns: [
            { key: "code", header: "Warning ID" },
            { key: "title", header: isAr ? "التحذير" : "Warning" },
            { key: "detail", header: isAr ? "الإجراء التوافقي الآمن" : "Additive Mitigation" },
          ],
          rows: COMPATIBILITY_WARNINGS.map((w) => ({
            code: w.code,
            title: isAr ? w.titleAr : w.titleEn,
            detail: isAr ? w.detailAr : w.detailEn,
          })),
        },
      ],
    });
  }

  return (
    <div className="space-y-6">
      {/* MANDATORY FIELD PILOT / NON-STATUTORY NOTICE BANNER */}
      <Alert className="border-2 border-amber-500 bg-gradient-to-l from-amber-50 via-orange-50/70 to-rose-50/60 text-slate-900 shadow-sm">
        <AlertTriangle className="h-5 w-5 text-amber-700" />
        <AlertTitle className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-amber-950">
          <span>{isAr ? IFMS_FIELD_PILOT_MODE.bannerTitle_ar : IFMS_FIELD_PILOT_MODE.bannerTitle_en}</span>
          <Badge className="bg-amber-600 text-white hover:bg-amber-600 font-mono text-[10px]">
            {IFMS_FIELD_PILOT_MODE.mode}
          </Badge>
          <Badge variant="outline" className="border-rose-300 bg-rose-50 font-mono text-[10px] text-rose-900">
            GL Posted = FALSE
          </Badge>
        </AlertTitle>
        <AlertDescription className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-900">
          <p className="font-bold text-rose-950">
            {isAr ? IFMS_FIELD_PILOT_MODE.bannerMessage_ar : IFMS_FIELD_PILOT_MODE.bannerMessage_en}
          </p>
          <p className="text-[11px] text-slate-700">
            {isAr ? IFMS_FIELD_PILOT_MODE.guardrailsSummary_ar : IFMS_FIELD_PILOT_MODE.guardrailsSummary_en}
          </p>
        </AlertDescription>
      </Alert>

      {/* MANDATORY PROTOTYPE / NON-POSTING GOVERNANCE BANNER */}
      <div className="rounded-2xl border-2 border-amber-400/90 bg-gradient-to-l from-amber-50 via-white to-orange-50/70 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-600 text-white hover:bg-amber-600 font-mono text-[11px] px-2.5 py-0.5 gap-1">
                <FlaskConical className="h-3.5 w-3.5" />
                PROTOTYPE — غير مرحّل (NON-POSTING)
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px] border-rose-300 text-rose-800 bg-rose-50">
                NO LIVE GL POSTING
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px] border-rose-300 text-rose-800 bg-rose-50">
                NO EXTERNAL CONNECTION
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px] border-amber-300 text-amber-900 bg-amber-100/70">
                BUDGET_MODULE_ENABLED=FALSE
              </Badge>
              <Badge variant="outline" className="font-mono text-[10px] border-slate-300 text-slate-700 bg-white">
                SIT/UAT NOT EXECUTED
              </Badge>
            </div>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
              {isAr
                ? "بيئة التحليل والهيكلة الأولية والنماذج غير المرحّلة — IFMS Design Package v0.1 (READINESS_UPDATED)"
                : "IFMS Initial Architecture, Additive Schema & Non-Posting Prototype Workbench (v0.1 READINESS_UPDATED)"}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isAr
                ? "نطاق معزول وموسوم صراحةً كـ Prototype وفق تعليمات ANTIGRAVITY_MASTER_INSTRUCTIONS v1.2: لا يُنشئ أي قيد أستاذ عام، لا يعدّل قاعدة البيانات الحية، لا يتصل بأي نظام خارجي، ويحفظ المراجع المحمية (COA 407، المراكز 01–10، F13 Rev7/Rev7.1) وتعطيل الموازنة بالكامل."
                : "Isolated Prototype workspace strictly following ANTIGRAVITY_MASTER_INSTRUCTIONS v1.2: zero live GL postings, zero DB writes, zero external calls, preserving authoritative COA (407), Cost Centers (01–10), F13 Rev7/Rev7.1, and disabled Budget Module."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleExportGapMatrixExcel}
              className="h-8 text-xs gap-1.5 border-amber-300 bg-white text-amber-950 hover:bg-amber-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isAr ? "تصدير مصفوفة الفجوات (.xlsx)" : "Export Gap Matrix (.xlsx)"}</span>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link href="/settings?tab=ifms-governance">
                {isAr ? "سجل الـ 53 بوابة HOLD ←" : "53 HOLD Gates Register →"}
              </Link>
            </Button>
          </div>
        </div>

        {/* Key Numeric Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs pt-2 border-t border-amber-200/80">
          {[
            { labelAr: "حسابات COA المعتمدة", labelEn: "COA Accounts", val: `${FINAL_APPROVED_COA_STATS.total} (${FINAL_APPROVED_COA_STATS.postable} Post)` },
            { labelAr: "مراكز التكلفة / الأنشطة", labelEn: "Centers / Activities", val: "10 CC / 17 Act" },
            { labelAr: "مجالات الجاهزية", labelEn: "Readiness Domains", val: String(IFMS_MODULE_READINESS_MATRIX.length) },
            { labelAr: "بوابات HOLD المفتوحة", labelEn: "Open HOLD Gates", val: String(IFMS_HOLD_GATES_REGISTER.length) },
            { labelAr: "الفجوات والتعارضات", labelEn: "Tracked Gaps", val: String(IFMS_GAP_CONFLICT_MATRIX.length) },
            { labelAr: "حالة الموازنة والرقابة", labelEn: "Budget & Control", val: "OFF / DISABLED" },
          ].map((m) => (
            <div key={m.labelEn} className="rounded-lg border border-amber-200/60 bg-white/90 px-2.5 py-1.5">
              <span className="text-[10px] text-slate-500 block">
                {isAr ? m.labelAr : m.labelEn}
              </span>
              <span className="font-mono font-bold text-slate-900 text-[11px]">
                {m.val}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Main Prototype Tabs */}
      <Tabs defaultValue="architecture" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="architecture" className="gap-1.5 text-xs">
            <Database className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? "1. المعمارية والـ Schema التوافقي"
                : "1. Architecture & Additive Schema"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="master-data-prototype" className="gap-1.5 text-xs">
            <GitBranch className="h-3.5 w-3.5 text-orange-600" />
            <span>
              {isAr
                ? "2. نموذج الكيانات المعتمدة (Prototype)"
                : "2. Approved Entities Prototype"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="inventory-boundary" className="gap-1.5 text-xs">
            <Boxes className="h-3.5 w-3.5 text-indigo-600" />
            <span>
              {isAr
                ? "3. محاكي حدود المخزون الخارجي والإنتاج"
                : "3. External Inventory Boundary Sim"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="gaps-conflicts" className="gap-1.5 text-xs">
            <FileWarning className="h-3.5 w-3.5 text-rose-600" />
            <span>
              {isAr
                ? `4. مصفوفة الفجوات والتعارضات (${IFMS_GAP_CONFLICT_MATRIX.length} ↔ G-01–G-53)`
                : `4. Gap & Conflict Matrix (${IFMS_GAP_CONFLICT_MATRIX.length} ↔ G-01–G-53)`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="isolated-pilot" className="gap-1.5 text-xs">
            <FlaskConical className="h-3.5 w-3.5 text-emerald-700" />
            <span>
              {isAr
                ? "5. النسخة التجريبية المعزولة (Isolated Pilot)"
                : "5. Isolated Pilot Workbench"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="isolated-sit-uat" className="gap-1.5 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-blue-700" />
            <span>
              {isAr
                ? "6. بيئة SIT/UAT المعزولة (دورة شهر + قوائم تجريبية)"
                : "6. Isolated SIT/UAT (Full Month & Statements)"}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            TAB 1: ARCHITECTURE & ADDITIVE NON-BREAKING SCHEMA PROPOSAL
        =================================================================== */}
        <TabsContent value="architecture" className="space-y-6">
          {/* SHA-256 Manifest Reconciliation (GAP-01) — Conditionally Approved v0.2 + v0.1 Audit Trail */}
          <Alert variant="warning">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle className="text-xs font-bold">
              {isAr
                ? `تنبيه الحوكمة (${IFMS_COA_CHANGE_REQUEST_METADATA.approvalId}): INV-011 وINV-013 معتمدان كمحاكاة فقط (SIMULATION ONLY) مع بقاء Baseline Freeze وDOC-06 وSIT/UAT موقوفة`
                : `Governance Notice (${IFMS_COA_CHANGE_REQUEST_METADATA.approvalId}): INV-011 & INV-013 Approved as SIMULATION ONLY — Baseline Freeze, DOC-06 & SIT/UAT Remain Halted`}
            </AlertTitle>
            <AlertDescription className="text-[11px] mt-1 space-y-1">
              <p className="text-slate-800">
                {isAr
                  ? "أدوار الإصدارات: v0.1 (الحزمة المرجعية الأساسية) • v0.2 (بصمات SHA-256 لـ GAP-01 مع حفظ سجل v0.1) • v1.0 (ملحق COA-CR-2026-12-28-v1.0 والاعتماد التصميمي المشروط)."
                  : "Version Roles: v0.1 (Base Reference Package) • v0.2 (GAP-01 SHA-256 Manifest preserving v0.1) • v1.0 (COA-CR-2026-12-28-v1.0 Addendum & Conditional Design Approval)."}
              </p>
              <div className="font-mono" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verifiedEntries.map((d) => (
                  <div key={d.file}>
                    • {d.file} ({d.sizeBytes} B) | v0.1={d.v01HistoricalSha256.slice(0, 12)}… → v0.2={d.v02VerifiedSha256.slice(0, 16)}… [{d.matchResult}]
                  </div>
                ))}
              </div>
              <p className="font-semibold text-emerald-900">
                {isAr
                  ? `مرجع التحقق المستقل: ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verificationId} • proposed_additive_0009_staging_prototype.sql غير مُنفّذ حياً • INV-011 وINV-013 محاكاة فقط (SIMULATION ONLY) مع بقاء Baseline Freeze وDOC-06 وSIT/UAT موقوفة.`
                  : `Independent Verification Ref: ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verificationId} • proposed_additive_0009_staging_prototype.sql NOT executed live • INV-011 & INV-013 SIMULATION ONLY; Baseline Freeze, DOC-06 & SIT/UAT remain halted.`}
              </p>
            </AlertDescription>
          </Alert>

          {/* Additive Schema Tiers */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="border-emerald-200/80">
              <CardHeader className="pb-2">
                <Badge variant="success" className="w-fit text-[10px]">
                  {isAr ? "محمي دون حذف أو إعادة تسمية" : "PROTECTED EXISTING SCHEMA"}
                </Badge>
                <CardTitle className="text-sm pt-1">
                  {isAr ? "الجداول الأساسية القائمة (26+ جدولاً)" : "Core Existing Tables (Untouched)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-slate-600 space-y-2">
                <p className="font-mono leading-relaxed text-slate-800">
                  companies • branches • departments • fiscal_years • fiscal_periods • chart_of_accounts (407 Rev2) • cost_centers (01–10) • projects • customers • suppliers • journal_entries • journal_entry_lines • audit_logs • budgets (Read-Only) • budget_lines (Read-Only) • fixed_assets • intangible_assets
                </p>
                <p className="text-emerald-800 font-medium">
                  {isAr
                    ? "✔ صفر حذف (DROP) • صفر إعادة تسمية (RENAME) • صفر تعديل للقيود التاريخية."
                    : "✔ Zero DROP • Zero RENAME • Zero mutation of historical entries."}
                </p>
              </CardContent>
            </Card>

            <Card className="border-orange-200/80">
              <CardHeader className="pb-2">
                <Badge className="w-fit text-[10px] bg-orange-100 text-orange-900 border-orange-200 hover:bg-orange-100">
                  {isAr ? "ترحيلات إضافية متوافقة (0007 / 0008)" : "ADDITIVE MIGRATIONS (0007 / 0008)"}
                </Badge>
                <CardTitle className="text-sm pt-1">
                  {isAr ? "الكيانات المرجعية وإعدادات الحوكمة" : "Approved Master Data & Feature Flags"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-slate-600 space-y-2">
                <p className="font-mono leading-relaxed text-slate-800">
                  ifms_activities • ifms_reference_codes • academic_years (AYYYYY-YYYY) • schools • school_academic_years (PS01–PS06) • ifms_courses (CT01/CT02) • ifms_contracts • contract_academic_years • project_contracts • ifms_company_feature_flags (BUDGET_MODULE_ENABLED=FALSE)
                </p>
                <p className="text-orange-900 font-medium">
                  {isAr
                    ? "✔ محمية بـ RLS متعددة الشركات + قيود CHECK للتكويد والموازنة."
                    : "✔ Multi-company RLS + CHECK invariants on coding patterns & Budget OFF lock."}
                </p>
              </CardContent>
            </Card>

            <Card className="border-amber-300/90 bg-amber-50/30">
              <CardHeader className="pb-2">
                <Badge className="w-fit text-[10px] bg-amber-600 text-white hover:bg-amber-600">
                  {isAr ? "مقترح مبدئي غير مُنفَّذ (0009 Proposal)" : "PROPOSED STAGING BLUEPRINT (0009)"}
                </Badge>
                <CardTitle className="text-sm pt-1">
                  {isAr ? "جداول الاستقبال والتتبع غير المرحّلة" : "Non-Posting Staging Proposal (WS-21)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[11px] text-slate-600 space-y-2">
                <p className="font-mono leading-relaxed text-slate-800">
                  ifms_external_inventory_events (EXT-01..07 + Unique Event ID + No Journals) • ifms_production_orders (Material WIP; Labor/OH Held) • ifms_payroll_worksheets (Original=Dist+Undist) • ifms_product_activities (M:N; NO Cost Center on Product)
                </p>
                <p className="text-amber-900 font-medium">
                  {isAr
                    ? "⚠ مسودة معمارية في docs/architecture فقط — لا DDL إنتاجي قبل موافقة WS-21."
                    : "⚠ Architecture proposal only in docs/architecture — not deployed to live DB."}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* 6 Data Compatibility Warnings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                <span>
                  {isAr
                    ? "ملخص تحذيرات التوافق ومنع كسر البيانات في التحديثات اللاحقة (W-01 إلى W-06)"
                    : "Non-Breaking Data Compatibility Warnings (W-01 to W-06)"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {COMPATIBILITY_WARNINGS.map((w) => (
                <div
                  key={w.code}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold bg-amber-100 text-amber-950 px-1.5 py-0.5 rounded">
                      {w.code}
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      {isAr ? w.titleAr : w.titleEn}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {isAr ? w.detailAr : w.detailEn}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Budget Disabled Confirmation Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Lock className="h-4 w-4 text-amber-700" />
              <span>
                {isAr
                  ? "تأكيد وضع الموازنة: الموديول والرقابة معطّلان بالكامل دون تعطيل PR/PO/العقود أو القيود"
                  : "Budget Lock Confirmed: Module & Control Disabled; PR/PO/Contracts/GL Unaffected"}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              <Badge variant="secondary">
                BUDGET_MODULE_ENABLED={String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED).toUpperCase()}
              </Badge>
              <Badge variant="secondary">
                BUDGET_PLANNING_MODE={IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE}
              </Badge>
              <Badge variant="secondary">
                BUDGET_CONTROL_ENABLED={String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED).toUpperCase()}
              </Badge>
            </div>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 2: APPROVED ENTITIES NON-POSTING PROTOTYPE WORKFLOWS
        =================================================================== */}
        <TabsContent value="master-data-prototype" className="space-y-6">
          {/* 2A: Authoritative COA 407 Eligibility Guard */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span>
                    {isAr
                      ? "فاحص صلاحية الترحيل المباشر ضد 01_COA_Master_Current.xlsx (407 حسابات — PROTOTYPE)"
                      : "Live COA Posting Eligibility Guard against 01_COA_Master_Current.xlsx (407 Accounts)"}
                  </span>
                </CardTitle>
                <Badge variant="outline" className="font-mono text-[10px]">
                  COA-CHK-01 / COA-CHK-02
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {isAr
                  ? "يمنع الترحيل لأي حساب تجميعي أو نشط غير قابل للترحيل (مثل 110101، 110102، 110104، 110301، 120602، 311501، 510202) وأي كود غير موجود."
                  : "Blocks group/non-postable active accounts (110101, 110102, 110104, 110301, 120602, 311501, 510202) and invented codes."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  dir="ltr"
                  value={coaCodeInput}
                  onChange={(e) => setCoaCodeInput(e.target.value)}
                  className="h-8 w-44 font-mono text-xs"
                  placeholder="110101"
                />
                <div className="flex flex-wrap gap-1">
                  {[
                    "110101",
                    "110102",
                    "110104",
                    "110301",
                    "120602",
                    "311501",
                    "510202",
                    "5207",
                    "5313",
                    "110109",
                    "11019002",
                    "11019004",
                    "11019005",
                    "11019006",
                    "11019008",
                    "120403",
                    "570501",
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setCoaCodeInput(sample)}
                      className={`rounded border px-2 py-0.5 font-mono text-[10.5px] transition-colors ${
                        coaCodeInput === sample
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCrAddendum}
                  onChange={(e) => setIncludeCrAddendum(e.target.checked)}
                />
                <span>
                  {isAr
                    ? "تضمين حسابات سجل طلب التغيير الموحّد COA-CR-2026-12-28 (7 حسابات إضافية — وضع Prototype فقط، مع بقاء W-02/W-06 محظورة)"
                    : "Include approved COA-CR-2026-12-28 Addendum (7 additive accounts — Prototype only; W-02/W-06 remain strictly blocked)"}
                </span>
              </label>
              <div
                className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                  coaCheck.eligible
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                    : "border-rose-200 bg-rose-50/80 text-rose-950"
                }`}
              >
                {coaCheck.eligible ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {isAr ? coaCheck.message_ar : coaCheck.message_en}
                  </p>
                  {coaCheck.account && (
                    <p className="text-[11px] opacity-80 font-mono">
                      Level {coaCheck.account.level} • Class: {coaCheck.account.account_class} • Normal:{" "}
                      {coaCheck.account.normal_balance} • is_postable: {String(coaCheck.account.is_postable)}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2D: Controlled COA Change Request Addendum v1.0 (7 Approved Additive Accounts + 5403 / 220405 Controls) */}
          <Card className="border-orange-200/90">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-orange-600" />
                  <span>
                    {isAr
                      ? `سجل طلب التغيير الموحّد لشجرة الحسابات (${IFMS_COA_CHANGE_REQUEST_METADATA.addendumId} — PROTOTYPE ADDENDUM)`
                      : `Controlled COA Change Request Addendum (${IFMS_COA_CHANGE_REQUEST_METADATA.addendumId} — PROTOTYPE)`}
                  </span>
                </CardTitle>
                <Badge className="bg-emerald-100 text-emerald-900 border-emerald-200 hover:bg-emerald-100 font-mono text-[10px]">
                  {IFMS_COA_CHANGE_REQUEST_METADATA.approvalId} • Conditionally Approved (7 Accounts • 407 Base Unchanged)
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {isAr
                  ? "الحسابات الـ 7 المعتمدة (5207، 5313، 110109، 11019002، 11019004، 11019005، 11019006) مع حصر 5403 على G&A (06–10) والفصل التحليلي الإلزامي في 220405 وحماية W-02/W-06."
                  : "7 approved additive accounts (5207, 5313, 110109, 11019002, 11019004, 11019005, 11019006), 5403 G&A restriction (06–10), 220405 analytical split, and W-02/W-06 non-postable protection."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="py-2 px-2.5 text-start font-mono">{isAr ? "الكود" : "Code"}</th>
                      <th className="py-2 px-2.5 text-start font-mono">{isAr ? "الأب" : "Parent"}</th>
                      <th className="py-2 px-2.5 text-start">{isAr ? "المجال" : "Domain"}</th>
                      <th className="py-2 px-2.5 text-start">{isAr ? "الاسم بالعربية / EN" : "Account Name"}</th>
                      <th className="py-2 px-2.5 text-start">{isAr ? "الطبيعة والربط" : "Balance & Pairing"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {IFMS_COA_CHANGE_REQUEST_ACCOUNTS.map((a) => (
                      <tr key={a.code} className="hover:bg-orange-50/30">
                        <td className="py-2 px-2.5 font-mono font-bold text-orange-700">{a.code}</td>
                        <td className="py-2 px-2.5 font-mono text-slate-500">{a.parent_code}</td>
                        <td className="py-2 px-2.5 text-[11px] font-semibold">{a.domain}</td>
                        <td className="py-2 px-2.5">
                          <span className="font-semibold text-slate-900 block">{a.name_ar}</span>
                          <span className="text-[10.5px] text-slate-500" dir="ltr">{a.name_en}</span>
                        </td>
                        <td className="py-2 px-2.5 text-[11px] text-slate-600">
                          <span className="font-mono font-semibold uppercase me-1.5">{a.normal_balance}</span>
                          • {isAr ? a.scope_rule_ar : a.scope_rule_en}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* Existing 5403 & 220405 Scope Controls + W-02/W-06 Strip */}
                <div className="rounded-xl border bg-slate-50/70 p-3 space-y-2 text-[11px]">
                  <p className="font-bold text-slate-900">
                    {isAr ? "ضوابط الحسابات القائمة والمحظورة:" : "Existing Scope & Non-Postable Controls:"}
                  </p>
                  {IFMS_EXISTING_ACCOUNT_SCOPE_CONTROLS.map((ctrl) => (
                    <div key={ctrl.code} className="rounded-lg border bg-white p-2">
                      <span className="font-mono font-bold text-primary">{ctrl.code}</span> —{" "}
                      <span className="font-semibold">{ctrl.name_ar}</span>
                      <p className="text-slate-600 mt-0.5">{isAr ? ctrl.rule_ar : ctrl.rule_en}</p>
                    </div>
                  ))}
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 text-rose-900">
                    <span className="font-bold">W-02 / W-06 Non-Postable (posting_allowed=False): </span>
                    <span className="font-mono">{IFMS_PROTECTED_NON_POSTABLE_CODES.join(", ")}</span>
                  </div>
                </div>

                {/* Live 5207 / 5313 / 5403 & 220405 Subledger Split Tester */}
                <div className="rounded-xl border p-3 space-y-2.5 text-xs">
                  <p className="font-bold text-slate-900">
                    {isAr
                      ? "فاحص توجيه التأمينات الاجتماعية (5207 / 5313 / 5403) وفصل 220405"
                      : "Employer SI Routing (5207 / 5313 / 5403) & 220405 Split Checker"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">{isAr ? "مركز التكلفة (01–10)" : "Cost Center"}</Label>
                      <select
                        value={siCc}
                        onChange={(e) => setSiCc(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                      >
                        <option value="01">01 Operations (→ 5207)</option>
                        <option value="02">02 Tech Mgmt (→ 5207)</option>
                        <option value="03">03 Software Dev (→ 5207)</option>
                        <option value="04">04 Curriculum (→ 5207)</option>
                        <option value="05">05 Sales & Mktg (→ 5313)</option>
                        <option value="06">06 Finance G&A (→ 5403)</option>
                        <option value="08">08 Admin G&A (→ 5403)</option>
                        <option value="10">10 Executive G&A (→ 5403)</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">{isAr ? "الحساب المختار" : "Chosen Account"}</Label>
                      <select
                        value={siAcc}
                        onChange={(e) => setSiAcc(e.target.value)}
                        className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                      >
                        <option value="5207">5207 (Operational SI)</option>
                        <option value="5313">5313 (Sales & Mktg SI)</option>
                        <option value="5403">5403 (G&A Only)</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">{isAr ? "حصة الموظف (220405)" : "Employee Portion"}</Label>
                      <Input dir="ltr" value={siEmp} onChange={(e) => setSiEmp(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">{isAr ? "حصة الشركة (220405)" : "Employer Portion"}</Label>
                      <Input dir="ltr" value={siEmployer} onChange={(e) => setSiEmployer(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={siSplitRecorded}
                      onChange={(e) => setSiSplitRecorded(e.target.checked)}
                    />
                    <span>{isAr ? "تم تسجيل الفصل التحليلي (موظف / شركة) في 220405" : "Analytical split recorded on 220405"}</span>
                  </label>
                  <div
                    className={`rounded-lg border p-2 text-[11px] ${
                      siValidation.valid
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                        : "border-rose-200 bg-rose-50/80 text-rose-950"
                    }`}
                  >
                    {siValidation.valid
                      ? isAr
                        ? `✔ توجيه صحيح (${siAcc}) وإجمالي التزام 220405 = ${siValidation.totalLiability220405} مع فصل تحليلي كامل.`
                        : `✔ Valid routing (${siAcc}); Total 220405 Liability = ${siValidation.totalLiability220405} with analytical split.`
                      : (isAr ? siValidation.errors_ar : siValidation.errors_en).join(" | ")}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* 2B: Academic Year + School Participation Prototype */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  {isAr
                    ? "نموذج السنة الدراسية ومشاركة المدرسة (Updates 4, 5, 16, 18 — غير مرحّل)"
                    : "Academic Year & School Participation Prototype (Updates 4, 5, 16, 18)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-[11px]">AY Code</Label>
                    <Input
                      dir="ltr"
                      value={ayCode}
                      onChange={(e) => setAyCode(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Start</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={ayStart}
                      onChange={(e) => setAyStart(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">End</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={ayEnd}
                      onChange={(e) => setAyEnd(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "من حالة (Update 5)" : "From State"}</Label>
                    <select
                      value={ayFrom}
                      onChange={(e) => setAyFrom(e.target.value as AcademicYearState)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {(["Draft", "Planned", "Active", "On Hold", "Completed", "Closed"] as AcademicYearState[]).map(
                        (s) => (
                          <option key={s} value={s}>{s}</option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "إلى حالة (Update 5)" : "To State"}</Label>
                    <select
                      value={ayTo}
                      onChange={(e) => setAyTo(e.target.value as AcademicYearState)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {(["Draft", "Planned", "Active", "On Hold", "Completed", "Closed"] as AcademicYearState[]).map(
                        (s) => (
                          <option key={s} value={s}>{s}</option>
                        )
                      )}
                    </select>
                  </div>
                </div>
                <div
                  className={`rounded-lg border p-2.5 text-[11px] ${
                    ayResult.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                      : "border-rose-200 bg-rose-50/80 text-rose-900"
                  }`}
                >
                  {ayResult.valid
                    ? isAr
                      ? "✔ كود السنة الدراسية والانتقال مطابقان لقرارات Updates 4–5."
                      : "✔ Academic Year code and transition comply with Updates 4–5."
                    : (isAr ? ayResult.errors_ar : ayResult.errors_en).join(" | ")}
                </div>

                <div className="border-t pt-3 grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">School Code</Label>
                    <Input
                      dir="ltr"
                      value={schCode}
                      onChange={(e) => setSchCode(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Participation Status (PS01–PS06)</Label>
                    <select
                      value={partStatus}
                      onChange={(e) => setPartStatus(e.target.value)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      {["PS01", "PS02", "PS03", "PS04", "PS05", "PS06"].map((ps) => (
                        <option key={ps} value={ps}>{ps}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">Participation Start</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={partStart}
                      onChange={(e) => setPartStart(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Participation End</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={partEnd}
                      onChange={(e) => setPartEnd(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <div
                  className={`rounded-lg border p-2.5 text-[11px] ${
                    partResult.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                      : "border-rose-200 bg-rose-50/80 text-rose-900"
                  }`}
                >
                  {partResult.valid
                    ? isAr
                      ? "✔ مشاركة المدرسة (School_Academic_Year) مطابقة لقرارات Updates 16–18."
                      : "✔ School participation bounds & PS status comply with Updates 16–18."
                    : (isAr ? partResult.errors_ar : partResult.errors_en).join(" | ")}
                </div>
              </CardContent>
            </Card>

            {/* 2C: Curriculum / Training PREP & DEV Project Prototype */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  {isAr
                    ? "نموذج مشروعات إعداد وتطوير المناهج والبرامج (PREP / DEV — Updates 94–100 & F13)"
                    : "Curriculum / Training PREP & DEV Project Prototype (Updates 94–100 & F13)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "كود المشروع (PREP/DEV)" : "Project Code"}</Label>
                    <Input
                      dir="ltr"
                      value={prjCode}
                      onChange={(e) => setPrjCode(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "النشاط الإلزامي (CC 04)" : "Mandatory Activity"}</Label>
                    <select
                      value={prjAct}
                      onChange={(e) =>
                        setPrjAct(e.target.value as "401" | "402" | "403" | "404")
                      }
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="401">401 — إعداد مناهج جديدة (-PREP)</option>
                      <option value="402">402 — تطوير مناهج قائمة (-DEV)</option>
                      <option value="403">403 — إعداد محتوى تدريبي (-PREP)</option>
                      <option value="404">404 — تطوير محتوى تدريبي (-DEV)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "مرجع المشروع الأصلي (لـ DEV)" : "Original Project Ref"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="PRJ-000001-PREP"
                      value={prjOrig}
                      onChange={(e) => setPrjOrig(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "مرجع الدورة (403/404 الخاص)" : "Course Ref (403/404)"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="CRS-000001"
                      value={prjCourse}
                      onChange={(e) => setPrjCourse(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "اختبار إدخال مدرسة (OD-01)" : "Test School (OD-01)"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="فارغ (غير منطبق)"
                      value={prjSchool}
                      onChange={(e) => setPrjSchool(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "اختبار إدخال عقد (OD-07)" : "Test Contract (OD-07)"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="فارغ (لا عقود حالياً)"
                      value={prjContract}
                      onChange={(e) => setPrjContract(e.target.value)}
                      className="mt-1 h-8 font-mono text-xs"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prjCourseSpecific}
                    onChange={(e) => setPrjCourseSpecific(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? "محتوى تدريبي مخصص لدورة بعينها (Update 100 / OD-05 — لا يُرسمل)"
                      : "Course-specific training content (Update 100 / OD-05 — expensed)"}
                  </span>
                </label>

                <div
                  className={`rounded-lg border p-3 text-[11px] space-y-1 ${
                    prjResult.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  {prjResult.valid ? (
                    <>
                      <p className="font-bold">
                        {isAr
                          ? "✔ مسودة المشروع مطابقة لضوابط Updates 94–100 وF13 (OD-01–OD-07)"
                          : "✔ Prototype project complies with Updates 94–100 & F13 (OD-01–OD-07)"}
                      </p>
                      <p className="opacity-80">
                        {isAr
                          ? "ملاحظة Update 93: هذا الفحص تصميمي غير مرحّل ولا يعني رسملة تلقائية أو استخدام 11030201."
                          : "Update 93 Note: Non-posting validation only — zero auto-capitalization and zero auto-use of 11030201."}
                      </p>
                    </>
                  ) : (
                    <ul className="list-disc ps-4 space-y-0.5">
                      {(isAr ? prjResult.errors_ar : prjResult.errors_en).map((er, i) => (
                        <li key={i}>{er}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 3: EXTERNAL INVENTORY & INTERNAL PRODUCTION BOUNDARY SIMULATOR
        =================================================================== */}
        <TabsContent value="inventory-boundary" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <Card className="xl:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-indigo-600" />
                  <span>
                    {isAr
                      ? "محاكي استقبال أحداث المخزون الخارجي (EXT-01..EXT-07 — Prototype)"
                      : "External Inventory Event Ingestion Simulator (EXT-01..EXT-07)"}
                  </span>
                </CardTitle>
                <CardDescription className="text-xs">
                  {isAr
                    ? "يطبّق قرار OD-INV-03: الخارجي يرسل حركات وكميات وقيم فقط، ويرفض فوراً أي قيد محاسبي وارد أو حدث مكرر — دون اتصال خارجي أو ترحيل حي."
                    : "Enforces OD-INV-03: accepts movements/quantities/valuation only, quarantines prohibited journal payloads & duplicates — zero external calls or live GL posting."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSimulateExternalEvent} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">Unique Event ID</Label>
                      <Input
                        dir="ltr"
                        value={evId}
                        onChange={(e) => setEvId(e.target.value)}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Event Type</Label>
                      <select
                        value={evType}
                        onChange={(e) =>
                          setEvType(e.target.value as ExternalInventoryEventType)
                        }
                        className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                      >
                        <option value="EXT-01">EXT-01 Material Issue → WIP</option>
                        <option value="EXT-02">EXT-02 Material Return</option>
                        <option value="EXT-04">EXT-04 FG Receipt Confirm</option>
                        <option value="EXT-05">EXT-05 Valuation Snapshot</option>
                        <option value="EXT-06">EXT-06 Stock Adjustment</option>
                        <option value="EXT-07">EXT-07 Purchase Receipt</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-[11px]">Item SKU</Label>
                      <Input
                        dir="ltr"
                        value={evSku}
                        onChange={(e) => setEvSku(e.target.value)}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Production Order (IFMS)</Label>
                      <Input
                        dir="ltr"
                        value={evPo}
                        onChange={(e) => setEvPo(e.target.value)}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Quantity</Label>
                      <Input
                        dir="ltr"
                        value={evQty}
                        onChange={(e) => setEvQty(e.target.value)}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">External Valuation (EGP)</Label>
                      <Input
                        dir="ltr"
                        value={evAmount}
                        onChange={(e) => setEvAmount(e.target.value)}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 p-2.5 text-[11px] font-semibold text-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evIncludeProhibitedJournal}
                      onChange={(e) =>
                        setEvIncludeProhibitedJournal(e.target.checked)
                      }
                    />
                    <span>
                      {isAr
                        ? "اختبار اختراق الحدود: إرفاق قيد محاسبي داخل الرسالة (يجب رفضه وعزله فوراً وفق OD-INV-03)"
                        : "Boundary Violation Test: Include Journal Lines in External Payload (Must Quarantine per OD-INV-03)"}
                    </span>
                  </label>

                  <Button type="submit" className="w-full gap-1.5 text-xs">
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      {isAr
                        ? "تشغيل المحاكاة في الذاكرة (بدون ترحيل GL)"
                        : "Run In-Memory Boundary Check (Non-Posting)"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="xl:col-span-3">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  {isAr
                    ? "مجمّع تكلفة أمر الإنتاج وسجل العزل (Staging & Quarantine Log — PROTOTYPE)"
                    : "Internal Production Order Cost Build-Up & Quarantine Log (PROTOTYPE)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 3 Cost Buckets demonstrating HOLD gates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <span className="text-[10px] font-bold text-emerald-800 block">
                      {isAr ? "مواد WIP مقبولة (Staging)" : "Staged Material WIP"}
                    </span>
                    <span className="font-mono text-base font-extrabold text-emerald-950">
                      {totalStagedWipMaterial.toLocaleString("en-US")} EGP
                    </span>
                    <span className="text-[10px] text-emerald-700 block">
                      {isAr ? "تقييم معلّق بـ G-10 (بدون قيد GL)" : "Valuation G-10 HOLD (No GL)"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                    <span className="text-[10px] font-bold text-indigo-900 block">
                      {isAr ? "العمالة المباشرة (PAY-009 محاكاة)" : "Direct Labor (PAY-009 Sim)"}
                    </span>
                    <span className="font-mono text-base font-extrabold text-indigo-950">
                      {pay009Result.valid && pay009Result.simulated_preview_entry
                        ? `${Number(pay009Result.simulated_preview_entry.amount_base).toLocaleString("en-US")} EGP`
                        : "BLOCKED"}
                    </span>
                    <span className="text-[10px] text-indigo-800 block">
                      {isAr ? "محاكاة غير مرحّلة (SOD-08)" : "Non-Posting Sim (SOD-08)"}
                    </span>
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                    <span className="text-[10px] font-bold text-indigo-900 block">
                      {isAr ? "التكاليف غير المباشرة (INV-011 خيار ب)" : "Mfg Overhead (INV-011 Opt B)"}
                    </span>
                    <span className="font-mono text-base font-extrabold text-indigo-950">
                      {inv011Result.valid
                        ? `${Number(inv011Result.absorbed_overhead_base).toLocaleString("en-US")} EGP`
                        : "CFO / HOLD"}
                    </span>
                    <span className="text-[10px] text-indigo-800 block">
                      {isAr ? "SIMULATION ONLY — دائن OH_CLEARING_PENDING" : "SIM ONLY — CR OH_CLEARING_PENDING"}
                    </span>
                  </div>
                </div>

                {/* Simulated Log */}
                {simLogs.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                    {isAr
                      ? "اضغط «تشغيل المحاكاة» لتجربة قبول حدث EXT-01، ثم اضغط مرة أخرى بنفس المعرّف لرؤية عزل التكرار (Idempotency)، أو جرّب إرفاق قيد محاسبي لرؤية حظر OD-INV-03."
                      : "Click Run Simulation to test EXT-01 staging, click again with the same Event ID to verify duplicate quarantine, or toggle journal payload to verify OD-INV-03 rejection."}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[320px] overflow-y-auto">
                    {simLogs.map((log) => (
                      <div
                        key={log.id}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${
                          log.result.accepted
                            ? "border-emerald-200 bg-emerald-50/50"
                            : "border-rose-200 bg-rose-50/70"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {log.event_id} • {log.event_type} • {log.sku} ({log.qty} × {log.amount} {log.currency})
                          </span>
                          <Badge
                            variant={log.result.accepted ? "success" : "destructive"}
                            className="font-mono text-[10px]"
                          >
                            {log.result.disposition}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-700">
                          {isAr ? log.result.reason_ar : log.result.reason_en}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">
                          GL Posted: FALSE • Held Gates: {log.result.held_gates.join(", ")}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 3B: PAY-009 (Labor Clearing + SOD-08), INV-010 & INV-012 Non-Posting Design Simulators */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="border-indigo-200/80">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold">
                    {isAr
                      ? "محاكي PAY-009: مقاصة العمالة المباشرة إلى 120403 (مع SOD-08 ومنع الازدواج — غير مرحّل)"
                      : "PAY-009 Simulator: Direct Labor Clearing → 120403 WIP (SOD-08 + Zero Double Expense)"}
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-[10px]">PROTOTYPE</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "مُعدّ التوزيع (SOD-08)" : "Preparer (SOD-08)"}</Label>
                    <Input dir="ltr" value={payPrepUser} onChange={(e) => setPayPrepUser(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "المعتمد النهائي (SOD-08)" : "Approver (SOD-08)"}</Label>
                    <Input dir="ltr" value={payApprUser} onChange={(e) => setPayApprUser(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "إجمالي تكلفة العمالة الأصلية" : "Original Total Labor"}</Label>
                    <Input dir="ltr" value={payOrigTotal} onChange={(e) => setPayOrigTotal(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "الموزّع على الإنتاج (120403)" : "Distributed to 120403"}</Label>
                    <Input dir="ltr" value={payDistDirect} onChange={(e) => setPayDistDirect(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "غير الموزّع (مركز الموظف)" : "Undistributed Cost"}</Label>
                    <Input dir="ltr" value={payUndist} onChange={(e) => setPayUndist(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "الساعات الفعلية وحساب المصدر" : "Hours & Source Account"}</Label>
                    <div className="mt-1 grid grid-cols-2 gap-1">
                      <Input dir="ltr" value={payHours} onChange={(e) => setPayHours(e.target.value)} className="h-8 font-mono text-xs" />
                      <select
                        value={paySrcAcc}
                        onChange={(e) => setPaySrcAcc(e.target.value as "5201" | "5401")}
                        className="h-8 rounded-md border border-input bg-background px-1.5 font-mono text-xs"
                      >
                        <option value="5201">5201</option>
                        <option value="5401">5401</option>
                      </select>
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payRecognizedFirst}
                    onChange={(e) => setPayRecognizedFirst(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? `تم إثبات الرواتب أولاً في ${paySrcAcc} (Decision 92 — منع ازدواج المصروف)`
                      : `Payroll recognized first in ${paySrcAcc} (Decision 92 — prevents double expense)`}
                  </span>
                </label>

                <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-2.5 space-y-2">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-violet-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={payEscEnabled}
                      onChange={(e) => setPayEscEnabled(e.target.checked)}
                    />
                    <span>
                      {isAr
                        ? "تصعيد استثنائي موثّق من المدير المالي عند وجود LABOR_UNDISTRIBUTED_PENDING > 0 (سبب التأجيل + تاريخ التسوية المتوقع)"
                        : "Documented CFO Deferral Escalation when LABOR_UNDISTRIBUTED_PENDING > 0 (Reason + Expected Settlement Date)"}
                    </span>
                  </label>
                  {payEscEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      <Input
                        dir="ltr"
                        value={payEscCfo}
                        onChange={(e) => setPayEscCfo(e.target.value)}
                        placeholder="CFO ID"
                        className="h-7 font-mono text-[11px] bg-white"
                      />
                      <Input
                        dir="ltr"
                        type="date"
                        value={payEscExpectedDate}
                        onChange={(e) => setPayEscExpectedDate(e.target.value)}
                        className="h-7 font-mono text-[11px] bg-white"
                      />
                      <Input
                        value={payEscReason}
                        onChange={(e) => setPayEscReason(e.target.value)}
                        placeholder={isAr ? "سبب التأجيل الموثّق" : "Deferral Reason"}
                        className="h-7 text-[11px] bg-white"
                      />
                    </div>
                  )}
                </div>

                <div
                  className={`rounded-xl border p-3 text-[11px] space-y-1.5 ${
                    pay009Result.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  {pay009Result.valid && pay009Result.simulated_preview_entry ? (
                    <>
                      <p className="font-bold">
                        {isAr
                          ? `✔ محاكاة PAY-009 صالحة (SIMULATED_NON_POSTING — لم يُرحّل قيد GL)`
                          : `✔ PAY-009 Simulation Valid (SIMULATED_NON_POSTING — Zero GL Posted)`}
                      </p>
                      <p className="font-mono">
                        DR {pay009Result.simulated_preview_entry.debit_account} ({pay009Result.simulated_preview_entry.amount_base}) /{" "}
                        {pay009Result.simulated_preview_entry.credit_mechanism} | Net Salary Delta ={" "}
                        {pay009Result.simulated_preview_entry.net_company_salary_expense_delta}
                      </p>
                      <div
                        className={`mt-1 rounded border px-2 py-1.5 ${
                          pay009Result.month_close_gate.status === "READY_FOR_MONTH_CLOSE"
                            ? "border-emerald-300 bg-emerald-100/70 text-emerald-950"
                            : pay009Result.month_close_gate.status ===
                                "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING"
                              ? "border-violet-300 bg-violet-100/70 text-violet-950"
                              : "border-rose-300 bg-rose-100/80 text-rose-950"
                        }`}
                      >
                        <span className="font-mono font-bold block">
                          Month-Close Gate: {pay009Result.month_close_gate.status} (GL Posted: FALSE)
                        </span>
                        <span>
                          {isAr
                            ? pay009Result.month_close_gate.message_ar
                            : pay009Result.month_close_gate.message_en}
                        </span>
                      </div>
                    </>
                  ) : (
                    <ul className="list-disc ps-4 space-y-0.5">
                      {(isAr ? pay009Result.errors_ar : pay009Result.errors_en).map((er, i) => (
                        <li key={i}>{er}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-indigo-200/80">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  {isAr
                    ? "محاكي INV-010 (صرف المواد → 120403) وINV-012 (الإنتاج التام 120404/120403) والبنود المعلّقة"
                    : "INV-010 (Material → 120403), INV-012 (FG 120404/120403) & Gated Rules"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "INV-010 حساب مصدر المواد" : "INV-010 Material Source"}</Label>
                    <select
                      value={inv10Src}
                      onChange={(e) => setInv10Src(e.target.value)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="120401">120401 Raw Materials</option>
                      <option value="120402">120402 Packing Materials</option>
                      <option value="120407">120407 Supplies & Consumables</option>
                      <option value="120490">120490 (Invalid Test)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "قيمة صرف المواد (EXT-01)" : "Material Issue Value"}</Label>
                    <Input dir="ltr" value={inv10Amt} onChange={(e) => setInv10Amt(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "INV-012 كمية الإنتاج المكتمل" : "Completed Qty"}</Label>
                    <Input dir="ltr" value={inv12CompletedQty} onChange={(e) => setInv12CompletedQty(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "كمية استلام المخزن (EXT-04)" : "EXT-04 Received Qty"}</Label>
                    <Input dir="ltr" value={inv12ReceivedQty} onChange={(e) => setInv12ReceivedQty(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inv12Confirmed}
                    onChange={(e) => setInv12Confirmed(e.target.checked)}
                  />
                  <span>{isAr ? "تأكيد استلام المخزن الخارجي EXT-04 متوفر" : "External Warehouse Receipt (EXT-04) Confirmed"}</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className={`rounded-lg border p-2 ${inv010Result.valid ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : "border-rose-200 bg-rose-50/80 text-rose-950"}`}>
                    <p className="font-bold font-mono">INV-010: {inv010Result.disposition}</p>
                    <p className="mt-0.5">
                      {inv010Result.valid
                        ? `Preview: DR ${inv010Result.preview_debit} / CR ${inv010Result.preview_credit} (${inv010Result.amount_base}) — Non-Posting`
                        : (isAr ? inv010Result.errors_ar : inv010Result.errors_en).join(" | ")}
                    </p>
                  </div>
                  <div className={`rounded-lg border p-2 ${inv012Result.valid ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : "border-rose-200 bg-rose-50/80 text-rose-950"}`}>
                    <p className="font-bold font-mono">INV-012: {inv012Result.disposition}</p>
                    <p className="mt-0.5">
                      {inv012Result.valid
                        ? `Preview: DR ${inv012Result.preview_debit} / CR ${inv012Result.preview_credit} | Unit Cost: ${inv012Result.unit_cost_base} — Non-Posting`
                        : (isAr ? inv012Result.errors_ar : inv012Result.errors_en).join(" | ")}
                    </p>
                  </div>
                </div>

                {/* Explicitly Governed Rules (INV-011/013 Simulation Only + EXT-01..EXT-07 Quarantine) */}
                <div className="space-y-1.5 pt-2 border-t">
                  <p className="text-[11px] font-bold text-amber-950">
                    {isAr
                      ? "ضوابط القواعد المحكومة (INV-011 / INV-013 محاكاة فقط + EXT-01..EXT-07 عزل فقط):"
                      : "Governed Rules (INV-011 / INV-013 Simulation Only + EXT-01..EXT-07 Quarantine Only):"}
                  </p>
                  {IFMS_GATED_INVENTORY_RULES.map((gr) => (
                    <div key={gr.rule_id} className="rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-[10.5px]">
                      <span className="font-mono font-bold text-amber-900">{gr.rule_id}</span>{" "}
                      <Badge variant="outline" className="text-[9px] font-mono mx-1">{gr.status}</Badge>
                      <span className="text-slate-700">{isAr ? gr.note_ar : gr.note_en}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 3C: INV-011 (Manufacturing Overhead) & INV-013 (COGS on Confirmed POD) — Option B Simulation Only */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* INV-011 Simulator */}
            <Card className="border-violet-200/90">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold">
                    {isAr
                      ? "محاكي INV-011: التكاليف الصناعية غير المباشرة (خيار ب — SIMULATION ONLY)"
                      : "INV-011 Simulator: Manufacturing Overhead (Option B — SIMULATION ONLY)"}
                  </CardTitle>
                  <Badge className="bg-violet-100 text-violet-900 border-violet-200 hover:bg-violet-100 font-mono text-[10px]">
                    DR 120403 / CR OH_CLEARING_PENDING (HOLD)
                  </Badge>
                </div>
                <CardDescription className="text-[11px]">
                  {isAr
                    ? "أساس التحميل الوحيد المعتمد بالتجربة: ساعات العمل المباشرة فقط إلى 120403 مقابل OH_CLEARING_PENDING (مع إيقاف الاعتماد التلقائي على نسبة المواد المباشرة)؛ وتُحال أي فروق (زيادة أو نقص تحميل) لمراجعة المدير المالي قبل إقفال الشهر."
                    : "Sole approved pilot basis: Direct Labor Hours ONLY to 120403 / OH_CLEARING_PENDING (Direct Materials % disabled); any over/under-absorbed variance routed to CFO review prior to month close."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "توقيت التحميل (Trigger)" : "Allocation Timing"}</Label>
                    <select
                      value={inv11Timing}
                      onChange={(e) => setInv11Timing(e.target.value as Inv011TimingTrigger)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="MONTHLY_CLOSE">MONTHLY_CLOSE (شهري)</option>
                      <option value="PRODUCTION_ORDER_CLOSE">PRODUCTION_ORDER_CLOSE (إغلاق أمر الإنتاج)</option>
                      <option value="AD_HOC_UNAPPROVED">AD_HOC_UNAPPROVED (اختبار رفض)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "أساس التحميل (ساعات العمل فقط)" : "Allocation Basis (Labor Hours Only)"}</Label>
                    <select
                      value={inv11DriverMode}
                      onChange={(e) => setInv11DriverMode(e.target.value as Inv011DriverMode)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="DIRECT_LABOR_HOURS_FIXED_RATE">ساعات العمل المباشرة (الأساس الوحيد المعتمد)</option>
                      <option value="DIRECT_MATERIALS_FIXED_PERCENT">نسبة المواد المباشرة % (موقوف — اختبار رفض)</option>
                    </select>
                  </div>
                  {inv11DriverMode === "DIRECT_MATERIALS_FIXED_PERCENT" ? (
                    <>
                      <div>
                        <Label className="text-[11px]">{isAr ? "قيمة المواد المباشرة (من INV-010)" : "Direct Materials Base"}</Label>
                        <Input dir="ltr" value={inv10Amt} readOnly className="mt-1 h-8 font-mono text-xs bg-slate-50" />
                      </div>
                      <div>
                        <Label className="text-[11px]">{isAr ? "النسبة الثابتة من المواد (%)" : "Fixed % of Materials"}</Label>
                        <Input dir="ltr" value={inv11MatPct} onChange={(e) => setInv11MatPct(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <Label className="text-[11px]">{isAr ? "كمية المحرك (ساعات محاكاة)" : "Driver Qty (Sim Hours)"}</Label>
                        <Input dir="ltr" value={inv11DriverQty} onChange={(e) => setInv11DriverQty(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                      </div>
                      <div>
                        <Label className="text-[11px]">{isAr ? "معدل التحميل التقديري للمحاكاة" : "Simulated Rate"}</Label>
                        <Input dir="ltr" value={inv11Rate} onChange={(e) => setInv11Rate(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                      </div>
                    </>
                  )}
                  <div className="col-span-2">
                    <Label className="text-[11px]">{isAr ? "المجمع الصناعي الفعلي (لحساب Variance)" : "Actual OH Pool (Variance)"}</Label>
                    <Input dir="ltr" value={inv11ActualPool} onChange={(e) => setInv11ActualPool(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inv11CfoAck}
                    onChange={(e) => setInv11CfoAck(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? "إحالة فروق التحميل (Variance) لمراجعة واعتماد المدير المالي (CFO Review — بلا تسوية آلية)"
                      : "Route Overhead Variance to CFO Review (Mandatory — No Automatic Settlement)"}
                  </span>
                </label>

                <div
                  className={`rounded-xl border p-3 text-[11px] space-y-1 ${
                    inv011Result.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  <p className="font-mono font-bold">
                    INV-011: {inv011Result.disposition} • GL Posted: FALSE
                  </p>
                  {inv011Result.valid ? (
                    <>
                      <p className="font-mono">
                        Preview: DR {inv011Result.preview_debit} ({inv011Result.absorbed_overhead_base}) / CR{" "}
                        {inv011Result.preview_credit} [{inv011Result.credit_clearing_hold_status}]
                      </p>
                      <p className="text-[10.5px]">
                        {isAr
                          ? `الفعلي: ${inv011Result.actual_pool_overhead_base} | المحمّل: ${inv011Result.absorbed_overhead_base} | الفرق (Variance): ${inv011Result.variance_base} (${inv011Result.variance_direction})${inv011Result.requires_cfo_variance_review ? " — محال لمراجعة المدير المالي (CFO)." : ""}`
                          : `Actual: ${inv011Result.actual_pool_overhead_base} | Absorbed: ${inv011Result.absorbed_overhead_base} | Variance: ${inv011Result.variance_base} (${inv011Result.variance_direction})${inv011Result.requires_cfo_variance_review ? " — Routed to CFO Review." : ""}`}
                      </p>
                    </>
                  ) : (
                    <ul className="list-disc ps-4 space-y-0.5">
                      {(isAr ? inv011Result.errors_ar : inv011Result.errors_en).map((er, i) => (
                        <li key={i}>{er}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* INV-013 Simulator */}
            <Card className="border-violet-200/90">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold">
                    {isAr
                      ? "محاكي INV-013: تكلفة المبيعات COGS عند التسليم POD فقط (خيار ب — SIMULATION ONLY)"
                      : "INV-013 Simulator: COGS on Confirmed POD Delivery Only (Option B — SIMULATION ONLY)"}
                  </CardTitle>
                  <Badge className="bg-violet-100 text-violet-900 border-violet-200 hover:bg-violet-100 font-mono text-[10px]">
                    DR 51* Postable / CR 120404 (POD Only)
                  </Badge>
                </div>
                <CardDescription className="text-[11px]">
                  {isAr
                    ? "محاكاة غير مرحّلة فقط عند تحقق البيع وتسليم البضاعة/الخدمة (POD / محضر تسليم معتمد)؛ يُرفض تلقائياً عند الفاتورة المبدئية أو الدفعة المقدمة أو عند اختيار 510202 المحظور."
                    : "Non-posting simulation only upon confirmed POD / delivery note; automatically rejects Proforma Invoice, Advance Payment, or non-postable 510202."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "حدث الاعتراف (Recognition Trigger)" : "Recognition Trigger"}</Label>
                    <select
                      value={inv13Trigger}
                      onChange={(e) => setInv13Trigger(e.target.value as Inv013RecognitionTrigger)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="DELIVERY_POD_CONFIRMED">DELIVERY_POD_CONFIRMED (POD / محضر تسليم معتمد)</option>
                      <option value="PROFORMA_INVOICE">PROFORMA_INVOICE (فاتورة مبدئية — مرفوض)</option>
                      <option value="ADVANCE_PAYMENT">ADVANCE_PAYMENT (دفعة مقدمة — مرفوض)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "مرجع POD / محضر التسليم" : "POD / Delivery Note Ref"}</Label>
                    <Input dir="ltr" value={inv13PodRef} onChange={(e) => setInv13PodRef(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "حساب COGS المدين (مجموعة 51*)" : "COGS Debit (51* Leaf)"}</Label>
                    <select
                      value={inv13DebitAcc}
                      onChange={(e) => {
                        const code = e.target.value;
                        setInv13DebitAcc(code);
                        const match = IFMS_INV013_REFERENCE_COGS_MAPPINGS.find((m) => m.cogs_account === code);
                        if (match) {
                          setInv13ContractType(match.contract_activity_type);
                          setInv13CreditAcc(match.default_inventory_credit);
                        }
                      }}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      {IFMS_INV013_REFERENCE_COGS_MAPPINGS.map((m) => (
                        <option key={m.cogs_account} value={m.cogs_account}>
                          {m.cogs_account} — {isAr ? m.label_ar : m.label_en}
                        </option>
                      ))}
                      <option value="510202">510202 (W-02/W-06 Non-Postable Test — مرفوض)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "حساب المخزون الدائن (120404+)" : "Inventory Credit (1204*)"}</Label>
                    <select
                      value={inv13CreditAcc}
                      onChange={(e) => setInv13CreditAcc(e.target.value)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      {IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                      <option value="120403">120403 WIP (Invalid Direct COGS Test)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "الكمية المسلّمة" : "Delivered Qty"}</Label>
                    <Input dir="ltr" value={inv13Qty} onChange={(e) => setInv13Qty(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "تكلفة الوحدة المعتمدة" : "Unit Cost"}</Label>
                    <Input dir="ltr" value={inv13UnitCost} onChange={(e) => setInv13UnitCost(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3 text-[11px] space-y-1 ${
                    inv013Result.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  <p className="font-mono font-bold">
                    INV-013: {inv013Result.disposition} • GL Posted: FALSE
                  </p>
                  {inv013Result.valid ? (
                    <p className="font-mono">
                      Preview: DR {inv013Result.preview_debit} ({inv013Result.preview_debit_name_ar}) / CR{" "}
                      {inv013Result.preview_credit} ({inv013Result.preview_credit_name_ar}) ={" "}
                      {inv013Result.total_cogs_base} EGP — POD: {inv13PodRef}
                    </p>
                  ) : (
                    <ul className="list-disc ps-4 space-y-0.5">
                      {(isAr ? inv013Result.errors_ar : inv013Result.errors_en).map((er, i) => (
                        <li key={i}>{er}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 4: TRACKED GAP & CONFLICT MATRIX (18 ITEMS ↔ G-01–G-53)
        =================================================================== */}
        <TabsContent value="gaps-conflicts" className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["ALL", isAr ? `الكل (${IFMS_GAP_CONFLICT_MATRIX.length})` : `All (${IFMS_GAP_CONFLICT_MATRIX.length})`],
                  ["manifest_integrity", isAr ? "سلامة Manifest" : "Manifest Integrity"],
                  ["coa_eligibility", isAr ? "أهلية COA" : "COA Eligibility"],
                  ["schema_compatibility", isAr ? "توافق Schema" : "Schema Compatibility"],
                  ["module_boundary", isAr ? "حدود الموديولات" : "Module Boundaries"],
                  ["policy_hold", isAr ? "سياسات HOLD" : "Policy HOLD"],
                ] as const
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setGapCategory(cat)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                    gapCategory === cat
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-2.5" />
              <Input
                value={gapSearch}
                onChange={(e) => setGapSearch(e.target.value)}
                placeholder={isAr ? "بحث برقم البوابة G-01..G-53 أو الفجوة..." : "Search G-01..G-53 or topic..."}
                className="h-8 ps-8 text-xs"
              />
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-700">
                      <th className="py-2.5 px-3 text-start font-mono">ID</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "البوابات" : "Gates"}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "الفجوة / التعارض والسؤال المفتوح" : "Gap / Conflict & Business Question"}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "الدليل المطلوب والمعتمد" : "Required Evidence & Owner"}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "الضابط التوافقي الآمن" : "Safe Non-Breaking Rule"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredGaps.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50/70 align-top">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-900 block">
                            {g.id}
                          </span>
                          <Badge
                            variant={
                              g.severity === "critical"
                                ? "destructive"
                                : g.severity === "high"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="text-[9px] mt-1"
                          >
                            {g.severity.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[10.5px] text-amber-800 whitespace-nowrap">
                          {g.linked_gates.join(", ")}
                        </td>
                        <td className="py-2.5 px-3 space-y-1 max-w-sm">
                          <p className="font-bold text-slate-900">
                            {isAr ? g.title_ar : g.title_en}
                          </p>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {isAr ? g.business_question_ar : g.business_question_en}
                          </p>
                          <span className="inline-block text-[10px] font-mono text-slate-500">
                            {g.dependent_module}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 space-y-1 max-w-xs text-[11px]">
                          <p className="text-slate-700">{g.evidence_required_ar}</p>
                          <p className="font-semibold text-slate-500">
                            {g.owner_approver} • {g.implementation_blocked ? "BLOCKED (HOLD)" : "PROPOSAL"}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-emerald-900 max-w-xs">
                          {g.safe_non_breaking_rule_ar}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 5: ISOLATED PILOT WORKBENCH (PROTOTYPE — NON-POSTING)
        =================================================================== */}
        <TabsContent value="isolated-pilot" className="space-y-6">
          {/* 5A: Pre-Close CFO Alert Report */}
          <Card className="border-amber-300 bg-amber-50/40">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  <span>
                    {isAr
                      ? `التقرير التنبيهي للمدير المالي قبل الإقفال — عينة التجربة المعزولة (${pilotScenario.pilotOrderCode})`
                      : `Pre-Close CFO Alert Report — Isolated Pilot Scenario (${pilotScenario.pilotOrderCode})`}
                  </span>
                </CardTitle>
                <Badge className="bg-amber-700 text-white hover:bg-amber-700 font-mono text-[10px]">
                  PROTOTYPE — NON-POSTING • GL POSTED = FALSE
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-700">
                {isAr
                  ? "يُظهر هذا التقرير البنود المؤقتة والفروق والمرفوضات المبكرة وقائمة جرد الأصول الإضافية التي تتطلب مراجعة المدير المالي قبل الإقفال دون أي ترحيل حي."
                  : "Consolidates undistributed labor clearing, overhead variances, early COGS rejections, and review-only asset items requiring CFO review prior to close."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {pilotScenario.cfoPreCloseAlerts.map((al) => (
                <div
                  key={al.alert_id}
                  className={`rounded-xl border p-3 space-y-1.5 ${
                    al.severity === "CFO_ESCALATION"
                      ? "border-violet-300 bg-violet-50/70"
                      : al.severity === "BLOCK_AUDIT"
                        ? "border-rose-200 bg-rose-50/50"
                        : "border-amber-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-amber-950">{al.alert_id}</span>
                    <Badge variant="outline" className="font-mono text-[10px] bg-white">
                      {al.bucket_or_ref}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-800 leading-relaxed">
                    {isAr ? al.summary_ar : al.summary_en}
                  </p>
                  {al.escalation_meta && (
                    <div className="rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-[10.5px] space-y-0.5 text-violet-950">
                      <p>
                        <strong>{isAr ? "المدير المالي المُصعِّد:" : "Escalating CFO:"}</strong>{" "}
                        <span className="font-mono">{al.escalation_meta.cfo_user_id}</span> •{" "}
                        <strong>{isAr ? "تاريخ التسوية المستهدف:" : "Target Settlement:"}</strong>{" "}
                        <span className="font-mono">{al.escalation_meta.target_settlement_date}</span>
                      </p>
                      <p>
                        <strong>{isAr ? "سبب التأجيل الموثّق:" : "Documented Deferral Reason:"}</strong>{" "}
                        {al.escalation_meta.deferral_reason}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* 5D: PAY-009 Mandatory 100% Payroll Distribution Month-Close Gate + Documented CFO Escalation */}
          <Card className="border-indigo-300/90 bg-indigo-50/20">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-900">
                  <Lock className="h-4 w-4 text-indigo-700" />
                  <span>
                    {isAr
                      ? "بوابة إقفال الشهر (PAY-009): توزيع 100% من المرتبات على المراكز (01–10) والأنشطة (17) أو تصعيد موثّق من المدير المالي"
                      : "PAY-009 Month-Close Gate: 100% Payroll Distribution Across CC 01–10 & 17 Activities (LABOR_UNDISTRIBUTED_PENDING = 0)"}
                  </span>
                </CardTitle>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMcOrigPayroll("90000.0000");
                      setMcAlloc01("30000.0000");
                      setMcAlloc02("20000.0000");
                      setMcAlloc05("15000.0000");
                      setMcAlloc06("25000.0000");
                      setMcUseEscalation(false);
                    }}
                    className="h-7 text-[11px] bg-white"
                  >
                    {isAr ? "توزيع 100% (تصفير المتبقي)" : "Distribute 100% (Zero Pending)"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMcOrigPayroll("90000.0000");
                      setMcAlloc01("30000.0000");
                      setMcAlloc02("0.0000");
                      setMcAlloc05("0.0000");
                      setMcAlloc06("0.0000");
                      setMcUseEscalation(false);
                    }}
                    className="h-7 text-[11px] bg-white"
                  >
                    {isAr ? "اختبار منع الإقفال" : "Test Auto-Block"}
                  </Button>
                </div>
              </div>
              <CardDescription className="text-xs">
                {isAr
                  ? "شرط إلزامي لإقفال الشهر: LABOR_UNDISTRIBUTED_PENDING = 0.0000؛ أي رصيد أكبر من الصفر يفعّل BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR تلقائياً، ولا يُسمح بالاستثناء إلا بتصعيد موثّق من المدير المالي (سبب التأجيل + تاريخ التسوية المستهدف)."
                  : "Mandatory month-close gate: LABOR_UNDISTRIBUTED_PENDING must equal 0.0000; any remainder > 0 triggers BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR automatically unless a documented CFO escalation (deferral reason + target settlement date) is recorded."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
                <div>
                  <Label className="text-[11px]">{isAr ? "إجمالي المرتبات الشهرية" : "Total Monthly Payroll"}</Label>
                  <Input dir="ltr" value={mcOrigPayroll} onChange={(e) => setMcOrigPayroll(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "مركز 01 / نشاط 104" : "CC 01 / Act 104"}</Label>
                  <Input dir="ltr" value={mcAlloc01} onChange={(e) => setMcAlloc01(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "مركز 02 / نشاط 202" : "CC 02 / Act 202"}</Label>
                  <Input dir="ltr" value={mcAlloc02} onChange={(e) => setMcAlloc02(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "مركز 05 (مبيعات)" : "CC 05 (Sales)"}</Label>
                  <Input dir="ltr" value={mcAlloc05} onChange={(e) => setMcAlloc05(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "مركز 06 (مالية G&A)" : "CC 06 (Finance G&A)"}</Label>
                  <Input dir="ltr" value={mcAlloc06} onChange={(e) => setMcAlloc06(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
              </div>

              <div className="rounded-xl border border-violet-200 bg-white p-3 space-y-2">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-violet-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mcUseEscalation}
                    onChange={(e) => setMcUseEscalation(e.target.checked)}
                  />
                  <span>
                    {isAr
                      ? "تفعيل استثناء الإقفال عبر تصعيد موثّق من المدير المالي (يتطلب سبب التأجيل + تاريخ التسوية المستهدف)"
                      : "Apply Documented CFO Deferral Escalation Exception (Requires Reason + Target Settlement Date)"}
                  </span>
                </label>
                {mcUseEscalation && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                    <div>
                      <Label className="text-[11px]">{isAr ? "هوية المدير المالي (CFO)" : "CFO User ID"}</Label>
                      <Input dir="ltr" value={mcEscCfo} onChange={(e) => setMcEscCfo(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">{isAr ? "تاريخ التسوية المستهدف" : "Target Settlement Date"}</Label>
                      <Input dir="ltr" type="date" value={mcEscTargetDate} onChange={(e) => setMcEscTargetDate(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                    </div>
                    <div>
                      <Label className="text-[11px]">{isAr ? "سبب التأجيل الموثّق" : "Documented Deferral Reason"}</Label>
                      <Input value={mcEscReason} onChange={(e) => setMcEscReason(e.target.value)} className="mt-1 h-8 text-xs" />
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`rounded-xl border p-3 text-[11px] space-y-1 ${
                  pay009MonthCloseCheck.disposition === "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED"
                    ? "border-emerald-300 bg-emerald-50/80 text-emerald-950"
                    : pay009MonthCloseCheck.disposition === "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING"
                      ? "border-violet-300 bg-violet-50/80 text-violet-950"
                      : "border-rose-300 bg-rose-50/80 text-rose-950"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-bold">
                  <span>{pay009MonthCloseCheck.disposition}</span>
                  <span>
                    Distributed: {pay009MonthCloseCheck.distributed_percent}% | LABOR_UNDISTRIBUTED_PENDING ={" "}
                    {pay009MonthCloseCheck.labor_undistributed_pending_base} | GL Posted: FALSE
                  </span>
                </div>
                {pay009MonthCloseCheck.disposition === "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED" ? (
                  <p>
                    {isAr
                      ? "✔ تم توزيع 100% من المرتبات على مراكز التكلفة والأنشطة المعتمدة (LABOR_UNDISTRIBUTED_PENDING = 0.0000)؛ الفترة جاهزة للإقفال التجريبي دون أي ترحيل حي."
                      : "✔ 100% of monthly payroll distributed across approved cost centers & activities (LABOR_UNDISTRIBUTED_PENDING = 0.0000); ready for prototype close (non-posting)."}
                  </p>
                ) : pay009MonthCloseCheck.cfo_escalation_applied && pay009MonthCloseCheck.cfo_alert_ar ? (
                  <p>{isAr ? pay009MonthCloseCheck.cfo_alert_ar : pay009MonthCloseCheck.cfo_alert_en}</p>
                ) : (
                  <ul className="list-disc ps-4 space-y-0.5">
                    {(isAr ? pay009MonthCloseCheck.errors_ar : pay009MonthCloseCheck.errors_en).map((er, i) => (
                      <li key={i}>{er}</li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 5B: Two-Stage Approval Cycle + Assets Review Inventory Guard */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="border-emerald-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span>
                    {isAr
                      ? "دورة الاعتماد الثنائية في التجربة (محاسب يعدّ ← مدير مالي يراجع ويعتمد)"
                      : "Two-Stage Pilot Approval Cycle (Accountant Prepares → CFO Reviews & Approves)"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[11px]">{isAr ? "مُعدّ العملية (المرحلة 1)" : "Preparer (Stage 1)"}</Label>
                    <Input dir="ltr" value={pilotPrepUser} onChange={(e) => setPilotPrepUser(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "دور المُعدّ" : "Preparer Role"}</Label>
                    <select
                      value={pilotPrepRole}
                      onChange={(e) => setPilotPrepRole(e.target.value as PilotApprovalRole)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="ACCOUNTANT">ACCOUNTANT (محاسب)</option>
                      <option value="CFO">CFO (اختبار مخالفة)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "المراجع والمعتمد (المرحلة 2)" : "Reviewer/Approver (Stage 2)"}</Label>
                    <Input dir="ltr" value={pilotApprUser} onChange={(e) => setPilotApprUser(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[11px]">{isAr ? "دور المعتمد" : "Approver Role"}</Label>
                    <select
                      value={pilotApprRole}
                      onChange={(e) => setPilotApprRole(e.target.value as PilotApprovalRole)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="CFO">CFO (مدير مالي)</option>
                      <option value="ACCOUNTANT">ACCOUNTANT (اختبار مخالفة)</option>
                    </select>
                  </div>
                </div>
                <div
                  className={`rounded-xl border p-3 text-[11px] ${
                    pilotApprovalCheck.valid
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  <p className="font-mono font-bold">
                    {pilotApprovalCheck.stage_status} • SoD: {pilotApprovalCheck.sod_passed ? "PASS" : "FAIL"} • GL Posted: FALSE
                  </p>
                  {!pilotApprovalCheck.valid && (
                    <p className="mt-1">
                      {(isAr ? pilotApprovalCheck.errors_ar : pilotApprovalCheck.errors_en).join(" | ")}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Lock className="h-4 w-4 text-slate-700" />
                  <span>
                    {isAr
                      ? "الأصول والإهلاك: الحسابات المعتمدة + قائمة جرد للمراجعة دون اختراع أكواد"
                      : "Fixed Assets: Approved Accounts + Review Inventory Queue (Zero Invented COA Codes)"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label className="text-[11px]">
                      {isAr ? "اختبار حظر اختراع الأكواد وحماية W-02/W-06 (جرّب 110104 أو 110199 أو 110105)" : "Test Asset COA Guard (110104 / 110199 / 110105)"}
                    </Label>
                    <Input dir="ltr" value={pilotAssetCodeInput} onChange={(e) => setPilotAssetCodeInput(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>
                <div
                  className={`rounded-lg border p-2 text-[11px] ${
                    pilotAssetCheck.allowed
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                      : "border-rose-200 bg-rose-50/80 text-rose-950"
                  }`}
                >
                  <span className="font-mono font-bold block">{pilotAssetCheck.disposition}</span>
                  <span>{isAr ? pilotAssetCheck.message_ar : pilotAssetCheck.message_en}</span>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-800">
                    {isAr ? "قائمة جرد الفئات الإضافية للمراجعة (0 أكواد مخترعة):" : "Additional Categories Review Inventory (0 Invented Codes):"}
                  </p>
                  {IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE.map((item) => (
                    <div key={item.inventory_tag} className="rounded-lg border bg-slate-50/80 p-2 text-[10.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{isAr ? item.label_ar : item.label_en}</span>
                        <Badge variant="outline" className="font-mono text-[9.5px]">{item.coa_status}</Badge>
                      </div>
                      <p className="text-slate-600 mt-0.5">{isAr ? item.review_note_ar : item.review_note_en}</p>
                    </div>
                  ))}
                  <p className="text-[10px] text-slate-500 font-mono">
                    Approved pairs preserved: {IFMS_PILOT_APPROVED_ASSET_PAIRS.map((p) => p.asset_code).join(", ")}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 5E: FA-001 CFO Closure Interactive Simulator (110103 + 11019008/550107 + Resale 120405/120404) */}
          <Card className="border-emerald-300/90 bg-emerald-50/20">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span>
                    {isAr
                      ? "محاكي إغلاق الأصول الثابتة FA-001 (معتمد من المدير المالي — CFO-FA-001-2026-12-29)"
                      : "FA-001 CFO-Approved Closure Simulator (CFO-FA-001-2026-12-29 — Non-Posting)"}
                  </span>
                </CardTitle>
                <Badge className="bg-emerald-700 text-white hover:bg-emerald-700 font-mono text-[10px]">
                  110103 • Dep 11019008 / 550107 • Resale → 120405/120404 • GL=FALSE
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {isAr
                  ? "معدات المعامل الجاهزة للاستخدام (الاستخدام المباشر أو التأجير ضمن عقود المدارس/المعامل) تُربط بحساب 110103 وإهلاك 11019008/550107 مع الأبعاد التحليلية (عقد/مدرسة/سنة دراسية للأنشطة 101 و104)، بينما يبقى بند البيع خارج الأصول الثابتة على 120405 أو 120404 وتكلفة المبيعات عند التسليم (POD) فقط."
                  : "Ready-for-use lab equipment (Direct Use / School-Lab Lease) routes to 110103 with depreciation on 11019008/550107 and mandatory Contract/School/AY dimensions (101/104); resale stays outside Fixed Assets on 120405/120404 and hits COGS strictly on POD."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2">
                <div className="md:col-span-2">
                  <Label className="text-[11px]">{isAr ? "غرض الشراء (FA-001)" : "Acquisition Purpose"}</Label>
                  <select
                    value={faPurpose}
                    onChange={(e) => setFaPurpose(e.target.value as Fa001EquipmentPurpose)}
                    className="mt-1 h-8 w-full rounded-md border border-input bg-white px-2 text-xs"
                  >
                    <option value="SCHOOL_LAB_LEASE_CONTRACT">تأجير ضمن عقود المدارس/المعامل (110103)</option>
                    <option value="DIRECT_INTERNAL_USE">استخدام مباشر (110103)</option>
                    <option value="RESALE_OUTSIDE_FIXED_ASSETS">بند بيع — خارج الأصول الثابتة (120405 / 120404)</option>
                  </select>
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "القيمة (EGP)" : "Amount (EGP)"}</Label>
                  <Input dir="ltr" value={faAmount} onChange={(e) => setFaAmount(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "النشاط (101 / 104)" : "Activity"}</Label>
                  <select
                    value={faActivity}
                    onChange={(e) => setFaActivity(e.target.value)}
                    className="mt-1 h-8 w-full rounded-md border border-input bg-white px-2 font-mono text-xs"
                  >
                    <option value="104">104 — حلول المعامل (تأجير/تجهيز)</option>
                    <option value="101">101 — الحلول المتكاملة</option>
                  </select>
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "كود العقد" : "Contract"}</Label>
                  <Input dir="ltr" value={faContract} onChange={(e) => setFaContract(e.target.value)} className="mt-1 h-8 font-mono text-xs bg-white" />
                </div>
                <div>
                  <Label className="text-[11px]">{isAr ? "كود المدرسة / السنة" : "School & AY"}</Label>
                  <div className="mt-1 grid grid-cols-2 gap-1">
                    <Input dir="ltr" value={faSchool} onChange={(e) => setFaSchool(e.target.value)} className="h-8 font-mono text-[11px] bg-white" />
                    <Input dir="ltr" value={faAcademicYear} onChange={(e) => setFaAcademicYear(e.target.value)} className="h-8 font-mono text-[11px] bg-white" />
                  </div>
                </div>
              </div>

              {faPurpose === "RESALE_OUTSIDE_FIXED_ASSETS" ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 rounded-xl border border-amber-200 bg-white p-2.5 items-center">
                  <div>
                    <Label className="text-[11px]">{isAr ? "حساب المخزون لبند البيع" : "Resale Inventory Account"}</Label>
                    <select
                      value={faResaleInvAcc}
                      onChange={(e) => setFaResaleInvAcc(e.target.value as "120405" | "120404")}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="120405">120405 — مخزون البضائع بغرض البيع</option>
                      <option value="120404">120404 — مخزون الإنتاج التام</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={faResalePodConfirmed}
                      onChange={(e) => setFaResalePodConfirmed(e.target.checked)}
                    />
                    <span>{isAr ? "تأكيد التسليم الفعلي (POD) لتحميل تكلفة المبيعات" : "Confirmed Delivery (POD) for COGS"}</span>
                  </label>
                  <div>
                    <Label className="text-[11px]">{isAr ? "مرجع POD / محضر التسليم" : "POD Reference"}</Label>
                    <Input dir="ltr" value={faResalePodRef} onChange={(e) => setFaResalePodRef(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-[11px] text-slate-700">
                  <Label className="text-[11px]">{isAr ? "العمر التجريبي للمحاكاة (بالأشهر):" : "Simulated Life (Months):"}</Label>
                  <Input dir="ltr" value={faLifeMonths} onChange={(e) => setFaLifeMonths(e.target.value)} className="h-7 w-24 font-mono text-xs bg-white" />
                </div>
              )}

              <div
                className={`rounded-xl border p-3 text-[11px] space-y-1 ${
                  fa001LiveCheck.valid
                    ? "border-emerald-300 bg-emerald-50/80 text-emerald-950"
                    : "border-rose-300 bg-rose-50/80 text-rose-950"
                }`}
              >
                <p className="font-mono font-bold">
                  FA-001: {fa001LiveCheck.disposition} • GL Posted: FALSE
                </p>
                {fa001LiveCheck.valid ? (
                  fa001LiveCheck.capitalized_to_fixed_assets ? (
                    <p className="font-mono">
                      Acquisition: DR {fa001LiveCheck.acquisition_debit_account} ({fa001LiveCheck.amount_base} EGP) | Monthly Dep Preview: DR{" "}
                      {fa001LiveCheck.depreciation_expense_account} / CR {fa001LiveCheck.accumulated_depreciation_account} (
                      {fa001LiveCheck.simulated_monthly_depreciation_base} EGP) | Dimensions: CC {fa001LiveCheck.dimensions_applied.cost_center} / Act{" "}
                      {fa001LiveCheck.dimensions_applied.activity} / {fa001LiveCheck.dimensions_applied.contract} /{" "}
                      {fa001LiveCheck.dimensions_applied.school} / {fa001LiveCheck.dimensions_applied.academic_year}
                    </p>
                  ) : fa001LiveCheck.resale_cogs_debit_account ? (
                    <p className="font-mono">
                      Outside Fixed Assets (No 110103) → Held on {fa001LiveCheck.acquisition_debit_account} → On POD ({faResalePodRef}): DR{" "}
                      {fa001LiveCheck.resale_cogs_debit_account} / CR {fa001LiveCheck.resale_inventory_credit_account} ={" "}
                      {fa001LiveCheck.amount_base} EGP
                    </p>
                  ) : (
                    <p className="font-mono">
                      Outside Fixed Assets (No 110103) → Held on Inventory {fa001LiveCheck.acquisition_debit_account} ({fa001LiveCheck.amount_base} EGP) — COGS Deferred Until Confirmed Delivery (POD)
                    </p>
                  )
                ) : (
                  <ul className="list-disc ps-4 space-y-0.5">
                    {(isAr ? fa001LiveCheck.errors_ar : fa001LiveCheck.errors_en).map((er, i) => (
                      <li key={i}>{er}</li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          {/* 5C: End-to-End Isolated Pilot Scenario Results Table */}
          <Card>
            <CardHeader className="pb-2.5">
              <CardTitle className="text-sm font-bold">
                {isAr
                  ? `ملخص نتائج سيناريو التجربة المعزول الكامل (${pilotScenario.pilotOrderCode} — 25 وحدة — غير مرحّل)`
                  : `End-to-End Isolated Pilot Scenario Results (${pilotScenario.pilotOrderCode} — 25 Units — Non-Posting)`}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-700">
                      <th className="py-2 px-3 text-start">{isAr ? "القاعدة / الاختبار" : "Rule / Case"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "النتيجة" : "Disposition"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "التفاصيل والأرقام (في الذاكرة فقط)" : "Details & Figures (In-Memory Only)"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono text-[11px]">
                    <tr className="bg-emerald-50/30">
                      <td className="py-2 px-3 font-bold">FA-001 (تأجير معمل — نشاط 104)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.fa001LeaseActivity104.disposition}</td>
                      <td className="py-2 px-3">
                        DR 110103 = {pilotScenario.fa001LeaseActivity104.amount_base} | Dep DR 550107 / CR 11019008 = {pilotScenario.fa001LeaseActivity104.simulated_monthly_depreciation_base}/mo | CTR-000104 / SCH-000015 / AY2026-2027
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/30">
                      <td className="py-2 px-3 font-bold">FA-001 (استخدام مباشر — نشاط 101)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.fa001DirectUseActivity101.disposition}</td>
                      <td className="py-2 px-3">
                        DR 110103 = {pilotScenario.fa001DirectUseActivity101.amount_base} | Dep DR 550107 / CR 11019008 = {pilotScenario.fa001DirectUseActivity101.simulated_monthly_depreciation_base}/mo | CTR-000101 / SCH-000008 / AY2026-2027
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40">
                      <td className="py-2 px-3 font-bold">FA-001 (نقص أبعاد 104)</td>
                      <td className="py-2 px-3 text-rose-700">{pilotScenario.fa001MissingDimensionsBlock.disposition}</td>
                      <td className="py-2 px-3">
                        Missing Contract/School on Activity 104 → Automatically BLOCKED (GL=FALSE)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">FA-001 فصل البيع (120405 → POD)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.fa001ResaleCogsOnPod.disposition}</td>
                      <td className="py-2 px-3">
                        Outside 110103: Held on 120405 ({pilotScenario.fa001ResaleHeldInventory120405.amount_base}) before POD → DR 51020201 / CR 120405 on POD-PILOT-FA-SALE-01
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">INV-010</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.inv010.disposition}</td>
                      <td className="py-2 px-3">DR 120403 / CR 120401 = {pilotScenario.inv010.amount_base} EGP (GL=FALSE)</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">PAY-009 (مع غير موزّع)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.pay009.disposition}</td>
                      <td className="py-2 px-3">
                        DR 120403 = {pilotScenario.pay009.simulated_preview_entry?.amount_base} | Undistributed →{" "}
                        {pilotScenario.pay009.undistributed_clearing_item?.clearing_bucket} ={" "}
                        {pilotScenario.pay009.undistributed_clearing_item?.amount_base} (CFO Alert)
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40">
                      <td className="py-2 px-3 font-bold">PAY-009 بوابة الإقفال (منع تلقائي)</td>
                      <td className="py-2 px-3 text-rose-700">{pilotScenario.pay009MonthCloseBlocked.disposition}</td>
                      <td className="py-2 px-3">
                        LABOR_UNDISTRIBUTED_PENDING = {pilotScenario.pay009MonthCloseBlocked.labor_undistributed_pending_base} &gt; 0 → Auto-Close BLOCKED
                      </td>
                    </tr>
                    <tr className="bg-violet-50/40">
                      <td className="py-2 px-3 font-bold">PAY-009 بوابة الإقفال (تصعيد CFO)</td>
                      <td className="py-2 px-3 text-violet-800">{pilotScenario.pay009MonthCloseCfoEscalated.disposition}</td>
                      <td className="py-2 px-3">
                        CFO={pilotScenario.pay009MonthCloseCfoEscalated.escalation_record?.cfo_user_id} | Target={pilotScenario.pay009MonthCloseCfoEscalated.escalation_record?.target_settlement_date} | Pending={pilotScenario.pay009MonthCloseCfoEscalated.labor_undistributed_pending_base}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/30">
                      <td className="py-2 px-3 font-bold">PAY-009 بوابة الإقفال (100% موزّع)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.pay009MonthClose100PctReady.disposition}</td>
                      <td className="py-2 px-3">
                        CC 01/104 (30k) + CC 02/202 (20k) + CC 05 (15k) + CC 06 (25k) = 90,000.0000 (100%) | Pending = 0.0000
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40">
                      <td className="py-2 px-3 font-bold">INV-011 (إيقاف نسبة المواد)</td>
                      <td className="py-2 px-3 text-rose-700">{pilotScenario.inv011DisallowedMaterialsPct.disposition}</td>
                      <td className="py-2 px-3">
                        DIRECT_MATERIALS_FIXED_PERCENT strictly DISABLED — Sole Basis = Direct Labor Hours ONLY
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40">
                      <td className="py-2 px-3 font-bold">INV-011 (فرق بدون CFO)</td>
                      <td className="py-2 px-3 text-rose-700">{pilotScenario.inv011BlockedVariance.disposition}</td>
                      <td className="py-2 px-3">
                        240 Direct Labor Hrs × 25 = {pilotScenario.inv011BlockedVariance.absorbed_overhead_base} vs Actual{" "}
                        {pilotScenario.inv011BlockedVariance.actual_pool_overhead_base} (Under-Absorbed +
                        {pilotScenario.inv011BlockedVariance.variance_base} — Auto-settlement BLOCKED)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">INV-011 (نقص/زيادة تحميل → CFO)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.inv011DirectLaborUnderAbsorbed.disposition}</td>
                      <td className="py-2 px-3">
                        DR 120403 / CR OH_CLEARING_PENDING [HOLD] = {pilotScenario.inv011DirectLaborUnderAbsorbed.absorbed_overhead_base} | Under +{pilotScenario.inv011DirectLaborUnderAbsorbed.variance_base} &amp; Over {pilotScenario.inv011DirectLaborOverAbsorbed.variance_base} → Pre-Close CFO Review
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">INV-012</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.inv012.disposition}</td>
                      <td className="py-2 px-3">
                        DR 120404 / CR 120403 = 56,000.0000 (25 units × {pilotScenario.inv012.unit_cost_base} after EXT-04)
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40">
                      <td className="py-2 px-3 font-bold">INV-013 (رفض قبل POD)</td>
                      <td className="py-2 px-3 text-rose-700">{pilotScenario.inv013EarlyRejectProforma.disposition}</td>
                      <td className="py-2 px-3">
                        PROFORMA_INVOICE &amp; ADVANCE_PAYMENT strictly BLOCKED prior to POD (GL=FALSE)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-bold">INV-013 (تأكيد POD)</td>
                      <td className="py-2 px-3 text-emerald-700">{pilotScenario.inv013ConfirmedPod.disposition}</td>
                      <td className="py-2 px-3">
                        DR 51020201 / CR 120404 = {pilotScenario.inv013ConfirmedPod.total_cogs_base} (10 units on POD-PILOT-2026-015)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 6: WIDER ISOLATED SIT/UAT (FULL-MONTH CYCLE + SANDBOX STATEMENTS)
        =================================================================== */}
        <TabsContent value="isolated-sit-uat" className="space-y-6">
          {/* 6A: Isolated SIT/UAT Governance Header & Export */}
          <Card className="border-blue-300 bg-gradient-to-l from-blue-50/70 via-white to-emerald-50/50">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-blue-700" />
                    <span>
                      {isAr
                        ? `بيئة الاختبار التشغيلي الأوسع (ISOLATED SIT/UAT — دورة شهر ${sitUatMonth.periodLabel} الكاملة)`
                        : `Wider Operational Test Environment (ISOLATED SIT/UAT — Full Month ${sitUatMonth.periodLabel})`}
                    </span>
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-700">
                    {isAr
                      ? "معتمدة من المدير المالي لاختبار دورة شهر متكاملة (شراء أصول FA-001، صرف مخزون، رواتب موزّعة/غير موزّعة، تكاليف غير مباشرة بساعات العمل فقط، إهلاك، مبيعات B2B/B2C منفصلة، وإقفال شهر) مع استخراج القوائم المالية التجريبية — GL Posted = FALSE ودليل الـ 407 دون تعديل والموازنة معطّلة."
                      : "CFO-authorized isolated SIT/UAT running a complete balanced month cycle (FA-001, inventory, payroll, direct-labor overhead, depreciation, B2B/B2C COGS separation, month close) & sandbox financial statements — GL Posted = FALSE, 407 COA untouched, Budget OFF."}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={IFMS_CFO_SIT_UAT_FINAL_ORDER.checklistUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center rounded-md border border-blue-300 bg-white px-3 text-xs font-bold text-blue-900 hover:bg-blue-50"
                  >
                    {isAr ? "نموذج اعتماد المدير المالي (HTML) ↗" : "CFO Approval Checklist (HTML) ↗"}
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleExportSitUatStatementsExcel}
                    className="h-8 gap-1.5 text-xs bg-blue-700 hover:bg-blue-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isAr ? "تصدير القوائم التجريبية (.xlsx)" : "Export Sandbox Statements (.xlsx)"}</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              {[
                {
                  labelAr: "توازن ميزان المراجعة",
                  labelEn: "Trial Balance",
                  val: `${sitUatMonth.trialBalance.totals.ending_debit} EGP`,
                  ok: sitUatMonth.trialBalance.balanced,
                },
                {
                  labelAr: "مجمل الربح (B2B + B2C)",
                  labelEn: "Gross Profit",
                  val: `${sitUatMonth.incomeStatement.gross_profit_base} EGP`,
                  ok: true,
                },
                {
                  labelAr: "صافي الربح التجريبي",
                  labelEn: "Simulated Net Profit",
                  val: `${sitUatMonth.incomeStatement.net_profit_base} EGP`,
                  ok: true,
                },
                {
                  labelAr: "توازن المركز المالي (أصول = التزامات + ملكية)",
                  labelEn: "Balance Sheet Check",
                  val: `${sitUatMonth.balanceSheet.total_assets_base} EGP`,
                  ok: sitUatMonth.balanceSheet.balanced,
                },
                {
                  labelAr: "حالة الترحيل الحي والموازنة",
                  labelEn: "Live GL / Budget",
                  val: "GL=FALSE • BUDGET=OFF",
                  ok: true,
                },
              ].map((k) => (
                <div key={k.labelEn} className="rounded-xl border bg-white p-2.5">
                  <span className="text-[10px] text-slate-500 block">
                    {isAr ? k.labelAr : k.labelEn}
                  </span>
                  <span className="font-mono text-xs font-extrabold text-slate-950">
                    {k.ok ? "✔ " : "✖ "}
                    {k.val}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* 6A-2: CFO Unified Approval Order — 6 Operational Decisions + TAX-001 Rules */}
          <Card className="border-blue-200/90 bg-blue-50/20">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold text-slate-900">
                  {isAr
                    ? `ضوابط أمر الاعتماد الموحّد للمدير المالي (${IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef} + قاعدة ${IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef})`
                    : `CFO Unified SIT/UAT Approval Controls (${IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef} + ${IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef})`}
                </CardTitle>
                <Badge className="bg-indigo-700 text-white hover:bg-indigo-700 font-mono text-[10px]">
                  TAX-001 ENFORCED (NON-POSTING)
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-[11px]">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {IFMS_CFO_SIT_UAT_FINAL_ORDER.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-blue-200/80 bg-white p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-slate-900">{isAr ? item.title_ar : item.title_en}</span>
                      <Badge variant="outline" className="font-mono text-[9.5px] shrink-0">
                        {item.accounts.join(" / ")}
                      </Badge>
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {isAr ? item.decision_ar : item.decision_en}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
                <p className="text-xs font-extrabold text-indigo-950">
                  {isAr
                    ? "ثانياً: قاعدة الترحيل الضريبي المختصرة (TAX-001) — محفوظة مبدئياً في ifms-checklist-approval.html"
                    : "Part II: Concise Tax Posting Rule (TAX-001) — Preloaded in ifms-checklist-approval.html"}
                </p>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
                  {IFMS_CFO_SIT_UAT_FINAL_ORDER.tax001Rules.map((rule) => (
                    <div key={rule.id} className="rounded-xl border border-indigo-200 bg-white p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-indigo-950">{isAr ? rule.title_ar : rule.title_en}</span>
                        <Badge variant="outline" className="font-mono text-[9px] border-indigo-200 text-indigo-800 shrink-0">
                          {rule.id}
                        </Badge>
                      </div>
                      <p className="text-slate-700 leading-relaxed">
                        {isAr ? rule.rule_ar : rule.rule_en}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 6A-3: Interactive TAX-001 Tax Control & Monthly Pre-Close Reconciliation Simulator */}
          <Card className="border-indigo-200 bg-indigo-50/20">
            <CardHeader className="pb-2.5">
              <CardTitle className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-700" />
                <span>
                  {isAr
                    ? "محاكي قاعدة الترحيل الضريبي والمطابقة الشهرية (TAX-001 — غير مرحّل / GL Posted = FALSE)"
                    : "TAX-001 Interactive Tax & Monthly Pre-Close Reconciliation Simulator (Non-Posting)"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 xl:grid-cols-3 gap-4 text-xs">
              {/* 1. VAT Control */}
              <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
                <p className="font-bold text-indigo-950">
                  {isAr ? "1. ضريبة القيمة المضافة (220401 / 12060701)" : "1. VAT Control (220401 / 12060701)"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "الاتجاه" : "Direction"}</Label>
                    <select
                      value={taxVatDir}
                      onChange={(e) => setTaxVatDir(e.target.value as "OUTPUT_SALES_220401" | "INPUT_PURCHASE_12060701")}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-1.5 text-[11px]"
                    >
                      <option value="INPUT_PURCHASE_12060701">مدخلات مشتريات (12060701)</option>
                      <option value="OUTPUT_SALES_220401">مخرجات مبيعات (220401)</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "الكود الضريبي للسطر" : "Line Tax Code"}</Label>
                    <select
                      value={taxVatCode}
                      onChange={(e) => setTaxVatCode(e.target.value as Tax001LineTaxCode)}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-1.5 text-[11px]"
                    >
                      <option value="VAT_14_LAB_SUPPLY_LEASE">14% توريد/تأجير معمل</option>
                      <option value="VAT_14_MAINTENANCE_SERVICE">14% صيانة/خدمة</option>
                      <option value="VAT_EXEMPT_EDUCATION">معفى — خدمة تعليمية</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "تصنيف تقرير المشتريات" : "Purchase Report Bucket"}</Label>
                    <select
                      value={taxVatBucket}
                      onChange={(e) => setTaxVatBucket(e.target.value as "FIXED_ASSET_LAB_110103" | "DAILY_OPERATIONS")}
                      className="mt-1 h-8 w-full rounded-md border border-input bg-background px-1.5 text-[11px]"
                    >
                      <option value="FIXED_ASSET_LAB_110103">أصول ثابتة — معمل (110103)</option>
                      <option value="DAILY_OPERATIONS">تشغيل يومي</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "صافي قيمة السطر (EGP)" : "Net Amount"}</Label>
                    <Input dir="ltr" value={taxVatNet} onChange={(e) => setTaxVatNet(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>
                <div className="space-y-1 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer text-rose-800 font-semibold">
                    <input type="checkbox" checked={taxVatMixedLine} onChange={(e) => setTaxVatMixedLine(e.target.checked)} />
                    <span>{isAr ? "اختبار دمج خاضع 14% + معفى بنفس السطر (يجب منعه)" : "Mix 14% & Exempt on 1 line (must block)"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxVatHasEInv} onChange={(e) => setTaxVatHasEInv(e.target.checked)} />
                    <span>{isAr ? "فاتورة إلكترونية/ضريبية باسم المنشأة والرقم الضريبي" : "Compliant e-invoice w/ Tax ID"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxVatHasPay} onChange={(e) => setTaxVatHasPay(e.target.checked)} />
                    <span>{isAr ? "إثبات السداد / التسوية" : "Payment/settlement proof"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxVatLinkedTaxable} onChange={(e) => setTaxVatLinkedTaxable(e.target.checked)} />
                    <span>{isAr ? "مرتبط بنشاط خاضع للضريبة" : "Linked to taxable activity"}</span>
                  </label>
                </div>
                <div className={`rounded-lg border p-2 text-[10.5px] font-mono ${tax001VatLive.valid ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : "border-rose-200 bg-rose-50/80 text-rose-950"}`}>
                  <p className="font-bold">{tax001VatLive.disposition}</p>
                  {tax001VatLive.valid ? (
                    <p>
                      Acc: {tax001VatLive.target_vat_account ?? "EXEMPT (0%)"} | VAT: {tax001VatLive.vat_amount_base} EGP | FA 110103 Isolated: {String(tax001VatLive.fixed_asset_vat_isolated)} | GL=FALSE
                    </p>
                  ) : (
                    <p className="font-sans">{(isAr ? tax001VatLive.errors_ar : tax001VatLive.errors_en).join(" • ")}</p>
                  )}
                </div>
              </div>

              {/* 2. WHT Mixed Contracts Control */}
              <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
                <p className="font-bold text-indigo-950">
                  {isAr ? "2. الخصم والتحصيل والعقود المختلطة (220402 / 12060702)" : "2. WHT & Mixed Contracts (220402 / 12060702)"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "وعاء التوريد (EGP)" : "Supply Base"}</Label>
                    <Input dir="ltr" value={taxWhtSupply} onChange={(e) => setTaxWhtSupply(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                  <div>
                    <Label className="text-[10.5px]">{isAr ? "وعاء التركيب/التشغيل" : "Install/Ops Base"}</Label>
                    <Input dir="ltr" value={taxWhtInstall} onChange={(e) => setTaxWhtInstall(e.target.value)} className="mt-1 h-8 font-mono text-xs" />
                  </div>
                </div>
                <div className="space-y-1 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer text-rose-800 font-semibold">
                    <input type="checkbox" checked={taxWhtAutoReq} onChange={(e) => setTaxWhtAutoReq(e.target.checked)} />
                    <span>{isAr ? "طلب استقطاع آلي بدون مراجعة (محظور)" : "Request unreviewed auto-WHT (blocked)"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxWhtManualRev} onChange={(e) => setTaxWhtManualRev(e.target.checked)} />
                    <span>{isAr ? "مراجعة يدوية مكتملة قبل الترحيل" : "Manual review completed"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxWhtMixed} onChange={(e) => setTaxWhtMixed(e.target.checked)} />
                    <span>{isAr ? "عقد مختلط (توريد + تركيب/تشغيل)" : "Mixed contract (supply + install)"}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={taxWhtSeparated} onChange={(e) => setTaxWhtSeparated(e.target.checked)} />
                    <span>{isAr ? "إمكانية فصل وعاء كل مكون بالعقد/الفاتورة" : "Components separated by contract/invoice"}</span>
                  </label>
                </div>
                <div className={`rounded-lg border p-2 text-[10.5px] font-mono ${tax001WhtLive.valid ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : tax001WhtLive.requires_legal_review ? "border-amber-300 bg-amber-50/80 text-amber-950" : "border-rose-200 bg-rose-50/80 text-rose-950"}`}>
                  <p className="font-bold">{tax001WhtLive.disposition}</p>
                  {tax001WhtLive.valid ? (
                    <p>
                      Manual Review Ready ({tax001WhtLive.target_wht_account}) | Supply {tax001WhtLive.supply_base} + Install {tax001WhtLive.service_install_base} | GL=FALSE
                    </p>
                  ) : (
                    <p className="font-sans">{(isAr ? tax001WhtLive.errors_ar : tax001WhtLive.errors_en).join(" • ")}</p>
                  )}
                </div>
              </div>

              {/* 3. Monthly Pre-Close Tax Reconciliation Gate */}
              <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2">
                <p className="font-bold text-indigo-950">
                  {isAr ? "3. المطابقة الضريبية الشهرية قبل الإقفال" : "3. Monthly Pre-Close Tax Reconciliation"}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <Label className="text-[10px]">صافي الدفتر VAT</Label>
                    <Input dir="ltr" value={taxRecVatLedger} onChange={(e) => setTaxRecVatLedger(e.target.value)} className="h-7 font-mono text-[11px]" />
                  </div>
                  <div>
                    <Label className="text-[10px]">إقرار القيمة المضافة</Label>
                    <Input dir="ltr" value={taxRecVatReturn} onChange={(e) => setTaxRecVatReturn(e.target.value)} className="h-7 font-mono text-[11px]" />
                  </div>
                  <div>
                    <Label className="text-[10px]">دفتر 220402 / نماذج</Label>
                    <div className="grid grid-cols-2 gap-1">
                      <Input dir="ltr" value={taxRecWhtPayLedger} onChange={(e) => setTaxRecWhtPayLedger(e.target.value)} className="h-7 font-mono text-[10.5px] px-1" />
                      <Input dir="ltr" value={taxRecWhtForms} onChange={(e) => setTaxRecWhtForms(e.target.value)} className="h-7 font-mono text-[10.5px] px-1" />
                    </div>
                  </div>
                  <div>
                    <Label className="text-[10px]">دفتر 12060702 / شهادات</Label>
                    <div className="grid grid-cols-2 gap-1">
                      <Input dir="ltr" value={taxRecWhtRecLedger} onChange={(e) => setTaxRecWhtRecLedger(e.target.value)} className="h-7 font-mono text-[10.5px] px-1" />
                      <Input dir="ltr" value={taxRecWhtCerts} onChange={(e) => setTaxRecWhtCerts(e.target.value)} className="h-7 font-mono text-[10.5px] px-1" />
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                  <input type="checkbox" checked={taxRecTimingDoc} onChange={(e) => setTaxRecTimingDoc(e.target.checked)} />
                  <span>{isAr ? "توثيق الفرق الزمني كبند تسوية مستقل" : "Document timing difference as standalone item"}</span>
                </label>
                <Input
                  value={taxRecTimingNote}
                  onChange={(e) => setTaxRecTimingNote(e.target.value)}
                  placeholder={isAr ? "بيان بند التسوية الزمني المستقل..." : "Standalone timing variance note..."}
                  className="h-7 text-[11px]"
                />
                <div className={`rounded-lg border p-2 text-[10.5px] font-mono ${tax001ReconLive.close_allowed ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : "border-rose-200 bg-rose-50/80 text-rose-950"}`}>
                  <p className="font-bold">{tax001ReconLive.disposition}</p>
                  <p>
                    VAT Diff: {tax001ReconLive.vat_difference_base} | WHT Pay Diff: {tax001ReconLive.wht_payable_difference_base} | WHT Rec Diff: {tax001ReconLive.wht_receivable_difference_base} | GL=FALSE
                  </p>
                  {!tax001ReconLive.close_allowed && (
                    <p className="font-sans mt-0.5">{(isAr ? tax001ReconLive.errors_ar : tax001ReconLive.errors_en).join(" • ")}</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 6B: B2B Lab Solution (51020201) vs B2C Retail (510201) Channel Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="border-indigo-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-indigo-950">
                  {isAr
                    ? "قناة 1: عقود حلول المعامل B2B (إيراد 420201 / تكلفة مبيعات 51020201)"
                    : "Channel 1: B2B Lab Solution Contracts (Rev 420201 / COGS 51020201)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs font-mono">
                <p>Revenue (420201): <strong>{sitUatMonth.incomeStatement.channels.b2b_lab_solution.revenue_base} EGP</strong></p>
                <p>COGS (51020201): <strong>{sitUatMonth.incomeStatement.channels.b2b_lab_solution.cogs_base} EGP</strong></p>
                <p className="text-emerald-800 font-bold">
                  Gross Profit: {sitUatMonth.incomeStatement.channels.b2b_lab_solution.gross_profit_base} EGP
                </p>
                <p className="text-[10.5px] text-rose-800 font-sans">
                  {isAr
                    ? `✔ اختبار الحماية: محاولة توجيه عقد معمل B2B إلى 510201 رُفضت تلقائياً (${sitUatMonth.controls.inv013B2bWrongAccountBlock.disposition}).`
                    : `✔ Channel Guard: Routing B2B Lab contract to 510201 auto-blocked (${sitUatMonth.controls.inv013B2bWrongAccountBlock.disposition}).`}
                </p>
              </CardContent>
            </Card>
            <Card className="border-teal-200">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-teal-950">
                  {isAr
                    ? "قناة 2: مبيعات الأفراد B2C (إيراد 4201 / تكلفة مبيعات 510201)"
                    : "Channel 2: B2C Individual Sales (Rev 4201 / COGS 510201)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs font-mono">
                <p>Revenue (4201): <strong>{sitUatMonth.incomeStatement.channels.b2c_individual_sales.revenue_base} EGP</strong></p>
                <p>COGS (510201): <strong>{sitUatMonth.incomeStatement.channels.b2c_individual_sales.cogs_base} EGP</strong></p>
                <p className="text-emerald-800 font-bold">
                  Gross Profit: {sitUatMonth.incomeStatement.channels.b2c_individual_sales.gross_profit_base} EGP
                </p>
                <p className="text-[10.5px] text-rose-800 font-sans">
                  {isAr
                    ? `✔ اختبار الحماية: محاولة توجيه مبيعات أفراد B2C إلى 51020201 رُفضت تلقائياً (${sitUatMonth.controls.inv013B2cWrongAccountBlock.disposition}).`
                    : `✔ Channel Guard: Routing B2C sale to 51020201 auto-blocked (${sitUatMonth.controls.inv013B2cWrongAccountBlock.disposition}).`}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* 6C: Sandbox Trial Balance */}
          <Card>
            <CardHeader className="pb-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold">
                  {isAr
                    ? `1. ميزان المراجعة التجريبي — شهر ${sitUatMonth.periodLabel} (غير مرحّل — GL Posted = FALSE)`
                    : `1. Sandbox Trial Balance — ${sitUatMonth.periodLabel} (Non-Posting)`}
                </CardTitle>
                <Badge variant="success" className="font-mono text-[10px]">
                  BALANCED ✔ ({sitUatMonth.trialBalance.totals.ending_debit} = {sitUatMonth.trialBalance.totals.ending_credit})
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-700">
                      <th className="py-2 px-3 text-start font-mono">{isAr ? "الكود" : "Code"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "الحساب" : "Account"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "افتتاحي مدين" : "Open DR"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "افتتاحي دائن" : "Open CR"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "حركة مدين" : "Period DR"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "حركة دائن" : "Period CR"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "ختامي مدين" : "End DR"}</th>
                      <th className="py-2 px-3 text-end font-mono">{isAr ? "ختامي دائن" : "End CR"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono text-[11px]">
                    {sitUatMonth.trialBalance.rows.map((r) => (
                      <tr key={r.account_code} className={r.is_temporary_clearing ? "bg-amber-50/50" : "hover:bg-slate-50/70"}>
                        <td className="py-1.5 px-3 font-bold text-slate-900">{r.account_code}</td>
                        <td className="py-1.5 px-3 font-sans text-slate-800">{isAr ? r.account_name_ar : r.account_name_en}</td>
                        <td className="py-1.5 px-3 text-end">{r.opening_debit}</td>
                        <td className="py-1.5 px-3 text-end">{r.opening_credit}</td>
                        <td className="py-1.5 px-3 text-end">{r.period_debit}</td>
                        <td className="py-1.5 px-3 text-end">{r.period_credit}</td>
                        <td className="py-1.5 px-3 text-end font-semibold">{r.ending_debit}</td>
                        <td className="py-1.5 px-3 text-end font-semibold">{r.ending_credit}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 bg-slate-100 font-mono font-extrabold text-[11px]">
                      <td className="py-2 px-3" colSpan={2}>{isAr ? "الإجمالي (متوازن 100%)" : "Totals (100% Balanced)"}</td>
                      <td className="py-2 px-3 text-end">{sitUatMonth.trialBalance.totals.opening_debit}</td>
                      <td className="py-2 px-3 text-end">{sitUatMonth.trialBalance.totals.opening_credit}</td>
                      <td className="py-2 px-3 text-end">{sitUatMonth.trialBalance.totals.period_debit}</td>
                      <td className="py-2 px-3 text-end">{sitUatMonth.trialBalance.totals.period_credit}</td>
                      <td className="py-2 px-3 text-end text-emerald-800">{sitUatMonth.trialBalance.totals.ending_debit}</td>
                      <td className="py-2 px-3 text-end text-emerald-800">{sitUatMonth.trialBalance.totals.ending_credit}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* 6D: Sandbox Income Statement & Balance Sheet Side-by-Side */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2.5">
                <CardTitle className="text-sm font-bold">
                  {isAr ? "2. قائمة الدخل التجريبية (Income Statement — غير مرحّلة)" : "2. Sandbox Income Statement (Non-Posting)"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b">
                  <span>{isAr ? "إيرادات عقود حلول المعامل (420201)" : "B2B Lab Solution Revenue (420201)"}</span>
                  <span className="font-mono font-semibold">{sitUatMonth.incomeStatement.channels.b2b_lab_solution.revenue_base}</span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span>{isAr ? "إيرادات مبيعات الأفراد B2C (4201)" : "B2C Individual Sales Revenue (4201)"}</span>
                  <span className="font-mono font-semibold">{sitUatMonth.incomeStatement.channels.b2c_individual_sales.revenue_base}</span>
                </div>
                <div className="flex justify-between py-1 border-b font-bold bg-slate-50 px-2 rounded">
                  <span>{isAr ? "إجمالي الإيرادات" : "Total Revenue"}</span>
                  <span className="font-mono">{sitUatMonth.incomeStatement.total_revenue_base}</span>
                </div>
                <div className="flex justify-between py-1 border-b text-rose-800">
                  <span>{isAr ? "(-) تكلفة عقود حلول المعامل (51020201)" : "(-) B2B Lab Solution COGS (51020201)"}</span>
                  <span className="font-mono">({sitUatMonth.incomeStatement.channels.b2b_lab_solution.cogs_base})</span>
                </div>
                <div className="flex justify-between py-1 border-b text-rose-800">
                  <span>{isAr ? "(-) تكلفة مبيعات الأفراد B2C (510201)" : "(-) B2C Individual COGS (510201)"}</span>
                  <span className="font-mono">({sitUatMonth.incomeStatement.channels.b2c_individual_sales.cogs_base})</span>
                </div>
                <div className="flex justify-between py-1.5 border-b font-bold bg-emerald-50/70 px-2 rounded text-emerald-950">
                  <span>{isAr ? "مجمل الربح (Gross Profit)" : "Gross Profit"}</span>
                  <span className="font-mono">{sitUatMonth.incomeStatement.gross_profit_base}</span>
                </div>
                {sitUatMonth.incomeStatement.expense_lines.map((exp) => (
                  <div key={exp.account_code} className="flex justify-between py-1 border-b text-slate-700">
                    <span>{isAr ? `(-) ${exp.account_name_ar} (${exp.account_code})` : `(-) ${exp.account_name_en} (${exp.account_code})`}</span>
                    <span className="font-mono">({exp.ending_debit})</span>
                  </div>
                ))}
                <div className="flex justify-between py-2 font-extrabold bg-slate-900 text-white px-3 rounded-lg text-sm">
                  <span>{isAr ? "صافي الربح التجريبي للشهر" : "Simulated Monthly Net Profit"}</span>
                  <span className="font-mono">{sitUatMonth.incomeStatement.net_profit_base} EGP</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-bold">
                    {isAr ? "3. قائمة المركز المالي التجريبية (Balance Sheet — غير مرحّلة)" : "3. Sandbox Balance Sheet (Non-Posting)"}
                  </CardTitle>
                  <Badge variant="success" className="font-mono text-[10px]">
                    ASSETS = L + E ✔
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded">
                  {isAr ? "الأصول (Assets)" : "Assets"}
                </p>
                {sitUatMonth.balanceSheet.asset_lines.map((a) => (
                  <div key={a.account_code} className="flex justify-between py-0.5 border-b text-[11px]">
                    <span>{isAr ? `${a.account_name_ar} (${a.account_code})` : `${a.account_name_en} (${a.account_code})`}</span>
                    <span className="font-mono">
                      {a.ending_credit !== "0.0000" ? `(${a.ending_credit})` : a.ending_debit}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between py-1.5 font-extrabold bg-emerald-50 px-2 rounded text-emerald-950">
                  <span>{isAr ? "إجمالي الأصول" : "Total Assets"}</span>
                  <span className="font-mono">{sitUatMonth.balanceSheet.total_assets_base} EGP</span>
                </div>

                <p className="font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded mt-2">
                  {isAr ? "الالتزامات وحقوق الملكية (Liabilities & Equity)" : "Liabilities & Equity"}
                </p>
                {sitUatMonth.balanceSheet.liability_lines.map((l) => (
                  <div key={l.account_code} className="flex justify-between py-0.5 border-b text-[11px]">
                    <span>{isAr ? `${l.account_name_ar} (${l.account_code})` : `${l.account_name_en} (${l.account_code})`}</span>
                    <span className="font-mono">{l.ending_credit}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1 border-b font-semibold">
                  <span>{isAr ? "إجمالي الالتزامات" : "Total Liabilities"}</span>
                  <span className="font-mono">{sitUatMonth.balanceSheet.total_liabilities_base}</span>
                </div>
                <div className="flex justify-between py-0.5 border-b text-[11px]">
                  <span>{isAr ? "رأس المال المصدر والمدفوع (311001)" : "Share Capital (311001)"}</span>
                  <span className="font-mono">{sitUatMonth.balanceSheet.base_equity_base}</span>
                </div>
                <div className="flex justify-between py-0.5 border-b text-[11px] text-emerald-800">
                  <span>{isAr ? "صافي ربح الفترة التجريبي (عرض تحليلي — 311501 محظور يدوياً)" : "Current Period Net Profit (Analytical — 311501 Protected)"}</span>
                  <span className="font-mono">{sitUatMonth.balanceSheet.current_period_net_profit_analytical_base}</span>
                </div>
                <div className="flex justify-between py-1.5 font-extrabold bg-slate-900 text-white px-2.5 rounded">
                  <span>{isAr ? "إجمالي الالتزامات وحقوق الملكية" : "Total Liabilities & Equity"}</span>
                  <span className="font-mono">{sitUatMonth.balanceSheet.total_liabilities_and_equity_base} EGP</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 6E: Pending Financial Decisions Required Before Live Production Go-Live */}
          <Card className="border-amber-300 bg-amber-50/30">
            <CardHeader className="pb-2.5">
              <CardTitle className="text-sm font-bold text-slate-900">
                {isAr
                  ? "البنود المعلّقة التي تحتاج قراراً مالياً قبل الانتقال للتشغيل الفعلي (Live Go-Live)"
                  : "Pending Financial Decisions Required Prior to Live Production Go-Live"}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {sitUatMonth.pendingFinancialDecisionsBeforeLive.map((d) => (
                <div key={d.id} className="rounded-xl border border-amber-200 bg-white p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{isAr ? d.topic_ar : d.topic_en}</span>
                    <Badge variant="outline" className="font-mono text-[10px] shrink-0">{d.gates}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    {isAr ? d.decision_needed_ar : d.decision_needed_en}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
