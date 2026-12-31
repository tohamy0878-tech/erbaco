/**
 * IFMS COA CHANGE REQUEST ADDENDUM (v1.0 — 2026-12-28)
 * + PAY-009 / INV-010 / INV-012 NON-POSTING DESIGN & PROTOTYPE SIMULATORS
 * -----------------------------------------------------------------------------
 * Authoritative Decision Source:
 *   IFMS_ANTIGRAVITY_FINAL_DECISION_HANDOFF_v1.0.md (2026-12-28)
 *
 * Non-Negotiable Guardrails:
 *   1. Does NOT overwrite 01_COA_Master_Current.xlsx (407 accounts preserved unchanged).
 *   2. Strictly PROTOTYPE — NON-POSTING: zero live GL entries, zero external calls.
 *   3. Keeps W-02/W-06 non-postable accounts permanently blocked:
 *      110101, 110102, 110104, 110301, 120602, 311501, 311502, 510202.
 *   4. Keeps INV-011 (Overhead Pools/Drivers) & INV-013 (COGS Detail/Timing) &
 *      EXT-01..EXT-07 (OD-INV-03 External Inventory Boundary) GATED / HOLD.
 *   5. Keeps BUDGET_MODULE_ENABLED=FALSE, BUDGET_CONTROL_ENABLED=FALSE,
 *      BUDGET_PLANNING_MODE=DISABLED.
 */

import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import { FINAL_APPROVED_COA } from "@/lib/accounting/final-approved-coa";
import { validateIfmsActivityDimensions } from "@/lib/accounting/ifms-cost-dimensions";

export interface CoaChangeRequestAccount {
  code: string;
  parent_code: string;
  level: 3 | 4 | 5;
  domain: "Social Insurance" | "Fixed Asset" | "Accum. Depreciation";
  name_ar: string;
  name_en: string;
  normal_balance: "debit" | "credit";
  is_active: true;
  posting_allowed: true;
  paired_accounts: string[];
  scope_rule_ar: string;
  scope_rule_en: string;
  linked_gates: string[];
  status: "APPROVED_CHANGE_REQUEST_ADDENDUM";
}

export const IFMS_COA_CHANGE_REQUEST_METADATA = {
  addendumId: "COA-CR-2026-12-28-v1.0",
  approvalId: "IFMS-CDA-2026-12-28-v1.0",
  approvalType: "CONDITIONAL_DESIGN_APPROVAL_PROTOTYPE_NON_POSTING",
  decisionDate: "2026-12-28",
  sourceDocument: "IFMS_ANTIGRAVITY_FINAL_DECISION_HANDOFF_v1.0.md",
  baseCoaFile: "01_COA_Master_Current.xlsx (407 accounts preserved verbatim)",
  baseCoaSha256: "34ebf6bbe8f9ee8b44392de9bfdd7548b517d4c27357cb60f5d144a188864f73",
  executionMode: "PROTOTYPE — NON-POSTING (Conditional Design Approval Only)",
  liveCoaModified: false,
  proposed0009Executed: false,
  baselineFreezeAuthorized: false,
  doc06Authorized: false,
  sitUatAuthorized: false,
  remainingBlockersForFreeze: [
    "INV-011 Live Driver Policy & Final OH Clearing Account (Simulation Only Approved)",
    "INV-013 Live COGS Policy Sign-Off (Simulation Only Approved)",
    "EXT-01..EXT-07 External Inventory Quarantine & Open HOLD Gates",
  ] as const,
  inv011ApprovalStatus: "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B",
  inv013ApprovalStatus: "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B",
  fa001ClosureRef: "CFO-FA-001-2026-12-29",
  fa001ClosureStatus: "CFO_APPROVED_PROTOTYPE_NON_POSTING",
} as const;

