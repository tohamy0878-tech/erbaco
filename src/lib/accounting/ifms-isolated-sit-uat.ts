/**
 * IFMS ISOLATED SIT/UAT FULL-MONTH ACCOUNTING & FINANCIAL STATEMENTS ENGINE
 * -----------------------------------------------------------------------------
 * Mode: ISOLATED SIT/UAT — NON-POSTING (CFO Authorized Wider Operational Testing)
 *
 * Non-Negotiable Guardrails:
 *   1. gl_posting_executed = false ALWAYS (zero DB writes, zero live GL entries).
 *   2. 01_COA_Master_Current.xlsx (407 accounts) 100% UNMODIFIED.
 *   3. BUDGET_MODULE_ENABLED=FALSE, BUDGET_CONTROL_ENABLED=FALSE,
 *      BUDGET_PLANNING_MODE=DISABLED.
 *   4. proposed_additive_0009_staging_prototype.sql NOT executed on live DB.
 *   5. W-01..W-06 non-postable accounts remain strictly protected (311501/311502
 *      are NEVER posted manually; Net Period Profit is presented analytically
 *      in the Equity section of the sandbox Balance Sheet).
 */

import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  FINAL_APPROVED_COA,
  FINAL_APPROVED_COA_STATS,
} from "@/lib/accounting/final-approved-coa";
import { checkCoaPostingEligibility } from "@/lib/accounting/ifms-gaps-conflicts";
import {
  IFMS_BUDGET_MODULE_SETTINGS,
  IFMS_CFO_SIT_UAT_FINAL_ORDER,
} from "@/lib/accounting/ifms-readiness-governance";
import {
  evaluateTax001MonthCloseReconciliation,
  simulateFa001LabEquipmentEvent,
  simulateInv010MaterialIssueToWip,
  simulateInv011OverheadAllocation,
  simulateInv012FinishedGoodsTransfer,
  simulateInv013CogsRecognition,
  simulatePay009LaborClearing,
  simulateTax001VatControl,
  simulateTax001WhtControl,
} from "@/lib/accounting/ifms-coa-change-request";
import {
  evaluatePay009MonthCloseLaborGate,
  evaluateTwoStagePilotApproval,
  validatePilotAssetAssignment,
} from "@/lib/accounting/ifms-pilot-sandbox";

export interface SandboxJournalLine {
  account_code: string;
  account_name_ar: string;
  account_name_en: string;
  debit_base: string;
  credit_base: string;
  cost_center?: string;
  activity_code?: string;
  contract_code?: string;
  school_code?: string;
  academic_year?: string;
  is_temporary_clearing?: boolean;
}

export interface SandboxVoucher {
  voucher_no: string;
  date: string;
  cycle_tag:
    | "OPENING"
    | "FA-001"
    | "INV-010"
    | "PAY-009"
    | "INV-011"
    | "INV-012"
    | "FA-DEP"
    | "SALES-B2B-51020201"
    | "SALES-B2C-510201"
    | "TREASURY";
  title_ar: string;
  title_en: string;
  gl_posting_executed: false;
  lines: SandboxJournalLine[];
}

export interface SandboxTrialBalanceRow {
  account_code: string;
  account_name_ar: string;
  account_name_en: string;
  account_class: "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";
  opening_debit: string;
  opening_credit: string;
  period_debit: string;
  period_credit: string;
  ending_debit: string;
  ending_credit: string;
  is_temporary_clearing: boolean;
}

export interface PendingLiveFinancialDecision {
  id: string;
  gates: string;
  priority: "high" | "medium";
  topic_ar: string;
  topic_en: string;
  decision_needed_ar: string;
  decision_needed_en: string;
}

export const IFMS_PENDING_FINANCIAL_DECISIONS_BEFORE_LIVE: readonly PendingLiveFinancialDecision[] = [
  {
    id: "FIN-DEC-01",
    gates: "G-18, G-39",
    priority: "high",
    topic_ar: "ضريبة القيمة المضافة (220401 / 12060701) والخصم والتحصيل (220402 / 12060702)",
    topic_en: "VAT (220401 / 12060701) & WHT (220402 / 12060702)",
    decision_needed_ar:
      "معتمد لـ SIT/UAT (CFO-SIT-UAT-ORDER-2026-12-29): VAT على وضع (مراجعة) مع استثناء العقود المعفاة؛ WHT (يدوي للمراجعة) مع منع أي استقطاع آلي غير مراجع. يتبقى توقيع المحاسب القانوني قبل التشغيل الحي.",
    decision_needed_en:
      "Approved for SIT/UAT: VAT in REVIEW mode (exempt contracts excluded); WHT manual-for-review only (auto unreviewed deduction blocked). Pending final legal auditor sign-off for live Go-Live.",
  },
  {
    id: "FIN-DEC-02",
    gates: "G-20, G-25, G-28, G-29",
    priority: "high",
    topic_ar: "الحسابات البنكية (12010201 / 12010202) والخزائن (12010101 / 12010102) وسعر الصرف وBANK-002",
    topic_en: "Banks (12010201 / 12010202), Treasuries (12010101 / 12010102), FX & BANK-002",
    decision_needed_ar:
      "معتمد لـ SIT/UAT: المحلية والأجنبية معاً + خزينتا القاهرة والإسكندرية، وسعر الصرف مرجع البنك المركزي + إدخال يدوي، وBANK-002 يدوي للمراجعة. يتبقى ربط أرقام الحسابات البنكية الفعلية (IBAN/Bank Master) قبل التشغيل الحي.",
    decision_needed_en:
      "Approved for SIT/UAT: Local & Foreign banks + Cairo/Alex treasuries; CBE FX reference + manual entry; BANK-002 manual for review. Actual legal-entity bank IBANs pending live Go-Live.",
  },
  {
    id: "FIN-DEC-03",
    gates: "G-16, G-50",
    priority: "high",
    topic_ar: "العمر الإنتاجي لمعدات المعامل (60 شهراً) والحد الأدنى للرسملة والسيارات (110104)",
    topic_en: "Lab Equipment Life (60 Months), CapEx Threshold & Vehicles (110104)",
    decision_needed_ar:
      "معتمد لـ SIT/UAT: تثبيت 60 شهراً / 5 سنوات على 110103 مع 11019008 و550107؛ والحد الأدنى للرسملة والسيارات (110104) مؤجل للحصر مع إغلاق الترحيل على 110104 والأصول الإضافية حتى اكتمال الجرد الفعلي.",
    decision_needed_en:
      "Approved for SIT/UAT: 60 months (5 years) on 110103 / 11019008 / 550107; CapEx threshold & vehicles (110104) deferred for physical inventory with posting strictly closed.",
  },
  {
    id: "FIN-DEC-04",
    gates: "G-11, G-10, G-12, G-14, G-15",
    priority: "high",
    topic_ar: "اعتماد معدل التكاليف غير المباشرة والحساب النهائي بديل OH_CLEARING_PENDING وسياسة المخزون الخارجي",
    topic_en: "Final Overhead Rate, OH Clearing Account & External Inventory Valuation Policy",
    decision_needed_ar:
      "اعتماد معدل التحميل الرسمي لساعة العمل المباشرة، والحساب الدائم بديل OH_CLEARING_PENDING، وطريقة تقييم المخزون (متوسط مرجح/FIFO)، ومعالجة الهالك، وبروتوكول الربط مع نظام المخزون الخارجي.",
    decision_needed_en:
      "Approve official direct-labor OH rate, permanent OH clearing account, inventory valuation method (WAC/FIFO), scrap policy, and external inventory API spec.",
  },
  {
    id: "FIN-DEC-05",
    gates: "G-19, G-30, G-37..G-43",
    priority: "high",
    topic_ar: "سياسة الاعتراف بالإيراد للعقود طويلة الأجل والمقدمات ومخصص خسائر الائتمان (ECL)",
    topic_en: "Over-Time Revenue Policy, Customer/Supplier Advances & ECL Model",
    decision_needed_ar:
      "اعتماد قواعد الاعتراف بالإيراد لعقود المدارس على مدار السنة الدراسية مقابل نقطة التسليم، وحسابات الدفعات المقدمة للعملاء والموردين، ومنهجية حساب مخصص ECL.",
    decision_needed_en:
      "Approve over-time vs point-in-time revenue rules for school contracts, advance accounts, and ECL allowance model.",
  },
  {
    id: "FIN-DEC-06",
    gates: "G-08, G-26, G-51..G-53",
    priority: "medium",
    topic_ar: "اعتماد إصدار Rev3 للشجرة (ملحق COA-CR-v1.0) والتقويم المالي والإقفال السنوي",
    topic_en: "Official COA Rev3 Release (COA-CR-v1.0) & Fiscal Close Calendar",
    decision_needed_ar:
      "إقرار إدراج حسابات الملحق (5207/5313 ومجمعات 11019002/04/05/06) عند الحاجة في نسخة رسمية Rev3، واعتماد التقويم المالي وآلية الإقفال السنوي لنتيجة الفترة (311501/311502).",
    decision_needed_en:
      "Authorize COA Rev3 release for COA-CR-v1.0 accounts if needed, plus official fiscal close calendar and annual period-result closing rules (311501/311502).",
  },
  {
    id: "FIN-DEC-07",
    gates: "G-34, G-35, G-36",
    priority: "medium",
    topic_ar: "سياسة الموازنات (مؤجّلة بقرار المالك — تبقى معطّلة حالياً)",
    topic_en: "Budget Module Policy (Deferred — Remains Disabled)",
    decision_needed_ar:
      "يبقى موديول الموازنة والرقابة الموازنية معطّلاً بالكامل (FALSE/DISABLED) ولا يؤثر على بدء التشغيل الفعلي؛ ويُفتح لاحقاً فقط بقرار مستقل من الإدارة.",
    decision_needed_en:
      "Budget Module and Control remain OFF (FALSE/DISABLED) and do not block live go-live; activated later only via separate management approval.",
  },
];

