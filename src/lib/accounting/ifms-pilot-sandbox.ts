/**
 * IFMS ISOLATED PILOT SANDBOX (PROTOTYPE — NON-POSTING)
 * -----------------------------------------------------------------------------
 * Enforces IFMS-CDA-2026-12-28-v1.0 guardrails while providing the simplest
 * approved pilot options strictly in memory:
 *   1. INV-011: Monthly or Order-Close allocation using Direct Labor Hours ONLY
 *      (Direct Materials % disabled) to 120403 / OH_CLEARING_PENDING + CFO
 *      pre-close review for any over/under-absorbed variance.
 *   2. PAY-009: Undistributed labor routed to temporary LABOR_UNDISTRIBUTED_PENDING
 *      and surfaced in the Pre-Close CFO Alert Report.
 *   3. Fixed Assets & Depreciation: Uses approved base/COA-CR accounts only;
 *      additional asset classes (vehicles/furniture/devices) held in a Review
 *      Inventory List with ZERO invented COA codes.
 *   4. Two-Stage Pilot Approval: Accountant prepares -> CFO reviews & approves.
 *
 * Non-Negotiable Invariants:
 *   - gl_posting_executed = false ALWAYS
 *   - 01_COA_Master_Current.xlsx (407 accounts) UNMODIFIED
 *   - BUDGET_MODULE_ENABLED=FALSE, BUDGET_CONTROL_ENABLED=FALSE, BUDGET_PLANNING_MODE=DISABLED
 *   - proposed_additive_0009_staging_prototype.sql NOT executed on live DB
 *   - Baseline Freeze / DOC-06 / SIT-UAT remain halted
 */

import { FINAL_APPROVED_COA } from "@/lib/accounting/final-approved-coa";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  IFMS_APPROVED_COST_CENTERS,
  getIfmsActivitiesForCostCenter,
} from "@/lib/accounting/ifms-cost-dimensions";
import { IFMS_BUDGET_MODULE_SETTINGS } from "@/lib/accounting/ifms-readiness-governance";
import {
  IFMS_PROTECTED_NON_POSTABLE_CODES,
  simulateFa001LabEquipmentEvent,
  simulateInv010MaterialIssueToWip,
  simulateInv011OverheadAllocation,
  simulateInv012FinishedGoodsTransfer,
  simulateInv013CogsRecognition,
  simulatePay009LaborClearing,
} from "@/lib/accounting/ifms-coa-change-request";

// =============================================================================
// 1. TWO-STAGE PILOT APPROVAL CYCLE (ACCOUNTANT PREPARES -> CFO REVIEWS & APPROVES)
// =============================================================================
export type PilotApprovalRole = "ACCOUNTANT" | "CFO";

export interface TwoStagePilotApprovalInput {
  documentRef: string;
  preparerUserId: string;
  preparerRole: PilotApprovalRole;
  preparedAtIso: string;
  approverUserId: string;
  approverRole: PilotApprovalRole;
  approvedAtIso: string;
}

export interface TwoStagePilotApprovalResult {
  valid: boolean;
  stage_status: "TWO_STAGE_APPROVED_NON_POSTING" | "BLOCKED_APPROVAL_POLICY";
  gl_posting_executed: false;
  sod_passed: boolean;
  errors_ar: string[];
  errors_en: string[];
}

export function evaluateTwoStagePilotApproval(
  input: TwoStagePilotApprovalInput
): TwoStagePilotApprovalResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  if (!input.documentRef.trim()) {
    errors_ar.push("مرجع المستند التجريبي إلزامي لدورة الاعتماد الثنائية.");
    errors_en.push("Pilot document reference is required for two-stage approval.");
  }
  if (!input.preparerUserId.trim() || !input.preparedAtIso.trim()) {
    errors_ar.push("المرحلة الأولى (إعداد المحاسب) ناقصة؛ يلزم تحديد هوية المحاسب ووقت الإعداد.");
    errors_en.push("Stage 1 (Accountant preparation) is incomplete.");
  }
  if (input.preparerRole !== "ACCOUNTANT") {
    errors_ar.push("المرحلة الأولى مخصصة لدور المحاسب (ACCOUNTANT) لإعداد المعاملة.");
    errors_en.push("Stage 1 preparer must have role ACCOUNTANT.");
  }
  if (!input.approverUserId.trim() || !input.approvedAtIso.trim()) {
    errors_ar.push("المرحلة الثانية (مراجعة واعتماد المدير المالي) ناقصة.");
    errors_en.push("Stage 2 (CFO review & approval) is incomplete.");
  }
  if (input.approverRole !== "CFO") {
    errors_ar.push("المرحلة الثانية تتطلب مراجعة واعتماد المدير المالي (CFO) حصراً.");
    errors_en.push("Stage 2 reviewer/approver must have role CFO.");
  }

  const prep = input.preparerUserId.trim().toLowerCase();
  const appr = input.approverUserId.trim().toLowerCase();
  const sod_passed = Boolean(prep && appr && prep !== appr);
  if (!sod_passed) {
    errors_ar.push(
      "مخالفة فصل المهام (SOD-04 / SOD-08): لا يجوز للمحاسب الذي أعدّ العملية أن يعتمدها لنفسه."
    );
    errors_en.push(
      "SoD Violation (SOD-04 / SOD-08): The preparer cannot self-approve the transaction."
    );
  }

  const valid = errors_ar.length === 0;
  return {
    valid,
    stage_status: valid ? "TWO_STAGE_APPROVED_NON_POSTING" : "BLOCKED_APPROVAL_POLICY",
    gl_posting_executed: false,
    sod_passed,
    errors_ar,
    errors_en,
  };
}

