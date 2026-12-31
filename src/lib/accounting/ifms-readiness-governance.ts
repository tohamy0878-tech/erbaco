/**
 * IFMS READINESS MATRIX, BUDGET GOVERNANCE FLAGS, SoD & HOLD REGISTER (2026-12-27)
 * -----------------------------------------------------------------------------
 * Authoritative Source:
 *   IFMS_Antigravity_Design_Package_v0_1_2026-12-26_READINESS_UPDATED.zip
 *   - IFMS_Unified_Accounting_Posting_Matrix_and_Module_Controls_Rev0_1.xlsx
 *     (SHA-256: 8833a14d22a7cdf6c92a3dd793b8ece3cc2125e35a3aaf46a58617116f555e0b)
 *   - IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx
 *     (Actual SHA-256: 0512c8b16fe4e7ace7fa1568bf370c668a1590e64ce972815561812a74e77de0;
 *      NOTE: Manifest listed 9be6e086... — logged transparently in manifestDiscrepancies)
 *
 * Non-Negotiable Owner Directives (2026-12-27):
 *   1. BUDGET_MODULE_ENABLED = false  (BUDGET_PLANNING_MODE = "DISABLED")
 *   2. BUDGET_CONTROL_ENABLED = false (BUDGET_CONTROL_MODE = "DISABLED")
 *   3. Handoff Decision = CONDITIONAL DESIGN HANDOFF – NOT PRODUCTION AUTHORIZATION
 *   4. Verified Expenses/Advances/Custody COA:
 *        - 120601   (Personal Advances — Postable)
 *        - 12060201 (Temporary Custody — Postable)
 *        - 12010103 (Permanent Cash Custody / Other Safes — Postable)
 *        - 120602   (Parent Custody Group — NON-POSTABLE)
 */

export type BudgetPlanningMode = "DISABLED" | "PLANNING_ONLY";
export type BudgetControlMode = "DISABLED" | "WARNING" | "BLOCK";
export type BudgetControlScope = "GLOBAL" | "LEGAL_ENTITY";

export interface IfmsBudgetFeatureSettings {
  BUDGET_MODULE_ENABLED: boolean;
  BUDGET_PLANNING_MODE: BudgetPlanningMode;
  BUDGET_CONTROL_ENABLED: boolean;
  BUDGET_CONTROL_MODE: BudgetControlMode;
  BUDGET_CONTROL_SCOPE: BudgetControlScope;
  BUDGET_MODULE_EFFECTIVE_DATE: string;
  BUDGET_MODULE_APPROVAL_REF: string;
  BUDGET_CONTROL_EFFECTIVE_DATE: string;
  BUDGET_CONTROL_APPROVAL_REF: string;
  policy_note_ar: string;
  policy_note_en: string;
}

/**
 * Default company-wide Budget Module & Budgetary Control settings per Owner Directive (2026-12-27).
 * Both module planning and budgetary control are OFF until company budget policy is approved.
 */
export const IFMS_BUDGET_MODULE_SETTINGS: Readonly<IfmsBudgetFeatureSettings> = {
  BUDGET_MODULE_ENABLED: false,
  BUDGET_PLANNING_MODE: "DISABLED",
  BUDGET_CONTROL_ENABLED: false,
  BUDGET_CONTROL_MODE: "DISABLED",
  BUDGET_CONTROL_SCOPE: "GLOBAL",
  BUDGET_MODULE_EFFECTIVE_DATE: "",
  BUDGET_MODULE_APPROVAL_REF: "",
  BUDGET_CONTROL_EFFECTIVE_DATE: "",
  BUDGET_CONTROL_APPROVAL_REF: "",
  policy_note_ar:
    "موديول الموازنة والرقابة الموازنية معطّلان حالياً بقرار مالك المشروع لحين اعتماد سياسة الموازنات (G-34 إلى G-36). التصميم المستقبلي محفوظ والبيانات التاريخية للقراءة والتدقيق فقط؛ ويستمر تسجيل المشتريات والعقود والقيود المحاسبية في الموديولات المصدرية دون أي تأثر.",
  policy_note_en:
    "Budget Module and Budgetary Control are currently DISABLED per Project Owner directive pending budget policy approval (G-34 to G-36). Future design & historical audit data are preserved read-only; operational PR/PO/contracts/GL postings continue unaffected.",
};

export const IFMS_BUDGET_ACTIVATION_CONDITIONS: readonly {
  step: number;
  ar: string;
  en: string;
}[] = [
  {
    step: 1,
    ar: "اعتماد نطاق الموازنة والتقويم والنسخة السارية والجهة صاحبة الاعتماد.",
    en: "Approve budget scope, calendar, active version, and approval authority.",
  },
  {
    step: 2,
    ar: "اعتماد ربط بنود الموازنة بحسابات COA والأبعاد الصالحة دون حسابات تجميعية أو افتراضية.",
    en: "Approve budget line mapping to active postable COA accounts & valid dimensions.",
  },
  {
    step: 3,
    ar: "اعتماد سياسة فحص الموازنة ونمط WARNING أو BLOCK وحدود التجاوز والاستثناءات.",
    en: "Approve budget check policy (WARNING/BLOCK), override limits, and exception workflows.",
  },
  {
    step: 4,
    ar: "اعتماد نقطة تسجيل الالتزام وتحريره عند الاستلام/الفاتورة ومنع خصم الالتزام والفعلي مرتين.",
    en: "Approve commitment recognition/release timing at GRN/Invoice with zero double-consumption.",
  },
  {
    step: 5,
    ar: "اكتمال اختبارات التصميم وSIT/UAT وقبول مالك العملية وتفويض تفعيل منفصل.",
    en: "Complete design verification, SIT/UAT, process owner acceptance, and separate activation sign-off.",
  },
  {
    step: 6,
    ar: "تسجيل مرجع الموافقة وتاريخ السريان وهوية المنفذ في سجل تدقيق غير قابل للمحو.",
    en: "Record approval reference, effective date, and actor identity in immutable audit log.",
  },
];

/**
 * Enforces the mandatory governance invariant between Budget Module availability
 * and Budgetary Control activation (G-34, G-35, G-36).
 */
export function validateBudgetFeatureSettingsTransition(
  next: Partial<IfmsBudgetFeatureSettings>
): { valid: boolean; errors_ar: string[]; errors_en: string[] } {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const modEnabled = Boolean(next.BUDGET_MODULE_ENABLED);
  const ctrlEnabled = Boolean(next.BUDGET_CONTROL_ENABLED);
  const planMode = next.BUDGET_PLANNING_MODE ?? "DISABLED";
  const ctrlMode = next.BUDGET_CONTROL_MODE ?? "DISABLED";

  if (!modEnabled && ctrlEnabled) {
    errors_ar.push(
      "مخالفة ضابط الموازنة (G-35/G-36): يجب أن يظل BUDGET_CONTROL_ENABLED=FALSE ما دام BUDGET_MODULE_ENABLED=FALSE."
    );
    errors_en.push(
      "Governance violation (G-35/G-36): BUDGET_CONTROL_ENABLED must remain FALSE while BUDGET_MODULE_ENABLED is FALSE."
    );
  }
  if (!modEnabled && planMode !== "DISABLED") {
    errors_ar.push(
      "لا يسمح بنمط PLANNING_ONLY إلا بعد تفعيل BUDGET_MODULE_ENABLED=TRUE."
    );
    errors_en.push(
      "PLANNING_ONLY mode requires BUDGET_MODULE_ENABLED=TRUE."
    );
  }
  if (!ctrlEnabled && ctrlMode !== "DISABLED") {
    errors_ar.push(
      "لا يسمح باختيار WARNING أو BLOCK بينما الرقابة الموازنية معطلة (BUDGET_CONTROL_ENABLED=FALSE)."
    );
    errors_en.push(
      "WARNING or BLOCK requires BUDGET_CONTROL_ENABLED=TRUE."
    );
  }
  if (modEnabled && !next.BUDGET_MODULE_APPROVAL_REF?.trim()) {
    errors_ar.push(
      "يلزم تسجيل مرجع اعتماد سياسة/إتاحة الموديول (BUDGET_MODULE_APPROVAL_REF) قبل التفعيل."
    );
    errors_en.push(
      "BUDGET_MODULE_APPROVAL_REF is mandatory before enabling Budget Module."
    );
  }
  if (modEnabled && !next.BUDGET_MODULE_EFFECTIVE_DATE?.trim()) {
    errors_ar.push(
      "يلزم تحديد تاريخ سريان إتاحة الموديول (BUDGET_MODULE_EFFECTIVE_DATE) قبل التفعيل."
    );
    errors_en.push(
      "BUDGET_MODULE_EFFECTIVE_DATE is mandatory before enabling Budget Module."
    );
  }
  if (ctrlEnabled && !next.BUDGET_CONTROL_APPROVAL_REF?.trim()) {
    errors_ar.push(
      "يلزم تسجيل مرجع موافقة منفصل لتفعيل الرقابة الموازنية (BUDGET_CONTROL_APPROVAL_REF)."
    );
    errors_en.push(
      "Separate BUDGET_CONTROL_APPROVAL_REF is mandatory before enabling Budgetary Control."
    );
  }

  return { valid: errors_ar.length === 0, errors_ar, errors_en };
}

export const IFMS_FIELD_PILOT_MODE = {
  mode: "PILOT / NON-STATUTORY" as const,
  active: true as const,
  effectiveDate: "2026-12-29",
  orderRef: "CFO-SIT-UAT-ORDER-2026-12-29",
  bannerTitle_ar: "تنبيه وضع التشغيل التجريبي الميداني (PILOT / NON-STATUTORY)",
  bannerTitle_en: "FIELD PILOT MODE NOTICE (PILOT / NON-STATUTORY)",
  bannerMessage_ar:
    "المخرجات والتقارير الحالية مخصّصة للاختبار التجريبي الميداني فقط، وليست اعتماداً رسمياً ولا إقراراً ضريبياً ولا قوائم مالية قانونية.",
  bannerMessage_en:
    "All current outputs and reports are strictly for Field Pilot testing (PILOT / NON-STATUTORY) and do NOT constitute official approval, a tax return, or statutory financial statements.",
  guardrailsSummary_ar:
    "القيود الإلزامية بلا تغيير: GL Posted = FALSE • شجرة الـ 407 حسابات دون تعديل • الموازنة معطّلة بالكامل (FALSE/DISABLED) • استمرار إغلاق 110104 • الحفاظ الكامل على قواعد TAX-001 وBANK-002 وWHT.",
  guardrailsSummary_en:
    "Mandatory Guardrails Unchanged: GL Posted = FALSE • 407 COA Unmodified • Budget Disabled (FALSE/DISABLED) • 110104 Closed • TAX-001, BANK-002 & WHT Rules Fully Enforced.",
  statutoryFilingProhibited: true as const,
  officialApprovalProhibited: true as const,
  glPosted: false as const,
  baseCoa407Unchanged: true as const,
  budgetModuleEnabled: false as const,
  budgetControlEnabled: false as const,
  budgetPlanningMode: "DISABLED" as const,
  vehicles110104Closed: true as const,
  enforcedRules: ["TAX-001", "BANK-002", "WHT_MANUAL_ONLY", "FA-001", "PAY-009", "INV-011", "INV-013"] as const,
} as const;