function lookupCoaMeta(code: string): {
  name_ar: string;
  name_en: string;
  account_class: "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";
  is_temporary_clearing: boolean;
} {
  if (code === "OH_CLEARING_PENDING") {
    return {
      name_ar: "حساب تسوية/تعليق التكاليف الصناعية غير المباشرة (مؤقت — HOLD)",
      name_en: "Manufacturing Overhead Clearing (Temporary — HOLD)",
      account_class: "liability",
      is_temporary_clearing: true,
    };
  }
  const acc = FINAL_APPROVED_COA.find((a) => a.account_code === code);
  if (!acc || !acc.is_active || !acc.is_postable) {
    throw new Error(
      `Isolated SIT/UAT Guard: Account ${code} is missing or non-postable in authoritative 407 COA!`
    );
  }
  return {
    name_ar: acc.name_ar,
    name_en: acc.name_en,
    account_class: acc.account_class,
    is_temporary_clearing: false,
  };
}

function makeLine(
  accountCode: string,
  debitBase: string,
  creditBase: string,
  dims?: {
    cost_center?: string;
    activity_code?: string;
    contract_code?: string;
    school_code?: string;
    academic_year?: string;
  }
): SandboxJournalLine {
  const meta = lookupCoaMeta(accountCode);
  return {
    account_code: accountCode,
    account_name_ar: meta.name_ar,
    account_name_en: meta.name_en,
    debit_base: debitBase,
    credit_base: creditBase,
    is_temporary_clearing: meta.is_temporary_clearing,
    ...dims,
  };
}

// =============================================================================
// CFO SIT/UAT FINAL ORDER CONTROLS (VAT / WHT / BANKS / FX-BANK-002 / 110104)
// STRICTLY NON-POSTING (GL POSTED = FALSE)
// =============================================================================
export function evaluateSitUatTaxAndTreasuryControls() {
  const vatStandardReview = {
    mode: "REVIEW_MODE" as const,
    accounts: ["220401", "12060701"] as const,
    exempt_contracts_excluded: true,
    auto_tax_posting_blocked: true,
    gl_posting_executed: false as const,
  };

  const evaluateWhtSupplierControl = (input: {
    automaticDeductionRequested: boolean;
    manuallyReviewedByAccountant: boolean;
  }) => {
    if (input.automaticDeductionRequested && !input.manuallyReviewedByAccountant) {
      return {
        allowed: false,
        disposition: "BLOCKED_AUTO_WHT_PROHIBITED" as const,
        gl_posting_executed: false as const,
      };
    }
    return {
      allowed: true,
      disposition: "ALLOWED_MANUAL_WHT_REVIEW_NON_POSTING" as const,
      gl_posting_executed: false as const,
    };
  };

  const whtAutoBlock = evaluateWhtSupplierControl({
    automaticDeductionRequested: true,
    manuallyReviewedByAccountant: false,
  });
  const whtManualReviewPass = evaluateWhtSupplierControl({
    automaticDeductionRequested: false,
    manuallyReviewedByAccountant: true,
  });

  const approvedCashBankCodes = ["12010201", "12010202", "12010101", "12010102"] as const;
  const cashBankVerified = approvedCashBankCodes.every((c) => {
    const acc = FINAL_APPROVED_COA.find((a) => a.account_code === c);
    return Boolean(acc?.is_active && acc?.is_postable);
  });

  const fxAndBank002 = {
    foreign_bank_account: "12010202" as const,
    fx_primary_source: "CENTRAL_BANK_OF_EGYPT" as const,
    manual_fx_override_enabled: true,
    bank_002_charges_mode: "MANUAL_FOR_REVIEW" as const,
    auto_bank_charge_posting_blocked: true,
    gl_posting_executed: false as const,
  };

  const labEquipmentStandard = {
    asset_account: "110103" as const,
    accum_dep_account: "11019008" as const,
    dep_expense_account: "550107" as const,
    useful_life_months: 60 as const,
    useful_life_years: 5 as const,
  };

  const vehicles110104Acc = FINAL_APPROVED_COA.find((a) => a.account_code === "110104");
  const capexAndVehicles110104 = {
    account_code: "110104" as const,
    status: "DEFERRED_FOR_PHYSICAL_INVENTORY" as const,
    posting_closed: vehicles110104Acc ? !vehicles110104Acc.is_postable : true,
    additional_assets_posting_closed: true,
    gl_posting_executed: false as const,
  };

  // 7. TAX-001 Automated Control Scenarios (VAT separation, Input VAT 3 conditions, 110103 FA isolation, WHT mixed contract legal escalation, Monthly Reconciliation)
  const tax001VatMixedLineBlock = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: true,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "100000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });
  const tax001InputVatFixedAsset110103 = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "FIXED_ASSET_LAB_110103",
    netAmountBase: "180000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });
  const tax001InputVatIneligibleBlock = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_MAINTENANCE_SERVICE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "15000.0000",
    hasCompliantTaxEInvoice: false,
    hasPaymentOrSettlementProof: false,
    linkedToTaxableActivity: true,
  });
  const tax001WhtMixedLegalEscalation = simulateTax001WhtControl({
    automaticDeductionRequested: false,
    manuallyReviewedBeforePosting: true,
    isMixedContract: true,
    componentsSeparatedByContractOrInvoice: false,
    supplyComponentBase: "120000.0000",
    serviceInstallComponentBase: "30000.0000",
  });
  const tax001WhtMixedSeparatedPass = simulateTax001WhtControl({
    automaticDeductionRequested: false,
    manuallyReviewedBeforePosting: true,
    isMixedContract: true,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "120000.0000",
    serviceInstallComponentBase: "30000.0000",
  });
  const tax001MonthCloseUnreconciledBlock = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: "24500.0000",
    vatReturnDeclaredNet: "23000.0000",
    whtPayableLedger220402: "4200.0000",
    whtSubmittedFormsTotal: "4200.0000",
    whtReceivableLedger12060702: "1800.0000",
    whtReceivedCertificatesTotal: "1800.0000",
    timingDifferenceDocumented: false,
  });
  const tax001MonthCloseTimingDocumented = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: "24500.0000",
    vatReturnDeclaredNet: "23000.0000",
    whtPayableLedger220402: "4200.0000",
    whtSubmittedFormsTotal: "4200.0000",
    whtReceivableLedger12060702: "1800.0000",
    whtReceivedCertificatesTotal: "1800.0000",
    timingDifferenceDocumented: true,
    timingDifferenceNote: "فرق زمني لفاتورة مورد 1,500 جنيه ترحّل لإقرار شهر يناير التالي",
  });

  return {
    orderRef: IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef,
    taxRuleRef: IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef,
    vatStandardReview,
    whtAutoBlock,
    whtManualReviewPass,
    approvedCashBankCodes,
    cashBankVerified,
    fxAndBank002,
    labEquipmentStandard,
    capexAndVehicles110104,
    tax001: {
      tax001VatMixedLineBlock,
      tax001InputVatFixedAsset110103,
      tax001InputVatIneligibleBlock,
      tax001WhtMixedLegalEscalation,
      tax001WhtMixedSeparatedPass,
      tax001MonthCloseUnreconciledBlock,
      tax001MonthCloseTimingDocumented,
    },
  };
}

