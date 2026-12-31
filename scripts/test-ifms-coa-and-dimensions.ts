import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  FINAL_APPROVED_COA,
  FINAL_APPROVED_COA_STATS,
} from "../src/lib/accounting/final-approved-coa";
import {
  runFieldPilotBatch1OnV03InMemory,
  runFieldPilotBatch2OnV03InMemory,
} from "../src/lib/accounting/ifms-field-pilot-batches";
import { classifyExpenseAccount } from "../src/lib/accounting/cost-accounting";
import {
  IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST,
  IFMS_APPROVED_ACTIVITIES,
  IFMS_APPROVED_COST_CENTERS,
  IFMS_APPROVED_REFERENCE_CODES,
  IFMS_F13_OWNER_DECISIONS,
  IFMS_MASTER_DATA_PATTERNS,
  formatLineWithIfmsDimensions,
  getIfmsActivitiesForCostCenter,
  isValidAcademicYearCode,
  parseLineIfmsDimensions,
  validateIfmsActivityDimensions,
  validateJournalLinesIfmsDimensions,
} from "../src/lib/accounting/ifms-cost-dimensions";
import {
  IFMS_BUDGET_ACTIVATION_CONDITIONS,
  IFMS_BUDGET_MODULE_SETTINGS,
  IFMS_CFO_SIT_UAT_FINAL_ORDER,
  IFMS_FIELD_PILOT_MODE,
  IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY,
  IFMS_HOLD_GATES_REGISTER,
  IFMS_JOURNAL_LIFECYCLE_STAGES,
  IFMS_LOGICAL_ROLES_MATRIX,
  IFMS_MODULE_READINESS_MATRIX,
  IFMS_RELEASE_GOVERNANCE_SUMMARY,
  IFMS_SOD_RULES,
  getHoldGateBucket,
  validateBudgetFeatureSettingsTransition,
} from "../src/lib/accounting/ifms-readiness-governance";
import {
  IFMS_GAP_CONFLICT_MATRIX,
  checkCoaPostingEligibility,
  evaluateExternalInventoryEventBoundary,
  validateAcademicYearPrototype,
  validateCurriculumProjectPrototype,
  validateSchoolParticipationPrototype,
} from "../src/lib/accounting/ifms-gaps-conflicts";
import {
  IFMS_COA_CHANGE_REQUEST_ACCOUNTS,
  IFMS_COA_CHANGE_REQUEST_METADATA,
  IFMS_COA_CR_FA_2026_12_29_DRY_RUN,
  IFMS_EXISTING_ACCOUNT_SCOPE_CONTROLS,
  IFMS_GATED_INVENTORY_RULES,
  IFMS_PROTECTED_NON_POSTABLE_CODES,
  IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT,
  evaluateCoaCrFa20261229DryRunPostingMatrix,
  evaluateRev4GateDryRun,
  runRev3V03TrialCloseDryRun,
  runRev3V03TrialCloseRound2DryRun,
  runRev3V03TrialCloseRound3UatDryRun,
  verifyV03UnifiedOverlayUniqueness,
  simulateFa001LabEquipmentEvent,
  simulateInv010MaterialIssueToWip,
  simulateInv011OverheadAllocation,
  simulateInv012FinishedGoodsTransfer,
  simulateInv013CogsRecognition,
  simulateMixedPremisesRouDepreciationSplit,
  simulatePay009LaborClearing,
  simulateRev3DryRunFa001Separation,
  validateEmployerSocialInsuranceRouting,
} from "../src/lib/accounting/ifms-coa-change-request";
import {
  IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE,
  evaluatePay009MonthCloseLaborGate,
  runIsolatedPilotScenario,
} from "../src/lib/accounting/ifms-pilot-sandbox";
import {
  evaluateSitUatTestCasesTc01ToTc06,
  runIsolatedSitUatMonthCycle,
} from "../src/lib/accounting/ifms-isolated-sit-uat";

console.log("Running IFMS COA Rev2 + Cost Centers + Analytical Dimensions Verification...");

// 1. Authoritative COA Rev2 (407 Accounts) Checks
assert.equal(FINAL_APPROVED_COA.length, 407, "COA must contain exactly 407 accounts");
assert.deepEqual(FINAL_APPROVED_COA_STATS.byClass, {
  asset: 132,
  liability: 49,
  equity: 26,
  revenue: 47,
  cogs: 34,
  expense: 119,
});

const coaByCode = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
assert.ok(coaByCode.has("11019008"), "11019008 Lab Equipment Accum. Dep must exist");
assert.equal(coaByCode.get("11019008")?.is_postable, true);
assert.equal(coaByCode.get("11019008")?.parent_account_code, "110190");
assert.ok(coaByCode.get("550107")?.source_note.includes("11019008"), "550107 must cross-reference 11019008");
assert.ok(coaByCode.get("11019007")?.source_note.includes("550106"), "11019007 must cross-reference 550106");
assert.equal(coaByCode.get("110208")?.name_en, "Goodwill", "110208 must be Goodwill");
assert.equal(coaByCode.get("110290")?.name_en, "Accumulated Amortization", "110290 must be Accumulated Amortization");
assert.equal(coaByCode.get("120490")?.sub_ledger_type, "none", "120490 contra allowance must not be inventory sub-ledger");
assert.equal(coaByCode.get("120409")?.sub_ledger_type, "inventory", "120409 third-party inventory must be inventory sub-ledger");
assert.ok(coaByCode.has("311001"), "311001 Share Capital must exist");
assert.ok(coaByCode.has("210804"), "210804 Deferred Government Grants must exist");
assert.ok(coaByCode.has("570601"), "570601 Loan Arrangement Fees must exist");
assert.equal(coaByCode.has("110109"), false, "Superseded 110109 must be removed");
assert.equal(coaByCode.has("3101"), false, "Superseded 3101 must be removed");
assert.equal(coaByCode.has("5705"), false, "Deleted 5705 must be removed");

// 2. Cost Accounting Classification Check (51* COGS vs 54* Operating Expenses)
const cogsAcc = coaByCode.get("5101010101")!;
const adminSalAcc = coaByCode.get("5401")!;
assert.notEqual(
  classifyExpenseAccount({
    account_code: cogsAcc.account_code,
    name_en: cogsAcc.name_en,
    name_ar: cogsAcc.name_ar,
    account_class: cogsAcc.account_class,
  }).nature,
  "indirect_overhead"
);
assert.equal(
  classifyExpenseAccount({
    account_code: adminSalAcc.account_code,
    name_en: adminSalAcc.name_en,
    name_ar: adminSalAcc.name_ar,
    account_class: adminSalAcc.account_class,
  }).nature,
  "indirect_overhead"
);

// 3. Approved 10 Independent Cost Centers & 17 Activities
assert.equal(IFMS_APPROVED_COST_CENTERS.length, 10);
assert.equal(IFMS_APPROVED_ACTIVITIES.length, 17);
assert.equal(getIfmsActivitiesForCostCenter("01").length, 6);
assert.equal(getIfmsActivitiesForCostCenter("02").length, 4);
assert.equal(getIfmsActivitiesForCostCenter("03").length, 3);
assert.equal(getIfmsActivitiesForCostCenter("04").length, 4);
for (const cc of ["05", "06", "07", "08", "09", "10"]) {
  assert.equal(
    getIfmsActivitiesForCostCenter(cc).length,
    0,
    `Cost Center ${cc} must have ZERO sub-activities`
  );
}
assert.equal(IFMS_F13_OWNER_DECISIONS.length, 7);
assert.equal(IFMS_MASTER_DATA_PATTERNS.length, 9);
assert.equal(
  IFMS_APPROVED_REFERENCE_CODES.filter((r) => r.group_code === "IN" && !r.is_active).length,
  2,
  "IN04 and IN05 must remain Future/Inactive"
);

// 4. Update 4 Academic Year Format Validation
assert.equal(isValidAcademicYearCode("AY2026-2027"), true);
assert.equal(isValidAcademicYearCode("AY-2026-2027"), false, "AY-YYYY-YYYY must be rejected");
assert.equal(isValidAcademicYearCode("AY2026-2028"), false, "Non-consecutive years must be rejected");

// 5. F13 Rev7 (OD-01 to OD-07) & Cross-Center Governance Validations
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "01",
    activity_code: "101",
    contract_code: "CTR-000001",
    school_code: "SCH-000001",
    academic_year_code: "AY2026-2027",
  }).valid,
  true
);

// OD-01: School NOT applicable for 401–404
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "401",
    school_code: "SCH-000001",
  }).valid,
  false,
  "OD-01 must reject School on Activity 401"
);

// OD-02: Academic Year upgraded to HARD BLOCKING ERROR (valid = false) on 401–404
const od02Check = validateIfmsActivityDimensions({
  cost_center_code: "04",
  activity_code: "402",
  academic_year_code: "AY2026-2027",
});
assert.equal(od02Check.valid, false, "OD-02 must block Academic Year on Activity 402");
assert.ok(
  od02Check.errors_en.some((e) => e.includes("OD-02")),
  "OD-02 blocking error message must reference OD-02"
);

// OD-03: Registered project requires Project code
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "401",
    is_registered_project: true,
    project_code: "",
  }).valid,
  false,
  "OD-03 must require Project Master for registered project"
);

// OD-05: Course Reference rejected on 401/402, required for course-specific 403/404
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "401",
    course_code: "CRS-000001",
  }).valid,
  false,
  "OD-05 must reject Course on 401"
);
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "403",
    is_course_specific_training: true,
    course_code: "",
  }).valid,
  false,
  "OD-05 must require Course on course-specific 403"
);
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "403",
    is_course_specific_training: true,
    course_code: "CRS-000001",
  }).valid,
  true
);

// OD-07: Contract rejected currently on 401–404
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "404",
    contract_code: "CTR-000001",
  }).valid,
  false,
  "OD-07 must reject Contract on 404"
);

// Inactive IN04/IN05 blocked
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "02",
    activity_code: "204",
    inspection_type_code: "IN04",
  }).valid,
  false,
  "Inactive IN04 must be blocked"
);

// Activity under Center 05–10 blocked
assert.equal(
  validateIfmsActivityDimensions({
    cost_center_code: "06",
    activity_code: "101",
  }).valid,
  false,
  "Activities must be blocked on CC 06 Finance"
);

// 6. Dimension Tag Serializer / Parser Round-Trip
const encoded = formatLineWithIfmsDimensions("إيراد حل متكامل للمدرسة", {
  activityCode: "101",
  contractCode: "CTR-000001",
  schoolCode: "SCH-000012",
  academicYear: "AY2026-2027",
});
const decoded = parseLineIfmsDimensions(encoded);
assert.equal(decoded.cleanDescription, "إيراد حل متكامل للمدرسة");
assert.equal(decoded.activityCode, "101");
assert.equal(decoded.contractCode, "CTR-000001");
assert.equal(decoded.schoolCode, "SCH-000012");
assert.equal(decoded.academicYear, "AY2026-2027");

// 7. READINESS_UPDATED (2026-12-27): Verified Expenses / Advances / Custody COA
assert.equal(coaByCode.get("120601")?.is_postable, true, "120601 Personal Advances must be postable");
assert.equal(coaByCode.get("12060201")?.is_postable, true, "12060201 Temporary Custody must be postable");
assert.equal(coaByCode.get("12010103")?.is_postable, true, "12010103 Permanent Cash Custody must be postable");
assert.equal(coaByCode.get("120602")?.is_postable, false, "120602 Custody Parent MUST remain non-postable");

// 8. READINESS_UPDATED: Budget Module & Control Disabled Invariants (G-34..G-36)
assert.equal(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED, false);
assert.equal(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE, "DISABLED");
assert.equal(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED, false);
assert.equal(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_MODE, "DISABLED");
assert.equal(IFMS_BUDGET_ACTIVATION_CONDITIONS.length, 6);

assert.equal(
  validateBudgetFeatureSettingsTransition({
    BUDGET_MODULE_ENABLED: false,
    BUDGET_CONTROL_ENABLED: true,
    BUDGET_CONTROL_MODE: "BLOCK",
  }).valid,
  false,
  "Budgetary control MUST be rejected when Budget Module is disabled"
);
assert.equal(
  validateBudgetFeatureSettingsTransition({
    BUDGET_MODULE_ENABLED: true,
    BUDGET_PLANNING_MODE: "PLANNING_ONLY",
    BUDGET_CONTROL_ENABLED: false,
    BUDGET_CONTROL_MODE: "DISABLED",
    BUDGET_MODULE_APPROVAL_REF: "",
    BUDGET_MODULE_EFFECTIVE_DATE: "",
  }).valid,
  false,
  "Enabling Budget Module without approval ref & effective date MUST be rejected"
);
assert.equal(
  validateBudgetFeatureSettingsTransition({
    BUDGET_MODULE_ENABLED: true,
    BUDGET_PLANNING_MODE: "PLANNING_ONLY",
    BUDGET_CONTROL_ENABLED: false,
    BUDGET_CONTROL_MODE: "DISABLED",
    BUDGET_MODULE_APPROVAL_REF: "BOD-2027-01",
    BUDGET_MODULE_EFFECTIVE_DATE: "2027-01-01",
  }).valid,
  true
);

// 9. READINESS_UPDATED: Readiness Matrix, 53 HOLD Gates, Roles, SoD & Journal Lifecycle
assert.equal(IFMS_MODULE_READINESS_MATRIX.length, 16);
assert.equal(IFMS_HOLD_GATES_REGISTER.length, 53);
assert.equal(IFMS_LOGICAL_ROLES_MATRIX.length, 12);
assert.equal(IFMS_SOD_RULES.length, 14);
assert.equal(IFMS_JOURNAL_LIFECYCLE_STAGES.length, 8);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.discrepancyCount, 2);

// 10. Gap & Conflict Matrix + Non-Posting Prototype Validators (Unit Checks Only — NOT SIT/UAT)
assert.equal(IFMS_GAP_CONFLICT_MATRIX.length, 18);
for (const gap of IFMS_GAP_CONFLICT_MATRIX) {
  assert.ok(gap.linked_gates.length > 0, `${gap.id} must link to at least one HOLD gate`);
}

// COA-CHK-01/02 Non-Postable Active Accounts Blocked
for (const blockedCode of ["110101", "110102", "110104", "110301", "120602", "311501", "510202"]) {
  assert.equal(
    checkCoaPostingEligibility(blockedCode).status_code,
    "BLOCK_NON_POSTABLE",
    `${blockedCode} must be blocked as Active but Non-Postable`
  );
}
assert.equal(checkCoaPostingEligibility("570501").status_code, "BLOCK_NOT_FOUND");
assert.equal(checkCoaPostingEligibility("11019008").status_code, "PASS_POSTABLE");
assert.equal(checkCoaPostingEligibility("120403").status_code, "PASS_POSTABLE");

// Academic Year & School Participation Prototype Guards (Updates 4, 5, 16, 18)
assert.equal(
  validateAcademicYearPrototype({
    code: "AY2026-2027",
    startDate: "2026-09-01",
    endDate: "2027-06-30",
    fromStatus: "Active",
    toStatus: "On Hold",
  }).valid,
  true
);
assert.equal(
  validateAcademicYearPrototype({
    code: "AY2026-2027",
    startDate: "2026-09-01",
    endDate: "2027-06-30",
    fromStatus: "Completed",
    toStatus: "Active",
  }).valid,
  false,
  "Update 5 must reject resuming after Completed"
);
assert.equal(
  validateSchoolParticipationPrototype({
    schoolCode: "SCH-000001",
    ayStartDate: "2026-09-01",
    ayEndDate: "2027-06-30",
    participationStart: "2026-08-15",
    participationEnd: "2027-06-01",
    participationStatus: "PS02",
  }).valid,
  false,
  "Update 16 must reject participation starting before AY Start"
);

// Curriculum PREP/DEV Project Prototype Guard (Updates 94–100 & OD-01..OD-07)
assert.equal(
  validateCurriculumProjectPrototype({
    projectCode: "PRJ-000002-DEV",
    activityCode: "402",
    originalProjectCode: "PRJ-000001-PREP",
  }).valid,
  true
);
assert.equal(
  validateCurriculumProjectPrototype({
    projectCode: "PRJ-000003-DEV",
    activityCode: "402",
    originalProjectCode: "PRJ-000002-DEV",
  }).valid,
  false,
  "Update 98 must reject DEV->DEV link"
);

// External Inventory Boundary Guard (OD-INV-03 + Idempotency + Non-Posting)
const extProhibited = evaluateExternalInventoryEventBoundary(
  {
    external_event_id: "EVT-1",
    event_type: "EXT-01",
    item_sku: "SKU-000101",
    warehouse_code: "WH-01",
    production_order_code: "PRD-001",
    quantity: 10,
    valuation_amount: 5000,
    currency: "EGP",
    includes_journal_entries: true,
  },
  new Set()
);
assert.equal(extProhibited.disposition, "QUARANTINED_PROHIBITED_JOURNAL");
assert.equal(extProhibited.gl_posting_executed, false);

const extStaged = evaluateExternalInventoryEventBoundary(
  {
    external_event_id: "EVT-1",
    event_type: "EXT-01",
    item_sku: "SKU-000101",
    warehouse_code: "WH-01",
    production_order_code: "PRD-001",
    quantity: 10,
    valuation_amount: 5000,
    currency: "EGP",
  },
  new Set()
);
assert.equal(extStaged.disposition, "STAGED_NON_POSTING");
assert.equal(extStaged.gl_posting_executed, false);

const extDup = evaluateExternalInventoryEventBoundary(
  {
    external_event_id: "EVT-1",
    event_type: "EXT-01",
    item_sku: "SKU-000101",
    warehouse_code: "WH-01",
    production_order_code: "PRD-001",
    quantity: 10,
    valuation_amount: 5000,
    currency: "EGP",
  },
  new Set(["EVT-1"])
);
assert.equal(extDup.disposition, "QUARANTINED_DUPLICATE_EVENT");
assert.equal(extDup.gl_posting_executed, false);