export const IFMS_CFO_SIT_UAT_FINAL_ORDER = {
  orderRef: "CFO-SIT-UAT-ORDER-2026-12-29",
  taxRuleRef: "TAX-001",
  fieldPilotMode: IFMS_FIELD_PILOT_MODE.mode,
  approvalDate: "2026-12-29",
  scope: "PILOT / NON-STATUTORY — ISOLATED SIT/UAT (GL Posted = FALSE)",
  checklistFile: "public/ifms-checklist-approval.html",
  checklistUrl: "/ifms-checklist-approval.html",
  invariants: {
    glPosted: false as const,
    baseCoa407Unchanged: true as const,
    budgetModuleEnabled: false as const,
    budgetControlEnabled: false as const,
    budgetPlanningMode: "DISABLED" as const,
  },
  tax001Rules: [
    {
      id: "TAX-001-VAT",
      accounts: ["220401", "12060701", "110103"] as const,
      title_ar: "ضريبة القيمة المضافة — الفصل الإلزامي وشروط المدخلات وعزل الأصول الثابتة",
      title_en: "VAT — Mandatory Line Separation, 3 Input-VAT Conditions & 110103 FA Isolation",
      rule_ar:
        "منع دمج بند خاضع (14%) مع بند معفى في سطر فاتورة واحد (كود ضريبي مستقل لكل بند)؛ قبول 12060701 مشروط بـ 3 شروط (فاتورة ضريبية/إلكترونية مستوفية + إثبات سداد/تسوية + ارتباط بنشاط خاضع)؛ وعزل ضريبة معدات المعامل (110103) عن التشغيل اليومي في تقارير المشتريات.",
      rule_en:
        "Never mix 14% taxable & exempt items on one line; 12060701 input VAT requires e-invoice + payment proof + taxable activity link; isolate 110103 Fixed Asset VAT from daily operations in purchase reports.",
    },
    {
      id: "TAX-001-WHT",
      accounts: ["220402", "12060702"] as const,
      title_ar: "الخصم والتحصيل — يدوي للمراجعة وفصل العقود المختلطة أو التصعيد القانوني",
      title_en: "WHT — Manual Review Only & Mixed-Contract Separation or Legal Escalation",
      rule_ar:
        "المسار المعتمد يدوي للمراجعة قبل الترحيل مع منع الاستقطاع الآلي بالمرحلة الأولى؛ وفي العقود المختلطة (توريد + تركيب/تشغيل) يُفصل الوعاء بحسب قيمة كل مكون، وعند تعذّر الفصل يُحال للمراجعة القانونية قبل أي ترحيل.",
      rule_en:
        "Manual-for-review before posting (Phase 1 auto-deduction blocked); mixed supply+installation contracts split by component value or escalated to Legal Review when inseparable.",
    },
    {
      id: "TAX-001-RECON",
      accounts: ["220401", "12060701", "220402", "12060702"] as const,
      title_ar: "ضابط المطابقة الشهرية قبل إقفال الشهر (إقرار VAT وشهادات WHT)",
      title_en: "Mandatory Monthly Pre-Close Tax Reconciliation (VAT Return & WHT Certificates)",
      rule_ar:
        "مطابقة إلزامية قبل الإقفال بين أرصدة (220401 / 12060701) وإقرار القيمة المضافة، وبين أرصدة (220402 / 12060702) ونماذج/شهادات الخصم والتحصيل المسلّمة والمستلمة، مع توثيق أي فرق زمني كبند تسوية مستقل.",
      rule_en:
        "Mandatory monthly close reconciliation between 220401/12060701 vs VAT return and 220402/12060702 vs WHT forms/certificates; any timing variance documented as a standalone reconciling item.",
    },
  ] as const,
  items: [
    {
      id: "SIT-ORD-01",
      key: "vat",
      title_ar: "ضريبة القيمة المضافة (VAT)",
      title_en: "Value Added Tax (VAT)",
      accounts: ["220401", "12060701"] as const,
      decision_code: "REVIEW_MODE_WITH_EXEMPT_CONTRACTS",
      decision_ar:
        "إبقاء الفوترة على وضع (مراجعة) مع استثناء العقود المعفاة إن وُجدت لحين استكمال الاعتماد النهائي مع المحاسب القانوني.",
      decision_en:
        "Keep billing in REVIEW mode excluding exempt contracts (if any) pending final sign-off with the external legal auditor.",
    },
    {
      id: "SIT-ORD-02",
      key: "wht",
      title_ar: "الخصم والتحصيل (WHT)",
      title_en: "Withholding Tax (WHT)",
      accounts: ["220402", "12060702"] as const,
      decision_code: "MANUAL_FOR_REVIEW_NO_AUTO_DEDUCTION",
      decision_ar:
        "اعتماد المسار (يدوي للمراجعة) ومنع أي استقطاع آلي غير مراجع على الموردين.",
      decision_en:
        "Manual-for-review workflow ONLY; strictly blocks any unreviewed automatic supplier withholding deduction.",
    },
    {
      id: "SIT-ORD-03",
      key: "banks_treasuries",
      title_ar: "الحسابات البنكية الفعالة والخزائن",
      title_en: "Active Bank Accounts & Treasuries",
      accounts: ["12010201", "12010202", "12010101", "12010102"] as const,
      decision_code: "LOCAL_AND_FOREIGN_WITH_CAIRO_ALEX_TREASURIES",
      decision_ar:
        "اعتماد الحسابات المحلية (12010201) والأجنبية (12010202) معاً مع خزينة القاهرة (12010101) وخزينة الإسكندرية (12010102) ضمن نطاق الاختبار.",
      decision_en:
        "Both local (12010201) & foreign (12010202) bank accounts approved alongside Cairo (12010101) & Alexandria (12010102) treasuries in SIT/UAT scope.",
    },
    {
      id: "SIT-ORD-04",
      key: "fx_bank_002",
      title_ar: "سعر الصرف وعمولات البنك (BANK-002)",
      title_en: "FX Rate Source & Bank Charges (BANK-002)",
      accounts: ["12010202"] as const,
      decision_code: "CBE_REF_PLUS_MANUAL_AND_BANK002_MANUAL",
      decision_ar:
        "اعتماد مرجع سعر البنك المركزي مع إتاحة الإدخال اليدوي، وإبقاء عمولات البنك (BANK-002) يدوية للمراجعة.",
      decision_en:
        "Central Bank (CBE) reference rate with manual entry allowed; BANK-002 bank charges remain manual for review.",
    },
    {
      id: "SIT-ORD-05",
      key: "lab_useful_life",
      title_ar: "العمر الإنتاجي لمعدات المعامل",
      title_en: "Lab Equipment Useful Life",
      accounts: ["110103", "11019008", "550107"] as const,
      decision_code: "FIXED_60_MONTHS_5_YEARS",
      decision_ar:
        "تثبيت (60 شهراً / 5 سنوات) كإطار قياسي للاختبار على 110103 مع مجمع 11019008 ومصروف 550107.",
      decision_en:
        "Fixed at 60 months (5 years) standard for testing on 110103 with accumulated dep 11019008 and expense 550107.",
    },
    {
      id: "SIT-ORD-06",
      key: "capex_vehicles_110104",
      title_ar: "الحد الأدنى للرسملة والسيارات (110104)",
      title_en: "CapEx Threshold & Vehicles (110104)",
      accounts: ["110104"] as const,
      decision_code: "DEFERRED_FOR_INVENTORY_POSTING_CLOSED",
      decision_ar:
        "إبقاء البند (مؤجل للحصر) وإغلاق الترحيل على 110104 والأصول الإضافية حتى اكتمال الجرد الفعلي.",
      decision_en:
        "Deferred pending physical inventory count; posting remains strictly closed on 110104 and additional review-queue assets.",
    },
  ] as const,
} as const;