/**
 * Executes a complete, balanced full-month Isolated SIT/UAT accounting cycle
 * (Period 2026-12) strictly in memory with GL Posted = FALSE, testing:
 *   - FA-001 Fixed Assets (110103 + 11019008/550107) & Resale Separation (120405)
 *   - INV-010 Raw Materials Issue -> 120403
 *   - PAY-009 Payroll Recognition + Direct Labor Absorption + 100% Close Gate + CFO Escalation
 *   - INV-011 Overhead on Direct Labor Hours Only (Materials % Blocked + CFO Variance Review)
 *   - INV-012 Finished Goods Transfer (120404 / 120403)
 *   - INV-013 Distinct Sales Channels: B2B Lab Solution (51020201 / 420201) vs B2C Retail (510201 / 4201)
 *   - Sandbox Financial Statements: Trial Balance, Income Statement, Balance Sheet
 */
export function runIsolatedSitUatMonthCycle() {
  const periodLabel = "2026-12";
  const orderCode = "SIT-PRD-2026-12";

  // 1. Rule-Level Control & Channel-Distinction Verifications
  const twoStageApproval = evaluateTwoStagePilotApproval({
    documentRef: "SIT-CLOSE-2026-12",
    preparerUserId: "accountant.sit@pyramakerz",
    preparerRole: "ACCOUNTANT",
    preparedAtIso: "2026-12-29T09:00:00Z",
    approverUserId: "cfo.sit@pyramakerz",
    approverRole: "CFO",
    approvedAtIso: "2026-12-29T09:30:00Z",
  });

  const fa001Lease = simulateFa001LabEquipmentEvent({
    assetDescription: "تجهيز معمل STEAM للتأجير — مدرسة النيل الدولية",
    purpose: "SCHOOL_LAB_LEASE_CONTRACT",
    readyForUseConfirmed: true,
    amountBase: "180000.0000",
    simulatedUsefulLifeMonths: 60,
    costCenterCode: "01",
    activityCode: "104",
    contractCode: "CTR-000104",
    schoolCode: "SCH-000015",
    academicYearCode: "AY2026-2027",
  });

  const fa001DirectUse = simulateFa001LabEquipmentEvent({
    assetDescription: "أجهزة علمية للاستخدام المباشر — نشاط الحلول المتكاملة",
    purpose: "DIRECT_INTERNAL_USE",
    readyForUseConfirmed: true,
    amountBase: "72000.0000",
    simulatedUsefulLifeMonths: 60,
    costCenterCode: "01",
    activityCode: "101",
    contractCode: "CTR-000101",
    schoolCode: "SCH-000008",
    academicYearCode: "AY2026-2027",
  });

  const inv010Issue = simulateInv010MaterialIssueToWip({
    externalEventId: "EXT-01-SIT-2026-12",
    productionOrderApproved: true,
    productionOrderCode: orderCode,
    sourceInventoryAccount: "120401",
    valuationAmountBase: "20000.0000",
    eventStagedWithoutDuplicate: true,
  });

  const pay009Clearing = simulatePay009LaborClearing({
    worksheetNumber: "PWS-SIT-2026-12",
    productionOrderCode: orderCode,
    preparerUserId: "accountant.sit@pyramakerz",
    approverUserId: "cfo.sit@pyramakerz",
    preparerRole: "ACCOUNTANT",
    approverRole: "CFO",
    originalTotalLaborBase: "90000.0000",
    distributedDirectLaborBase: "30000.0000",
    undistributedLaborBase: "60000.0000",
    approvedActualHours: 240,
    initialPayrollAlreadyRecognized: true,
    sourceExpenseAccount: "5201",
  });

  const pay009MidMonthBlock = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: periodLabel,
    periodEndDate: "2026-12-31",
    originalTotalPayrollBase: "90000.0000",
    allocations: [{ costCenterCode: "01", activityCode: "104", amountBase: "30000.0000" }],
    cfoDeferralEscalation: null,
  });

  const pay009MonthEnd100Pct = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: periodLabel,
    periodEndDate: "2026-12-31",
    originalTotalPayrollBase: "90000.0000",
    allocations: [
      { costCenterCode: "01", activityCode: "104", amountBase: "30000.0000" },
      { costCenterCode: "02", activityCode: "202", amountBase: "20000.0000" },
      { costCenterCode: "05", amountBase: "15000.0000" },
      { costCenterCode: "06", amountBase: "25000.0000" },
    ],
    cfoDeferralEscalation: null,
  });

  const inv011Overhead = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: orderCode,
    timingTrigger: "MONTHLY_CLOSE",
    driverMode: "DIRECT_LABOR_HOURS_FIXED_RATE",
    driverBasisLabel: "Direct Labor Hours (Sole Basis — 25 EGP/hr)",
    driverQuantity: 240,
    simulatedOverheadRateBase: "25.0000",
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: true,
  });

  const inv012FgTransfer = simulateInv012FinishedGoodsTransfer({
    productionOrderApproved: true,
    productionOrderCode: orderCode,
    ext04ReceiptConfirmed: true,
    ext04ReceiptId: "EXT-04-SIT-2026-12",
    completedQuantity: 25,
    receivedQuantity: 25,
    approvedCompletionCostBase: "56000.0000",
  });

  // Channel A: B2B Lab Solution Contract COGS (51020201) — Produced FG (10 units * 2,240) + Resale Batch (95,000)
  const inv013B2bLabFg = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-B2B-001",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 10,
    unitCostBase: "2240.0000",
  });

  const inv013B2bLabMerch = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-B2B-002",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120405",
    deliveredQuantity: 1,
    unitCostBase: "95000.0000",
  });

  // Channel B: B2C Individual Sales COGS (510201) — Produced FG (5 units * 2,240) + Retail Merchandise (15,000)
  const inv013B2cFg = simulateInv013CogsRecognition({
    contractOrActivityType: "B2C_GOODS_SALES",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-B2C-001",
    cogsDebitAccountCode: "510201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 5,
    unitCostBase: "2240.0000",
  });

  const inv013B2cMerch = simulateInv013CogsRecognition({
    contractOrActivityType: "B2C_GOODS_SALES",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-B2C-002",
    cogsDebitAccountCode: "510201",
    inventoryCreditAccountCode: "120405",
    deliveredQuantity: 1,
    unitCostBase: "15000.0000",
  });

  // Negative Channel-Mismatch Guards (B2B using 510201 -> BLOCKED; B2C using 51020201 -> BLOCKED)
  const inv013B2bWrongAccountBlock = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-ERR-001",
    cogsDebitAccountCode: "510201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 2,
    unitCostBase: "2240.0000",
  });

  const inv013B2cWrongAccountBlock = simulateInv013CogsRecognition({
    contractOrActivityType: "B2C_GOODS_SALES",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-SIT-ERR-002",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 2,
    unitCostBase: "2240.0000",
  });

  // 2. Full-Month Balanced In-Memory Sandbox Vouchers (ZERO Live GL Writes)
  const vouchers: SandboxVoucher[] = [
    {
      voucher_no: "SIT-OPN-001",
      date: "2026-12-01",
      cycle_tag: "OPENING",
      title_ar: "أرصدة افتتاحية تجريبية لبداية شهر ديسمبر 2026 (غير مرحّلة)",
      title_en: "Simulated Opening Balances — Dec 2026 (Non-Posting)",
      gl_posting_executed: false,
      lines: [
        makeLine("12010201", "1000000.0000", "0.0000"),
        makeLine("120401", "120000.0000", "0.0000"),
        makeLine("120405", "80000.0000", "0.0000"),
        makeLine("311001", "0.0000", "1200000.0000"),
      ],
    },
    {
      voucher_no: "SIT-FA-001",
      date: "2026-12-03",
      cycle_tag: "FA-001",
      title_ar: "شراء معدات معامل جاهزة للاستخدام (تأجير 180,000 نشاط 104 + استخدام مباشر 72,000 نشاط 101)",
      title_en: "FA-001 Ready Lab Equipment Acquisition (180k Lease Act 104 + 72k Direct Use Act 101)",
      gl_posting_executed: false,
      lines: [
        makeLine("110103", "180000.0000", "0.0000", {
          cost_center: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year: "AY2026-2027",
        }),
        makeLine("110103", "72000.0000", "0.0000", {
          cost_center: "01",
          activity_code: "101",
          contract_code: "CTR-000101",
          school_code: "SCH-000008",
          academic_year: "AY2026-2027",
        }),
        makeLine("220101", "0.0000", "252000.0000"),
      ],
    },
    {
      voucher_no: "SIT-FA-002",
      date: "2026-12-04",
      cycle_tag: "FA-001",
      title_ar: "شراء معدات بغرض إعادة البيع (مفصولة خارج الأصول الثابتة على 120405)",
      title_en: "Resale Lab Kits Purchase Separated Outside Fixed Assets on 120405",
      gl_posting_executed: false,
      lines: [
        makeLine("120405", "95000.0000", "0.0000"),
        makeLine("220101", "0.0000", "95000.0000"),
      ],
    },
    {
      voucher_no: "SIT-INV-010",
      date: "2026-12-06",
      cycle_tag: "INV-010",
      title_ar: "صرف مواد خام لأمر الإنتاج SIT-PRD-2026-12 (EXT-01)",
      title_en: "Raw Materials Issue to Production Order SIT-PRD-2026-12 (EXT-01)",
      gl_posting_executed: false,
      lines: [
        makeLine("120403", "20000.0000", "0.0000", { cost_center: "02", activity_code: "202" }),
        makeLine("120401", "0.0000", "20000.0000"),
      ],
    },
    {
      voucher_no: "SIT-PAY-001",
      date: "2026-12-25",
      cycle_tag: "PAY-009",
      title_ar: "إثبات الرواتب الشهرية أولاً على مراكز التكلفة (Decision 92 — 90,000 موزّعة 100%)",
      title_en: "Initial Monthly Payroll Recognition Across Cost Centers (Decision 92 — 90,000)",
      gl_posting_executed: false,
      lines: [
        makeLine("5201", "50000.0000", "0.0000", { cost_center: "01", activity_code: "104" }),
        makeLine("5301", "15000.0000", "0.0000", { cost_center: "05" }),
        makeLine("5401", "25000.0000", "0.0000", { cost_center: "06" }),
        makeLine("220301", "0.0000", "76500.0000"),
        makeLine("220403", "0.0000", "4500.0000"),
        makeLine("220405", "0.0000", "9000.0000"),
      ],
    },
    {
      voucher_no: "SIT-PAY-009",
      date: "2026-12-26",
      cycle_tag: "PAY-009",
      title_ar: "مقاصة العمالة المباشرة إلى 120403 WIP (240 ساعة فعلية — منع الازدواج وSOD-08)",
      title_en: "Direct Labor Clearing to 120403 WIP (240 Actual Hours — Zero Double Expense)",
      gl_posting_executed: false,
      lines: [
        makeLine("120403", "30000.0000", "0.0000", { cost_center: "02", activity_code: "202" }),
        makeLine("5201", "0.0000", "30000.0000", { cost_center: "01", activity_code: "104" }),
      ],
    },
    {
      voucher_no: "SIT-INV-011",
      date: "2026-12-27",
      cycle_tag: "INV-011",
      title_ar: "تحميل التكاليف الصناعية غير المباشرة بساعات العمل المباشرة فقط (240 ساعة × 25) مقابل OH_CLEARING_PENDING",
      title_en: "Manufacturing Overhead Absorption on Direct Labor Hours Only (240 hrs × 25)",
      gl_posting_executed: false,
      lines: [
        makeLine("120403", "6000.0000", "0.0000", { cost_center: "02", activity_code: "202" }),
        makeLine("OH_CLEARING_PENDING", "0.0000", "6000.0000"),
      ],
    },
    {
      voucher_no: "SIT-INV-012",
      date: "2026-12-28",
      cycle_tag: "INV-012",
      title_ar: "تحويل 25 وحدة إنتاج تام إلى 120404 بعد تأكيد استلام المخزن EXT-04 (2,240/وحدة)",
      title_en: "Finished Goods Transfer (25 units × 2,240) to 120404 on EXT-04 Receipt",
      gl_posting_executed: false,
      lines: [
        makeLine("120404", "56000.0000", "0.0000"),
        makeLine("120403", "0.0000", "56000.0000"),
      ],
    },
    {
      voucher_no: "SIT-SLS-B2B",
      date: "2026-12-29",
      cycle_tag: "SALES-B2B-51020201",
      title_ar: "تسليم مبيعات عقود حلول المعامل B2B (POD) — إيراد 420201 وتكلفة مبيعات 51020201",
      title_en: "B2B Lab Solution Contract Delivery (POD) — Revenue 420201 & COGS 51020201",
      gl_posting_executed: false,
      lines: [
        makeLine("12030101", "175000.0000", "0.0000"),
        makeLine("420201", "0.0000", "175000.0000", {
          cost_center: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year: "AY2026-2027",
        }),
        makeLine("51020201", "117400.0000", "0.0000", {
          cost_center: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year: "AY2026-2027",
        }),
        makeLine("120404", "0.0000", "22400.0000"),
        makeLine("120405", "0.0000", "95000.0000"),
      ],
    },
    {
      voucher_no: "SIT-SLS-B2C",
      date: "2026-12-29",
      cycle_tag: "SALES-B2C-510201",
      title_ar: "تسليم مبيعات الأفراد B2C (POD) — إيراد 4201 وتكلفة مبيعات 510201",
      title_en: "B2C Individual Sales Delivery (POD) — Revenue 4201 & COGS 510201",
      gl_posting_executed: false,
      lines: [
        makeLine("12010201", "45000.0000", "0.0000"),
        makeLine("4201", "0.0000", "45000.0000", { cost_center: "01", activity_code: "106" }),
        makeLine("510201", "26200.0000", "0.0000", { cost_center: "01", activity_code: "106" }),
        makeLine("120404", "0.0000", "11200.0000"),
        makeLine("120405", "0.0000", "15000.0000"),
      ],
    },
    {
      voucher_no: "SIT-TRS-001",
      date: "2026-12-30",
      cycle_tag: "TREASURY",
      title_ar: "تحصيل جزئي من العملاء (80,000) وسداد جزئي للموردين (100,000)",
      title_en: "Partial B2B Customer Collection (80k) & Partial Supplier Payment (100k)",
      gl_posting_executed: false,
      lines: [
        makeLine("12010201", "80000.0000", "0.0000"),
        makeLine("12030101", "0.0000", "80000.0000"),
        makeLine("220101", "100000.0000", "0.0000"),
        makeLine("12010201", "0.0000", "100000.0000"),
      ],
    },
    {
      voucher_no: "SIT-DEP-001",
      date: "2026-12-31",
      cycle_tag: "FA-DEP",
      title_ar: "إهلاك شهري تجريبي لمعدات المعامل FA-001 (3,000 نشاط 104 + 1,200 نشاط 101)",
      title_en: "Monthly Simulated Depreciation — FA-001 Lab Equipment (550107 / 11019008)",
      gl_posting_executed: false,
      lines: [
        makeLine("550107", "3000.0000", "0.0000", {
          cost_center: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year: "AY2026-2027",
        }),
        makeLine("550107", "1200.0000", "0.0000", {
          cost_center: "01",
          activity_code: "101",
          contract_code: "CTR-000101",
          school_code: "SCH-000008",
          academic_year: "AY2026-2027",
        }),
        makeLine("11019008", "0.0000", "4200.0000"),
      ],
    },
  ];

  // 3. Aggregate Exact BigInt Ledger Balances -> Trial Balance, Income Statement, Balance Sheet
  type AccBucket = {
    account_code: string;
    account_name_ar: string;
    account_name_en: string;
    account_class: "asset" | "liability" | "equity" | "revenue" | "cogs" | "expense";
    is_temporary_clearing: boolean;
    openDr: bigint;
    openCr: bigint;
    perDr: bigint;
    perCr: bigint;
  };

  const accMap = new Map<string, AccBucket>();
  for (const v of vouchers) {
    let vDr = 0n;
    let vCr = 0n;
    for (const line of v.lines) {
      const dr = parseDecimalToBigInt(line.debit_base, MONEY_DECIMALS);
      const cr = parseDecimalToBigInt(line.credit_base, MONEY_DECIMALS);
      vDr += dr;
      vCr += cr;
      let bucket = accMap.get(line.account_code);
      if (!bucket) {
        const meta = lookupCoaMeta(line.account_code);
        bucket = {
          account_code: line.account_code,
          account_name_ar: meta.name_ar,
          account_name_en: meta.name_en,
          account_class: meta.account_class,
          is_temporary_clearing: meta.is_temporary_clearing,
          openDr: 0n,
          openCr: 0n,
          perDr: 0n,
          perCr: 0n,
        };
        accMap.set(line.account_code, bucket);
      }
      if (v.cycle_tag === "OPENING") {
        bucket.openDr += dr;
        bucket.openCr += cr;
      } else {
        bucket.perDr += dr;
        bucket.perCr += cr;
      }
    }
    if (vDr !== vCr) {
      throw new Error(`Unbalanced sandbox voucher ${v.voucher_no}: DR=${vDr} CR=${vCr}`);
    }
  }

  const trialBalanceRows: SandboxTrialBalanceRow[] = [];
  let tbTotalOpeningDr = 0n;
  let tbTotalOpeningCr = 0n;
  let tbTotalPeriodDr = 0n;
  let tbTotalPeriodCr = 0n;
  let tbTotalEndingDr = 0n;
  let tbTotalEndingCr = 0n;

  let totalRevenueBig = 0n;
  let totalCogsBig = 0n;
  let totalOpexBig = 0n;
  let b2bLabRevBig = 0n;
  let b2bLabCogsBig = 0n;
  let b2cRevBig = 0n;
  let b2cCogsBig = 0n;

  let totalAssetsBig = 0n;
  let totalLiabilitiesBig = 0n;
  let baseEquityBig = 0n;

  const sortedBuckets = Array.from(accMap.values()).sort((a, b) =>
    a.account_code.localeCompare(b.account_code)
  );

  for (const b of sortedBuckets) {
    const netEnd = b.openDr + b.perDr - (b.openCr + b.perCr);
    const endDr = netEnd > 0n ? netEnd : 0n;
    const endCr = netEnd < 0n ? -netEnd : 0n;

    tbTotalOpeningDr += b.openDr;
    tbTotalOpeningCr += b.openCr;
    tbTotalPeriodDr += b.perDr;
    tbTotalPeriodCr += b.perCr;
    tbTotalEndingDr += endDr;
    tbTotalEndingCr += endCr;

    trialBalanceRows.push({
      account_code: b.account_code,
      account_name_ar: b.account_name_ar,
      account_name_en: b.account_name_en,
      account_class: b.account_class,
      opening_debit: formatBigIntToDecimal(b.openDr, MONEY_DECIMALS),
      opening_credit: formatBigIntToDecimal(b.openCr, MONEY_DECIMALS),
      period_debit: formatBigIntToDecimal(b.perDr, MONEY_DECIMALS),
      period_credit: formatBigIntToDecimal(b.perCr, MONEY_DECIMALS),
      ending_debit: formatBigIntToDecimal(endDr, MONEY_DECIMALS),
      ending_credit: formatBigIntToDecimal(endCr, MONEY_DECIMALS),
      is_temporary_clearing: b.is_temporary_clearing,
    });

    if (b.account_class === "revenue") {
      const rev = -netEnd;
      totalRevenueBig += rev;
      if (b.account_code === "420201") b2bLabRevBig += rev;
      if (b.account_code === "4201") b2cRevBig += rev;
    } else if (b.account_class === "cogs") {
      totalCogsBig += netEnd;
      if (b.account_code === "51020201") b2bLabCogsBig += netEnd;
      if (b.account_code === "510201") b2cCogsBig += netEnd;
    } else if (b.account_class === "expense") {
      totalOpexBig += netEnd;
    } else if (b.account_class === "asset") {
      // Contra-asset 11019008 naturally has negative netEnd, reducing Net Assets accurately
      totalAssetsBig += netEnd;
    } else if (b.account_class === "liability") {
      totalLiabilitiesBig += -netEnd;
    } else if (b.account_class === "equity") {
      baseEquityBig += -netEnd;
    }
  }

  const grossProfitBig = totalRevenueBig - totalCogsBig;
  const netProfitBig = grossProfitBig - totalOpexBig;
  const totalEquityWithNetProfitBig = baseEquityBig + netProfitBig;
  const totalLiabilitiesAndEquityBig = totalLiabilitiesBig + totalEquityWithNetProfitBig;

  const balanceSheetBalanced = totalAssetsBig === totalLiabilitiesAndEquityBig;
  const trialBalanceBalanced =
    tbTotalOpeningDr === tbTotalOpeningCr &&
    tbTotalPeriodDr === tbTotalPeriodCr &&
    tbTotalEndingDr === tbTotalEndingCr;

  return {
    environment: "ISOLATED SIT/UAT — NON-POSTING (CFO AUTHORIZED WIDER OPERATIONAL TEST)" as const,
    periodLabel,
    invariants: {
      gl_posting_executed: false as const,
      base_coa_407_modified: false as const,
      budget_module_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED,
      budget_control_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED,
      budget_planning_mode: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE,
      proposed_0009_sql_executed: false as const,
      live_production_sit_uat_claimed: false as const,
    },
    controls: {
      twoStageApproval,
      fa001Lease,
      fa001DirectUse,
      inv010Issue,
      pay009Clearing,
      pay009MidMonthBlock,
      pay009MonthEnd100Pct,
      inv011Overhead,
      inv012FgTransfer,
      inv013B2bLabFg,
      inv013B2bLabMerch,
      inv013B2cFg,
      inv013B2cMerch,
      inv013B2bWrongAccountBlock,
      inv013B2cWrongAccountBlock,
    },
    vouchers,
    trialBalance: {
      balanced: trialBalanceBalanced,
      rows: trialBalanceRows,
      totals: {
        opening_debit: formatBigIntToDecimal(tbTotalOpeningDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(tbTotalOpeningCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(tbTotalPeriodDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(tbTotalPeriodCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(tbTotalEndingDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(tbTotalEndingCr, MONEY_DECIMALS),
      },
    },
    incomeStatement: {
      channels: {
        b2b_lab_solution: {
          revenue_account: "420201",
          cogs_account: "51020201",
          revenue_base: formatBigIntToDecimal(b2bLabRevBig, MONEY_DECIMALS),
          cogs_base: formatBigIntToDecimal(b2bLabCogsBig, MONEY_DECIMALS),
          gross_profit_base: formatBigIntToDecimal(b2bLabRevBig - b2bLabCogsBig, MONEY_DECIMALS),
        },
        b2c_individual_sales: {
          revenue_account: "4201",
          cogs_account: "510201",
          revenue_base: formatBigIntToDecimal(b2cRevBig, MONEY_DECIMALS),
          cogs_base: formatBigIntToDecimal(b2cCogsBig, MONEY_DECIMALS),
          gross_profit_base: formatBigIntToDecimal(b2cRevBig - b2cCogsBig, MONEY_DECIMALS),
        },
      },
      total_revenue_base: formatBigIntToDecimal(totalRevenueBig, MONEY_DECIMALS),
      total_cogs_base: formatBigIntToDecimal(totalCogsBig, MONEY_DECIMALS),
      gross_profit_base: formatBigIntToDecimal(grossProfitBig, MONEY_DECIMALS),
      total_operating_expenses_base: formatBigIntToDecimal(totalOpexBig, MONEY_DECIMALS),
      net_profit_base: formatBigIntToDecimal(netProfitBig, MONEY_DECIMALS),
      expense_lines: trialBalanceRows.filter((r) => r.account_class === "expense"),
    },
    balanceSheet: {
      balanced: balanceSheetBalanced,
      total_assets_base: formatBigIntToDecimal(totalAssetsBig, MONEY_DECIMALS),
      total_liabilities_base: formatBigIntToDecimal(totalLiabilitiesBig, MONEY_DECIMALS),
      base_equity_base: formatBigIntToDecimal(baseEquityBig, MONEY_DECIMALS),
      current_period_net_profit_analytical_base: formatBigIntToDecimal(netProfitBig, MONEY_DECIMALS),
      total_equity_base: formatBigIntToDecimal(totalEquityWithNetProfitBig, MONEY_DECIMALS),
      total_liabilities_and_equity_base: formatBigIntToDecimal(
        totalLiabilitiesAndEquityBig,
        MONEY_DECIMALS
      ),
      asset_lines: trialBalanceRows.filter((r) => r.account_class === "asset"),
      liability_lines: trialBalanceRows.filter((r) => r.account_class === "liability"),
      equity_lines: trialBalanceRows.filter((r) => r.account_class === "equity"),
    },
    cfoSitUatPolicyControls: evaluateSitUatTaxAndTreasuryControls(),
    pendingFinancialDecisionsBeforeLive: IFMS_PENDING_FINANCIAL_DECISIONS_BEFORE_LIVE,
  };
}

// =============================================================================
// ISOLATED SIT/UAT PRACTICAL TEST SUITE RUNNER (TC-01 THROUGH TC-06)
// (TC-07 CRYPTOGRAPHIC SHA-256 MANIFEST RECONCILIATION RUNS IN NODE / SCRIPT)
// STRICTLY NON-POSTING (GL POSTED = FALSE)
// =============================================================================
export interface SitUatPracticalTestCase {
  test_id: "TC-01" | "TC-02" | "TC-03" | "TC-04" | "TC-05" | "TC-06" | "TC-07";
  status: "PASS" | "FAIL";
  title_ar: string;
  title_en: string;
  governing_accounts: readonly string[];
  governing_codes: readonly string[];
  evidence_ar: string;
  evidence_en: string;
  gl_posting_executed: false;
}

export function evaluateSitUatTestCasesTc01ToTc06(): {
  order_ref: string;
  tax_rule_ref: string;
  invariants: {
    gl_posting_executed: false;
    base_coa_407_count: number;
    base_coa_407_unchanged: boolean;
    budget_module_enabled: boolean;
    budget_control_enabled: boolean;
    budget_planning_mode: string;
  };
  cases: SitUatPracticalTestCase[];
  all_passed: boolean;
} {
  const cycle = runIsolatedSitUatMonthCycle();
  const pol = cycle.cfoSitUatPolicyControls;
  const tax = pol.tax001;

  // Extra negative checks for TC-03, TC-04, TC-05, TC-06
  const parentBank120102 = checkCoaPostingEligibility("120102");
  const vehicle110104Coa = checkCoaPostingEligibility("110104");
  const vehicle110104Pilot = validatePilotAssetAssignment("110104");
  const faMissingDims = simulateFa001LabEquipmentEvent({
    assetDescription: "اختبار نقص أبعاد معمل نشاط 104",
    purpose: "SCHOOL_LAB_LEASE_CONTRACT",
    readyForUseConfirmed: true,
    amountBase: "180000.0000",
    simulatedUsefulLifeMonths: 60,
    costCenterCode: "01",
    activityCode: "104",
  });
  const faResaleTo110103Block = simulateFa001LabEquipmentEvent({
    assetDescription: "اختبار منع إدراج بند بيع داخل 110103",
    purpose: "RESALE_OUTSIDE_FIXED_ASSETS",
    readyForUseConfirmed: true,
    amountBase: "95000.0000",
    costCenterCode: "01",
    resaleInventoryAccount: "110103",
  });
  const inv011MaterialsPctBlock = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: "SIT-PRD-2026-12",
    timingTrigger: "MONTHLY_CLOSE",
    driverMode: "DIRECT_MATERIALS_FIXED_PERCENT",
    driverBasisLabel: "Materials % (Disabled)",
    driverQuantity: 0,
    simulatedOverheadRateBase: "0.0000",
    directMaterialsBase: "20000.0000",
    fixedPercentOfMaterials: 25,
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: true,
  });
  const inv011VarianceNoCfoBlock = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: "SIT-PRD-2026-12",
    timingTrigger: "MONTHLY_CLOSE",
    driverMode: "DIRECT_LABOR_HOURS_FIXED_RATE",
    driverBasisLabel: "Direct Labor Hours Only",
    driverQuantity: 240,
    simulatedOverheadRateBase: "25.0000",
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: false,
  });
  const pay009CfoEscalation = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: "2026-12",
    periodEndDate: "2026-12-31",
    originalTotalPayrollBase: "90000.0000",
    allocations: [{ costCenterCode: "01", activityCode: "104", amountBase: "30000.0000" }],
    cfoDeferralEscalation: {
      cfoUserId: "cfo.sit@pyramakerz",
      deferralReason: "تأجيل موثّق لحين استكمال اعتماد ساعات الفرق الميدانية",
      targetSettlementDate: "2027-01-05",
    },
  });

  const tc01Pass =
    pol.vatStandardReview.mode === "REVIEW_MODE" &&
    pol.vatStandardReview.exempt_contracts_excluded === true &&
    tax.tax001VatMixedLineBlock.valid === false &&
    tax.tax001VatMixedLineBlock.disposition === "BLOCKED_TAX001_MIXED_LINE_SEPARATION" &&
    tax.tax001InputVatIneligibleBlock.valid === false &&
    tax.tax001InputVatIneligibleBlock.disposition === "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE" &&
    tax.tax001InputVatFixedAsset110103.valid === true &&
    tax.tax001InputVatFixedAsset110103.target_vat_account === "12060701" &&
    tax.tax001InputVatFixedAsset110103.vat_amount_base === "25200.0000" &&
    tax.tax001InputVatFixedAsset110103.fixed_asset_vat_isolated === true &&
    tax.tax001InputVatFixedAsset110103.gl_posting_executed === false;

  const tc02Pass =
    pol.whtAutoBlock.allowed === false &&
    pol.whtAutoBlock.disposition === "BLOCKED_AUTO_WHT_PROHIBITED" &&
    pol.whtManualReviewPass.allowed === true &&
    tax.tax001WhtMixedLegalEscalation.valid === false &&
    tax.tax001WhtMixedLegalEscalation.disposition === "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED" &&
    tax.tax001WhtMixedLegalEscalation.requires_legal_review === true &&
    tax.tax001WhtMixedSeparatedPass.valid === true &&
    tax.tax001WhtMixedSeparatedPass.disposition === "SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING" &&
    tax.tax001WhtMixedSeparatedPass.target_wht_account === "220402" &&
    tax.tax001WhtMixedSeparatedPass.gl_posting_executed === false;

  const tc03Pass =
    pol.cashBankVerified === true &&
    !parentBank120102.eligible &&
    parentBank120102.status_code === "BLOCK_NON_POSTABLE" &&
    pol.fxAndBank002.foreign_bank_account === "12010202" &&
    pol.fxAndBank002.fx_primary_source === "CENTRAL_BANK_OF_EGYPT" &&
    pol.fxAndBank002.manual_fx_override_enabled === true &&
    pol.fxAndBank002.bank_002_charges_mode === "MANUAL_FOR_REVIEW" &&
    pol.fxAndBank002.auto_bank_charge_posting_blocked === true &&
    pol.fxAndBank002.gl_posting_executed === false;

  const tc04Pass =
    pol.labEquipmentStandard.useful_life_months === 60 &&
    cycle.controls.fa001Lease.valid === true &&
    cycle.controls.fa001Lease.acquisition_debit_account === "110103" &&
    cycle.controls.fa001Lease.accumulated_depreciation_account === "11019008" &&
    cycle.controls.fa001Lease.depreciation_expense_account === "550107" &&
    cycle.controls.fa001Lease.simulated_monthly_depreciation_base === "3000.0000" &&
    cycle.controls.fa001DirectUse.simulated_monthly_depreciation_base === "1200.0000" &&
    faMissingDims.disposition === "BLOCKED_DIMENSION_VIOLATION" &&
    faResaleTo110103Block.disposition === "BLOCKED_CONTROL_VIOLATION" &&
    cycle.controls.inv013B2bLabFg.preview_debit === "51020201" &&
    cycle.controls.inv013B2cFg.preview_debit === "510201" &&
    cycle.controls.inv013B2bWrongAccountBlock.disposition === "BLOCKED_CHANNEL_COGS_MISMATCH" &&
    cycle.controls.inv013B2cWrongAccountBlock.disposition === "BLOCKED_CHANNEL_COGS_MISMATCH";

  const tc05Pass =
    pol.capexAndVehicles110104.status === "DEFERRED_FOR_PHYSICAL_INVENTORY" &&
    pol.capexAndVehicles110104.posting_closed === true &&
    pol.capexAndVehicles110104.additional_assets_posting_closed === true &&
    !vehicle110104Coa.eligible &&
    vehicle110104Coa.status_code === "BLOCK_NON_POSTABLE" &&
    vehicle110104Pilot.allowed === false &&
    vehicle110104Pilot.disposition === "BLOCKED_NON_POSTABLE_W02_W06" &&
    FINAL_APPROVED_COA_STATS.total === 407 &&
    IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED === false &&
    IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED === false &&
    IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE === "DISABLED";

  const tc06Pass =
    cycle.controls.pay009MidMonthBlock.disposition === "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR" &&
    pay009CfoEscalation.disposition === "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING" &&
    cycle.controls.pay009MonthEnd100Pct.disposition === "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED" &&
    inv011MaterialsPctBlock.disposition === "BLOCKED_DISALLOWED_DRIVER_BASIS" &&
    inv011VarianceNoCfoBlock.disposition === "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED" &&
    cycle.controls.inv011Overhead.valid === true &&
    tax.tax001MonthCloseUnreconciledBlock.close_allowed === false &&
    tax.tax001MonthCloseUnreconciledBlock.disposition === "BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE" &&
    tax.tax001MonthCloseTimingDocumented.close_allowed === true &&
    tax.tax001MonthCloseTimingDocumented.disposition ===
      "TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING" &&
    cycle.trialBalance.balanced === true &&
    cycle.trialBalance.totals.ending_debit === "1767200.0000" &&
    cycle.incomeStatement.net_profit_base === "12200.0000" &&
    cycle.balanceSheet.balanced === true &&
    cycle.balanceSheet.total_assets_base === "1555200.0000" &&
    cycle.invariants.gl_posting_executed === false;

  const cases: SitUatPracticalTestCase[] = [
    {
      test_id: "TC-01",
      status: tc01Pass ? "PASS" : "FAIL",
      title_ar: "قاعدة TAX-001 — ضريبة القيمة المضافة (الفصل الإلزامي + شروط 12060701 + عزل 110103)",
      title_en: "TAX-001 VAT — Line Separation, 3 Input-VAT Conditions & 110103 FA Isolation",
      governing_accounts: ["220401", "12060701", "110103"],
      governing_codes: [
        "TAX-001",
        "REVIEW_MODE",
        "BLOCKED_TAX001_MIXED_LINE_SEPARATION",
        "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE",
        "SIMULATED_TAX001_VAT_REVIEW_READY_NON_POSTING",
      ],
      evidence_ar:
        "وضع مراجعة مع استثناء المعفى؛ رفض دمج 14% ومعفى في سطر واحد؛ رفض 12060701 عند نقص الفاتورة الضريبية/السداد؛ عزل ضريبة معمل 110103 (25,200.0000 = 14% × 180,000) في سلة FIXED_ASSET_LAB_110103 مع GL=FALSE.",
      evidence_en:
        "REVIEW_MODE with exempt contracts excluded; mixed 14%/exempt line blocked; incomplete 12060701 blocked; 110103 lab VAT (25,200.0000) isolated in FIXED_ASSET_LAB_110103 with GL=FALSE.",
      gl_posting_executed: false,
    },
    {
      test_id: "TC-02",
      status: tc02Pass ? "PASS" : "FAIL",
      title_ar: "قاعدة TAX-001 — الخصم والتحصيل (يدوي للمراجعة + العقود المختلطة والتصعيد القانوني)",
      title_en: "TAX-001 WHT — Manual Review Only & Mixed-Contract Split / Legal Escalation",
      governing_accounts: ["220402", "12060702"],
      governing_codes: [
        "TAX-001",
        "BLOCKED_AUTO_WHT_PROHIBITED",
        "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED",
        "SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING",
      ],
      evidence_ar:
        "منع الاستقطاع الآلي غير المراجع على الموردين؛ تصعيد العقد المختلط غير القابل للفصل للمراجعة القانونية (requires_legal_review=true)؛ قبول العقد المفصول يدوياً (120,000 توريد + 30,000 تركيب) على 220402 مع GL=FALSE.",
      evidence_en:
        "Unreviewed auto-WHT blocked; inseparable mixed contract escalated to Legal Review; separated mixed contract (120k supply + 30k install) passed manual review on 220402 with GL=FALSE.",
      gl_posting_executed: false,
    },
    {
      test_id: "TC-03",
      status: tc03Pass ? "PASS" : "FAIL",
      title_ar: "الحسابات البنكية والخزائن وسعر الصرف (CBE + يدوي) وعمولات البنك (BANK-002)",
      title_en: "Active Banks & Treasuries, CBE FX + Manual Override & BANK-002 Charges",
      governing_accounts: ["12010201", "12010202", "12010101", "12010102", "120102 (BLOCKED)"],
      governing_codes: [
        "BANK-002",
        "CENTRAL_BANK_OF_EGYPT",
        "MANUAL_FOR_REVIEW",
        "W-02",
        "W-06",
      ],
      evidence_ar:
        "تأكيد فاعلية وقابلية الترحيل للبنوك المحلية/الأجنبية وخزينتي القاهرة والإسكندرية مع استمرار حظر الأب 120102؛ تفعيل مرجع البنك المركزي مع الإدخال اليدوي؛ إبقاء BANK-002 يدوية للمراجعة ومنع القيد الآلي (GL=FALSE).",
      evidence_en:
        "Verified active/postable 12010201, 12010202, 12010101, 12010102 while parent 120102 stays blocked; CBE FX + manual override active; BANK-002 manual-for-review with auto-posting blocked.",
      gl_posting_executed: false,
    },
    {
      test_id: "TC-04",
      status: tc04Pass ? "PASS" : "FAIL",
      title_ar: "الأصول الثابتة FA-001 (إهلاك 110103 على 60 شهراً + أبعاد 101/104 + فصل البيع B2B/B2C)",
      title_en: "FA-001 Lab Equipment 60-Month Depreciation (110103) & B2B/B2C Resale Separation",
      governing_accounts: ["110103", "11019008", "550107", "120405", "120404", "51020201", "510201"],
      governing_codes: [
        "FA-001",
        "CFO-FA-001-2026-12-29",
        "BLOCKED_DIMENSION_VIOLATION",
        "BLOCKED_CHANNEL_COGS_MISMATCH",
      ],
      evidence_ar:
        "تثبيت 60 شهراً (180,000 ← 3,000/شهر نشاط 104 + 72,000 ← 1,200/شهر نشاط 101 = 4,200/شهر على 550107 / 11019008)؛ رفض نقص الأبعاد؛ منع إدراج البيع في 110103 وفصل تكلفة B2B (51020201) عن B2C (510201) عند POD فقط.",
      evidence_en:
        "60-month life locked (3,000 + 1,200 = 4,200/mo on 550107/11019008); missing Contract/School/AY blocked; resale blocked from 110103; B2B 51020201 vs B2C 510201 mismatch blocked.",
      gl_posting_executed: false,
    },
    {
      test_id: "TC-05",
      status: tc05Pass ? "PASS" : "FAIL",
      title_ar: "إغلاق 110104 والأصول الإضافية + ثوابت الـ 407 حسابات والموازنة المعطّلة",
      title_en: "110104 & Additional Assets Closure + 407 COA & Disabled Budget Invariants",
      governing_accounts: ["110104 (CLOSED/HOLD)"],
      governing_codes: [
        "DEFERRED_FOR_PHYSICAL_INVENTORY",
        "W-02",
        "W-06",
        "BUDGET_MODULE_ENABLED=FALSE",
        "BUDGET_CONTROL_ENABLED=FALSE",
      ],
      evidence_ar:
        "تأكيد إغلاق الترحيل على 110104 (posting_allowed=false + رفض validatePilotAssetAssignment) وبقاء الأصول الإضافية بقائمة الحصر؛ شجرة الـ 407 حسابات دون أي تعديل؛ الموازنة معطّلة بالكامل (FALSE/DISABLED) وGL=FALSE.",
      evidence_en:
        "Confirmed 110104 closed/non-postable and additional assets held for inventory; 407 base COA untouched; Budget Module/Control OFF/DISABLED; GL=FALSE.",
      gl_posting_executed: false,
    },
    {
      test_id: "TC-06",
      status: tc06Pass ? "PASS" : "FAIL",
      title_ar: "بوابة إقفال الشهر الموحّدة (PAY-009 + INV-011 + مطابقة TAX-001 + توازن القوائم التجريبية)",
      title_en: "Composite Month-Close Gate (PAY-009 + INV-011 + TAX-001 Recon + Balanced Statements)",
      governing_accounts: ["120403", "OH_CLEARING_PENDING", "220401", "12060701", "220402", "12060702"],
      governing_codes: [
        "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR",
        "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING",
        "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED",
        "BLOCKED_DISALLOWED_DRIVER_BASIS",
        "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED",
        "BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE",
        "TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING",
      ],
      evidence_ar:
        "منع الإقفال عند عمالة غير موزّعة ثم الفتح بتصعيد CFO أو توزيع 100%؛ حظر نسبة المواد في INV-011 وفرض مراجعة CFO للفروق؛ منع الإقفال عند فرق ضريبي غير موثّق (1,500) والفتح بتوثيق البند الزمني؛ ميزان مراجعة متوازن (1,767,200) وصافي ربح (+12,200) ومركز مالي متوازن (1,555,200) بـ GL=FALSE.",
      evidence_en:
        "PAY-009 close block/escalation/100% verified; INV-011 materials % blocked & CFO variance review enforced; TAX-001 close block (1,500 diff) & documented timing pass verified; TB (1,767,200), P&L (+12,200), BS (1,555,200) balanced with GL=FALSE.",
      gl_posting_executed: false,
    },
  ];

  return {
    order_ref: IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef,
    tax_rule_ref: IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef,
    invariants: {
      gl_posting_executed: false,
      base_coa_407_count: FINAL_APPROVED_COA_STATS.total,
      base_coa_407_unchanged: FINAL_APPROVED_COA_STATS.total === 407,
      budget_module_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED,
      budget_control_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED,
      budget_planning_mode: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE,
    },
    cases,
    all_passed: cases.every((c) => c.status === "PASS"),
  };
}