// 11. FINAL DECISION HANDOFF v1.0 (2026-12-28): COA-CR Addendum, PAY-009, INV-010/012 & Manifest v0.2 Draft
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.addendumId, "COA-CR-2026-12-28-v1.0");
assert.equal(IFMS_COA_CHANGE_REQUEST_ACCOUNTS.length, 7, "COA-CR-v1.0 must contain exactly 7 additive accounts");
assert.equal(IFMS_EXISTING_ACCOUNT_SCOPE_CONTROLS.length, 2, "5403 and 220405 scope controls must be registered");
assert.equal(IFMS_PROTECTED_NON_POSTABLE_CODES.length, 8, "8 W-02/W-06 non-postable codes must stay protected");
assert.equal(IFMS_GATED_INVENTORY_RULES.length, 3, "INV-011, INV-013 & EXT-01..EXT-07 must stay gated");

// Verify zero collision with authoritative 407-account base COA and valid parent/paired links
const expectedCrCodes = ["5207", "5313", "110109", "11019002", "11019004", "11019005", "11019006"];
assert.deepEqual(
  IFMS_COA_CHANGE_REQUEST_ACCOUNTS.map((c) => c.code),
  expectedCrCodes
);
for (const cr of IFMS_COA_CHANGE_REQUEST_ACCOUNTS) {
  assert.equal(
    coaByCode.has(cr.code),
    false,
    `Base 407 COA must NOT be mutated directly for additive CR code ${cr.code}`
  );
  const parent = coaByCode.get(cr.parent_code);
  assert.ok(parent, `Parent ${cr.parent_code} for CR ${cr.code} must exist in base COA`);
  assert.equal(parent?.is_postable, false, `Parent ${cr.parent_code} must remain non-postable`);
  for (const paired of cr.paired_accounts) {
    assert.equal(
      coaByCode.get(paired)?.is_postable,
      true,
      `Paired account ${paired} for CR ${cr.code} must be postable in base COA`
    );
  }
  // Default check (base 407 COA only) blocks CR codes until official Rev3 release
  assert.equal(checkCoaPostingEligibility(cr.code).status_code, "BLOCK_NOT_FOUND");
  // Prototype COA-CR opt-in recognizes CR codes as PASS_APPROVED_CR_ADDENDUM
  assert.equal(
    checkCoaPostingEligibility(cr.code, { includeApprovedCrAddendum: true }).status_code,
    "PASS_APPROVED_CR_ADDENDUM"
  );
}

// Verify ALL 8 W-02/W-06 non-postable accounts stay permanently blocked under BOTH modes
for (const protectedCode of IFMS_PROTECTED_NON_POSTABLE_CODES) {
  assert.equal(
    checkCoaPostingEligibility(protectedCode, { includeApprovedCrAddendum: false }).status_code,
    "BLOCK_NON_POSTABLE",
    `${protectedCode} must stay blocked in base mode`
  );
  assert.equal(
    checkCoaPostingEligibility(protectedCode, { includeApprovedCrAddendum: true }).status_code,
    "BLOCK_NON_POSTABLE",
    `${protectedCode} must stay blocked even with COA-CR addendum enabled`
  );
}

// Employer Social Insurance routing (5207 / 5313 / 5403) + 220405 analytical split
const siBlock5403OnOps = validateEmployerSocialInsuranceRouting({
  costCenterCode: "01",
  expenseAccountCode: "5403",
  employeePortionBase: "1100.0000",
  employerPortionBase: "1875.0000",
  isSubledgerSplitRecorded: true,
});
assert.equal(siBlock5403OnOps.valid, false, "5403 MUST be rejected on operational CC 01");
assert.equal(siBlock5403OnOps.recommendedAccount, "5207");

const siBlock5403OnSales = validateEmployerSocialInsuranceRouting({
  costCenterCode: "05",
  expenseAccountCode: "5403",
  employeePortionBase: "1100.0000",
  employerPortionBase: "1875.0000",
  isSubledgerSplitRecorded: true,
});
assert.equal(siBlock5403OnSales.valid, false, "5403 MUST be rejected on Sales CC 05");
assert.equal(siBlock5403OnSales.recommendedAccount, "5313");

const siValidGa = validateEmployerSocialInsuranceRouting({
  costCenterCode: "06",
  expenseAccountCode: "5403",
  employeePortionBase: "1100.0000",
  employerPortionBase: "1875.0000",
  isSubledgerSplitRecorded: true,
});
assert.equal(siValidGa.valid, true, "5403 MUST be allowed on G&A CC 06 with 220405 split");
assert.equal(siValidGa.totalLiability220405, "2975.0000");

const siMissing220405Split = validateEmployerSocialInsuranceRouting({
  costCenterCode: "06",
  expenseAccountCode: "5403",
  employeePortionBase: "1100.0000",
  employerPortionBase: "1875.0000",
  isSubledgerSplitRecorded: false,
});
assert.equal(siMissing220405Split.valid, false, "Missing 220405 analytical split MUST be rejected");

const siValidOps5207 = validateEmployerSocialInsuranceRouting({
  costCenterCode: "03",
  expenseAccountCode: "5207",
  employeePortionBase: "500.0000",
  employerPortionBase: "900.0000",
  isSubledgerSplitRecorded: true,
});
assert.equal(siValidOps5207.valid, true);

const siValidSales5313 = validateEmployerSocialInsuranceRouting({
  costCenterCode: "05",
  expenseAccountCode: "5313",
  employeePortionBase: "500.0000",
  employerPortionBase: "900.0000",
  isSubledgerSplitRecorded: true,
});
assert.equal(siValidSales5313.valid, true);

// PAY-009 Labor Clearing Simulator (Reconciliation + SOD-08 + Anti-Double-Expense + Non-Posting)
const pay009Valid = simulatePay009LaborClearing({
  worksheetNumber: "PAY-ALLOC-2026-12-001",
  productionOrderCode: "PRD-2026-001",
  preparerUserId: "payroll_cost_preparer",
  approverUserId: "finance_controller",
  originalTotalLaborBase: "100000.0000",
  distributedDirectLaborBase: "35000.0000",
  undistributedLaborBase: "65000.0000",
  approvedActualHours: 240,
  initialPayrollAlreadyRecognized: true,
  sourceExpenseAccount: "5201",
});
assert.equal(pay009Valid.valid, true);
assert.equal(pay009Valid.disposition, "SIMULATED_NON_POSTING");
assert.equal(pay009Valid.gl_posting_executed, false);
assert.equal(pay009Valid.reconciliation_balanced, true);
assert.equal(pay009Valid.sod_08_passed, true);
assert.equal(pay009Valid.double_expense_prevented, true);
assert.equal(pay009Valid.simulated_preview_entry?.debit_account, "120403");
assert.equal(pay009Valid.simulated_preview_entry?.amount_base, "35000.0000");
assert.equal(pay009Valid.simulated_preview_entry?.net_company_salary_expense_delta, "0.0000");

const pay009SodViolation = simulatePay009LaborClearing({
  worksheetNumber: "PAY-ALLOC-2026-12-002",
  productionOrderCode: "PRD-2026-001",
  preparerUserId: "same_user",
  approverUserId: "SAME_USER",
  originalTotalLaborBase: "100000.0000",
  distributedDirectLaborBase: "35000.0000",
  undistributedLaborBase: "65000.0000",
  approvedActualHours: 240,
  initialPayrollAlreadyRecognized: true,
  sourceExpenseAccount: "5201",
});
assert.equal(pay009SodViolation.valid, false, "SOD-08 must block same preparer/approver");
assert.equal(pay009SodViolation.sod_08_passed, false);
assert.equal(pay009SodViolation.gl_posting_executed, false);

const pay009Unbalanced = simulatePay009LaborClearing({
  worksheetNumber: "PAY-ALLOC-2026-12-003",
  productionOrderCode: "PRD-2026-001",
  preparerUserId: "prep_a",
  approverUserId: "appr_b",
  originalTotalLaborBase: "100000.0000",
  distributedDirectLaborBase: "40000.0000",
  undistributedLaborBase: "65000.0000",
  approvedActualHours: 240,
  initialPayrollAlreadyRecognized: true,
  sourceExpenseAccount: "5401",
});
assert.equal(pay009Unbalanced.valid, false, "PAY-009 must block unbalanced Original != Dist + Undist");
assert.equal(pay009Unbalanced.reconciliation_balanced, false);

const pay009NoInitialPayroll = simulatePay009LaborClearing({
  worksheetNumber: "PAY-ALLOC-2026-12-004",
  productionOrderCode: "PRD-2026-001",
  preparerUserId: "prep_a",
  approverUserId: "appr_b",
  originalTotalLaborBase: "100000.0000",
  distributedDirectLaborBase: "35000.0000",
  undistributedLaborBase: "65000.0000",
  approvedActualHours: 240,
  initialPayrollAlreadyRecognized: false,
  sourceExpenseAccount: "5201",
});
assert.equal(pay009NoInitialPayroll.valid, false, "PAY-009 must enforce initial payroll recognition first");
assert.equal(pay009NoInitialPayroll.double_expense_prevented, false);

// INV-010 Material Issue to 120403 WIP Simulator (Non-Posting)
for (const src of ["120401", "120402", "120407"] as const) {
  const inv010Valid = simulateInv010MaterialIssueToWip({
    externalEventId: `EXT-01-${src}`,
    productionOrderApproved: true,
    productionOrderCode: "PRD-2026-001",
    sourceInventoryAccount: src,
    valuationAmountBase: "18500.0000",
    eventStagedWithoutDuplicate: true,
  });
  assert.equal(inv010Valid.valid, true, `INV-010 must accept source ${src}`);
  assert.equal(inv010Valid.preview_debit, "120403");
  assert.equal(inv010Valid.preview_credit, src);
  assert.equal(inv010Valid.gl_posting_executed, false);
}
const inv010InvalidSrc = simulateInv010MaterialIssueToWip({
  externalEventId: "EXT-01-BAD",
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  sourceInventoryAccount: "120490",
  valuationAmountBase: "18500.0000",
  eventStagedWithoutDuplicate: true,
});
assert.equal(inv010InvalidSrc.valid, false, "INV-010 must reject contra/disallowed inventory account 120490");
assert.equal(inv010InvalidSrc.gl_posting_executed, false);

// INV-012 Finished Goods Transfer (120404 / 120403) Simulator (Non-Posting)
const inv012Valid = simulateInv012FinishedGoodsTransfer({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  ext04ReceiptConfirmed: true,
  ext04ReceiptId: "EXT-04-2026-009",
  completedQuantity: 50,
  receivedQuantity: 50,
  approvedCompletionCostBase: "125000.0000",
});
assert.equal(inv012Valid.valid, true);
assert.equal(inv012Valid.preview_debit, "120404");
assert.equal(inv012Valid.preview_credit, "120403");
assert.equal(inv012Valid.unit_cost_base, "2500.0000");
assert.equal(inv012Valid.gl_posting_executed, false);

const inv012MissingExt04 = simulateInv012FinishedGoodsTransfer({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  ext04ReceiptConfirmed: false,
  ext04ReceiptId: "",
  completedQuantity: 50,
  receivedQuantity: 50,
  approvedCompletionCostBase: "125000.0000",
});
assert.equal(inv012MissingExt04.valid, false, "INV-012 must require EXT-04 warehouse receipt confirmation");

const inv012QtyMismatch = simulateInv012FinishedGoodsTransfer({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  ext04ReceiptConfirmed: true,
  ext04ReceiptId: "EXT-04-2026-010",
  completedQuantity: 50,
  receivedQuantity: 48,
  approvedCompletionCostBase: "125000.0000",
});
assert.equal(inv012QtyMismatch.valid, false, "INV-012 must reject quantity mismatch against EXT-04");

// SHA256_Manifest v0.2 Conditional Design Approval & Non-Destructive Audit Trail Check (GAP-01)
const manifestV02Path = path.resolve(
  __dirname,
  "../docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json"
);
const manifestV02 = JSON.parse(fs.readFileSync(manifestV02Path, "utf-8"));
assert.equal(manifestV02.manifest_version, "0.2-CONDITIONAL-DESIGN-APPROVED");
assert.equal(manifestV02.conditional_design_approval.approval_id, "IFMS-CDA-2026-12-28-v1.0");
assert.equal(
  manifestV02.conditional_design_approval.gap_01_status,
  "APPROVED_CONDITIONALLY_NON_DESTRUCTIVE"
);
assert.equal(
  manifestV02.conditional_design_approval.coa_cr_status,
  "APPROVED_CONDITIONALLY_DESIGN_ADDENDUM_ONLY"
);
assert.equal(manifestV02.conditional_design_approval.live_coa_modified, false);
assert.equal(manifestV02.conditional_design_approval.proposed_0009_sql_executed, false);
assert.equal(manifestV02.conditional_design_approval.live_gl_posting_executed, false);
assert.equal(manifestV02.conditional_design_approval.external_connection_active, false);
assert.equal(
  manifestV02.conditional_design_approval.inv_011_status,
  "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B"
);
assert.equal(
  manifestV02.conditional_design_approval.inv_013_status,
  "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B"
);
assert.equal(
  manifestV02.conditional_design_approval.ext_boundary_status,
  "STAGING_AND_QUARANTINE_ONLY_OD_INV_03"
);
assert.equal(manifestV02.conditional_design_approval.gated_hold_rules.length, 3);
assert.equal(manifestV02.file_count, 27);
assert.equal(Object.keys(manifestV02.files).length, 27);
assert.equal(manifestV02.budget_module_status.BUDGET_MODULE_ENABLED, false);
assert.equal(manifestV02.budget_module_status.BUDGET_CONTROL_ENABLED, false);
assert.equal(manifestV02.budget_module_status.BUDGET_PLANNING_MODE, "DISABLED");
assert.ok(String(manifestV02.governance["Baseline Freeze"]).startsWith("NOT APPROVED"));
assert.ok(String(manifestV02.governance["DOC-06"]).startsWith("NOT AUTHORIZED"));
assert.ok(String(manifestV02.governance.SIT_UAT).startsWith("NOT EXECUTED"));
assert.equal(manifestV02.coa_change_request_addendum.live_coa_mutation_executed, false);
assert.equal(manifestV02.superseded_predecessor_audit_trail.reconciled_files.length, 2);
assert.equal(
  manifestV02.superseded_predecessor_audit_trail.reconciled_files[0].predecessor_v0_1_manifest_sha256,
  "9be6e086a532d21fb0b2f4b773dfb699acb78bcf8e592488f9455b2b67a3fd6d"
);
assert.equal(
  manifestV02.superseded_predecessor_audit_trail.reconciled_files[1].predecessor_v0_1_manifest_sha256,
  "6dcc0ec9aa80b2a1fcb37f24f1d1f07b7bfc3b1fd5c6811475b19dfbc9586d51"
);
assert.equal(
  manifestV02.files["IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx"],
  "0512c8b16fe4e7ace7fa1568bf370c668a1590e64ce972815561812a74e77de0"
);
assert.equal(
  manifestV02.files["IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx"],
  "3124648dc6ef9937ff975c80ea596582f73cb0e6acc0fc8769c8a159e6fd08b3"
);
assert.equal(
  IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.draftReissueFile,
  "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json"
);
assert.equal(
  IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId,
  "IFMS-CDA-2026-12-28-v1.0"
);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.proposed0009Executed, false);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.baseCoa407Unmodified, true);
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.approvalId, "IFMS-CDA-2026-12-28-v1.0");
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.liveCoaModified, false);
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.proposed0009Executed, false);
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.baselineFreezeAuthorized, false);
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.doc06Authorized, false);
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.sitUatAuthorized, false);
assert.equal(
  IFMS_COA_CHANGE_REQUEST_METADATA.inv011ApprovalStatus,
  "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B"
);
assert.equal(
  IFMS_COA_CHANGE_REQUEST_METADATA.inv013ApprovalStatus,
  "CONDITIONALLY_APPROVED_SIMULATION_ONLY_OPTION_B"
);

// 12. OPTION B — INV-011 & INV-013 (CONDITIONALLY APPROVED — SIMULATION ONLY / NON-POSTING)
// INV-011: Valid monthly close (balanced — zero variance)
const inv011Balanced = simulateInv011OverheadAllocation({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  timingTrigger: "MONTHLY_CLOSE",
  driverBasisLabel: "Direct Labor Hours (Sim)",
  driverQuantity: 200,
  simulatedOverheadRateBase: "50.0000",
  actualPoolOverheadBase: "10000.0000",
  cfoVarianceReviewAcknowledged: false,
});
assert.equal(inv011Balanced.valid, true);
assert.equal(inv011Balanced.approval_mode, "CONDITIONALLY_APPROVED_SIMULATION_ONLY");
assert.equal(inv011Balanced.gl_posting_executed, false);
assert.equal(inv011Balanced.preview_debit, "120403");
assert.equal(inv011Balanced.preview_credit, "OH_CLEARING_PENDING");
assert.equal(inv011Balanced.credit_clearing_hold_status, "HOLD_FINAL_SETTLEMENT");
assert.equal(inv011Balanced.variance_base, "0.0000");
assert.equal(inv011Balanced.requires_cfo_variance_review, false);

// INV-011: Variance exists WITHOUT CFO review acknowledgement -> BLOCKED
const inv011BlockedVariance = simulateInv011OverheadAllocation({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  timingTrigger: "PRODUCTION_ORDER_CLOSE",
  driverBasisLabel: "Direct Labor Hours (Sim)",
  driverQuantity: 200,
  simulatedOverheadRateBase: "50.0000",
  actualPoolOverheadBase: "11250.0000",
  cfoVarianceReviewAcknowledged: false,
});
assert.equal(inv011BlockedVariance.valid, false, "INV-011 variance MUST require CFO review");
assert.equal(inv011BlockedVariance.disposition, "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED");
assert.equal(inv011BlockedVariance.requires_cfo_variance_review, true);
assert.equal(inv011BlockedVariance.variance_direction, "UNDER_ABSORBED");
assert.equal(inv011BlockedVariance.gl_posting_executed, false);

// INV-011: Variance routed to CFO review -> SIMULATED_NON_POSTING_PENDING_DRIVER_POLICY
const inv011RoutedCfo = simulateInv011OverheadAllocation({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  timingTrigger: "PRODUCTION_ORDER_CLOSE",
  driverBasisLabel: "Direct Labor Hours (Sim)",
  driverQuantity: 200,
  simulatedOverheadRateBase: "50.0000",
  actualPoolOverheadBase: "11250.0000",
  cfoVarianceReviewAcknowledged: true,
});
assert.equal(inv011RoutedCfo.valid, true);
assert.equal(inv011RoutedCfo.disposition, "SIMULATED_NON_POSTING_PENDING_DRIVER_POLICY");
assert.equal(inv011RoutedCfo.variance_base, "1250.0000");
assert.equal(inv011RoutedCfo.requires_cfo_variance_review, true);
assert.equal(inv011RoutedCfo.gl_posting_executed, false);