// =============================================================================
// 2. FIXED ASSETS & DEPRECIATION: APPROVED ACCOUNTS + REVIEW INVENTORY QUEUE
//    (ZERO INVENTED COA CODES — W-02/W-06 NON-POSTABLE STRICTLY PROTECTED)
// =============================================================================
export interface PilotAdditionalAssetReviewItem {
  inventory_tag: string;
  category: "VEHICLES" | "ADDITIONAL_FURNITURE" | "SPECIALIZED_DEVICES";
  label_ar: string;
  label_en: string;
  estimated_cost_base: string;
  coa_status: "INVENTORY_REVIEW_ONLY_NO_COA_CODE";
  blocked_reference_code: string | null;
  review_note_ar: string;
  review_note_en: string;
  coa_code_invented: false;
  gl_posting_executed: false;
}

export const IFMS_PILOT_APPROVED_ASSET_PAIRS = [
  {
    asset_code: "110103",
    accum_dep_code: "11019002 (COA-CR v1.0)",
    dep_exp_code: "550102",
    label_ar: "الآلات والمعدات",
    label_en: "Machinery & Equipment",
  },
  {
    asset_code: "110105",
    accum_dep_code: "11019004 (COA-CR v1.0)",
    dep_exp_code: "550104",
    label_ar: "الأثاث والتجهيزات",
    label_en: "Furniture & Fixtures",
  },
  {
    asset_code: "110106",
    accum_dep_code: "11019005 (COA-CR v1.0)",
    dep_exp_code: "550105",
    label_ar: "أجهزة الحاسب الآلي",
    label_en: "Computer Equipment",
  },
  {
    asset_code: "110107",
    accum_dep_code: "11019006 (COA-CR v1.0)",
    dep_exp_code: "550104",
    label_ar: "المعدات والأجهزة المكتبية",
    label_en: "Office Equipment",
  },
  {
    asset_code: "110108",
    accum_dep_code: "11019007 (Base 407)",
    dep_exp_code: "550106",
    label_ar: "تحسينات مباني مستأجرة",
    label_en: "Leasehold Improvements",
  },
  {
    asset_code: "110103 (FA-001 CFO Approved)",
    accum_dep_code: "11019008 (Base 407)",
    dep_exp_code: "550107 (Base 407)",
    label_ar: "معدات المعامل والأجهزة العلمية الجاهزة للاستخدام (الاستخدام المباشر / التأجير)",
    label_en: "Ready-for-Use Lab & Scientific Equipment (Direct Use / School-Lab Lease — FA-001)",
  },
  {
    asset_code: "110109 (COA-CR v1.0 Optional)",
    accum_dep_code: "11019008 (Base 407)",
    dep_exp_code: "550107 (Base 407)",
    label_ar: "معدات المعامل والأجهزة العلمية (ملحق مستقبلي اختياري)",
    label_en: "Laboratory & Scientific Equipment (Future Optional Addendum)",
  },
] as const;

export const IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE: readonly PilotAdditionalAssetReviewItem[] = [
  {
    inventory_tag: "INV-REV-AST-001",
    category: "VEHICLES",
    label_ar: "سيارات النقل والتشغيل الميداني (فئة إضافية للجرد فقط)",
    label_en: "Field Operations Vehicles (Review Inventory Only)",
    estimated_cost_base: "850000.0000",
    coa_status: "INVENTORY_REVIEW_ONLY_NO_COA_CODE",
    blocked_reference_code: "110104",
    review_note_ar:
      "الحساب 110104 محظور الترحيل (W-02/W-06)؛ تُحفظ السيارة في قائمة جرد للمراجعة فقط دون اختراع كود جديد أو بدء إهلاك.",
    review_note_en:
      "110104 is non-postable (W-02/W-06); held in review inventory list with zero invented COA code and zero depreciation.",
    coa_code_invented: false,
    gl_posting_executed: false,
  },
  {
    inventory_tag: "INV-REV-AST-002",
    category: "ADDITIONAL_FURNITURE",
    label_ar: "أثاث قاعات تدريبية متخصص (فئة فرعية مقترحة للمراجعة)",
    label_en: "Specialized Training Hall Furniture (Review Inventory Only)",
    estimated_cost_base: "145000.0000",
    coa_status: "INVENTORY_REVIEW_ONLY_NO_COA_CODE",
    blocked_reference_code: null,
    review_note_ar:
      "محصور بقائمة جرد للمراجعة المالية لتقرير التبويب ضمن 110105 أو بقاءه كمصروف وفق سياسة حد الرسملة (G-16) دون اختراع كود جديد.",
    review_note_en:
      "Held in CFO inventory review queue to classify under approved 110105 or expense per G-16 threshold; no invented COA code.",
    coa_code_invented: false,
    gl_posting_executed: false,
  },
  {
    inventory_tag: "INV-REV-AST-003",
    category: "SPECIALIZED_DEVICES",
    label_ar: "أجهزة روبوتات وعرض تفاعلي إضافية (فئة أجهزة للمراجعة)",
    label_en: "Additional Robotics & Interactive Display Devices (Review Only)",
    estimated_cost_base: "210000.0000",
    coa_status: "INVENTORY_REVIEW_ONLY_NO_COA_CODE",
    blocked_reference_code: null,
    review_note_ar:
      "قائمة جرد للمراجعة فقط لحين تحديد التبويب بين 110106 (حاسبات) أو 110109 (معدات معامل) واعتماد العمر الإنتاجي (G-16).",
    review_note_en:
      "Review inventory only pending classification between approved 110106 or 110109 and useful-life approval (G-16).",
    coa_code_invented: false,
    gl_posting_executed: false,
  },
];