export const IFMS_RELEASE_GOVERNANCE_SUMMARY = {
  packageVersion:
    "IFMS Antigravity Design Package v0.3 (PILOT / NON-STATUTORY — COA-CR-FA-2026-12-29 + Rev4 Locked; Base v0.1 & Manifest v0.2 Preserved)",
  reviewDate: "2026-12-30",
  handoffDecision:
    "PILOT / NON-STATUTORY (GOVERNED v0.3 PILOT RELEASE — GL=FALSE) – NOT OFFICIAL APPROVAL OR TAX FILING",
  fieldPilotMode: IFMS_FIELD_PILOT_MODE,
  ws01Status: "OPEN – NOT FROZEN",
  baselineFreezeStatus: "NOT APPROVED (PILOT / NON-STATUTORY — GL Posted = FALSE)",
  doc06Status: "NOT AUTHORIZED / NOT STARTED (PILOT / NON-STATUTORY — GL Posted = FALSE)",
  sitUatStatus:
    "ISOLATED PILOT / UAT ROUND 3 PASSED (v0.3 NON-POSTING / GL=FALSE; LIVE PRODUCTION SIT/UAT NOT EXECUTED)",
  v03PilotRelease: {
    releaseId: "IFMS-V0.3-PILOT-2026-12-30",
    manifestVersion: "0.3-PILOT-NON-STATUTORY-APPROVED",
    releaseDate: "2026-12-30",
    sourceScope: "COA-CR-FA-2026-12-29 (Rev3) + Rev4 Locked (REV4-GATE-DRY-RUN-2026-12-30)",
    fieldPilotMode: "PILOT / NON-STATUTORY",
    glPostingExecuted: false as const,
    budgetModuleEnabled: false as const,
    budgetControlEnabled: false as const,
    budgetPlanningMode: "DISABLED" as const,
    baseCoa407Unchanged: true as const,
    unifiedOverlayTotalCount: 427,
    unifiedOverlayBaseCount: 407,
    unifiedOverlayRev3AdditionsCount: 11,
    unifiedOverlayRev4AdditionsCount: 9,
    unifiedOverlayDuplicateCount: 0,
    unifiedOverlayPostableCount: 281,
    unifiedOverlayNonPostableCount: 146,
    canonicalOverlay427Sha256:
      "6ac3df88f7b8fde8bb97e392c1ce9e458738fd4ffdece25e68f36c8afbf7bab1",
    manifestFile:
      "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_3_PILOT.json",
    manifestSha256:
      "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3",
    predecessorV02ManifestFile:
      "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json",
    predecessorV02ManifestSha256:
      "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4",
    predecessorV02BackupFile:
      "docs/architecture/backups/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.backup.2026-12-30.json",
    approvalSummaryDoc:
      "docs/architecture/IFMS_V0_3_PILOT_RELEASE_APPROVAL_SUMMARY_2026-12-30.md",
  },
  conditionalDesignApproval: {
    approvalId: "IFMS-CDA-2026-12-28-v1.0",
    approvalDate: "2026-12-28",
    isolatedSitUatRef: "CFO-ISOLATED-SIT-UAT-2026-12-29",
    cfoSitUatOrderRef: "CFO-SIT-UAT-ORDER-2026-12-29",
    checklistHtmlPath: "public/ifms-checklist-approval.html",
    isolatedSitUatMode: "ISOLATED SIT/UAT — NON-POSTING (GL Posted = FALSE)",
    mode: "PROTOTYPE / ISOLATED SIT-UAT — NON-POSTING",
    status:
      "CONDITIONALLY APPROVED (DESIGN & SIMULATION ONLY — NO LIVE POSTING / NO LIVE DB MIGRATION / NO EXTERNAL CONNECTION)",
    gap01Approved: true,
    coaCrAddendumId: "COA-CR-2026-12-28-v1.0",
    coaCrAccountCount: 7,
    baseCoa407Unmodified: true,
    proposed0009Executed: false,
    inv011Status:
      "CONDITIONALLY APPROVED — SIMULATION ONLY (Option B: Sole Basis = Direct Labor Hours ONLY → DR 120403 / CR OH_CLEARING_PENDING HOLD; Direct Materials % Disabled; Pre-Close CFO Review for Over/Under-Absorbed Variances)",
    inv013Status:
      "CONDITIONALLY APPROVED — SIMULATION ONLY (Option B: DR Postable 51* / CR 120404 on POD Only; No Proforma/Advance; 510202 Blocked)",
    fa001ClosureRef: "CFO-FA-001-2026-12-29",
    fa001Status:
      "CFO CLOSED IN PROTOTYPE (NON-POSTING): Ready-for-Use Lab Equipment (Direct Use / School-Lab Lease) → 110103 + Dep 11019008 / 550107 + Contract/School/AY Dimensions (101/104); Resale Separated on 120405/120404 → COGS on POD Only",
    extBoundaryStatus:
      "HOLD / GATED — STAGING & QUARANTINE ONLY (OD-INV-03: Zero External Journals)",
    gatedHoldRules: [
      "INV-011 (Live Posting HOLD — Simulation Only Approved)",
      "INV-013 (Live Posting HOLD — Simulation Only Approved)",
      "EXT-01..EXT-07 (OD-INV-03 Quarantine Only)",
    ] as const,
    blockersBeforeFreezeAndSitUat: [
      "INV-011 Live Driver Policy & Final OH Settlement",
      "INV-013 Live COGS Policy Sign-Off",
      "EXT-01..EXT-07 & Open HOLD Gates",
    ] as const,
  },
  verifiedExpensesCustodyAccounts: {
    personalAdvances: "120601",
    temporaryCustody: "12060201",
    permanentCashCustody: "12010103",
    nonPostableCustodyParent: "120602",
  },
  versionRoles: {
    v0_1: {
      tag: "v0.1",
      title_ar: "الحزمة المرجعية (v0.1)",
      title_en: "Authoritative Reference Package (v0.1)",
      role_ar:
        "الحزمة المرجعية الأساسية (READINESS_UPDATED — 27 ملفاً، دليل الـ 407 حسابات، المراكز 01–10، F13 Rev7/Rev7.1، سجل الـ 53 بوابة).",
      role_en:
        "Base authoritative reference package (READINESS_UPDATED — 27 files, 407-account COA, CC 01–10, F13 Rev7/Rev7.1, 53 HOLD gates).",
    },
    v0_2: {
      tag: "v0.2",
      title_ar: "بصمات SHA-256 (v0.2)",
      title_en: "SHA-256 Integrity Manifest (v0.2)",
      role_ar:
        "سجل بصمات SHA-256 المحدّث لـ GAP-01 (تثبيت بصمتي الملفين المحدّثين مع حفظ بصمتي v0.1 التاريخيتين دون استبدال صامت + نسخة احتياطية مطابقة).",
      role_en:
        "Reconciled SHA-256 integrity manifest for GAP-01 (verified actual hashes with predecessor v0.1 audit trail & immutable backup preserved).",
    },
    v0_3: {
      tag: "v0.3",
      title_ar: "إصدار الاختبار الميداني المحكوم (v0.3 PILOT)",
      title_en: "Governed Pilot Release (v0.3 PILOT)",
      role_ar:
        "الترقية المحكومة لإصدار v0.3 (COA-CR-FA-2026-12-29 + Rev4 Locked — 427 حساباً في الـ Overlay الموحّد بصفر تكرار وبصمة SHA-256 مستقلة مع بقاء GL Posted = FALSE وBUDGET = FALSE).",
      role_en:
        "Governed v0.3 Pilot upgrade (COA-CR-FA-2026-12-29 + Rev4 Locked — 427-account zero-duplicate unified overlay & dedicated SHA-256 manifest; GL Posted = FALSE, BUDGET = FALSE).",
    },
    v1_0: {
      tag: "v1.0",
      title_ar: "ملحق COA-CR (v1.0)",
      title_en: "COA-CR Addendum (v1.0)",
      role_ar:
        "ملحق طلب التغيير الموحّد COA-CR-2026-12-28-v1.0 والاعتماد التصميمي المشروط (7 حسابات إضافية، قواعد PAY-009/INV-010/012 ومحاكاة INV-011/013 فقط).",
      role_en:
        "Controlled addendum COA-CR-2026-12-28-v1.0 & Conditional Design Approval (7 additive accounts, PAY-009/INV-010/012 & INV-011/013 Simulation Only).",
    },
  },
  manifestIntegrity: {
    totalFiles: 27,
    matchedCount: 25,
    discrepancyCount: 2,
    draftReissueFile:
      "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json",
    v02BackupFile:
      "docs/architecture/backups/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.backup.2026-12-30.json",
    activeV03PilotManifestFile:
      "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_3_PILOT.json",
    activeV03PilotManifestSha256:
      "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3",
    gap01ApprovalStatus: "CONDITIONALLY_APPROVED_DESIGN_ONLY",
    draftReissueStatus:
      "CONDITIONALLY APPROVED v0.2 (IFMS-CDA-2026-12-28-v1.0) — GAP-01 Reconciled; Predecessor v0.1 Audit Trail Preserved Without Silent Overwrite",
    coaChangeRequestAddendum:
      "COA-CR-2026-12-28-v1.0 (Conditionally Approved Design Addendum — 7 Additive Leaf Accounts; Base 407 COA Unchanged)",
    independentVerification: {
      verificationId: "SHA256-IND-VER-2026-12-28-01",
      verifiedAtUtc: "2026-12-28T11:39:04Z",
      method:
        "Independent direct ZIP stream SHA-256 (.NET System.Security.Cryptography.SHA256) against IFMS_Antigravity_Design_Package_v0_1_2026-12-26_READINESS_UPDATED.zip",
      evidenceDoc:
        "docs/architecture/IFMS_ISOLATED_SIMULATION_SAMPLE_REPORT_v1_0.md",
      verifiedEntries: [
        {
          file: "IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx",
          sizeBytes: 22245,
          zipEntryLastWriteUtc: "2026-12-27T09:54:52Z",
          v01HistoricalSha256:
            "9be6e086a532d21fb0b2f4b773dfb699acb78bcf8e592488f9455b2b67a3fd6d",
          v02VerifiedSha256:
            "0512c8b16fe4e7ace7fa1568bf370c668a1590e64ce972815561812a74e77de0",
          matchResult: "EXACT_MATCH_V0_2",
        },
        {
          file: "IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx",
          sizeBytes: 28369,
          zipEntryLastWriteUtc: "2026-12-27T09:54:52Z",
          v01HistoricalSha256:
            "6dcc0ec9aa80b2a1fcb37f24f1d1f07b7bfc3b1fd5c6811475b19dfbc9586d51",
          v02VerifiedSha256:
            "3124648dc6ef9937ff975c80ea596582f73cb0e6acc0fc8769c8a159e6fd08b3",
          matchResult: "EXACT_MATCH_V0_2",
        },
      ],
    },
    discrepancies: [
      {
        file: "IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx",
        manifestSha256:
          "9be6e086a532d21fb0b2f4b773dfb699acb78bcf8e592488f9455b2b67a3fd6d",
        actualSha256:
          "0512c8b16fe4e7ace7fa1568bf370c668a1590e64ce972815561812a74e77de0",
      },
      {
        file: "IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx",
        manifestSha256:
          "6dcc0ec9aa80b2a1fcb37f24f1d1f07b7bfc3b1fd5c6811475b19dfbc9586d51",
        actualSha256:
          "3124648dc6ef9937ff975c80ea596582f73cb0e6acc0fc8769c8a159e6fd08b3",
      },
    ],
  },
} as const;

export interface IfmsModuleReadinessItem {
  domain_ar: string;
  readiness_status: string;
  available_scope: string;
  hold_gates: string;
  blockers: string;
  required_step: string;
  handoff_boundary: string;
}

export interface IfmsHoldGateItem {
  gate_id: string;
  workstream: string;
  pending_item: string;
  disposition: string;
  evidence_required: string;
  implementation_status: string;
  dependency_control: string;
}

export type IfmsHoldGateBucket =
  | "closed_by_simulation"
  | "pending_policy_decision"
  | "out_of_current_scope";

export interface IfmsHoldGateBucketSummary {
  bucket: IfmsHoldGateBucket;
  label_ar: string;
  label_en: string;
  description_ar: string;
  description_en: string;
  gate_ids: readonly string[];
}

export const IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY: readonly IfmsHoldGateBucketSummary[] = [
  {
    bucket: "closed_by_simulation",
    label_ar: "مغلقة بالمحاكاة (PROTOTYPE ONLY)",
    label_en: "Closed by Simulation (PROTOTYPE ONLY)",
    description_ar:
      "مغطاة بمحاكاة غير مرحّلة ضمن الاعتماد التصميمي المشروط IFMS-CDA-2026-12-28-v1.0 (PAY-009، INV-011، INV-013، وملحق 5207/5313) مع بقاء الترحيل الحي موقوفاً.",
    description_en:
      "Covered by non-posting simulation under IFMS-CDA-2026-12-28-v1.0 (PAY-009, INV-011, INV-013, and 5207/5313 addendum); live GL posting remains halted.",
    gate_ids: ["G-09", "G-11", "G-13", "G-26"],
  },
  {
    bucket: "pending_policy_decision",
    label_ar: "معلّقة بقرار سياسة",
    label_en: "Pending Policy / Master-Data Decision",
    description_ar:
      "تنتظر قرارات السياسة المحاسبية أو الضريبية أو البيانات الرئيسية المعتمدة (Bank Master، تقييم المخزون، أعمار الأصول، الإيرادات/ECL، التقويم والإقفال) قبل أي ترحيل حي.",
    description_en:
      "Awaiting approved accounting/tax policies or entity master data (Bank Master, inventory valuation, asset lives, revenue/ECL, close calendar) prior to live posting.",
    gate_ids: [
      "G-01",
      "G-02",
      "G-03",
      "G-04",
      "G-05",
      "G-08",
      "G-10",
      "G-12",
      "G-15",
      "G-16",
      "G-17",
      "G-18",
      "G-19",
      "G-20",
      "G-21",
      "G-22",
      "G-23",
      "G-24",
      "G-25",
      "G-27",
      "G-28",
      "G-29",
      "G-30",
      "G-31",
      "G-32",
      "G-33",
      "G-37",
      "G-38",
      "G-39",
      "G-40",
      "G-41",
      "G-42",
      "G-43",
      "G-44",
      "G-45",
      "G-46",
      "G-47",
      "G-48",
      "G-49",
      "G-50",
      "G-51",
      "G-52",
      "G-53",
    ],
  },
  {
    bucket: "out_of_current_scope",
    label_ar: "خارج النطاق الحالي",
    label_en: "Out of Current Scope",
    description_ar:
      "مستبعدة صراحةً من النطاق التصميمي/المحاكاة الحالي بقرار المالك أو بوابات الإطلاق: Baseline Freeze (G-06)، DOC-06 وSIT/UAT (G-07)، التكامل الخارجي الحي (G-14)، والموازنة المعطّلة (G-34 إلى G-36).",
    description_en:
      "Explicitly outside current non-posting prototype scope: Baseline Freeze (G-06), DOC-06 & SIT/UAT (G-07), live external inventory endpoint (G-14), and disabled Budget module (G-34..G-36).",
    gate_ids: ["G-06", "G-07", "G-14", "G-34", "G-35", "G-36"],
  },
];

export function getHoldGateBucket(gateId: string): IfmsHoldGateBucket {
  for (const item of IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY) {
    if (item.gate_ids.includes(gateId)) return item.bucket;
  }
  return "pending_policy_decision";
}

export interface IfmsLogicalRoleItem {
  id: string;
  role_ar: string;
  permitted_ar: string;
  prohibited_ar: string;
  evidence_ar: string;
  control_rule_ar: string;
}

export interface IfmsSodRuleItem {
  id: string;
  activity_a: string;
  conflicting_activity_b: string;
  rule_ar: string;
  required_control_ar: string;
}

export interface IfmsJournalLifecycleStage {
  stage: string;
  transition: string;
  mandatory_inputs: string;
  accounting_validation: string;
  output: string;
  prevention_control: string;
}