// INV-011: Ad-hoc unapproved timing -> BLOCKED
const inv011AdHoc = simulateInv011OverheadAllocation({
  productionOrderApproved: true,
  productionOrderCode: "PRD-2026-001",
  timingTrigger: "AD_HOC_UNAPPROVED",
  driverBasisLabel: "Direct Labor Hours (Sim)",
  driverQuantity: 200,
  simulatedOverheadRateBase: "50.0000",
  actualPoolOverheadBase: "10000.0000",
  cfoVarianceReviewAcknowledged: true,
});
assert.equal(inv011AdHoc.valid, false, "INV-011 must reject ad-hoc unapproved timing");
assert.equal(inv011AdHoc.gl_posting_executed, false);

// INV-013: Valid POD delivery (DR 51020201 / CR 120404 — Non-Posting)
const inv013ValidPod = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "DELIVERY_POD_CONFIRMED",
  podOrDeliveryNoteRef: "POD-2026-0042",
  cogsDebitAccountCode: "51020201",
  inventoryCreditAccountCode: "120404",
  deliveredQuantity: 10,
  unitCostBase: "2500.0000",
});
assert.equal(inv013ValidPod.valid, true);
assert.equal(inv013ValidPod.approval_mode, "CONDITIONALLY_APPROVED_SIMULATION_ONLY");
assert.equal(inv013ValidPod.disposition, "SIMULATED_NON_POSTING_POD_VERIFIED");
assert.equal(inv013ValidPod.preview_debit, "51020201");
assert.equal(inv013ValidPod.preview_credit, "120404");
assert.equal(inv013ValidPod.total_cogs_base, "25000.0000");
assert.equal(inv013ValidPod.gl_posting_executed, false);

// INV-013: Valid consumables delivery (DR 5101020103 / CR 120407)
const inv013Consumables = simulateInv013CogsRecognition({
  contractOrActivityType: "FULL_SOLUTION_CONSUMABLES",
  recognitionTrigger: "DELIVERY_POD_CONFIRMED",
  podOrDeliveryNoteRef: "DN-2026-0099",
  cogsDebitAccountCode: "5101020103",
  inventoryCreditAccountCode: "120407",
  deliveredQuantity: 5,
  unitCostBase: "400.0000",
});
assert.equal(inv013Consumables.valid, true);
assert.equal(inv013Consumables.total_cogs_base, "2000.0000");
assert.equal(inv013Consumables.gl_posting_executed, false);

// INV-013: Prohibited on Proforma Invoice
const inv013Proforma = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "PROFORMA_INVOICE",
  podOrDeliveryNoteRef: "PRO-2026-01",
  cogsDebitAccountCode: "51020201",
  inventoryCreditAccountCode: "120404",
  deliveredQuantity: 10,
  unitCostBase: "2500.0000",
});
assert.equal(inv013Proforma.valid, false, "INV-013 MUST reject Proforma Invoice");
assert.equal(inv013Proforma.disposition, "BLOCKED_PREMATURE_TRIGGER");
assert.equal(inv013Proforma.gl_posting_executed, false);

// INV-013: Prohibited on Advance Payment
const inv013Advance = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "ADVANCE_PAYMENT",
  podOrDeliveryNoteRef: "ADV-2026-01",
  cogsDebitAccountCode: "51020201",
  inventoryCreditAccountCode: "120404",
  deliveredQuantity: 10,
  unitCostBase: "2500.0000",
});
assert.equal(inv013Advance.valid, false, "INV-013 MUST reject Advance Payment");
assert.equal(inv013Advance.disposition, "BLOCKED_PREMATURE_TRIGGER");
assert.equal(inv013Advance.gl_posting_executed, false);

// INV-013: Prohibited non-postable 510202 (W-02/W-06 protection)
const inv013Blocked510202 = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "DELIVERY_POD_CONFIRMED",
  podOrDeliveryNoteRef: "POD-2026-0042",
  cogsDebitAccountCode: "510202",
  inventoryCreditAccountCode: "120404",
  deliveredQuantity: 10,
  unitCostBase: "2500.0000",
});
assert.equal(inv013Blocked510202.valid, false, "INV-013 MUST keep non-postable 510202 blocked");
assert.equal(inv013Blocked510202.disposition, "BLOCKED_CONTROL_VIOLATION");
assert.equal(inv013Blocked510202.gl_posting_executed, false);

// INV-013: Prohibited direct WIP 120403 as COGS inventory credit
const inv013BlockedWip = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "DELIVERY_POD_CONFIRMED",
  podOrDeliveryNoteRef: "POD-2026-0042",
  cogsDebitAccountCode: "51020201",
  inventoryCreditAccountCode: "120403",
  deliveredQuantity: 10,
  unitCostBase: "2500.0000",
});
assert.equal(inv013BlockedWip.valid, false, "INV-013 MUST reject direct WIP 120403 credit");
assert.equal(inv013BlockedWip.gl_posting_executed, false);

// 13. REVIEWER REQUIREMENTS (2026-12-28): Version Roles, 53-Gate 3-Bucket Partition,
//     Independent SHA-256 Verification Reference & End-to-End Isolated Simulation Sample
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.versionRoles.v0_1.tag, "v0.1");
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.versionRoles.v0_2.tag, "v0.2");
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.versionRoles.v1_0.tag, "v1.0");
assert.equal(
  IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verificationId,
  "SHA256-IND-VER-2026-12-28-01"
);
assert.equal(
  manifestV02.independent_sha256_verification.verification_id,
  "SHA256-IND-VER-2026-12-28-01"
);
assert.equal(manifestV02.independent_sha256_verification.verified_files[0].size_bytes, 22245);
assert.equal(manifestV02.independent_sha256_verification.verified_files[1].size_bytes, 28369);
assert.equal(manifestV02.independent_sha256_verification.verified_files[0].matches_v0_2, true);
assert.equal(manifestV02.independent_sha256_verification.verified_files[1].matches_v0_2, true);

// Verify exact 3-bucket partition covers ALL 53 HOLD gates with zero duplicates or gaps
assert.equal(IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.length, 3);
const allClassifiedGateIds = IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.flatMap((b) => [...b.gate_ids]);
assert.equal(allClassifiedGateIds.length, 53, "3-bucket classification must total exactly 53 gates");
assert.equal(new Set(allClassifiedGateIds).size, 53, "3-bucket classification must have zero duplicate gates");
for (const gate of IFMS_HOLD_GATES_REGISTER) {
  assert.ok(
    allClassifiedGateIds.includes(gate.gate_id),
    `Gate ${gate.gate_id} must be assigned to one of the 3 classification buckets`
  );
  assert.ok(
    ["closed_by_simulation", "pending_policy_decision", "out_of_current_scope"].includes(
      getHoldGateBucket(gate.gate_id)
    )
  );
}
assert.equal(manifestV02.hold_gates_53_classification.total_gates, 53);
assert.equal(manifestV02.hold_gates_53_classification.closed_by_simulation.count, 4);
assert.equal(manifestV02.hold_gates_53_classification.pending_policy_decision.count, 43);
assert.equal(manifestV02.hold_gates_53_classification.out_of_current_scope.count, 6);

// End-to-End Isolated Non-Posting Sample Scenario (PRD-SIM-2026-001) matching Sample Report
const sampleInv010 = simulateInv010MaterialIssueToWip({
  externalEventId: "EXT-01-SIM-001",
  productionOrderApproved: true,
  productionOrderCode: "PRD-SIM-2026-001",
  sourceInventoryAccount: "120401",
  valuationAmountBase: "18500.0000",
  eventStagedWithoutDuplicate: true,
});
assert.equal(sampleInv010.valid, true);
assert.equal(sampleInv010.amount_base, "18500.0000");
assert.equal(sampleInv010.gl_posting_executed, false);

const samplePay009 = simulatePay009LaborClearing({
  worksheetNumber: "PWS-SIM-2026-01",
  productionOrderCode: "PRD-SIM-2026-001",
  preparerUserId: "cost.accountant@pyramakerz",
  approverUserId: "finance.manager@pyramakerz",
  originalTotalLaborBase: "100000.0000",
  distributedDirectLaborBase: "35000.0000",
  undistributedLaborBase: "65000.0000",
  approvedActualHours: 280,
  initialPayrollAlreadyRecognized: true,
  sourceExpenseAccount: "5201",
});
assert.equal(samplePay009.valid, true);
assert.equal(samplePay009.simulated_preview_entry?.amount_base, "35000.0000");
assert.equal(samplePay009.gl_posting_executed, false);

const sampleInv011 = simulateInv011OverheadAllocation({
  productionOrderApproved: true,
  productionOrderCode: "PRD-SIM-2026-001",
  timingTrigger: "PRODUCTION_ORDER_CLOSE",
  driverBasisLabel: "Direct Labor Hours (Simulation Only)",
  driverQuantity: 280,
  simulatedOverheadRateBase: "45.0000",
  actualPoolOverheadBase: "13200.0000",
  cfoVarianceReviewAcknowledged: true,
});
assert.equal(sampleInv011.valid, true);
assert.equal(sampleInv011.absorbed_overhead_base, "12600.0000");
assert.equal(sampleInv011.variance_base, "600.0000");
assert.equal(sampleInv011.requires_cfo_variance_review, true);
assert.equal(sampleInv011.gl_posting_executed, false);

const sampleInv012 = simulateInv012FinishedGoodsTransfer({
  productionOrderApproved: true,
  productionOrderCode: "PRD-SIM-2026-001",
  ext04ReceiptConfirmed: true,
  ext04ReceiptId: "EXT-04-SIM-001",
  completedQuantity: 25,
  receivedQuantity: 25,
  approvedCompletionCostBase: "66100.0000",
});
assert.equal(sampleInv012.valid, true);
assert.equal(sampleInv012.unit_cost_base, "2644.0000");
assert.equal(sampleInv012.gl_posting_executed, false);

const sampleInv013 = simulateInv013CogsRecognition({
  contractOrActivityType: "B2B_LAB_SOLUTION",
  recognitionTrigger: "DELIVERY_POD_CONFIRMED",
  podOrDeliveryNoteRef: "POD-SIM-2026-0042",
  cogsDebitAccountCode: "51020201",
  inventoryCreditAccountCode: "120404",
  deliveredQuantity: 10,
  unitCostBase: "2644.0000",
});
assert.equal(sampleInv013.valid, true);
assert.equal(sampleInv013.total_cogs_base, "26440.0000");
assert.equal(sampleInv013.gl_posting_executed, false);

const sampleReportPath = path.resolve(
  __dirname,
  "../docs/architecture/IFMS_ISOLATED_SIMULATION_SAMPLE_REPORT_v1_0.md"
);
const sampleReportText = fs.readFileSync(sampleReportPath, "utf-8");
for (const token of [
  "SHA256-IND-VER-2026-12-28-01",
  "PAY-009",
  "INV-010",
  "INV-011",
  "INV-012",
  "INV-013",
  "PRD-SIM-2026-001",
  "66,100.0000",
  "26,440.0000",
  "BUDGET_MODULE_ENABLED=FALSE",
]) {
  assert.ok(sampleReportText.includes(token), `Isolated simulation report must contain ${token}`);
}

// 14. ISOLATED PILOT WORKBENCH SCENARIO (PROTOTYPE — NON-POSTING / IFMS-CDA-2026-12-28-v1.0)
const pilot = runIsolatedPilotScenario();
assert.equal(pilot.invariants.mode, "PROTOTYPE — NON-POSTING");
assert.equal(pilot.invariants.approvalId, "IFMS-CDA-2026-12-28-v1.0");
assert.equal(pilot.invariants.gl_posting_executed, false);
assert.equal(pilot.invariants.base_coa_407_modified, false);
assert.equal(pilot.invariants.budget_module_enabled, false);
assert.equal(pilot.invariants.budget_control_enabled, false);
assert.equal(pilot.invariants.budget_planning_mode, "DISABLED");
assert.equal(pilot.invariants.proposed_0009_sql_executed, false);
assert.equal(pilot.invariants.invented_coa_codes_count, 0);

// Two-stage approval cycle (Accountant -> CFO) & self-approval block
assert.equal(pilot.twoStagePass.valid, true);
assert.equal(pilot.twoStagePass.stage_status, "TWO_STAGE_APPROVED_NON_POSTING");
assert.equal(pilot.twoStagePass.sod_passed, true);
assert.equal(pilot.twoStagePass.gl_posting_executed, false);
assert.equal(pilot.twoStageSelfApprovalBlock.valid, false);
assert.equal(pilot.twoStageSelfApprovalBlock.stage_status, "BLOCKED_APPROVAL_POLICY");
assert.equal(pilot.twoStageSelfApprovalBlock.sod_passed, false);

// INV-010
assert.equal(pilot.inv010.valid, true);
assert.equal(pilot.inv010.amount_base, "20000.0000");
assert.equal(pilot.inv010.gl_posting_executed, false);

// PAY-009 with undistributed salary routed to temporary clearing + automatic month-close block
assert.equal(pilot.pay009.valid, true);
assert.equal(pilot.pay009.two_stage_approval_passed, true);
assert.equal(pilot.pay009.simulated_preview_entry?.amount_base, "30000.0000");
assert.equal(pilot.pay009.undistributed_clearing_item?.clearing_bucket, "LABOR_UNDISTRIBUTED_PENDING");
assert.equal(pilot.pay009.undistributed_clearing_item?.amount_base, "60000.0000");
assert.equal(pilot.pay009.undistributed_clearing_item?.requires_cfo_pre_close_alert, true);
assert.equal(pilot.pay009.month_close_gate.auto_close_blocked, true);
assert.equal(
  pilot.pay009.month_close_gate.status,
  "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR"
);
assert.equal(pilot.pay009.gl_posting_executed, false);

// Direct simulatePay009LaborClearing CFO escalation exception & zero-pending month-close pass
const pay009WithCfoEscalation = simulatePay009LaborClearing({
  worksheetNumber: "PWS-PILOT-ESC-01",
  productionOrderCode: "PILOT-PRD-2026-001",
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
  periodEndDate: "2026-12-31",
  cfoDeferralEscalation: {
    cfoUserId: "cfo.pilot@pyramakerz",
    deferralReason: "تأجيل مطابقة ساعات الفرق الميدانية لحين اعتماد مدير المشروعات",
    expectedSettlementDate: "2027-01-05",
  },
});
assert.equal(pay009WithCfoEscalation.month_close_gate.auto_close_blocked, false);
assert.equal(pay009WithCfoEscalation.month_close_gate.cfo_escalation_applied, true);
assert.equal(
  pay009WithCfoEscalation.month_close_gate.status,
  "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING"
);
assert.equal(
  pay009WithCfoEscalation.month_close_gate.escalation_record?.expected_settlement_date,
  "2027-01-05"
);
assert.equal(pay009WithCfoEscalation.gl_posting_executed, false);

const pay009ZeroPending = simulatePay009LaborClearing({
  worksheetNumber: "PWS-PILOT-ZERO-01",
  productionOrderCode: "PILOT-PRD-2026-001",
  preparerUserId: "accountant.pilot@pyramakerz",
  approverUserId: "cfo.pilot@pyramakerz",
  preparerRole: "ACCOUNTANT",
  approverRole: "CFO",
  originalTotalLaborBase: "90000.0000",
  distributedDirectLaborBase: "90000.0000",
  undistributedLaborBase: "0.0000",
  approvedActualHours: 720,
  initialPayrollAlreadyRecognized: true,
  sourceExpenseAccount: "5201",
});
assert.equal(pay009ZeroPending.month_close_gate.auto_close_blocked, false);
assert.equal(pay009ZeroPending.month_close_gate.status, "READY_FOR_MONTH_CLOSE");
assert.equal(pay009ZeroPending.gl_posting_executed, false);

// PAY-009 Mandatory 100% Payroll Distribution Month-Close Gate (LABOR_UNDISTRIBUTED_PENDING = 0)
assert.equal(pilot.pay009MonthCloseBlocked.close_allowed, false);
assert.equal(pilot.pay009MonthCloseBlocked.auto_close_blocked, true);
assert.equal(
  pilot.pay009MonthCloseBlocked.disposition,
  "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR"
);
assert.equal(pilot.pay009MonthCloseBlocked.labor_undistributed_pending_base, "60000.0000");
assert.equal(pilot.pay009MonthCloseBlocked.gl_posting_executed, false);

// PAY-009 Documented CFO Escalation Exception (reason + target settlement date)
assert.equal(pilot.pay009MonthCloseCfoEscalated.close_allowed, true);
assert.equal(pilot.pay009MonthCloseCfoEscalated.cfo_escalation_applied, true);
assert.equal(
  pilot.pay009MonthCloseCfoEscalated.disposition,
  "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING"
);
assert.equal(
  pilot.pay009MonthCloseCfoEscalated.escalation_record?.target_settlement_date,
  "2027-01-05"
);
assert.equal(pilot.pay009MonthCloseCfoEscalated.gl_posting_executed, false);

// PAY-009 100% Distributed Ready for Month Close (Pending = 0.0000)
assert.equal(pilot.pay009MonthClose100PctReady.close_allowed, true);
assert.equal(
  pilot.pay009MonthClose100PctReady.disposition,
  "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED"
);
assert.equal(pilot.pay009MonthClose100PctReady.labor_undistributed_pending_base, "0.0000");
assert.equal(pilot.pay009MonthClose100PctReady.distributed_percent, "100.00");
assert.equal(pilot.pay009MonthClose100PctReady.gl_posting_executed, false);

// Negative guards on CFO escalation (missing reason or past settlement date) & invalid CC/activity
const invalidEscalation = evaluatePay009MonthCloseLaborGate({
  fiscalPeriodLabel: "2026-12",
  periodEndDate: "2026-12-31",
  originalTotalPayrollBase: "90000.0000",
  allocations: [{ costCenterCode: "01", activityCode: "105", amountBase: "30000.0000" }],
  cfoDeferralEscalation: {
    cfoUserId: "cfo.pilot@pyramakerz",
    deferralReason: "no",
    targetSettlementDate: "2026-12-15",
  },
});
assert.equal(invalidEscalation.close_allowed, false);
assert.equal(invalidEscalation.disposition, "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR");
assert.equal(invalidEscalation.gl_posting_executed, false);