export const IFMS_COA_CHANGE_REQUEST_ACCOUNTS: readonly CoaChangeRequestAccount[] = [
  {
    code: "5207",
    parent_code: "52",
    level: 3,
    domain: "Social Insurance",
    name_ar: "مزايا العاملين والتأمينات الاجتماعية – التشغيلية الأخرى",
    name_en: "Employee Benefits & Social Insurance – Other Operational",
    normal_balance: "debit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["220405"],
    scope_rule_ar:
      "حصة صاحب العمل للتأمينات الاجتماعية خارج الإدارة العامة (مراكز 01–04 التشغيلية والفنية غير المباشرة).",
    scope_rule_en:
      "Employer social insurance outside G&A (operational/technical indirect centers CC 01–04).",
    linked_gates: ["G-08", "GAP-06"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "5313",
    parent_code: "53",
    level: 3,
    domain: "Social Insurance",
    name_ar: "مزايا العاملين والتأمينات الاجتماعية – البيع والتسويق",
    name_en: "Employee Benefits & Social Insurance – Sales & Marketing",
    normal_balance: "debit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["220405"],
    scope_rule_ar: "حصة صاحب العمل للتأمينات الاجتماعية لمركز 05 المبيعات والتسويق.",
    scope_rule_en: "Employer social insurance strictly for Sales & Marketing (CC 05).",
    linked_gates: ["G-08", "GAP-06"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "110109",
    parent_code: "1101",
    level: 4,
    domain: "Fixed Asset",
    name_ar: "معدات المعامل والأجهزة العلمية",
    name_en: "Laboratory & Scientific Equipment",
    normal_balance: "debit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["550107", "11019008"],
    scope_rule_ar:
      "أصل ثابت تفصيلي يرتبط بمصروف الإهلاك 550107 ومجمع الإهلاك 11019008.",
    scope_rule_en:
      "Fixed asset detail account linked with depreciation expense 550107 and accumulated depreciation 11019008.",
    linked_gates: ["G-16", "GAP-05"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "11019002",
    parent_code: "110190",
    level: 5,
    domain: "Accum. Depreciation",
    name_ar: "مجمع إهلاك الآلات والمعدات",
    name_en: "Accumulated Depreciation – Machinery & Equipment",
    normal_balance: "credit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["110103", "550102"],
    scope_rule_ar: "مقابل الأصل 110103 ومصروف الإهلاك 550102.",
    scope_rule_en: "Paired with PPE 110103 and depreciation expense 550102.",
    linked_gates: ["G-16", "GAP-05"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "11019004",
    parent_code: "110190",
    level: 5,
    domain: "Accum. Depreciation",
    name_ar: "مجمع إهلاك الأثاث والتجهيزات",
    name_en: "Accumulated Depreciation – Furniture & Fixtures",
    normal_balance: "credit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["110105", "550104"],
    scope_rule_ar: "مقابل الأصل 110105 ومصروف الإهلاك 550104.",
    scope_rule_en: "Paired with PPE 110105 and depreciation expense 550104.",
    linked_gates: ["G-16", "GAP-05"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "11019005",
    parent_code: "110190",
    level: 5,
    domain: "Accum. Depreciation",
    name_ar: "مجمع إهلاك أجهزة الحاسب الآلي",
    name_en: "Accumulated Depreciation – Computer Equipment",
    normal_balance: "credit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["110106", "550105"],
    scope_rule_ar: "مقابل الأصل 110106 ومصروف الإهلاك 550105.",
    scope_rule_en: "Paired with PPE 110106 and depreciation expense 550105.",
    linked_gates: ["G-16", "GAP-05"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
  {
    code: "11019006",
    parent_code: "110190",
    level: 5,
    domain: "Accum. Depreciation",
    name_ar: "مجمع إهلاك المعدات والأجهزة المكتبية",
    name_en: "Accumulated Depreciation – Office Equipment",
    normal_balance: "credit",
    is_active: true,
    posting_allowed: true,
    paired_accounts: ["110107", "550104"],
    scope_rule_ar: "مقابل الأصل 110107 ومصروف الإهلاك 550104.",
    scope_rule_en: "Paired with PPE 110107 and depreciation expense 550104.",
    linked_gates: ["G-16", "GAP-05"],
    status: "APPROVED_CHANGE_REQUEST_ADDENDUM",
  },
];

export const IFMS_EXISTING_ACCOUNT_SCOPE_CONTROLS = [
  {
    code: "5403",
    parent_code: "54",
    name_ar: "مزايا العاملين والتأمينات الاجتماعية",
    name_en: "Employee Benefits & Social Insurance (G&A Only)",
    allowed_cost_centers: ["06", "07", "08", "09", "10"] as const,
    rule_ar:
      "قائم — محصور حصراً على الإدارة العامة G&A (مراكز التكلفة 06–10). مراكز 01–04 تستخدم 5207 ومركز 05 يستخدم 5313.",
    rule_en:
      "Existing — Strictly restricted to G&A Cost Centers (06–10). Centers 01–04 route to 5207; Center 05 routes to 5313.",
  },
  {
    code: "220405",
    parent_code: "2204",
    name_ar: "التأمينات الاجتماعية المستحقة",
    name_en: "Social Insurance Payable",
    requires_analytical_split: true,
    rule_ar:
      "قائم — إلزامية الفصل التحليلي في الدفتر المساعد بين حصة الموظف (Employee Withheld) وحصة الشركة (Employer Contribution) دون مقاصتهما.",
    rule_en:
      "Existing — Mandatory analytical subledger split between Employee withheld portion and Employer contribution portion; never netted.",
  },
] as const;

/**
 * Permanently protected non-postable accounts (W-02 / W-06) — MUST remain posting_allowed=False.
 */
export const IFMS_PROTECTED_NON_POSTABLE_CODES = [
  "110101",
  "110102",
  "110104",
  "110301",
  "120602",
  "311501",
  "311502",
  "510202",
] as const;

export const IFMS_GATED_INVENTORY_RULES = [
  {
    rule_id: "INV-011",
    title_ar: "تحميل التكاليف الصناعية غير المباشرة (ساعات العمل المباشرة فقط → 120403 / OH_CLEARING_PENDING)",
    title_en: "Manufacturing Overhead Allocation (Direct Labor Hours Only → DR 120403 / CR OH_CLEARING_PENDING)",
    status: "CONDITIONALLY APPROVED — SIMULATION ONLY (G-11 / LIVE POSTING HOLD)",
    note_ar:
      "خيار ب (محاكاة غير مرحّلة فقط ضمن IFMS-CDA-2026-12-28-v1.0): تثبيت ساعات العمل المباشرة كأساس تحميل وحيد إلى مدين 120403 (WIP) مقابل دائن OH_CLEARING_PENDING (HOLD) وإيقاف الاعتماد على نسبة المواد المباشرة؛ مع إحالة أي فرق (زيادة أو نقص تحميل) لمراجعة المدير المالي قبل إقفال الشهر ومنع أي ترحيل حي.",
    note_en:
      "Option B (Simulation Only under IFMS-CDA-2026-12-28-v1.0): Direct Labor Hours locked as the sole allocation basis to DR 120403 WIP / CR OH_CLEARING_PENDING (HOLD); Direct Materials % disabled; any over/under-absorbed variance routed to CFO review before month close; zero live GL posting.",
  },
  {
    rule_id: "INV-013",
    title_ar: "تكلفة المبيعات COGS (مدين 51* تفصيلي / دائن 120404 عند POD فقط)",
    title_en: "COGS Recognition (DR Postable 51* / CR 120404 on POD Delivery Only)",
    status: "CONDITIONALLY APPROVED — SIMULATION ONLY (G-13 / LIVE POSTING HOLD)",
    note_ar:
      "خيار ب (محاكاة غير مرحّلة فقط ضمن IFMS-CDA-2026-12-28-v1.0): دائن 120404 (أو حساب المخزون القابل للترحيل المطابق) مقابل مدين حساب تفصيلي نشط ضمن 51* حسب العقد/النشاط (مع حظر 510202)، وذلك عند تحقق البيع وتسليم البضاعة/الخدمة بموجب POD / محضر تسليم معتمد فقط (يُمنع عند الفاتورة المبدئية أو الدفعة المقدمة).",
    note_en:
      "Option B (Simulation Only under IFMS-CDA-2026-12-28-v1.0): CR 120404 (or matching postable 1204*) / DR postable 51* detail account per contract/activity (510202 remains blocked), triggered strictly upon POD / approved delivery note — never on proforma invoice or advance payment.",
  },
  {
    rule_id: "EXT-01..EXT-07",
    title_ar: "حدود النظام الخارجي للمخزون (OD-INV-03 عزل وتحقق فقط — بلا قيود)",
    title_en: "External Inventory Boundary (OD-INV-03 Staging & Quarantine ONLY — No Journals)",
    status: "HOLD / GATED — STAGING & QUARANTINE ONLY (G-10..G-15)",
    note_ar: "النظام الخارجي يرسل حركات وكميات وقيم فقط ولا يرسل قيوداً محاسبية؛ لا اتصال خارجي حي أو ترحيل مباشر.",
    note_en: "External module sends movements, quantities, and valuation amounts ONLY — never journals; no live integration.",
  },
] as const;

// =============================================================================
// 1. SOCIAL INSURANCE ROUTING & 5403 / 220405 SCOPE VALIDATOR (PROTOTYPE)
// =============================================================================
export function validateEmployerSocialInsuranceRouting(input: {
  costCenterCode: string;
  expenseAccountCode: string;
  employeePortionBase: string;
  employerPortionBase: string;
  isSubledgerSplitRecorded: boolean;
}): {
  valid: boolean;
  recommendedAccount: "5207" | "5313" | "5403" | null;
  totalLiability220405: string;
  errors_ar: string[];
  errors_en: string[];
} {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];
  const cc = input.costCenterCode.trim().padStart(2, "0");
  const acc = input.expenseAccountCode.trim();

  let recommendedAccount: "5207" | "5313" | "5403" | null = null;
  if (["01", "02", "03", "04"].includes(cc)) recommendedAccount = "5207";
  else if (cc === "05") recommendedAccount = "5313";
  else if (["06", "07", "08", "09", "10"].includes(cc)) recommendedAccount = "5403";
  else {
    errors_ar.push(`مركز التكلفة (${input.costCenterCode}) خارج المراكز الـ 10 المعتمدة (01–10).`);
    errors_en.push(`Cost Center (${input.costCenterCode}) is outside approved centers 01–10.`);
  }

  if (acc === "5403" && !["06", "07", "08", "09", "10"].includes(cc)) {
    errors_ar.push(
      `مخالفة قيد النطاق على 5403: حساب 5403 محصور حصراً على مراكز الإدارة العامة G&A (06–10). المركز ${cc} يجب توجيهه إلى ${recommendedAccount ?? "الحساب المعتمد"}.`
    );
    errors_en.push(
      `5403 Scope Violation: Account 5403 is strictly restricted to G&A centers (06–10). Center ${cc} must route to ${recommendedAccount ?? "the approved account"}.`
    );
  } else if (recommendedAccount && acc !== recommendedAccount) {
    errors_ar.push(
      `عدم تطابق توجيه التأمينات: للمركز ${cc} الحساب المعتمد في COA-CR-v1.0 هو ${recommendedAccount} وليس ${acc}.`
    );
    errors_en.push(
      `Employer SI routing mismatch: Center ${cc} requires ${recommendedAccount} per COA-CR-v1.0, not ${acc}.`
    );
  }

  if (!input.isSubledgerSplitRecorded) {
    errors_ar.push(
      "مخالفة ضابط 220405: يلزم الفصل التحليلي الصريح بين حصة الموظف وحصة صاحب العمل في الدفتر المساعد وعدم مقاصتهما."
    );
    errors_en.push(
      "220405 Control Violation: Analytical subledger split between Employee and Employer portions is mandatory."
    );
  }

  const empBig = parseDecimalToBigInt(input.employeePortionBase || "0", MONEY_DECIMALS);
  const erBig = parseDecimalToBigInt(input.employerPortionBase || "0", MONEY_DECIMALS);
  if (empBig < 0n || erBig < 0n) {
    errors_ar.push("مبالغ حصة الموظف وحصة صاحب العمل يجب أن تكون غير سالبة.");
    errors_en.push("Employee and Employer portions must be non-negative.");
  }

  return {
    valid: errors_ar.length === 0,
    recommendedAccount,
    totalLiability220405: formatBigIntToDecimal(empBig + erBig, MONEY_DECIMALS),
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 2. PAY-009: LABOR CLEARING TO 120403 WIP (PROTOTYPE — NON-POSTING)
// =============================================================================
export interface Pay009CfoEscalationInput {
  cfoUserId: string;
  deferralReason: string;
  expectedSettlementDate: string; // YYYY-MM-DD >= periodEndDate
}

export interface Pay009SimulationInput {
  worksheetNumber: string;
  productionOrderCode: string;
  preparerUserId: string;
  approverUserId: string;
  preparerRole?: "ACCOUNTANT" | "CFO";
  approverRole?: "ACCOUNTANT" | "CFO";
  originalTotalLaborBase: string;
  distributedDirectLaborBase: string;
  undistributedLaborBase: string;
  approvedActualHours: number;
  initialPayrollAlreadyRecognized: boolean;
  sourceExpenseAccount: "5201" | "5401";
  periodEndDate?: string;
  cfoDeferralEscalation?: Pay009CfoEscalationInput | null;
}

export interface Pay009UndistributedClearingAlert {
  clearing_bucket: "LABOR_UNDISTRIBUTED_PENDING";
  amount_base: string;
  requires_cfo_pre_close_alert: true;
  alert_ar: string;
  alert_en: string;
}

export interface Pay009MonthCloseGateSummary {
  auto_close_blocked: boolean;
  status:
    | "READY_FOR_MONTH_CLOSE"
    | "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR"
    | "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING";
  cfo_escalation_applied: boolean;
  escalation_record: {
    cfo_user_id: string;
    deferral_reason: string;
    expected_settlement_date: string;
    pending_amount_base: string;
  } | null;
  message_ar: string;
  message_en: string;
}

export interface Pay009SimulationResult {
  valid: boolean;
  disposition: "SIMULATED_NON_POSTING" | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  reconciliation_balanced: boolean;
  sod_08_passed: boolean;
  two_stage_approval_passed: boolean;
  double_expense_prevented: boolean;
  simulated_preview_entry: {
    debit_account: "120403";
    credit_mechanism: string;
    amount_base: string;
    net_company_salary_expense_delta: "0.0000";
  } | null;
  undistributed_clearing_item: Pay009UndistributedClearingAlert | null;
  month_close_gate: Pay009MonthCloseGateSummary;
  errors_ar: string[];
  errors_en: string[];
}

export function simulatePay009LaborClearing(
  input: Pay009SimulationInput
): Pay009SimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const orig = parseDecimalToBigInt(input.originalTotalLaborBase || "0", MONEY_DECIMALS);
  const dist = parseDecimalToBigInt(input.distributedDirectLaborBase || "0", MONEY_DECIMALS);
  const undist = parseDecimalToBigInt(input.undistributedLaborBase || "0", MONEY_DECIMALS);

  const reconciliation_balanced = orig > 0n && orig === dist + undist && dist > 0n && undist >= 0n;
  if (!reconciliation_balanced) {
    errors_ar.push(
      `فشل مطابقة PAY-009 / LAB-05: يجب أن يتحقق (إجمالي تكلفة العمالة الأصلية = الموزع + غير الموزع) بقيمة موزعة موجبة.`
    );
    errors_en.push(
      `PAY-009 / LAB-05 Reconciliation Failed: Original Total Labor (${input.originalTotalLaborBase}) must equal Distributed (${input.distributedDirectLaborBase}) + Undistributed (${input.undistributedLaborBase}) with positive distributed labor.`
    );
  }

  const prep = input.preparerUserId.trim().toLowerCase();
  const appr = input.approverUserId.trim().toLowerCase();
  const sod_08_passed = Boolean(prep && appr && prep !== appr);
  if (!sod_08_passed) {
    errors_ar.push(
      "مخالفة فصل المهام SOD-08: مُعدّ توزيع تكلفة الرواتب لا يجوز أن يكون هو نفسه المعتمد النهائي للتوزيع."
    );
    errors_en.push(
      "SOD-08 Violation: Payroll cost allocation preparer must differ from the final approver."
    );
  }

  let two_stage_approval_passed = sod_08_passed;
  if (input.preparerRole && input.preparerRole !== "ACCOUNTANT") {
    two_stage_approval_passed = false;
    errors_ar.push("دورة الاعتماد الثنائية: يلزم أن يكون مُعدّ مسودة التوزيع بدرجة محاسب (ACCOUNTANT).");
    errors_en.push("Two-Stage Approval: Preparer role must be ACCOUNTANT.");
  }
  if (input.approverRole && input.approverRole !== "CFO") {
    two_stage_approval_passed = false;
    errors_ar.push("دورة الاعتماد الثنائية: يلزم أن يراجع ويعتمد التوزيع المدير المالي (CFO).");
    errors_en.push("Two-Stage Approval: Final reviewer/approver role must be CFO.");
  }

  if (!input.productionOrderCode.trim()) {
    errors_ar.push("يلزم ربط ساعات العمالة المباشرة بأمر إنتاج معتمد قبل التحميل على 120403.");
    errors_en.push("Approved Production Order linkage is mandatory before clearing direct labor to 120403.");
  }

  if (input.approvedActualHours <= 0) {
    errors_ar.push("ساعات العمل الفعلية المعتمدة يجب أن تكون أكبر من صفر (لا تُقبل النسب التقديرية).");
    errors_en.push("Approved actual hours must be strictly greater than zero (no budget estimates).");
  }

  if (!input.initialPayrollAlreadyRecognized) {
    errors_ar.push(
      `مخالفة تسلسل Decision 92 / LAB-04: يجب إثبات الرواتب أولاً على (${input.sourceExpenseAccount}) قبل تشغيل قيد إعادة التصنيف/المقاصة لتجنب ازدواج أو تشويه المصروف.`
    );
    errors_en.push(
      `Decision 92 / LAB-04 Sequence Violation: Payroll must first be recognized in (${input.sourceExpenseAccount}) before Labor Clearing reclassifies eligible cost to 120403.`
    );
  }

  const undistStr = formatBigIntToDecimal(undist, MONEY_DECIMALS);
  const periodEnd = (input.periodEndDate ?? "2026-12-31").trim();

  // Automatic Month-Close Gate on LABOR_UNDISTRIBUTED_PENDING > 0
  let month_close_gate: Pay009MonthCloseGateSummary;
  if (undist === 0n) {
    month_close_gate = {
      auto_close_blocked: false,
      status: "READY_FOR_MONTH_CLOSE",
      cfo_escalation_applied: false,
      escalation_record: null,
      message_ar: "رصيد LABOR_UNDISTRIBUTED_PENDING = 0.0000 — شرط إقفال الشهر مستوفى (بدون ترحيل حي).",
      message_en: "LABOR_UNDISTRIBUTED_PENDING = 0.0000 — month-close gate satisfied (non-posting).",
    };
  } else {
    const esc = input.cfoDeferralEscalation;
    const cfoId = esc?.cfoUserId?.trim() ?? "";
    const reason = esc?.deferralReason?.trim() ?? "";
    const expDate = esc?.expectedSettlementDate?.trim() ?? "";
    const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(expDate) && expDate >= periodEnd;
    if (esc && cfoId && reason.length >= 5 && dateValid) {
      month_close_gate = {
        auto_close_blocked: false,
        status: "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING",
        cfo_escalation_applied: true,
        escalation_record: {
          cfo_user_id: cfoId,
          deferral_reason: reason,
          expected_settlement_date: expDate,
          pending_amount_base: undistStr,
        },
        message_ar: `استثناء إقفال موثّق بتصعيد المدير المالي (${cfoId}): رصيد LABOR_UNDISTRIBUTED_PENDING = ${undistStr} | سبب التأجيل: «${reason}» | تاريخ التسوية المتوقع: ${expDate} (غير مرحّل).`,
        message_en: `Documented CFO Escalation Exception (${cfoId}): LABOR_UNDISTRIBUTED_PENDING = ${undistStr} | Deferral Reason: "${reason}" | Expected Settlement: ${expDate} (non-posting).`,
      };
    } else {
      month_close_gate = {
        auto_close_blocked: true,
        status: "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR",
        cfo_escalation_applied: false,
        escalation_record: null,
        message_ar: `منع إقفال الشهر تلقائياً (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR): رصيد LABOR_UNDISTRIBUTED_PENDING = ${undistStr} أكبر من 0؛ لا يُسمح بالإقفال إلا بتصفير الرصيد أو تصعيد صريح وموثّق من المدير المالي (سبب التأجيل + تاريخ التسوية المتوقع).`,
        message_en: `BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR: LABOR_UNDISTRIBUTED_PENDING = ${undistStr} > 0; month close blocked automatically unless settled to 0 or explicitly escalated by CFO (deferral reason + expected settlement date).`,
      };
    }
  }

  const undistributed_clearing_item: Pay009UndistributedClearingAlert | null =
    undist > 0n
      ? {
          clearing_bucket: "LABOR_UNDISTRIBUTED_PENDING",
          amount_base: undistStr,
          requires_cfo_pre_close_alert: true,
          alert_ar: month_close_gate.message_ar,
          alert_en: month_close_gate.message_en,
        }
      : null;

  const valid = errors_ar.length === 0;
  return {
    valid,
    disposition: valid ? "SIMULATED_NON_POSTING" : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    reconciliation_balanced,
    sod_08_passed,
    two_stage_approval_passed,
    double_expense_prevented: valid,
    simulated_preview_entry: valid
      ? {
          debit_account: "120403",
          credit_mechanism: `Labor Clearing Reclassification (offsets ${input.sourceExpenseAccount} without double expense)`,
          amount_base: formatBigIntToDecimal(dist, MONEY_DECIMALS),
          net_company_salary_expense_delta: "0.0000",
        }
      : null,
    undistributed_clearing_item,
    month_close_gate,
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 3. INV-010 (Material Issue → 120403) & INV-012 (FG Transfer 120404 / 120403)
//    STRICTLY PROTOTYPE — NON-POSTING SIMULATORS
// =============================================================================
export type AllowedMaterialSourceAccount = "120401" | "120402" | "120407";

export function simulateInv010MaterialIssueToWip(input: {
  externalEventId: string;
  productionOrderApproved: boolean;
  productionOrderCode: string;
  sourceInventoryAccount: string;
  valuationAmountBase: string;
  eventStagedWithoutDuplicate: boolean;
}): {
  valid: boolean;
  disposition: "SIMULATED_NON_POSTING" | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  preview_debit: "120403" | null;
  preview_credit: AllowedMaterialSourceAccount | null;
  amount_base: string;
  errors_ar: string[];
  errors_en: string[];
} {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const allowedSources: readonly string[] = ["120401", "120402", "120407"];
  if (!allowedSources.includes(input.sourceInventoryAccount.trim())) {
    errors_ar.push(
      `حساب مصدر المواد (${input.sourceInventoryAccount}) غير مسموح لقاعدة INV-010؛ المسموح فقط حسب فئة الصنف: 120401 أو 120402 أو 120407.`
    );
    errors_en.push(
      `INV-010 Source Violation: Material issue source (${input.sourceInventoryAccount}) must be one of 120401, 120402, or 120407.`
    );
  }
  if (!input.productionOrderApproved || !input.productionOrderCode.trim()) {
    errors_ar.push("INV-010 مشروط بوجود أمر إنتاج داخلي معتمد في IFMS.");
    errors_en.push("INV-010 requires an approved IFMS Production Order.");
  }
  if (!input.eventStagedWithoutDuplicate || !input.externalEventId.trim()) {
    errors_ar.push("يلزم استقبال حدث EXT-01 فريد ومفحوص ضد التكرار (Idempotency) من نظام المخزون الخارجي.");
    errors_en.push("Requires a unique, deduplicated EXT-01 event staged from the External Inventory boundary.");
  }
  const amt = parseDecimalToBigInt(input.valuationAmountBase || "0", MONEY_DECIMALS);
  if (amt <= 0n) {
    errors_ar.push("قيمة صرف المواد يجب أن تكون أكبر من صفر.");
    errors_en.push("Material issue valuation amount must be strictly positive.");
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    disposition: valid ? "SIMULATED_NON_POSTING" : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    preview_debit: valid ? "120403" : null,
    preview_credit: valid
      ? (input.sourceInventoryAccount.trim() as AllowedMaterialSourceAccount)
      : null,
    amount_base: formatBigIntToDecimal(amt, MONEY_DECIMALS),
    errors_ar,
    errors_en,
  };
}

export function simulateInv012FinishedGoodsTransfer(input: {
  productionOrderApproved: boolean;
  productionOrderCode: string;
  ext04ReceiptConfirmed: boolean;
  ext04ReceiptId: string;
  completedQuantity: number;
  receivedQuantity: number;
  approvedCompletionCostBase: string;
}): {
  valid: boolean;
  disposition: "SIMULATED_NON_POSTING" | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  preview_debit: "120404" | null;
  preview_credit: "120403" | null;
  unit_cost_base: string | null;
  errors_ar: string[];
  errors_en: string[];
} {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  if (!input.productionOrderApproved || !input.productionOrderCode.trim()) {
    errors_ar.push("INV-012 مشروط بأمر إنتاج معتمد في IFMS.");
    errors_en.push("INV-012 requires an approved IFMS Production Order.");
  }
  if (!input.ext04ReceiptConfirmed || !input.ext04ReceiptId.trim()) {
    errors_ar.push(
      "مخالفة ضابط EXT-04 / INV-012: لا يجوز تحويل تكلفة WIP إلى 120404 الإنتاج التام قبل ورود تأكيد استلام المخزن الخارجي (EXT-04)."
    );
    errors_en.push(
      "EXT-04 / INV-012 Guard: Transfer from 120403 WIP to 120404 Finished Goods requires external warehouse receipt confirmation (EXT-04)."
    );
  }
  if (input.completedQuantity <= 0 || input.receivedQuantity <= 0) {
    errors_ar.push("الكمية المكتملة والمستلمة يجب أن تكون أكبر من صفر.");
    errors_en.push("Completed and received quantities must be strictly positive.");
  } else if (input.completedQuantity !== input.receivedQuantity) {
    errors_ar.push(
      `فشل مطابقة الكميات (EXT-04): الكمية المستلمة بالمخزن (${input.receivedQuantity}) لا تطابق الكمية المعتمدة بأمر الإنتاج (${input.completedQuantity}).`
    );
    errors_en.push(
      `EXT-04 Quantity Mismatch: Warehouse received qty (${input.receivedQuantity}) does not match approved production completion qty (${input.completedQuantity}).`
    );
  }
  const cost = parseDecimalToBigInt(input.approvedCompletionCostBase || "0", MONEY_DECIMALS);
  if (cost <= 0n) {
    errors_ar.push("التكلفة المعتمدة للإنتاج المكتمل يجب أن تكون أكبر من صفر.");
    errors_en.push("Approved production completion cost must be strictly positive.");
  }

  const valid = errors_ar.length === 0;
  let unitCostStr: string | null = null;
  if (valid && input.completedQuantity > 0) {
    const qtyBig = BigInt(Math.round(input.completedQuantity * 10000));
    const unitScaled = (cost * 10000n + qtyBig / 2n) / qtyBig;
    unitCostStr = formatBigIntToDecimal(unitScaled, MONEY_DECIMALS);
  }

  return {
    valid,
    disposition: valid ? "SIMULATED_NON_POSTING" : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    preview_debit: valid ? "120404" : null,
    preview_credit: valid ? "120403" : null,
    unit_cost_base: unitCostStr,
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 4. INV-011: MANUFACTURING OVERHEAD ALLOCATION (OPTION B — SIMULATION ONLY)
//    CONDITIONALLY APPROVED UNDER IFMS-CDA-2026-12-28-v1.0 — NON-POSTING
// =============================================================================
export type Inv011TimingTrigger =
  | "MONTHLY_CLOSE"
  | "PRODUCTION_ORDER_CLOSE"
  | "AD_HOC_UNAPPROVED";

export type Inv011DriverMode =
  | "DIRECT_LABOR_HOURS_FIXED_RATE"
  | "DIRECT_MATERIALS_FIXED_PERCENT";

export interface Inv011SimulationInput {
  productionOrderApproved: boolean;
  productionOrderCode: string;
  timingTrigger: Inv011TimingTrigger;
  driverMode?: Inv011DriverMode;
  driverBasisLabel: string;
  driverQuantity: number;
  simulatedOverheadRateBase: string;
  directMaterialsBase?: string;
  fixedPercentOfMaterials?: number;
  actualPoolOverheadBase: string;
  cfoVarianceReviewAcknowledged: boolean;
}

export interface Inv011SimulationResult {
  valid: boolean;
  approval_mode: "CONDITIONALLY_APPROVED_SIMULATION_ONLY";
  driver_mode_applied: Inv011DriverMode;
  disposition:
    | "SIMULATED_NON_POSTING_PENDING_DRIVER_POLICY"
    | "BLOCKED_DISALLOWED_DRIVER_BASIS"
    | "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  preview_debit: "120403" | null;
  preview_credit: "OH_CLEARING_PENDING" | null;
  credit_clearing_hold_status: "HOLD_FINAL_SETTLEMENT";
  absorbed_overhead_base: string;
  actual_pool_overhead_base: string;
  variance_base: string;
  variance_direction: "BALANCED" | "UNDER_ABSORBED" | "OVER_ABSORBED";
  requires_cfo_variance_review: boolean;
  cfo_variance_alert_ar: string | null;
  cfo_variance_alert_en: string | null;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateInv011OverheadAllocation(
  input: Inv011SimulationInput
): Inv011SimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];
  const driverMode: Inv011DriverMode =
    input.driverMode ?? "DIRECT_LABOR_HOURS_FIXED_RATE";

  const actualBig = parseDecimalToBigInt(input.actualPoolOverheadBase || "0", MONEY_DECIMALS);

  // Sole approved pilot allocation basis: Direct Labor Hours ONLY (Direct Materials % disabled)
  if (driverMode === "DIRECT_MATERIALS_FIXED_PERCENT") {
    errors_ar.push(
      "مرفوض وفق سياسة INV-011 المعتمدة بالتجربة: تم تثبيت ساعات العمل المباشرة كأساس تحميل وحيد إلى 120403 مقابل OH_CLEARING_PENDING، وتم إيقاف الاعتماد التلقائي على نسبة المواد المباشرة."
    );
    errors_en.push(
      "INV-011 Driver Policy Violation: Direct Labor Hours is locked as the sole allocation basis to 120403 / OH_CLEARING_PENDING; Direct Materials % allocation is disabled."
    );
    return {
      valid: false,
      approval_mode: "CONDITIONALLY_APPROVED_SIMULATION_ONLY",
      driver_mode_applied: driverMode,
      disposition: "BLOCKED_DISALLOWED_DRIVER_BASIS",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      credit_clearing_hold_status: "HOLD_FINAL_SETTLEMENT",
      absorbed_overhead_base: "0.0000",
      actual_pool_overhead_base: formatBigIntToDecimal(actualBig > 0n ? actualBig : 0n, MONEY_DECIMALS),
      variance_base: formatBigIntToDecimal(actualBig > 0n ? actualBig : 0n, MONEY_DECIMALS),
      variance_direction: actualBig > 0n ? "UNDER_ABSORBED" : "BALANCED",
      requires_cfo_variance_review: actualBig !== 0n,
      cfo_variance_alert_ar: null,
      cfo_variance_alert_en: null,
      errors_ar,
      errors_en,
    };
  }

  if (!input.productionOrderApproved || !input.productionOrderCode.trim()) {
    errors_ar.push("INV-011 يتطلب أمر إنتاج داخلي معتمد في IFMS قبل محاكاة تحميل التكاليف الصناعية غير المباشرة.");
    errors_en.push("INV-011 requires an approved IFMS Production Order before simulating overhead absorption.");
  }

  if (
    input.timingTrigger !== "MONTHLY_CLOSE" &&
    input.timingTrigger !== "PRODUCTION_ORDER_CLOSE"
  ) {
    errors_ar.push(
      "مخالفة توقيت INV-011: يُسمح بمحاكاة تحميل التكاليف الصناعية غير المباشرة فقط شهرياً (MONTHLY_CLOSE) أو عند إغلاق أمر الإنتاج (PRODUCTION_ORDER_CLOSE)."
    );
    errors_en.push(
      "INV-011 Timing Violation: Overhead simulation is permitted ONLY on MONTHLY_CLOSE or PRODUCTION_ORDER_CLOSE."
    );
  }

  if (actualBig < 0n) {
    errors_ar.push("إجمالي المجمع الصناعي الفعلي يجب أن يكون غير سالب.");
    errors_en.push("Actual overhead pool amount must be non-negative.");
  }

  if (!input.driverBasisLabel.trim() || input.driverQuantity <= 0) {
    errors_ar.push("يلزم إدخال ساعات العمل المباشرة الفعلية (أكبر من صفر) كأساس التحميل الوحيد لـ INV-011.");
    errors_en.push("Direct Labor Hours (> 0) are required as the sole allocation basis for INV-011.");
  }
  const rateBig = parseDecimalToBigInt(input.simulatedOverheadRateBase || "0", MONEY_DECIMALS);
  if (rateBig <= 0n) {
    errors_ar.push("معدل التحميل لكل ساعة عمل مباشرة يجب أن يكون أكبر من صفر.");
    errors_en.push("Simulated overhead rate per direct labor hour must be strictly positive.");
  }
  const qtyScaled = BigInt(Math.round(Math.max(0, input.driverQuantity) * 10000));
  const absorbedBig = (rateBig * qtyScaled + 5000n) / 10000n;

  const varianceBig = actualBig - absorbedBig;
  const varianceStr = formatBigIntToDecimal(varianceBig, MONEY_DECIMALS);
  const requiresCfo = varianceBig !== 0n;
  const varianceDirection: "BALANCED" | "UNDER_ABSORBED" | "OVER_ABSORBED" =
    varianceBig === 0n ? "BALANCED" : varianceBig > 0n ? "UNDER_ABSORBED" : "OVER_ABSORBED";
  const varianceLabelAr =
    varianceDirection === "UNDER_ABSORBED"
      ? "نقص تحميل (UNDER_ABSORBED)"
      : varianceDirection === "OVER_ABSORBED"
        ? "زيادة تحميل (OVER_ABSORBED)"
        : "متوازن";

  const hasBaseErrors = errors_ar.length > 0;
  let blockedByCfoOnly = false;
  if (requiresCfo && !input.cfoVarianceReviewAcknowledged) {
    blockedByCfoOnly = !hasBaseErrors;
    errors_ar.push(
      `ضابط فروق INV-011 قبل إقفال الشهر: يوجد فرق ${varianceLabelAr} بقيمة (${varianceStr}) يخضع إلزامياً لمراجعة المدير المالي (CFO Review) ولا يُسوّى تلقائياً.`
    );
    errors_en.push(
      `INV-011 Pre-Close Variance Control: Overhead variance (${varianceStr} — ${varianceDirection}) requires mandatory CFO review prior to month close and cannot be auto-settled.`
    );
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    approval_mode: "CONDITIONALLY_APPROVED_SIMULATION_ONLY",
    driver_mode_applied: driverMode,
    disposition: valid
      ? "SIMULATED_NON_POSTING_PENDING_DRIVER_POLICY"
      : blockedByCfoOnly
        ? "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED"
        : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    preview_debit: valid ? "120403" : null,
    preview_credit: valid ? "OH_CLEARING_PENDING" : null,
    credit_clearing_hold_status: "HOLD_FINAL_SETTLEMENT",
    absorbed_overhead_base: formatBigIntToDecimal(absorbedBig, MONEY_DECIMALS),
    actual_pool_overhead_base: formatBigIntToDecimal(actualBig, MONEY_DECIMALS),
    variance_base: varianceStr,
    variance_direction: varianceDirection,
    requires_cfo_variance_review: requiresCfo,
    cfo_variance_alert_ar: requiresCfo
      ? `تنبيه فروق INV-011 للمدير المالي قبل إقفال الشهر: فرق ${varianceLabelAr} بقيمة (${varianceStr}) على أمر ${input.productionOrderCode} (أساس التحميل الوحيد: ساعات العمل المباشرة) محال لمراجعة المدير المالي دون تسوية آلية.`
      : null,
    cfo_variance_alert_en: requiresCfo
      ? `INV-011 Pre-Close CFO Variance Alert: Overhead variance (${varianceStr} — ${varianceDirection}) on ${input.productionOrderCode} (sole basis: Direct Labor Hours) routed for CFO review prior to month close with zero auto-settlement.`
      : null,
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 5. INV-013: COGS RECOGNITION ON CONFIRMED DELIVERY / POD (OPTION B — SIM ONLY)
//    CONDITIONALLY APPROVED UNDER IFMS-CDA-2026-12-28-v1.0 — NON-POSTING
// =============================================================================
export type Inv013RecognitionTrigger =
  | "DELIVERY_POD_CONFIRMED"
  | "PROFORMA_INVOICE"
  | "ADVANCE_PAYMENT";

export const IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS = [
  "120404", // Finished Goods (Primary)
  "120405", // Merchandise Inventory
  "120407", // Supplies & Consumables
  "120409", // Inventory Held by Third Parties
] as const;

export const IFMS_INV013_REFERENCE_COGS_MAPPINGS = [
  {
    contract_activity_type: "B2B_LAB_SOLUTION",
    label_ar: "عقود حلول المعامل (B2B)",
    label_en: "B2B Lab Solution Contracts",
    cogs_account: "51020201",
    default_inventory_credit: "120404",
  },
  {
    contract_activity_type: "B2C_GOODS_SALES",
    label_ar: "مبيعات البضائع والمنتجات للأفراد (B2C)",
    label_en: "B2C Goods & Kits Sales",
    cogs_account: "510201",
    default_inventory_credit: "120404",
  },
  {
    contract_activity_type: "FULL_SOLUTION_CONSUMABLES",
    label_ar: "مستهلكات عقود الحلول المتكاملة (نشاط 101)",
    label_en: "Full Solution Consumables (Activity 101)",
    cogs_account: "5101020103",
    default_inventory_credit: "120407",
  },
  {
    contract_activity_type: "STEAM_ATTACK_CONSUMABLES",
    label_ar: "مستهلكات عقود STEAM Attack (نشاط 102)",
    label_en: "STEAM Attack Consumables (Activity 102)",
    cogs_account: "5101020203",
    default_inventory_credit: "120407",
  },
  {
    contract_activity_type: "TECH_DAY_CONSUMABLES",
    label_ar: "مستهلكات فعاليات Tech Day (نشاط 103)",
    label_en: "Tech Day Consumables (Activity 103)",
    cogs_account: "5101020303",
    default_inventory_credit: "120407",
  },
] as const;

export interface Inv013SimulationInput {
  contractOrActivityType: string;
  recognitionTrigger: Inv013RecognitionTrigger;
  podOrDeliveryNoteRef: string;
  cogsDebitAccountCode: string;
  inventoryCreditAccountCode: string;
  deliveredQuantity: number;
  unitCostBase: string;
}

export interface Inv013SimulationResult {
  valid: boolean;
  approval_mode: "CONDITIONALLY_APPROVED_SIMULATION_ONLY";
  disposition:
    | "SIMULATED_NON_POSTING_POD_VERIFIED"
    | "BLOCKED_PREMATURE_TRIGGER"
    | "BLOCKED_CHANNEL_COGS_MISMATCH"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  preview_debit: string | null;
  preview_debit_name_ar: string | null;
  preview_credit: string | null;
  preview_credit_name_ar: string | null;
  total_cogs_base: string;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateInv013CogsRecognition(
  input: Inv013SimulationInput
): Inv013SimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];
  let prematureTrigger = false;

  // 1. Strict Recognition Timing Guard: ONLY upon POD / approved delivery note
  if (input.recognitionTrigger === "PROFORMA_INVOICE") {
    prematureTrigger = true;
    errors_ar.push(
      "مرفوض وفق INV-013: يُمنع إثبات تكلفة المبيعات (COGS) عند إصدار الفاتورة المبدئية (Proforma Invoice) قبل تسليم البضاعة/الخدمة فعلياً."
    );
    errors_en.push(
      "INV-013 Timing Violation: COGS recognition is prohibited on Proforma Invoice prior to actual delivery."
    );
  } else if (input.recognitionTrigger === "ADVANCE_PAYMENT") {
    prematureTrigger = true;
    errors_ar.push(
      "مرفوض وفق INV-013: يُمنع إثبات تكلفة المبيعات (COGS) عند استلام الدفعة المقدمة (Advance Payment)؛ الاعتراف مشروط بـ POD / محضر تسليم معتمد."
    );
    errors_en.push(
      "INV-013 Timing Violation: COGS recognition is prohibited on Advance Payment; requires confirmed POD / delivery note."
    );
  } else if (!input.podOrDeliveryNoteRef.trim()) {
    prematureTrigger = true;
    errors_ar.push("يلزم إدخال رقم مرجع POD / محضر التسليم المعتمد لإثبات تحقق البيع والتسليم الفعلي.");
    errors_en.push("Approved POD / Delivery Note reference number is mandatory to trigger COGS simulation.");
  }

  // 2. Strict COGS Debit Account Guard: Active & Postable 51* inside authoritative 407 COA (blocks 510202)
  const debitCode = input.cogsDebitAccountCode.trim();
  const debitAcc = FINAL_APPROVED_COA.find((a) => a.account_code === debitCode);
  if (!debitCode.startsWith("51")) {
    errors_ar.push(`حساب تكلفة المبيعات (${debitCode}) يجب أن يكون ضمن مجموعة 51 المعتمدة.`);
    errors_en.push(`COGS debit account (${debitCode}) must belong to approved Group 51.`);
  } else if (!debitAcc) {
    errors_ar.push(
      `الحساب (${debitCode}) غير موجود في 01_COA_Master_Current.xlsx (407 حسابات). يُمنع اختراع أكواد خارج الدليل.`
    );
    errors_en.push(`Account (${debitCode}) is not in authoritative 01_COA_Master_Current.xlsx (407 accounts).`);
  } else if (!debitAcc.is_active || !debitAcc.is_postable) {
    errors_ar.push(
      `محظور (W-02/W-06): الحساب ${debitAcc.account_code} (${debitAcc.name_ar}) غير قابل للترحيل؛ اختر حساباً تفصيلياً نشطاً ضمن 51* (مثل 51020201 لعقود المعامل أو 510201 لمبيعات الأفراد).`
    );
    errors_en.push(
      `BLOCKED (W-02/W-06): Account ${debitAcc.account_code} (${debitAcc.name_en}) has posting_allowed=False; choose an active postable 51* leaf (e.g., 51020201 or 510201).`
    );
  }

  // 2B. Strict Sales Channel Distinction Guard: B2B Lab Solution (51020201) vs B2C Individual Sales (510201)
  let channelMismatch = false;
  if (input.contractOrActivityType === "B2B_LAB_SOLUTION" && debitCode === "510201") {
    channelMismatch = true;
    errors_ar.push(
      "مخالفة فصل قنوات البيع (INV-013): عقود حلول المعامل (B2B) يجب تحميل تكلفتها على 51020201 (تكلفة عقود حلول المعامل) وليس على 510201 المخصص لمبيعات الأفراد B2C."
    );
    errors_en.push(
      "INV-013 Channel Mismatch: B2B Lab Solution contracts must debit 51020201 (Lab Solution Contracts Cost of Sales), not B2C account 510201."
    );
  } else if (input.contractOrActivityType === "B2C_GOODS_SALES" && debitCode === "51020201") {
    channelMismatch = true;
    errors_ar.push(
      "مخالفة فصل قنوات البيع (INV-013): مبيعات الأفراد (B2C) يجب تحميل تكلفتها على 510201 (تكلفة المبيعات للأفراد) وليس على 51020201 المخصص لعقود حلول المعامل B2B."
    );
    errors_en.push(
      "INV-013 Channel Mismatch: B2C individual sales must debit 510201 (B2C Cost of Sales), not B2B Lab Solution account 51020201."
    );
  }

  // 3. Strict Inventory Credit Account Guard: 120404 or matching sellable postable 1204*
  const creditCode = input.inventoryCreditAccountCode.trim();
  const creditAcc = FINAL_APPROVED_COA.find((a) => a.account_code === creditCode);
  const allowedCredits: readonly string[] = IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS;
  if (!allowedCredits.includes(creditCode) || !creditAcc?.is_active || !creditAcc?.is_postable) {
    errors_ar.push(
      `حساب المخزون الدائن (${creditCode}) غير مسموح لصرف COGS في INV-013؛ المسموح فقط حساب الإنتاج التام 120404 أو حساب البضاعة/المستهلكات المطابق (${IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS.join("، ")}).`
    );
    errors_en.push(
      `Inventory credit account (${creditCode}) is disallowed for INV-013 COGS release; permitted postable accounts: ${IFMS_INV013_ALLOWED_INVENTORY_CREDIT_ACCOUNTS.join(", ")}.`
    );
  }

  // 4. Quantity & Unit Cost
  const unitCostBig = parseDecimalToBigInt(input.unitCostBase || "0", MONEY_DECIMALS);
  if (input.deliveredQuantity <= 0 || unitCostBig <= 0n) {
    errors_ar.push("الكمية المسلّمة وتكلفة الوحدة يجب أن تكونا أكبر من صفر.");
    errors_en.push("Delivered quantity and unit cost must both be strictly positive.");
  }

  const qtyScaled = BigInt(Math.round(Math.max(0, input.deliveredQuantity) * 10000));
  const totalCogsBig = (unitCostBig * qtyScaled + 5000n) / 10000n;
  const valid = errors_ar.length === 0;

  return {
    valid,
    approval_mode: "CONDITIONALLY_APPROVED_SIMULATION_ONLY",
    disposition: valid
      ? "SIMULATED_NON_POSTING_POD_VERIFIED"
      : prematureTrigger
        ? "BLOCKED_PREMATURE_TRIGGER"
        : channelMismatch
          ? "BLOCKED_CHANNEL_COGS_MISMATCH"
          : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    preview_debit: valid ? debitCode : null,
    preview_debit_name_ar: valid ? (debitAcc?.name_ar ?? null) : null,
    preview_credit: valid ? creditCode : null,
    preview_credit_name_ar: valid ? (creditAcc?.name_ar ?? null) : null,
    total_cogs_base: formatBigIntToDecimal(totalCogsBig, MONEY_DECIMALS),
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 6. FA-001: CFO-APPROVED CLOSURE FOR READY-FOR-USE LAB & SCIENTIFIC EQUIPMENT
//    (110103 + 11019008 / 550107 + CONTRACT/SCHOOL/AY DIMENSIONS;
//     RESALE STRICTLY OUTSIDE FIXED ASSETS ON 120405/120404 -> COGS ON POD)
//    STRICTLY PROTOTYPE — NON-POSTING (GL POSTED = FALSE)
// =============================================================================
export type Fa001EquipmentPurpose =
  | "DIRECT_INTERNAL_USE"
  | "SCHOOL_LAB_LEASE_CONTRACT"
  | "RESALE_OUTSIDE_FIXED_ASSETS";

export interface Fa001SimulationInput {
  assetDescription: string;
  purpose: Fa001EquipmentPurpose;
  readyForUseConfirmed: boolean;
  amountBase: string;
  simulatedUsefulLifeMonths?: number;
  // Analytical Dimensions (mandatory for Activities 101, 102, 104)
  costCenterCode: string;
  activityCode?: string;
  contractCode?: string;
  schoolCode?: string;
  academicYearCode?: string;
  // Resale path fields (used when purpose === "RESALE_OUTSIDE_FIXED_ASSETS")
  resaleInventoryAccount?: "120405" | "120404" | string;
  resaleDeliveryPodConfirmed?: boolean;
  resalePodRef?: string;
  resaleCogsAccountCode?: string;
}

export interface Fa001SimulationResult {
  valid: boolean;
  cfo_closure_ref: "CFO-FA-001-2026-12-29";
  disposition:
    | "SIMULATED_FA001_CAPITALIZED_NON_POSTING"
    | "SIMULATED_RESALE_INVENTORY_PENDING_POD_NON_POSTING"
    | "SIMULATED_RESALE_COGS_ON_POD_NON_POSTING"
    | "BLOCKED_DIMENSION_VIOLATION"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  capitalized_to_fixed_assets: boolean;
  acquisition_debit_account: "110103" | "120405" | "120404" | null;
  accumulated_depreciation_account: "11019008" | null;
  depreciation_expense_account: "550107" | null;
  simulated_monthly_depreciation_base: string | null;
  resale_cogs_debit_account: string | null;
  resale_inventory_credit_account: "120405" | "120404" | null;
  amount_base: string;
  dimensions_applied: {
    cost_center: string;
    activity: string | null;
    contract: string | null;
    school: string | null;
    academic_year: string | null;
  };
  errors_ar: string[];
  errors_en: string[];
}

export function simulateFa001LabEquipmentEvent(
  input: Fa001SimulationInput
): Fa001SimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const amtBig = parseDecimalToBigInt(input.amountBase || "0", MONEY_DECIMALS);
  const amtStr = formatBigIntToDecimal(amtBig > 0n ? amtBig : 0n, MONEY_DECIMALS);
  if (amtBig <= 0n) {
    errors_ar.push("قيمة شراء معدات المعامل والأجهزة العلمية يجب أن تكون أكبر من صفر.");
    errors_en.push("Lab & scientific equipment acquisition amount must be strictly positive.");
  }

  const cc = input.costCenterCode.trim().padStart(2, "0");
  const act = input.activityCode?.trim() || null;
  const ctr = input.contractCode?.trim() || null;
  const sch = input.schoolCode?.trim() || null;
  const ay = input.academicYearCode?.trim() || null;

  // Validate analytical dimensions via authoritative F13 Rev7/Rev7.1 engine
  let dimensionViolation = false;
  if (input.purpose === "SCHOOL_LAB_LEASE_CONTRACT") {
    if (cc !== "01" || !act || !["101", "102", "104"].includes(act)) {
      dimensionViolation = true;
      errors_ar.push(
        "FA-001 (تأجير ضمن عقود المدارس/المعامل): يلزم ربط الأصل بمركز التشغيل 01 ونشاط عقد مدرسة معتمد (مثل 104 حلول المعامل أو 101 الحلول المتكاملة)."
      );
      errors_en.push(
        "FA-001 (School/Lab Lease): Requires CC 01 with an approved school-contract activity (e.g. 104 Lab Solution or 101 Full Solution)."
      );
    }
  }

  if (act) {
    const dimCheck = validateIfmsActivityDimensions({
      cost_center_code: cc,
      activity_code: act,
      contract_code: ctr ?? undefined,
      school_code: sch ?? undefined,
      academic_year_code: ay ?? undefined,
    });
    if (!dimCheck.valid) {
      dimensionViolation = true;
      errors_ar.push(...dimCheck.errors_ar);
      errors_en.push(...dimCheck.errors_en);
    }
    // Enforce mandatory Contract / School / Academic Year dimensions for school-contract activities (101, 102, 104)
    if (["101", "102", "104"].includes(act)) {
      if (!ctr || !/^CTR-\d{6}$/.test(ctr)) {
        dimensionViolation = true;
        errors_ar.push(
          `الأبعاد التحليلية الإلزامية للنشاط ${act}: يلزم إدخال كود العقد بصيغة معتمدة (مثل CTR-000104).`
        );
        errors_en.push(
          `Mandatory dimension for Activity ${act}: Valid Contract code (e.g. CTR-000104) is required.`
        );
      }
      if (!sch || !/^SCH-\d{6}$/.test(sch)) {
        dimensionViolation = true;
        errors_ar.push(
          `الأبعاد التحليلية الإلزامية للنشاط ${act}: يلزم إدخال كود المدرسة بصيغة معتمدة (مثل SCH-000015).`
        );
        errors_en.push(
          `Mandatory dimension for Activity ${act}: Valid School code (e.g. SCH-000015) is required.`
        );
      }
      if (!ay) {
        dimensionViolation = true;
        errors_ar.push(
          `الأبعاد التحليلية الإلزامية للنشاط ${act}: يلزم إدخال السنة الدراسية بصيغة معتمدة (مثل AY2026-2027).`
        );
        errors_en.push(
          `Mandatory dimension for Activity ${act}: Valid Academic Year (e.g. AY2026-2027) is required.`
        );
      }
    }
  }

  // PATH A: RESALE OUTSIDE FIXED ASSETS (120405 / 120404 -> COGS on Confirmed POD ONLY)
  if (input.purpose === "RESALE_OUTSIDE_FIXED_ASSETS") {
    const invAcc = (input.resaleInventoryAccount ?? "120405").trim();
    if (invAcc !== "120405" && invAcc !== "120404") {
      errors_ar.push(
        `FA-001 فصل بند البيع: يُمنع إدراج معدات البيع ضمن الأصول الثابتة (110103)؛ يجب إثباتها على مخزون البضائع بغرض البيع 120405 أو مخزون الإنتاج التام 120404 حسب الحالة.`
      );
      errors_en.push(
        `FA-001 Sale Separation: Resale equipment cannot be capitalized to 110103; hold strictly in 120405 (Merchandise) or 120404 (Finished Goods).`
      );
    }

    let cogsDebit: string | null = null;
    if (input.resaleDeliveryPodConfirmed) {
      const podRef = input.resalePodRef?.trim() ?? "";
      const cogsCode = (input.resaleCogsAccountCode ?? "51020201").trim();
      if (!podRef) {
        errors_ar.push("تحميل بند البيع على تكلفة المبيعات يتطلب مرجع POD / محضر تسليم معتمد.");
        errors_en.push("Charging resale cost to COGS requires an approved POD / Delivery Note reference.");
      }
      const cogsAcc = FINAL_APPROVED_COA.find((a) => a.account_code === cogsCode);
      if (!cogsCode.startsWith("51") || !cogsAcc?.is_active || !cogsAcc?.is_postable) {
        errors_ar.push(
          `حساب تكلفة المبيعات (${cogsCode}) يجب أن يكون حساباً تفصيلياً نشطاً وقابلاً للترحيل ضمن 51* (مثل 51020201 أو 510201؛ ويُحظر 510202).`
        );
        errors_en.push(
          `COGS account (${cogsCode}) must be an active postable 51* leaf in base 407 COA (e.g. 51020201 or 510201; 510202 is blocked).`
        );
      } else {
        cogsDebit = cogsCode;
      }
    }

    const valid = errors_ar.length === 0;
    const validInv = invAcc === "120405" || invAcc === "120404" ? invAcc : null;
    return {
      valid,
      cfo_closure_ref: "CFO-FA-001-2026-12-29",
      disposition: !valid
        ? dimensionViolation
          ? "BLOCKED_DIMENSION_VIOLATION"
          : "BLOCKED_CONTROL_VIOLATION"
        : input.resaleDeliveryPodConfirmed
          ? "SIMULATED_RESALE_COGS_ON_POD_NON_POSTING"
          : "SIMULATED_RESALE_INVENTORY_PENDING_POD_NON_POSTING",
      gl_posting_executed: false,
      capitalized_to_fixed_assets: false,
      acquisition_debit_account: valid ? validInv : null,
      accumulated_depreciation_account: null,
      depreciation_expense_account: null,
      simulated_monthly_depreciation_base: null,
      resale_cogs_debit_account: valid && input.resaleDeliveryPodConfirmed ? cogsDebit : null,
      resale_inventory_credit_account: valid && input.resaleDeliveryPodConfirmed ? validInv : null,
      amount_base: amtStr,
      dimensions_applied: {
        cost_center: cc,
        activity: act,
        contract: ctr,
        school: sch,
        academic_year: ay,
      },
      errors_ar,
      errors_en,
    };
  }

  // PATH B: FIXED ASSET CAPITALIZATION (FA-001: 110103 + Depreciation 11019008 / 550107)
  if (!input.readyForUseConfirmed) {
    errors_ar.push(
      "FA-001 يغطي معدات المعامل والأجهزة العلمية الجاهزة للاستخدام فقط؛ المعدات غير الجاهزة للاستخدام تبقى خارج 110103 لحين شهادة الجاهزية (G-50)."
    );
    errors_en.push(
      "FA-001 applies strictly to ready-for-use lab & scientific equipment; unready assets cannot enter 110103 prior to readiness certification (G-50)."
    );
  }

  // Verify authoritative 407 COA accounts 110103, 11019008, 550107 are active & postable
  for (const requiredCode of ["110103", "11019008", "550107"] as const) {
    const acc = FINAL_APPROVED_COA.find((a) => a.account_code === requiredCode);
    if (!acc?.is_active || !acc?.is_postable) {
      errors_ar.push(`الحساب المرجعي ${requiredCode} غير نشط أو غير قابل للترحيل في دليل الـ 407.`);
      errors_en.push(`Authoritative account ${requiredCode} is not active/postable in base 407 COA.`);
    }
  }

  const lifeMonths = input.simulatedUsefulLifeMonths ?? 60;
  let monthlyDepStr: string | null = null;
  if (lifeMonths > 0 && amtBig > 0n) {
    const lifeBig = BigInt(Math.round(lifeMonths));
    const depBig = (amtBig + lifeBig / 2n) / lifeBig;
    monthlyDepStr = formatBigIntToDecimal(depBig, MONEY_DECIMALS);
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    cfo_closure_ref: "CFO-FA-001-2026-12-29",
    disposition: valid
      ? "SIMULATED_FA001_CAPITALIZED_NON_POSTING"
      : dimensionViolation
        ? "BLOCKED_DIMENSION_VIOLATION"
        : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    capitalized_to_fixed_assets: valid,
    acquisition_debit_account: valid ? "110103" : null,
    accumulated_depreciation_account: valid ? "11019008" : null,
    depreciation_expense_account: valid ? "550107" : null,
    simulated_monthly_depreciation_base: valid ? monthlyDepStr : null,
    resale_cogs_debit_account: null,
    resale_inventory_credit_account: null,
    amount_base: amtStr,
    dimensions_applied: {
      cost_center: cc,
      activity: act,
      contract: ctr,
      school: sch,
      academic_year: ay,
    },
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 7. TAX-001: CONCISE TAX POSTING & PRE-CLOSE RECONCILIATION RULE
//    (VAT 220401 / 12060701, WHT 220402 / 12060702, MONTHLY RECONCILIATION)
//    STRICTLY ISOLATED SIT/UAT — NON-POSTING (GL POSTED = FALSE)
// =============================================================================
export type Tax001LineTaxCode =
  | "VAT_14_LAB_SUPPLY_LEASE"
  | "VAT_14_MAINTENANCE_SERVICE"
  | "VAT_EXEMPT_EDUCATION"
  | "";

export interface Tax001VatSimulationInput {
  direction: "OUTPUT_SALES_220401" | "INPUT_PURCHASE_12060701";
  lineTaxCode: Tax001LineTaxCode;
  containsMixedTaxableAndExempt: boolean;
  purchaseTaxBucket: "FIXED_ASSET_LAB_110103" | "FIXED_ASSET_LAB_110109" | "DAILY_OPERATIONS";
  netAmountBase: string;
  // Mandatory for Input VAT (12060701):
  hasCompliantTaxEInvoice: boolean;
  hasPaymentOrSettlementProof: boolean;
  linkedToTaxableActivity: boolean;
}

export interface Tax001VatSimulationResult {
  valid: boolean;
  rule_id: "TAX-001";
  disposition:
    | "SIMULATED_TAX001_VAT_REVIEW_READY_NON_POSTING"
    | "BLOCKED_TAX001_MIXED_LINE_SEPARATION"
    | "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  target_vat_account: "220401" | "12060701" | null;
  vat_amount_base: string;
  fixed_asset_vat_isolated: boolean;
  purchase_report_bucket: "FIXED_ASSET_LAB_110103" | "FIXED_ASSET_LAB_110109" | "DAILY_OPERATIONS";
  errors_ar: string[];
  errors_en: string[];
}

export function simulateTax001VatControl(
  input: Tax001VatSimulationInput
): Tax001VatSimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  let mixedLineViolation = false;
  let inputIneligible = false;

  if (input.containsMixedTaxableAndExempt || !input.lineTaxCode) {
    mixedLineViolation = true;
    errors_ar.push(
      "مخالفة TAX-001 (الفصل الإلزامي للبنود): يُمنع دمج بند خاضع لضريبة 14% مع بند معفى/مستثنى في سطر فاتورة واحد؛ يلزم كود ضريبي مستقل لكل سطر."
    );
    errors_en.push(
      "TAX-001 Line Separation Violation: Taxable (14%) and exempt/excluded items cannot share one invoice line; assign an independent tax code per line."
    );
  }

  const netBig = parseDecimalToBigInt(input.netAmountBase || "0", MONEY_DECIMALS);
  if (netBig <= 0n) {
    errors_ar.push("صافي قيمة البند يجب أن يكون أكبر من صفر.");
    errors_en.push("Net line amount must be strictly positive.");
  }

  const isExempt = input.lineTaxCode === "VAT_EXEMPT_EDUCATION";
  const vatBig = isExempt || netBig <= 0n ? 0n : (netBig * 14n + 50n) / 100n;

  if (input.direction === "INPUT_PURCHASE_12060701" && !isExempt) {
    if (!input.hasCompliantTaxEInvoice) {
      inputIneligible = true;
      errors_ar.push(
        "شرط TAX-001 لقبول 12060701: يلزم توفر فاتورة إلكترونية/ضريبية مستوفية باسم المنشأة ورقمها الضريبي."
      );
      errors_en.push(
        "TAX-001 Input VAT (12060701): Requires a compliant tax/e-invoice bearing entity name and tax registration ID."
      );
    }
    if (!input.hasPaymentOrSettlementProof) {
      inputIneligible = true;
      errors_ar.push("شرط TAX-001 لقبول 12060701: يلزم إثبات السداد أو التسوية.");
      errors_en.push("TAX-001 Input VAT (12060701): Requires proof of payment or settlement.");
    }
    if (!input.linkedToTaxableActivity) {
      inputIneligible = true;
      errors_ar.push("شرط TAX-001 لقبول 12060701: يلزم ارتباط الشراء بنشاط خاضع للضريبة.");
      errors_en.push("TAX-001 Input VAT (12060701): Purchase must be linked to a taxable activity.");
    }
  }

  const valid = errors_ar.length === 0;
  const targetAccount: "220401" | "12060701" | null =
    !valid || isExempt
      ? null
      : input.direction === "OUTPUT_SALES_220401"
        ? "220401"
        : "12060701";

  return {
    valid,
    rule_id: "TAX-001",
    disposition: valid
      ? "SIMULATED_TAX001_VAT_REVIEW_READY_NON_POSTING"
      : mixedLineViolation
        ? "BLOCKED_TAX001_MIXED_LINE_SEPARATION"
        : inputIneligible
          ? "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE"
          : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    target_vat_account: targetAccount,
    vat_amount_base: formatBigIntToDecimal(vatBig, MONEY_DECIMALS),
    fixed_asset_vat_isolated:
      input.purchaseTaxBucket === "FIXED_ASSET_LAB_110103" ||
      input.purchaseTaxBucket === "FIXED_ASSET_LAB_110109",
    purchase_report_bucket: input.purchaseTaxBucket,
    errors_ar,
    errors_en,
  };
}

export interface Tax001WhtSimulationInput {
  automaticDeductionRequested: boolean;
  manuallyReviewedBeforePosting: boolean;
  isMixedContract: boolean;
  componentsSeparatedByContractOrInvoice: boolean;
  supplyComponentBase: string;
  serviceInstallComponentBase: string;
}

export interface Tax001WhtSimulationResult {
  valid: boolean;
  rule_id: "TAX-001";
  disposition:
    | "SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING"
    | "BLOCKED_AUTO_WHT_PROHIBITED"
    | "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  requires_legal_review: boolean;
  target_wht_account: "220402" | null;
  supply_base: string;
  service_install_base: string;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateTax001WhtControl(
  input: Tax001WhtSimulationInput
): Tax001WhtSimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const supBig = parseDecimalToBigInt(input.supplyComponentBase || "0", MONEY_DECIMALS);
  const srvBig = parseDecimalToBigInt(input.serviceInstallComponentBase || "0", MONEY_DECIMALS);
  const supStr = formatBigIntToDecimal(supBig > 0n ? supBig : 0n, MONEY_DECIMALS);
  const srvStr = formatBigIntToDecimal(srvBig > 0n ? srvBig : 0n, MONEY_DECIMALS);

  if (input.automaticDeductionRequested && !input.manuallyReviewedBeforePosting) {
    errors_ar.push(
      "مخالفة TAX-001 (الخصم والتحصيل): المسار المعتمد هو (يدوي للمراجعة) فقط؛ يُمنع الاستقطاع الآلي غير المراجع على الموردين في المرحلة الأولى."
    );
    errors_en.push(
      "TAX-001 WHT Violation: Manual-for-review workflow ONLY; automatic unreviewed supplier deduction is prohibited in Phase 1."
    );
    return {
      valid: false,
      rule_id: "TAX-001",
      disposition: "BLOCKED_AUTO_WHT_PROHIBITED",
      gl_posting_executed: false,
      requires_legal_review: false,
      target_wht_account: null,
      supply_base: supStr,
      service_install_base: srvStr,
      errors_ar,
      errors_en,
    };
  }

  if (input.isMixedContract && !input.componentsSeparatedByContractOrInvoice) {
    errors_ar.push(
      "تصعيد قانوني إلزامي (TAX-001): تعذّر فصل وعاء التوريد عن التركيب/التشغيل في العقد المختلط؛ يُحال البند للمراجعة القانونية قبل أي ترحيل."
    );
    errors_en.push(
      "TAX-001 Mandatory Legal Escalation: Mixed contract (supply + installation/operations) cannot be separated by contract/invoice; escalate to Legal Review before any posting."
    );
    return {
      valid: false,
      rule_id: "TAX-001",
      disposition: "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED",
      gl_posting_executed: false,
      requires_legal_review: true,
      target_wht_account: null,
      supply_base: supStr,
      service_install_base: srvStr,
      errors_ar,
      errors_en,
    };
  }

  if (supBig + srvBig <= 0n) {
    errors_ar.push("قيمة وعاء الخصم والتحصيل يجب أن تكون أكبر من صفر.");
    errors_en.push("WHT taxable base must be strictly positive.");
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    rule_id: "TAX-001",
    disposition: valid
      ? "SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING"
      : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    requires_legal_review: false,
    target_wht_account: valid ? "220402" : null,
    supply_base: supStr,
    service_install_base: srvStr,
    errors_ar,
    errors_en,
  };
}

export interface Tax001MonthReconciliationInput {
  vatLedgerNet220401Minus12060701: string;
  vatReturnDeclaredNet: string;
  whtPayableLedger220402: string;
  whtSubmittedFormsTotal: string;
  whtReceivableLedger12060702: string;
  whtReceivedCertificatesTotal: string;
  timingDifferenceDocumented: boolean;
  timingDifferenceNote?: string;
}

export interface Tax001MonthReconciliationResult {
  close_allowed: boolean;
  rule_id: "TAX-001";
  disposition:
    | "TAX001_MONTH_CLOSE_RECONCILED_NON_POSTING"
    | "TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING"
    | "BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE";
  gl_posting_executed: false;
  vat_difference_base: string;
  wht_payable_difference_base: string;
  wht_receivable_difference_base: string;
  has_timing_differences: boolean;
  documented_timing_item: string | null;
  errors_ar: string[];
  errors_en: string[];
}

export function evaluateTax001MonthCloseReconciliation(
  input: Tax001MonthReconciliationInput
): Tax001MonthReconciliationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const vatDiff =
    parseDecimalToBigInt(input.vatLedgerNet220401Minus12060701 || "0", MONEY_DECIMALS) -
    parseDecimalToBigInt(input.vatReturnDeclaredNet || "0", MONEY_DECIMALS);
  const whtPayDiff =
    parseDecimalToBigInt(input.whtPayableLedger220402 || "0", MONEY_DECIMALS) -
    parseDecimalToBigInt(input.whtSubmittedFormsTotal || "0", MONEY_DECIMALS);
  const whtRecDiff =
    parseDecimalToBigInt(input.whtReceivableLedger12060702 || "0", MONEY_DECIMALS) -
    parseDecimalToBigInt(input.whtReceivedCertificatesTotal || "0", MONEY_DECIMALS);

  const vatDiffStr = formatBigIntToDecimal(vatDiff, MONEY_DECIMALS);
  const whtPayDiffStr = formatBigIntToDecimal(whtPayDiff, MONEY_DECIMALS);
  const whtRecDiffStr = formatBigIntToDecimal(whtRecDiff, MONEY_DECIMALS);
  const hasDiff = vatDiff !== 0n || whtPayDiff !== 0n || whtRecDiff !== 0n;
  const note = (input.timingDifferenceNote ?? "").trim();

  if (!hasDiff) {
    return {
      close_allowed: true,
      rule_id: "TAX-001",
      disposition: "TAX001_MONTH_CLOSE_RECONCILED_NON_POSTING",
      gl_posting_executed: false,
      vat_difference_base: vatDiffStr,
      wht_payable_difference_base: whtPayDiffStr,
      wht_receivable_difference_base: whtRecDiffStr,
      has_timing_differences: false,
      documented_timing_item: null,
      errors_ar: [],
      errors_en: [],
    };
  }

  if (input.timingDifferenceDocumented && note.length >= 5) {
    return {
      close_allowed: true,
      rule_id: "TAX-001",
      disposition: "TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING",
      gl_posting_executed: false,
      vat_difference_base: vatDiffStr,
      wht_payable_difference_base: whtPayDiffStr,
      wht_receivable_difference_base: whtRecDiffStr,
      has_timing_differences: true,
      documented_timing_item: note,
      errors_ar: [],
      errors_en: [],
    };
  }

  errors_ar.push(
    `منع إقفال الشهر (TAX-001): توجد فروق غير موثّقة بين الدفاتر والإقرارات/الشهادات (فرق VAT=${vatDiffStr}، فرق WHT مستحق=${whtPayDiffStr}، فرق WHT مسترد=${whtRecDiffStr})؛ يلزم تسويتها أو توثيق أي فرق زمني كبند تسوية مستقل.`
  );
  errors_en.push(
    `TAX-001 Month-Close Block: Unreconciled tax variances (VAT=${vatDiffStr}, WHT Payable=${whtPayDiffStr}, WHT Receivable=${whtRecDiffStr}) must be resolved or documented as a standalone timing reconciliation item.`
  );

  return {
    close_allowed: false,
    rule_id: "TAX-001",
    disposition: "BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE",
    gl_posting_executed: false,
    vat_difference_base: vatDiffStr,
    wht_payable_difference_base: whtPayDiffStr,
    wht_receivable_difference_base: whtRecDiffStr,
    has_timing_differences: true,
    documented_timing_item: null,
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 8. DRY-RUN SIMULATION ONLY: REV3 PACKAGE FOR DRAFT COA-CR-FA-2026-12-29
//    (1107 INVESTMENT PROPERTY [IAS 40] & 1104 RIGHT-OF-USE ASSETS [IFRS 16])
//    PRINCIPLE: RETAIN UNUSED ACCOUNTS + COMPLETE 3-WAY SYMMETRY
//    (ASSET <-> ACCUM. DEP <-> DEP. EXPENSE) + CLOSE UNUSED POSTING (FALSE)
//    STRICTLY IN-MEMORY DRY-RUN — ZERO MUTATION TO 01_COA_Master_Current.xlsx
//    OR SHA256_Manifest v0.2 — ZERO EXPORT / ZERO PERMANENT WRITE
// =============================================================================
export interface CoaCrFaDryRunMappingRow {
  group: "1101" | "1107" | "1104";
  standard: "IAS 16" | "IAS 40" | "IFRS 16";
  row_id: string;
  usage_status: "ACTIVE_IN_USE" | "UNUSED_RETAINED_CLOSED";
  asset_code: string;
  asset_label_ar: string;
  asset_source: "EXISTING_407" | "PROPOSED_REV3_ADDITION_ACTIVE" | "PROPOSED_REV3_ADDITION_CLOSED";
  accum_dep_code: string;
  accum_dep_label_ar: string;
  accum_dep_source: "EXISTING_407" | "PROPOSED_REV3_ADDITION_ACTIVE" | "PROPOSED_REV3_ADDITION_CLOSED";
  dep_expense_code: string;
  dep_expense_label_ar: string;
  dep_expense_source: "EXISTING_407" | "PROPOSED_REV3_ADDITION_ACTIVE";
  rev3_target_posting_allowed: boolean;
  standard_useful_life_months?: number;
}

export interface CoaCrFaPostingMatrixConflictResolution {
  conflict_id: "PM-CONF-01" | "PM-CONF-02" | "PM-CONF-03" | "PM-CONF-04" | "PM-CONF-05" | "PM-CONF-06";
  group: "1107" | "1104" | "CROSS_MATRIX";
  status: "RESOLVED_IN_REV3_DRY_RUN" | "OPEN";
  affected_codes: string[];
  resolution_ar: string;
  resolution_en: string;
}

export interface MixedPremisesDepreciationSplitInput {
  totalMonthlyDepreciationBase: string;
  operationalRatioPct: number;
  leasedOutRatioPct: number;
  basisDocumentRef: string;
}

export interface MixedPremisesDepreciationSplitResult {
  valid: boolean;
  disposition:
    | "SIMULATED_SPLIT_NON_POSTING_ZERO_DUPLICATION"
    | "BLOCKED_DOUBLE_DEPRECIATION_SPLIT_VIOLATION";
  gl_posting_executed: false;
  operational_entry: {
    debit: "55010901";
    credit: "11049001";
    amount_base: string;
    ratio_pct: number;
  } | null;
  leased_out_entry: {
    debit: "55010802";
    credit: "110792";
    amount_base: string;
    ratio_pct: number;
  } | null;
  reconciled_total_base: string;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateMixedPremisesRouDepreciationSplit(
  input: MixedPremisesDepreciationSplitInput
): MixedPremisesDepreciationSplitResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const totalBig = parseDecimalToBigInt(input.totalMonthlyDepreciationBase || "0", MONEY_DECIMALS);
  if (totalBig <= 0n) {
    errors_ar.push("إجمالي الإهلاك الشهري للمقر المختلط يجب أن يكون أكبر من صفر.");
    errors_en.push("Total monthly depreciation for mixed-use premises must be strictly positive.");
  }
  if (!input.basisDocumentRef.trim()) {
    errors_ar.push("يلزم توثيق مرجع نسبة التوزيع المساحي/التعاقدي لمنع ازدواج الإهلاك.");
    errors_en.push("Area/contractual allocation basis reference is mandatory to prevent double depreciation.");
  }
  if (
    input.operationalRatioPct < 0 ||
    input.leasedOutRatioPct < 0 ||
    Math.abs(input.operationalRatioPct + input.leasedOutRatioPct - 100) > 1e-6
  ) {
    errors_ar.push(
      `مخالفة قاعدة منع ازدواج الإهلاك: يجب أن يساوي مجموع نسبة الجزء التشغيلي (${input.operationalRatioPct}%) + الجزء المؤجر للغير (${input.leasedOutRatioPct}%) بالضبط 100%.`
    );
    errors_en.push(
      `Double-Depreciation Guard Violation: Operational (${input.operationalRatioPct}%) + Leased-Out (${input.leasedOutRatioPct}%) must equal exactly 100%.`
    );
  }

  if (errors_ar.length > 0) {
    return {
      valid: false,
      disposition: "BLOCKED_DOUBLE_DEPRECIATION_SPLIT_VIOLATION",
      gl_posting_executed: false,
      operational_entry: null,
      leased_out_entry: null,
      reconciled_total_base: formatBigIntToDecimal(totalBig > 0n ? totalBig : 0n, MONEY_DECIMALS),
      errors_ar,
      errors_en,
    };
  }

  const opBps = BigInt(Math.round(input.operationalRatioPct * 100));
  const opAmtBig = (totalBig * opBps + 5000n) / 10000n;
  const leasedAmtBig = totalBig - opAmtBig;

  return {
    valid: true,
    disposition: "SIMULATED_SPLIT_NON_POSTING_ZERO_DUPLICATION",
    gl_posting_executed: false,
    operational_entry: {
      debit: "55010901",
      credit: "11049001",
      amount_base: formatBigIntToDecimal(opAmtBig, MONEY_DECIMALS),
      ratio_pct: input.operationalRatioPct,
    },
    leased_out_entry: {
      debit: "55010802",
      credit: "110792",
      amount_base: formatBigIntToDecimal(leasedAmtBig, MONEY_DECIMALS),
      ratio_pct: input.leasedOutRatioPct,
    },
    reconciled_total_base: formatBigIntToDecimal(opAmtBig + leasedAmtBig, MONEY_DECIMALS),
    errors_ar: [],
    errors_en: [],
  };
}

export type Rev3FaSeparationCategory =
  | "LAB_EQUIPMENT_FA001"
  | "NON_LAB_MACHINERY_110103";

export interface Rev3FaSeparationInput {
  category: Rev3FaSeparationCategory;
  assetAccountCode: string;
  accumDepAccountCode: string;
  depExpenseAccountCode: string;
  amountBase: string;
  usefulLifeMonths?: number;
}

export interface Rev3FaSeparationResult {
  valid: boolean;
  disposition:
    | "SIMULATED_REV3_FA001_LAB_110109_NON_POSTING"
    | "SIMULATED_REV3_NON_LAB_MACH_110103_NON_POSTING"
    | "BLOCKED_REV3_FA_CROSS_POSTING"
    | "BLOCKED_CLOSED_VEHICLES_110104_550103"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  category: Rev3FaSeparationCategory;
  aligned_posting_rules: readonly string[];
  useful_life_months: number;
  monthly_depreciation_base: string | null;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateRev3DryRunFa001Separation(
  input: Rev3FaSeparationInput
): Rev3FaSeparationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const asset = input.assetAccountCode.trim();
  const accum = input.accumDepAccountCode.trim();
  const exp = input.depExpenseAccountCode.trim();
  const lifeMonths = input.usefulLifeMonths ?? 60;
  const amtBig = parseDecimalToBigInt(input.amountBase || "0", MONEY_DECIMALS);

  if (asset === "110104" || exp === "550103") {
    errors_ar.push(
      "محظور (إغلاق السيارات لحين الحصر): يُمنع الترحيل على 110104 (السيارات ووسائل النقل) أو 550103 (إهلاك السيارات ووسائل النقل)."
    );
    errors_en.push(
      "BLOCKED (Vehicles Deferred Pending Physical Inventory): Posting to 110104 or 550103 is strictly prohibited."
    );
    return {
      valid: false,
      disposition: "BLOCKED_CLOSED_VEHICLES_110104_550103",
      gl_posting_executed: false,
      category: input.category,
      aligned_posting_rules: [],
      useful_life_months: lifeMonths,
      monthly_depreciation_base: null,
      errors_ar,
      errors_en,
    };
  }

  let crossPosting = false;
  if (input.category === "LAB_EQUIPMENT_FA001") {
    if (asset !== "110109" || accum !== "11019008" || exp !== "550107") {
      crossPosting = true;
      errors_ar.push(
        `منع الترحيل المتقاطع (Rev3 FA-001): معدات المعامل والأجهزة العلمية يجب أن تُثبّت حصراً على التناظر الثلاثي 110109 ↔ 11019008 ↔ 550107 (توافق GL-001 وFA-002)، ويُمنع استخدام 110103 / 11019002 / 550102.`
      );
      errors_en.push(
        "Rev3 Cross-Posting Guard (FA-001): Lab & Scientific Equipment must map strictly to 110109 <-> 11019008 <-> 550107 (GL-001/FA-002); routing to 110103/11019002/550102 is prohibited."
      );
    }
    if (lifeMonths !== 60) {
      errors_ar.push("الإطار القياسي المعتمد لمعدات المعامل FA-001 في محاكاة Rev3 هو 60 شهراً (5 سنوات).");
      errors_en.push("Standard useful life for FA-001 Lab Equipment in Rev3 Dry-Run is locked at 60 months (5 years).");
    }
  } else {
    if (asset !== "110103" || accum !== "11019002" || exp !== "550102") {
      crossPosting = true;
      errors_ar.push(
        `منع الترحيل المتقاطع (Rev3 110103): الآلات والمعدات غير المعملية محصورة حصراً على التناظر الثلاثي 110103 ↔ 11019002 ↔ 550102، ويُمنع توجيهها إلى حسابات المعامل 110109 / 11019008 / 550107.`
      );
      errors_en.push(
        "Rev3 Cross-Posting Guard (110103): Non-Lab Machinery must map strictly to 110103 <-> 11019002 <-> 550102; routing to Lab accounts 110109/11019008/550107 is prohibited."
      );
    }
  }

  if (amtBig <= 0n || lifeMonths <= 0) {
    errors_ar.push("قيمة الأصل والعمر الإنتاجي يجب أن يكونا أكبر من صفر.");
    errors_en.push("Asset cost and useful life months must be strictly positive.");
  }

  const valid = errors_ar.length === 0;
  let monthlyDep: string | null = null;
  if (valid) {
    const lifeBig = BigInt(Math.round(lifeMonths));
    monthlyDep = formatBigIntToDecimal((amtBig + lifeBig / 2n) / lifeBig, MONEY_DECIMALS);
  }

  return {
    valid,
    disposition: valid
      ? input.category === "LAB_EQUIPMENT_FA001"
        ? "SIMULATED_REV3_FA001_LAB_110109_NON_POSTING"
        : "SIMULATED_REV3_NON_LAB_MACH_110103_NON_POSTING"
      : crossPosting
        ? "BLOCKED_REV3_FA_CROSS_POSTING"
        : "BLOCKED_CONTROL_VIOLATION",
    gl_posting_executed: false,
    category: input.category,
    aligned_posting_rules:
      input.category === "LAB_EQUIPMENT_FA001"
        ? ["FA-001", "FA-002", "GL-001"]
        : ["PM-IAS16-MACH-110103"],
    useful_life_months: lifeMonths,
    monthly_depreciation_base: monthlyDep,
    errors_ar,
    errors_en,
  };
}

export const IFMS_COA_CR_FA_2026_12_29_DRY_RUN = {
  draft_id: "COA-CR-FA-2026-12-29" as const,
  target_package: "Rev3 Dry-Run (In-Memory Only)" as const,
  mode: "DRY_RUN_SIMULATION_ONLY" as const,
  field_pilot_mode: "PILOT / NON-STATUTORY" as const,
  design_principle_ar:
    "الإبقاء على الحسابات غير المستخدمة + إكمال التناظر (أصل ↔ مجمع ↔ مصروف) + إغلاق الترحيل عليها (posting_allowed = FALSE).",
  ias40_measurement_policy: {
    account_code: "110704" as const,
    model: "COST_MODEL" as const,
    policy_ar:
      "تثبيت سياسة نموذج التكلفة (Cost Model — IAS 40) صراحةً للجزء المؤجر للغير في 110704 (حق استخدام عقار مصنف كعقار استثماري)؛ الإهلاك على 55010802 / 110792 والاضمحلال المستقل على 110791.",
  },
  double_depreciation_prevention_rule: {
    operational_pair: { debit: "55010901", credit: "11049001", asset: "110401" } as const,
    leased_out_pair: { debit: "55010802", credit: "110792", asset: "110704" } as const,
    allocation_basis: "AREA_OR_CONTRACTUAL_SPLIT_MUST_EQUAL_100_PCT" as const,
    rule_ar:
      "إلزامية نسبة التوزيع المساحي/التعاقدي في المقر المؤجر للغير بحيث يُرحّل إهلاك الجزء التشغيلي حصراً على 55010901 / 11049001 وإهلاك الجزء المؤجر حصراً على 55010802 / 110792 دون أي ازدواج.",
  },
  invariants: {
    gl_posting_executed: false as const,
    live_coa_407_modified: false as const,
    manifest_v0_2_modified: false as const,
    permanent_export_executed: false as const,
    vehicles_110104_closed: true as const,
    vehicles_dep_550103_closed: true as const,
    preserved_fa_codes: ["11019007", "550106", "11019008", "550107"] as const,
    preserved_controls: ["TAX-001", "BANK-002", "WHT_MANUAL_ONLY"] as const,
  },
  fa001_rev3_separation_policy: {
    lab_equipment_triplet: {
      asset_code: "110109" as const,
      accum_dep_code: "11019008" as const,
      dep_expense_code: "550107" as const,
      useful_life_months: 60 as const,
      aligned_rules: ["FA-001", "FA-002", "GL-001"] as const,
    },
    non_lab_machinery_triplet: {
      asset_code: "110103" as const,
      accum_dep_code: "11019002" as const,
      dep_expense_code: "550102" as const,
      scope: "NON_LAB_MACHINERY_ONLY" as const,
    },
    cross_posting_prohibited: true as const,
  },
  rev3_proposed_additions_active: [
    {
      code: "110109",
      parent_code: "1101",
      level: 4 as const,
      name_ar: "معدات المعامل والأجهزة العلمية",
      name_en: "Laboratory & Scientific Equipment",
      is_contra: false as const,
      rev3_posting_allowed: true as const,
      standard_useful_life_months: 60 as const,
      aligned_rules: ["FA-001", "FA-002", "GL-001"] as const,
    },
    {
      code: "11019002",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك الآلات والمعدات",
      name_en: "Accumulated Depreciation – Machinery & Equipment",
      is_contra: true as const,
      rev3_posting_allowed: true as const,
      paired_asset: "110103" as const,
      paired_expense: "550102" as const,
    },
    {
      code: "11019004",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك الأثاث والتجهيزات",
      name_en: "Accumulated Depreciation – Furniture & Fixtures",
      is_contra: true as const,
      rev3_posting_allowed: true as const,
      paired_asset: "110105" as const,
      paired_expense: "550104" as const,
    },
    {
      code: "11019005",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك أجهزة الحاسب الآلي",
      name_en: "Accumulated Depreciation – Computer Equipment",
      is_contra: true as const,
      rev3_posting_allowed: true as const,
      paired_asset: "110106" as const,
      paired_expense: "550105" as const,
    },
    {
      code: "11019006",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك المعدات والأجهزة المكتبية",
      name_en: "Accumulated Depreciation – Office Equipment",
      is_contra: true as const,
      rev3_posting_allowed: true as const,
      paired_asset: "110107" as const,
      paired_expense: "550110" as const,
    },
    {
      code: "550110",
      parent_code: "5501",
      level: 4 as const,
      name_ar: "إهلاك المعدات والأجهزة المكتبية",
      name_en: "Office Equipment Depreciation",
      is_contra: false as const,
      rev3_posting_allowed: true as const,
      paired_asset: "110107" as const,
      paired_accum: "11019006" as const,
      separates_from: "550104" as const,
    },
  ] as const,
  rev3_proposed_label_updates: [
    {
      code: "550104",
      current_name_ar_in_407: "إهلاك الأثاث والتجهيزات والمعدات المكتبية",
      proposed_rev3_name_ar: "إهلاك الأثاث والتجهيزات",
      proposed_rev3_name_en: "Furniture & Fixtures Depreciation",
      reason_ar: "تحديث مقترح في مسودة Rev3 بعد فصل إهلاك المعدات والأجهزة المكتبية إلى 550110.",
    },
  ] as const,
  non_depreciable_assets: [
    {
      group: "1101" as const,
      code: "110101",
      name_ar: "الأراضي",
      name_en: "Land",
      rev3_target_posting_allowed: false as const,
      depreciable: false as const,
      note_ar: "مغلق الترحيل (FALSE) ولا يُهلك وفق IAS 16 (لا يوجد مجمع أو مصروف إهلاك).",
    },
  ] as const,
  independent_impairment_accounts: [
    {
      group: "1101" as const,
      code: "110191",
      name_ar: "مجمع خسائر اضمحلال الأصول الثابتة",
      rev3_target_posting_allowed: true as const,
      rule: "INDEPENDENT_IMPAIRMENT_CONTRA_NO_MERGE" as const,
    },
    {
      group: "1107" as const,
      code: "110791",
      name_ar: "مجمع خسائر اضمحلال العقارات الاستثمارية",
      rev3_target_posting_allowed: true as const,
      rule: "INDEPENDENT_IMPAIRMENT_CONTRA_NO_MERGE" as const,
    },
    {
      group: "1104" as const,
      code: "110491",
      name_ar: "مجمع خسائر اضمحلال أصول حق الاستخدام",
      rev3_target_posting_allowed: true as const,
      rule: "INDEPENDENT_IMPAIRMENT_CONTRA_NO_MERGE" as const,
    },
  ] as const,
  rev3_proposed_additions_closed: [
    {
      code: "11019001",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك المباني والمنشآت والمرافق",
      name_en: "Accumulated Depreciation – Buildings, Structures & Facilities",
      is_contra: true as const,
      rev3_posting_allowed: false as const,
      resolves: ["PPE-110102-SYMMETRY"] as const,
    },
    {
      code: "11019003",
      parent_code: "110190",
      level: 5 as const,
      name_ar: "مجمع إهلاك السيارات ووسائل النقل",
      name_en: "Accumulated Depreciation – Vehicles & Transportation",
      is_contra: true as const,
      rev3_posting_allowed: false as const,
      resolves: ["PPE-110104-SYMMETRY-CLOSED"] as const,
    },
    {
      code: "11079001",
      parent_code: "110790",
      level: 5 as const,
      name_ar: "مجمع إهلاك المباني الاستثمارية",
      name_en: "Accumulated Depreciation – Investment Buildings",
      is_contra: true as const,
      rev3_posting_allowed: false as const,
      resolves: ["PM-CONF-01", "PM-CONF-02"] as const,
    },
    {
      code: "110406",
      parent_code: "1104",
      level: 4 as const,
      name_ar: "حق استخدام أصول أخرى",
      name_en: "Right-of-Use Other Assets",
      is_contra: false as const,
      rev3_posting_allowed: false as const,
      resolves: ["PM-CONF-05"] as const,
    },
    {
      code: "11049006",
      parent_code: "110490",
      level: 5 as const,
      name_ar: "مجمع إهلاك أصول حق استخدام أخرى",
      name_en: "Accumulated Depreciation – Other ROU Assets",
      is_contra: true as const,
      rev3_posting_allowed: false as const,
      resolves: ["PM-CONF-04", "PM-CONF-05"] as const,
    },
  ] as const,
  rev3_closed_parent_and_unused_overrides: [
    { code: "110790", rev3_posting_allowed: false as const, reason: "PM-CONF-02: Convert to non-postable parent above 11079001" },
    { code: "110701", rev3_posting_allowed: false as const, reason: "PM-CONF-01: Unused Investment Land remains closed (FALSE)" },
    { code: "110702", rev3_posting_allowed: false as const, reason: "PM-CONF-01: Unused Investment Buildings remains closed (FALSE)" },
    { code: "110703", rev3_posting_allowed: false as const, reason: "PM-CONF-01 / PM-CONF-06: Align 110703 flag to FALSE matching its COA note" },
    { code: "55010801", rev3_posting_allowed: false as const, reason: "PM-CONF-01: Unused Investment Buildings Depreciation remains closed (FALSE)" },
    { code: "110490", rev3_posting_allowed: false as const, reason: "PM-CONF-04: Parent ROU Accum. Dep remains non-postable (FALSE)" },
    { code: "110402", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Unused ROU Land closed (FALSE)" },
    { code: "110403", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Unused ROU Vehicles closed (FALSE)" },
    { code: "110404", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Unused ROU Machinery closed (FALSE)" },
    { code: "110405", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Unused ROU Furniture closed (FALSE)" },
    { code: "11049002", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Land Accum. Dep" },
    { code: "11049003", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Vehicles Accum. Dep" },
    { code: "11049004", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Machinery Accum. Dep" },
    { code: "11049005", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Furniture Accum. Dep" },
    { code: "55010902", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Land Dep. Expense" },
    { code: "55010903", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Vehicles Dep. Expense" },
    { code: "55010904", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Machinery Dep. Expense" },
    { code: "55010905", rev3_posting_allowed: false as const, reason: "PM-CONF-03: Symmetric close (FALSE) for unused ROU Furniture Dep. Expense" },
    { code: "55010906", rev3_posting_allowed: false as const, reason: "PM-CONF-04 / PM-CONF-05: Symmetric close (FALSE) for unused Other ROU Dep. Expense" },
  ] as const,
  note_reconciliations: [
    {
      account_code: "110401",
      legacy_reference_in_407: "110304",
      corrected_reference_in_rev3_dry_run: "110704",
      note_ar: "تصحيح الإحالة المرجعية في ملاحظة 110401 من 110304 إلى 110704 (العقار المستأجر المصنف كعقار استثماري).",
    },
    {
      account_code: "110704",
      legacy_reference_in_407: "1105",
      corrected_reference_in_rev3_dry_run: "1104",
      note_ar: "تصحيح الإحالة المرجعية في ملاحظة 110704 من 1105 إلى 1104 (حق الاستخدام التشغيلي).",
    },
    {
      account_code: "110703",
      legacy_reference_in_407: "posting_allowed=true (mismatch with note)",
      corrected_reference_in_rev3_dry_run: "posting_allowed=false",
      note_ar: "توحيد علم الإغلاق في 110703 (العقارات الاستثمارية قيد التطوير) إلى FALSE ليتطابق مع نص الملاحظة.",
    },
  ] as const,
  simulated_posting_matrix_rows: [
    {
      matrix_row_id: "PM-IAS16-FA001-LAB",
      standard: "IAS 16" as const,
      status: "ACTIVE_DRY_RUN" as const,
      event_ar: "فصل وإهلاك معدات المعامل والأجهزة العلمية FA-001 (60 شهراً — توافق GL-001 وFA-002)",
      asset_code: "110109",
      debit_code: "550107",
      credit_code: "11019008",
      impairment_code: "N/A",
      rev3_posting_allowed: true as const,
    },
    {
      matrix_row_id: "PM-IAS16-MACH-110103",
      standard: "IAS 16" as const,
      status: "ACTIVE_DRY_RUN" as const,
      event_ar: "الآلات والمعدات غير المعملية فقط (منع الترحيل المتقاطع مع فئة المعامل 110109)",
      asset_code: "110103",
      debit_code: "550102",
      credit_code: "11019002",
      impairment_code: "N/A",
      rev3_posting_allowed: true as const,
    },
    {
      matrix_row_id: "PM-IAS40-01",
      standard: "IAS 40" as const,
      status: "ACTIVE_DRY_RUN" as const,
      event_ar: "إثبات وإهلاك حق استخدام عقار مصنف كعقار استثماري (نموذج التكلفة — الجزء المؤجر للغير)",
      asset_code: "110704",
      debit_code: "55010802",
      credit_code: "110792",
      impairment_code: "110791",
      rev3_posting_allowed: true as const,
    },
    {
      matrix_row_id: "PM-IAS40-02",
      standard: "IAS 40" as const,
      status: "CLOSED_POSTING_FALSE_SYMMETRIC" as const,
      event_ar: "العقارات الاستثمارية المملوكة وقيد التطوير (110701 / 110702 / 110703 — غير مستخدمة ومغلقة)",
      asset_code: "110702",
      debit_code: "55010801",
      credit_code: "11079001",
      impairment_code: "110791",
      rev3_posting_allowed: false as const,
    },
    {
      matrix_row_id: "PM-IFRS16-01",
      standard: "IFRS 16" as const,
      status: "ACTIVE_DRY_RUN" as const,
      event_ar: "إثبات وإهلاك حق استخدام المباني التشغيلية (الجزء التشغيلي فقط بعد التوزيع المساحي/التعاقدي)",
      asset_code: "110401",
      debit_code: "55010901",
      credit_code: "11049001",
      impairment_code: "110491",
      rev3_posting_allowed: true as const,
    },
    {
      matrix_row_id: "PM-IFRS16-02",
      standard: "IFRS 16" as const,
      status: "CLOSED_POSTING_FALSE_SYMMETRIC" as const,
      event_ar: "أصول حق الاستخدام غير المستخدمة (110402–110406 ↔ 11049002–11049006 ↔ 55010902–55010906 — مغلقة بالكامل)",
      asset_code: "110402..110406",
      debit_code: "55010902..55010906",
      credit_code: "11049002..11049006",
      impairment_code: "110491",
      rev3_posting_allowed: false as const,
    },
  ] as const,
  mappings: [
    // --- 1101 Property, Plant & Equipment (IAS 16 — Full 3-Way Symmetry 110102..110109; 110101 Land Non-Depreciable Closed) ---
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-02-BLDG",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110102",
      asset_label_ar: "المباني والمنشآت والمرافق",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019001",
      accum_dep_label_ar: "مجمع إهلاك المباني والمنشآت والمرافق",
      accum_dep_source: "PROPOSED_REV3_ADDITION_CLOSED",
      dep_expense_code: "550101",
      dep_expense_label_ar: "إهلاك المباني والمنشآت والمرافق",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-110103-MACH",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110103",
      asset_label_ar: "الآلات والمعدات (غير المعملية فقط)",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019002",
      accum_dep_label_ar: "مجمع إهلاك الآلات والمعدات",
      accum_dep_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      dep_expense_code: "550102",
      dep_expense_label_ar: "إهلاك الآلات والمعدات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-04-VEH",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110104",
      asset_label_ar: "السيارات ووسائل النقل",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019003",
      accum_dep_label_ar: "مجمع إهلاك السيارات ووسائل النقل",
      accum_dep_source: "PROPOSED_REV3_ADDITION_CLOSED",
      dep_expense_code: "550103",
      dep_expense_label_ar: "إهلاك السيارات ووسائل النقل",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-05-FURN",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110105",
      asset_label_ar: "الأثاث والتجهيزات",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019004",
      accum_dep_label_ar: "مجمع إهلاك الأثاث والتجهيزات",
      accum_dep_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      dep_expense_code: "550104",
      dep_expense_label_ar: "إهلاك الأثاث والتجهيزات (مقترح تحديث المسمى بعد الفصل)",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-06-COMP",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110106",
      asset_label_ar: "أجهزة الحاسب الآلي",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019005",
      accum_dep_label_ar: "مجمع إهلاك أجهزة الحاسب الآلي",
      accum_dep_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      dep_expense_code: "550105",
      dep_expense_label_ar: "إهلاك أجهزة الحاسب الآلي والشبكات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-07-OFFC",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110107",
      asset_label_ar: "المعدات والأجهزة المكتبية",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019006",
      accum_dep_label_ar: "مجمع إهلاك المعدات والأجهزة المكتبية",
      accum_dep_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      dep_expense_code: "550110",
      dep_expense_label_ar: "إهلاك المعدات والأجهزة المكتبية (مقترح فصل عن 550104)",
      dep_expense_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-08-ELEC",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110108",
      asset_label_ar: "الأجهزة الكهربائية والتكييفات",
      asset_source: "EXISTING_407",
      accum_dep_code: "11019007",
      accum_dep_label_ar: "مجمع إهلاك الأجهزة الكهربائية والتكييفات",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "550106",
      dep_expense_label_ar: "إهلاك الأجهزة الكهربائية والتكييفات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1101",
      standard: "IAS 16",
      row_id: "PPE-FA001-LAB",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110109",
      asset_label_ar: "معدات المعامل والأجهزة العلمية",
      asset_source: "PROPOSED_REV3_ADDITION_ACTIVE",
      accum_dep_code: "11019008",
      accum_dep_label_ar: "مجمع إهلاك معدات المعامل والأجهزة العلمية",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "550107",
      dep_expense_label_ar: "إهلاك معدات المعامل والأجهزة العلمية",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
      standard_useful_life_months: 60,
    },
    // --- 1107 Investment Property (IAS 40) ---
    {
      group: "1107",
      standard: "IAS 40",
      row_id: "IP-01",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110702",
      asset_label_ar: "المباني الاستثمارية",
      asset_source: "EXISTING_407",
      accum_dep_code: "11079001",
      accum_dep_label_ar: "مجمع إهلاك المباني الاستثمارية",
      accum_dep_source: "PROPOSED_REV3_ADDITION_CLOSED",
      dep_expense_code: "55010801",
      dep_expense_label_ar: "إهلاك المباني الاستثمارية",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1107",
      standard: "IAS 40",
      row_id: "IP-02",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110704",
      asset_label_ar: "حق استخدام عقار مصنف كعقار استثماري",
      asset_source: "EXISTING_407",
      accum_dep_code: "110792",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام العقارات الاستثمارية",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010802",
      dep_expense_label_ar: "إهلاك العقارات الاستثمارية المحتفظ بها من خلال أصول حق الاستخدام",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    // --- 1104 Right-of-Use Assets (IFRS 16 — 1-to-1 Complete Symmetry 110401..110406) ---
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-01",
      usage_status: "ACTIVE_IN_USE",
      asset_code: "110401",
      asset_label_ar: "حق استخدام المباني والتحسينات المرتبطة بها",
      asset_source: "EXISTING_407",
      accum_dep_code: "11049001",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام المباني",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010901",
      dep_expense_label_ar: "إهلاك أصول حق استخدام المباني",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: true,
    },
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-02",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110402",
      asset_label_ar: "حق استخدام الأراضي",
      asset_source: "EXISTING_407",
      accum_dep_code: "11049002",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام الأراضي",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010902",
      dep_expense_label_ar: "إهلاك أصول حق استخدام الأراضي",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-03",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110403",
      asset_label_ar: "حق استخدام السيارات",
      asset_source: "EXISTING_407",
      accum_dep_code: "11049003",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام السيارات",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010903",
      dep_expense_label_ar: "إهلاك أصول حق استخدام السيارات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-04",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110404",
      asset_label_ar: "حق استخدام الآلات والمعدات",
      asset_source: "EXISTING_407",
      accum_dep_code: "11049004",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام الآلات والمعدات",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010904",
      dep_expense_label_ar: "إهلاك أصول حق استخدام الآلات والمعدات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-05",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110405",
      asset_label_ar: "حق استخدام الأثاث والتجهيزات",
      asset_source: "EXISTING_407",
      accum_dep_code: "11049005",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام الأثاث والتجهيزات",
      accum_dep_source: "EXISTING_407",
      dep_expense_code: "55010905",
      dep_expense_label_ar: "إهلاك أصول حق استخدام الأثاث والتجهيزات",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
    {
      group: "1104",
      standard: "IFRS 16",
      row_id: "ROU-06",
      usage_status: "UNUSED_RETAINED_CLOSED",
      asset_code: "110406",
      asset_label_ar: "حق استخدام أصول أخرى",
      asset_source: "PROPOSED_REV3_ADDITION_CLOSED",
      accum_dep_code: "11049006",
      accum_dep_label_ar: "مجمع إهلاك أصول حق استخدام أخرى",
      accum_dep_source: "PROPOSED_REV3_ADDITION_CLOSED",
      dep_expense_code: "55010906",
      dep_expense_label_ar: "إهلاك أصول حق الاستخدام الأخرى",
      dep_expense_source: "EXISTING_407",
      rev3_target_posting_allowed: false,
    },
  ] as readonly CoaCrFaDryRunMappingRow[],
} as const;

export function evaluateCoaCrFa20261229DryRunPostingMatrix() {
  // 1. Authoritative immutable 407 COA lookup (NEVER mutated)
  const base407 = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));

  // 2. Build pure in-memory Rev3 Dry-Run overlay map (clones flags + adds 3 proposed closed codes)
  const rev3Overlay = new Map<
    string,
    { exists: boolean; is_active: boolean; is_postable: boolean; is_contra: boolean }
  >();
  for (const a of FINAL_APPROVED_COA) {
    rev3Overlay.set(a.account_code, {
      exists: true,
      is_active: a.is_active,
      is_postable: a.is_postable,
      is_contra: Boolean(a.is_contra),
    });
  }
  for (const add of IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active) {
    rev3Overlay.set(add.code, {
      exists: true,
      is_active: true,
      is_postable: add.rev3_posting_allowed, // strictly true (110109 & 11019002)
      is_contra: add.is_contra,
    });
  }
  for (const add of IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed) {
    rev3Overlay.set(add.code, {
      exists: true,
      is_active: true,
      is_postable: add.rev3_posting_allowed, // strictly false
      is_contra: add.is_contra,
    });
  }
  for (const ov of IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_closed_parent_and_unused_overrides) {
    const existing = rev3Overlay.get(ov.code);
    if (existing) {
      rev3Overlay.set(ov.code, { ...existing, is_postable: ov.rev3_posting_allowed });
    }
  }

  // 3. Evaluate all 8 mappings (2 in 1107 + 6 in 1104) in the Rev3 Dry-Run overlay
  const rowEvaluations = IFMS_COA_CR_FA_2026_12_29_DRY_RUN.mappings.map((row) => {
    const asset = rev3Overlay.get(row.asset_code);
    const accum = rev3Overlay.get(row.accum_dep_code);
    const exp = rev3Overlay.get(row.dep_expense_code);

    const assetPostable = Boolean(asset?.exists && asset.is_active && asset.is_postable);
    const accumPostable = Boolean(accum?.exists && accum.is_active && accum.is_postable);
    const expPostable = Boolean(exp?.exists && exp.is_active && exp.is_postable);

    const allThreeExist = Boolean(asset?.exists && accum?.exists && exp?.exists);
    const symmetricFlags =
      assetPostable === row.rev3_target_posting_allowed &&
      accumPostable === row.rev3_target_posting_allowed &&
      expPostable === row.rev3_target_posting_allowed;

    return {
      row_id: row.row_id,
      group: row.group,
      standard: row.standard,
      usage_status: row.usage_status,
      asset_code: row.asset_code,
      accum_dep_code: row.accum_dep_code,
      dep_expense_code: row.dep_expense_code,
      rev3_asset_postable: assetPostable,
      rev3_accum_postable: accumPostable,
      rev3_exp_postable: expPostable,
      three_way_symmetry_complete: allThreeExist && symmetricFlags,
      active_end_to_end_in_rev3: allThreeExist && assetPostable && accumPostable && expPostable,
      closed_symmetrically_in_rev3:
        allThreeExist && !assetPostable && !accumPostable && !expPostable,
      gl_posting_executed: false as const,
    };
  });

  // 4. Verify resolution of all 6 Posting Matrix conflicts (PM-CONF-01..PM-CONF-06) in Rev3 Dry-Run
  const r110701 = rev3Overlay.get("110701");
  const r110702 = rev3Overlay.get("110702");
  const r110703 = rev3Overlay.get("110703");
  const r110790 = rev3Overlay.get("110790");
  const r11079001 = rev3Overlay.get("11079001");
  const r55010801 = rev3Overlay.get("55010801");
  const r110490 = rev3Overlay.get("110490");
  const r110406 = rev3Overlay.get("110406");
  const r11049006 = rev3Overlay.get("11049006");
  const r55010906 = rev3Overlay.get("55010906");

  const pmConf01Resolved = Boolean(
    !r110701?.is_postable &&
      !r110702?.is_postable &&
      !r110703?.is_postable &&
      r11079001?.exists &&
      !r11079001.is_postable &&
      !r55010801?.is_postable &&
      IFMS_COA_CR_FA_2026_12_29_DRY_RUN.ias40_measurement_policy.model === "COST_MODEL"
  );

  const pmConf02Resolved = Boolean(
    r110790?.exists && !r110790.is_postable && r11079001?.exists && !r11079001.is_postable
  );

  const rou2To5Codes = ["ROU-02", "ROU-03", "ROU-04", "ROU-05"];
  const pmConf03Resolved = rowEvaluations
    .filter((r) => rou2To5Codes.includes(r.row_id))
    .every((r) => r.closed_symmetrically_in_rev3);

  const pmConf04Resolved = Boolean(
    r110490?.exists &&
      !r110490.is_postable &&
      r11049006?.exists &&
      !r11049006.is_postable &&
      r55010906?.exists &&
      !r55010906.is_postable
  );

  const rou06Eval = rowEvaluations.find((r) => r.row_id === "ROU-06");
  const pmConf05Resolved = Boolean(
    r110406?.exists &&
      !r110406.is_postable &&
      r11049006?.exists &&
      !r11049006.is_postable &&
      !r55010906?.is_postable &&
      rou06Eval?.closed_symmetrically_in_rev3
  );

  const splitPassSample = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 30,
    basisDocumentRef: "LEASE-SPLIT-AREA-2026-12",
  });
  const splitBadTotalBlock = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 40,
    basisDocumentRef: "LEASE-SPLIT-BAD-110PCT",
  });

  const pmConf06Resolved = Boolean(
    IFMS_COA_CR_FA_2026_12_29_DRY_RUN.simulated_posting_matrix_rows.length === 6 &&
      IFMS_COA_CR_FA_2026_12_29_DRY_RUN.note_reconciliations.length === 3 &&
      !r110703?.is_postable &&
      splitPassSample.valid &&
      !splitBadTotalBlock.valid
  );

  const conflict_resolutions: CoaCrFaPostingMatrixConflictResolution[] = [
    {
      conflict_id: "PM-CONF-01",
      group: "1107",
      status: pmConf01Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: ["110701", "110702", "110703", "11079001", "55010801"],
      resolution_ar:
        "تم تثبيت نموذج التكلفة (IAS 40) على 110704 النشط فقط، وإضافة 11079001 مغلقاً (FALSE) مع توحيد إغلاق 110701 و110702 و110703 و55010801 (FALSE) لعدم استخدامها حالياً.",
      resolution_en:
        "IAS 40 Cost Model explicitly locked for active 110704; 11079001 added closed (FALSE) and unused 110701/110702/110703/55010801 uniformly closed (FALSE).",
    },
    {
      conflict_id: "PM-CONF-02",
      group: "1107",
      status: pmConf02Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: ["110790", "11079001"],
      resolution_ar:
        "تم إغلاق الترحيل على الحساب الأب 110790 (FALSE) في محاكاة Rev3 مع إضافة 11079001 تحته مغلقاً (FALSE) لمنع أي ازدواج بين الأب والفرع.",
      resolution_en:
        "Closed posting on parent 110790 (FALSE) above proposed closed child 11079001 (FALSE), eliminating parent/child conflict.",
    },
    {
      conflict_id: "PM-CONF-03",
      group: "1104",
      status: pmConf03Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: [
        "110402..110405",
        "11049002..11049005",
        "55010902..55010905",
      ],
      resolution_ar:
        "تم توحيد الإغلاق (FALSE) بالتناظر التام (أصل ↔ مجمع ↔ مصروف) على 110402–110405 ومجمعاتها 11049002–11049005 ومصروفاتها 55010902–55010905 مع بقاء 110401 ↔ 11049001 ↔ 55010901 المسار التشغيلي النشط (TRUE).",
      resolution_en:
        "Uniformly closed (FALSE) all unused 110402–110405 assets, 11049002–11049005 accum. dep., and 55010902–55010905 dep. expense; only 110401/11049001/55010901 stays active (TRUE).",
    },
    {
      conflict_id: "PM-CONF-04",
      group: "1104",
      status: pmConf04Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: ["110490", "11049006", "55010906"],
      resolution_ar:
        "أُلغي أي ربط بالحساب الأب 110490 (يبقى FALSE) وأُغلق 55010906 (FALSE) مع استكمال المجمع المقترح 11049006 مغلقاً (FALSE).",
      resolution_en:
        "Removed temporary link to parent 110490 (FALSE); closed 55010906 (FALSE) and paired with proposed closed 11049006 (FALSE).",
    },
    {
      conflict_id: "PM-CONF-05",
      group: "1104",
      status: pmConf05Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: ["110406", "11049006", "55010906"],
      resolution_ar:
        "أُضيف حساب الأصل المقترح 110406 (حق استخدام أصول أخرى — FALSE) ليكتمل التناظر الثلاثي المغلق 110406 ↔ 11049006 ↔ 55010906 (FALSE).",
      resolution_en:
        "Added proposed closed asset 110406 (Other ROU Assets — FALSE), completing full 3-way closed symmetry 110406 <-> 11049006 <-> 55010906.",
    },
    {
      conflict_id: "PM-CONF-06",
      group: "CROSS_MATRIX",
      status: pmConf06Resolved ? "RESOLVED_IN_REV3_DRY_RUN" : "OPEN",
      affected_codes: ["PM-IAS40-01..02", "PM-IFRS16-01..02", "110401", "110704", "110703"],
      resolution_ar:
        "أُضيفت صفوف مستقلة لـ IFRS 16 وIAS 40 في محاكاة Posting Matrix مع قاعدة منع ازدواج الإهلاك (توزيع مساحي/تعاقدي = 100%) وتوثيق تصحيح ملاحظات 110401 (إلى 110704) و110704 (إلى 1104) وإغلاق 110703 (FALSE).",
      resolution_en:
        "Added standalone IFRS 16 & IAS 40 Posting Matrix rows, double-depreciation split control (100% area/contractual ratio), and documented note corrections for 110401, 110704 & 110703.",
    },
  ];

  // 5. Automated Rev3 FA-001 Separation & Anti-Cross-Posting Checks (110109 vs 110103)
  const labEquipment110109Pass = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "180000.0000",
    usefulLifeMonths: 60,
  });
  const nonLabMachinery110103Pass = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110103",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550102",
    amountBase: "120000.0000",
    usefulLifeMonths: 60,
  });
  const crossPostLabTo110103Block = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110103",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "180000.0000",
    usefulLifeMonths: 60,
  });
  const crossPostMachTo110109Block = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550102",
    amountBase: "120000.0000",
    usefulLifeMonths: 60,
  });

  // 6. Verify immutable base 407 COA & preserved fixed-asset / tax / treasury controls
  const base110101 = base407.get("110101");
  const base110190 = base407.get("110190");
  const base110191 = base407.get("110191");
  const base110791 = base407.get("110791");
  const base110491 = base407.get("110491");
  const base110104 = base407.get("110104");
  const base550103 = base407.get("550103");
  const base110108 = base407.get("110108");
  const base550106 = base407.get("550106");
  const base11019007 = base407.get("11019007");
  const base11019008 = base407.get("11019008");
  const base550107 = base407.get("550107");
  const base550102 = base407.get("550102");
  const base550110 = base407.get("550110");

  // Strict 1-to-1-to-1 uniqueness verification across ALL 16 depreciable rows (1101 + 1107 + 1104)
  const uniqueAssetCodes = new Set(rowEvaluations.map((r) => r.asset_code));
  const uniqueAccumCodes = new Set(rowEvaluations.map((r) => r.accum_dep_code));
  const uniqueExpenseCodes = new Set(rowEvaluations.map((r) => r.dep_expense_code));
  const strictOneToOneAcrossAllGroups =
    uniqueAssetCodes.size === rowEvaluations.length &&
    uniqueAccumCodes.size === rowEvaluations.length &&
    uniqueExpenseCodes.size === rowEvaluations.length;

  const open_conflicts = conflict_resolutions.filter((c) => c.status !== "RESOLVED_IN_REV3_DRY_RUN");

  return {
    draft_id: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.draft_id,
    target_package: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.target_package,
    mode: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.mode,
    field_pilot_mode: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.field_pilot_mode,
    invariants: {
      ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.invariants,
      base_coa_407_count: FINAL_APPROVED_COA.length,
      rev3_simulated_account_count: rev3Overlay.size, // 407 + 6 active + 5 closed = 418 in memory ONLY
      land_110101_non_depreciable_and_closed: Boolean(base110101 && !base110101.is_postable),
      ppe_accum_parent_110190_non_postable: Boolean(base110190 && !base110190.is_postable),
      impairment_110191_independent_and_postable: Boolean(
        base110191?.is_active && base110191?.is_postable && base110191?.is_contra
      ),
      impairment_110791_independent_and_postable: Boolean(
        base110791?.is_active && base110791?.is_postable && base110791?.is_contra
      ),
      impairment_110491_independent_and_postable: Boolean(
        base110491?.is_active && base110491?.is_postable && base110491?.is_contra
      ),
      vehicles_110104_strictly_non_postable: Boolean(base110104 && !base110104.is_postable),
      vehicles_dep_550103_strictly_non_postable: Boolean(base550103 && !base550103.is_postable),
      preserved_11019007_11019008_550107_intact: Boolean(
        base11019007?.is_active &&
          base11019007?.is_postable &&
          base11019008?.is_active &&
          base11019008?.is_postable &&
          base550107?.is_active &&
          base550107?.is_postable
      ),
      preserved_110108_11019007_550106_electrical_intact: Boolean(
        base110108?.is_active &&
          base110108?.is_postable &&
          base11019007?.is_active &&
          base11019007?.is_postable &&
          base550106?.is_active &&
          base550106?.is_postable
      ),
      preserved_550102_machinery_dep_intact: Boolean(
        base550102?.is_active && base550102?.is_postable
      ),
    },
    audit_observations: {
      code_550110_exists_in_base_407_coa: Boolean(base550110),
      code_550110_proposed_in_rev3_dry_run_only: Boolean(rev3Overlay.get("550110")?.is_postable),
      electrical_appliances_authoritative_pair_in_407: {
        asset: "110108",
        accum_dep: "11019007",
        dep_expense: "550106",
      },
      office_equipment_rev3_proposed_separation: {
        asset: "110107",
        accum_dep: "11019006",
        dep_expense: "550110",
        separated_from: "550104",
      },
      note_ar:
        "في محاكاة Rev3 بالذاكرة فقط: أُدرج 550110 (إهلاك المعدات والأجهزة المكتبية) كإضافة مقترحة لفصل 110107 ↔ 11019006 ↔ 550110 عن 550104 (الأثاث والتجهيزات)، مع الإبقاء التام على 110108 ↔ 11019007 ↔ 550106 (ربط Rev2) وعدم تعديل دليل الـ 407 الأصلي.",
    },
    group_symmetry_summary: {
      group_1101_ppe: {
        depreciable_rows: rowEvaluations.filter((r) => r.group === "1101").length,
        active_rows: rowEvaluations.filter((r) => r.group === "1101" && r.active_end_to_end_in_rev3).length,
        closed_rows: rowEvaluations.filter((r) => r.group === "1101" && r.closed_symmetrically_in_rev3).length,
        non_depreciable_closed: ["110101"],
        all_symmetric: rowEvaluations
          .filter((r) => r.group === "1101")
          .every((r) => r.three_way_symmetry_complete),
      },
      group_1104_rou: {
        depreciable_rows: rowEvaluations.filter((r) => r.group === "1104").length,
        active_rows: rowEvaluations.filter((r) => r.group === "1104" && r.active_end_to_end_in_rev3).length,
        closed_rows: rowEvaluations.filter((r) => r.group === "1104" && r.closed_symmetrically_in_rev3).length,
        all_symmetric: rowEvaluations
          .filter((r) => r.group === "1104")
          .every((r) => r.three_way_symmetry_complete),
      },
      group_1107_ip: {
        depreciable_rows: rowEvaluations.filter((r) => r.group === "1107").length,
        active_rows: rowEvaluations.filter((r) => r.group === "1107" && r.active_end_to_end_in_rev3).length,
        closed_rows: rowEvaluations.filter((r) => r.group === "1107" && r.closed_symmetrically_in_rev3).length,
        all_symmetric: rowEvaluations
          .filter((r) => r.group === "1107")
          .every((r) => r.three_way_symmetry_complete),
      },
    },
    row_evaluations: rowEvaluations,
    active_in_use_rows: rowEvaluations
      .filter((r) => r.active_end_to_end_in_rev3)
      .map((r) => r.row_id),
    closed_symmetric_rows: rowEvaluations
      .filter((r) => r.closed_symmetrically_in_rev3)
      .map((r) => r.row_id),
    all_rows_three_way_symmetric:
      rowEvaluations.every((r) => r.three_way_symmetry_complete) && strictOneToOneAcrossAllGroups,
    strict_one_to_one_across_all_groups: strictOneToOneAcrossAllGroups,
    fa001_rev3_separation_checks: {
      labEquipment110109Pass,
      nonLabMachinery110103Pass,
      crossPostLabTo110103Block,
      crossPostMachTo110109Block,
    },
    double_depreciation_split_checks: {
      splitPassSample,
      splitBadTotalBlock,
    },
    conflict_resolutions,
    open_conflicts,
    all_pm_conflicts_closed: open_conflicts.length === 0,
  };
}

// =============================================================================
// 9. TRIAL CLOSE / DRY-RUN ENGINE FOR PACKAGE v0.3 (COA-CR-FA-2026-12-29)
//    MODE: PILOT / NON-STATUTORY — STRICTLY IN MEMORY (GL POSTED = FALSE)
//    ZERO MUTATION TO 01_COA_Master_Current.xlsx OR SHA256_Manifest v0.2
//    ZERO PERMANENT EXPORT OR FILE WRITE
// =============================================================================
export interface V03DepreciationScheduleLine {
  line_id: string;
  group: "1101" | "1104" | "1107";
  standard: "IAS 16" | "IFRS 16" | "IAS 40";
  description_ar: string;
  asset_code: string;
  accum_dep_code: string;
  dep_expense_code: string;
  gross_cost_base: string;
  useful_life_months: number;
  monthly_depreciation_base: string;
  allocation_ratio_pct: number | null;
  cost_center_code: string;
  activity_code?: string;
  contract_code?: string;
  school_code?: string;
  academic_year_code?: string;
  gl_posting_executed: false;
}

export interface V03TrialBalanceRow {
  account_code: string;
  account_name_ar: string;
  source: "BASE_407" | "REV3_DRY_RUN_PROPOSED";
  opening_debit: string;
  opening_credit: string;
  period_debit: string;
  period_credit: string;
  ending_debit: string;
  ending_credit: string;
}

export interface V03FieldObservationItem {
  observation_id: string;
  group: "1102";
  severity: "ASYMMETRY_MEDIUM" | "STRUCTURAL_GAP" | "DESIGN_NOTE";
  affected_codes: string[];
  asset_postable_in_407: boolean | null;
  expense_postable_in_407: boolean | null;
  summary_ar: string;
  recommended_action_ar: string;
}

export function runRev3V03TrialCloseDryRun() {
  const base407 = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const rev3Matrix = evaluateCoaCrFa20261229DryRunPostingMatrix();

  // 1. Mixed-Use HQ Leased Premises 100% Split Proof (110401 Operational 70% vs 110704 Leased-Out 30%)
  const hqSplitProof = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 30,
    basisDocumentRef: "AREA-SPLIT-HQ-2026-12",
  });
  const hqDoubleDepBlockProof = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 40,
    basisDocumentRef: "AREA-SPLIT-HQ-BAD-110",
  });

  // 2. FA-001 (110109) vs Non-Lab Machinery (110103) Separation Proofs
  const fa001LotAProof = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "180000.0000",
    usefulLifeMonths: 60,
  });
  const fa001LotBProof = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "72000.0000",
    usefulLifeMonths: 60,
  });
  const nonLabMachProof = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110103",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550102",
    amountBase: "120000.0000",
    usefulLifeMonths: 60,
  });
  const crossPostBlockedLabTo110103 = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110103",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "180000.0000",
    usefulLifeMonths: 60,
  });
  const crossPostBlockedMachTo110109 = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550102",
    amountBase: "120000.0000",
    usefulLifeMonths: 60,
  });

  // 3. Monthly Depreciation Schedule (9 Active Lots across all 8 Active 3-Way Symmetric Triplets)
  const depreciationLines: V03DepreciationScheduleLine[] = [
    {
      line_id: "DEP-V03-01",
      group: "1101",
      standard: "IAS 16",
      description_ar: "معدات معامل مؤجرة ضمن عقد مدرسة (FA-001 — نشاط 104)",
      asset_code: "110109",
      accum_dep_code: "11019008",
      dep_expense_code: "550107",
      gross_cost_base: "180000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: fa001LotAProof.monthly_depreciation_base ?? "0.0000",
      allocation_ratio_pct: null,
      cost_center_code: "01",
      activity_code: "104",
      contract_code: "CTR-000104",
      school_code: "SCH-000015",
      academic_year_code: "AY2026-2027",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-02",
      group: "1101",
      standard: "IAS 16",
      description_ar: "أجهزة علمية للاستخدام المباشر (FA-001 — نشاط 101)",
      asset_code: "110109",
      accum_dep_code: "11019008",
      dep_expense_code: "550107",
      gross_cost_base: "72000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: fa001LotBProof.monthly_depreciation_base ?? "0.0000",
      allocation_ratio_pct: null,
      cost_center_code: "01",
      activity_code: "101",
      contract_code: "CTR-000101",
      school_code: "SCH-000008",
      academic_year_code: "AY2026-2027",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-03",
      group: "1101",
      standard: "IAS 16",
      description_ar: "آلات ومعدات إنتاج غير معملية (حصر 110103 — نشاط 202)",
      asset_code: "110103",
      accum_dep_code: "11019002",
      dep_expense_code: "550102",
      gross_cost_base: "120000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: nonLabMachProof.monthly_depreciation_base ?? "0.0000",
      allocation_ratio_pct: null,
      cost_center_code: "02",
      activity_code: "202",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-04",
      group: "1101",
      standard: "IAS 16",
      description_ar: "أثاث وتجهيزات المقر الرئيسي (مركز 08 — G&A)",
      asset_code: "110105",
      accum_dep_code: "11019004",
      dep_expense_code: "550104",
      gross_cost_base: "60000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: "1000.0000",
      allocation_ratio_pct: null,
      cost_center_code: "08",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-05",
      group: "1101",
      standard: "IAS 16",
      description_ar: "أجهزة الحاسب الآلي والشبكات (مركز 09 — IT الداخلي)",
      asset_code: "110106",
      accum_dep_code: "11019005",
      dep_expense_code: "550105",
      gross_cost_base: "96000.0000",
      useful_life_months: 48,
      monthly_depreciation_base: "2000.0000",
      allocation_ratio_pct: null,
      cost_center_code: "09",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-06",
      group: "1101",
      standard: "IAS 16",
      description_ar: "معدات وأجهزة مكتبية (فصل مقترح إلى 550110 — مركز 08)",
      asset_code: "110107",
      accum_dep_code: "11019006",
      dep_expense_code: "550110",
      gross_cost_base: "36000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: "600.0000",
      allocation_ratio_pct: null,
      cost_center_code: "08",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-07",
      group: "1101",
      standard: "IAS 16",
      description_ar: "أجهزة كهربائية وتكييفات (حفظ ربط Rev2 — مركز 08)",
      asset_code: "110108",
      accum_dep_code: "11019007",
      dep_expense_code: "550106",
      gross_cost_base: "48000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: "800.0000",
      allocation_ratio_pct: null,
      cost_center_code: "08",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-08",
      group: "1104",
      standard: "IFRS 16",
      description_ar: "حق استخدام المبنى التشغيلي (70% توزيع مساحي — AREA-SPLIT-HQ-2026-12)",
      asset_code: "110401",
      accum_dep_code: "11049001",
      dep_expense_code: "55010901",
      gross_cost_base: "420000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: hqSplitProof.operational_entry?.amount_base ?? "0.0000",
      allocation_ratio_pct: 70,
      cost_center_code: "08",
      gl_posting_executed: false,
    },
    {
      line_id: "DEP-V03-09",
      group: "1107",
      standard: "IAS 40",
      description_ar: "حق استخدام عقار استثماري مؤجر للغير (30% نموذج التكلفة — AREA-SPLIT-HQ-2026-12)",
      asset_code: "110704",
      accum_dep_code: "110792",
      dep_expense_code: "55010802",
      gross_cost_base: "180000.0000",
      useful_life_months: 60,
      monthly_depreciation_base: hqSplitProof.leased_out_entry?.amount_base ?? "0.0000",
      allocation_ratio_pct: 30,
      cost_center_code: "08",
      gl_posting_executed: false,
    },
  ];

  // Exact BigInt Depreciation Totals
  let totalGrossAssetsBig = 0n;
  let totalMonthlyDepBig = 0n;
  let totalPpe1101DepBig = 0n;
  let totalLab110109DepBig = 0n;
  let totalMach110103DepBig = 0n;
  let totalRou110401DepBig = 0n;
  let totalIp110704DepBig = 0n;

  for (const line of depreciationLines) {
    const gross = parseDecimalToBigInt(line.gross_cost_base, MONEY_DECIMALS);
    const dep = parseDecimalToBigInt(line.monthly_depreciation_base, MONEY_DECIMALS);
    totalGrossAssetsBig += gross;
    totalMonthlyDepBig += dep;
    if (line.group === "1101") totalPpe1101DepBig += dep;
    if (line.asset_code === "110109") totalLab110109DepBig += dep;
    if (line.asset_code === "110103") totalMach110103DepBig += dep;
    if (line.asset_code === "110401") totalRou110401DepBig += dep;
    if (line.asset_code === "110704") totalIp110704DepBig += dep;
  }

  // 4. Construct Balanced In-Memory Trial Balance (Opening + Monthly Depreciation Period Run)
  const proposedLabels = new Map<string, string>([
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3)`] as const
    ),
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3 مغلق)`] as const
    ),
  ]);

  type TbBucket = {
    code: string;
    name_ar: string;
    source: "BASE_407" | "REV3_DRY_RUN_PROPOSED";
    openDr: bigint;
    openCr: bigint;
    perDr: bigint;
    perCr: bigint;
  };
  const tbMap = new Map<string, TbBucket>();

  function touchBucket(code: string): TbBucket {
    let b = tbMap.get(code);
    if (!b) {
      const baseAcc = base407.get(code);
      b = {
        code,
        name_ar: baseAcc?.name_ar ?? proposedLabels.get(code) ?? code,
        source: baseAcc ? "BASE_407" : "REV3_DRY_RUN_PROPOSED",
        openDr: 0n,
        openCr: 0n,
        perDr: 0n,
        perCr: 0n,
      };
      tbMap.set(code, b);
    }
    return b;
  }

  // Opening Balances: Bank 1,000,000 + Active Gross Assets 1,212,000 = Lease Liab 600,000 (480k + 120k) + Capital 1,612,000
  touchBucket("12010201").openDr += parseDecimalToBigInt("1000000.0000", MONEY_DECIMALS);
  for (const line of depreciationLines) {
    touchBucket(line.asset_code).openDr += parseDecimalToBigInt(line.gross_cost_base, MONEY_DECIMALS);
  }
  touchBucket("210201").openCr += parseDecimalToBigInt("480000.0000", MONEY_DECIMALS);
  touchBucket("220701").openCr += parseDecimalToBigInt("120000.0000", MONEY_DECIMALS);
  touchBucket("311001").openCr += parseDecimalToBigInt("1612000.0000", MONEY_DECIMALS);

  // Period Monthly Depreciation Movements (DR Expense / CR Accum. Dep)
  for (const line of depreciationLines) {
    const depBig = parseDecimalToBigInt(line.monthly_depreciation_base, MONEY_DECIMALS);
    touchBucket(line.dep_expense_code).perDr += depBig;
    touchBucket(line.accum_dep_code).perCr += depBig;
  }

  let tbOpenDr = 0n;
  let tbOpenCr = 0n;
  let tbPerDr = 0n;
  let tbPerCr = 0n;
  let tbEndDr = 0n;
  let tbEndCr = 0n;

  const tbRows: V03TrialBalanceRow[] = Array.from(tbMap.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((b) => {
      const net = b.openDr + b.perDr - (b.openCr + b.perCr);
      const endDr = net > 0n ? net : 0n;
      const endCr = net < 0n ? -net : 0n;
      tbOpenDr += b.openDr;
      tbOpenCr += b.openCr;
      tbPerDr += b.perDr;
      tbPerCr += b.perCr;
      tbEndDr += endDr;
      tbEndCr += endCr;
      return {
        account_code: b.code,
        account_name_ar: b.name_ar,
        source: b.source,
        opening_debit: formatBigIntToDecimal(b.openDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(b.openCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(b.perDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(b.perCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(endDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(endCr, MONEY_DECIMALS),
      };
    });

  // 5. Strict Zero-Movement Audit across ALL 30 Closed / Parent Accounts (1101, 1104, 1107)
  const closedMonitoredCodes = [
    // Vehicles & unused PPE (1101)
    "110104",
    "11019003",
    "550103",
    "110101",
    "110102",
    "11019001",
    "550101",
    "110190",
    // Closed ROU branches & parent (1104)
    "110490",
    "110402",
    "110403",
    "110404",
    "110405",
    "110406",
    "11049002",
    "11049003",
    "11049004",
    "11049005",
    "11049006",
    "55010902",
    "55010903",
    "55010904",
    "55010905",
    "55010906",
    // Closed Investment Property branches & parent (1107)
    "110790",
    "110701",
    "110702",
    "110703",
    "11079001",
    "55010801",
  ] as const;

  const closedAccountChecks = closedMonitoredCodes.map((code) => {
    const b = tbMap.get(code);
    const hasZeroMovement =
      !b || (b.openDr === 0n && b.openCr === 0n && b.perDr === 0n && b.perCr === 0n);
    return {
      account_code: code,
      opening_movement: b ? formatBigIntToDecimal(b.openDr + b.openCr, MONEY_DECIMALS) : "0.0000",
      period_movement: b ? formatBigIntToDecimal(b.perDr + b.perCr, MONEY_DECIMALS) : "0.0000",
      zero_movement_verified: hasZeroMovement,
    };
  });

  // 6. F13 Analytical Dimensions Check Report (All 9 Active Lines + 3 Negative Enforcement Guards)
  const f13PositiveChecks = depreciationLines.map((line) => {
    const res = validateIfmsActivityDimensions({
      cost_center_code: line.cost_center_code,
      activity_code: line.activity_code,
      contract_code: line.contract_code,
      school_code: line.school_code,
      academic_year_code: line.academic_year_code,
    });
    const extraSchoolContractOk =
      !line.activity_code ||
      !["101", "102", "104"].includes(line.activity_code) ||
      Boolean(line.contract_code && line.school_code && line.academic_year_code);
    return {
      line_id: line.line_id,
      asset_code: line.asset_code,
      cost_center: line.cost_center_code,
      activity: line.activity_code ?? "N/A (G&A)",
      valid: res.valid && extraSchoolContractOk,
      errors_ar: res.errors_ar,
    };
  });

  const f13NegDisallowedSchoolOnCc04 = validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "401",
    project_code: "PRJ-000021-PREP",
    school_code: "SCH-000001",
  });
  const f13NegActivityOnGaCc08 = validateIfmsActivityDimensions({
    cost_center_code: "08",
    activity_code: "104",
  });
  const f13NegWrongCcActivityPair = validateIfmsActivityDimensions({
    cost_center_code: "02",
    activity_code: "104",
  });

  // 7. Field Defect & Observations Log: 1102 Intangible Assets Asymmetry (110203 / 110205 / 110206 + 110207 / 110290)
  const fieldObservationsLog: V03FieldObservationItem[] = [];
  const check1102Pairs: readonly [string, string, string, string][] = [
    ["OBS-1102-01", "110203", "550203", "براءات الاختراع"],
    ["OBS-1102-02", "110205", "550205", "العلامات التجارية"],
    ["OBS-1102-03", "110206", "550206", "حقوق الامتياز التجاري"],
  ];

  for (const [obsId, assetCode, expCode, labelAr] of check1102Pairs) {
    const aAcc = base407.get(assetCode);
    const eAcc = base407.get(expCode);
    if (aAcc && eAcc && !aAcc.is_postable && eAcc.is_postable) {
      fieldObservationsLog.push({
        observation_id: obsId,
        group: "1102",
        severity: "ASYMMETRY_MEDIUM",
        affected_codes: [assetCode, expCode],
        asset_postable_in_407: aAcc.is_postable,
        expense_postable_in_407: eAcc.is_postable,
        summary_ar:
          `عدم تماثل في 1102 (${labelAr}): حساب الأصل ${assetCode} مغلق الترحيل (FALSE) بينما مصروف الإطفاء ${expCode} مفتوح للترحيل (TRUE) في دليل الـ 407.` +
          (assetCode === "110205"
            ? " (ملاحظة IAS 38: العلامات التجارية ذات العمر غير المحدد لا تُطفأ وتخضع للاضمحلال عبر 110291 فقط)."
            : ""),
        recommended_action_ar:
          `توحيد إغلاق ${expCode} إلى FALSE في حزمة Rev3 اللاحقة (أو ربطه بأصل مستوفٍ للاعتراف) دون تعديل شجرة الـ 407 حالياً.`,
      });
    }
  }

  const a110207 = base407.get("110207");
  const e550207 = base407.get("550207");
  if (!a110207 && e550207?.is_postable) {
    fieldObservationsLog.push({
      observation_id: "OBS-1102-04",
      group: "1102",
      severity: "STRUCTURAL_GAP",
      affected_codes: ["110207 (MISSING)", "550207"],
      asset_postable_in_407: null,
      expense_postable_in_407: e550207.is_postable,
      summary_ar:
        "فجوة أصل مقابل في 1102: مصروف 550207 (إطفاء التراخيص والحقوق الأخرى) مفتوح للترحيل (TRUE) دون وجود حساب أصل 110207 مقابل في الـ 407 (تقفز الأصول من 110206 إلى 110208 الشهرة).",
      recommended_action_ar:
        "إغلاق 550207 (FALSE) وإضافة 110207 مغلقاً ضمن مراجعة الأصول غير الملموسة في حزمة لاحقة.",
    });
  }

  const a110290 = base407.get("110290");
  if (a110290?.is_postable) {
    fieldObservationsLog.push({
      observation_id: "OBS-1102-05",
      group: "1102",
      severity: "DESIGN_NOTE",
      affected_codes: ["110290", "110291", "110208"],
      asset_postable_in_407: a110290.is_postable,
      expense_postable_in_407: null,
      summary_ar:
        "مجمع الإطفاء 110290 حساب ورقي موحّد (TRUE) دون تفرعات فئوية (11029001..07) مقارنة بتناظر 110190* و110490*؛ مع بقاء 110208 (الشهرة — غير قابلة للإطفاء) و110291 (مجمع الاضمحلال) مستقلّين.",
      recommended_action_ar:
        "تقييم تفريع 11029001..07 وإغلاق الأب 110290 عند استكمال سياسة الأصول غير الملموسة (G-17 / G-48..G-50).",
    });
  }

  return {
    package_version: "v0.3 (COA-CR-FA-2026-12-29) — Trial Close / Dry-Run" as const,
    period_label: "2026-12" as const,
    field_pilot_mode: "PILOT / NON-STATUTORY" as const,
    invariants: {
      gl_posting_executed: false as const,
      live_coa_407_modified: false as const,
      manifest_v0_2_modified: false as const,
      permanent_export_executed: false as const,
      budget_module_enabled: false as const,
      budget_control_enabled: false as const,
      budget_planning_mode: "DISABLED" as const,
      tax_001_preserved: true as const,
      bank_002_preserved: true as const,
      wht_manual_only_preserved: true as const,
      all_pm_conflicts_closed: rev3Matrix.all_pm_conflicts_closed,
    },
    trial_balance: {
      balanced:
        tbOpenDr === tbOpenCr && tbPerDr === tbPerCr && tbEndDr === tbEndCr,
      rows: tbRows,
      totals: {
        opening_debit: formatBigIntToDecimal(tbOpenDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(tbOpenCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(tbPerDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(tbPerCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(tbEndDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(tbEndCr, MONEY_DECIMALS),
      },
    },
    monthly_depreciation_report: {
      lines: depreciationLines,
      totals: {
        total_gross_active_assets_base: formatBigIntToDecimal(totalGrossAssetsBig, MONEY_DECIMALS),
        total_monthly_depreciation_base: formatBigIntToDecimal(totalMonthlyDepBig, MONEY_DECIMALS),
        group_1101_ppe_depreciation_base: formatBigIntToDecimal(totalPpe1101DepBig, MONEY_DECIMALS),
        fa001_110109_lab_depreciation_base: formatBigIntToDecimal(totalLab110109DepBig, MONEY_DECIMALS),
        non_lab_110103_mach_depreciation_base: formatBigIntToDecimal(totalMach110103DepBig, MONEY_DECIMALS),
        group_110401_rou_operational_base: formatBigIntToDecimal(totalRou110401DepBig, MONEY_DECIMALS),
        group_110704_ip_leased_out_base: formatBigIntToDecimal(totalIp110704DepBig, MONEY_DECIMALS),
      },
      mixed_premises_100pct_split_proof: {
        hqSplitProof,
        hqDoubleDepBlockProof,
      },
      fa001_110109_vs_110103_separation_proof: {
        fa001LotAProof,
        fa001LotBProof,
        nonLabMachProof,
        crossPostBlockedLabTo110103,
        crossPostBlockedMachTo110109,
      },
    },
    zero_movement_closed_accounts_check: {
      monitored_count: closedAccountChecks.length,
      all_zero_verified: closedAccountChecks.every((c) => c.zero_movement_verified),
      accounts: closedAccountChecks,
    },
    f13_dimensions_report: {
      positive_lines_checked: f13PositiveChecks.length,
      all_positive_passed: f13PositiveChecks.every((c) => c.valid),
      positive_checks: f13PositiveChecks,
      negative_guards: {
        disallowed_school_on_cc04_od01_blocked: !f13NegDisallowedSchoolOnCc04.valid,
        disallowed_activity_on_ga_cc08_blocked: !f13NegActivityOnGaCc08.valid,
        mismatched_cc_activity_pair_blocked: !f13NegWrongCcActivityPair.valid,
      },
    },
    field_observations_log: fieldObservationsLog,
  };
}

// =============================================================================
// 10. TRIAL CLOSE / DRY-RUN #2 FOR PACKAGE v0.3 (COA-CR-FA-2026-12-29)
//     ADDS TAX & BANK SAMPLE VOUCHERS: TC2-VAT-01, TC2-VAT-02, TC2-WHT-01,
//     TC2-BANK-01 ON TOP OF ROUND 1 — STRICTLY IN MEMORY (PILOT / NON-STATUTORY)
//     GL POSTED = FALSE — ZERO MUTATION TO 407 COA OR SHA256_Manifest v0.2
// =============================================================================
export interface Bank002FxSimulationInput {
  currencyCode: string;
  foreignAmount: string;
  fxRateSource: "CENTRAL_BANK_OF_EGYPT" | "MANUAL_OVERRIDE_WITH_AUDIT_NOTE";
  exchangeRateToEgp: string;
  manualOverrideNote?: string;
  bankChargeAmountBase: string;
  automaticBankChargePostingRequested: boolean;
  manualBankChargeReviewCompleted: boolean;
}

export interface Bank002FxSimulationResult {
  valid: boolean;
  rule_id: "BANK-002";
  disposition:
    | "SIMULATED_FX_TRANSFER_AND_BANK002_MANUAL_REVIEW_NON_POSTING"
    | "BLOCKED_BANK002_AUTO_CHARGE_PROHIBITED"
    | "BLOCKED_FX_CONTROL_VIOLATION";
  gl_posting_executed: false;
  fx_rate_source: "CENTRAL_BANK_OF_EGYPT" | "MANUAL_OVERRIDE_WITH_AUDIT_NOTE";
  manual_fx_override_supported: true;
  egp_equivalent_base: string;
  bank_charge_mode: "MANUAL_FOR_REVIEW_HELD_IN_QUEUE";
  bank_charge_auto_posted: false;
  held_bank_charge_base: string;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateBank002FxAndChargesControl(
  input: Bank002FxSimulationInput
): Bank002FxSimulationResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const fxAmtBig = parseDecimalToBigInt(input.foreignAmount || "0", MONEY_DECIMALS);
  const rateBig = parseDecimalToBigInt(input.exchangeRateToEgp || "0", MONEY_DECIMALS);
  const chargeBig = parseDecimalToBigInt(input.bankChargeAmountBase || "0", MONEY_DECIMALS);
  const egpBig = fxAmtBig > 0n && rateBig > 0n ? (fxAmtBig * rateBig + 5000n) / 10000n : 0n;
  const egpStr = formatBigIntToDecimal(egpBig, MONEY_DECIMALS);
  const chargeStr = formatBigIntToDecimal(chargeBig > 0n ? chargeBig : 0n, MONEY_DECIMALS);

  if (input.automaticBankChargePostingRequested && !input.manualBankChargeReviewCompleted) {
    errors_ar.push(
      "مخالفة BANK-002: عمولات ومصاريف البنك محصورة في مسار (يدوي للمراجعة)؛ يُمنع القيد الآلي غير المراجع للعمولات البنكية."
    );
    errors_en.push(
      "BANK-002 Violation: Bank charges remain strictly MANUAL_FOR_REVIEW; unreviewed automatic bank-charge posting is prohibited."
    );
    return {
      valid: false,
      rule_id: "BANK-002",
      disposition: "BLOCKED_BANK002_AUTO_CHARGE_PROHIBITED",
      gl_posting_executed: false,
      fx_rate_source: input.fxRateSource,
      manual_fx_override_supported: true,
      egp_equivalent_base: egpStr,
      bank_charge_mode: "MANUAL_FOR_REVIEW_HELD_IN_QUEUE",
      bank_charge_auto_posted: false,
      held_bank_charge_base: chargeStr,
      errors_ar,
      errors_en,
    };
  }

  if (fxAmtBig <= 0n || rateBig <= 0n) {
    errors_ar.push("المبلغ بالعملة الأجنبية وسعر الصرف يجب أن يكونا أكبر من صفر.");
    errors_en.push("Foreign amount and FX rate must be strictly positive.");
  }
  if (
    input.fxRateSource === "MANUAL_OVERRIDE_WITH_AUDIT_NOTE" &&
    !(input.manualOverrideNote && input.manualOverrideNote.trim().length >= 4)
  ) {
    errors_ar.push("عند استخدام الإدخال اليدوي لسعر الصرف يلزم توثيق ملاحظة/مرجع السعر.");
    errors_en.push("Manual FX override requires a documented rate reference note.");
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    rule_id: "BANK-002",
    disposition: valid
      ? "SIMULATED_FX_TRANSFER_AND_BANK002_MANUAL_REVIEW_NON_POSTING"
      : "BLOCKED_FX_CONTROL_VIOLATION",
    gl_posting_executed: false,
    fx_rate_source: input.fxRateSource,
    manual_fx_override_supported: true,
    egp_equivalent_base: egpStr,
    bank_charge_mode: "MANUAL_FOR_REVIEW_HELD_IN_QUEUE",
    bank_charge_auto_posted: false,
    held_bank_charge_base: chargeStr,
    errors_ar,
    errors_en,
  };
}

export interface Round2SampleVoucher {
  voucher_id: string;
  test_case_id: "TC2-VAT-01" | "TC2-VAT-02" | "TC2-WHT-01" | "TC2-BANK-01";
  title_ar: string;
  gl_posting_executed: false;
  lines: {
    account_code: string;
    debit_base: string;
    credit_base: string;
    cost_center_code?: string;
    activity_code?: string;
    contract_code?: string;
    school_code?: string;
    academic_year_code?: string;
  }[];
}

export function runRev3V03TrialCloseRound2DryRun() {
  const base407 = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const round1 = runRev3V03TrialCloseDryRun();

  // 1. TC2-VAT-01: Taxable 14% B2B Sale (220401) + Exempt Educational Contract (0%) + Mixed-Line Block
  const tc2Vat01Taxable14 = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "100000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });
  const tc2Vat01ExemptContract = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_EXEMPT_EDUCATION",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "50000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: false,
  });
  const tc2Vat01MixedLineBlock = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: true,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "150000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });

  // 2. TC2-VAT-02: Input VAT on Lab Asset 110109 Purchase (12060701) Isolated from Daily Operations + Ineligible Block
  const tc2Vat02LabAsset110109 = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "FIXED_ASSET_LAB_110109",
    netAmountBase: "60000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });
  const tc2Vat02OperatingCheck = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_MAINTENANCE_SERVICE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "10000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });
  const tc2Vat02IneligibleBlock = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "FIXED_ASSET_LAB_110109",
    netAmountBase: "60000.0000",
    hasCompliantTaxEInvoice: false,
    hasPaymentOrSettlementProof: false,
    linkedToTaxableActivity: true,
  });

  // 3. TC2-WHT-01: Manual-for-Review on 220402 & 12060702 + Block Unreviewed Auto-WHT + Mixed Legal Escalation
  const tc2Wht01ManualReviewPass = simulateTax001WhtControl({
    automaticDeductionRequested: false,
    manuallyReviewedBeforePosting: true,
    isMixedContract: false,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "0.0000",
  });
  const tc2Wht01AutoDeductionBlock = simulateTax001WhtControl({
    automaticDeductionRequested: true,
    manuallyReviewedBeforePosting: false,
    isMixedContract: false,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "0.0000",
  });
  const tc2Wht01MixedLegalEscalation = simulateTax001WhtControl({
    automaticDeductionRequested: false,
    manuallyReviewedBeforePosting: true,
    isMixedContract: true,
    componentsSeparatedByContractOrInvoice: false,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "15000.0000",
  });

  // 4. TC2-BANK-01: FX Transfer (12010202 vs 12010201) at CBE Rate + Manual Override Option + BANK-002 Manual Charges
  const tc2Bank01CbeTransferPass = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "2000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: false,
    manualBankChargeReviewCompleted: true,
  });
  const tc2Bank01ManualFxOverridePass = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "1000.0000",
    fxRateSource: "MANUAL_OVERRIDE_WITH_AUDIT_NOTE",
    exchangeRateToEgp: "50.2500",
    manualOverrideNote: "سعر تحويل بنكي موثّق بإشعار البنك التجاري",
    bankChargeAmountBase: "150.0000",
    automaticBankChargePostingRequested: false,
    manualBankChargeReviewCompleted: true,
  });
  const tc2Bank01AutoChargeBlock = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "2000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: true,
    manualBankChargeReviewCompleted: false,
  });

  // 5. Balanced In-Memory Round 2 Sample Vouchers (ZERO Live GL Writes)
  const round2Vouchers: Round2SampleVoucher[] = [
    {
      voucher_id: "TC2-VCH-01A",
      test_case_id: "TC2-VAT-01",
      title_ar: "فاتورة مبيعات عقود حلول معامل خاضعة 14% على 220401 (TAX-001 — غير مرحّل)",
      gl_posting_executed: false,
      lines: [
        { account_code: "12030101", debit_base: "114000.0000", credit_base: "0.0000" },
        {
          account_code: "420201",
          debit_base: "0.0000",
          credit_base: "100000.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "220401", debit_base: "0.0000", credit_base: "14000.0000" },
      ],
    },
    {
      voucher_id: "TC2-VCH-01B",
      test_case_id: "TC2-VAT-01",
      title_ar: "عقد خدمة تعليمية معفاة 0% مفصول في سطر/فاتورة مستقلة (TAX-001 — غير مرحّل)",
      gl_posting_executed: false,
      lines: [
        { account_code: "12030101", debit_base: "50000.0000", credit_base: "0.0000" },
        {
          account_code: "410102",
          debit_base: "0.0000",
          credit_base: "50000.0000",
          cost_center_code: "01",
          activity_code: "101",
          contract_code: "CTR-000101",
          school_code: "SCH-000008",
          academic_year_code: "AY2026-2027",
        },
      ],
    },
    {
      voucher_id: "TC2-VCH-02",
      test_case_id: "TC2-VAT-02",
      title_ar: "شراء أصل معمل 110109 مع ضريبة مدخلات معزولة 12060701 (TAX-001 — غير مرحّل)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "110109",
          debit_base: "60000.0000",
          credit_base: "0.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "12060701", debit_base: "8400.0000", credit_base: "0.0000" },
        { account_code: "220101", debit_base: "0.0000", credit_base: "68400.0000" },
      ],
    },
    {
      voucher_id: "TC2-VCH-03A",
      test_case_id: "TC2-WHT-01",
      title_ar: "سداد مورد مع خصم وتحصيل مراجع يدوياً 1% على 220402 (غير مرحّل)",
      gl_posting_executed: false,
      lines: [
        { account_code: "220101", debit_base: "68400.0000", credit_base: "0.0000" },
        { account_code: "220402", debit_base: "0.0000", credit_base: "600.0000" },
        { account_code: "12010201", debit_base: "0.0000", credit_base: "67800.0000" },
      ],
    },
    {
      voucher_id: "TC2-VCH-03B",
      test_case_id: "TC2-WHT-01",
      title_ar: "تحصيل عميل مع شهادة خصم من المنبع مراجعة يدوياً 1% على 12060702 (غير مرحّل)",
      gl_posting_executed: false,
      lines: [
        { account_code: "12010201", debit_base: "113000.0000", credit_base: "0.0000" },
        { account_code: "12060702", debit_base: "1000.0000", credit_base: "0.0000" },
        { account_code: "12030101", debit_base: "0.0000", credit_base: "114000.0000" },
      ],
    },
    {
      voucher_id: "TC2-VCH-04",
      test_case_id: "TC2-BANK-01",
      title_ar: "تحويل عملة أجنبية USD 2,000 بسعر البنك المركزي 50.00 إلى 12010202 مقابل 12010201 (BANK-002 عمولات معلّقة للمراجعة اليدوية)",
      gl_posting_executed: false,
      lines: [
        { account_code: "12010202", debit_base: "100000.0000", credit_base: "0.0000" },
        { account_code: "12010201", debit_base: "0.0000", credit_base: "100000.0000" },
      ],
    },
  ];

  // 6. Merge Round 1 Trial Balance + Round 2 Sample Vouchers (Exact BigInt)
  const proposedLabels = new Map<string, string>([
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3)`] as const
    ),
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3 مغلق)`] as const
    ),
  ]);

  type TbAcc = {
    code: string;
    name_ar: string;
    source: "BASE_407" | "REV3_DRY_RUN_PROPOSED";
    openDr: bigint;
    openCr: bigint;
    perDr: bigint;
    perCr: bigint;
  };
  const tbMap = new Map<string, TbAcc>();

  for (const r of round1.trial_balance.rows) {
    tbMap.set(r.account_code, {
      code: r.account_code,
      name_ar: r.account_name_ar,
      source: r.source,
      openDr: parseDecimalToBigInt(r.opening_debit, MONEY_DECIMALS),
      openCr: parseDecimalToBigInt(r.opening_credit, MONEY_DECIMALS),
      perDr: parseDecimalToBigInt(r.period_debit, MONEY_DECIMALS),
      perCr: parseDecimalToBigInt(r.period_credit, MONEY_DECIMALS),
    });
  }

  for (const v of round2Vouchers) {
    let vDr = 0n;
    let vCr = 0n;
    for (const l of v.lines) {
      const dr = parseDecimalToBigInt(l.debit_base, MONEY_DECIMALS);
      const cr = parseDecimalToBigInt(l.credit_base, MONEY_DECIMALS);
      vDr += dr;
      vCr += cr;
      let acc = tbMap.get(l.account_code);
      if (!acc) {
        const baseAcc = base407.get(l.account_code);
        acc = {
          code: l.account_code,
          name_ar: baseAcc?.name_ar ?? proposedLabels.get(l.account_code) ?? l.account_code,
          source: baseAcc ? "BASE_407" : "REV3_DRY_RUN_PROPOSED",
          openDr: 0n,
          openCr: 0n,
          perDr: 0n,
          perCr: 0n,
        };
        tbMap.set(l.account_code, acc);
      }
      acc.perDr += dr;
      acc.perCr += cr;
    }
    if (vDr !== vCr) {
      throw new Error(`Unbalanced Round 2 Dry-Run voucher ${v.voucher_id}: DR=${vDr} CR=${vCr}`);
    }
  }

  let tbOpenDr = 0n;
  let tbOpenCr = 0n;
  let tbPerDr = 0n;
  let tbPerCr = 0n;
  let tbEndDr = 0n;
  let tbEndCr = 0n;

  const updatedTbRows: V03TrialBalanceRow[] = Array.from(tbMap.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((b) => {
      const net = b.openDr + b.perDr - (b.openCr + b.perCr);
      const endDr = net > 0n ? net : 0n;
      const endCr = net < 0n ? -net : 0n;
      tbOpenDr += b.openDr;
      tbOpenCr += b.openCr;
      tbPerDr += b.perDr;
      tbPerCr += b.perCr;
      tbEndDr += endDr;
      tbEndCr += endCr;
      return {
        account_code: b.code,
        account_name_ar: b.name_ar,
        source: b.source,
        opening_debit: formatBigIntToDecimal(b.openDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(b.openCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(b.perDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(b.perCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(endDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(endCr, MONEY_DECIMALS),
      };
    });

  // 7. Re-verify Zero-Movement on ALL 30 Closed Accounts after Round 2 Vouchers
  const closedReChecks = round1.zero_movement_closed_accounts_check.accounts.map((c) => {
    const b = tbMap.get(c.account_code);
    const zero = !b || (b.openDr === 0n && b.openCr === 0n && b.perDr === 0n && b.perCr === 0n);
    return { account_code: c.account_code, zero_movement_verified: zero };
  });

  // 8. Monthly Pre-Close Tax Reconciliation on Round 2 Exact Ledger Balances (TAX-001)
  const round2MonthTaxReconciliation = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: "5600.0000", // 14,000 - 8,400
    vatReturnDeclaredNet: "5600.0000",
    whtPayableLedger220402: "600.0000",
    whtSubmittedFormsTotal: "600.0000",
    whtReceivableLedger12060702: "1000.0000",
    whtReceivedCertificatesTotal: "1000.0000",
    timingDifferenceDocumented: false,
  });

  // 9. F13 Analytical Dimensions Checks on Round 2 Operational Lines (plus Round 1 9/9)
  const round2DimLines = round2Vouchers.flatMap((v) =>
    v.lines
      .filter((l) => Boolean(l.cost_center_code))
      .map((l) => {
        const res = validateIfmsActivityDimensions({
          cost_center_code: l.cost_center_code!,
          activity_code: l.activity_code,
          contract_code: l.contract_code,
          school_code: l.school_code,
          academic_year_code: l.academic_year_code,
        });
        const schoolContractOk =
          !l.activity_code ||
          !["101", "102", "104"].includes(l.activity_code) ||
          Boolean(l.contract_code && l.school_code && l.academic_year_code);
        return {
          voucher_id: v.voucher_id,
          account_code: l.account_code,
          cost_center: l.cost_center_code!,
          activity: l.activity_code ?? "N/A",
          valid: res.valid && schoolContractOk,
        };
      })
  );

  return {
    package_version: "v0.3 (COA-CR-FA-2026-12-29) — Trial Close / Dry-Run #2" as const,
    period_label: "2026-12" as const,
    field_pilot_mode: "PILOT / NON-STATUTORY" as const,
    invariants: round1.invariants,
    round1_preserved: {
      round1_trial_balance_ending: round1.trial_balance.totals.ending_debit,
      round1_monthly_depreciation: round1.monthly_depreciation_report.totals.total_monthly_depreciation_base,
      fa001_110109_vs_110103_separated: true as const,
      hq_split_100pct_110401_110704_verified:
        round1.monthly_depreciation_report.mixed_premises_100pct_split_proof.hqSplitProof.valid,
    },
    round2_sample_controls: {
      tc2_vat_01: {
        taxable_14_220401: tc2Vat01Taxable14,
        exempt_contract_0pct: tc2Vat01ExemptContract,
        mixed_line_block: tc2Vat01MixedLineBlock,
      },
      tc2_vat_02: {
        lab_asset_110109_input_vat_12060701: tc2Vat02LabAsset110109,
        daily_operating_input_vat_separate: tc2Vat02OperatingCheck,
        ineligible_input_vat_block: tc2Vat02IneligibleBlock,
      },
      tc2_wht_01: {
        manual_review_pass: tc2Wht01ManualReviewPass,
        auto_deduction_block: tc2Wht01AutoDeductionBlock,
        mixed_contract_legal_escalation: tc2Wht01MixedLegalEscalation,
      },
      tc2_bank_01: {
        cbe_fx_transfer_pass: tc2Bank01CbeTransferPass,
        manual_fx_override_pass: tc2Bank01ManualFxOverridePass,
        auto_bank_charge_block: tc2Bank01AutoChargeBlock,
      },
      month_close_tax_reconciliation: round2MonthTaxReconciliation,
    },
    round2_vouchers: round2Vouchers,
    updated_trial_balance: {
      balanced: tbOpenDr === tbOpenCr && tbPerDr === tbPerCr && tbEndDr === tbEndCr,
      rows: updatedTbRows,
      totals: {
        opening_debit: formatBigIntToDecimal(tbOpenDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(tbOpenCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(tbPerDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(tbPerCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(tbEndDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(tbEndCr, MONEY_DECIMALS),
      },
    },
    zero_movement_closed_accounts_check: {
      monitored_count: closedReChecks.length,
      all_zero_verified: closedReChecks.every((c) => c.zero_movement_verified),
    },
    f13_dimensions_report: {
      round1_lines_passed: round1.f13_dimensions_report.positive_lines_checked,
      round2_lines_checked: round2DimLines.length,
      total_positive_lines_checked:
        round1.f13_dimensions_report.positive_lines_checked + round2DimLines.length,
      all_positive_passed:
        round1.f13_dimensions_report.all_positive_passed &&
        round2DimLines.every((d) => d.valid),
      round2_checks: round2DimLines,
      negative_guards: round1.f13_dimensions_report.negative_guards,
    },
    field_observations_log: round1.field_observations_log, // OBS-1102-01..05 preserved for Rev4 gate
  };
}

// =============================================================================
// 11. REV4 GATE DRY-RUN SIMULATION (IN-MEMORY REVIEW DRAFT ONLY)
//     COVERS:
//       A) 1102 Intangible Assets Review Draft (OBS-1102-01..05 — IAS 38)
//       B) 1103 Projects Under Construction (CIP) Readiness Transfer Control (G-17 / G-50)
//       C) 110890 ECL Sufficiency Review across 1105 / 1106 / 1108 (IFRS 9 / IAS 36 / IAS 12)
//     STRICTLY PILOT / NON-STATUTORY — GL POSTED = FALSE
//     ZERO MUTATION TO 01_COA_Master_Current.xlsx OR SHA256_Manifest v0.2
//     ZERO PERMANENT EXPORT OR FILE WRITE
// =============================================================================
export interface Cip1103TransferControlInput {
  sourceCipAccountCode: string;
  targetFinalAssetAccountCode: string;
  amountBase: string;
  readinessCertificateRef: string;
  cfoTransferApprovalPassed: boolean;
  preparerUserId: string;
  approverUserId: string;
  ias38RecognitionCriteriaMet?: boolean;
  targetAccountOpenInSimulation: boolean;
}

export interface Cip1103TransferControlResult {
  valid: boolean;
  disposition:
    | "SIMULATED_CIP_1103_TRANSFER_READY_NON_POSTING"
    | "BLOCKED_CIP_PARENT_ACCOUNT_W02_W06"
    | "BLOCKED_CIP_DIRECT_ADVANCE_CAPITALIZATION"
    | "BLOCKED_CIP_MISSING_READINESS_CERTIFICATE_G50"
    | "BLOCKED_CIP_IAS38_CRITERIA_UNMET"
    | "BLOCKED_CIP_TARGET_ACCOUNT_CLOSED"
    | "BLOCKED_CIP_CONTROL_VIOLATION";
  gl_posting_executed: false;
  preview_debit: string | null;
  preview_credit: string | null;
  amount_base: string;
  errors_ar: string[];
  errors_en: string[];
}

export function simulateCip1103ReadinessTransferControl(
  input: Cip1103TransferControlInput
): Cip1103TransferControlResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const src = input.sourceCipAccountCode.trim();
  const tgt = input.targetFinalAssetAccountCode.trim();
  const amtBig = parseDecimalToBigInt(input.amountBase || "0", MONEY_DECIMALS);
  const amtStr = formatBigIntToDecimal(amtBig > 0n ? amtBig : 0n, MONEY_DECIMALS);

  // 1. Block non-postable parent CIP accounts (1103, 110301, 110302) per W-02/W-06
  if (src === "1103" || src === "110301" || src === "110302") {
    errors_ar.push(
      `محظور (W-02/W-06 / G-01): الحساب ${src} حساب أب غير قابل للترحيل؛ يلزم التحويل من حساب CIP تفصيلي نشط (11030101..06 أو 11030201).`
    );
    errors_en.push(`BLOCKED (W-02/W-06 / G-01): ${src} is a non-postable parent CIP account.`);
    return {
      valid: false,
      disposition: "BLOCKED_CIP_PARENT_ACCOUNT_W02_W06",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      amount_base: amtStr,
      errors_ar,
      errors_en,
    };
  }

  // 2. Block direct capitalization from Advance CIP accounts (11030105 / 11030202) without execution settlement
  if (src === "11030105" || src === "11030202") {
    errors_ar.push(
      `مخالفة ضابط CIP (G-17): الحساب ${src} مخصص للدفعات المقدمة فقط؛ يُمنع رسملته مباشرة كأصل ثابت/غير ملموس قبل تسويته على بند المشروع التنفيذي واستلام الأصل جاهزاً.`
    );
    errors_en.push(
      `CIP Control (G-17): Advance account ${src} cannot be directly capitalized prior to execution settlement and readiness certification.`
    );
    return {
      valid: false,
      disposition: "BLOCKED_CIP_DIRECT_ADVANCE_CAPITALIZATION",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      amount_base: amtStr,
      errors_ar,
      errors_en,
    };
  }

  // 3. Mandatory Readiness Certificate (G-50) — no automatic capitalization on project close
  if (!input.readinessCertificateRef.trim()) {
    errors_ar.push(
      "مخالفة ضابط الجاهزية (G-50 / G-17): يُمنع التحويل من 1103 (مشروعات تحت التنفيذ) إلى 1101 أو 1102 دون شهادة جاهزية للاستخدام (Available-for-Use Certificate)."
    );
    errors_en.push(
      "Readiness Gate (G-50 / G-17): CIP transfer from 1103 requires an approved Available-for-Use readiness certificate."
    );
    return {
      valid: false,
      disposition: "BLOCKED_CIP_MISSING_READINESS_CERTIFICATE_G50",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      amount_base: amtStr,
      errors_ar,
      errors_en,
    };
  }

  // 4. IAS 38 capitalization check for Intangible CIP (11030201 -> 1102*)
  if (src.startsWith("110302") && !input.ias38RecognitionCriteriaMet) {
    errors_ar.push(
      "مخالفة IAS 38 (Update 93 / G-17): يُمنع تحويل تكاليف التطوير 11030201 إلى 1102 دون توثيق استيفاء معايير الاعتراف الستة وفق IAS 38."
    );
    errors_en.push(
      "IAS 38 Violation (Update 93 / G-17): Transfer from 11030201 to 1102 requires documented IAS 38 recognition criteria."
    );
    return {
      valid: false,
      disposition: "BLOCKED_CIP_IAS38_CRITERIA_UNMET",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      amount_base: amtStr,
      errors_ar,
      errors_en,
    };
  }

  // 5. Target account must be open (not closed like 110104 or 110102 or 110203)
  if (!input.targetAccountOpenInSimulation) {
    errors_ar.push(
      `حساب الأصل الهدف (${tgt}) مغلق الترحيل حالياً (FALSE)؛ يُمنع التحويل إليه قبل قرار تفعيل الحساب.`
    );
    errors_en.push(`Target asset account (${tgt}) is currently closed (posting_allowed=false).`);
    return {
      valid: false,
      disposition: "BLOCKED_CIP_TARGET_ACCOUNT_CLOSED",
      gl_posting_executed: false,
      preview_debit: null,
      preview_credit: null,
      amount_base: amtStr,
      errors_ar,
      errors_en,
    };
  }

  // 6. SoD & CFO transfer approval + positive amount + valid Tangible/Intangible domain alignment
  if (!input.cfoTransferApprovalPassed) {
    errors_ar.push("يلزم اعتماد المدير المالي/الإدارة المالية للتحويل من مشروعات تحت التنفيذ 1103.");
    errors_en.push("Formal CFO / Finance transfer approval is required for 1103 CIP transfer.");
  }
  if (
    !input.preparerUserId.trim() ||
    !input.approverUserId.trim() ||
    input.preparerUserId.trim().toLowerCase() === input.approverUserId.trim().toLowerCase()
  ) {
    errors_ar.push("مخالفة فصل المهام (SoD): معدّ قيد التحويل من 1103 يجب أن يختلف عن المعتمِد.");
    errors_en.push("SoD Violation: CIP transfer preparer must differ from approver.");
  }
  if (src.startsWith("110301") && !tgt.startsWith("1101")) {
    errors_ar.push("مشروعات الأصول الملموسة 110301* تُحوّل حصراً إلى فئة الأصول الثابتة 1101*.");
    errors_en.push("Tangible CIP 110301* must transfer strictly into PPE 1101*.");
  }
  if (src.startsWith("110302") && !tgt.startsWith("1102")) {
    errors_ar.push("مشروعات الأصول غير الملموسة 110302* تُحوّل حصراً إلى الأصول غير الملموسة 1102*.");
    errors_en.push("Intangible CIP 110302* must transfer strictly into Intangible Assets 1102*.");
  }
  if (amtBig <= 0n) {
    errors_ar.push("قيمة التحويل من 1103 يجب أن تكون أكبر من صفر.");
    errors_en.push("CIP transfer amount must be strictly positive.");
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    disposition: valid
      ? "SIMULATED_CIP_1103_TRANSFER_READY_NON_POSTING"
      : "BLOCKED_CIP_CONTROL_VIOLATION",
    gl_posting_executed: false,
    preview_debit: valid ? tgt : null,
    preview_credit: valid ? src : null,
    amount_base: amtStr,
    errors_ar,
    errors_en,
  };
}

export interface Group1105ImpairmentGuardResult {
  allowed: boolean;
  disposition:
    | "BLOCKED_110890_PROHIBITED_FOR_1105"
    | "BLOCKED_110591_CLOSED_IN_REV4_DRY_RUN"
    | "BLOCKED_UNSUPPORTED_1105_CONTRA";
  gl_posting_executed: false;
  message_ar: string;
  message_en: string;
}

export function simulateGroup1105ImpairmentGuard(
  investmentAccountCode: string,
  contraAccountCode: string
): Group1105ImpairmentGuardResult {
  const inv = investmentAccountCode.trim();
  const contra = contraAccountCode.trim();
  if (contra === "110890") {
    return {
      allowed: false,
      disposition: "BLOCKED_110890_PROHIBITED_FOR_1105",
      gl_posting_executed: false,
      message_ar:
        `محظور (REV4-FIN-01 / IAS 36): يُمنع استخدام مخصص خسائر الائتمان 110890 (الخاص بـ 1108 — IFRS 9) مع الاستثمارات طويلة الأجل ${inv} (مجموعة 1105).`,
      message_en:
        `BLOCKED (REV4-FIN-01 / IAS 36): IFRS 9 ECL account 110890 is strictly prohibited for Long-Term Investments ${inv} (Group 1105).`,
    };
  }
  if (contra === "110591") {
    return {
      allowed: false,
      disposition: "BLOCKED_110591_CLOSED_IN_REV4_DRY_RUN",
      gl_posting_executed: false,
      message_ar:
        "الحساب المقترح 110591 (مجمع خسائر اضمحلال الاستثمارات طويلة الأجل — contra, Credit) مُدرج لسد فجوة REV4-FIN-01 ومغلق الترحيل (posting_allowed = FALSE) لحين توفر دليل اضمحلال معتمد وفق IAS 36.",
      message_en:
        "Proposed 110591 (Accumulated Impairment Losses – Long-Term Investments, contra Credit) closes REV4-FIN-01 and remains posting_allowed=FALSE pending approved IAS 36 impairment evidence.",
    };
  }
  return {
    allowed: false,
    disposition: "BLOCKED_UNSUPPORTED_1105_CONTRA",
    gl_posting_executed: false,
    message_ar: `الحساب المقابل (${contra}) غير معتمد لاضمحلال الاستثمارات طويلة الأجل (${inv}).`,
    message_en: `Contra account (${contra}) is not approved for Long-Term Investments (${inv}).`,
  };
}

export const IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT = {
  gate_id: "REV4-GATE-DRY-RUN-2026-12-30" as const,
  package_ref: "v0.3 / COA-CR-FA-2026-12-29" as const,
  status: "REV4_DECISIONS_LOCKED_IN_DRY_RUN_ONLY" as const,
  field_pilot_mode: "PILOT / NON-STATUTORY" as const,
  invariants: {
    gl_posting_executed: false as const,
    live_coa_407_modified: false as const,
    manifest_v0_2_modified: false as const,
    permanent_export_executed: false as const,
    budget_module_enabled: false as const,
    budget_control_enabled: false as const,
    budget_planning_mode: "DISABLED" as const,
    round1_and_round2_preserved: true as const,
    tax_001_bank_002_wht_preserved: true as const,
  },
  // A) 1102 Intangible Assets Review Draft (OBS-1102-01..05)
  group_1102_review_draft: {
    active_amortizable_pairs: [
      { asset: "110201", expense: "550201", proposed_option_a_accum: "11029001", label_ar: "البرامج والتطبيقات", rev4_target_posting_allowed: true as const },
      { asset: "110202", expense: "550202", proposed_option_a_accum: "11029002", label_ar: "تراخيص استخدام البرامج", rev4_target_posting_allowed: true as const },
      { asset: "110204", expense: "550204", proposed_option_a_accum: "11029004", label_ar: "حقوق التأليف والنشر", rev4_target_posting_allowed: true as const },
    ] as const,
    proposed_closed_unused_pairs: [
      {
        obs_id: "OBS-1102-01" as const,
        asset: "110203",
        expense: "550203",
        proposed_option_a_accum: "11029003",
        label_ar: "براءات الاختراع",
        rev4_target_posting_allowed: false as const,
      },
      {
        obs_id: "OBS-1102-02" as const,
        asset: "110205",
        expense: "550205",
        proposed_option_a_accum: "11029005",
        label_ar: "العلامات التجارية (مع ملاحظة IAS 38 العمر غير المحدد -> اضمحلال 110291)",
        rev4_target_posting_allowed: false as const,
      },
      {
        obs_id: "OBS-1102-03" as const,
        asset: "110206",
        expense: "550206",
        proposed_option_a_accum: "11029006",
        label_ar: "حقوق الامتياز التجاري",
        rev4_target_posting_allowed: false as const,
      },
      {
        obs_id: "OBS-1102-04" as const,
        asset: "110207",
        asset_status: "PROPOSED_REV4_ADDITION_CLOSED" as const,
        expense: "550207",
        proposed_option_a_accum: "11029007",
        label_ar: "تراخيص وحقوق أخرى (معالجة فجوة 110207 مقابل 550207)",
        rev4_target_posting_allowed: false as const,
      },
    ] as const,
    non_amortizable_and_impairment: {
      goodwill: { code: "110208", amortizable: false as const, impairment_account: "110291", standard: "IFRS 3 / IAS 38" as const },
      impairment_contra: { code: "110291", rule: "INDEPENDENT_IMPAIRMENT_CONTRA_NO_MERGE" as const, rev4_target_posting_allowed: true as const },
    },
    accum_110290_split_evaluation_obs_05: {
      obs_id: "OBS-1102-05" as const,
      current_status_in_407: "SINGLE_POSTABLE_LEAF_TRUE" as const,
      option_a_recommended: {
        id: "OPTION_A_SPLIT_11029001_TO_11029007" as const,
        parent_110290_becomes_closed: true as const,
        active_children_true: ["11029001", "11029002", "11029004"] as const,
        closed_children_false: ["11029003", "11029005", "11029006", "11029007"] as const,
        rationale_ar: "توحيد منهج التناظر الثلاثي 1-إلى-1-إلى-1 مع 110190* و110490* وفصل مجمع كل فئة بوضوح في الإفصاحات.",
      },
      option_b_interim: {
        id: "OPTION_B_RETAIN_SINGLE_110290_WITH_SUBLEDGER" as const,
        parent_110290_stays_true: true as const,
        rationale_ar: "الإبقاء المؤقت على 110290 موحّداً مع التتبع التحليلي في سجل الأصول غير الملموسة لحين توسع الفئات النشطة.",
      },
      decision_state: "OPTION_A_APPROVED_IN_REV4_DRY_RUN" as const,
    },
  },
  rev4_proposed_additions_in_memory: {
    active_true: [
      { code: "11029001", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء البرامج والتطبيقات", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: true as const },
      { code: "11029002", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء تراخيص استخدام البرامج", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: true as const },
      { code: "11029004", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء حقوق التأليف والنشر", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: true as const },
    ] as const,
    closed_false: [
      { code: "110207", parent_code: "1102", level: 4 as const, name_ar: "تراخيص وحقوق أخرى", is_contra: false as const, normal_balance: "debit" as const, rev4_posting_allowed: false as const },
      { code: "11029003", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء براءات الاختراع", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: false as const },
      { code: "11029005", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء العلامات التجارية", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: false as const },
      { code: "11029006", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء حقوق الامتياز التجاري", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: false as const },
      { code: "11029007", parent_code: "110290", level: 5 as const, name_ar: "مجمع إطفاء التراخيص والحقوق الأخرى", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: false as const },
      { code: "110591", parent_code: "1105", level: 4 as const, name_ar: "مجمع خسائر اضمحلال الاستثمارات طويلة الأجل", is_contra: true as const, normal_balance: "credit" as const, rev4_posting_allowed: false as const },
    ] as const,
  },
  // B) 1103 CIP Readiness Transfer Policy (G-17 / G-50)
  group_1103_cip_transfer_policy: {
    protected_non_postable_parents: ["1103", "110301", "110302"] as const,
    advance_accounts_no_direct_capitalization: ["11030105", "11030202"] as const,
    no_depreciation_or_amortization_in_cip: true as const,
    no_auto_capitalization_on_project_close: true as const,
    mandatory_gates: ["G-01", "G-17", "G-50", "Update 93"] as const,
    tangible_routes: [
      { source: "11030101", target: "110102", note_ar: "مباني تحت الإنشاء -> 110102 (يتطلب فتح 110102 عند الجاهزية)" },
      { source: "11030102", target: "110102", note_ar: "منشآت وبنية تحتية -> 110102 (يتطلب فتح 110102 عند الجاهزية)" },
      { source: "11030103", target: "110103 / 110109", note_ar: "آلات ومعدات تحت التركيب -> 110103 (غير معملية) أو 110109 (معامل FA-001)" },
      { source: "11030104", target: "110105 / 110107", note_ar: "أثاث وتجهيزات تحت التجهيز -> 110105 أو 110107" },
      { source: "11030106", target: "1101*", note_ar: "أصول ملموسة أخرى -> فئة الأصل التفصيلية المفتوحة والموثّقة" },
    ] as const,
    intangible_routes: [
      { source: "11030201", target: "110201", note_ar: "تكاليف تطوير البرامج والمنصات -> 110201 بعد تحقق شروط IAS 38 الستة وشهادة الجاهزية (G-50)" },
    ] as const,
  },
  // C) 110890 ECL Sufficiency Review across 1105 / 1106 / 1108
  group_1105_1106_1108_ecl_review: {
    group_1108_long_term_financial_assets: {
      asset_codes: ["110801", "110802", "110803", "110804", "110805"] as const,
      ecl_allowance_code: "110890" as const,
      standard: "IFRS 9 (ECL)" as const,
      sufficiency_verdict: "SUFFICIENT_WITH_SUBLEDGER_SPLIT_AND_PENDING_PNL_ECL_EXPENSE_G30_G42" as const,
      summary_ar:
        "110890 (مخصص خسائر الائتمان المتوقعة للأصول المالية طويلة الأجل — نشط وقابل للترحيل) كافٍ لتغطية 110801–110805 مع الفصل التحليلي حسب الأداة والطرف؛ ويظل ترحيل مصروف ECL في قائمة الدخل معلّقاً لحين اعتماد حساب المصروف والمنهجية (G-30 / G-42).",
    },
    group_1105_long_term_investments: {
      asset_codes: ["110501", "110502", "110503", "110504"] as const,
      can_use_110890: false as const,
      standard: "IAS 27 / IAS 28 / IAS 36 / IFRS 9 (Equity)" as const,
      gap_id: "REV4-FIN-01" as const,
      gap_status: "CLOSED_IN_REV4_DRY_RUN" as const,
      proposed_rev4_account: {
        code: "110591" as const,
        parent_code: "1105" as const,
        level: 4 as const,
        name_ar: "مجمع خسائر اضمحلال الاستثمارات طويلة الأجل",
        name_en: "Accumulated Impairment Losses – Long-Term Investments",
        is_contra: true as const,
        normal_balance: "credit" as const,
        rev4_posting_allowed: false as const,
        resolves: ["REV4-FIN-01"] as const,
      },
      summary_ar:
        "تم سد فجوة REV4-FIN-01 في محاكاة Rev4 بإدراج 110591 (مجمع خسائر اضمحلال الاستثمارات طويلة الأجل — contra, Credit، مغلق الترحيل posting_allowed = FALSE) مع التأكيد القاطع على منع استخدام 110890 مع مجموعة 1105.",
    },
    group_1106_deferred_tax_assets: {
      asset_codes: ["110601", "110602", "110603", "110604"] as const,
      can_use_110890: false as const,
      standard: "IAS 12 (Income Taxes)" as const,
      sufficiency_verdict: "NOT_APPLICABLE_DIRECT_CARRYING_AMOUNT_ADJUSTMENT_PER_IAS12" as const,
      summary_ar:
        "يُمنع مطلقاً استخدام 110890 لـ 1106: الأصول الضريبية المؤجلة لا تخضع لـ IFRS 9 ECL وإنما يُراجع استردادها وتُخفّض مباشرة مقابل ضريبة الدخل المؤجلة وفق IAS 12.",
    },
  },
} as const;

export function evaluateRev4GateDryRun() {
  const base407 = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const round2 = runRev3V03TrialCloseRound2DryRun();

  // 1. Verify all 1102 OBS-1102-01..05 items are mapped in Rev4 Review Draft (in memory ONLY)
  const rev4ObsCovered = [
    ...IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.proposed_closed_unused_pairs.map(
      (p) => p.obs_id
    ),
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.accum_110290_split_evaluation_obs_05
      .obs_id,
  ];

  // Build pure in-memory Rev4 Option-A overlay for 1102 to verify 7/7 3-way symmetry (3 active + 4 closed)
  const rev41102Overlay = new Map<string, boolean>();
  for (const p of IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.active_amortizable_pairs) {
    rev41102Overlay.set(p.asset, true);
    rev41102Overlay.set(p.proposed_option_a_accum, true);
    rev41102Overlay.set(p.expense, true);
  }
  for (const p of IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.proposed_closed_unused_pairs) {
    rev41102Overlay.set(p.asset, false);
    rev41102Overlay.set(p.proposed_option_a_accum, false);
    rev41102Overlay.set(p.expense, false);
  }
  rev41102Overlay.set("110290", false); // Parent closed in Option A

  const rev41102OptionASymmetryVerified =
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.active_amortizable_pairs.every(
      (p) =>
        rev41102Overlay.get(p.asset) === true &&
        rev41102Overlay.get(p.proposed_option_a_accum) === true &&
        rev41102Overlay.get(p.expense) === true
    ) &&
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.proposed_closed_unused_pairs.every(
      (p) =>
        rev41102Overlay.get(p.asset) === false &&
        rev41102Overlay.get(p.proposed_option_a_accum) === false &&
        rev41102Overlay.get(p.expense) === false
    ) &&
    rev41102Overlay.get("110290") === false;

  // 2. Run 1103 CIP Readiness Transfer Control Tests (Positive & Negative — GL Posted = FALSE)
  const cipTangibleTo110109Pass = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030103",
    targetFinalAssetAccountCode: "110109",
    amountBase: "95000.0000",
    readinessCertificateRef: "CERT-READY-2026-12-01",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    targetAccountOpenInSimulation: true,
  });
  const cipIntangibleTo110201Pass = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030201",
    targetFinalAssetAccountCode: "110201",
    amountBase: "140000.0000",
    readinessCertificateRef: "CERT-SW-IAS38-2026-12-02",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    ias38RecognitionCriteriaMet: true,
    targetAccountOpenInSimulation: true,
  });
  const cipParent110301Block = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "110301",
    targetFinalAssetAccountCode: "110103",
    amountBase: "50000.0000",
    readinessCertificateRef: "CERT-ERR-01",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    targetAccountOpenInSimulation: true,
  });
  const cipAdvanceDirectCapBlock = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030105",
    targetFinalAssetAccountCode: "110103",
    amountBase: "40000.0000",
    readinessCertificateRef: "CERT-ERR-02",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    targetAccountOpenInSimulation: true,
  });
  const cipMissingReadinessCertBlock = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030103",
    targetFinalAssetAccountCode: "110109",
    amountBase: "95000.0000",
    readinessCertificateRef: "",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    targetAccountOpenInSimulation: true,
  });
  const cipMissingIas38Block = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030201",
    targetFinalAssetAccountCode: "110201",
    amountBase: "140000.0000",
    readinessCertificateRef: "CERT-SW-NO-IAS38",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    ias38RecognitionCriteriaMet: false,
    targetAccountOpenInSimulation: true,
  });
  const cipClosedTarget110102Block = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030101",
    targetFinalAssetAccountCode: "110102",
    amountBase: "300000.0000",
    readinessCertificateRef: "CERT-BLDG-01",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    targetAccountOpenInSimulation: false,
  });

  // 3. Verify 1105 (including proposed 110591 FALSE contra/Credit), 1106, 1108 & 110890
  const all1108AssetsPostable = IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review.group_1108_long_term_financial_assets.asset_codes.every(
    (c) => Boolean(base407.get(c)?.is_active && base407.get(c)?.is_postable)
  );
  const acc110890 = base407.get("110890");
  const acc110591Base = base407.get("110591");
  const proposed110591 =
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review
      .group_1105_long_term_investments.proposed_rev4_account;
  const guard1105Using110890 = simulateGroup1105ImpairmentGuard("110501", "110890");
  const guard1105Using110591Closed = simulateGroup1105ImpairmentGuard("110501", "110591");
  const all1105AssetsPostable = IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review.group_1105_long_term_investments.asset_codes.every(
    (c) => Boolean(base407.get(c)?.is_active && base407.get(c)?.is_postable)
  );
  const all1106AssetsPostable = IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review.group_1106_deferred_tax_assets.asset_codes.every(
    (c) => Boolean(base407.get(c)?.is_active && base407.get(c)?.is_postable)
  );

  // Combined in-memory simulated account count (407 base + 11 Rev3 + 9 Rev4 = 427 in memory ONLY)
  const rev3AdditionsCount =
    IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active.length +
    IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed.length;
  const rev4AdditionsCount =
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.active_true.length +
    IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.closed_false.length;
  const combinedRev4SimulatedCount = FINAL_APPROVED_COA.length + rev3AdditionsCount + rev4AdditionsCount;

  const rev4Fin01ClosedInDryRun = Boolean(
    !acc110591Base &&
      proposed110591.code === "110591" &&
      proposed110591.is_contra &&
      proposed110591.normal_balance === "credit" &&
      proposed110591.rev4_posting_allowed === false &&
      guard1105Using110890.disposition === "BLOCKED_110890_PROHIBITED_FOR_1105" &&
      guard1105Using110591Closed.disposition === "BLOCKED_110591_CLOSED_IN_REV4_DRY_RUN"
  );

  return {
    gate_id: IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.gate_id,
    package_ref: IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.package_ref,
    status: IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.status,
    field_pilot_mode: IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.field_pilot_mode,
    invariants: {
      ...IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.invariants,
      base_coa_407_count: FINAL_APPROVED_COA.length,
      rev4_proposed_additions_count: rev4AdditionsCount,
      combined_rev4_simulated_account_count: combinedRev4SimulatedCount, // 407 + 11 + 9 = 427 in memory ONLY
      round1_tb_preserved: round2.round1_preserved.round1_trial_balance_ending === "2232600.0000",
      round2_tb_preserved: round2.updated_trial_balance.totals.ending_debit === "2397200.0000",
      closed_30_accounts_zero_preserved: round2.zero_movement_closed_accounts_check.all_zero_verified,
    },
    group_1102_evaluation: {
      obs_ids_covered: rev4ObsCovered,
      all_5_obs_addressed_in_review_draft: rev4ObsCovered.length === 5,
      option_a_locked:
        IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft
          .accum_110290_split_evaluation_obs_05.decision_state ===
        "OPTION_A_APPROVED_IN_REV4_DRY_RUN",
      option_a_7_class_3way_symmetry_verified: rev41102OptionASymmetryVerified,
      goodwill_110208_non_amortizable_and_impairment_110291_independent: Boolean(
        base407.get("110208")?.is_postable &&
          base407.get("110291")?.is_postable &&
          base407.get("110291")?.is_contra
      ),
    },
    group_1103_cip_control_checks: {
      cipTangibleTo110109Pass,
      cipIntangibleTo110201Pass,
      cipParent110301Block,
      cipAdvanceDirectCapBlock,
      cipMissingReadinessCertBlock,
      cipMissingIas38Block,
      cipClosedTarget110102Block,
    },
    group_1105_1106_1108_review_checks: {
      all_1108_assets_active_postable: all1108AssetsPostable,
      ecl_110890_active_postable_contra: Boolean(
        acc110890?.is_active && acc110890?.is_postable && acc110890?.is_contra
      ),
      all_1105_assets_active_postable: all1105AssetsPostable,
      impairment_110591_absent_in_base_407: !acc110591Base,
      impairment_110591_added_closed_in_rev4_dry_run: rev4Fin01ClosedInDryRun,
      rev4_fin_01_status: rev4Fin01ClosedInDryRun ? ("CLOSED_IN_REV4_DRY_RUN" as const) : ("OPEN" as const),
      guard_1105_using_110890: guard1105Using110890,
      guard_1105_using_110591_closed: guard1105Using110591Closed,
      all_1106_assets_active_postable: all1106AssetsPostable,
      ecl_110890_prohibited_for_1105_and_1106:
        !IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review
          .group_1105_long_term_investments.can_use_110890 &&
        !IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1105_1106_1108_ecl_review
          .group_1106_deferred_tax_assets.can_use_110890,
    },
    ready_for_trial_close_3_uat:
      rev41102OptionASymmetryVerified &&
      rev4Fin01ClosedInDryRun &&
      cipTangibleTo110109Pass.valid &&
      cipIntangibleTo110201Pass.valid &&
      round2.updated_trial_balance.balanced &&
      round2.zero_movement_closed_accounts_check.all_zero_verified,
  };
}