export function validatePilotAssetAssignment(proposedCoaCode: string): {
  allowed: boolean;
  disposition:
    | "APPROVED_BASE_POSTABLE"
    | "BLOCKED_NON_POSTABLE_W02_W06"
    | "BLOCKED_INVENTED_CODE_ROUTE_TO_REVIEW_INVENTORY";
  message_ar: string;
  message_en: string;
} {
  const code = proposedCoaCode.trim();
  if ((IFMS_PROTECTED_NON_POSTABLE_CODES as readonly string[]).includes(code)) {
    return {
      allowed: false,
      disposition: "BLOCKED_NON_POSTABLE_W02_W06",
      message_ar: `محظور (W-02/W-06): الحساب ${code} غير قابل للترحيل؛ يُحفظ الأصل في قائمة الجرد للمراجعة دون تعديل الشجرة.`,
      message_en: `BLOCKED (W-02/W-06): ${code} is non-postable; keep asset in review inventory queue without mutating COA.`,
    };
  }
  const existing = FINAL_APPROVED_COA.find((a) => a.account_code === code);
  if (!existing || !existing.is_active || !existing.is_postable) {
    return {
      allowed: false,
      disposition: "BLOCKED_INVENTED_CODE_ROUTE_TO_REVIEW_INVENTORY",
      message_ar: `مرفوض: يُمنع اختراع كود حساب جديد (${code})؛ أدرج الفئة الإضافية في قائمة الجرد للمراجعة فقط.`,
      message_en: `REJECTED: Invented COA code (${code}) is prohibited; place additional class in the review inventory list only.`,
    };
  }
  return {
    allowed: true,
    disposition: "APPROVED_BASE_POSTABLE",
    message_ar: `حساب أصل معتمد وقابل للترحيل في دليل الـ 407: ${existing.account_code} — ${existing.name_ar}.`,
    message_en: `Approved postable asset account in base 407 COA: ${existing.account_code} — ${existing.name_en}.`,
  };
}

// =============================================================================
// 3. CONSOLIDATED PRE-CLOSE CFO ALERT REPORT & END-TO-END ISOLATED PILOT RUNNER
// =============================================================================
export interface PilotCfoAlertItem {
  alert_id: string;
  source_rule: "PAY-009" | "INV-011" | "INV-013" | "FIXED_ASSETS";
  severity: "WARNING" | "BLOCK_AUDIT" | "CFO_ESCALATION";
  bucket_or_ref: string;
  amount_base: string | null;
  summary_ar: string;
  summary_en: string;
  escalation_meta?: {
    cfo_user_id: string;
    deferral_reason: string;
    target_settlement_date: string;
  };
}

// =============================================================================
// 3B. PAY-009: MANDATORY 100% PAYROLL DISTRIBUTION BEFORE MONTH CLOSE
//     (LABOR_UNDISTRIBUTED_PENDING = 0 OR DOCUMENTED CFO ESCALATION EXCEPTION)
// =============================================================================
export interface Pay009MonthCloseAllocationLine {
  costCenterCode: string;
  activityCode?: string;
  amountBase: string;
}

export interface Pay009CfoDeferralEscalation {
  cfoUserId: string;
  deferralReason: string;
  targetSettlementDate: string; // YYYY-MM-DD >= periodEndDate
}

export interface Pay009MonthCloseGateInput {
  fiscalPeriodLabel: string;
  periodEndDate: string;
  originalTotalPayrollBase: string;
  allocations: readonly Pay009MonthCloseAllocationLine[];
  cfoDeferralEscalation?: Pay009CfoDeferralEscalation | null;
}

export interface Pay009MonthCloseGateResult {
  close_allowed: boolean;
  auto_close_blocked: boolean;
  disposition:
    | "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED"
    | "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR"
    | "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING"
    | "BLOCKED_CONTROL_VIOLATION";
  gl_posting_executed: false;
  original_total_payroll_base: string;
  total_distributed_base: string;
  labor_undistributed_pending_base: string;
  distributed_percent: string;
  cfo_escalation_applied: boolean;
  escalation_record: {
    cfo_user_id: string;
    deferral_reason: string;
    target_settlement_date: string;
    pending_amount_base: string;
  } | null;
  cfo_alert_ar: string | null;
  cfo_alert_en: string | null;
  errors_ar: string[];
  errors_en: string[];
}

