/**
 * Automated Verification Suite for Fixed Assets (IAS 16) & Intangible Assets (IAS 38 / IAS 36)
 * Verifies exact BigInt fixed-point arithmetic, penny conservation, IAS 38 Goodwill guardrails,
 * IAS 36 Impairment calculations, balanced disposal journal entries, and GL reconciliation.
 */

import assert from "node:assert/strict";
import { evaluateJournalLinesBalance } from "../src/lib/accounting/decimal";
import {
  calculateFixedAssetMonthlyDepreciation,
  calculateIntangibleMonthlyAmortization,
  evaluateAssetDisposalAndBuildJournalLines,
  evaluateIas36Impairment,
  evaluateIntangibleExpiryStatus,
  generateAssetMonthlySchedule,
  reconcileAssetSubLedgerToGl,
} from "../src/lib/accounting/assets-engine";
import { hasMembershipPermission } from "../src/features/auth/roles";

console.log("=============================================================================");
console.log(" FIXED ASSETS (IAS 16) & INTANGIBLE ASSETS (IAS 38/36) AUTOMATED TEST SUITE");
console.log("=============================================================================\n");

// Test 1: Straight-line schedule exact penny conservation (100,000 cost, 10,000 salvage over 36 months)
const slSchedule = generateAssetMonthlySchedule({
  startDateIso: "2026-01-01",
  acquisitionCost: "100000.0000",
  salvageValue: "10000.0000",
  usefulLifeMonths: 36,
  method: "straight_line",
});
assert.equal(slSchedule.length, 36);
assert.equal(slSchedule[0]?.chargeAmount, "2500.0000");
assert.equal(slSchedule[35]?.accumulatedCharge, "90000.0000");
assert.equal(slSchedule[35]?.closingNbv, "10000.0000");

// Non-evenly divisible straight-line (10,000 over 3 months -> 3333.3333 + 3333.3333 + 3333.3334 === 10000.0000)
const unevenSchedule = generateAssetMonthlySchedule({
  startDateIso: "2026-01-01",
  acquisitionCost: "10000.0000",
  salvageValue: "0.0000",
  usefulLifeMonths: 3,
  method: "straight_line",
});
assert.equal(unevenSchedule.length, 3);
assert.equal(unevenSchedule[0]?.chargeAmount, "3333.3333");
assert.equal(unevenSchedule[1]?.chargeAmount, "3333.3333");
assert.equal(unevenSchedule[2]?.chargeAmount, "3333.3334");
assert.equal(unevenSchedule[2]?.accumulatedCharge, "10000.0000");
assert.equal(unevenSchedule[2]?.closingNbv, "0.0000");
console.log("  ✓ PASS: Test 1 — Straight-Line Depreciation & exact final-month penny conservation");

// Test 2: Declining balance respects salvage floor & Land is strictly non-depreciable
const dbStep = calculateFixedAssetMonthlyDepreciation({
  acquisitionCost: "120000.0000",
  salvageValue: "20000.0000",
  accumulatedDepreciation: "99500.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 60,
  method: "declining_balance",
  decliningRatePct: "24.0000",
});
// Current NBV = 20,500; monthly declining would be 410, remaining depreciable is 500 -> charge = 410.0000, NBV = 20,090.0000
assert.equal(dbStep.chargeAmount, "410.0000");
assert.equal(dbStep.newNetBookValue, "20090.0000");
assert.equal(dbStep.isFullyDepreciated, false);

const dbFloor = calculateFixedAssetMonthlyDepreciation({
  acquisitionCost: "120000.0000",
  salvageValue: "20000.0000",
  accumulatedDepreciation: "99910.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 60,
  method: "declining_balance",
  decliningRatePct: "24.0000",
});
assert.equal(dbFloor.chargeAmount, "90.0000");
assert.equal(dbFloor.newNetBookValue, "20000.0000");
assert.equal(dbFloor.isFullyDepreciated, true);

const landCheck = calculateFixedAssetMonthlyDepreciation({
  acquisitionCost: "5000000.0000",
  salvageValue: "0.0000",
  accumulatedDepreciation: "0.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 0,
  method: "non_depreciable",
});
assert.equal(landCheck.chargeAmount, "0.0000");
assert.equal(landCheck.newNetBookValue, "5000000.0000");
console.log("  ✓ PASS: Test 2 — Declining Balance salvage floor & Non-Depreciable Land (110101)");

// Test 3: Units of Production method
const uop = calculateFixedAssetMonthlyDepreciation({
  acquisitionCost: "200000.0000",
  salvageValue: "20000.0000",
  accumulatedDepreciation: "0.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 60,
  method: "units_of_production",
  totalExpectedUnits: "10000.0000",
  unitsConsumedThisPeriod: "750.0000",
});
// Depreciable base = 180,000 * 750 / 10,000 = 13,500.0000
assert.equal(uop.chargeAmount, "13500.0000");
assert.equal(uop.newNetBookValue, "186500.0000");
console.log("  ✓ PASS: Test 3 — Units of Production depreciation calculation");

// Test 4: IAS 38 Intangible Amortization & Goodwill Indefinite-Life Guardrail
const goodwillAmort = calculateIntangibleMonthlyAmortization({
  category: "goodwill",
  usefulLifeType: "indefinite",
  amortizationMethod: "none_indefinite",
  acquisitionCost: "850000.0000",
  residualValue: "0.0000",
  accumulatedAmortization: "0.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 0,
});
assert.equal(goodwillAmort.chargeAmount, "0.0000");
assert.equal(goodwillAmort.newNetBookValue, "850000.0000");