export const IFMS_MODULE_READINESS_MATRIX: readonly IfmsModuleReadinessItem[] = [
  {
    "domain_ar": "الأستاذ العام والإقفال",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "دورة القيود، الفترات، المطابقات، 28 ضابط إقفال، ميزان المراجعة",
    "hold_gates": "G-51 إلى G-53",
    "blockers": "التقويم المالي، الصلاحيات، سياسة العملات والتقديرات، خريطة القوائم والإقفال السنوي",
    "required_step": "اعتماد سياسة الإقفال والقوائم ثم إعداد اختبارات القبول",
    "handoff_boundary": "تطوير البنية والضوابط غير المعتمدة على السياسات؛ منع الإقفال النهائي حتى الاعتماد"
  },
  {
    "domain_ar": "الخزينة والبنوك",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "القبض والصرف والتسوية البنكية والشيكات ومطابقة البنك",
    "hold_gates": "G-20، G-25، G-28، G-29",
    "blockers": "سجل الحسابات البنكية الفعلية والملكية والعملة والصيغ والرسوم ومصدر FX",
    "required_step": "استلام Bank Master وعينات كشوف واعتماد قواعد المطابقة",
    "handoff_boundary": "يمكن بناء الشاشات ومسارات المطابقة؛ يمنع التسوية/الترحيل النهائي دون حساب فعلي معتمد"
  },
  {
    "domain_ar": "العملاء والمدينون AR",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "الفوترة والتحصيل والأعمار ومطابقة الدفتر المساعد",
    "hold_gates": "G-19، G-30، G-37 إلى G-43",
    "blockers": "سياسة الاعتراف بالإيراد والضرائب والمقدمات والتحصيلات غير المخصصة وECL",
    "required_step": "اعتماد سياسة الإيراد والضرائب والحسابات المقابلة",
    "handoff_boundary": "يمكن تطوير إدارة العملاء والأعمار؛ لا تفعيل قيود الإيراد/الضرائب غير المعتمدة"
  },
  {
    "domain_ar": "الموردون والدائنون AP",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "P2P والاستلام والفواتير والمدفوعات والمطابقة",
    "hold_gates": "G-18، G-30، G-03",
    "blockers": "دفعات الموردين المقدمة والضرائب والاستقطاعات وبعض الحسابات المقابلة",
    "required_step": "اعتماد خرائط الحسابات والسياسات الضريبية والاستقطاعات",
    "handoff_boundary": "يمكن تطوير سير العمل والمطابقة؛ منع الترحيل للحالات غير المحسومة"
  },
  {
    "domain_ar": "الرواتب",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "إثبات الرواتب والالتزامات والتسوية البنكية وإقفال الرواتب",
    "hold_gates": "G-08، G-25 إلى G-27، G-09",
    "blockers": "حسابات البنك، مصروف تأمينات صاحب العمل خارج G&A، الاستقطاعات، آلية clearing للعمالة",
    "required_step": "اعتماد الحسابات والمرجع القانوني وآلية تحميل العمالة",
    "handoff_boundary": "يمكن تطوير payroll core؛ تعطيل الترحيل للحسابات/المقابلات المعلقة"
  },
  {
    "domain_ar": "المخزون والإنتاج",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "حركات المخزون، WIP، الإنتاج التام، المطابقة والإقفال",
    "hold_gates": "G-10 إلى G-15، G-24، G-13",
    "blockers": "طريقة التقييم وتوقيتها، labor clearing، overhead، الهالك وإعادة التشغيل، COGS، التكامل الخارجي",
    "required_step": "اعتماد سياسات التكلفة والتقييم وتفاصيل الربط الفني",
    "handoff_boundary": "يمكن تطوير إدارة الكميات والأحداث؛ لا قيود تقييم/تكلفة غير معتمدة"
  },
  {
    "domain_ar": "محاسبة التكاليف وربحية المشروعات",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "دفتر تكلفة المشروع، تحليل الهامش المباشر، مصادر التكلفة",
    "hold_gates": "G-22، G-45 إلى G-47",
    "blockers": "أسس توزيع التكاليف المشتركة وغير المباشرة ومنهج تكلفة العمالة والتوقع النهائي",
    "required_step": "اعتماد مجمعات التكلفة ومحركات التوزيع ومنهج الهامش",
    "handoff_boundary": "يمكن تجميع التكاليف المصدرية؛ لا اعتماد للهامش الكامل قبل اعتماد المحركات"
  },
  {
    "domain_ar": "المصروفات والسلف والعهد",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "المطالبات والسلف الشخصية والعهد المؤقتة والدائمة والمطابقة",
    "hold_gates": "G-21، G-31 إلى G-33",
    "blockers": "حسابات فئات المصروفات ومستحقات الموظفين والحدود والمواعيد والتسويات والمقاصة من الرواتب",
    "required_step": "اعتماد سياسة السلف والعهد ومصفوفة الحسابات والتفويض",
    "handoff_boundary": "يمكن تطوير سجل المطالبات؛ حجب الصرف/التسوية التي تتطلب حساباً أو سياسة غير معتمدة"
  },
  {
    "domain_ar": "الإيرادات والاعتراف",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "دورة العقد والأداء والقبول والفوترة والتحصيل والقطع الزمني",
    "hold_gates": "G-37 إلى G-43",
    "blockers": "سياسة الاعتراف ومقدمات/أصول/التزامات العقود والضرائب والخصومات وFX وECL",
    "required_step": "اعتماد السياسة حسب نوع العقد وربط الخدمات بالحسابات",
    "handoff_boundary": "يمكن تطوير إدارة الأداء والفوترة؛ لا ترحيل اعتراف/ضرائب غير معتمدة"
  },
  {
    "domain_ar": "العقود والمشروعات",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "سجل العقد والمشروع والمراحل والأداء والقبول وإغلاق العقد",
    "hold_gates": "G-44، G-37 إلى G-43",
    "blockers": "مالك السجل والأدوار والقوالب والموافقات وسياسات الإيراد والتكاليف",
    "required_step": "اعتماد الحوكمة والبيانات الرئيسية ومسارات الموافقة",
    "handoff_boundary": "يمكن تطوير سجل العقود؛ لا ينشأ إيراد أو مشروع افتراضي من مجرد تسجيل العقد"
  },
  {
    "domain_ar": "الأصول الثابتة",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "دورة الأصل والشراء والجاهزية والإهلاك والاستبعاد والربط بالمشروعات",
    "hold_gates": "G-16، G-48 إلى G-50، G-01 إلى G-04",
    "blockers": "تصنيفات الأصول والحدود والأعمار وطرق الإهلاك والانخفاض والاستبعاد والحسابات التفصيلية",
    "required_step": "اعتماد سياسة الرسملة والإهلاك والتصنيف وربط الأصل",
    "handoff_boundary": "يمكن تطوير سجل الأصل ومسار المستندات؛ منع القيود للفئات غير المحسومة"
  },
  {
    "domain_ar": "CIP والأصول غير الملموسة",
    "readiness_status": "تصميم تفصيلي موجود – مشروط",
    "available_scope": "تجميع تكلفة CIP والمطابقة والتحويل للأصل الجاهز",
    "hold_gates": "G-17، G-48 إلى G-50",
    "blockers": "أهلية الرسملة، الحسابات التفصيلية، أعمار وطرق الإطفاء، شهادة الجاهزية",
    "required_step": "اعتماد سياسة الرسملة والجاهزية والإطفاء",
    "handoff_boundary": "يمكن تطوير سجل CIP والمطابقة؛ لا تحويل إلى أصل دون شهادة وسياسة معتمدة"
  },
  {
    "domain_ar": "الموازنة والتخطيط المالي",
    "readiness_status": "تصميم مستقبلي محفوظ – معطل بقرار المستخدم",
    "available_scope": "تصميم الموازنة والالتزامات والإعدادات المستقلة",
    "hold_gates": "G-34 إلى G-36",
    "blockers": "سياسة الشركة غير معتمدة؛ الموديول والرقابة متوقفان حالياً",
    "required_step": "لا إجراء الآن؛ انتظار اعتماد سياسة الموازنات وتفويض لاحق",
    "handoff_boundary": "BUDGET_MODULE_ENABLED=FALSE وBUDGET_CONTROL_ENABLED=FALSE؛ لا تفعيل ولا حجز رقابي"
  },
  {
    "domain_ar": "التكامل والأمن",
    "readiness_status": "نطاق تصميم موجود – تفاصيل فنية/سياسات معلقة",
    "available_scope": "منع التكرار، الأحداث، الصلاحيات، التكاملات",
    "hold_gates": "G-14، G-23، G-29، G-44، G-07",
    "blockers": "المزود والبروتوكول والمصادقة والجدولة والاحتفاظ والتعافي والاعتماد الأمني",
    "required_step": "Antigravity يستكمل التصميم الفني بعد اعتماد المتطلبات ومراجعة الأمن",
    "handoff_boundary": "لا اتصالات خارجية أو تكامل حي قبل التفويض والاختبار"
  },
  {
    "domain_ar": "التصميم الفني وقاموس البيانات",
    "readiness_status": "بانتظار استكمال Antigravity",
    "available_scope": "نطاق WS-21 مضاف إلى التصميم الوظيفي",
    "hold_gates": "G-07 وقرارات WS-21",
    "blockers": "ERD وقاموس البيانات والعقود البرمجية والمعمارية النهائية",
    "required_step": "Antigravity ينجز التصميم الفني مع مراجعة المالكين",
    "handoff_boundary": "لا DDL أو ترحيل أو إعداد إنتاجي في هذه المرحلة"
  },
  {
    "domain_ar": "التقارير والقوائم المالية",
    "readiness_status": "تصميم تقارير ومطابقات موجود – مشروط",
    "available_scope": "كتالوج التقارير، TB، تقارير الإيرادات والمشروعات والإقفال",
    "hold_gates": "G-51 إلى G-53",
    "blockers": "شكل القوائم والإفصاحات والمتطلبات القانونية ومؤشرات الأداء ومصادر FX",
    "required_step": "اعتماد سياسة العرض والتقارير والقوائم",
    "handoff_boundary": "يمكن تطوير تقارير تشغيلية؛ لا اعتماد قوائم نهائية قبل الموافقات والمطابقات"
  }
];