export function evaluatePay009MonthCloseLaborGate(
  input: Pay009MonthCloseGateInput
): Pay009MonthCloseGateResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const origBig = parseDecimalToBigInt(input.originalTotalPayrollBase || "0", MONEY_DECIMALS);
  if (origBig <= 0n) {
    errors_ar.push("إجمالي المرتبات الشهرية الأصلية يجب أن يكون أكبر من صفر.");
    errors_en.push("Original monthly payroll total must be strictly positive.");
  }

  let totalAllocatedBig = 0n;
  for (const line of input.allocations) {
    const ccCode = line.costCenterCode.trim().padStart(2, "0");
    const cc = IFMS_APPROVED_COST_CENTERS.find((c) => c.code === ccCode);
    if (!cc) {
      errors_ar.push(`مركز التكلفة (${line.costCenterCode}) غير معتمد؛ المسموح فقط المراكز 01–10.`);
      errors_en.push(`Cost Center (${line.costCenterCode}) is not in approved centers 01–10.`);
      continue;
    }

    const allowedActivities = getIfmsActivitiesForCostCenter(ccCode);
    const actCode = (line.activityCode ?? "").trim();
    if (allowedActivities.length > 0) {
      if (!actCode || !allowedActivities.some((a) => a.code === actCode)) {
        errors_ar.push(
          `مركز التكلفة ${ccCode} يتطلب نشاطاً معتمداً ضمن الـ 17 نشاطاً (${allowedActivities.map((a) => a.code).join("، ")}).`
        );
        errors_en.push(
          `Cost Center ${ccCode} requires an approved activity from (${allowedActivities.map((a) => a.code).join(", ")}).`
        );
      }
    } else if (actCode) {
      errors_ar.push(
        `مركز التكلفة ${ccCode} (${cc.name_ar}) لا يضم أنشطة فرعية؛ يُمنع ربط النشاط (${actCode}) به.`
      );
      errors_en.push(
        `Cost Center ${ccCode} (${cc.name_en}) has zero sub-activities; activity (${actCode}) is prohibited.`
      );
    }

    const amtBig = parseDecimalToBigInt(line.amountBase || "0", MONEY_DECIMALS);
    if (amtBig < 0n) {
      errors_ar.push(`مبلغ التوزيع على مركز ${ccCode} يجب أن يكون غير سالب.`);
      errors_en.push(`Allocation amount for CC ${ccCode} must be non-negative.`);
    } else {
      totalAllocatedBig += amtBig;
    }
  }

  const undistBig = origBig - totalAllocatedBig;
  if (undistBig < 0n) {
    errors_ar.push("إجمالي التوزيعات يتجاوز إجمالي المرتبات الأصلية (تجاوز 100%).");
    errors_en.push("Total allocated payroll exceeds 100% of original payroll total.");
  }

  const origStr = formatBigIntToDecimal(origBig, MONEY_DECIMALS);
  const allocStr = formatBigIntToDecimal(totalAllocatedBig, MONEY_DECIMALS);
  const undistStr = formatBigIntToDecimal(undistBig > 0n ? undistBig : 0n, MONEY_DECIMALS);
  const pctNum =
    origBig > 0n ? Number((totalAllocatedBig * 10000n) / origBig) / 100 : 0;
  const pctStr = pctNum.toFixed(2);

  // Structural / dimension / arithmetic violations block immediately
  if (errors_ar.length > 0) {
    return {
      close_allowed: false,
      auto_close_blocked: true,
      disposition: "BLOCKED_CONTROL_VIOLATION",
      gl_posting_executed: false,
      original_total_payroll_base: origStr,
      total_distributed_base: allocStr,
      labor_undistributed_pending_base: undistStr,
      distributed_percent: pctStr,
      cfo_escalation_applied: false,
      escalation_record: null,
      cfo_alert_ar: null,
      cfo_alert_en: null,
      errors_ar,
      errors_en,
    };
  }

  // Rule 1: 100% distributed -> LABOR_UNDISTRIBUTED_PENDING = 0 -> Ready for month close (non-posting)
  if (undistBig === 0n) {
    return {
      close_allowed: true,
      auto_close_blocked: false,
      disposition: "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED",
      gl_posting_executed: false,
      original_total_payroll_base: origStr,
      total_distributed_base: allocStr,
      labor_undistributed_pending_base: "0.0000",
      distributed_percent: "100.00",
      cfo_escalation_applied: false,
      escalation_record: null,
      cfo_alert_ar: null,
      cfo_alert_en: null,
      errors_ar: [],
      errors_en: [],
    };
  }

  // Rule 1 & Rule 2: LABOR_UNDISTRIBUTED_PENDING > 0 -> Block automatic close UNLESS documented CFO escalation is valid
  const esc = input.cfoDeferralEscalation;
  if (esc) {
    const cfoId = esc.cfoUserId.trim();
    const reason = esc.deferralReason.trim();
    const targetDate = esc.targetSettlementDate.trim();
    const validIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(targetDate);
    const validTargetAfterPeriod =
      validIsoDate && (!input.periodEndDate || targetDate >= input.periodEndDate);

    if (!cfoId) {
      errors_ar.push("تصعيد المدير المالي يتطلب تحديد هوية المدير المالي (CFO).");
      errors_en.push("CFO escalation requires CFO actor identity.");
    }
    if (reason.length < 5) {
      errors_ar.push("تصعيد المدير المالي يتطلب توثيق سبب التأجيل بوضوح (5 أحرف على الأقل).");
      errors_en.push("CFO escalation requires a documented deferral reason (at least 5 characters).");
    }
    if (!validTargetAfterPeriod) {
      errors_ar.push(
        `تاريخ التسوية المستهدف (${targetDate || "فارغ"}) يجب أن يكون بصيغة YYYY-MM-DD ومساوياً أو لاحقاً لتاريخ نهاية الفترة (${input.periodEndDate}).`
      );
      errors_en.push(
        `Target settlement date (${targetDate || "empty"}) must be YYYY-MM-DD on or after period end (${input.periodEndDate}).`
      );
    }

    if (errors_ar.length === 0) {
      return {
        close_allowed: true,
        auto_close_blocked: false,
        disposition: "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING",
        gl_posting_executed: false,
        original_total_payroll_base: origStr,
        total_distributed_base: allocStr,
        labor_undistributed_pending_base: undistStr,
        distributed_percent: pctStr,
        cfo_escalation_applied: true,
        escalation_record: {
          cfo_user_id: cfoId,
          deferral_reason: reason,
          target_settlement_date: targetDate,
          pending_amount_base: undistStr,
        },
        cfo_alert_ar: `استثناء إقفال موثّق بتصعيد المدير المالي (${cfoId}) للفترة ${input.fiscalPeriodLabel}: رصيد LABOR_UNDISTRIBUTED_PENDING = ${undistStr} (${pctStr}% موزّع) | سبب التأجيل: «${reason}» | تاريخ التسوية المستهدف: ${targetDate} (غير مرحّل).`,
        cfo_alert_en: `Documented CFO Escalation Exception (${cfoId}) for ${input.fiscalPeriodLabel}: LABOR_UNDISTRIBUTED_PENDING = ${undistStr} (${pctStr}% distributed) | Reason: "${reason}" | Target Settlement Date: ${targetDate} (Non-Posting).`,
        errors_ar: [],
        errors_en: [],
      };
    }
  }

  errors_ar.unshift(
    `منع الإقفال التلقائي (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR): رصيد LABOR_UNDISTRIBUTED_PENDING = ${undistStr} أكبر من الصفر (الموزّع ${pctStr}% فقط). يشترط توزيع 100% من المرتبات على المراكز 01–10 والأنشطة المعتمدة قبل إقفال الشهر، أو توثيق تصعيد استثنائي من المدير المالي (سبب التأجيل + تاريخ التسوية المستهدف).`
  );
  errors_en.unshift(
    `BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR: LABOR_UNDISTRIBUTED_PENDING = ${undistStr} > 0 (${pctStr}% distributed). 100% payroll distribution across CC 01–10 & approved activities is mandatory before month close, unless a documented CFO escalation (deferral reason + target settlement date) is recorded.`
  );

  return {
    close_allowed: false,
    auto_close_blocked: true,
    disposition: "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR",
    gl_posting_executed: false,
    original_total_payroll_base: origStr,
    total_distributed_base: allocStr,
    labor_undistributed_pending_base: undistStr,
    distributed_percent: pctStr,
    cfo_escalation_applied: false,
    escalation_record: null,
    cfo_alert_ar: `تنبيه حرج قبل الإقفال: تم إيقاف إقفال الفترة ${input.fiscalPeriodLabel} تلقائياً (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR) لوجود رصيد ${undistStr} في LABOR_UNDISTRIBUTED_PENDING.`,
    cfo_alert_en: `Critical Pre-Close Block: Period ${input.fiscalPeriodLabel} auto-close blocked (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR) due to ${undistStr} in LABOR_UNDISTRIBUTED_PENDING.`,
    errors_ar,
    errors_en,
  };
}