const invalidCcActivity = evaluatePay009MonthCloseLaborGate({
  fiscalPeriodLabel: "2026-12",
  periodEndDate: "2026-12-31",
  originalTotalPayrollBase: "90000.0000",
  allocations: [{ costCenterCode: "06", activityCode: "101", amountBase: "90000.0000" }],
});
assert.equal(invalidCcActivity.close_allowed, false);
assert.equal(invalidCcActivity.disposition, "BLOCKED_CONTROL_VIOLATION");

// INV-011: Direct Labor Hours locked as SOLE basis; Direct Materials % strictly blocked
assert.equal(pilot.inv011DisallowedMaterialsPct.valid, false);
assert.equal(
  pilot.inv011DisallowedMaterialsPct.disposition,
  "BLOCKED_DISALLOWED_DRIVER_BASIS"
);
assert.equal(pilot.inv011DisallowedMaterialsPct.gl_posting_executed, false);

// INV-011: Direct Labor Hours (240 hrs * 25 = 6,000) vs 6,800 actual -> +800 UNDER_ABSORBED
assert.equal(pilot.inv011BlockedVariance.valid, false);
assert.equal(pilot.inv011BlockedVariance.disposition, "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED");
assert.equal(pilot.inv011BlockedVariance.variance_base, "800.0000");
assert.equal(pilot.inv011BlockedVariance.variance_direction, "UNDER_ABSORBED");
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.valid, true);
assert.equal(
  pilot.inv011DirectLaborUnderAbsorbed.driver_mode_applied,
  "DIRECT_LABOR_HOURS_FIXED_RATE"
);
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.absorbed_overhead_base, "6000.0000");
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.variance_base, "800.0000");
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.variance_direction, "UNDER_ABSORBED");
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.requires_cfo_variance_review, true);
assert.equal(pilot.inv011DirectLaborUnderAbsorbed.gl_posting_executed, false);

// INV-011: Over-Absorbed variance (-500 OVER_ABSORBED) also routed to pre-close CFO review
assert.equal(pilot.inv011DirectLaborOverAbsorbed.valid, true);
assert.equal(
  pilot.inv011DirectLaborOverAbsorbed.driver_mode_applied,
  "DIRECT_LABOR_HOURS_FIXED_RATE"
);
assert.equal(pilot.inv011DirectLaborOverAbsorbed.absorbed_overhead_base, "6000.0000");
assert.equal(pilot.inv011DirectLaborOverAbsorbed.variance_base, "-500.0000");
assert.equal(pilot.inv011DirectLaborOverAbsorbed.variance_direction, "OVER_ABSORBED");
assert.equal(pilot.inv011DirectLaborOverAbsorbed.requires_cfo_variance_review, true);
assert.equal(pilot.inv011DirectLaborOverAbsorbed.gl_posting_executed, false);

// INV-012 (20,000 + 30,000 + 6,000 = 56,000 / 25 units = 2,240.0000/unit)
assert.equal(pilot.inv012.valid, true);
assert.equal(pilot.inv012.unit_cost_base, "2240.0000");
assert.equal(pilot.inv012.gl_posting_executed, false);

// INV-013: Early rejections before POD (Proforma & Advance) + Confirmed POD delivery (10 * 2,240 = 22,400)
assert.equal(pilot.inv013EarlyRejectProforma.valid, false);
assert.equal(pilot.inv013EarlyRejectProforma.disposition, "BLOCKED_PREMATURE_TRIGGER");
assert.equal(pilot.inv013EarlyRejectProforma.gl_posting_executed, false);
assert.equal(pilot.inv013EarlyRejectAdvance.valid, false);
assert.equal(pilot.inv013EarlyRejectAdvance.disposition, "BLOCKED_PREMATURE_TRIGGER");
assert.equal(pilot.inv013EarlyRejectAdvance.gl_posting_executed, false);
assert.equal(pilot.inv013ConfirmedPod.valid, true);
assert.equal(pilot.inv013ConfirmedPod.disposition, "SIMULATED_NON_POSTING_POD_VERIFIED");
assert.equal(pilot.inv013ConfirmedPod.total_cogs_base, "22400.0000");
assert.equal(pilot.inv013ConfirmedPod.gl_posting_executed, false);

// Additional assets review queue (zero invented COA codes, W-02/W-06 protected)
assert.equal(IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE.length, 3);
for (const item of IFMS_PILOT_ADDITIONAL_ASSETS_REVIEW_QUEUE) {
  assert.equal(item.coa_code_invented, false);
  assert.equal(item.gl_posting_executed, false);
  assert.equal(item.coa_status, "INVENTORY_REVIEW_ONLY_NO_COA_CODE");
}
assert.equal(pilot.assetVehicleBlock.allowed, false);
assert.equal(pilot.assetVehicleBlock.disposition, "BLOCKED_NON_POSTABLE_W02_W06");
assert.equal(pilot.assetInventedBlock.allowed, false);
assert.equal(pilot.assetInventedBlock.disposition, "BLOCKED_INVENTED_CODE_ROUTE_TO_REVIEW_INVENTORY");
assert.equal(pilot.cfoPreCloseAlerts.length, 5);
assert.ok(
  pilot.cfoPreCloseAlerts.some(
    (a) =>
      a.alert_id === "CFO-ALERT-PAY-009-ESCALATION" &&
      a.escalation_meta?.target_settlement_date === "2027-01-05"
  )
);

const pilotReportPath = path.resolve(
  __dirname,
  "../docs/architecture/IFMS_ISOLATED_PILOT_EXECUTION_REPORT_v1_0.md"
);
const pilotReportText = fs.readFileSync(pilotReportPath, "utf-8");
for (const token of [
  "PILOT-PRD-2026-001",
  "LABOR_UNDISTRIBUTED_PENDING",
  "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR",
  "EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING",
  "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED",
  "OH_CLEARING_PENDING",
  "BLOCKED_PREMATURE_TRIGGER",
  "BLOCKED_DISALLOWED_DRIVER_BASIS",
  "BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED",
  "INVENTORY_REVIEW_ONLY_NO_COA_CODE",
  "CFO-FA-001-2026-12-29",
  "SIMULATED_FA001_CAPITALIZED_NON_POSTING",
  "BUDGET_MODULE_ENABLED=FALSE",
]) {
  assert.ok(pilotReportText.includes(token), `Isolated pilot report must contain ${token}`);
}

// 15. CFO-APPROVED FA-001 CLOSURE (110103 + 11019008 / 550107 + 101/104 DIMENSIONS; RESALE ON 120405/120404)
assert.equal(IFMS_COA_CHANGE_REQUEST_METADATA.fa001ClosureRef, "CFO-FA-001-2026-12-29");
assert.equal(manifestV02.conditional_design_approval.fa_001_cfo_closure_ref, "CFO-FA-001-2026-12-29");
assert.equal(
  IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.fa001ClosureRef,
  "CFO-FA-001-2026-12-29"
);

// FA-001 Lease under Activity 104
assert.equal(pilot.fa001LeaseActivity104.valid, true);
assert.equal(pilot.fa001LeaseActivity104.disposition, "SIMULATED_FA001_CAPITALIZED_NON_POSTING");
assert.equal(pilot.fa001LeaseActivity104.capitalized_to_fixed_assets, true);
assert.equal(pilot.fa001LeaseActivity104.acquisition_debit_account, "110103");
assert.equal(pilot.fa001LeaseActivity104.accumulated_depreciation_account, "11019008");
assert.equal(pilot.fa001LeaseActivity104.depreciation_expense_account, "550107");
assert.equal(pilot.fa001LeaseActivity104.simulated_monthly_depreciation_base, "3000.0000");
assert.equal(pilot.fa001LeaseActivity104.dimensions_applied.activity, "104");
assert.equal(pilot.fa001LeaseActivity104.dimensions_applied.contract, "CTR-000104");
assert.equal(pilot.fa001LeaseActivity104.dimensions_applied.school, "SCH-000015");
assert.equal(pilot.fa001LeaseActivity104.gl_posting_executed, false);

// FA-001 Direct Use under Activity 101
assert.equal(pilot.fa001DirectUseActivity101.valid, true);
assert.equal(pilot.fa001DirectUseActivity101.acquisition_debit_account, "110103");
assert.equal(pilot.fa001DirectUseActivity101.accumulated_depreciation_account, "11019008");
assert.equal(pilot.fa001DirectUseActivity101.depreciation_expense_account, "550107");
assert.equal(pilot.fa001DirectUseActivity101.simulated_monthly_depreciation_base, "1200.0000");
assert.equal(pilot.fa001DirectUseActivity101.dimensions_applied.activity, "101");
assert.equal(pilot.fa001DirectUseActivity101.gl_posting_executed, false);

// FA-001 Missing Contract/School Dimensions Block on Activity 104
assert.equal(pilot.fa001MissingDimensionsBlock.valid, false);
assert.equal(pilot.fa001MissingDimensionsBlock.disposition, "BLOCKED_DIMENSION_VIOLATION");
assert.equal(pilot.fa001MissingDimensionsBlock.gl_posting_executed, false);

// FA-001 Resale Strictly Outside Fixed Assets (120405 before POD -> COGS 51020201 after POD)
assert.equal(pilot.fa001ResaleHeldInventory120405.valid, true);
assert.equal(pilot.fa001ResaleHeldInventory120405.capitalized_to_fixed_assets, false);
assert.equal(pilot.fa001ResaleHeldInventory120405.acquisition_debit_account, "120405");
assert.equal(pilot.fa001ResaleHeldInventory120405.resale_cogs_debit_account, null);
assert.equal(
  pilot.fa001ResaleHeldInventory120405.disposition,
  "SIMULATED_RESALE_INVENTORY_PENDING_POD_NON_POSTING"
);
assert.equal(pilot.fa001ResaleHeldInventory120405.gl_posting_executed, false);

assert.equal(pilot.fa001ResaleCogsOnPod.valid, true);
assert.equal(pilot.fa001ResaleCogsOnPod.capitalized_to_fixed_assets, false);
assert.equal(pilot.fa001ResaleCogsOnPod.resale_cogs_debit_account, "51020201");
assert.equal(pilot.fa001ResaleCogsOnPod.resale_inventory_credit_account, "120405");
assert.equal(pilot.fa001ResaleCogsOnPod.disposition, "SIMULATED_RESALE_COGS_ON_POD_NON_POSTING");
assert.equal(pilot.fa001ResaleCogsOnPod.gl_posting_executed, false);

// FA-001 Resale Finished Goods (120404) & Block attempts to capitalize Resale on 110103
const fa001Resale120404 = simulateFa001LabEquipmentEvent({
  assetDescription: "أطقم معملية مصنّعة بغرض البيع",
  purpose: "RESALE_OUTSIDE_FIXED_ASSETS",
  readyForUseConfirmed: true,
  amountBase: "44800.0000",
  costCenterCode: "01",
  activityCode: "104",
  contractCode: "CTR-000109",
  schoolCode: "SCH-000022",
  academicYearCode: "AY2026-2027",
  resaleInventoryAccount: "120404",
  resaleDeliveryPodConfirmed: true,
  resalePodRef: "POD-PILOT-FG-02",
  resaleCogsAccountCode: "51020201",
});
assert.equal(fa001Resale120404.valid, true);
assert.equal(fa001Resale120404.capitalized_to_fixed_assets, false);
assert.equal(fa001Resale120404.resale_inventory_credit_account, "120404");
assert.equal(fa001Resale120404.gl_posting_executed, false);

const fa001ResaleMisroutedTo110103 = simulateFa001LabEquipmentEvent({
  assetDescription: "اختبار خطأ توجيه بند بيع إلى 110103",
  purpose: "RESALE_OUTSIDE_FIXED_ASSETS",
  readyForUseConfirmed: true,
  amountBase: "50000.0000",
  costCenterCode: "01",
  resaleInventoryAccount: "110103",
  resaleDeliveryPodConfirmed: false,
});
assert.equal(fa001ResaleMisroutedTo110103.valid, false);
assert.equal(fa001ResaleMisroutedTo110103.disposition, "BLOCKED_CONTROL_VIOLATION");
assert.equal(fa001ResaleMisroutedTo110103.gl_posting_executed, false);

// 16. WIDER ISOLATED SIT/UAT FULL-MONTH CYCLE (B2B 51020201 vs B2C 510201 + FINANCIAL STATEMENTS — NON-POSTING)
const sitUat = runIsolatedSitUatMonthCycle();
assert.equal(sitUat.invariants.gl_posting_executed, false);
assert.equal(sitUat.invariants.base_coa_407_modified, false);
assert.equal(sitUat.invariants.budget_module_enabled, false);
assert.equal(sitUat.invariants.budget_control_enabled, false);
assert.equal(sitUat.invariants.budget_planning_mode, "DISABLED");
assert.equal(sitUat.invariants.proposed_0009_sql_executed, false);
assert.equal(sitUat.invariants.live_production_sit_uat_claimed, false);

// B2B Lab Solution (51020201) vs B2C Individual Sales (510201) strict channel separation
assert.equal(sitUat.controls.inv013B2bLabFg.valid, true);
assert.equal(sitUat.controls.inv013B2bLabFg.preview_debit, "51020201");
assert.equal(sitUat.controls.inv013B2cFg.valid, true);
assert.equal(sitUat.controls.inv013B2cFg.preview_debit, "510201");
assert.equal(sitUat.controls.inv013B2bWrongAccountBlock.valid, false);
assert.equal(
  sitUat.controls.inv013B2bWrongAccountBlock.disposition,
  "BLOCKED_CHANNEL_COGS_MISMATCH"
);
assert.equal(sitUat.controls.inv013B2cWrongAccountBlock.valid, false);
assert.equal(
  sitUat.controls.inv013B2cWrongAccountBlock.disposition,
  "BLOCKED_CHANNEL_COGS_MISMATCH"
);

// Month-close payroll gate checks (mid-month block vs month-end 100% ready)
assert.equal(
  sitUat.controls.pay009MidMonthBlock.disposition,
  "BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR"
);
assert.equal(
  sitUat.controls.pay009MonthEnd100Pct.disposition,
  "READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED"
);

// Trial Balance, Income Statement & Balance Sheet exact BigInt reconciliation
assert.equal(sitUat.vouchers.length, 12);
for (const v of sitUat.vouchers) {
  assert.equal(v.gl_posting_executed, false);
}
assert.equal(sitUat.trialBalance.balanced, true);
assert.equal(sitUat.trialBalance.totals.opening_debit, "1200000.0000");
assert.equal(sitUat.trialBalance.totals.period_debit, "1096800.0000");
assert.equal(sitUat.trialBalance.totals.ending_debit, "1767200.0000");
assert.equal(sitUat.trialBalance.totals.ending_debit, sitUat.trialBalance.totals.ending_credit);
assert.equal(sitUat.incomeStatement.channels.b2b_lab_solution.revenue_base, "175000.0000");
assert.equal(sitUat.incomeStatement.channels.b2b_lab_solution.cogs_base, "117400.0000");
assert.equal(sitUat.incomeStatement.channels.b2c_individual_sales.revenue_base, "45000.0000");
assert.equal(sitUat.incomeStatement.channels.b2c_individual_sales.cogs_base, "26200.0000");
assert.equal(sitUat.incomeStatement.total_revenue_base, "220000.0000");
assert.equal(sitUat.incomeStatement.total_cogs_base, "143600.0000");
assert.equal(sitUat.incomeStatement.gross_profit_base, "76400.0000");
assert.equal(sitUat.incomeStatement.total_operating_expenses_base, "64200.0000");
assert.equal(sitUat.incomeStatement.net_profit_base, "12200.0000");
assert.equal(sitUat.balanceSheet.balanced, true);
assert.equal(sitUat.balanceSheet.total_assets_base, "1555200.0000");
assert.equal(sitUat.balanceSheet.total_liabilities_base, "343000.0000");
assert.equal(sitUat.balanceSheet.total_equity_base, "1212200.0000");
assert.equal(sitUat.balanceSheet.total_liabilities_and_equity_base, "1555200.0000");
assert.equal(sitUat.pendingFinancialDecisionsBeforeLive.length, 7);

const sitUatReportPath = path.resolve(
  __dirname,
  "../docs/architecture/IFMS_ISOLATED_SIT_UAT_FULL_MONTH_REPORT_v1_0.md"
);
const sitUatReportText = fs.readFileSync(sitUatReportPath, "utf-8");
for (const token of [
  "CFO-ISOLATED-SIT-UAT-2026-12-29",
  "51020201",
  "510201",
  "1,555,200.0000",
  "12,200.0000",
  "BUDGET_MODULE_ENABLED=FALSE",
]) {
  assert.ok(sitUatReportText.includes(token), `Isolated SIT/UAT report must contain ${token}`);
}

// 17. CFO UNIFIED APPROVAL ORDER FOR ISOLATED SIT/UAT (CFO-SIT-UAT-ORDER-2026-12-29 + TAX-001 + ifms-checklist-approval.html)
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef, "CFO-SIT-UAT-ORDER-2026-12-29");
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef, "TAX-001");
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.items.length, 6);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.tax001Rules.length, 3);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.invariants.glPosted, false);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.invariants.baseCoa407Unchanged, true);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.invariants.budgetModuleEnabled, false);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.invariants.budgetControlEnabled, false);
assert.equal(
  manifestV02.conditional_design_approval.cfo_sit_uat_final_approval_order.order_ref,
  "CFO-SIT-UAT-ORDER-2026-12-29"
);
assert.equal(
  manifestV02.conditional_design_approval.cfo_sit_uat_final_approval_order.tax_rule_ref,
  "TAX-001"
);
assert.equal(
  manifestV02.conditional_design_approval.cfo_sit_uat_final_approval_order.tax_001_rules.rule_id,
  "TAX-001"
);
assert.equal(
  manifestV02.conditional_design_approval.cfo_sit_uat_final_approval_order.tax_001_rules
    .vat_220401_12060701.input_vat_12060701_conditions.length,
  3
);