export const IFMS_HOLD_GATES_REGISTER: readonly IfmsHoldGateItem[] = [
  {
    "gate_id": "G-01",
    "workstream": "EX-39 / Assets",
    "pending_item": "Select detailed WIP account for specific asset class",
    "disposition": "Approved rule; selection pending facts",
    "evidence_required": "Actual asset nature, invoice/specification and approved detailed account",
    "implementation_status": "HOLD – dependent posting",
    "dependency_control": "Do not use parent 110301; choose only an appropriate active detailed account after evidence."
  },
  {
    "gate_id": "G-02",
    "workstream": "EX-39 / Leases",
    "pending_item": "Select lease interest and liability detail",
    "disposition": "Rule approved; selection pending facts",
    "evidence_required": "Leased asset class, contractual maturity schedule and source documents",
    "implementation_status": "HOLD – dependent posting",
    "dependency_control": "570401–570406 by asset class; 220701/210201 by maturity, subject to validation."
  },
  {
    "gate_id": "G-03",
    "workstream": "EX-39 / Posting",
    "pending_item": "Unmapped transaction-level counterpart accounts",
    "disposition": "Pending Account Requirement",
    "evidence_required": "Transaction facts and approved detailed posting account",
    "implementation_status": "HOLD – dependent posting",
    "dependency_control": "No parent, non-postable or invented account."
  },
  {
    "gate_id": "G-04",
    "workstream": "EX-39 / Accounting Guide",
    "pending_item": "Row-level disposition of partial matches and deleted 570501–570503",
    "disposition": "Not blanket-approved",
    "evidence_required": "Row-by-row evidence and separate approved change if needed",
    "implementation_status": "HOLD – affected mappings",
    "dependency_control": "No replacement account assumed."
  },
  {
    "gate_id": "G-05",
    "workstream": "EX-39 / Standards",
    "pending_item": "Official EAS confirmation",
    "disposition": "Referred for official confirmation",
    "evidence_required": "Current official-source / Gazette evidence from competent finance function",
    "implementation_status": "HOLD – policy reliance",
    "dependency_control": "Do not treat secondary sources as final official evidence."
  },
  {
    "gate_id": "G-06",
    "workstream": "WS-01 Governance",
    "pending_item": "Full WS-01 closure and Baseline Freeze",
    "disposition": "OPEN – NOT FROZEN; Baseline Freeze NOT APPROVED",
    "evidence_required": "Residual gates, independent closure review and separate formal approval",
    "implementation_status": "HOLD – no baseline freeze",
    "dependency_control": "Package v0.1 does not change this status."
  },
  {
    "gate_id": "G-07",
    "workstream": "Implementation",
    "pending_item": "Live IFMS setup, integration, SIT/UAT",
    "disposition": "Not performed; tests planned only",
    "evidence_required": "Authorized implementation, test plans/results, defect closure and owner acceptance",
    "implementation_status": "NOT AUTHORIZED / NOT STARTED",
    "dependency_control": "No implementation/testing claims."
  },
  {
    "gate_id": "G-08",
    "workstream": "Payroll",
    "pending_item": "Payroll expense mapping by function/component; employer SI outside G&A; bank/cash counterpart; other deduction liabilities; detailed payroll posting matrix; monthly payroll-to-GL close certification.",
    "disposition": "Core salary/incentive/commission, net salary and statutory liability accounts verified against COA; non-G&A employer SI, bank detail and other deductions remain pending.",
    "evidence_required": "Employee-function mapping; approved bank master matched to active/postable COA detail; legal/contractual basis and detailed liability mapping for other deductions; monthly PGC-01..PGC-10 evidence and PR-11 certification.",
    "implementation_status": "HOLD – dependent postings",
    "dependency_control": "Do not generalize 5403 beyond G&A; do not invent bank/cash or deduction accounts; no payment settlement without bank execution evidence; monthly reconciliation is a control, not a journal."
  },
  {
    "gate_id": "G-09",
    "workstream": "Payroll / Production",
    "pending_item": "Direct labor absorption and clearing",
    "disposition": "Design route exists; mechanics pending",
    "evidence_required": "Approved clearing account and journal mechanics; reconcile distributed + undistributed labor",
    "implementation_status": "HOLD – labor absorption",
    "dependency_control": "Avoid duplicate payroll expense recognition."
  },
  {
    "gate_id": "G-10",
    "workstream": "Production Costing",
    "pending_item": "External inventory valuation method and material issue valuation timing",
    "disposition": "Pending",
    "evidence_required": "Approved valuation method, timing and interface data contract",
    "implementation_status": "HOLD – material costing",
    "dependency_control": "External module sends movements, quantities and valuation amounts only; no journals."
  },
  {
    "gate_id": "G-11",
    "workstream": "Production Costing",
    "pending_item": "Manufacturing overhead pools, drivers, capacity and true-up",
    "disposition": "Pending approved basis",
    "evidence_required": "Owner-approved cost pools, driver(s), capacity assumptions and periodic true-up policy",
    "implementation_status": "HOLD – overhead allocation",
    "dependency_control": "No arbitrary rate or default driver."
  },
  {
    "gate_id": "G-12",
    "workstream": "Production Costing",
    "pending_item": "Scrap, rework, abnormal loss, joint outputs and equivalent units",
    "disposition": "Pending policy",
    "evidence_required": "Approved production accounting policy and disposition/reason codes",
    "implementation_status": "HOLD – dependent costing",
    "dependency_control": "Do not automatically absorb abnormal loss into good output."
  },
  {
    "gate_id": "G-13",
    "workstream": "Production Costing",
    "pending_item": "Cost of sales detailed account",
    "disposition": "Pending COA validation",
    "evidence_required": "Identify active detailed posting account(s) matching sale/service nature",
    "implementation_status": "HOLD – cost-of-sales posting",
    "dependency_control": "Do not infer account from generic category."
  },
  {
    "gate_id": "G-14",
    "workstream": "External Inventory",
    "pending_item": "External product/vendor, protocol, authentication and cadence",
    "disposition": "Pending technical discovery",
    "evidence_required": "Named product/vendor and approved interface specification",
    "implementation_status": "HOLD – live integration",
    "dependency_control": "Do not connect to an unidentified endpoint."
  },
  {
    "gate_id": "G-15",
    "workstream": "Production Costing",
    "pending_item": "Partial finished-goods receipt, cutoff and re-cost after close",
    "disposition": "Pending policy",
    "evidence_required": "Approved partial receipt/cutoff/re-cost rules and accounting-period controls",
    "implementation_status": "HOLD – dependent workflow",
    "dependency_control": "Preserve immutable cost versions and posted history."
  },
  {
    "gate_id": "G-16",
    "workstream": "Fixed Assets / Intangibles",
    "pending_item": "Recognition evidence, detailed mappings and depreciation/amortization policy",
    "disposition": "Partially designed; policy details pending",
    "evidence_required": "Recognition criteria/evidence, approved accounts, useful lives/methods/residual values where applicable",
    "implementation_status": "HOLD – dependent accounting",
    "dependency_control": "Do not invent lives, methods, thresholds or capitalization rules."
  },
  {
    "gate_id": "G-17",
    "workstream": "Projects under Construction",
    "pending_item": "Project close/transfer and capitalization assessment workflow",
    "disposition": "Design draft; evidence and account mapping pending",
    "evidence_required": "Approved recognition assessment, evidence checklist, transfer approval and available-for-use rules",
    "implementation_status": "HOLD – capitalization",
    "dependency_control": "No automatic capitalization by project/activity type."
  },
  {
    "gate_id": "G-18",
    "workstream": "Accounts Payable",
    "pending_item": "Supplier invoice, PO/receipt matching, advances, credit notes, withholding and aging",
    "disposition": "P2P workflow extended; COA confirms 220101 local suppliers, 220102 foreign suppliers and 220103 received-not-invoiced liabilities; supplier statement and AP close controls designed; advances/withholding/tax mapping still pending.",
    "evidence_required": "Approved tax/withholding basis and liability account; suitable supplier advance account in COA or approved COA change; bank master; tolerance/approval policy; AP close evidence and supplier statement samples.",
    "implementation_status": "HOLD – module-dependent implementation",
    "dependency_control": "Use 220101/220102 by supplier classification and 220103 for accepted uninvoiced receipts only; do not post to 2201 parent. No advance/withholding posting without validated account and authority. AP close is a control, not an automatic journal."
  },
  {
    "gate_id": "G-19",
    "workstream": "Accounts Receivable",
    "pending_item": "Billing/revenue triggers, ECL, aging, write-off and collections",
    "disposition": "R2C workflow extended; COA confirms 12030101 local customers, 12030103 international customers, and separate ECL allowances 12030102/12030104; AR close and customer statement controls designed; revenue/tax/unallocated cash/ECL policy details remain pending.",
    "evidence_required": "Approved revenue recognition and detailed revenue account mapping by service/product; tax basis/accounts; unallocated receipt liability account; ECL methodology and expense account; customer credit policy; AR close evidence.",
    "implementation_status": "HOLD – module-dependent implementation",
    "dependency_control": "Do not post to 120301 parent; reconcile gross AR by local/international subledger and ECL allowances separately. Unallocated receipts are not revenue. No automatic revenue from customer/contract or invoice alone."
  },
  {
    "gate_id": "G-20",
    "workstream": "GL / Treasury / Bank",
    "pending_item": "GL / Treasury / Bank: approved bank master and account-level COA mapping; statement import and duplicate quarantine; bank reconciliation; internal transfers; bank charges; cheques; payroll/statutory settlement; monthly close certification.",
    "disposition": "Bank/Treasury design extended; COA has currency-level bank details 12010201/12010202 and cheque details 12010301/12010302 verified; actual bank master, account ownership, formats, fee mappings, FX policy and operational evidence remain pending.",
    "evidence_required": "Approved bank master for each legal entity/account/currency; bank statement sample/schema; exact matching keys; bank charge support and approved expense mapping; FX source/policy; executed bank evidence for payroll/remittances; GLC-22 close certification.",
    "implementation_status": "HOLD – module-dependent implementation",
    "dependency_control": "No generic bank account; 120102 is parent/non-postable; use only verified detailed account appropriate to currency and bank master. Payment instruction/import is not execution evidence. Unknown bank items remain open; no default income/expense posting."
  },
  {
    "gate_id": "G-21",
    "workstream": "Expense Management",
    "pending_item": "Claims, advances, settlement, approvals and tax treatment",
    "disposition": "Functional specification incomplete",
    "evidence_required": "Approved policy, workflow, receipt controls and account mapping",
    "implementation_status": "HOLD – module-dependent implementation",
    "dependency_control": "No assumed policy limits or tax treatment."
  },
  {
    "gate_id": "G-22",
    "workstream": "Cost Accounting",
    "pending_item": "Cost pools, allocation bases, service/product/project costing and variance",
    "disposition": "Allocation bases not fully approved",
    "evidence_required": "Approved cost pools/drivers, cost object rules and reconciliation",
    "implementation_status": "HOLD – allocation logic",
    "dependency_control": "Distributed + undistributed cost must reconcile; no unsupported allocation."
  },
  {
    "gate_id": "G-23",
    "workstream": "Cross-module",
    "pending_item": "Final unified posting matrix and detailed field-level mappings",
    "disposition": "Draft Rev0.1 only",
    "evidence_required": "Row-level source reconciliation to COA and explicit approvals for each route",
    "implementation_status": "HOLD – final posting implementation",
    "dependency_control": "Use Pending Account Requirement for unmapped cases."
  },
  {
    "gate_id": "G-24",
    "workstream": "External Inventory / Production",
    "pending_item": "Map external item classes and ownership/valuation attributes to detailed IFMS inventory control accounts",
    "disposition": "COA detail accounts verified; transaction-level mapping not evidenced",
    "evidence_required": "Approved item/SKU classification, ownership rules, warehouse/location scope and mapped active/postable COA detail account for each inventory class",
    "implementation_status": "HOLD – dependent inventory postings",
    "dependency_control": "Do not post to parent 1204; use only matching detailed accounts (e.g. 120401/120402/120405/120407/120408/120409 as applicable); valuation method/timing remains G-10."
  },
  {
    "gate_id": "G-25",
    "workstream": "Payroll / Treasury",
    "pending_item": "Exact bank COA detail for salary transfers and statutory remittances",
    "disposition": "Pending transaction-specific mapping; no bank detail inferred from COA names alone",
    "evidence_required": "Approved entity bank master, account ownership, currency/instrument and exact active/postable COA detail; successful bank statement matching design",
    "implementation_status": "HOLD – payment settlement mapping",
    "dependency_control": "No credit to generic bank/cash placeholder; only bank-confirmed execution settles 220301/220403/220405."
  },
  {
    "gate_id": "G-26",
    "workstream": "Payroll / Statutory Liabilities",
    "pending_item": "Employer social insurance expense mapping outside G&A",
    "disposition": "220405 liability confirmed; 5403 expense restricted to G&A; other department expense mapping not established",
    "evidence_required": "Approved suitable detailed COA account or separately authorized COA change; employee function and employer contribution basis",
    "implementation_status": "HOLD – affected employer expense postings",
    "dependency_control": "Do not post non-G&A employer social insurance to 5403 or unrelated/parent expense account."
  },
  {
    "gate_id": "G-27",
    "workstream": "Payroll / Statutory Liabilities",
    "pending_item": "Other employee deduction liability mapping and statutory calculation basis",
    "disposition": "220403 payroll tax and 220405 social insurance confirmed; other deduction liability details and statutory calculation rules remain conditional",
    "evidence_required": "Approved deduction authority/beneficiary and suitable COA detail; current official statutory basis and approved calculation rules",
    "implementation_status": "HOLD – affected deductions/remittances",
    "dependency_control": "No deduction without employee-level authority; no invented tax rates, deadlines, liability codes or payment counterpart."
  },
  {
    "gate_id": "G-28",
    "workstream": "GL / Treasury / Bank",
    "pending_item": "Create and approve entity-level bank master and map each actual bank account to its currency-appropriate detailed COA account.",
    "disposition": "COA currency-level detail verified (12010201 local; 12010202 foreign); no actual bank accounts or ownership data supplied.",
    "evidence_required": "Approved legal-entity bank account register; ownership evidence; currency; bank/branch; active dates; mapping approval; statement sample.",
    "implementation_status": "HOLD – bank master setup",
    "dependency_control": "12010201/12010202 are COA currency categories, not unique bank-account identities; do not create actual account mappings without bank evidence."
  },
  {
    "gate_id": "G-29",
    "workstream": "GL / Treasury / Bank",
    "pending_item": "Determine approved bank statement formats, matching identifiers/tolerances, bank-charge accounts and foreign-currency revaluation policy.",
    "disposition": "Workflow and controls designed; bank-specific formats, fee mappings, matching tolerances and FX source/policy not evidenced.",
    "evidence_required": "Bank statement samples/specifications; bank fee notices; approved detailed expense mapping; official FX source and accounting policy.",
    "implementation_status": "HOLD – dependent configuration/posting",
    "dependency_control": "No assumed matching tolerance, bank fee account, exchange rate source or automatic posting of unidentified differences."
  },
  {
    "gate_id": "G-30",
    "workstream": "Accounts Payable / Accounts Receivable",
    "pending_item": "Unmapped AP/AR clearing and settlement accounts: supplier advances, unallocated customer receipts, withholding/tax liabilities and ECL expense; validate setoff and FX policies.",
    "disposition": "Core trade control accounts verified; 220101/220102/220103 and 12030101/12030103/12030102/12030104 active/postable; remaining accounts/policies not evidenced.",
    "evidence_required": "COA row-level validation or separately approved COA change; tax/legal basis; bank evidence; ECL policy/model; enforceable right of setoff; approved FX source/policy.",
    "implementation_status": "HOLD – dependent postings and close certification",
    "dependency_control": "No use of parent/non-postable accounts; no invented clearing accounts, tax rates, ECL expense, setoff or FX policy; gross AP/AR remain separate by default."
  },
  {
    "gate_id": "G-31",
    "workstream": "Expenses / Employee Claims",
    "pending_item": "Approved expense-category-to-COA mapping and employee reimbursement payable account",
    "disposition": "Advance/custody asset accounts verified: 120601, 12060201, 12010103. Expense-category accounts and employee payable account not fully mapped from approved policy/source.",
    "evidence_required": "Approved expense taxonomy and row-level COA crosswalk; employee payable account validation; tax/withholding treatment where applicable.",
    "implementation_status": "HOLD – expense claim and settlement postings",
    "dependency_control": "Do not use generic/parent expense accounts or an invented employee payable account; do not post unsupported tax."
  },
  {
    "gate_id": "G-32",
    "workstream": "Expenses / Advances",
    "pending_item": "Approved employee advance and temporary imprest policy, limits, aging and payroll recovery rules",
    "disposition": "COA distinction verified: 120601 personal employee advances; 12060201 temporary task imprests. Limits, due dates, authorization and payroll setoff basis not evidenced.",
    "evidence_required": "Approved policy defining eligible purposes, limits, approval levels, settlement deadlines, recovery/extension and legal authorization for payroll deductions.",
    "implementation_status": "HOLD – policy-dependent disbursement and payroll offsets",
    "dependency_control": "No automatic payroll deduction, invented limits or write-off; personal advances and task imprests remain separate."
  },
  {
    "gate_id": "G-33",
    "workstream": "Treasury / Petty Cash",
    "pending_item": "Permanent petty cash fund master, custodians, locations, currencies, fund limits and count frequency",
    "disposition": "12010103 is approved for permanent cash floats held by named custodians; actual fund register and operating policy not evidenced.",
    "evidence_required": "Approved fund register, custodian assignment, location, currency, authorized float, replenishment method, count frequency and handover evidence.",
    "implementation_status": "HOLD – petty cash fund activation / replenishment configuration",
    "dependency_control": "12010103 is only for permanent petty cash; never use for personal advances or temporary task imprests; no fund activation without custodian and approved limit."
  },
  {
    "gate_id": "G-34",
    "workstream": "Budgetary Control",
    "pending_item": "اعتماد شروط تفعيل خاصية الرقابة على الموازنة بعد إبقائها معطلة افتراضياً في الإعدادات.",
    "disposition": "الميزة قابلة للتفعيل/التعطيل؛ BUDGET_CONTROL_ENABLED=FALSE حالياً. عند OFF تتوقف فحوص/حجوزات/استهلاكات الموازنة الرقابية الجديدة، لكن يستمر تسجيل PR/PO/العقد والالتزام التشغيلي/القانوني وتعديلاته واستلاماته وفواتيره وسداداته في مسار المشتريات/AP. لا يمنع OFF الضوابط الشرائية أو المحاسبية المستقلة ولا يلغي الالتزامات التعاقدية القائمة.",
    "evidence_required": "اعتماد نطاق الموازنة والتقويم والنسخة السارية؛ ربط بنود الموازنة بـ COA والأبعاد؛ سياسة WARNING/BLOCK والتجاوزات؛ نقطة الاعتراف والتحويل من commitment إلى actual لكل فئة توريد؛ تسوية افتتاحية للـ POs/العقود القائمة قبل أي إعادة تفعيل؛ اكتمال SIT/UAT وقبول المالك؛ تفويض تفعيل ومرجع موافقة وتاريخ سريان.",
    "implementation_status": "HOLD – feature remains OFF",
    "dependency_control": "لا تغير القيمة إلى TRUE دون استيفاء المتطلبات والتفويض المنفصل. عند FALSE تحفظ السجلات التاريخية والالتزامات التشغيلية ولا تحذف. لا يعاد إنشاء Budget Commitments رجعياً عند إعادة التفعيل قبل مطابقة افتتاحية معتمدة؛ لا ازدواج بين الالتزام والفعلي."
  },
  {
    "gate_id": "G-35",
    "workstream": "Budget Planning Policy",
    "pending_item": "اعتماد سياسة الموازنات بالشركة ونموذج إعدادها واعتمادها وتعديلها وتقويمها وأبعادها ومالكيها.",
    "disposition": "التصميم المستقبلي موثق؛ لا توجد حالياً سياسة تشغيل موازنات معتمدة، والموديول BUDGET_MODULE_ENABLED=FALSE والرقابة BUDGET_CONTROL_ENABLED=FALSE.",
    "evidence_required": "سياسة مكتوبة ومعتمدة تحدد أساس الموازنة، التقويم والفترات، دورة الإعداد والمراجعة والاعتماد، المناقلات والتعزيزات، الصلاحيات، الموازنة متعددة السنوات، التوقعات والتقارير، والاحتفاظ بالسجلات.",
    "implementation_status": "HOLD – budget module remains disabled",
    "dependency_control": "لا تفرض طريقة موازنة على الشركة حالياً؛ لا إدخال أو اعتماد موازنات تشغيلية قبل اعتماد السياسة. لا تغيير على COA أو الأبعاد المعتمدة."
  },
  {
    "gate_id": "G-36",
    "workstream": "Budget Module Activation",
    "pending_item": "استكمال جاهزية إتاحة موديول الموازنة والانتقال من التصميم إلى التشغيل عند اعتماد السياسة.",
    "disposition": "الموديول والرقابة غير مفعلين؛ تصميمهما المستقبلي محفوظ. إتاحة التخطيط يمكن أن تتم مستقبلاً دون تفعيل الرقابة، والرقابة تحتاج موافقة منفصلة.",
    "evidence_required": "اعتماد G-35؛ اعتماد مالك الموديول والأدوار والصلاحيات؛ إكمال إعداد التقويم والنسخ والأبعاد وربط COA؛ ترحيل/إدخال بيانات افتتاحية معتمدة؛ اختبارات SIT/UAT وقبول المستخدم؛ مرجع موافقة وتاريخ سريان. إذا أريدت الرقابة، استيفاء G-34 واختبار مستقل وتسوية الالتزامات القائمة.",
    "implementation_status": "NOT AUTHORIZED / NOT STARTED – module OFF",
    "dependency_control": "لا تفعيل تلقائي عند اكتمال التصميم. BUDGET_MODULE_ENABLED=TRUE لا يعني BUDGET_CONTROL_ENABLED=TRUE. لا تفعيل رقابي دون تفويض مستقل."
  },
  {
    "gate_id": "G-37",
    "workstream": "Revenue Recognition",
    "pending_item": "اعتماد سياسة الاعتراف بالإيراد حسب نوع العقد/التزام الأداء، بما في ذلك over-time/point-in-time وقياس التقدم والقبول وانتقال السيطرة.",
    "disposition": "R2C-15..17 design framework; policy and contract-specific conclusions not approved.",
    "evidence_required": "سياسة محاسبية معتمدة؛ أنواع العقود؛ أدلة الأداء والقبول؛ منهج قياس التقدم؛ موافقة مالك الإيراد والمالية.",
    "implementation_status": "HOLD – revenue recognition policy",
    "dependency_control": "لا إيراد من العقد/الفاتورة/القبض وحده؛ لا اختيار طريقة قياس دون اعتماد."
  },
  {
    "gate_id": "G-38",
    "workstream": "Revenue / Contract Liabilities",
    "pending_item": "تحديد الحسابات والسياسة لأصل العقد/الإيراد المستحق والتزامات العقود/مقدمات العملاء والمقبوضات غير المخصصة.",
    "disposition": "No matching detailed accounts established in the verified COA crosscheck for these balances.",
    "evidence_required": "مطابقة COA تفصيلية معتمدة أو تغيير COA منفصل؛ تحليل الحقوق والالتزامات وشروط العقد.",
    "implementation_status": "HOLD – dependent posting",
    "dependency_control": "لا استخدام حساب أب أو حساب إيراد كحساب تسوية مؤقت؛ المقبوض غير المخصص ليس إيراداً."
  },
  {
    "gate_id": "G-39",
    "workstream": "Revenue / Tax",
    "pending_item": "اعتماد معالجة الضرائب على الخدمات والمبيعات والإشعارات الدائنة والاستردادات.",
    "disposition": "Tax workflows designed; rates, tax codes, timing and liability accounts not validated.",
    "evidence_required": "مرجع ضريبي رسمي ساري؛ تصنيف الخدمات/المنتجات؛ مكان التوريد؛ حسابات COA التفصيلية المعتمدة؛ مراجعة مختص ضريبي.",
    "implementation_status": "HOLD – tax-dependent billing/posting",
    "dependency_control": "لا اختراع نسب أو إعفاءات أو حسابات أو تواريخ استحقاق."
  },
  {
    "gate_id": "G-40",
    "workstream": "Revenue Account Mapping",
    "pending_item": "اعتماد خريطة المنتج/الخدمة/العقد إلى حساب الإيراد التفصيلي وحساب المردودات المطابق.",
    "disposition": "Candidate revenue and contra-revenue accounts verified active/postable; assignment to specific offerings requires business-owner confirmation.",
    "evidence_required": "كتالوج الخدمات والمنتجات؛ نماذج العقود؛ مالك الإيراد؛ اعتماد الربط بالحسابات التفصيلية COA.",
    "implementation_status": "HOLD – mapping approval",
    "dependency_control": "لا تعميم الحساب حسب نوع العميل فقط؛ لا ترحيل على الحسابات الأب أو غير القابلة للترحيل."
  },
  {
    "gate_id": "G-41",
    "workstream": "Revenue / Variable Consideration",
    "pending_item": "اعتماد معالجة الخصومات والحوافز والمقابل المتغير والغرامات/التعويضات والتعديلات التعاقدية.",
    "disposition": "Design framework added; estimation constraints and authority not evidenced.",
    "evidence_required": "سياسة معتمدة؛ شروط العقود؛ منهج تقدير ومراجعة؛ حدود الصلاحيات؛ أثر الضريبة.",
    "implementation_status": "HOLD – estimate and contract policy",
    "dependency_control": "لا تقدير آلي أو تغيير تقدير دون أثر وموافقة."
  },
  {
    "gate_id": "G-42",
    "workstream": "Revenue / FX & ECL",
    "pending_item": "اعتماد مصدر وسعر الصرف وإعادة القياس وخسائر الائتمان المتوقعة والشطب والتحصيل بعد الشطب.",
    "disposition": "Customer FX gain account 460301 is active/postable; loss counterpart, ECL methodology/expense and write-off treatment remain unverified.",
    "evidence_required": "سياسة عملة معتمدة ومصدر أسعار؛ نموذج ECL؛ حساب مصروف معتمد؛ سياسة شطب وموافقات؛ أدلة تحصيل.",
    "implementation_status": "HOLD – FX/ECL policy and mappings",
    "dependency_control": "لا استخدام حسابات أب؛ لا افتراض حساب خسائر أو مصروف ECL أو معدلات."
  },
  {
    "gate_id": "G-43",
    "workstream": "Revenue Close & Evidence",
    "pending_item": "اعتماد شهادة إقفال الإيرادات وأدلة الأداء والقطع الزمني ومراجعة الفواتير اللاحقة.",
    "disposition": "R2C-24 and RPT-REV-05 designed; authority, timing tolerances and evidence retention policy pending.",
    "evidence_required": "تقويم مالي؛ صلاحيات معد/مراجع/معتمد؛ قائمة أدلة؛ حدود فروق معتمدة؛ عينات إقفال.",
    "implementation_status": "HOLD – close policy and UAT",
    "dependency_control": "لا إقفال نهائي دون تسوية الأداء/AR/GL/المقدمات والضرائب."
  },
  {
    "gate_id": "G-44",
    "workstream": "Contract & Project Governance",
    "pending_item": "اعتماد مالك سجل العقود والمشروعات، وقوالب البيانات، ومصفوفة الصلاحيات، وإجراءات ربط العقود بالمشروعات وإغلاقها.",
    "disposition": "تم تصميم دورة العقد/المشروع CT-01..16 والضوابط CT-CTRL-01..10؛ لم تعتمد بعد أدوار المالكين وقوالب البيانات ومسار الموافقات.",
    "evidence_required": "اعتماد مالك العقد ومالك المشروع؛ قالب بيانات العقد والبنود؛ مصفوفة الصلاحيات؛ ربط Project Register؛ معايير الإغلاق والاحتفاظ بالأدلة.",
    "implementation_status": "HOLD – governance and master data policy",
    "dependency_control": "لا تشغيل آلي أو اعتماد عقد أو مشروع جديد بناءً على هذا التصميم وحده؛ الالتزام بقواعد OD-03 وF13؛ لا مشروع وهمي."
  },
  {
    "gate_id": "G-45",
    "workstream": "Project Costing",
    "pending_item": "Approve cost pools and allocation drivers for indirect project costs",
    "disposition": "HOLD – no allocation policy approved",
    "evidence_required": "Approved cost pool definitions, eligible cost base, driver rationale, period, rate calculation and authority approval",
    "implementation_status": "HOLD – no indirect allocation",
    "dependency_control": "Do not assume labor hours, machine hours, headcount or revenue as drivers."
  },
  {
    "gate_id": "G-46",
    "workstream": "Project Costing",
    "pending_item": "Approve direct labor costing methodology and shared-cost treatment",
    "disposition": "HOLD – methodology incomplete",
    "evidence_required": "Approved labor rate build-up, time capture, payroll reconciliation, employer cost treatment and shared-cost policy",
    "implementation_status": "HOLD – dependent costing",
    "dependency_control": "No duplicate payroll expense; no project allocation without approved source and rate."
  },
  {
    "gate_id": "G-47",
    "workstream": "Project Profitability",
    "pending_item": "Approve margin definitions, capitalization boundary and estimate-at-completion methodology",
    "disposition": "HOLD – reporting policy pending",
    "evidence_required": "Approved definitions for direct/full margin, capitalizable cost criteria, forecast owner, estimate method and reporting cut-off",
    "implementation_status": "HOLD – final margin certification",
    "dependency_control": "Do not capitalize or present fully-loaded margin as final without approved rules."
  },
  {
    "gate_id": "G-48",
    "workstream": "FA/CIP Integration",
    "pending_item": "اعتماد قواعد ربط المشتريات والمخزون والرواتب والعقود بسجل CIP والأصول ومنع ازدواج تكلفة المصدر",
    "disposition": "تصميم الربط مكتمل؛ اعتماد السياسة والاختبار مطلوب",
    "evidence_required": "اعتماد مالك الأصول والمالية والمشتريات والمخزون والرواتب؛ دليل مصدر موحد واختبارات تكامل",
    "implementation_status": "HOLD – design only",
    "dependency_control": "لا رسملة تلقائية؛ لا قيد من دفتر العقد/المشروع؛ كل Source Transaction ID مرة واحدة."
  },
  {
    "gate_id": "G-49",
    "workstream": "Capitalization Eligibility & Allocation",
    "pending_item": "اعتماد أهلية رسملة العمالة والتكاليف المشتركة وغير المباشرة ومجمعات ومحركات التوزيع",
    "disposition": "غير معتمد",
    "evidence_required": "سياسة رسملة معتمدة؛ تعريف التكلفة المباشرة والمؤهلة؛ مجمعات ومحركات توزيع وموافقات",
    "implementation_status": "HOLD – policy required",
    "dependency_control": "لا تحميل رواتب أو تكاليف غير مباشرة إلى CIP دون سياسة ودليل؛ G-45/G-46/PFA-10."
  },
  {
    "gate_id": "G-50",
    "workstream": "CIP Closeout & Asset Readiness",
    "pending_item": "اعتماد معايير الجاهزية للاستخدام وشهادة التحويل وإقفال CIP والمشروعات الرأسمالية",
    "disposition": "التصميم محدد؛ سياسة الأعمار والإهلاك والحد الأدنى للرسملة غير معتمدة",
    "evidence_required": "سياسة الأصول؛ شهادات الجاهزية؛ حسابات تفصيلية صالحة؛ ضوابط الإقفال والاختبارات",
    "implementation_status": "HOLD – policy and testing",
    "dependency_control": "لا تحويل أو بدء إهلاك/إطفاء دون أدلة وتواريخ وسياسات معتمدة."
  },
  {
    "gate_id": "G-51",
    "workstream": "GL Close Governance",
    "pending_item": "اعتماد التقويم المالي وصلاحيات إعداد ومراجعة واعتماد الإقفال وإعادة فتح الفترات",
    "disposition": "تصميم GLC-01..28 موجود؛ التقويم والتفويضات النهائية غير مثبتة.",
    "evidence_required": "تقويم مالي معتمد؛ RACI؛ صلاحيات maker-checker-approver؛ نطاق إعادة الفتح؛ اعتماد مسؤول الإقفال.",
    "implementation_status": "HOLD – close governance",
    "dependency_control": "لا افتراض لبداية السنة أو مواعيد الإقفال أو حدود الصلاحيات."
  },
  {
    "gate_id": "G-52",
    "workstream": "GL Close / Estimates / FX",
    "pending_item": "اعتماد سياسات العملات والتقديرات والجوهرية وحدود الاستثناءات اللازمة للإقفال",
    "disposition": "التصميم يحدد الأدلة والمطابقات؛ مصادر أسعار الصرف والسياسات وعتبات الجوهرية غير معتمدة.",
    "evidence_required": "سياسة FX ومصدر السعر؛ منهج ECL/impairment/accruals؛ تعريف materiality/tolerance؛ موافقات المختصين.",
    "implementation_status": "HOLD – policy-dependent close",
    "dependency_control": "لا أسعار أو نسب أو حدود أو نماذج افتراضية؛ البنود المتأثرة تبقى معلقة."
  },
  {
    "gate_id": "G-53",
    "workstream": "Financial Reporting & Annual Close",
    "pending_item": "اعتماد خريطة القوائم والإفصاحات والإقفال السنوي وحساب نتيجة الفترة",
    "disposition": "التقارير وTB tie-out مصممة؛ خريطة العرض والمتطلبات القانونية وحساب الإقفال السنوي غير معتمدة.",
    "evidence_required": "خريطة حسابات إلى قوائم؛ أساس التقارير المصري الساري؛ الإفصاحات؛ حساب/آلية نتيجة الفترة؛ اعتماد الإدارة المالية والمختصين.",
    "implementation_status": "HOLD – financial statements and annual close",
    "dependency_control": "لا إصدار قوائم نهائية ولا إنشاء حساب نتيجة أو قيود إقفال سنوي دون مصدر واعتماد."
  }
];