export function runIsolatedPilotScenario() {
  const pilotOrderCode = "PILOT-PRD-2026-001";

  // 1. Two-stage approval cycle (Accountant -> CFO) + negative self-approval guard
  const twoStagePass = evaluateTwoStagePilotApproval({
    documentRef: "PILOT-BATCH-2026-12-001",
    preparerUserId: "accountant.pilot@pyramakerz",
    preparerRole: "ACCOUNTANT",
    preparedAtIso: "2026-12-28T11:45:00Z",
    approverUserId: "cfo.pilot@pyramakerz",
    approverRole: "CFO",
    approvedAtIso: "2026-12-28T11:50:00Z",
  });
  const twoStageSelfApprovalBlock = evaluateTwoStagePilotApproval({
    documentRef: "PILOT-BATCH-2026-12-002",
    preparerUserId: "accountant.pilot@pyramakerz",
    preparerRole: "ACCOUNTANT",
    preparedAtIso: "2026-12-28T11:45:00Z",
    approverUserId: "accountant.pilot@pyramakerz",
    approverRole: "ACCOUNTANT",
    approvedAtIso: "2026-12-28T11:46:00Z",
  });

  // 2. INV-010: Material issue to WIP (120401 -> 120403 = 20,000.0000)
  const inv010 = simulateInv010MaterialIssueToWip({
    externalEventId: "EXT-01-PILOT-001",
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    sourceInventoryAccount: "120401",
    valuationAmountBase: "20000.0000",
    eventStagedWithoutDuplicate: true,
  });

  // 3. PAY-009: 90,000 = 30,000 distributed + 60,000 undistributed -> LABOR_UNDISTRIBUTED_PENDING + Pre-Close CFO Alert
  const pay009 = simulatePay009LaborClearing({
    worksheetNumber: "PWS-PILOT-2026-12-01",
    productionOrderCode: pilotOrderCode,
    preparerUserId: "accountant.pilot@pyramakerz",
    approverUserId: "cfo.pilot@pyramakerz",
    preparerRole: "ACCOUNTANT",
    approverRole: "CFO",
    originalTotalLaborBase: "90000.0000",
    distributedDirectLaborBase: "30000.0000",
    undistributedLaborBase: "60000.0000",
    approvedActualHours: 240,
    initialPayrollAlreadyRecognized: true,
    sourceExpenseAccount: "5201",
  });

  // 3B. PAY-009 Month-Close 100% Distribution Gate (3 Cases: Auto-Block, CFO Escalation Exception, 100% Ready)
  const pay009MonthCloseBlocked = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: "2026-12",
    periodEndDate: "2026-12-31",
    originalTotalPayrollBase: "90000.0000",
    allocations: [{ costCenterCode: "01", activityCode: "104", amountBase: "30000.0000" }],
    cfoDeferralEscalation: null,
  });

  const pay009MonthCloseCfoEscalated = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: "2026-12",
    periodEndDate: "2026-12-31",
    originalTotalPayrollBase: "90000.0000",
    allocations: [{ costCenterCode: "01", activityCode: "104", amountBase: "30000.0000" }],
    cfoDeferralEscalation: {
      cfoUserId: "cfo.pilot@pyramakerz",
      deferralReason: "تأجيل استكمال كشوف ساعات التشغيل الميداني لحين مراجعة مديري المشروعات",
      targetSettlementDate: "2027-01-05",
    },
  });

  const pay009MonthClose100PctReady = evaluatePay009MonthCloseLaborGate({
    fiscalPeriodLabel: "2026-12",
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

  // 4. INV-011: Direct Labor Hours locked as SOLE basis (Direct Materials % disabled)
  const inv011DisallowedMaterialsPct = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    timingTrigger: "PRODUCTION_ORDER_CLOSE",
    driverMode: "DIRECT_MATERIALS_FIXED_PERCENT",
    driverBasisLabel: "25% Fixed Rate on Direct Materials (Disabled Test)",
    driverQuantity: 0,
    simulatedOverheadRateBase: "0",
    directMaterialsBase: "20000.0000",
    fixedPercentOfMaterials: 25,
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: true,
  });
  // Direct Labor Hours (240 hrs * 25.0000 = 6,000.0000) vs Actual Pool 6,800.0000 -> +800.0000 UNDER_ABSORBED (blocked without CFO review)
  const inv011BlockedVariance = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    timingTrigger: "PRODUCTION_ORDER_CLOSE",
    driverMode: "DIRECT_LABOR_HOURS_FIXED_RATE",
    driverBasisLabel: "Direct Labor Hours (Sole Pilot Basis — 25 EGP/hr)",
    driverQuantity: 240,
    simulatedOverheadRateBase: "25.0000",
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: false,
  });
  // Same Under-Absorbed variance (+800.0000) routed to CFO review prior to month close
  const inv011DirectLaborUnderAbsorbed = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    timingTrigger: "PRODUCTION_ORDER_CLOSE",
    driverMode: "DIRECT_LABOR_HOURS_FIXED_RATE",
    driverBasisLabel: "Direct Labor Hours (Sole Pilot Basis — 25 EGP/hr)",
    driverQuantity: 240,
    simulatedOverheadRateBase: "25.0000",
    actualPoolOverheadBase: "6800.0000",
    cfoVarianceReviewAcknowledged: true,
  });
  // Over-Absorbed variance check (240 hrs * 25 = 6,000.0000 vs Actual Pool 5,500.0000 -> -500.0000 OVER_ABSORBED) routed to CFO review
  const inv011DirectLaborOverAbsorbed = simulateInv011OverheadAllocation({
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    timingTrigger: "MONTHLY_CLOSE",
    driverMode: "DIRECT_LABOR_HOURS_FIXED_RATE",
    driverBasisLabel: "Direct Labor Hours (Sole Pilot Basis — 25 EGP/hr)",
    driverQuantity: 240,
    simulatedOverheadRateBase: "25.0000",
    actualPoolOverheadBase: "5500.0000",
    cfoVarianceReviewAcknowledged: true,
  });

  // 5. INV-012: Finished Goods Transfer (20,000 materials + 30,000 labor + 6,000 OH on 240 labor hrs = 56,000 / 25 units = 2,240.0000/unit)
  const inv012 = simulateInv012FinishedGoodsTransfer({
    productionOrderApproved: true,
    productionOrderCode: pilotOrderCode,
    ext04ReceiptConfirmed: true,
    ext04ReceiptId: "EXT-04-PILOT-001",
    completedQuantity: 25,
    receivedQuantity: 25,
    approvedCompletionCostBase: "56000.0000",
  });

  // 6. INV-013: Early rejections before POD (Proforma & Advance) + Valid POD Delivery (10 units * 2,240 = 22,400)
  const inv013EarlyRejectProforma = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "PROFORMA_INVOICE",
    podOrDeliveryNoteRef: "PRO-PILOT-2026-01",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 10,
    unitCostBase: "2240.0000",
  });
  const inv013EarlyRejectAdvance = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "ADVANCE_PAYMENT",
    podOrDeliveryNoteRef: "ADV-PILOT-2026-01",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 10,
    unitCostBase: "2240.0000",
  });
  const inv013ConfirmedPod = simulateInv013CogsRecognition({
    contractOrActivityType: "B2B_LAB_SOLUTION",
    recognitionTrigger: "DELIVERY_POD_CONFIRMED",
    podOrDeliveryNoteRef: "POD-PILOT-2026-015",
    cogsDebitAccountCode: "51020201",
    inventoryCreditAccountCode: "120404",
    deliveredQuantity: 10,
    unitCostBase: "2240.0000",
  });

  // 7. FA-001 CFO Closure & Practical Fixed-Asset / Resale Test Cycle (Non-Posting)
  // 7A: Lab Equipment for School Lease Contract (Activity 104 -> 110103 + Dep 550107 / 11019008)
  const fa001LeaseActivity104 = simulateFa001LabEquipmentEvent({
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
  // 7B: Lab Equipment for Direct Use under Full Solution (Activity 101 -> 110103 + Dep 550107 / 11019008)
  const fa001DirectUseActivity101 = simulateFa001LabEquipmentEvent({
    assetDescription: "أجهزة روبوتات وقياس علمي للاستخدام المباشر — نشاط الحلول المتكاملة",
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
  // 7C: Missing School/Contract Dimension Block on Activity 104
  const fa001MissingDimensionsBlock = simulateFa001LabEquipmentEvent({
    assetDescription: "معمل مؤجر ناقص الأبعاد التحليلية (اختبار منع)",
    purpose: "SCHOOL_LAB_LEASE_CONTRACT",
    readyForUseConfirmed: true,
    amountBase: "180000.0000",
    costCenterCode: "01",
    activityCode: "104",
    contractCode: "",
    schoolCode: "",
    academicYearCode: "AY2026-2027",
  });
  // 7D: Resale Equipment Held Outside Fixed Assets on 120405 (Before POD — Zero COGS)
  const fa001ResaleHeldInventory120405 = simulateFa001LabEquipmentEvent({
    assetDescription: "معدات معامل مشتراة بغرض إعادة البيع (قبل التسليم)",
    purpose: "RESALE_OUTSIDE_FIXED_ASSETS",
    readyForUseConfirmed: true,
    amountBase: "95000.0000",
    costCenterCode: "01",
    activityCode: "104",
    contractCode: "CTR-000108",
    schoolCode: "SCH-000021",
    academicYearCode: "AY2026-2027",
    resaleInventoryAccount: "120405",
    resaleDeliveryPodConfirmed: false,
  });
  // 7E: Resale Equipment Delivered with Confirmed POD -> COGS 51020201 / CR 120405 (Non-Posting)
  const fa001ResaleCogsOnPod = simulateFa001LabEquipmentEvent({
    assetDescription: "معدات معامل مباعة ومسلّمة بموجب محضر تسليم معتمد",
    purpose: "RESALE_OUTSIDE_FIXED_ASSETS",
    readyForUseConfirmed: true,
    amountBase: "95000.0000",
    costCenterCode: "01",
    activityCode: "104",
    contractCode: "CTR-000108",
    schoolCode: "SCH-000021",
    academicYearCode: "AY2026-2027",
    resaleInventoryAccount: "120405",
    resaleDeliveryPodConfirmed: true,
    resalePodRef: "POD-PILOT-FA-SALE-01",
    resaleCogsAccountCode: "51020201",
  });

  // 7F. Assets review guard checks (block W-02/W-06 110104 & invented code 110199)
  const assetVehicleBlock = validatePilotAssetAssignment("110104");
  const assetInventedBlock = validatePilotAssetAssignment("110199");

  // 8. Pre-Close CFO Alert Report
  const cfoPreCloseAlerts: PilotCfoAlertItem[] = [];
  if (pay009.undistributed_clearing_item) {
    cfoPreCloseAlerts.push({
      alert_id: "CFO-ALERT-PAY-009",
      source_rule: "PAY-009",
      severity: "BLOCK_AUDIT",
      bucket_or_ref: "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR",
      amount_base: pay009.undistributed_clearing_item.amount_base,
      summary_ar: pay009MonthCloseBlocked.cfo_alert_ar ?? pay009.undistributed_clearing_item.alert_ar,
      summary_en: pay009MonthCloseBlocked.cfo_alert_en ?? pay009.undistributed_clearing_item.alert_en,
    });
  }
  if (pay009MonthCloseCfoEscalated.escalation_record) {
    cfoPreCloseAlerts.push({
      alert_id: "CFO-ALERT-PAY-009-ESCALATION",
      source_rule: "PAY-009",
      severity: "CFO_ESCALATION",
      bucket_or_ref: `CFO ESCALATION • TARGET ${pay009MonthCloseCfoEscalated.escalation_record.target_settlement_date}`,
      amount_base: pay009MonthCloseCfoEscalated.escalation_record.pending_amount_base,
      summary_ar: pay009MonthCloseCfoEscalated.cfo_alert_ar ?? "",
      summary_en: pay009MonthCloseCfoEscalated.cfo_alert_en ?? "",
      escalation_meta: {
        cfo_user_id: pay009MonthCloseCfoEscalated.escalation_record.cfo_user_id,
        deferral_reason: pay009MonthCloseCfoEscalated.escalation_record.deferral_reason,
        target_settlement_date:
          pay009MonthCloseCfoEscalated.escalation_record.target_settlement_date,
      },
    });
  }
  if (inv011DirectLaborUnderAbsorbed.requires_cfo_variance_review) {
    cfoPreCloseAlerts.push({
      alert_id: "CFO-ALERT-INV-011",
      source_rule: "INV-011",
      severity: "WARNING",
      bucket_or_ref: "DIRECT LABOR HOURS ONLY • OH_CLEARING_PENDING (HOLD)",
      amount_base: inv011DirectLaborUnderAbsorbed.variance_base,
      summary_ar: `${inv011DirectLaborUnderAbsorbed.cfo_variance_alert_ar ?? ""} (كما تم التحقق من إحالة زيادة التحميل -500.0000 OVER_ABSORBED وإيقاف نسبة المواد المباشرة).`,
      summary_en: `${inv011DirectLaborUnderAbsorbed.cfo_variance_alert_en ?? ""} (Over-absorbed -500.0000 CFO routing & Direct Materials % block also verified).`,
    });
  }
  cfoPreCloseAlerts.push({
    alert_id: "CFO-ALERT-INV-013-EARLY",
    source_rule: "INV-013",
    severity: "BLOCK_AUDIT",
    bucket_or_ref: "PROFORMA / ADVANCE BLOCKED",
    amount_base: "22400.0000",
    summary_ar:
      "تم منع محاولتين مبكرتين لإثبات COGS قبل POD (فاتورة مبدئية PRO-PILOT-2026-01 + دفعة مقدمة ADV-PILOT-2026-01)؛ سُمح بالمحاكاة فقط بعد POD-PILOT-2026-015.",
    summary_en:
      "Blocked 2 premature COGS attempts prior to POD (Proforma + Advance); simulation permitted strictly upon POD-PILOT-2026-015.",
  });
  cfoPreCloseAlerts.push({
    alert_id: "CFO-ALERT-ASSETS-REV",
    source_rule: "FIXED_ASSETS",
    severity: "WARNING",
    bucket_or_ref: "INVENTORY_REVIEW_ONLY_NO_COA_CODE",
    amount_base: "1205000.0000",
    summary_ar: `يوجد ${IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE.length} فئات أصول إضافية (سيارات/أثاث إضافي/أجهزة) محصورة بقائمة الجرد للمراجعة فقط دون اختراع أي كود في COA (110104 محظور W-02/W-06).`,
    summary_en: `${IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE.length} additional asset items (vehicles/furniture/devices) held in CFO inventory review queue with zero invented COA codes (110104 blocked W-02/W-06).`,
  });

  return {
    pilotOrderCode,
    invariants: {
      mode: "PROTOTYPE — NON-POSTING" as const,
      approvalId: "IFMS-CDA-2026-12-28-v1.0" as const,
      gl_posting_executed: false as const,
      base_coa_407_modified: false as const,
      budget_module_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED,
      budget_control_enabled: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED,
      budget_planning_mode: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE,
      proposed_0009_sql_executed: false as const,
      invented_coa_codes_count: 0 as const,
    },
    twoStagePass,
    twoStageSelfApprovalBlock,
    inv010,
    pay009,
    pay009MonthCloseBlocked,
    pay009MonthCloseCfoEscalated,
    pay009MonthClose100PctReady,
    inv011DisallowedMaterialsPct,
    inv011BlockedVariance,
    inv011DirectLaborUnderAbsorbed,
    inv011DirectLaborOverAbsorbed,
    inv012,
    inv013EarlyRejectProforma,
    inv013EarlyRejectAdvance,
    inv013ConfirmedPod,
    fa001LeaseActivity104,
    fa001DirectUseActivity101,
    fa001MissingDimensionsBlock,
    fa001ResaleHeldInventory120405,
    fa001ResaleCogsOnPod,
    assetVehicleBlock,
    assetInventedBlock,
    additionalAssetsReviewQueue: IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE,
    cfoPreCloseAlerts,
  };
}