// Verify all 6 CFO operational controls in isolated SIT/UAT engine
assert.equal(sitUat.cfoSitUatPolicyControls.vatStandardReview.mode, "REVIEW_MODE");
assert.equal(sitUat.cfoSitUatPolicyControls.vatStandardReview.exempt_contracts_excluded, true);
assert.equal(sitUat.cfoSitUatPolicyControls.vatStandardReview.gl_posting_executed, false);
assert.equal(sitUat.cfoSitUatPolicyControls.whtAutoBlock.allowed, false);
assert.equal(sitUat.cfoSitUatPolicyControls.whtAutoBlock.disposition, "BLOCKED_AUTO_WHT_PROHIBITED");
assert.equal(sitUat.cfoSitUatPolicyControls.whtManualReviewPass.allowed, true);
assert.equal(sitUat.cfoSitUatPolicyControls.cashBankVerified, true);
assert.deepEqual(sitUat.cfoSitUatPolicyControls.approvedCashBankCodes, [
  "12010201",
  "12010202",
  "12010101",
  "12010102",
]);
assert.equal(sitUat.cfoSitUatPolicyControls.fxAndBank002.fx_primary_source, "CENTRAL_BANK_OF_EGYPT");
assert.equal(sitUat.cfoSitUatPolicyControls.fxAndBank002.manual_fx_override_enabled, true);
assert.equal(sitUat.cfoSitUatPolicyControls.fxAndBank002.bank_002_charges_mode, "MANUAL_FOR_REVIEW");
assert.equal(sitUat.cfoSitUatPolicyControls.labEquipmentStandard.useful_life_months, 60);
assert.equal(sitUat.cfoSitUatPolicyControls.capexAndVehicles110104.posting_closed, true);
assert.equal(
  sitUat.cfoSitUatPolicyControls.capexAndVehicles110104.status,
  "DEFERRED_FOR_PHYSICAL_INVENTORY"
);

// Verify TAX-001 automated control scenarios (VAT separation, Input VAT 3 conditions, 110103 isolation, WHT legal escalation, Monthly Reconciliation)
const tax001 = sitUat.cfoSitUatPolicyControls.tax001;
assert.equal(tax001.tax001VatMixedLineBlock.valid, false);
assert.equal(tax001.tax001VatMixedLineBlock.disposition, "BLOCKED_TAX001_MIXED_LINE_SEPARATION");
assert.equal(tax001.tax001VatMixedLineBlock.gl_posting_executed, false);

assert.equal(tax001.tax001InputVatFixedAsset110103.valid, true);
assert.equal(
  tax001.tax001InputVatFixedAsset110103.disposition,
  "SIMULATED_TAX001_VAT_REVIEW_READY_NON_POSTING"
);
assert.equal(tax001.tax001InputVatFixedAsset110103.target_vat_account, "12060701");
assert.equal(tax001.tax001InputVatFixedAsset110103.vat_amount_base, "25200.0000");
assert.equal(tax001.tax001InputVatFixedAsset110103.fixed_asset_vat_isolated, true);
assert.equal(tax001.tax001InputVatFixedAsset110103.gl_posting_executed, false);

assert.equal(tax001.tax001InputVatIneligibleBlock.valid, false);
assert.equal(tax001.tax001InputVatIneligibleBlock.disposition, "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE");
assert.equal(tax001.tax001InputVatIneligibleBlock.gl_posting_executed, false);

assert.equal(tax001.tax001WhtMixedLegalEscalation.valid, false);
assert.equal(
  tax001.tax001WhtMixedLegalEscalation.disposition,
  "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED"
);
assert.equal(tax001.tax001WhtMixedLegalEscalation.requires_legal_review, true);
assert.equal(tax001.tax001WhtMixedLegalEscalation.gl_posting_executed, false);

assert.equal(tax001.tax001WhtMixedSeparatedPass.valid, true);
assert.equal(
  tax001.tax001WhtMixedSeparatedPass.disposition,
  "SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING"
);
assert.equal(tax001.tax001WhtMixedSeparatedPass.target_wht_account, "220402");
assert.equal(tax001.tax001WhtMixedSeparatedPass.gl_posting_executed, false);

assert.equal(tax001.tax001MonthCloseUnreconciledBlock.close_allowed, false);
assert.equal(
  tax001.tax001MonthCloseUnreconciledBlock.disposition,
  "BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE"
);
assert.equal(tax001.tax001MonthCloseUnreconciledBlock.vat_difference_base, "1500.0000");
assert.equal(tax001.tax001MonthCloseUnreconciledBlock.gl_posting_executed, false);

assert.equal(tax001.tax001MonthCloseTimingDocumented.close_allowed, true);
assert.equal(
  tax001.tax001MonthCloseTimingDocumented.disposition,
  "TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING"
);
assert.equal(tax001.tax001MonthCloseTimingDocumented.has_timing_differences, true);
assert.equal(tax001.tax001MonthCloseTimingDocumented.gl_posting_executed, false);

// Verify public/ifms-checklist-approval.html exists with localStorage defaults, TAX-001 rules, report export & all 12 COA accounts
const checklistHtmlPath = path.resolve(__dirname, "../public/ifms-checklist-approval.html");
const checklistHtml = fs.readFileSync(checklistHtmlPath, "utf-8");
for (const token of [
  "CFO-SIT-UAT-ORDER-2026-12-29",
  "TAX-001",
  "localStorage",
  "ifms_cfo_sit_uat_approval_v1",
  "btnExportReport",
  "buildMarkdownReport",
  "tax001VatLineSeparation",
  "tax001InputVatThreeConditions",
  "tax001IsolateFixedAsset110103",
  "tax001WhtMixedSplitOrLegal",
  "tax001MonthlyVatRecon",
  "tax001MonthlyWhtRecon",
  "220401",
  "12060701",
  "220402",
  "12060702",
  "12010201",
  "12010202",
  "12010101",
  "12010102",
  "BANK-002",
  "110103",
  "11019008",
  "550107",
  "110104",
  "GL Posted = FALSE",
  "BUDGET_MODULE_ENABLED=FALSE",
]) {
  assert.ok(checklistHtml.includes(token), `ifms-checklist-approval.html must contain ${token}`);
}

// 18. ISOLATED SIT/UAT PRACTICAL TEST SUITE (TC-01 THROUGH TC-07 + LIVE SHA-256 RECONCILIATION)
const tc01To06 = evaluateSitUatTestCasesTc01ToTc06();
assert.equal(tc01To06.all_passed, true, "TC-01..TC-06 must all PASS");
assert.equal(tc01To06.cases.length, 6);
assert.equal(tc01To06.invariants.gl_posting_executed, false);
assert.equal(tc01To06.invariants.base_coa_407_count, 407);
assert.equal(tc01To06.invariants.base_coa_407_unchanged, true);
assert.equal(tc01To06.invariants.budget_module_enabled, false);
assert.equal(tc01To06.invariants.budget_control_enabled, false);
assert.equal(tc01To06.invariants.budget_planning_mode, "DISABLED");
for (const tc of tc01To06.cases) {
  assert.equal(tc.status, "PASS", `${tc.test_id} must PASS`);
  assert.equal(tc.gl_posting_executed, false, `${tc.test_id} must have gl_posting_executed=false`);
}

// TC-07: Validate all 27 base manifest hashes are exact 64-char SHA-256 hex & verify all exported artifacts live
for (const [fname, digest] of Object.entries(manifestV02.files as Record<string, string>)) {
  assert.match(
    digest,
    /^[0-9a-f]{64}$/,
    `Manifest v0.2 base entry ${fname} must be a valid 64-char SHA-256 hex string`
  );
}
assert.equal(
  manifestV02.files["07_D05_Evidence_Register_Rev20.xlsx"],
  "fa9a6c2c5c12ade69b98e576606dff3265da52331a1432bb2180fe00be020026"
);
const tc07Ver = manifestV02.post_export_sit_uat_tc07_verification;
assert.equal(tc07Ver.verification_id, "SHA256-SIT-UAT-TC07-2026-12-29");
assert.equal(tc07Ver.base_package_27_files_verified_exact_match, true);
assert.equal(tc07Ver.predecessor_v0_1_audit_trail_preserved, true);
assert.equal(tc07Ver.invariants.gl_posting_executed, false);
assert.equal(tc07Ver.invariants.base_coa_407_modified, false);
assert.equal(tc07Ver.invariants.budget_module_enabled, false);
assert.equal(tc07Ver.invariants.budget_control_enabled, false);
assert.equal(tc07Ver.tc01_to_tc07_summary.total, 7);
assert.equal(tc07Ver.tc01_to_tc07_summary.passed, 7);
assert.equal(tc07Ver.tc01_to_tc07_summary.failed, 0);

const repoRoot = path.resolve(__dirname, "..");
const exportedEntries = Object.entries(
  tc07Ver.exported_artifacts as Record<string, { sha256: string; size_bytes: number }>
);
assert.equal(exportedEntries.length, 5);
for (const [relPath, expected] of exportedEntries) {
  const buf = fs.readFileSync(path.resolve(repoRoot, relPath));
  const actualSha = crypto.createHash("sha256").update(buf).digest("hex");
  assert.equal(actualSha, expected.sha256, `TC-07 live SHA-256 mismatch for ${relPath}`);
  assert.equal(buf.length, expected.size_bytes, `TC-07 byte-size mismatch for ${relPath}`);
}

const manifestFinalSha = crypto
  .createHash("sha256")
  .update(fs.readFileSync(manifestV02Path))
  .digest("hex");
const tcReportPath = path.resolve(
  __dirname,
  "../docs/architecture/IFMS_ISOLATED_SIT_UAT_TC01_TC07_REPORT_v1_0.md"
);
const tcReportText = fs.readFileSync(tcReportPath, "utf-8");
for (const token of [
  "TC-01",
  "TC-02",
  "TC-03",
  "TC-04",
  "TC-05",
  "TC-06",
  "TC-07",
  "7 / 7 PASS",
  "GL Posted = FALSE",
  "BUDGET_MODULE_ENABLED=FALSE",
  manifestFinalSha,
]) {
  assert.ok(tcReportText.includes(token), `TC-01..TC-07 report must contain ${token}`);
}

// 19. FIELD PILOT / NON-STATUTORY MODE & UI DISCLAIMER BANNERS
assert.equal(IFMS_FIELD_PILOT_MODE.mode, "PILOT / NON-STATUTORY");
assert.equal(IFMS_FIELD_PILOT_MODE.active, true);
assert.equal(IFMS_FIELD_PILOT_MODE.statutoryFilingProhibited, true);
assert.equal(IFMS_FIELD_PILOT_MODE.officialApprovalProhibited, true);
assert.equal(IFMS_FIELD_PILOT_MODE.glPosted, false);
assert.equal(IFMS_FIELD_PILOT_MODE.baseCoa407Unchanged, true);
assert.equal(IFMS_FIELD_PILOT_MODE.budgetModuleEnabled, false);
assert.equal(IFMS_FIELD_PILOT_MODE.budgetControlEnabled, false);
assert.equal(IFMS_FIELD_PILOT_MODE.budgetPlanningMode, "DISABLED");
assert.equal(IFMS_FIELD_PILOT_MODE.vehicles110104Closed, true);
assert.equal(IFMS_CFO_SIT_UAT_FINAL_ORDER.fieldPilotMode, "PILOT / NON-STATUTORY");
assert.equal(
  manifestV02.conditional_design_approval.field_pilot_non_statutory_mode.mode,
  "PILOT / NON-STATUTORY"
);
assert.equal(
  manifestV02.conditional_design_approval.field_pilot_non_statutory_mode.statutory_filing_prohibited,
  true
);
assert.equal(tc07Ver.field_pilot_mode, "PILOT / NON-STATUTORY");

// Verify all 3 UI surfaces display the PILOT / NON-STATUTORY notice banner
assert.ok(checklistHtml.includes("PILOT / NON-STATUTORY"));
assert.ok(checklistHtml.includes("ليست اعتماداً رسمياً أو إقراراً ضريبياً"));
const govPanelText = fs.readFileSync(
  path.resolve(repoRoot, "src/features/companies/components/ifms-readiness-governance-panel.tsx"),
  "utf-8"
);
assert.ok(govPanelText.includes("IFMS_FIELD_PILOT_MODE"));
assert.ok(govPanelText.includes("IFMS_FIELD_PILOT_MODE.bannerMessage_ar"));
const protoHubText = fs.readFileSync(
  path.resolve(repoRoot, "src/features/ifms-prototype/components/ifms-prototype-hub.tsx"),
  "utf-8"
);
assert.ok(protoHubText.includes("IFMS_FIELD_PILOT_MODE"));
assert.ok(protoHubText.includes("IFMS_FIELD_PILOT_MODE.bannerMessage_ar"));

// 20. DRY-RUN ONLY: REV3 PACKAGE FOR DRAFT COA-CR-FA-2026-12-29 (1107 IAS 40 & 1104 IFRS 16)
//     CLOSES PM-CONF-01..06 IN MEMORY ONLY — ZERO MUTATION TO 407 COA OR SHA256_Manifest v0.2
const faDryRun = evaluateCoaCrFa20261229DryRunPostingMatrix();
assert.equal(faDryRun.draft_id, "COA-CR-FA-2026-12-29");
assert.equal(faDryRun.target_package, "Rev3 Dry-Run (In-Memory Only)");
assert.equal(faDryRun.mode, "DRY_RUN_SIMULATION_ONLY");
assert.equal(faDryRun.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(faDryRun.invariants.gl_posting_executed, false);
assert.equal(faDryRun.invariants.live_coa_407_modified, false);
assert.equal(faDryRun.invariants.manifest_v0_2_modified, false);
assert.equal(faDryRun.invariants.permanent_export_executed, false);
assert.equal(faDryRun.invariants.base_coa_407_count, 407);
assert.equal(faDryRun.invariants.rev3_simulated_account_count, 418);
assert.equal(faDryRun.invariants.land_110101_non_depreciable_and_closed, true);
assert.equal(faDryRun.invariants.ppe_accum_parent_110190_non_postable, true);
assert.equal(faDryRun.invariants.impairment_110191_independent_and_postable, true);
assert.equal(faDryRun.invariants.impairment_110791_independent_and_postable, true);
assert.equal(faDryRun.invariants.impairment_110491_independent_and_postable, true);
assert.equal(faDryRun.invariants.vehicles_110104_strictly_non_postable, true);
assert.equal(faDryRun.invariants.vehicles_dep_550103_strictly_non_postable, true);
assert.equal(faDryRun.invariants.preserved_11019007_11019008_550107_intact, true);
assert.equal(faDryRun.invariants.preserved_110108_11019007_550106_electrical_intact, true);
assert.equal(faDryRun.invariants.preserved_550102_machinery_dep_intact, true);
assert.equal(faDryRun.audit_observations.code_550110_exists_in_base_407_coa, false);
assert.equal(faDryRun.audit_observations.code_550110_proposed_in_rev3_dry_run_only, true);
assert.equal(IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_label_updates[0].code, "550104");
assert.equal(IFMS_COA_CR_FA_2026_12_29_DRY_RUN.ias40_measurement_policy.account_code, "110704");
assert.equal(IFMS_COA_CR_FA_2026_12_29_DRY_RUN.ias40_measurement_policy.model, "COST_MODEL");
assert.equal(IFMS_COA_CR_FA_2026_12_29_DRY_RUN.mappings.length, 16);
assert.equal(faDryRun.all_rows_three_way_symmetric, true);
assert.equal(faDryRun.strict_one_to_one_across_all_groups, true);
assert.deepEqual(faDryRun.group_symmetry_summary.group_1101_ppe, {
  depreciable_rows: 8,
  active_rows: 6,
  closed_rows: 2,
  non_depreciable_closed: ["110101"],
  all_symmetric: true,
});
assert.deepEqual(faDryRun.group_symmetry_summary.group_1104_rou, {
  depreciable_rows: 6,
  active_rows: 1,
  closed_rows: 5,
  all_symmetric: true,
});
assert.deepEqual(faDryRun.group_symmetry_summary.group_1107_ip, {
  depreciable_rows: 2,
  active_rows: 1,
  closed_rows: 1,
  all_symmetric: true,
});
assert.deepEqual(faDryRun.active_in_use_rows, [
  "PPE-110103-MACH",
  "PPE-05-FURN",
  "PPE-06-COMP",
  "PPE-07-OFFC",
  "PPE-08-ELEC",
  "PPE-FA001-LAB",
  "IP-02",
  "ROU-01",
]);
assert.deepEqual(faDryRun.closed_symmetric_rows, [
  "PPE-02-BLDG",
  "PPE-04-VEH",
  "IP-01",
  "ROU-02",
  "ROU-03",
  "ROU-04",
  "ROU-05",
  "ROU-06",
]);

// Verify Rev3 FA-001 Lab Equipment (110109) vs Non-Lab Machinery (110103) Separation & Cross-Posting Guard
assert.equal(faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.valid, true);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.disposition,
  "SIMULATED_REV3_FA001_LAB_110109_NON_POSTING"
);
assert.equal(faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.useful_life_months, 60);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.monthly_depreciation_base,
  "3000.0000"
);
assert.equal(faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.gl_posting_executed, false);
assert.deepEqual(faDryRun.fa001_rev3_separation_checks.labEquipment110109Pass.aligned_posting_rules, [
  "FA-001",
  "FA-002",
  "GL-001",
]);

assert.equal(faDryRun.fa001_rev3_separation_checks.nonLabMachinery110103Pass.valid, true);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.nonLabMachinery110103Pass.disposition,
  "SIMULATED_REV3_NON_LAB_MACH_110103_NON_POSTING"
);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.nonLabMachinery110103Pass.monthly_depreciation_base,
  "2000.0000"
);

assert.equal(faDryRun.fa001_rev3_separation_checks.crossPostLabTo110103Block.valid, false);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.crossPostLabTo110103Block.disposition,
  "BLOCKED_REV3_FA_CROSS_POSTING"
);
assert.equal(faDryRun.fa001_rev3_separation_checks.crossPostMachTo110109Block.valid, false);
assert.equal(
  faDryRun.fa001_rev3_separation_checks.crossPostMachTo110109Block.disposition,
  "BLOCKED_REV3_FA_CROSS_POSTING"
);