export const IFMS_LOGICAL_ROLES_MATRIX: readonly IfmsLogicalRoleItem[] = [
  {
    "id": "SEC-01",
    "role_ar": "مالك العملية/طالب الخدمة",
    "permitted_ar": "إنشاء الطلب أو المستند التشغيلي؛ إدخال البيانات والمرفقات؛ متابعة الحالة",
    "prohibited_ar": "اعتماد الطلب أو الفاتورة أو الدفع الذي أنشأه؛ تعديل بيانات مرجعية معتمدة",
    "evidence_ar": "طلب/مستند منشأ مع هوية المستخدم والطابع الزمني",
    "control_rule_ar": "لا ينشئ قيد GL يدوياً من مجرد الطلب؛ لا يعتمد عمله عند اشتراط الفصل"
  },
  {
    "id": "SEC-02",
    "role_ar": "مدخل البيانات/موظف الحسابات",
    "permitted_ar": "إدخال الفواتير والقيود والمسودات؛ ربط المستندات؛ اقتراح المطابقات",
    "prohibited_ar": "اعتماد أو ترحيل قيد أعده بنفسه إذا كانت قاعدة الفصل تتطلب شخصاً آخر؛ تعديل قيد مرحل",
    "evidence_ar": "مسودة قابلة للتتبع ومصدرها واضح",
    "control_rule_ar": "الفصل بين الإعداد والمراجعة والاعتماد وفق مصفوفة الصلاحيات المعتمدة"
  },
  {
    "id": "SEC-03",
    "role_ar": "المراجع المالي",
    "permitted_ar": "مراجعة المستندات والحسابات والأبعاد والتوازن والمطابقة؛ إرجاع/توصية",
    "prohibited_ar": "تنفيذ الدفع أو القبض؛ تعديل المصدر التشغيلي؛ اعتماد نهائي إذا كان هو المعد",
    "evidence_ar": "نتيجة مراجعة وسبب قبول/رفض",
    "control_rule_ar": "لا يتجاوز تحقق COA أو الأبعاد أو المستندات"
  },
  {
    "id": "SEC-04",
    "role_ar": "المعتمد المالي",
    "permitted_ar": "اعتماد المعاملات والقيود والتسويات ضمن صلاحية معتمدة",
    "prohibited_ar": "إنشاء واعتماد نفس المعاملة عند وجوب الفصل؛ تغيير حدود الصلاحيات بنفسه",
    "evidence_ar": "قرار اعتماد وهوية وتاريخ ومرجع",
    "control_rule_ar": "حدود الاعتماد نفسها لا تُخترع؛ تُربط بجدول تفويض معتمد"
  },
  {
    "id": "SEC-05",
    "role_ar": "منفذ الدفع/أمين الخزينة",
    "permitted_ar": "تنفيذ الدفع/القبض المعتمد وتسجيل مرجع البنك/السند والجرد",
    "prohibited_ar": "إنشاء واعتماد طلب الدفع لنفسه؛ تعديل بيانات المستفيد بعد الاعتماد دون إعادة اعتماد",
    "evidence_ar": "إثبات تنفيذ ومطابقة مع سند/كشف البنك",
    "control_rule_ar": "فصل التنفيذ عن اعتماد الدفع والتسوية البنكية"
  },
  {
    "id": "SEC-06",
    "role_ar": "مسؤول التسوية البنكية",
    "permitted_ar": "استيراد كشف البنك؛ المطابقة؛ اقتراح بنود التسوية؛ إعداد تقرير الفروق",
    "prohibited_ar": "تنفيذ الدفع أو تعديل كشف البنك المصدر أو اعتماد فروق غير مفسرة",
    "evidence_ar": "تسوية بنكية وبنود معلقة موثقة",
    "control_rule_ar": "لا شطب تلقائي للفروق؛ لا ترحيل فرق مجهول لحساب افتراضي"
  },
  {
    "id": "SEC-07",
    "role_ar": "مسؤول الدفتر المساعد",
    "permitted_ar": "إدارة دورة AP/AR/Payroll/FA/Inventory في حدود الموديول؛ إقفال الدفتر الفرعي",
    "prohibited_ar": "اعتماد قيد GL النهائي أو تغيير COA؛ إقفال GL العام منفرداً",
    "evidence_ar": "شهادة اكتمال ومطابقة دفتر مساعد",
    "control_rule_ar": "كل دفتر مساعد يظل مالك بياناته؛ GL يراجع إجماليات الرقابة"
  },
  {
    "id": "SEC-08",
    "role_ar": "مراقب الموازنة",
    "permitted_ar": "إعداد/مراجعة الحجوزات والالتزامات وفحص المتاح وتحليل الانحراف",
    "prohibited_ar": "إنشاء قيد فعلي؛ تعديل actual؛ تجاوز اعتماد بلا موافقة",
    "evidence_ar": "نتيجة فحص الموازنة ونسخة الموازنة السارية",
    "control_rule_ar": "الحجز والالتزام لا يتحولان إلى قيد محاسبي"
  },
  {
    "id": "SEC-09",
    "role_ar": "مسؤول إقفال GL",
    "permitted_ar": "إدارة قائمة الإقفال ومراجعة اكتمال الدفاتر والمطابقات وإعداد الإقفال",
    "prohibited_ar": "اعتماد إعادة فتح الفترة منفرداً؛ ترحيل استثناءات غير معتمدة",
    "evidence_ar": "حزمة إقفال ومطابقة معتمدة",
    "control_rule_ar": "إقفال/إعادة فتح بصلاحيات مستقلة وسجل سبب وموافقة"
  },
  {
    "id": "SEC-10",
    "role_ar": "مسؤول COA/البيانات المرجعية",
    "permitted_ar": "إدارة تحميل المراجع المعتمدة والتحقق من النسخ وتواريخ السريان",
    "prohibited_ar": "إنشاء/تعديل حساب أو مركز تكلفة أو نشاط دون موافقة المصدر المختص",
    "evidence_ar": "نسخة مرجعية معتمدة وسجل تغيير",
    "control_rule_ar": "لا يسمح بالتعديل المحلي الذي يخالف COA/F13/سجل القرارات"
  },
  {
    "id": "SEC-11",
    "role_ar": "مدير النظام/الدعم التقني",
    "permitted_ar": "إدارة المستخدمين والبنية والتوافر والدعم الفني؛ تنفيذ تغييرات تقنية معتمدة",
    "prohibited_ar": "اعتماد معاملات مالية أو تغيير بيانات مالية/قيود مباشرة في قاعدة البيانات",
    "evidence_ar": "سجل وصول وتغيير تقني وموافقة",
    "control_rule_ar": "الصلاحية التقنية لا تمنح صلاحية مالية ولا تعطل الضوابط الإلزامية"
  },
  {
    "id": "SEC-12",
    "role_ar": "المراجع الداخلي/قارئ التدقيق",
    "permitted_ar": "قراءة التقارير والسجلات والأدلة والتتبع من المصدر إلى GL",
    "prohibited_ar": "إنشاء أو تعديل أو اعتماد أو ترحيل المعاملات",
    "evidence_ar": "سجل مراجعة/استعلام فقط",
    "control_rule_ar": "قراءة مستقلة؛ حماية سرية الرواتب والبيانات الحساسة"
  }
];