// =============================================================================
// 12. TRIAL CLOSE #3 / UAT FOR PACKAGE v0.3 / COA-CR-FA-2026-12-29 + REV4 LOCKED
//     MODE: PILOT / NON-STATUTORY — STRICTLY IN MEMORY (GL POSTED = FALSE)
//     INCLUDES:
//       - Full Preservation of Trial Close #1 & #2 + Locked Rev4 Decisions
//       - Option A Intangible Amortization (110201/02/04 -> 11029001/02/04 & 550201/02/04)
//       - 1103 CIP Readiness Transfers (Positive G-50/IAS 38/SoD + Negative Blocks)
//       - 44 / 44 Zero-Movement Audit (30 R1/R2 + 13 Closed 1102 + 110591)
//       - Unified Trial Balance + Unofficial Balance Sheet, Income Statement & Cash Flow
//       - F13 Dimensions Report (17/17 Positive + 3/3 Negative)
//     ZERO MUTATION TO 01_COA_Master_Current.xlsx OR SHA256_Manifest v0.2
//     ZERO PERMANENT EXPORT OR FILE WRITE
// =============================================================================
export interface Round3UatVoucher {
  voucher_id: string;
  scenario_tag: "UAT3-AMORT-OPTION-A" | "UAT3-CIP-1103-READY";
  title_ar: string;
  gl_posting_executed: false;
  lines: {
    account_code: string;
    debit_base: string;
    credit_base: string;
    cost_center_code?: string;
    activity_code?: string;
    contract_code?: string;
    school_code?: string;
    academic_year_code?: string;
    project_code?: string;
  }[];
}

