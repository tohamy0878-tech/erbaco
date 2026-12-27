import assert from "node:assert/strict";
import {
  FINAL_APPROVED_COA,
  FINAL_APPROVED_COA_STATS,
} from "../src/lib/accounting/final-approved-coa";
import { classifyExpenseAccount } from "../src/lib/accounting/cost-accounting";
import {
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
} from "../src/lib/accounting/ifms-cost-dimensions";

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

// OD-02: Academic Year warning on 401–404
assert.ok(
  validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "402",
    academic_year_code: "AY2026-2027",
  }).warnings_en.length > 0,
  "OD-02 must warn against mandatory Academic Year on 402"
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

console.log("✅ ALL IFMS COA Rev2 (407) + Cost Centers (01–10) + Activities (17) + F13 Rev7 (OD-01–OD-07) TESTS PASSED!");