export const IFMS_SOD_RULES: readonly IfmsSodRuleItem[] = [
  {
    "id": "SOD-01",
    "activity_a": "إنشاء طلب شراء",
    "conflicting_activity_b": "اعتماد طلب الشراء",
    "rule_ar": "منشئ الطلب ≠ المعتمد عند اشتراط الاعتماد المستقل",
    "required_control_ar": "منع الاعتماد الذاتي؛ إظهار هوية المنشئ والمعتمد"
  },
  {
    "id": "SOD-02",
    "activity_a": "إعداد أمر دفع",
    "conflicting_activity_b": "اعتماد أمر الدفع",
    "rule_ar": "معد الدفع ≠ معتمد الدفع",
    "required_control_ar": "فصل إعداد الدفع عن اعتماده"
  },
  {
    "id": "SOD-03",
    "activity_a": "اعتماد أمر الدفع",
    "conflicting_activity_b": "تنفيذ التحويل البنكي",
    "rule_ar": "معتمد الدفع ≠ منفذ البنك قدر الإمكان ووفق السياسة",
    "required_control_ar": "مقارنة هوية المعتمد والمنفذ وتسجيل استثناء مسبب"
  },
  {
    "id": "SOD-04",
    "activity_a": "إدخال قيد يدوي",
    "conflicting_activity_b": "مراجعة/اعتماد القيد",
    "rule_ar": "المعد ≠ المعتمد للقيد اليدوي الحساس",
    "required_control_ar": "منع اعتماد الذات وفق مستوى المخاطر والتفويض"
  },
  {
    "id": "SOD-05",
    "activity_a": "إدارة بيانات المورد",
    "conflicting_activity_b": "اعتماد فاتورة/تغيير بيانات المستفيد والدفع",
    "rule_ar": "محرر بيانات المورد لا ينفرد بتغيير المستفيد وتنفيذ الدفع",
    "required_control_ar": "تأكيد مستقل للتغييرات الحساسة وإعادة اعتماد الدفعات المتأثرة"
  },
  {
    "id": "SOD-06",
    "activity_a": "إعداد تسوية بنكية",
    "conflicting_activity_b": "اعتماد/ترحيل فروق التسوية",
    "rule_ar": "المعد ≠ المعتمد للفروق الجوهرية؛ منفذ الدفع لا يسوي حركته منفرداً",
    "required_control_ar": "سجل فروق وأسباب وموافقة"
  },
  {
    "id": "SOD-07",
    "activity_a": "إعداد الرواتب",
    "conflicting_activity_b": "اعتماد كشف الرواتب",
    "rule_ar": "معد الرواتب ≠ معتمدها",
    "required_control_ar": "قفل دورة الرواتب بعد الاعتماد؛ تغييرات لاحقة عبر adjustment"
  },
  {
    "id": "SOD-08",
    "activity_a": "إعداد توزيع تكلفة الرواتب",
    "conflicting_activity_b": "مراجعة واعتماد التوزيع",
    "rule_ar": "المعد ≠ المعتمد للتوزيع النهائي",
    "required_control_ar": "مطابقة إجمالي التكلفة الأصلية مع الموزع وغير الموزع"
  },
  {
    "id": "SOD-09",
    "activity_a": "تسجيل/استلام مخزون",
    "conflicting_activity_b": "اعتماد الجرد/تسوية الفروقات",
    "rule_ar": "المسجل أو المستلم لا يعتمد فروق الجرد ذات الصلة منفرداً",
    "required_control_ar": "سجل حركة وجرد مستقل وسبب فرق"
  },
  {
    "id": "SOD-10",
    "activity_a": "إعداد أصل/رسملة",
    "conflicting_activity_b": "اعتماد تقييم الجاهزية والرسملة",
    "rule_ar": "معد سجل الأصل ≠ معتمد قرار الرسملة عند اشتراط الفصل",
    "required_control_ar": "دليل جاهزية واختبار اعتراف وموافقة"
  },
  {
    "id": "SOD-11",
    "activity_a": "إعداد الإقفال",
    "conflicting_activity_b": "اعتماد الإقفال النهائي",
    "rule_ar": "مسؤول إعداد الإقفال ≠ صاحب اعتماد الإقفال النهائي",
    "required_control_ar": "قائمة تحقق وشهادة subledger وموافقة"
  },
  {
    "id": "SOD-12",
    "activity_a": "طلب إعادة فتح فترة",
    "conflicting_activity_b": "اعتماد إعادة الفتح",
    "rule_ar": "طالب إعادة الفتح ≠ المعتمد؛ وإعادة الفتح لا تمنح ترحيل تلقائي",
    "required_control_ar": "سبب محدد ونطاق زمني وموافقة وسجل كامل"
  },
  {
    "id": "SOD-13",
    "activity_a": "إدارة المستخدمين والأدوار",
    "conflicting_activity_b": "اعتماد الصلاحيات المالية الحساسة",
    "rule_ar": "مدير النظام لا يمنح نفسه صلاحيات مالية ولا يعدل أثر التدقيق",
    "required_control_ar": "موافقة مالك الأعمال وسجل تغيير ومراجعة دورية"
  },
  {
    "id": "SOD-14",
    "activity_a": "إعداد الموازنة",
    "conflicting_activity_b": "اعتماد نسخة الموازنة",
    "rule_ar": "المعد ≠ المعتمد النهائي",
    "required_control_ar": "حفظ نسخ المقارنة والاعتماد وتاريخ السريان"
  }
];