const softwareAmort = calculateIntangibleMonthlyAmortization({
  category: "software",
  usefulLifeType: "finite",
  amortizationMethod: "straight_line",
  acquisitionCost: "72000.0000",
  residualValue: "0.0000",
  accumulatedAmortization: "0.0000",
  accumulatedImpairment: "0.0000",
  usefulLifeMonths: 36,
});
assert.equal(softwareAmort.chargeAmount, "2000.0000");
assert.equal(softwareAmort.newNetBookValue, "70000.0000");
console.log("  ✓ PASS: Test 4 — IAS 38 Goodwill zero-amortization guardrail & Software amortization");

// Test 5: IAS 36 Impairment Test (Pass & Loss scenarios)
const impPass = evaluateIas36Impairment({
  acquisitionCost: "850000.0000",
  accumulatedCharge: "0.0000",
  accumulatedImpairment: "0.0000",
  recoverableAmount: "920000.0000",
});
assert.equal(impPass.isImpaired, false);
assert.equal(impPass.impairmentLoss, "0.0000");

const impLoss = evaluateIas36Impairment({
  acquisitionCost: "850000.0000",
  accumulatedCharge: "0.0000",
  accumulatedImpairment: "50000.0000",
  recoverableAmount: "680000.0000",
});
assert.equal(impLoss.isImpaired, true);
assert.equal(impLoss.carryingAmountBefore, "800000.0000");
assert.equal(impLoss.impairmentLoss, "120000.0000");
assert.equal(impLoss.newAccumulatedImpairment, "170000.0000");
assert.equal(impLoss.newNetBookValue, "680000.0000");
console.log("  ✓ PASS: Test 5 — IAS 36 Impairment review (Pass & Impairment Loss recognition)");

// Test 6: Disposal with Capital Gain & Disposal with Capital Loss — strict DR === CR Double-Entry balance
const disposalGain = evaluateAssetDisposalAndBuildJournalLines({
  assetCode: "FA-0001",
  assetName: "Delivery Van",
  originalCost: "150000.0000",
  accumulatedCharge: "90000.0000",
  accumulatedImpairment: "10000.0000",
  proceeds: "75000.0000", // NBV = 50,000 -> Gain = +25,000
  assetAccountId: "acc-110104",
  accumulatedChargeAccountId: "acc-110190",
  accumulatedImpairmentAccountId: "acc-110191",
  proceedsAccountId: "acc-120102001",
  gainAccountId: "acc-428901",
  lossAccountId: "acc-648901",
});
assert.equal(disposalGain.isGain, true);
assert.equal(disposalGain.gainOrLoss, "25000.0000");
const gainBal = evaluateJournalLinesBalance(
  disposalGain.journalLines.map((l) => ({
    transaction_debit: l.debit_base,
    transaction_credit: l.credit_base,
    exchange_rate: "1.00000000",
  }))
);
assert.equal(gainBal.isBalanced, true);
assert.equal(gainBal.totalBaseDebit, "175000.0000");
assert.equal(gainBal.totalBaseCredit, "175000.0000");

const disposalLoss = evaluateAssetDisposalAndBuildJournalLines({
  assetCode: "IA-0002",
  assetName: "Legacy ERP License",
  originalCost: "60000.0000",
  accumulatedCharge: "25000.0000",
  accumulatedImpairment: "0.0000",
  proceeds: "15000.0000", // NBV = 35,000 -> Loss = -20,000
  assetAccountId: "acc-110202",
  accumulatedChargeAccountId: "acc-110290",
  proceedsAccountId: "acc-120102001",
  gainAccountId: "acc-428901",
  lossAccountId: "acc-648901",
  isIntangible: true,
});
assert.equal(disposalLoss.isLoss, true);
assert.equal(disposalLoss.gainOrLoss, "-20000.0000");
const lossBal = evaluateJournalLinesBalance(
  disposalLoss.journalLines.map((l) => ({
    transaction_debit: l.debit_base,
    transaction_credit: l.credit_base,
    exchange_rate: "1.00000000",
  }))
);
assert.equal(lossBal.isBalanced, true);
assert.equal(lossBal.totalBaseDebit, "60000.0000");
assert.equal(lossBal.totalBaseCredit, "60000.0000");
console.log("  ✓ PASS: Test 6 — IAS 16 & IAS 38 Disposals generate 100% balanced Gain & Loss GL journals");

// Test 7: Expiry monitoring, GL Reconciliation & RBAC permissions
const expSoon = evaluateIntangibleExpiryStatus("2026-12-20", "finite", "2026-11-25");
assert.equal(expSoon.state, "expiring_soon");
assert.equal(expSoon.daysRemaining, 25);

const rec = reconcileAssetSubLedgerToGl({
  subLedgerGrossCost: "500000.0000",
  subLedgerAccumulatedCharge: "120000.0000",
  subLedgerAccumulatedImpairment: "15000.0000",
  glGrossCost: "500000.0000",
  glAccumulatedCharge: "120000.0000",
  glAccumulatedImpairment: "15000.0000",
});
assert.equal(rec.isReconciled, true);
assert.equal(rec.subLedgerNetBookValue, "365000.0000");

assert.equal(
  hasMembershipPermission({ role: "viewer", permissions: [] }, "assets.manage"),
  false
);
assert.equal(
  hasMembershipPermission({ role: "accountant", permissions: [] }, "assets.manage"),
  true
);
assert.equal(
  hasMembershipPermission({ role: "chief_accountant", permissions: [] }, "assets.manage"),
  true
);
console.log("  ✓ PASS: Test 7 — License Expiry alerts, GL Reconciliation, and RBAC `assets.manage` verified\n");

console.log("=============================================================================");
console.log(" ALL 7 FIXED & INTANGIBLE ASSETS ACCOUNTING & RBAC TESTS PASSED (100%)!");
console.log("=============================================================================");