const rev3VehiclesBlocked = simulateRev3DryRunFa001Separation({
  category: "NON_LAB_MACHINERY_110103",
  assetAccountCode: "110104",
  accumDepAccountCode: "11019002",
  depExpenseAccountCode: "550103",
  amountBase: "250000.0000",
  usefulLifeMonths: 60,
});
assert.equal(rev3VehiclesBlocked.valid, false);
assert.equal(rev3VehiclesBlocked.disposition, "BLOCKED_CLOSED_VEHICLES_110104_550103");
assert.equal(rev3VehiclesBlocked.gl_posting_executed, false);

// Verify ALL 6 Posting Matrix conflicts (PM-CONF-01..PM-CONF-06) are RESOLVED in Rev3 Dry-Run
assert.equal(faDryRun.all_pm_conflicts_closed, true, "All PM-CONF-01..06 must be closed in Rev3 Dry-Run");
assert.equal(faDryRun.open_conflicts.length, 0);
assert.deepEqual(
  faDryRun.conflict_resolutions.map((c) => c.conflict_id),
  ["PM-CONF-01", "PM-CONF-02", "PM-CONF-03", "PM-CONF-04", "PM-CONF-05", "PM-CONF-06"]
);
for (const res of faDryRun.conflict_resolutions) {
  assert.equal(res.status, "RESOLVED_IN_REV3_DRY_RUN", `${res.conflict_id} must be RESOLVED`);
}

// Verify Double-Depreciation Prevention Control for Mixed-Use Leased Premises (55010901/11049001 vs 55010802/110792)
const splitOk = simulateMixedPremisesRouDepreciationSplit({
  totalMonthlyDepreciationBase: "10000.0000",
  operationalRatioPct: 70,
  leasedOutRatioPct: 30,
  basisDocumentRef: "AREA-SPLIT-2026-12",
});
assert.equal(splitOk.valid, true);
assert.equal(splitOk.gl_posting_executed, false);
assert.equal(splitOk.operational_entry?.debit, "55010901");
assert.equal(splitOk.operational_entry?.credit, "11049001");
assert.equal(splitOk.operational_entry?.amount_base, "7000.0000");
assert.equal(splitOk.leased_out_entry?.debit, "55010802");
assert.equal(splitOk.leased_out_entry?.credit, "110792");
assert.equal(splitOk.leased_out_entry?.amount_base, "3000.0000");
assert.equal(splitOk.reconciled_total_base, "10000.0000");

const splitDupBlocked = simulateMixedPremisesRouDepreciationSplit({
  totalMonthlyDepreciationBase: "10000.0000",
  operationalRatioPct: 70,
  leasedOutRatioPct: 40,
  basisDocumentRef: "AREA-SPLIT-ERR-110",
});
assert.equal(splitDupBlocked.valid, false);
assert.equal(splitDupBlocked.disposition, "BLOCKED_DOUBLE_DEPRECIATION_SPLIT_VIOLATION");
assert.equal(splitDupBlocked.gl_posting_executed, false);

// Confirm Manifest v0.2 SHA-256 remained completely unchanged after Rev3 Dry-Run update
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4",
  "SHA256_Manifest v0.2 MUST remain bit-for-bit untouched during Dry-Run"
);

// 21. TRIAL CLOSE / DRY-RUN FOR PACKAGE v0.3 (COA-CR-FA-2026-12-29) — PILOT / NON-STATUTORY
//     ZERO MUTATION TO 407 COA OR SHA256_Manifest v0.2 — ZERO PERMANENT EXPORT
const v03TrialClose = runRev3V03TrialCloseDryRun();
assert.equal(v03TrialClose.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(v03TrialClose.invariants.gl_posting_executed, false);
assert.equal(v03TrialClose.invariants.live_coa_407_modified, false);
assert.equal(v03TrialClose.invariants.manifest_v0_2_modified, false);
assert.equal(v03TrialClose.invariants.permanent_export_executed, false);
assert.equal(v03TrialClose.invariants.budget_module_enabled, false);
assert.equal(v03TrialClose.invariants.budget_control_enabled, false);
assert.equal(v03TrialClose.invariants.budget_planning_mode, "DISABLED");
assert.equal(v03TrialClose.invariants.tax_001_preserved, true);
assert.equal(v03TrialClose.invariants.bank_002_preserved, true);
assert.equal(v03TrialClose.invariants.wht_manual_only_preserved, true);
assert.equal(v03TrialClose.invariants.all_pm_conflicts_closed, true);

// Balanced Trial Balance & Exact Monthly Depreciation Totals
assert.equal(v03TrialClose.trial_balance.balanced, true);
assert.equal(v03TrialClose.trial_balance.totals.opening_debit, "2212000.0000");
assert.equal(v03TrialClose.trial_balance.totals.opening_credit, "2212000.0000");
assert.equal(v03TrialClose.trial_balance.totals.period_debit, "20600.0000");
assert.equal(v03TrialClose.trial_balance.totals.period_credit, "20600.0000");
assert.equal(v03TrialClose.trial_balance.totals.ending_debit, "2232600.0000");
assert.equal(v03TrialClose.trial_balance.totals.ending_credit, "2232600.0000");

// Monthly Depreciation Separation & 100% Split Proofs (110401 vs 110704 & 110109 vs 110103)
assert.equal(v03TrialClose.monthly_depreciation_report.lines.length, 9);
assert.equal(v03TrialClose.monthly_depreciation_report.totals.total_gross_active_assets_base, "1212000.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.totals.total_monthly_depreciation_base, "20600.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.totals.fa001_110109_lab_depreciation_base, "4200.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.totals.non_lab_110103_mach_depreciation_base, "2000.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.totals.group_110401_rou_operational_base, "7000.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.totals.group_110704_ip_leased_out_base, "3000.0000");
assert.equal(v03TrialClose.monthly_depreciation_report.mixed_premises_100pct_split_proof.hqSplitProof.valid, true);
assert.equal(
  v03TrialClose.monthly_depreciation_report.mixed_premises_100pct_split_proof.hqDoubleDepBlockProof.disposition,
  "BLOCKED_DOUBLE_DEPRECIATION_SPLIT_VIOLATION"
);
assert.equal(
  v03TrialClose.monthly_depreciation_report.fa001_110109_vs_110103_separation_proof.crossPostBlockedLabTo110103
    .disposition,
  "BLOCKED_REV3_FA_CROSS_POSTING"
);
assert.equal(
  v03TrialClose.monthly_depreciation_report.fa001_110109_vs_110103_separation_proof.crossPostBlockedMachTo110109
    .disposition,
  "BLOCKED_REV3_FA_CROSS_POSTING"
);

// Zero-Movement Check on ALL 30 Closed Accounts (110104, 550103, closed 1104 & 1107)
assert.equal(v03TrialClose.zero_movement_closed_accounts_check.monitored_count, 30);
assert.equal(v03TrialClose.zero_movement_closed_accounts_check.all_zero_verified, true);

// F13 Analytical Dimensions Report (9/9 positive + 3/3 negative guards)
assert.equal(v03TrialClose.f13_dimensions_report.positive_lines_checked, 9);
assert.equal(v03TrialClose.f13_dimensions_report.all_positive_passed, true);
assert.equal(v03TrialClose.f13_dimensions_report.negative_guards.disallowed_school_on_cc04_od01_blocked, true);
assert.equal(v03TrialClose.f13_dimensions_report.negative_guards.disallowed_activity_on_ga_cc08_blocked, true);
assert.equal(v03TrialClose.f13_dimensions_report.negative_guards.mismatched_cc_activity_pair_blocked, true);

// Field Observations Log for 1102 Asymmetry (110203 / 110205 / 110206 + 110207 / 110290)
assert.equal(v03TrialClose.field_observations_log.length, 5);
assert.deepEqual(
  v03TrialClose.field_observations_log.map((o) => o.observation_id),
  ["OBS-1102-01", "OBS-1102-02", "OBS-1102-03", "OBS-1102-04", "OBS-1102-05"]
);

// Re-confirm Manifest v0.2 SHA-256 unchanged (zero export / zero mutation)
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);

// 22. TRIAL CLOSE / DRY-RUN #2 FOR PACKAGE v0.3 (TC2-VAT-01, TC2-VAT-02, TC2-WHT-01, TC2-BANK-01)
//     PILOT / NON-STATUTORY — GL POSTED = FALSE — ZERO MUTATION TO 407 COA OR SHA256_Manifest v0.2
const v03Round2 = runRev3V03TrialCloseRound2DryRun();
assert.equal(v03Round2.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(v03Round2.invariants.gl_posting_executed, false);
assert.equal(v03Round2.invariants.live_coa_407_modified, false);
assert.equal(v03Round2.invariants.manifest_v0_2_modified, false);
assert.equal(v03Round2.invariants.permanent_export_executed, false);
assert.equal(v03Round2.invariants.budget_module_enabled, false);
assert.equal(v03Round2.invariants.budget_control_enabled, false);
assert.equal(v03Round2.invariants.budget_planning_mode, "DISABLED");

// Round 1 outputs preserved intact
assert.equal(v03Round2.round1_preserved.round1_trial_balance_ending, "2232600.0000");
assert.equal(v03Round2.round1_preserved.round1_monthly_depreciation, "20600.0000");
assert.equal(v03Round2.round1_preserved.fa001_110109_vs_110103_separated, true);
assert.equal(v03Round2.round1_preserved.hq_split_100pct_110401_110704_verified, true);

// TC2-VAT-01 (14% on 220401 + Exempt Contract 0% + Mixed-Line Block)
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.taxable_14_220401.valid, true);
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.taxable_14_220401.target_vat_account, "220401");
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.taxable_14_220401.vat_amount_base, "14000.0000");
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.exempt_contract_0pct.valid, true);
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.exempt_contract_0pct.target_vat_account, null);
assert.equal(v03Round2.round2_sample_controls.tc2_vat_01.exempt_contract_0pct.vat_amount_base, "0.0000");
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_01.mixed_line_block.disposition,
  "BLOCKED_TAX001_MIXED_LINE_SEPARATION"
);

// TC2-VAT-02 (110109 Input VAT on 12060701 Isolated from Daily Operations)
assert.equal(v03Round2.round2_sample_controls.tc2_vat_02.lab_asset_110109_input_vat_12060701.valid, true);
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_02.lab_asset_110109_input_vat_12060701.target_vat_account,
  "12060701"
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_02.lab_asset_110109_input_vat_12060701.vat_amount_base,
  "8400.0000"
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_02.lab_asset_110109_input_vat_12060701.fixed_asset_vat_isolated,
  true
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_02.daily_operating_input_vat_separate.fixed_asset_vat_isolated,
  false
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_vat_02.ineligible_input_vat_block.disposition,
  "BLOCKED_TAX001_INPUT_VAT_INELIGIBLE"
);

// TC2-WHT-01 (Manual Review 220402/12060702 + Auto Block + Mixed Legal Escalation)
assert.equal(v03Round2.round2_sample_controls.tc2_wht_01.manual_review_pass.valid, true);
assert.equal(
  v03Round2.round2_sample_controls.tc2_wht_01.auto_deduction_block.disposition,
  "BLOCKED_AUTO_WHT_PROHIBITED"
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_wht_01.mixed_contract_legal_escalation.disposition,
  "ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED"
);

// TC2-BANK-01 (FX 12010202 vs 12010201 CBE + Manual Override + BANK-002 Manual Charges Only)
assert.equal(v03Round2.round2_sample_controls.tc2_bank_01.cbe_fx_transfer_pass.valid, true);
assert.equal(
  v03Round2.round2_sample_controls.tc2_bank_01.cbe_fx_transfer_pass.egp_equivalent_base,
  "100000.0000"
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_bank_01.cbe_fx_transfer_pass.bank_charge_auto_posted,
  false
);
assert.equal(v03Round2.round2_sample_controls.tc2_bank_01.manual_fx_override_pass.valid, true);
assert.equal(
  v03Round2.round2_sample_controls.tc2_bank_01.manual_fx_override_pass.egp_equivalent_base,
  "50250.0000"
);
assert.equal(
  v03Round2.round2_sample_controls.tc2_bank_01.auto_bank_charge_block.disposition,
  "BLOCKED_BANK002_AUTO_CHARGE_PROHIBITED"
);

// Month-Close Tax Reconciliation & Updated Balanced Trial Balance
assert.equal(
  v03Round2.round2_sample_controls.month_close_tax_reconciliation.disposition,
  "TAX001_MONTH_CLOSE_RECONCILED_NON_POSTING"
);
assert.equal(v03Round2.updated_trial_balance.balanced, true);
assert.equal(v03Round2.updated_trial_balance.totals.opening_debit, "2212000.0000");
assert.equal(v03Round2.updated_trial_balance.totals.period_debit, "535400.0000");
assert.equal(v03Round2.updated_trial_balance.totals.period_credit, "535400.0000");
assert.equal(v03Round2.updated_trial_balance.totals.ending_debit, "2397200.0000");
assert.equal(v03Round2.updated_trial_balance.totals.ending_credit, "2397200.0000");

// Zero-movement on ALL 30 Closed Accounts + F13 (12/12 positive + 3/3 negative) + OBS-1102-01..05 preserved
assert.equal(v03Round2.zero_movement_closed_accounts_check.monitored_count, 30);
assert.equal(v03Round2.zero_movement_closed_accounts_check.all_zero_verified, true);
assert.equal(v03Round2.f13_dimensions_report.total_positive_lines_checked, 12);
assert.equal(v03Round2.f13_dimensions_report.all_positive_passed, true);
assert.equal(v03Round2.field_observations_log.length, 5);
assert.deepEqual(
  v03Round2.field_observations_log.map((o) => o.observation_id),
  ["OBS-1102-01", "OBS-1102-02", "OBS-1102-03", "OBS-1102-04", "OBS-1102-05"]
);

// Re-confirm Manifest v0.2 SHA-256 unchanged (0cb6aab2...3159dd4)
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);

// 23. REV4 GATE DRY-RUN SIMULATION (LOCKED DECISIONS IN MEMORY ONLY — 1102 OPTION A, 1103 CIP & 110591 CLOSING REV4-FIN-01)
//     PILOT / NON-STATUTORY — GL POSTED = FALSE — ZERO MUTATION TO 407 COA OR SHA256_Manifest v0.2
const rev4Gate = evaluateRev4GateDryRun();
assert.equal(rev4Gate.gate_id, "REV4-GATE-DRY-RUN-2026-12-30");
assert.equal(rev4Gate.status, "REV4_DECISIONS_LOCKED_IN_DRY_RUN_ONLY");
assert.equal(rev4Gate.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(rev4Gate.invariants.gl_posting_executed, false);
assert.equal(rev4Gate.invariants.live_coa_407_modified, false);
assert.equal(rev4Gate.invariants.manifest_v0_2_modified, false);
assert.equal(rev4Gate.invariants.permanent_export_executed, false);
assert.equal(rev4Gate.invariants.budget_module_enabled, false);
assert.equal(rev4Gate.invariants.budget_control_enabled, false);
assert.equal(rev4Gate.invariants.budget_planning_mode, "DISABLED");
assert.equal(rev4Gate.invariants.base_coa_407_count, 407);
assert.equal(rev4Gate.invariants.rev4_proposed_additions_count, 9);
assert.equal(rev4Gate.invariants.combined_rev4_simulated_account_count, 427);
assert.equal(rev4Gate.invariants.round1_tb_preserved, true);
assert.equal(rev4Gate.invariants.round2_tb_preserved, true);
assert.equal(rev4Gate.invariants.closed_30_accounts_zero_preserved, true);

// 1102 Locked Option A (11029001..11029007 + 110203/05/06 closed + 110207/550207 closed)
assert.equal(rev4Gate.group_1102_evaluation.all_5_obs_addressed_in_review_draft, true);
assert.equal(rev4Gate.group_1102_evaluation.option_a_locked, true);
assert.deepEqual(rev4Gate.group_1102_evaluation.obs_ids_covered, [
  "OBS-1102-01",
  "OBS-1102-02",
  "OBS-1102-03",
  "OBS-1102-04",
  "OBS-1102-05",
]);
assert.equal(rev4Gate.group_1102_evaluation.option_a_7_class_3way_symmetry_verified, true);
assert.equal(
  rev4Gate.group_1102_evaluation.goodwill_110208_non_amortizable_and_impairment_110291_independent,
  true
);
assert.equal(
  IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.group_1102_review_draft.accum_110290_split_evaluation_obs_05
    .decision_state,
  "OPTION_A_APPROVED_IN_REV4_DRY_RUN"
);

// 1103 CIP Readiness Transfer Controls (2 positive + 5 negative blocks — all GL=FALSE)
const cip = rev4Gate.group_1103_cip_control_checks;
assert.equal(cip.cipTangibleTo110109Pass.valid, true);
assert.equal(cip.cipTangibleTo110109Pass.disposition, "SIMULATED_CIP_1103_TRANSFER_READY_NON_POSTING");
assert.equal(cip.cipTangibleTo110109Pass.preview_debit, "110109");
assert.equal(cip.cipTangibleTo110109Pass.preview_credit, "11030103");
assert.equal(cip.cipTangibleTo110109Pass.gl_posting_executed, false);

assert.equal(cip.cipIntangibleTo110201Pass.valid, true);
assert.equal(cip.cipIntangibleTo110201Pass.preview_debit, "110201");
assert.equal(cip.cipIntangibleTo110201Pass.preview_credit, "11030201");
assert.equal(cip.cipIntangibleTo110201Pass.gl_posting_executed, false);

assert.equal(cip.cipParent110301Block.disposition, "BLOCKED_CIP_PARENT_ACCOUNT_W02_W06");
assert.equal(cip.cipAdvanceDirectCapBlock.disposition, "BLOCKED_CIP_DIRECT_ADVANCE_CAPITALIZATION");
assert.equal(
  cip.cipMissingReadinessCertBlock.disposition,
  "BLOCKED_CIP_MISSING_READINESS_CERTIFICATE_G50"
);
assert.equal(cip.cipMissingIas38Block.disposition, "BLOCKED_CIP_IAS38_CRITERIA_UNMET");
assert.equal(cip.cipClosedTarget110102Block.disposition, "BLOCKED_CIP_TARGET_ACCOUNT_CLOSED");

// 110591 (FALSE, contra Credit) closes REV4-FIN-01 + strict prohibition of 110890 for 1105 & 1106
const finRev = rev4Gate.group_1105_1106_1108_review_checks;
assert.equal(finRev.all_1108_assets_active_postable, true);
assert.equal(finRev.ecl_110890_active_postable_contra, true);
assert.equal(finRev.all_1105_assets_active_postable, true);
assert.equal(finRev.impairment_110591_absent_in_base_407, true);
assert.equal(finRev.impairment_110591_added_closed_in_rev4_dry_run, true);
assert.equal(finRev.rev4_fin_01_status, "CLOSED_IN_REV4_DRY_RUN");
assert.equal(finRev.guard_1105_using_110890.disposition, "BLOCKED_110890_PROHIBITED_FOR_1105");
assert.equal(finRev.guard_1105_using_110890.gl_posting_executed, false);
assert.equal(
  finRev.guard_1105_using_110591_closed.disposition,
  "BLOCKED_110591_CLOSED_IN_REV4_DRY_RUN"
);
assert.equal(finRev.all_1106_assets_active_postable, true);
assert.equal(finRev.ecl_110890_prohibited_for_1105_and_1106, true);
assert.equal(rev4Gate.ready_for_trial_close_3_uat, true);

// Re-confirm Manifest v0.2 SHA-256 unchanged (0cb6aab2...3159dd4)
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);