export const IFMS_JOURNAL_LIFECYCLE_STAGES: readonly IfmsJournalLifecycleStage[] = [
  {
    "stage": "1. إنشاء المسودة",
    "transition": "Draft → Validated",
    "mandatory_inputs": "مصدر القيد؛ نوع الحدث؛ تاريخ المستند؛ تاريخ القيد؛ العملة؛ الفترة؛ الأبعاد المنطبقة؛ المستندات؛ معرف المصدر",
    "accounting_validation": "التحقق من اكتمال الحقول، صلاحية المصدر، عدم تكرار معرف الحدث، انطباق الفترة والأبعاد، وصحة الحسابات التفصيلية وفق COA",
    "output": "مسودة قيد قابلة للتحقق",
    "prevention_control": "لا يسمح بالحفظ كقيد قابل للترحيل إذا غاب مصدر الحدث أو المستند أو الحساب التفصيلي المطلوب"
  },
  {
    "stage": "2. التحقق",
    "transition": "Validated → Pending Approval",
    "mandatory_inputs": "سطور المدين والدائن؛ الحسابات؛ المبالغ؛ العملة الوظيفية؛ سعر الصرف عند الانطباق",
    "accounting_validation": "مدين = دائن بالعملة الوظيفية؛ الحساب نشط ومسموح بالترحيل؛ لا حساب أب/تجميعي؛ لا أبعاد وهمية؛ لا فترة مغلقة",
    "output": "قيد متوازن ينتظر الاعتماد",
    "prevention_control": "أي فرق تقريب أو عملة يعالج وفق سياسة عملات معتمدة؛ لا تسوية آلية غير موثقة"
  },
  {
    "stage": "3. الاعتماد",
    "transition": "Pending Approval → Approved",
    "mandatory_inputs": "هوية المعد والمراجع والمعتمد؛ صلاحياتهم؛ المرفقات؛ سبب الاستثناء إن وجد",
    "accounting_validation": "فصل المهام؛ عدم اعتماد المستخدم لقيده عند اشتراط الفصل؛ اكتمال المستندات وحدود الاعتماد",
    "output": "قيد معتمد",
    "prevention_control": "لا يجوز تجاوز فصل المهام بواسطة صلاحية عامة أو إدارية؛ الاستثناء يتطلب مساراً معتمداً وأثراً تدقيقياً"
  },
  {
    "stage": "4. الترحيل",
    "transition": "Approved → Posted",
    "mandatory_inputs": "الفترة مفتوحة؛ الحسابات والأبعاد صالحة بتاريخ السريان؛ معرف الحدث الفريد",
    "accounting_validation": "إعادة فحص صلاحية الفترة والحسابات والأبعاد عند لحظة الترحيل؛ قفل ذري لمنع الترحيل المكرر؛ حفظ مرجع القيد",
    "output": "قيد مرحل غير قابل للتحرير",
    "prevention_control": "لا تعديل مباشر على قيد مرحل؛ إعادة المحاولة بنفس مفتاح idempotency لا تنشئ قيداً ثانياً"
  },
  {
    "stage": "5. التصحيح",
    "transition": "Posted → Reversal / Adjustment",
    "mandatory_inputs": "القيد الأصلي؛ سبب التصحيح؛ موافقة؛ تاريخ التصحيح؛ مرجع القيد البديل",
    "accounting_validation": "ربط العكس بالأصل؛ عكس السطور والمبالغ وفق القاعدة المعتمدة؛ التحقق من الفترة المفتوحة؛ إبقاء الأصل كما هو",
    "output": "قيد عكسي أو تسوية مستقلة",
    "prevention_control": "لا حذف أو إعادة كتابة القيد الأصلي؛ لا عكس تلقائي لمجرد تعديل بيانات رئيسية لاحقة"
  },
  {
    "stage": "6. الإقفال",
    "transition": "Open → Closing Review → Closed",
    "mandatory_inputs": "مطابقات البنوك والصندوق والدفاتر المساعدة؛ الاستحقاقات؛ التسويات؛ الإهلاك؛ المخزون؛ الرواتب؛ القيود العكسية",
    "accounting_validation": "قائمة تحقق إلزامية؛ تفسير الفروقات؛ منع قيود غير معتمدة؛ اعتماد مسؤول الإقفال",
    "output": "فترة مغلقة مع تقرير إقفال",
    "prevention_control": "إعادة الفتح صلاحية مستقلة ومسببة وموثقة؛ لا تغيير لتواريخ الخدمة أو القيود التاريخية كأثر جانبي"
  },
  {
    "stage": "7. إعادة الفتح",
    "transition": "Closed → Reopened (exception)",
    "mandatory_inputs": "طلب مسبب؛ موافقة مخولة؛ نطاق الفترات/الوحدات؛ أثر التغيير",
    "accounting_validation": "تحديد القيود المسموح بها؛ تسجيل من فتح ومتى ولماذا؛ إعادة تنفيذ اختبارات الإقفال",
    "output": "فترة معاد فتحها بنطاق محدد",
    "prevention_control": "لا فتح عام أو غير محدد؛ لا حذف لأثر الإقفال السابق"
  },
  {
    "stage": "8. الأرشفة والتتبع",
    "transition": "Posted / Closed → Archived (read-only)",
    "mandatory_inputs": "معرفات القيد والمصدر والمرفقات وسجل الاعتماد والعكس",
    "accounting_validation": "إمكانية إعادة تتبع القيد من GL إلى المصدر والعكس؛ حفظ سجل التدقيق والمرفقات وفق سياسة الاحتفاظ",
    "output": "سجل تاريخي للقراءة والتدقيق",
    "prevention_control": "الأرشفة لا تعني حذفاً أو فقداناً للبيانات ولا تسمح بالتعديل"
  }
];