export function runRev3V03TrialCloseRound3UatDryRun() {
  const base407 = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const round1 = runRev3V03TrialCloseDryRun();
  const round2 = runRev3V03TrialCloseRound2DryRun();
  const rev4 = evaluateRev4GateDryRun();

  // 1. Additional UAT #3 Negative CIP Block for 11030202 (Intangible Advance Direct Capitalization)
  const cipIntangibleAdvance11030202Block = simulateCip1103ReadinessTransferControl({
    sourceCipAccountCode: "11030202",
    targetFinalAssetAccountCode: "110201",
    amountBase: "35000.0000",
    readinessCertificateRef: "CERT-ERR-ADV-INTANG",
    cfoTransferApprovalPassed: true,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    ias38RecognitionCriteriaMet: true,
    targetAccountOpenInSimulation: true,
  });

  // 2. Round 3 UAT Vouchers (Option A Intangible Amortization + 1103 CIP Readiness Transfers)
  const round3Vouchers: Round3UatVoucher[] = [
    {
      voucher_id: "UAT3-AMORT-01",
      scenario_tag: "UAT3-AMORT-OPTION-A",
      title_ar: "إطفاء شهري بالخيار أ — البرامج والتطبيقات 110201 (120,000 / 60 شهراً)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "550201",
          debit_base: "2000.0000",
          credit_base: "0.0000",
          cost_center_code: "03",
          activity_code: "301",
          project_code: "PRJ-000012-PREP",
        },
        { account_code: "11029001", debit_base: "0.0000", credit_base: "2000.0000" },
      ],
    },
    {
      voucher_id: "UAT3-AMORT-02",
      scenario_tag: "UAT3-AMORT-OPTION-A",
      title_ar: "إطفاء شهري بالخيار أ — تراخيص استخدام البرامج 110202 (72,000 / 36 شهراً)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "550202",
          debit_base: "2000.0000",
          credit_base: "0.0000",
          cost_center_code: "09",
        },
        { account_code: "11029002", debit_base: "0.0000", credit_base: "2000.0000" },
      ],
    },
    {
      voucher_id: "UAT3-AMORT-03",
      scenario_tag: "UAT3-AMORT-OPTION-A",
      title_ar: "إطفاء شهري بالخيار أ — حقوق التأليف والنشر 110204 (48,000 / 48 شهراً)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "550204",
          debit_base: "1000.0000",
          credit_base: "0.0000",
          cost_center_code: "04",
          activity_code: "401",
          project_code: "PRJ-000021-PREP",
        },
        { account_code: "11029004", debit_base: "0.0000", credit_base: "1000.0000" },
      ],
    },
    {
      voucher_id: "UAT3-CIP-01",
      scenario_tag: "UAT3-CIP-1103-READY",
      title_ar: "تحويل جاهزية من 11030103 إلى 110109 (FA-001 — شهادة CERT-READY-2026-12-01 + SoD)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "110109",
          debit_base: "95000.0000",
          credit_base: "0.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "11030103", debit_base: "0.0000", credit_base: "95000.0000" },
      ],
    },
    {
      voucher_id: "UAT3-CIP-02",
      scenario_tag: "UAT3-CIP-1103-READY",
      title_ar: "تحويل جاهزية من 11030201 إلى 110201 (شهادة CERT-SW-IAS38-2026-12-02 + IAS 38 + SoD)",
      gl_posting_executed: false,
      lines: [
        {
          account_code: "110201",
          debit_base: "140000.0000",
          credit_base: "0.0000",
          cost_center_code: "03",
          activity_code: "301",
          project_code: "PRJ-000012-PREP",
        },
        { account_code: "11030201", debit_base: "0.0000", credit_base: "140000.0000" },
      ],
    },
  ];

  // 3. Build Unified Round 3 Trial Balance (Round 2 + Active 1102/1103 Opening + Round 3 Vouchers)
  const proposedLabels = new Map<string, string>([
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3)`] as const
    ),
    ...IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev3 مغلق)`] as const
    ),
    ...IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.active_true.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev4 الخيار أ)`] as const
    ),
    ...IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.closed_false.map(
      (a) => [a.code, `${a.name_ar} (مقترح Rev4 مغلق)`] as const
    ),
  ]);

  type TbAcc = {
    code: string;
    name_ar: string;
    source: "BASE_407" | "REV3_DRY_RUN_PROPOSED";
    openDr: bigint;
    openCr: bigint;
    perDr: bigint;
    perCr: bigint;
  };
  const tbMap = new Map<string, TbAcc>();

  function touchAcc(code: string): TbAcc {
    let acc = tbMap.get(code);
    if (!acc) {
      const baseAcc = base407.get(code);
      acc = {
        code,
        name_ar: baseAcc?.name_ar ?? proposedLabels.get(code) ?? code,
        source: baseAcc ? "BASE_407" : "REV3_DRY_RUN_PROPOSED",
        openDr: 0n,
        openCr: 0n,
        perDr: 0n,
        perCr: 0n,
      };
      tbMap.set(code, acc);
    }
    return acc;
  }

  // Load Round 2 full ledger state (preserves Round 1 + Round 2 identically)
  for (const r of round2.updated_trial_balance.rows) {
    tbMap.set(r.account_code, {
      code: r.account_code,
      name_ar: r.account_name_ar,
      source: r.source,
      openDr: parseDecimalToBigInt(r.opening_debit, MONEY_DECIMALS),
      openCr: parseDecimalToBigInt(r.opening_credit, MONEY_DECIMALS),
      perDr: parseDecimalToBigInt(r.period_debit, MONEY_DECIMALS),
      perCr: parseDecimalToBigInt(r.period_credit, MONEY_DECIMALS),
    });
  }

  // Add Round 3 Opening Intangibles (110201/02/04) & CIP Projects (11030103/11030201) balanced by 311001 Capital
  touchAcc("110201").openDr += parseDecimalToBigInt("120000.0000", MONEY_DECIMALS);
  touchAcc("110202").openDr += parseDecimalToBigInt("72000.0000", MONEY_DECIMALS);
  touchAcc("110204").openDr += parseDecimalToBigInt("48000.0000", MONEY_DECIMALS);
  touchAcc("11030103").openDr += parseDecimalToBigInt("95000.0000", MONEY_DECIMALS);
  touchAcc("11030201").openDr += parseDecimalToBigInt("140000.0000", MONEY_DECIMALS);
  touchAcc("311001").openCr += parseDecimalToBigInt("475000.0000", MONEY_DECIMALS);

  // Apply Round 3 UAT Vouchers (Amortization Option A + 1103 CIP Readiness Transfers)
  for (const v of round3Vouchers) {
    let vDr = 0n;
    let vCr = 0n;
    for (const l of v.lines) {
      const dr = parseDecimalToBigInt(l.debit_base, MONEY_DECIMALS);
      const cr = parseDecimalToBigInt(l.credit_base, MONEY_DECIMALS);
      vDr += dr;
      vCr += cr;
      const acc = touchAcc(l.account_code);
      acc.perDr += dr;
      acc.perCr += cr;
    }
    if (vDr !== vCr) {
      throw new Error(`Unbalanced Round 3 UAT voucher ${v.voucher_id}: DR=${vDr} CR=${vCr}`);
    }
  }

  let tbOpenDr = 0n;
  let tbOpenCr = 0n;
  let tbPerDr = 0n;
  let tbPerCr = 0n;
  let tbEndDr = 0n;
  let tbEndCr = 0n;

  const finalTbRows: V03TrialBalanceRow[] = Array.from(tbMap.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((b) => {
      const net = b.openDr + b.perDr - (b.openCr + b.perCr);
      const endDr = net > 0n ? net : 0n;
      const endCr = net < 0n ? -net : 0n;
      tbOpenDr += b.openDr;
      tbOpenCr += b.openCr;
      tbPerDr += b.perDr;
      tbPerCr += b.perCr;
      tbEndDr += endDr;
      tbEndCr += endCr;
      return {
        account_code: b.code,
        account_name_ar: b.name_ar,
        source: b.source,
        opening_debit: formatBigIntToDecimal(b.openDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(b.openCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(b.perDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(b.perCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(endDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(endCr, MONEY_DECIMALS),
      };
    });

  // 4. Zero-Movement Audit across ALL 44 Closed / Parent Accounts (30 R1/R2 + 13 Closed 1102 + 110591)
  const closed1102And1105Codes = [
    "110203",
    "110205",
    "110206",
    "110207",
    "110290",
    "11029003",
    "11029005",
    "11029006",
    "11029007",
    "550203",
    "550205",
    "550206",
    "550207",
    "110591",
  ] as const;

  const all44ClosedCodes = [
    ...round1.zero_movement_closed_accounts_check.accounts.map((a) => a.account_code),
    ...closed1102And1105Codes,
  ];

  const all44ClosedChecks = all44ClosedCodes.map((code) => {
    const b = tbMap.get(code);
    const zero = !b || (b.openDr === 0n && b.openCr === 0n && b.perDr === 0n && b.perCr === 0n);
    return { account_code: code, zero_movement_verified: zero };
  });

  // 5. Unofficial Financial Statements (Balance Sheet, Income Statement & Direct Cash Flow — PILOT / NON-STATUTORY)
  const netDebit = (code: string): bigint => {
    const b = tbMap.get(code);
    if (!b) return 0n;
    return b.openDr + b.perDr - (b.openCr + b.perCr);
  };
  const netCredit = (code: string): bigint => -netDebit(code);

  // Income Statement
  const revB2b = netCredit("420201");
  const revExempt = netCredit("410102");
  const totalRevenue = revB2b + revExempt;
  const depExpenseCodes = [
    "550102",
    "550104",
    "550105",
    "550106",
    "550107",
    "550110",
    "55010802",
    "55010901",
  ];
  const amortExpenseCodes = ["550201", "550202", "550204"];
  const totalDepreciation = depExpenseCodes.reduce((s, c) => s + netDebit(c), 0n);
  const totalAmortization = amortExpenseCodes.reduce((s, c) => s + netDebit(c), 0n);
  const totalExpenses = totalDepreciation + totalAmortization;
  const netProfit = totalRevenue - totalExpenses;

  // Balance Sheet
  const cashLocal = netDebit("12010201");
  const cashForeign = netDebit("12010202");
  const totalCashAndBanks = cashLocal + cashForeign;
  const totalReceivablesAndTax =
    netDebit("12030101") + netDebit("12060701") + netDebit("12060702");
  const totalCurrentAssets = totalCashAndBanks + totalReceivablesAndTax;

  const grossPpe = ["110103", "110105", "110106", "110107", "110108", "110109"].reduce(
    (s, c) => s + netDebit(c),
    0n
  );
  const accumDepPpe = [
    "11019002",
    "11019004",
    "11019005",
    "11019006",
    "11019007",
    "11019008",
  ].reduce((s, c) => s + netCredit(c), 0n);
  const netPpe = grossPpe - accumDepPpe;

  const grossIntangibles = ["110201", "110202", "110204"].reduce((s, c) => s + netDebit(c), 0n);
  const accumAmortIntangibles = ["11029001", "11029002", "11029004"].reduce(
    (s, c) => s + netCredit(c),
    0n
  );
  const netIntangibles = grossIntangibles - accumAmortIntangibles;

  const cipRemaining = netDebit("11030103") + netDebit("11030201");
  const netRouOperational = netDebit("110401") - netCredit("11049001");
  const netInvestmentProperty = netDebit("110704") - netCredit("110792");
  const totalNonCurrentAssets =
    netPpe + netIntangibles + cipRemaining + netRouOperational + netInvestmentProperty;
  const totalAssets = totalCurrentAssets + totalNonCurrentAssets;

  const totalLiabilities =
    netCredit("210201") +
    netCredit("220701") +
    netCredit("220101") +
    netCredit("220401") +
    netCredit("220402");
  const shareCapital = netCredit("311001");
  const totalEquity = shareCapital + netProfit;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

  // Cash Flow Statement (Direct Method — Cash & Banks: 12010201 + 12010202)
  const openingCash = parseDecimalToBigInt("1000000.0000", MONEY_DECIMALS);
  const operatingCashInflows = parseDecimalToBigInt("113000.0000", MONEY_DECIMALS); // TC2-VCH-03B customer receipt
  const investingCashOutflows = parseDecimalToBigInt("-67800.0000", MONEY_DECIMALS); // TC2-VCH-03A Lab 110109 supplier settlement
  const financingCashNet = 0n; // Internal FX transfer 12010201->12010202 is cash-neutral
  const netCashChange = operatingCashInflows + investingCashOutflows + financingCashNet;
  const endingCashFromCf = openingCash + netCashChange;

  // 6. F13 Analytical Dimensions Checks across Round 3 New Lines + Round 1 & 2 (17 Positive + 3 Negative)
  const round3DimChecks = round3Vouchers.flatMap((v) =>
    v.lines
      .filter((l) => Boolean(l.cost_center_code))
      .map((l) => {
        const res = validateIfmsActivityDimensions({
          cost_center_code: l.cost_center_code!,
          activity_code: l.activity_code,
          contract_code: l.contract_code,
          school_code: l.school_code,
          academic_year_code: l.academic_year_code,
          project_code: l.project_code,
        });
        const schoolContractOk =
          !l.activity_code ||
          !["101", "102", "104"].includes(l.activity_code) ||
          Boolean(l.contract_code && l.school_code && l.academic_year_code);
        return {
          voucher_id: v.voucher_id,
          account_code: l.account_code,
          cost_center: l.cost_center_code!,
          activity: l.activity_code ?? "N/A (G&A)",
          valid: res.valid && schoolContractOk,
        };
      })
  );

  return {
    package_version: "v0.3 / COA-CR-FA-2026-12-29 + Rev4 Locked — Trial Close #3 / UAT" as const,
    period_label: "2026-12" as const,
    field_pilot_mode: "PILOT / NON-STATUTORY" as const,
    non_statutory_disclaimer_ar:
      "تنبيه PILOT / NON-STATUTORY: المخرجات والقوائم التجريبية التالية للاختبار الميداني وUAT المعزول فقط، وليست قوائم مالية رسمية أو إقراراً ضريبياً — GL Posted = FALSE.",
    invariants: {
      ...rev4.invariants,
      budget_module_enabled: false as const,
      budget_control_enabled: false as const,
      budget_planning_mode: "DISABLED" as const,
      permanent_export_executed: false as const,
      gl_posting_executed: false as const,
      live_coa_407_modified: false as const,
      manifest_v0_2_modified: false as const,
      tax_001_bank_002_wht_preserved: true as const,
    },
    preserved_prior_rounds: {
      round1_tb_ending: round1.trial_balance.totals.ending_debit,
      round1_monthly_depreciation: round1.monthly_depreciation_report.totals.total_monthly_depreciation_base,
      round2_tb_ending: round2.updated_trial_balance.totals.ending_debit,
      fa001_110109_vs_110103_separated: true as const,
      hq_split_100pct_110401_110704_verified:
        round1.monthly_depreciation_report.mixed_premises_100pct_split_proof.hqSplitProof.valid,
      rev4_option_a_locked: rev4.group_1102_evaluation.option_a_locked,
      rev4_fin_01_closed: rev4.group_1105_1106_1108_review_checks.rev4_fin_01_status === "CLOSED_IN_REV4_DRY_RUN",
    },
    uat3_scenarios: {
      option_a_intangible_amortization: {
        total_amortization_base: formatBigIntToDecimal(totalAmortization, MONEY_DECIMALS),
        triplets: [
          { asset: "110201", accum: "11029001", expense: "550201", amount_base: "2000.0000" },
          { asset: "110202", accum: "11029002", expense: "550202", amount_base: "2000.0000" },
          { asset: "110204", accum: "11029004", expense: "550204", amount_base: "1000.0000" },
        ] as const,
        closed_1102_zero_verified: closed1102And1105Codes
          .filter((c) => c !== "110591")
          .every((code) => all44ClosedChecks.find((x) => x.account_code === code)?.zero_movement_verified),
      },
      cip_1103_readiness_transfers: {
        tangible_11030103_to_110109_pass: rev4.group_1103_cip_control_checks.cipTangibleTo110109Pass,
        intangible_11030201_to_110201_pass: rev4.group_1103_cip_control_checks.cipIntangibleTo110201Pass,
        advance_11030105_block: rev4.group_1103_cip_control_checks.cipAdvanceDirectCapBlock,
        advance_11030202_block: cipIntangibleAdvance11030202Block,
        missing_g50_cert_block: rev4.group_1103_cip_control_checks.cipMissingReadinessCertBlock,
        missing_ias38_block: rev4.group_1103_cip_control_checks.cipMissingIas38Block,
        parent_110301_block: rev4.group_1103_cip_control_checks.cipParent110301Block,
        ending_cip_balance_base: formatBigIntToDecimal(cipRemaining, MONEY_DECIMALS),
      },
      group_1105_110591_controls: {
        account_110591_zero_verified:
          all44ClosedChecks.find((x) => x.account_code === "110591")?.zero_movement_verified === true,
        guard_110890_prohibited_for_1105: rev4.group_1105_1106_1108_review_checks.guard_1105_using_110890,
        guard_110591_closed: rev4.group_1105_1106_1108_review_checks.guard_1105_using_110591_closed,
      },
    },
    final_trial_balance: {
      balanced: tbOpenDr === tbOpenCr && tbPerDr === tbPerCr && tbEndDr === tbEndCr,
      rows: finalTbRows,
      totals: {
        opening_debit: formatBigIntToDecimal(tbOpenDr, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(tbOpenCr, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(tbPerDr, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(tbPerCr, MONEY_DECIMALS),
        ending_debit: formatBigIntToDecimal(tbEndDr, MONEY_DECIMALS),
        ending_credit: formatBigIntToDecimal(tbEndCr, MONEY_DECIMALS),
      },
    },
    unofficial_financial_statements: {
      watermark: "PILOT / NON-STATUTORY — UNOFFICIAL UAT STATEMENTS (GL Posted = FALSE)" as const,
      income_statement: {
        revenue_b2b_420201_base: formatBigIntToDecimal(revB2b, MONEY_DECIMALS),
        revenue_exempt_410102_base: formatBigIntToDecimal(revExempt, MONEY_DECIMALS),
        total_revenue_base: formatBigIntToDecimal(totalRevenue, MONEY_DECIMALS),
        depreciation_expense_5501_base: formatBigIntToDecimal(totalDepreciation, MONEY_DECIMALS),
        amortization_expense_5502_base: formatBigIntToDecimal(totalAmortization, MONEY_DECIMALS),
        total_expenses_base: formatBigIntToDecimal(totalExpenses, MONEY_DECIMALS),
        net_profit_base: formatBigIntToDecimal(netProfit, MONEY_DECIMALS),
      },
      balance_sheet: {
        balanced: totalAssets === totalLiabilitiesAndEquity,
        cash_and_banks_base: formatBigIntToDecimal(totalCashAndBanks, MONEY_DECIMALS),
        receivables_and_tax_assets_base: formatBigIntToDecimal(totalReceivablesAndTax, MONEY_DECIMALS),
        total_current_assets_base: formatBigIntToDecimal(totalCurrentAssets, MONEY_DECIMALS),
        net_ppe_1101_base: formatBigIntToDecimal(netPpe, MONEY_DECIMALS),
        net_intangibles_1102_base: formatBigIntToDecimal(netIntangibles, MONEY_DECIMALS),
        cip_1103_base: formatBigIntToDecimal(cipRemaining, MONEY_DECIMALS),
        net_rou_110401_base: formatBigIntToDecimal(netRouOperational, MONEY_DECIMALS),
        net_investment_property_110704_base: formatBigIntToDecimal(netInvestmentProperty, MONEY_DECIMALS),
        total_non_current_assets_base: formatBigIntToDecimal(totalNonCurrentAssets, MONEY_DECIMALS),
        total_assets_base: formatBigIntToDecimal(totalAssets, MONEY_DECIMALS),
        total_liabilities_base: formatBigIntToDecimal(totalLiabilities, MONEY_DECIMALS),
        share_capital_311001_base: formatBigIntToDecimal(shareCapital, MONEY_DECIMALS),
        analytical_net_profit_base: formatBigIntToDecimal(netProfit, MONEY_DECIMALS),
        total_equity_base: formatBigIntToDecimal(totalEquity, MONEY_DECIMALS),
        total_liabilities_and_equity_base: formatBigIntToDecimal(totalLiabilitiesAndEquity, MONEY_DECIMALS),
      },
      cash_flow_statement: {
        reconciled: endingCashFromCf === totalCashAndBanks,
        opening_cash_and_banks_base: formatBigIntToDecimal(openingCash, MONEY_DECIMALS),
        operating_cash_flow_base: formatBigIntToDecimal(operatingCashInflows, MONEY_DECIMALS),
        investing_cash_flow_base: formatBigIntToDecimal(investingCashOutflows, MONEY_DECIMALS),
        financing_cash_flow_base: formatBigIntToDecimal(financingCashNet, MONEY_DECIMALS),
        net_change_in_cash_base: formatBigIntToDecimal(netCashChange, MONEY_DECIMALS),
        ending_cash_and_banks_base: formatBigIntToDecimal(endingCashFromCf, MONEY_DECIMALS),
        fx_internal_transfer_cash_neutral_base: "100000.0000",
      },
    },
    zero_movement_closed_accounts_check: {
      monitored_count: all44ClosedChecks.length,
      round1_2_closed_count: 30,
      rev4_1102_closed_count: 13,
      rev4_110591_closed_count: 1,
      all_zero_verified: all44ClosedChecks.every((c) => c.zero_movement_verified),
    },
    f13_dimensions_report: {
      round1_2_lines_passed: round2.f13_dimensions_report.total_positive_lines_checked,
      round3_lines_checked: round3DimChecks.length,
      total_positive_lines_checked:
        round2.f13_dimensions_report.total_positive_lines_checked + round3DimChecks.length,
      all_positive_passed:
        round2.f13_dimensions_report.all_positive_passed &&
        round3DimChecks.every((d) => d.valid),
      round3_checks: round3DimChecks,
      negative_guards: round2.f13_dimensions_report.negative_guards,
    },
  };
}

// =============================================================================
// 13. GOVERNED v0.3 PILOT RELEASE — UNIFIED 427-ACCOUNT OVERLAY UNIQUENESS AUDIT
//     MODE: PILOT / NON-STATUTORY (GL POSTED = FALSE, BUDGET_MODULE_ENABLED = FALSE)
//     BASE 407 COA (01_COA_Master_Current.xlsx) & MANIFEST v0.2 REMAIN IMMUTABLE
// =============================================================================
export interface V03UnifiedOverlayAccountEntry {
  account_code: string;
  parent_code: string | null;
  level: number;
  name_ar: string;
  is_contra: boolean;
  posting_allowed_in_v03: boolean;
  layer: "BASE_407" | "REV3_ACTIVE_ADD" | "REV3_CLOSED_ADD" | "REV4_ACTIVE_ADD" | "REV4_CLOSED_ADD";
  override_applied: "NONE" | "REV3_CLOSED_OVERRIDE" | "REV4_CLOSED_OVERRIDE";
}

export interface V03UnifiedOverlayUniquenessReport {
  release_id: "IFMS-V0.3-PILOT-2026-12-30";
  target_version: "0.3-PILOT-NON-STATUTORY-APPROVED";
  source_scope: "COA-CR-FA-2026-12-29 + Rev4 Locked";
  field_pilot_mode: "PILOT / NON-STATUTORY";
  invariants: {
    gl_posting_executed: false;
    live_coa_407_modified: false;
    manifest_v0_2_preserved_unmodified: true;
    budget_module_enabled: false;
    budget_control_enabled: false;
    budget_planning_mode: "DISABLED";
  };
  counts: {
    base_407_count: number;
    rev3_active_additions_count: number;
    rev3_closed_additions_count: number;
    rev3_total_additions_count: number;
    rev4_active_additions_count: number;
    rev4_closed_additions_count: number;
    rev4_total_additions_count: number;
    raw_combined_count: number;
    unique_combined_count: number;
    duplicate_codes_count: number;
    postable_in_v03_count: number;
    non_postable_in_v03_count: number;
    rev3_closed_overrides_count: number;
    rev4_closed_overrides_count: number;
  };
  collision_checks: {
    base_407_internal_duplicates: string[];
    rev3_internal_duplicates: string[];
    rev4_internal_duplicates: string[];
    base_vs_rev3_collisions: string[];
    base_vs_rev4_collisions: string[];
    rev3_vs_rev4_collisions: string[];
    missing_additive_parent_codes: string[];
    missing_override_target_codes: string[];
    zero_duplicates_verified: boolean;
    all_additive_parents_exist_in_base_407: boolean;
    all_override_targets_exist_in_base_407: boolean;
  };
  coa_cr_v1_0_cross_check: {
    shared_with_rev3_subsumed_cleanly: string[];
    standalone_payroll_si_codes_5207_5313: string[];
    standalone_collisions_with_427_overlay: string[];
  };
  entries: V03UnifiedOverlayAccountEntry[];
  canonical_json: string;
}

export const IFMS_REV4_CLOSED_EXISTING_OVERRIDES = [
  { code: "110203", rev4_posting_allowed: false as const, reason: "OBS-1102-01: Unused Patents closed (FALSE)" },
  { code: "110205", rev4_posting_allowed: false as const, reason: "OBS-1102-02: Unused Trademarks closed (FALSE)" },
  { code: "110206", rev4_posting_allowed: false as const, reason: "OBS-1102-03: Unused Franchises closed (FALSE)" },
  { code: "110290", rev4_posting_allowed: false as const, reason: "OBS-1102-05 (Option A): Parent Accum. Amortization closed above 11029001..11029007" },
  { code: "550203", rev4_posting_allowed: false as const, reason: "OBS-1102-01: Symmetric close (FALSE) for Patents Amortization Expense" },
  { code: "550205", rev4_posting_allowed: false as const, reason: "OBS-1102-02: Symmetric close (FALSE) for Trademarks Amortization Expense" },
  { code: "550206", rev4_posting_allowed: false as const, reason: "OBS-1102-03: Symmetric close (FALSE) for Franchises Amortization Expense" },
  { code: "550207", rev4_posting_allowed: false as const, reason: "OBS-1102-04: Symmetric close (FALSE) for Other Licenses & Rights Amortization Expense" },
] as const;

function findInternalDuplicates(codes: string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const c of codes) {
    if (seen.has(c)) dups.add(c);
    seen.add(c);
  }
  return Array.from(dups).sort();
}

export function verifyV03UnifiedOverlayUniqueness(): V03UnifiedOverlayUniquenessReport {
  const baseCodes = FINAL_APPROVED_COA.map((a) => a.account_code.trim());
  const rev3Active = IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active;
  const rev3Closed = IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed;
  const rev4Active = IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.active_true;
  const rev4Closed = IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.closed_false;

  const rev3Codes: string[] = [...rev3Active.map((a) => a.code), ...rev3Closed.map((a) => a.code)];
  const rev4Codes: string[] = [...rev4Active.map((a) => a.code), ...rev4Closed.map((a) => a.code)];

  const baseSet = new Set<string>(baseCodes);
  const rev3Set = new Set<string>(rev3Codes);
  const rev4Set = new Set<string>(rev4Codes);

  const baseInternalDups = findInternalDuplicates(baseCodes);
  const rev3InternalDups = findInternalDuplicates(rev3Codes);
  const rev4InternalDups = findInternalDuplicates(rev4Codes);

  const baseVsRev3 = rev3Codes.filter((c) => baseSet.has(c)).sort();
  const baseVsRev4 = rev4Codes.filter((c) => baseSet.has(c)).sort();
  const rev3VsRev4 = rev4Codes.filter((c) => rev3Set.has(c)).sort();

  const rev3OverrideSet = new Set<string>(
    IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_closed_parent_and_unused_overrides.map((o) => o.code)
  );
  const rev4OverrideSet = new Set<string>(
    IFMS_REV4_CLOSED_EXISTING_OVERRIDES.map((o) => o.code)
  );

  const missingOverrideTargets = [
    ...Array.from(rev3OverrideSet),
    ...Array.from(rev4OverrideSet),
  ]
    .filter((c) => !baseSet.has(c))
    .sort();

  const additiveParents = [
    ...rev3Active.map((a) => a.parent_code),
    ...rev3Closed.map((a) => a.parent_code),
    ...rev4Active.map((a) => a.parent_code),
    ...rev4Closed.map((a) => a.parent_code),
  ];
  const missingAdditiveParents = Array.from(
    new Set(additiveParents.filter((p) => !baseSet.has(p)))
  ).sort();

  const entries: V03UnifiedOverlayAccountEntry[] = [];

  for (const acc of FINAL_APPROVED_COA) {
    const code = acc.account_code.trim();
    const isRev3Closed = rev3OverrideSet.has(code);
    const isRev4Closed = rev4OverrideSet.has(code);
    const effectivePostable = isRev3Closed || isRev4Closed ? false : acc.is_postable;
    entries.push({
      account_code: code,
      parent_code: acc.parent_account_code ?? null,
      level: acc.level,
      name_ar: acc.name_ar,
      is_contra: Boolean(acc.is_contra),
      posting_allowed_in_v03: effectivePostable,
      layer: "BASE_407",
      override_applied: isRev3Closed
        ? "REV3_CLOSED_OVERRIDE"
        : isRev4Closed
          ? "REV4_CLOSED_OVERRIDE"
          : "NONE",
    });
  }

  for (const a of rev3Active) {
    entries.push({
      account_code: a.code,
      parent_code: a.parent_code,
      level: a.level,
      name_ar: a.name_ar,
      is_contra: a.is_contra,
      posting_allowed_in_v03: a.rev3_posting_allowed,
      layer: "REV3_ACTIVE_ADD",
      override_applied: "NONE",
    });
  }

  for (const a of rev3Closed) {
    entries.push({
      account_code: a.code,
      parent_code: a.parent_code,
      level: a.level,
      name_ar: a.name_ar,
      is_contra: a.is_contra,
      posting_allowed_in_v03: a.rev3_posting_allowed,
      layer: "REV3_CLOSED_ADD",
      override_applied: "NONE",
    });
  }

  for (const a of rev4Active) {
    entries.push({
      account_code: a.code,
      parent_code: a.parent_code,
      level: a.level,
      name_ar: a.name_ar,
      is_contra: a.is_contra,
      posting_allowed_in_v03: a.rev4_posting_allowed,
      layer: "REV4_ACTIVE_ADD",
      override_applied: "NONE",
    });
  }

  for (const a of rev4Closed) {
    entries.push({
      account_code: a.code,
      parent_code: a.parent_code,
      level: a.level,
      name_ar: a.name_ar,
      is_contra: a.is_contra,
      posting_allowed_in_v03: a.rev4_posting_allowed,
      layer: "REV4_CLOSED_ADD",
      override_applied: "NONE",
    });
  }

  const allCombinedCodes = entries.map((e) => e.account_code);
  const uniqueCombinedSet = new Set(allCombinedCodes);
  const duplicateCount = allCombinedCodes.length - uniqueCombinedSet.size;

  const sortedEntries = [...entries].sort((a, b) =>
    a.account_code.localeCompare(b.account_code)
  );

  // Cross-check COA-CR-2026-12-28-v1.0 (7 accounts: 5 FA subsumed in Rev3 + 2 Payroll SI 5207/5313)
  const v10Codes = IFMS_COA_CHANGE_REQUEST_ACCOUNTS.map((a) => a.code);
  const sharedWithRev3 = v10Codes.filter((c) => rev3Set.has(c)).sort();
  const standalonePayrollSi = v10Codes.filter((c) => !rev3Set.has(c)).sort();
  const standaloneCollisions = standalonePayrollSi.filter((c) => uniqueCombinedSet.has(c)).sort();

  const postableCount = sortedEntries.filter((e) => e.posting_allowed_in_v03).length;
  const nonPostableCount = sortedEntries.length - postableCount;

  const zeroDuplicatesVerified =
    duplicateCount === 0 &&
    baseInternalDups.length === 0 &&
    rev3InternalDups.length === 0 &&
    rev4InternalDups.length === 0 &&
    baseVsRev3.length === 0 &&
    baseVsRev4.length === 0 &&
    rev3VsRev4.length === 0 &&
    uniqueCombinedSet.size === 427;

  const canonicalPayloadObj = {
    release_id: "IFMS-V0.3-PILOT-2026-12-30",
    target_version: "0.3-PILOT-NON-STATUTORY-APPROVED",
    source_scope: "COA-CR-FA-2026-12-29 + Rev4 Locked",
    field_pilot_mode: "PILOT / NON-STATUTORY",
    gl_posting_executed: false,
    budget_module_enabled: false,
    budget_control_enabled: false,
    budget_planning_mode: "DISABLED",
    total_accounts: sortedEntries.length,
    accounts: sortedEntries,
  };

  return {
    release_id: "IFMS-V0.3-PILOT-2026-12-30",
    target_version: "0.3-PILOT-NON-STATUTORY-APPROVED",
    source_scope: "COA-CR-FA-2026-12-29 + Rev4 Locked",
    field_pilot_mode: "PILOT / NON-STATUTORY",
    invariants: {
      gl_posting_executed: false,
      live_coa_407_modified: false,
      manifest_v0_2_preserved_unmodified: true,
      budget_module_enabled: false,
      budget_control_enabled: false,
      budget_planning_mode: "DISABLED",
    },
    counts: {
      base_407_count: baseCodes.length,
      rev3_active_additions_count: rev3Active.length,
      rev3_closed_additions_count: rev3Closed.length,
      rev3_total_additions_count: rev3Codes.length,
      rev4_active_additions_count: rev4Active.length,
      rev4_closed_additions_count: rev4Closed.length,
      rev4_total_additions_count: rev4Codes.length,
      raw_combined_count: allCombinedCodes.length,
      unique_combined_count: uniqueCombinedSet.size,
      duplicate_codes_count: duplicateCount,
      postable_in_v03_count: postableCount,
      non_postable_in_v03_count: nonPostableCount,
      rev3_closed_overrides_count: rev3OverrideSet.size,
      rev4_closed_overrides_count: rev4OverrideSet.size,
    },
    collision_checks: {
      base_407_internal_duplicates: baseInternalDups,
      rev3_internal_duplicates: rev3InternalDups,
      rev4_internal_duplicates: rev4InternalDups,
      base_vs_rev3_collisions: baseVsRev3,
      base_vs_rev4_collisions: baseVsRev4,
      rev3_vs_rev4_collisions: rev3VsRev4,
      missing_additive_parent_codes: missingAdditiveParents,
      missing_override_target_codes: missingOverrideTargets,
      zero_duplicates_verified: zeroDuplicatesVerified,
      all_additive_parents_exist_in_base_407: missingAdditiveParents.length === 0,
      all_override_targets_exist_in_base_407: missingOverrideTargets.length === 0,
    },
    coa_cr_v1_0_cross_check: {
      shared_with_rev3_subsumed_cleanly: sharedWithRev3,
      standalone_payroll_si_codes_5207_5313: standalonePayrollSi,
      standalone_collisions_with_427_overlay: standaloneCollisions,
    },
    entries: sortedEntries,
    canonical_json: JSON.stringify(canonicalPayloadObj),
  };
}