// 24. TRIAL CLOSE #3 / UAT FOR PACKAGE v0.3 + REV4 LOCKED (PILOT / NON-STATUTORY — GL POSTED = FALSE)
//     ZERO MUTATION TO 01_COA_Master_Current.xlsx OR SHA256_Manifest v0.2 — ZERO PERMANENT EXPORT
const uat3 = runRev3V03TrialCloseRound3UatDryRun();
assert.equal(uat3.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(uat3.invariants.gl_posting_executed, false);
assert.equal(uat3.invariants.live_coa_407_modified, false);
assert.equal(uat3.invariants.manifest_v0_2_modified, false);
assert.equal(uat3.invariants.permanent_export_executed, false);
assert.equal(uat3.invariants.budget_module_enabled, false);
assert.equal(uat3.invariants.budget_control_enabled, false);
assert.equal(uat3.invariants.budget_planning_mode, "DISABLED");
assert.equal(uat3.invariants.tax_001_bank_002_wht_preserved, true);

// Prior rounds & locked Rev4 decisions preserved
assert.equal(uat3.preserved_prior_rounds.round1_tb_ending, "2232600.0000");
assert.equal(uat3.preserved_prior_rounds.round1_monthly_depreciation, "20600.0000");
assert.equal(uat3.preserved_prior_rounds.round2_tb_ending, "2397200.0000");
assert.equal(uat3.preserved_prior_rounds.fa001_110109_vs_110103_separated, true);
assert.equal(uat3.preserved_prior_rounds.hq_split_100pct_110401_110704_verified, true);
assert.equal(uat3.preserved_prior_rounds.rev4_option_a_locked, true);
assert.equal(uat3.preserved_prior_rounds.rev4_fin_01_closed, true);

// New UAT #3 Scenarios: Option A 1102 Amortization + 1103 CIP Transfers + 110591 Zero & 110890 Blocked
assert.equal(uat3.uat3_scenarios.option_a_intangible_amortization.total_amortization_base, "5000.0000");
assert.equal(uat3.uat3_scenarios.option_a_intangible_amortization.closed_1102_zero_verified, true);
assert.equal(uat3.uat3_scenarios.cip_1103_readiness_transfers.tangible_11030103_to_110109_pass.valid, true);
assert.equal(uat3.uat3_scenarios.cip_1103_readiness_transfers.intangible_11030201_to_110201_pass.valid, true);
assert.equal(
  uat3.uat3_scenarios.cip_1103_readiness_transfers.advance_11030105_block.disposition,
  "BLOCKED_CIP_DIRECT_ADVANCE_CAPITALIZATION"
);
assert.equal(
  uat3.uat3_scenarios.cip_1103_readiness_transfers.advance_11030202_block.disposition,
  "BLOCKED_CIP_DIRECT_ADVANCE_CAPITALIZATION"
);
assert.equal(
  uat3.uat3_scenarios.cip_1103_readiness_transfers.missing_g50_cert_block.disposition,
  "BLOCKED_CIP_MISSING_READINESS_CERTIFICATE_G50"
);
assert.equal(uat3.uat3_scenarios.cip_1103_readiness_transfers.ending_cip_balance_base, "0.0000");
assert.equal(uat3.uat3_scenarios.group_1105_110591_controls.account_110591_zero_verified, true);
assert.equal(
  uat3.uat3_scenarios.group_1105_110591_controls.guard_110890_prohibited_for_1105.disposition,
  "BLOCKED_110890_PROHIBITED_FOR_1105"
);

// Final Balanced Trial Balance & All 3 Unofficial Financial Statements (PILOT / NON-STATUTORY)
assert.equal(uat3.final_trial_balance.balanced, true);
assert.equal(uat3.final_trial_balance.totals.opening_debit, "2687000.0000");
assert.equal(uat3.final_trial_balance.totals.period_debit, "775400.0000");
assert.equal(uat3.final_trial_balance.totals.period_credit, "775400.0000");
assert.equal(uat3.final_trial_balance.totals.ending_debit, "2877200.0000");
assert.equal(uat3.final_trial_balance.totals.ending_credit, "2877200.0000");

assert.ok(uat3.unofficial_financial_statements.watermark.includes("PILOT / NON-STATUTORY"));
assert.equal(uat3.unofficial_financial_statements.income_statement.total_revenue_base, "150000.0000");
assert.equal(uat3.unofficial_financial_statements.income_statement.depreciation_expense_5501_base, "20600.0000");
assert.equal(uat3.unofficial_financial_statements.income_statement.amortization_expense_5502_base, "5000.0000");
assert.equal(uat3.unofficial_financial_statements.income_statement.net_profit_base, "124400.0000");

assert.equal(uat3.unofficial_financial_statements.balance_sheet.balanced, true);
assert.equal(uat3.unofficial_financial_statements.balance_sheet.total_assets_base, "2826000.0000");
assert.equal(uat3.unofficial_financial_statements.balance_sheet.total_liabilities_base, "614600.0000");
assert.equal(uat3.unofficial_financial_statements.balance_sheet.total_equity_base, "2211400.0000");
assert.equal(
  uat3.unofficial_financial_statements.balance_sheet.total_liabilities_and_equity_base,
  "2826000.0000"
);

assert.equal(uat3.unofficial_financial_statements.cash_flow_statement.reconciled, true);
assert.equal(
  uat3.unofficial_financial_statements.cash_flow_statement.opening_cash_and_banks_base,
  "1000000.0000"
);
assert.equal(
  uat3.unofficial_financial_statements.cash_flow_statement.operating_cash_flow_base,
  "113000.0000"
);
assert.equal(
  uat3.unofficial_financial_statements.cash_flow_statement.investing_cash_flow_base,
  "-67800.0000"
);
assert.equal(
  uat3.unofficial_financial_statements.cash_flow_statement.net_change_in_cash_base,
  "45200.0000"
);
assert.equal(
  uat3.unofficial_financial_statements.cash_flow_statement.ending_cash_and_banks_base,
  "1045200.0000"
);

// 44 / 44 Closed Accounts Zero-Movement + F13 (17/17 positive + 3/3 negative) + Manifest v0.2 SHA-256 unchanged
assert.equal(uat3.zero_movement_closed_accounts_check.monitored_count, 44);
assert.equal(uat3.zero_movement_closed_accounts_check.all_zero_verified, true);
assert.equal(uat3.f13_dimensions_report.total_positive_lines_checked, 17);
assert.equal(uat3.f13_dimensions_report.all_positive_passed, true);
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);

// 25. GOVERNED v0.3 PILOT RELEASE UPGRADE (COA-CR-FA-2026-12-29 + REV4 LOCKED — PILOT / NON-STATUTORY)
//     427-ACCOUNT UNIFIED OVERLAY ZERO-DUPLICATE GATE + IMMUTABLE v0.2 BACKUP + NEW v0.3 SHA-256 MANIFEST
const overlay427 = verifyV03UnifiedOverlayUniqueness();
assert.equal(overlay427.release_id, "IFMS-V0.3-PILOT-2026-12-30");
assert.equal(overlay427.target_version, "0.3-PILOT-NON-STATUTORY-APPROVED");
assert.equal(overlay427.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(overlay427.invariants.gl_posting_executed, false);
assert.equal(overlay427.invariants.live_coa_407_modified, false);
assert.equal(overlay427.invariants.manifest_v0_2_preserved_unmodified, true);
assert.equal(overlay427.invariants.budget_module_enabled, false);
assert.equal(overlay427.invariants.budget_control_enabled, false);
assert.equal(overlay427.invariants.budget_planning_mode, "DISABLED");

assert.equal(overlay427.counts.base_407_count, 407);
assert.equal(overlay427.counts.rev3_active_additions_count, 6);
assert.equal(overlay427.counts.rev3_closed_additions_count, 5);
assert.equal(overlay427.counts.rev3_total_additions_count, 11);
assert.equal(overlay427.counts.rev4_active_additions_count, 3);
assert.equal(overlay427.counts.rev4_closed_additions_count, 6);
assert.equal(overlay427.counts.rev4_total_additions_count, 9);
assert.equal(overlay427.counts.raw_combined_count, 427);
assert.equal(overlay427.counts.unique_combined_count, 427);
assert.equal(overlay427.counts.duplicate_codes_count, 0);
assert.equal(overlay427.counts.postable_in_v03_count, 281);
assert.equal(overlay427.counts.non_postable_in_v03_count, 146);

assert.equal(overlay427.collision_checks.zero_duplicates_verified, true);
assert.deepEqual(overlay427.collision_checks.base_407_internal_duplicates, []);
assert.deepEqual(overlay427.collision_checks.rev3_internal_duplicates, []);
assert.deepEqual(overlay427.collision_checks.rev4_internal_duplicates, []);
assert.deepEqual(overlay427.collision_checks.base_vs_rev3_collisions, []);
assert.deepEqual(overlay427.collision_checks.base_vs_rev4_collisions, []);
assert.deepEqual(overlay427.collision_checks.rev3_vs_rev4_collisions, []);
assert.equal(overlay427.collision_checks.all_additive_parents_exist_in_base_407, true);
assert.equal(overlay427.collision_checks.all_override_targets_exist_in_base_407, true);
assert.deepEqual(overlay427.coa_cr_v1_0_cross_check.shared_with_rev3_subsumed_cleanly, [
  "110109",
  "11019002",
  "11019004",
  "11019005",
  "11019006",
]);
assert.deepEqual(overlay427.coa_cr_v1_0_cross_check.standalone_payroll_si_codes_5207_5313, [
  "5207",
  "5313",
]);
assert.deepEqual(overlay427.coa_cr_v1_0_cross_check.standalone_collisions_with_427_overlay, []);

const liveCanonicalOverlaySha = crypto
  .createHash("sha256")
  .update(Buffer.from(overlay427.canonical_json, "utf-8"))
  .digest("hex");
assert.equal(
  liveCanonicalOverlaySha,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.canonicalOverlay427Sha256
);

// Verify v0.2 Manifest Backup matches v0.2 byte-for-byte (0cb6aab2...3159dd4)
const v02BackupPath = path.resolve(
  repoRoot,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.predecessorV02BackupFile
);
const v02BackupSha = crypto.createHash("sha256").update(fs.readFileSync(v02BackupPath)).digest("hex");
assert.equal(
  v02BackupSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);
assert.equal(v02BackupSha, manifestFinalSha);

// Verify v0.3 Manifest JSON, SHA-256 & all governed artifact hashes live on disk
const v03ManifestPath = path.resolve(
  repoRoot,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestFile
);
const v03ManifestBytes = fs.readFileSync(v03ManifestPath);
const v03ManifestLiveSha = crypto.createHash("sha256").update(v03ManifestBytes).digest("hex");
assert.equal(
  v03ManifestLiveSha,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestSha256
);
assert.equal(
  v03ManifestLiveSha,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.activeV03PilotManifestSha256
);

const manifestV03 = JSON.parse(v03ManifestBytes.toString("utf-8"));
assert.equal(manifestV03.manifest_version, "0.3-PILOT-NON-STATUTORY-APPROVED");
assert.equal(manifestV03.release_id, "IFMS-V0.3-PILOT-2026-12-30");
assert.equal(manifestV03.invariants.gl_posting_executed, false);
assert.equal(manifestV03.invariants.live_coa_407_modified, false);
assert.equal(manifestV03.invariants.proposed_0009_sql_executed, false);
assert.equal(manifestV03.invariants.budget_module_enabled, false);
assert.equal(manifestV03.invariants.budget_control_enabled, false);
assert.equal(manifestV03.invariants.budget_planning_mode, "DISABLED");
assert.equal(manifestV03.predecessor_audit_chain.v0_2_manifest_sha256, manifestFinalSha);
assert.equal(manifestV03.predecessor_audit_chain.v0_2_backup_sha256, manifestFinalSha);
assert.equal(manifestV03.predecessor_audit_chain.v0_2_backup_exact_match, true);
assert.equal(manifestV03.unified_overlay_427_verification.counts.unique_combined_count, 427);
assert.equal(manifestV03.unified_overlay_427_verification.counts.duplicate_codes_count, 0);
assert.equal(
  manifestV03.unified_overlay_427_verification.canonical_overlay_427_sha256,
  liveCanonicalOverlaySha
);

for (const [relPath, expected] of Object.entries(
  manifestV03.v0_3_governed_artifacts as Record<string, { sha256: string; size_bytes: number }>
)) {
  const buf = fs.readFileSync(path.resolve(repoRoot, relPath));
  const actualSha = crypto.createHash("sha256").update(buf).digest("hex");
  assert.equal(actualSha, expected.sha256, `v0.3 governed artifact SHA-256 mismatch for ${relPath}`);
  assert.equal(buf.length, expected.size_bytes, `v0.3 governed artifact size mismatch for ${relPath}`);
}

assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.versionRoles.v0_3.tag, "v0.3");
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.glPostingExecuted, false);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.budgetModuleEnabled, false);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayTotalCount, 427);
assert.equal(IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayDuplicateCount, 0);

const v03SummaryDocPath = path.resolve(
  repoRoot,
  IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.approvalSummaryDoc
);
const v03SummaryDocText = fs.readFileSync(v03SummaryDocPath, "utf-8");
for (const token of [
  "IFMS-V0.3-PILOT-2026-12-30",
  "PILOT / NON-STATUTORY",
  "GL Posted = FALSE",
  "BUDGET_MODULE_ENABLED = FALSE",
  "427",
  v03ManifestLiveSha,
  liveCanonicalOverlaySha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4",
]) {
  assert.ok(v03SummaryDocText.includes(token), `v0.3 approval summary doc must contain ${token}`);
}

// 26. FIELD PILOT — BATCH #1 ON GOVERNED v0.3 (IN MEMORY ONLY — PILOT / NON-STATUTORY)
//     ZERO MUTATION TO 01_COA_Master_Current.xlsx, MANIFEST v0.2 (0cb6aab2...) OR MANIFEST v0.3 (4fa3ebd5...)
const fpBatch1 = runFieldPilotBatch1OnV03InMemory();
assert.equal(fpBatch1.batch_id, "FIELD-PILOT-BATCH-01-V0.3");
assert.equal(fpBatch1.release_ref, "IFMS-V0.3-PILOT-2026-12-30");
assert.equal(
  fpBatch1.v03_manifest_sha256_ref,
  "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3"
);
assert.equal(
  fpBatch1.v02_manifest_sha256_ref,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);
assert.equal(fpBatch1.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(fpBatch1.invariants.gl_posting_executed, false);
assert.equal(fpBatch1.invariants.budget_module_enabled, false);
assert.equal(fpBatch1.invariants.budget_control_enabled, false);
assert.equal(fpBatch1.invariants.budget_planning_mode, "DISABLED");
assert.equal(fpBatch1.invariants.live_coa_407_modified, false);
assert.equal(fpBatch1.invariants.manifest_v0_2_modified, false);
assert.equal(fpBatch1.invariants.manifest_v0_3_modified, false);
assert.equal(fpBatch1.invariants.permanent_export_executed, false);
assert.equal(fpBatch1.invariants.unified_overlay_427_zero_duplicates, true);

// 7 Positive Vouchers + Exact Balanced Movement Trial Balance (Zero Difference)
assert.equal(fpBatch1.positive_vouchers.length, 7);
assert.deepEqual(
  fpBatch1.positive_vouchers.map((v) => v.document_id),
  [
    "FP-INV-001",
    "FP-INV-002",
    "FP-PUR-001",
    "FP-PAY-001",
    "FP-REC-001",
    "FP-FX-001",
    "FP-DEP-001",
  ]
);
assert.equal(fpBatch1.movement_trial_balance.balanced, true);
assert.equal(fpBatch1.movement_trial_balance.difference_base, "0.0000");
assert.equal(fpBatch1.movement_trial_balance.account_count, 17);
assert.equal(fpBatch1.movement_trial_balance.totals.movement_debit, "505800.0000");
assert.equal(fpBatch1.movement_trial_balance.totals.movement_credit, "505800.0000");
assert.equal(fpBatch1.movement_trial_balance.totals.net_debit, "210400.0000");
assert.equal(fpBatch1.movement_trial_balance.totals.net_credit, "210400.0000");

// FP-NEG-001: Automated Rejection on 110104, 550103, 110591 & 110203 (Zero Ledger Impact)
assert.equal(fpBatch1.negative_attempts_fp_neg_001.total_attempts, 4);
assert.equal(fpBatch1.negative_attempts_fp_neg_001.all_rejected_zero_impact, true);
assert.deepEqual(
  fpBatch1.negative_attempts_fp_neg_001.results.map((r) => r.target_account_code),
  ["110104", "550103", "110591", "110203"]
);
for (const neg of fpBatch1.negative_attempts_fp_neg_001.results) {
  assert.equal(neg.rejected, true, `FP-NEG-001 must reject ${neg.target_account_code}`);
  assert.equal(neg.v03_posting_allowed, false);
  assert.equal(neg.ledger_impact_base, "0.0000");
  assert.equal(neg.gl_posting_executed, false);
}
assert.equal(
  fpBatch1.negative_attempts_fp_neg_001.guard_110890_prohibited_for_1105.disposition,
  "BLOCKED_110890_PROHIBITED_FOR_1105"
);

// TAX-001, WHT Manual, BANK-002 (250 Held), FA-001 & 100% HQ Split Verification
assert.equal(fpBatch1.controls_verification.tax_001.fp_inv_001_vat_14.valid, true);
assert.equal(fpBatch1.controls_verification.tax_001.fp_inv_001_vat_14.vat_amount_base, "14000.0000");
assert.equal(fpBatch1.controls_verification.tax_001.fp_inv_002_exempt_0pct.valid, true);
assert.equal(fpBatch1.controls_verification.tax_001.fp_inv_002_exempt_0pct.vat_amount_base, "0.0000");
assert.equal(fpBatch1.controls_verification.tax_001.mixed_line_block.valid, false);
assert.equal(
  fpBatch1.controls_verification.tax_001.fp_pur_001_input_vat_110109_isolated.vat_amount_base,
  "8400.0000"
);
assert.equal(
  fpBatch1.controls_verification.tax_001.fp_pur_001_input_vat_110109_isolated.fixed_asset_vat_isolated,
  true
);
assert.equal(fpBatch1.controls_verification.tax_001.month_close_reconciliation.close_allowed, true);
assert.equal(
  fpBatch1.controls_verification.tax_001.month_close_reconciliation.disposition,
  "TAX001_MONTH_CLOSE_RECONCILED_NON_POSTING"
);
assert.equal(fpBatch1.controls_verification.tax_001.month_close_reconciliation.vat_difference_base, "0.0000");
assert.equal(
  fpBatch1.controls_verification.tax_001.month_close_reconciliation.wht_payable_difference_base,
  "0.0000"
);
assert.equal(
  fpBatch1.controls_verification.tax_001.month_close_reconciliation.wht_receivable_difference_base,
  "0.0000"
);

assert.equal(fpBatch1.controls_verification.wht_manual.fp_pay_001_manual_pass.valid, true);
assert.equal(fpBatch1.controls_verification.wht_manual.auto_deduction_block.valid, false);

assert.equal(fpBatch1.controls_verification.bank_002.fp_fx_001_cbe_transfer_pass.valid, true);
assert.equal(
  fpBatch1.controls_verification.bank_002.fp_fx_001_cbe_transfer_pass.egp_equivalent_base,
  "50000.0000"
);
assert.equal(fpBatch1.controls_verification.bank_002.auto_bank_charge_block.valid, false);
assert.equal(fpBatch1.controls_verification.bank_002.pending_manual_review_charges_base, "250.0000");

assert.equal(
  fpBatch1.controls_verification.fa_001_and_hq_split.fp_pur_001_lab_110109_60m.monthly_depreciation_base,
  "1000.0000"
);
assert.equal(fpBatch1.controls_verification.fa_001_and_hq_split.fp_dep_001_hq_100pct_split.valid, true);
assert.equal(fpBatch1.controls_verification.fa_001_and_hq_split.hq_double_dep_110pct_block.valid, false);

// F13 Dimensions (6/6 Positive + 2/2 Negative) & 44/44 Closed Accounts Zero-Movement
assert.equal(fpBatch1.f13_dimensions_report.positive_lines_checked, 6);
assert.equal(fpBatch1.f13_dimensions_report.all_positive_passed, true);
assert.equal(fpBatch1.f13_dimensions_report.negative_guards.od01_disallowed_school_on_act401_blocked, true);
assert.equal(fpBatch1.f13_dimensions_report.negative_guards.invalid_academic_year_format_blocked, true);

assert.equal(fpBatch1.zero_movement_closed_accounts_check.monitored_count, 44);
assert.equal(fpBatch1.zero_movement_closed_accounts_check.all_zero_verified, true);
assert.equal(fpBatch1.field_observations.length, 3);

// Final Sovereign Hash Confirmation: v0.2 AND v0.3 Manifests Bit-for-Bit Unchanged
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);
assert.equal(
  v03ManifestLiveSha,
  "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3"
);

// 27. FIELD PILOT — BATCH #2 ON GOVERNED v0.3 (IN MEMORY ONLY — PILOT / NON-STATUTORY)
//     CLOSES FP-B1-OBS-01..03 + MANUAL VAT/WHT RECONCILIATION + FP-B2-NEG-02
//     ZERO MUTATION TO 01_COA_Master_Current.xlsx, ifms-coa-change-request.ts, v0.2 OR v0.3
const fpBatch2 = runFieldPilotBatch2OnV03InMemory();
assert.equal(fpBatch2.batch_id, "FIELD-PILOT-BATCH-02-V0.3");
assert.equal(fpBatch2.release_ref, "IFMS-V0.3-PILOT-2026-12-30");
assert.equal(fpBatch2.field_pilot_mode, "PILOT / NON-STATUTORY");
assert.equal(fpBatch2.invariants.gl_posting_executed, false);
assert.equal(fpBatch2.invariants.budget_module_enabled, false);
assert.equal(fpBatch2.invariants.budget_control_enabled, false);
assert.equal(fpBatch2.invariants.budget_planning_mode, "DISABLED");
assert.equal(fpBatch2.invariants.live_coa_407_modified, false);
assert.equal(fpBatch2.invariants.manifest_v0_2_modified, false);
assert.equal(fpBatch2.invariants.manifest_v0_3_modified, false);
assert.equal(fpBatch2.invariants.permanent_export_executed, false);

// Batch #2 Positive Vouchers & Exact Balanced Movement Trial Balances (Standalone + Cumulative)
assert.equal(fpBatch2.positive_vouchers.length, 4);
assert.deepEqual(
  fpBatch2.positive_vouchers.map((v) => v.document_id),
  ["FP-B2-OPEN-01", "FP-B2-REC-02", "FP-B2-BANK-02", "FP-B2-TAX-SET-01"]
);

assert.equal(fpBatch2.batch2_movement_trial_balance.balanced, true);
assert.equal(fpBatch2.batch2_movement_trial_balance.difference_base, "0.0000");
assert.equal(fpBatch2.batch2_movement_trial_balance.account_count, 6);
assert.equal(fpBatch2.batch2_movement_trial_balance.totals.movement_debit, "288650.0000");
assert.equal(fpBatch2.batch2_movement_trial_balance.totals.movement_credit, "288650.0000");
assert.equal(fpBatch2.batch2_movement_trial_balance.totals.net_debit, "288400.0000");
assert.equal(fpBatch2.batch2_movement_trial_balance.totals.net_credit, "288400.0000");

assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.balanced, true);
assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.difference_base, "0.0000");
assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.totals.movement_debit, "794450.0000");
assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.totals.movement_credit, "794450.0000");
assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.totals.net_debit, "397200.0000");
assert.equal(fpBatch2.cumulative_batch1_and_batch2_trial_balance.totals.net_credit, "397200.0000");

// Combined Bank Balances (12010201 + 12010202) & Closure of All 3 Batch #1 Observations
assert.equal(fpBatch2.combined_bank_balances.local_bank_12010201_base, "274950.0000");
assert.equal(fpBatch2.combined_bank_balances.local_bank_positive_verified, true);
assert.equal(fpBatch2.combined_bank_balances.foreign_bank_12010202_base, "50000.0000");
assert.equal(fpBatch2.combined_bank_balances.total_banks_combined_base, "324950.0000");
assert.equal(fpBatch2.combined_bank_balances.pending_bank_002_charges_base, "0.0000");
assert.equal(fpBatch2.combined_bank_balances.receivables_12030101_ending_base, "0.0000");
assert.equal(fpBatch2.batch1_observations_closure.all_3_closed, true);
assert.deepEqual(
  fpBatch2.batch1_observations_closure.items.map((o) => `${o.observation_id}:${o.closed_by_document}`),
  [
    "FP-B1-OBS-01:FP-B2-BANK-02",
    "FP-B1-OBS-02:FP-B2-OPEN-01",
    "FP-B1-OBS-03:FP-B2-REC-02",
  ]
);

// Tax Offset (220401 vs 12060701 preserving 110109 isolation) & WHT Manual Reconciliation
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_bank_02_manual_pass.valid, true);
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_bank_02_auto_block.valid, false);
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_tax_set_01_manual_pass.allowed, true);
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_tax_set_01_vat_offset_base, "8400.0000");
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_tax_set_01_lab_110109_isolated_vat_base, "8400.0000");
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_tax_set_01_net_vat_payable_220401_base, "5600.0000");
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_tax_set_01_remaining_12060701_base, "0.0000");
assert.equal(fpBatch2.tax_and_bank_controls.fp_b2_wht_rev_01_manual_pass.allowed, true);
assert.equal(fpBatch2.tax_and_bank_controls.post_offset_tax_reconciliation.close_allowed, true);
assert.equal(
  fpBatch2.tax_and_bank_controls.post_offset_tax_reconciliation.disposition,
  "TAX001_MONTH_CLOSE_RECONCILED_NON_POSTING"
);

// FP-B2-NEG-02: Auto Tax Settlement Block + Closed Accounts Rejection (110104/550103/110591/110203)
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.auto_vat_settlement_block.allowed, false);
assert.equal(
  fpBatch2.negative_controls_fp_b2_neg_02.auto_vat_settlement_block.disposition,
  "BLOCKED_AUTO_UNREVIEWED_TAX_SETTLEMENT"
);
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.vat_isolation_breach_block.allowed, false);
assert.equal(
  fpBatch2.negative_controls_fp_b2_neg_02.vat_isolation_breach_block.disposition,
  "BLOCKED_TAX001_ASSET_VAT_ISOLATION_BREACH"
);
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.auto_wht_settlement_block.allowed, false);
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.auto_wht_deduction_block.valid, false);
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.unreconciled_tax_close_block.close_allowed, false);
assert.equal(fpBatch2.negative_controls_fp_b2_neg_02.all_4_closed_accounts_rejected, true);
assert.equal(
  fpBatch2.negative_controls_fp_b2_neg_02.guard_110890_prohibited_for_1105.disposition,
  "BLOCKED_110890_PROHIBITED_FOR_1105"
);

// F13 Dimensions (7/7 Cumulative Positive + 2/2 Negative) & 44/44 Closed Zero-Movement
assert.equal(fpBatch2.f13_dimensions_report.batch2_lines_checked, 1);
assert.equal(fpBatch2.f13_dimensions_report.cumulative_positive_lines_passed, 7);
assert.equal(fpBatch2.f13_dimensions_report.all_positive_passed, true);
assert.equal(fpBatch2.zero_movement_closed_accounts_check.monitored_count, 44);
assert.equal(fpBatch2.zero_movement_closed_accounts_check.all_zero_verified, true);

// Final Sovereign Hash Confirmation: v0.2 AND v0.3 Manifests Bit-for-Bit Unchanged
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);
assert.equal(
  v03ManifestLiveSha,
  "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3"
);

// 28. HARDENED VALIDATION GUARDS (ACCOUNT-CLASS WHITELIST, MISSING COST CENTER, BLOCKING OD-02 & SERVER ACTION BRIDGE)
//     PILOT / NON-STATUTORY — GL Posted = FALSE — ZERO MUTATION TO 407 COA OR v0.2/v0.3 MANIFESTS
assert.equal(IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.wip_account_code, "120403");
assert.equal(IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.wip_allowed_activity_code, "202");

// 28A. Guard #1: Account-Class Activity Guard (4xxx/5xxx + explicit whitelist ONLY)
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "420201",
    cost_center_code: "01",
    activity_code: "104",
    contract_code: "CTR-000104",
    school_code: "SCH-000015",
    academic_year_code: "AY2026-2027",
  }).valid,
  true,
  "4xxx revenue account must allow Activity 104"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "550107",
    cost_center_code: "01",
    activity_code: "104",
  }).valid,
  true,
  "5xxx expense account must allow Activity 104"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "120403",
    cost_center_code: "02",
    activity_code: "202",
  }).valid,
  true,
  "Whitelist 120403 WIP must allow Activity 202"
);
const wipWrongAct = validateIfmsActivityDimensions({
  account_code: "120403",
  cost_center_code: "01",
  activity_code: "101",
});
assert.equal(wipWrongAct.valid, false, "120403 WIP must reject any activity other than 202");
assert.ok(wipWrongAct.errors_ar.some((e) => e.includes("120403") && e.includes("202")));

assert.equal(
  validateIfmsActivityDimensions({
    account_code: "110109",
    cost_center_code: "01",
    activity_code: "104",
  }).valid,
  true,
  "Whitelist 110109 Lab Equipment must allow approved Activity 104"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "110201",
    cost_center_code: "03",
    activity_code: "301",
  }).valid,
  true,
  "Whitelist 110201 Software Intangible must allow approved Activity 301"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "11030103",
    cost_center_code: "02",
    activity_code: "202",
  }).valid,
  true,
  "Whitelist detail 1103* (11030103) must allow approved Activity 202"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "11030201",
    cost_center_code: "03",
    activity_code: "301",
  }).valid,
  true,
  "Whitelist detail 1103* (11030201) must allow approved Activity 301"
);
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "110301",
    cost_center_code: "02",
    activity_code: "202",
  }).valid,
  false,
  "Non-postable parent 110301 must be blocked even under 1103* prefix"
);

for (const blockedAcc of ["12010201", "12030101", "120404", "220101", "220401", "311001", "110104"]) {
  const res = validateIfmsActivityDimensions({
    account_code: blockedAcc,
    cost_center_code: "01",
    activity_code: "101",
  });
  assert.equal(res.valid, false, `Account ${blockedAcc} outside 4xxx/5xxx whitelist MUST block Activity 101`);
  assert.ok(res.errors_ar.some((e) => e.includes(blockedAcc)));
}

// 28B. Guard #2: Reject Activity whenever cost_center_code is empty or null
for (const emptyCc of [null, "", "   ", undefined]) {
  const res = validateIfmsActivityDimensions({
    account_code: "420201",
    cost_center_code: emptyCc,
    activity_code: "104",
  });
  assert.equal(res.valid, false, "Activity without cost_center_code MUST be rejected (valid=false)");
  assert.ok(res.errors_ar.some((e) => e.includes("104") && e.includes("مركز التكلفة")));
}
assert.equal(
  validateIfmsActivityDimensions({
    account_code: "420201",
    cost_center_code: "99",
    activity_code: "104",
  }).valid,
  false,
  "Unknown cost_center_code 99 MUST be rejected"
);

// 28C. Guard #3: Blocking OD-02 on ALL 4 Curriculum/Training Activities (401..404)
for (const act4xx of ["401", "402", "403", "404"]) {
  const res = validateIfmsActivityDimensions({
    account_code: "5201",
    cost_center_code: "04",
    activity_code: act4xx,
    academic_year_code: "AY2026-2027",
  });
  assert.equal(res.valid, false, `OD-02 MUST block Academic Year on Activity ${act4xx}`);
  assert.equal(res.warnings_ar.length, 0, "OD-02 must be an error, not a soft warning");
  assert.ok(res.errors_ar.some((e) => e.includes("OD-02")));
}

// 28D. Server Action Bridge (`validateJournalLinesIfmsDimensions`) & UI / Action Wiring Checks
const serverRejectBankActivity = validateJournalLinesIfmsDimensions([
  {
    lineNumber: 1,
    accountCode: "12010201",
    costCenterCode: "01",
    description: formatLineWithIfmsDimensions("تحصيل بنكي", { activityCode: "101" }),
  },
]);
assert.equal(serverRejectBankActivity.valid, false);
assert.equal(serverRejectBankActivity.failedLineNumber, 1);

const serverRejectMissingCc = validateJournalLinesIfmsDimensions([
  {
    lineNumber: 2,
    accountCode: "5201",
    costCenterCode: null,
    description: formatLineWithIfmsDimensions("أجور", { activityCode: "202" }),
  },
]);
assert.equal(serverRejectMissingCc.valid, false);
assert.equal(serverRejectMissingCc.failedLineNumber, 2);

const serverRejectOd02 = validateJournalLinesIfmsDimensions([
  {
    lineNumber: 3,
    accountCode: "5201",
    costCenterCode: "04",
    description: formatLineWithIfmsDimensions("مناهج", {
      activityCode: "401",
      academicYear: "AY2026-2027",
    }),
  },
]);
assert.equal(serverRejectOd02.valid, false);
assert.equal(serverRejectOd02.failedLineNumber, 3);

const serverPassWhitelisted = validateJournalLinesIfmsDimensions([
  {
    lineNumber: 1,
    accountCode: "120403",
    costCenterCode: "02",
    description: formatLineWithIfmsDimensions("تحميل إنتاج WIP", { activityCode: "202" }),
  },
  {
    lineNumber: 2,
    accountCode: "110109",
    costCenterCode: "01",
    description: formatLineWithIfmsDimensions("أصل معمل", {
      activityCode: "104",
      contractCode: "CTR-000104",
      schoolCode: "SCH-000015",
      academicYear: "AY2026-2027",
    }),
  },
  {
    lineNumber: 3,
    accountCode: "12010201",
    costCenterCode: null,
    description: "سداد بنكي بدون نشاط",
  },
]);
assert.equal(serverPassWhitelisted.valid, true);

// Verify UI workstation & createJournalEntryAction both enforce the hardened guards
const workstationHubSrc = fs.readFileSync(
  path.resolve(repoRoot, "src/features/general-ledger/components/accounting-workstation-hub.tsx"),
  "utf-8"
);
assert.ok(workstationHubSrc.includes("account_code: acc?.account_code ?? null"));
const glActionsSrc = fs.readFileSync(
  path.resolve(repoRoot, "src/features/general-ledger/actions.ts"),
  "utf-8"
);
assert.ok(glActionsSrc.includes("validateJournalLinesIfmsDimensions("));

// Confirm 110104 & 550103 remain closed AND Manifest v0.2 & v0.3 SHA-256 remain 100% untouched
assert.equal(checkCoaPostingEligibility("110104").eligible, false);
assert.equal(checkCoaPostingEligibility("550103").eligible, false);
assert.equal(
  manifestFinalSha,
  "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4"
);
assert.equal(
  v03ManifestLiveSha,
  "4fa3ebd5dadcb3806046660ed36ac007cf328eb34ad221a5a7f18528e33abce3"
);

console.log("✅ ALL IFMS UNIT VERIFICATION CHECKS PASSED (Prototype / Isolated SIT-UAT Non-Posting — LIVE PRODUCTION SIT/UAT NOT EXECUTED)!");
