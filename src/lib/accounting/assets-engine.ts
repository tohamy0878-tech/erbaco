/**
 * Exact Fixed-Point (BigInt NUMERIC(19,4)) Accounting Engine for:
 *  - IAS 16 Fixed Assets (Property, Plant & Equipment): Depreciation, Schedules,
 *    Capitalization, IAS 36 Impairment, Disposal Gain/Loss, and GL Reconciliation.
 *  - IAS 38 Intangible Assets & Goodwill: Amortization, Indefinite-Life Guardrails,
 *    Annual IAS 36 Impairment Testing, Expiry Monitoring, Disposal, and GL Reconciliation.
 *
 * ZERO floating-point arithmetic is used for any monetary calculation.
 */

import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";

export type FixedAssetCategory =
  | "land"
  | "buildings"
  | "machinery"
  | "vehicles"
  | "furniture"
  | "computers"
  | "office_equipment"
  | "other";

export type FixedAssetDepreciationMethod =
  | "straight_line"
  | "declining_balance"
  | "units_of_production"
  | "non_depreciable";

export type FixedAssetStatus =
  | "draft"
  | "active"
  | "under_maintenance"
  | "fully_depreciated"
  | "disposed"
  | "written_off";

export type IntangibleAssetCategory =
  | "software"
  | "license"
  | "patent"
  | "copyright"
  | "trademark"
  | "franchise"
  | "goodwill"
  | "other";

export type IntangibleAcquisitionMode =
  | "purchased"
  | "internally_developed"
  | "business_combination";

export type IntangibleUsefulLifeType = "finite" | "indefinite";

export type IntangibleAmortizationMethod =
  | "straight_line"
  | "usage_based"
  | "none_indefinite";

export type IntangibleAssetStatus =
  | "draft"
  | "active"
  | "fully_amortized"
  | "expired"
  | "disposed"
  | "impaired";

export interface AssetJournalLineDraft {
  account_id: string;
  description: string;
  cost_center_id?: string | null;
  project_id?: string | null;
  debit_base: string;
  credit_base: string;
}

export interface DepreciationCalculationInput {
  acquisitionCost: string;
  salvageValue: string;
  accumulatedDepreciation: string;
  accumulatedImpairment: string;
  usefulLifeMonths: number;
  method: FixedAssetDepreciationMethod;
  /** Annual declining percentage, e.g. "20.0000" for 20% per year */
  decliningRatePct?: string;
  /** Used when method === "units_of_production" */
  totalExpectedUnits?: string;
  unitsConsumedThisPeriod?: string;
  /** Optional number of elapsed months already depreciated (helps snap exact penny residual on final month) */
  monthsAlreadyDepreciated?: number;
}

export interface DepreciationChargeResult {
  chargeAmount: string;
  newAccumulatedDepreciation: string;
  newNetBookValue: string;
  remainingDepreciableAmount: string;
  isFullyDepreciated: boolean;
}

export interface AssetScheduleRow {
  periodIndex: number;
  periodLabel: string;
  openingNbv: string;
  chargeAmount: string;
  accumulatedCharge: string;
  closingNbv: string;
}

export interface ImpairmentEvaluationResult {
  carryingAmountBefore: string;
  recoverableAmount: string;
  isImpaired: boolean;
  impairmentLoss: string;
  newAccumulatedImpairment: string;
  newNetBookValue: string;
}

export interface DisposalEvaluationResult {
  originalCost: string;
  accumulatedCharge: string;
  accumulatedImpairment: string;
  carryingAmountBeforeDisposal: string;
  proceeds: string;
  gainOrLoss: string; // positive = Gain, negative = Loss, 0 = Break-even
  isGain: boolean;
  isLoss: boolean;
  journalLines: AssetJournalLineDraft[];
}

export interface AssetSubLedgerReconciliation {
  subLedgerGrossCost: string;
  subLedgerAccumulatedCharge: string;
  subLedgerAccumulatedImpairment: string;
  subLedgerNetBookValue: string;
  glGrossCost: string;
  glAccumulatedCharge: string;
  glAccumulatedImpairment: string;
  glNetBookValue: string;
  grossCostVariance: string;
  accumulatedChargeVariance: string;
  impairmentVariance: string;
  nbvVariance: string;
  isReconciled: boolean;
}

// Half-up BigInt division: round(numerator / denominator)
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error("Denominator must be strictly positive.");
  }
  if (numerator === 0n) return 0n;
  const isNeg = numerator < 0n;
  const absNum = isNeg ? -numerator : numerator;
  const quotient = (absNum + denominator / 2n) / denominator;
  return isNeg ? -quotient : quotient;
}

/**
 * Computes Net Book Value (Carrying Amount) = Cost - Accum. Dep/Amort - Accum. Impairment
 * floored at 0.0000.
 */
export function computeNetBookValue(
  acquisitionCost: string,
  accumulatedCharge: string,
  accumulatedImpairment: string
): string {
  const cost = parseDecimalToBigInt(acquisitionCost, MONEY_DECIMALS);
  const accCharge = parseDecimalToBigInt(accumulatedCharge, MONEY_DECIMALS);
  const accImp = parseDecimalToBigInt(accumulatedImpairment, MONEY_DECIMALS);
  const nbv = cost - accCharge - accImp;
  return formatBigIntToDecimal(nbv > 0n ? nbv : 0n, MONEY_DECIMALS);
}

/**
 * IAS 16 Fixed Asset Single-Period (1-Month) Depreciation Calculator.
 * Uses exact BigInt NUMERIC(19,4) arithmetic and never depreciates below salvage value.
 */
export function calculateFixedAssetMonthlyDepreciation(
  input: DepreciationCalculationInput
): DepreciationChargeResult {
  const cost = parseDecimalToBigInt(input.acquisitionCost, MONEY_DECIMALS);
  const salvage = parseDecimalToBigInt(input.salvageValue || "0", MONEY_DECIMALS);
  const accDep = parseDecimalToBigInt(
    input.accumulatedDepreciation || "0",
    MONEY_DECIMALS
  );
  const accImp = parseDecimalToBigInt(
    input.accumulatedImpairment || "0",
    MONEY_DECIMALS
  );

  if (cost <= 0n) {
    throw new Error("Acquisition cost must be strictly greater than zero.");
  }
  if (salvage < 0n || salvage > cost) {
    throw new Error("Salvage value must be between 0 and acquisition cost.");
  }

  const currentNbv = cost - accDep - accImp;
  const remainingDepreciable = currentNbv > salvage ? currentNbv - salvage : 0n;

  if (
    input.method === "non_depreciable" ||
    remainingDepreciable <= 0n
  ) {
    const safeNbv = currentNbv > 0n ? currentNbv : 0n;
    return {
      chargeAmount: "0.0000",
      newAccumulatedDepreciation: formatBigIntToDecimal(accDep, MONEY_DECIMALS),
      newNetBookValue: formatBigIntToDecimal(safeNbv, MONEY_DECIMALS),
      remainingDepreciableAmount: "0.0000",
      isFullyDepreciated:
        input.method !== "non_depreciable" && remainingDepreciable <= 0n,
    };
  }

  let rawCharge = 0n;

  if (input.method === "straight_line") {
    if (input.usefulLifeMonths <= 0) {
      throw new Error("Useful life (months) must be greater than zero for Straight-Line depreciation.");
    }
    const totalDepreciableBase = cost - salvage - accImp;
    const depreciableBase = totalDepreciableBase > 0n ? totalDepreciableBase : 0n;

    if (
      input.monthsAlreadyDepreciated !== undefined &&
      input.monthsAlreadyDepreciated >= input.usefulLifeMonths - 1
    ) {
      // Final month absorbs exact remaining residual penny so total matches Cost - Salvage exactly
      rawCharge = remainingDepreciable;
    } else {
      rawCharge = divRoundHalfUp(depreciableBase, BigInt(input.usefulLifeMonths));
    }
  } else if (input.method === "declining_balance") {
    const rateScaled = parseDecimalToBigInt(
      input.decliningRatePct || "20.0000",
      MONEY_DECIMALS
    ); // e.g. 20% -> 200000n (20.0000 * 10^4)
    if (rateScaled <= 0n) {
      throw new Error("Declining balance annual rate must be greater than zero.");
    }
    // Monthly charge = currentNbv * (ratePct / 100) / 12 = (currentNbv * rateScaled) / (100 * 10^4 * 12)
    rawCharge = divRoundHalfUp(currentNbv * rateScaled, 12_000_000n);
    if (
      input.usefulLifeMonths > 0 &&
      input.monthsAlreadyDepreciated !== undefined &&
      input.monthsAlreadyDepreciated >= input.usefulLifeMonths - 1
    ) {
      rawCharge = remainingDepreciable;
    }
  } else if (input.method === "units_of_production") {
    const totalUnits = parseDecimalToBigInt(
      input.totalExpectedUnits || "0",
      MONEY_DECIMALS
    );
    const periodUnits = parseDecimalToBigInt(
      input.unitsConsumedThisPeriod || "0",
      MONEY_DECIMALS
    );
    if (totalUnits <= 0n) {
      throw new Error("Total expected units must be greater than zero.");
    }
    if (periodUnits < 0n) {
      throw new Error("Units consumed cannot be negative.");
    }
    const depreciableBase = cost - salvage - accImp;
    const safeBase = depreciableBase > 0n ? depreciableBase : 0n;
    rawCharge = divRoundHalfUp(safeBase * periodUnits, totalUnits);
  }

  // Strictly cap at remainingDepreciable so NBV never falls below salvage value
  const finalCharge =
    rawCharge > remainingDepreciable ? remainingDepreciable : rawCharge;
  const newAccDep = accDep + finalCharge;
  const newNbv = cost - newAccDep - accImp;
  const nextRemaining = newNbv > salvage ? newNbv - salvage : 0n;

  return {
    chargeAmount: formatBigIntToDecimal(finalCharge, MONEY_DECIMALS),
    newAccumulatedDepreciation: formatBigIntToDecimal(newAccDep, MONEY_DECIMALS),
    newNetBookValue: formatBigIntToDecimal(newNbv > 0n ? newNbv : 0n, MONEY_DECIMALS),
    remainingDepreciableAmount: formatBigIntToDecimal(nextRemaining, MONEY_DECIMALS),
    isFullyDepreciated: nextRemaining === 0n,
  };
}

/**
 * IAS 38 Intangible Asset Single-Period (1-Month) Amortization Calculator.
 * Enforces IAS 38 strict rule: Goodwill & Indefinite Useful Life assets NEVER amortize.
 */
export function calculateIntangibleMonthlyAmortization(input: {
  category: IntangibleAssetCategory;
  usefulLifeType: IntangibleUsefulLifeType;
  amortizationMethod: IntangibleAmortizationMethod;
  acquisitionCost: string;
  residualValue: string;
  accumulatedAmortization: string;
  accumulatedImpairment: string;
  usefulLifeMonths: number;
  monthsAlreadyAmortized?: number;
}): DepreciationChargeResult {
  if (
    input.category === "goodwill" ||
    input.usefulLifeType === "indefinite" ||
    input.amortizationMethod === "none_indefinite"
  ) {
    const nbv = computeNetBookValue(
      input.acquisitionCost,
      input.accumulatedAmortization,
      input.accumulatedImpairment
    );
    return {
      chargeAmount: "0.0000",
      newAccumulatedDepreciation: formatBigIntToDecimal(
        parseDecimalToBigInt(input.accumulatedAmortization || "0", MONEY_DECIMALS),
        MONEY_DECIMALS
      ),
      newNetBookValue: nbv,
      remainingDepreciableAmount: "0.0000",
      isFullyDepreciated: false,
    };
  }

  return calculateFixedAssetMonthlyDepreciation({
    acquisitionCost: input.acquisitionCost,
    salvageValue: input.residualValue || "0.0000",
    accumulatedDepreciation: input.accumulatedAmortization || "0.0000",
    accumulatedImpairment: input.accumulatedImpairment || "0.0000",
    usefulLifeMonths: input.usefulLifeMonths,
    method: "straight_line",
    monthsAlreadyDepreciated: input.monthsAlreadyAmortized,
  });
}

/**
 * Generates a complete month-by-month projected Depreciation or Amortization Schedule
 * starting from `startDateIso` (YYYY-MM-DD), conserving exact pennies on the last month.
 */
export function generateAssetMonthlySchedule(params: {
  startDateIso: string;
  acquisitionCost: string;
  salvageValue: string;
  usefulLifeMonths: number;
  method: FixedAssetDepreciationMethod;
  decliningRatePct?: string;
  maxRows?: number;
}): AssetScheduleRow[] {
  if (params.method === "non_depreciable" || params.usefulLifeMonths <= 0) {
    return [];
  }

  const maxPeriods = Math.min(params.usefulLifeMonths, params.maxRows ?? 120);
  const rows: AssetScheduleRow[] = [];
  let accDep = "0.0000";
  let currentNbv = formatBigIntToDecimal(
    parseDecimalToBigInt(params.acquisitionCost, MONEY_DECIMALS),
    MONEY_DECIMALS
  );

  const [yearStr = "2026", monthStr = "01"] = params.startDateIso.split("-");
  const startYear = Number(yearStr) || 2026;
  const startMonthIndex = Math.max(0, (Number(monthStr) || 1) - 1);

  for (let i = 0; i < maxPeriods; i += 1) {
    const totalMonths = startYear * 12 + startMonthIndex + i;
    const yr = Math.floor(totalMonths / 12);
    const mo = (totalMonths % 12) + 1;
    const periodLabel = `${yr}-${String(mo).padStart(2, "0")}`;

    const step = calculateFixedAssetMonthlyDepreciation({
      acquisitionCost: params.acquisitionCost,
      salvageValue: params.salvageValue,
      accumulatedDepreciation: accDep,
      accumulatedImpairment: "0.0000",
      usefulLifeMonths: params.usefulLifeMonths,
      method: params.method === "units_of_production" ? "straight_line" : params.method,
      decliningRatePct: params.decliningRatePct,
      monthsAlreadyDepreciated: i,
    });

    rows.push({
      periodIndex: i + 1,
      periodLabel,
      openingNbv: currentNbv,
      chargeAmount: step.chargeAmount,
      accumulatedCharge: step.newAccumulatedDepreciation,
      closingNbv: step.newNetBookValue,
    });

    accDep = step.newAccumulatedDepreciation;
    currentNbv = step.newNetBookValue;
    if (step.isFullyDepreciated) break;
  }

  return rows;
}

/**
 * IAS 36 Impairment Evaluation:
 * Compares Carrying Amount (NBV) vs Recoverable Amount (higher of Fair Value Less Costs of Disposal & Value in Use).
 */
export function evaluateIas36Impairment(params: {
  acquisitionCost: string;
  accumulatedCharge: string;
  accumulatedImpairment: string;
  recoverableAmount: string;
}): ImpairmentEvaluationResult {
  const cost = parseDecimalToBigInt(params.acquisitionCost, MONEY_DECIMALS);
  const accCharge = parseDecimalToBigInt(
    params.accumulatedCharge || "0",
    MONEY_DECIMALS
  );
  const accImp = parseDecimalToBigInt(
    params.accumulatedImpairment || "0",
    MONEY_DECIMALS
  );
  const recoverable = parseDecimalToBigInt(
    params.recoverableAmount,
    MONEY_DECIMALS
  );

  if (recoverable < 0n) {
    throw new Error("Recoverable amount cannot be negative.");
  }

  const carrying = cost - accCharge - accImp;
  const safeCarrying = carrying > 0n ? carrying : 0n;
  const loss = safeCarrying > recoverable ? safeCarrying - recoverable : 0n;
  const newAccImp = accImp + loss;
  const newNbv = safeCarrying - loss;

  return {
    carryingAmountBefore: formatBigIntToDecimal(safeCarrying, MONEY_DECIMALS),
    recoverableAmount: formatBigIntToDecimal(recoverable, MONEY_DECIMALS),
    isImpaired: loss > 0n,
    impairmentLoss: formatBigIntToDecimal(loss, MONEY_DECIMALS),
    newAccumulatedImpairment: formatBigIntToDecimal(newAccImp, MONEY_DECIMALS),
    newNetBookValue: formatBigIntToDecimal(newNbv, MONEY_DECIMALS),
  };
}

/**
 * IAS 16 / IAS 38 Derecognition & Disposal Journal Line Generator.
 * Guarantees SUM(Debit) === SUM(Credit) to exact 0.0001 precision.
 */
export function evaluateAssetDisposalAndBuildJournalLines(params: {
  assetCode: string;
  assetName: string;
  originalCost: string;
  accumulatedCharge: string;
  accumulatedImpairment: string;
  proceeds: string;
  assetAccountId: string;
  accumulatedChargeAccountId?: string | null;
  accumulatedImpairmentAccountId?: string | null;
  proceedsAccountId?: string | null;
  gainAccountId?: string | null;
  lossAccountId?: string | null;
  costCenterId?: string | null;
  projectId?: string | null;
  isIntangible?: boolean;
}): DisposalEvaluationResult {
  const cost = parseDecimalToBigInt(params.originalCost, MONEY_DECIMALS);
  const accCharge = parseDecimalToBigInt(
    params.accumulatedCharge || "0",
    MONEY_DECIMALS
  );
  const accImp = parseDecimalToBigInt(
    params.accumulatedImpairment || "0",
    MONEY_DECIMALS
  );
  const proceeds = parseDecimalToBigInt(params.proceeds || "0", MONEY_DECIMALS);

  if (proceeds < 0n) {
    throw new Error("Disposal proceeds cannot be negative.");
  }

  const carrying = cost - accCharge - accImp;
  const gainOrLoss = proceeds - carrying;
  const lines: AssetJournalLineDraft[] = [];
  const labelPrefix = `${params.assetCode} - ${params.assetName}`;

  // 1. DR Proceeds Account (Cash / Bank / Receivable) if proceeds > 0
  if (proceeds > 0n) {
    if (!params.proceedsAccountId) {
      throw new Error(
        "Proceeds account (Cash / Bank / Receivable) is required when disposal proceeds > 0."
      );
    }
    lines.push({
      account_id: params.proceedsAccountId,
      description: `Disposal proceeds — ${labelPrefix}`,
      cost_center_id: params.costCenterId || null,
      project_id: params.projectId || null,
      debit_base: formatBigIntToDecimal(proceeds, MONEY_DECIMALS),
      credit_base: "0.0000",
    });
  }

  // 2. DR Accumulated Depreciation / Amortization (reverse contra asset)
  if (accCharge > 0n) {
    if (!params.accumulatedChargeAccountId) {
      throw new Error(
        "Accumulated Depreciation / Amortization account is required to reverse accumulated balance."
      );
    }
    lines.push({
      account_id: params.accumulatedChargeAccountId,
      description: `Reverse ${params.isIntangible ? "Accumulated Amortization" : "Accumulated Depreciation"} — ${labelPrefix}`,
      cost_center_id: params.costCenterId || null,
      project_id: params.projectId || null,
      debit_base: formatBigIntToDecimal(accCharge, MONEY_DECIMALS),
      credit_base: "0.0000",
    });
  }

  // 3. DR Accumulated Impairment (reverse contra impairment)
  if (accImp > 0n) {
    if (!params.accumulatedImpairmentAccountId) {
      throw new Error(
        "Accumulated Impairment account is required to reverse impairment balance."
      );
    }
    lines.push({
      account_id: params.accumulatedImpairmentAccountId,
      description: `Reverse Accumulated Impairment — ${labelPrefix}`,
      cost_center_id: params.costCenterId || null,
      project_id: params.projectId || null,
      debit_base: formatBigIntToDecimal(accImp, MONEY_DECIMALS),
      credit_base: "0.0000",
    });
  }

  // 4. Loss on Disposal (DR) if proceeds < carrying amount
  if (gainOrLoss < 0n) {
    if (!params.lossAccountId) {
      throw new Error(
        "Loss on Disposal account (e.g. 648901) is required when proceeds < Net Book Value."
      );
    }
    lines.push({
      account_id: params.lossAccountId,
      description: `Loss on asset disposal — ${labelPrefix}`,
      cost_center_id: params.costCenterId || null,
      project_id: params.projectId || null,
      debit_base: formatBigIntToDecimal(-gainOrLoss, MONEY_DECIMALS),
      credit_base: "0.0000",
    });
  }

  // 5. CR Asset Original Cost (derecognize gross carrying amount)
  lines.push({
    account_id: params.assetAccountId,
    description: `Derecognize asset cost — ${labelPrefix}`,
    cost_center_id: params.costCenterId || null,
    project_id: params.projectId || null,
    debit_base: "0.0000",
    credit_base: formatBigIntToDecimal(cost, MONEY_DECIMALS),
  });

  // 6. Gain on Disposal (CR) if proceeds > carrying amount
  if (gainOrLoss > 0n) {
    if (!params.gainAccountId) {
      throw new Error(
        "Gain on Disposal account (e.g. 428901) is required when proceeds > Net Book Value."
      );
    }
    lines.push({
      account_id: params.gainAccountId,
      description: `Gain on asset disposal — ${labelPrefix}`,
      cost_center_id: params.costCenterId || null,
      project_id: params.projectId || null,
      debit_base: "0.0000",
      credit_base: formatBigIntToDecimal(gainOrLoss, MONEY_DECIMALS),
    });
  }

  return {
    originalCost: formatBigIntToDecimal(cost, MONEY_DECIMALS),
    accumulatedCharge: formatBigIntToDecimal(accCharge, MONEY_DECIMALS),
    accumulatedImpairment: formatBigIntToDecimal(accImp, MONEY_DECIMALS),
    carryingAmountBeforeDisposal: formatBigIntToDecimal(carrying, MONEY_DECIMALS),
    proceeds: formatBigIntToDecimal(proceeds, MONEY_DECIMALS),
    gainOrLoss: formatBigIntToDecimal(gainOrLoss, MONEY_DECIMALS),
    isGain: gainOrLoss > 0n,
    isLoss: gainOrLoss < 0n,
    journalLines: lines,
  };
}

/**
 * Reconciles Fixed or Intangible Assets Sub-Ledger Totals against Live Posted GL Balances.
 */
export function reconcileAssetSubLedgerToGl(params: {
  subLedgerGrossCost: string;
  subLedgerAccumulatedCharge: string;
  subLedgerAccumulatedImpairment: string;
  glGrossCost: string;
  glAccumulatedCharge: string;
  glAccumulatedImpairment: string;
}): AssetSubLedgerReconciliation {
  const slGross = parseDecimalToBigInt(params.subLedgerGrossCost, MONEY_DECIMALS);
  const slAcc = parseDecimalToBigInt(params.subLedgerAccumulatedCharge, MONEY_DECIMALS);
  const slImp = parseDecimalToBigInt(params.subLedgerAccumulatedImpairment, MONEY_DECIMALS);
  const slNbv = slGross - slAcc - slImp;

  const glGross = parseDecimalToBigInt(params.glGrossCost, MONEY_DECIMALS);
  const glAcc = parseDecimalToBigInt(params.glAccumulatedCharge, MONEY_DECIMALS);
  const glImp = parseDecimalToBigInt(params.glAccumulatedImpairment, MONEY_DECIMALS);
  const glNbv = glGross - glAcc - glImp;

  const grossVar = slGross - glGross;
  const accVar = slAcc - glAcc;
  const impVar = slImp - glImp;
  const nbvVar = slNbv - glNbv;

  return {
    subLedgerGrossCost: formatBigIntToDecimal(slGross, MONEY_DECIMALS),
    subLedgerAccumulatedCharge: formatBigIntToDecimal(slAcc, MONEY_DECIMALS),
    subLedgerAccumulatedImpairment: formatBigIntToDecimal(slImp, MONEY_DECIMALS),
    subLedgerNetBookValue: formatBigIntToDecimal(slNbv, MONEY_DECIMALS),
    glGrossCost: formatBigIntToDecimal(glGross, MONEY_DECIMALS),
    glAccumulatedCharge: formatBigIntToDecimal(glAcc, MONEY_DECIMALS),
    glAccumulatedImpairment: formatBigIntToDecimal(glImp, MONEY_DECIMALS),
    glNetBookValue: formatBigIntToDecimal(glNbv, MONEY_DECIMALS),
    grossCostVariance: formatBigIntToDecimal(grossVar, MONEY_DECIMALS),
    accumulatedChargeVariance: formatBigIntToDecimal(accVar, MONEY_DECIMALS),
    impairmentVariance: formatBigIntToDecimal(impVar, MONEY_DECIMALS),
    nbvVariance: formatBigIntToDecimal(nbvVar, MONEY_DECIMALS),
    isReconciled:
      grossVar === 0n && accVar === 0n && impVar === 0n && nbvVar === 0n,
  };
}

/**
 * Evaluates license / patent / contract expiry urgency for Intangible Assets.
 */
export function evaluateIntangibleExpiryStatus(
  expiryDateIso: string | null | undefined,
  usefulLifeType: IntangibleUsefulLifeType,
  referenceDateIso?: string
): {
  state: "indefinite" | "no_expiry" | "expired" | "expiring_soon" | "valid";
  daysRemaining: number | null;
} {
  if (usefulLifeType === "indefinite") {
    return { state: "indefinite", daysRemaining: null };
  }
  if (!expiryDateIso) {
    return { state: "no_expiry", daysRemaining: null };
  }
  const ref = referenceDateIso ? new Date(`${referenceDateIso}T00:00:00Z`) : new Date();
  const exp = new Date(`${expiryDateIso}T00:00:00Z`);
  if (Number.isNaN(exp.getTime())) {
    return { state: "no_expiry", daysRemaining: null };
  }
  const diffDays = Math.ceil((exp.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { state: "expired", daysRemaining: diffDays };
  }
  if (diffDays <= 90) {
    return { state: "expiring_soon", daysRemaining: diffDays };
  }
  return { state: "valid", daysRemaining: diffDays };
}

/**
 * Recommended IFRS Account Code Mapping for Fixed Asset Categories (Class 1101).
 */
export const FIXED_ASSET_CATEGORY_DEFAULTS: Record<
  FixedAssetCategory,
  {
    code: string;
    label_ar: string;
    label_en: string;
    defaultLifeMonths: number;
    defaultMethod: FixedAssetDepreciationMethod;
    defaultDecliningRatePct: string;
  }
> = {
  land: {
    code: "110101",
    label_ar: "الأراضي (غير قابلة للإهلاك)",
    label_en: "Land (Non-Depreciable)",
    defaultLifeMonths: 0,
    defaultMethod: "non_depreciable",
    defaultDecliningRatePct: "0.0000",
  },
  buildings: {
    code: "110102",
    label_ar: "المباني والمنشآت والمرافق",
    label_en: "Buildings, Structures & Facilities",
    defaultLifeMonths: 300, // 25 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "5.0000",
  },
  machinery: {
    code: "110103",
    label_ar: "الآلات والمعدات",
    label_en: "Machinery & Equipment",
    defaultLifeMonths: 120, // 10 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "15.0000",
  },
  vehicles: {
    code: "110104",
    label_ar: "السيارات ووسائل النقل",
    label_en: "Vehicles & Transportation",
    defaultLifeMonths: 60, // 5 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "25.0000",
  },
  furniture: {
    code: "110105",
    label_ar: "الأثاث والتجهيزات",
    label_en: "Furniture & Fixtures",
    defaultLifeMonths: 84, // 7 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "15.0000",
  },
  computers: {
    code: "110106",
    label_ar: "أجهزة الحاسب الآلي والشبكات",
    label_en: "Computer Equipment & IT Hardware",
    defaultLifeMonths: 36, // 3 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "33.3333",
  },
  office_equipment: {
    code: "110107",
    label_ar: "المعدات والأجهزة المكتبية",
    label_en: "Office Equipment",
    defaultLifeMonths: 60, // 5 years
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "20.0000",
  },
  other: {
    code: "110189",
    label_ar: "أصول ثابتة أخرى",
    label_en: "Other Fixed Assets",
    defaultLifeMonths: 60,
    defaultMethod: "straight_line",
    defaultDecliningRatePct: "20.0000",
  },
};

/**
 * Recommended IFRS Account Code Mapping for Intangible Asset Categories (Class 1102).
 */
export const INTANGIBLE_ASSET_CATEGORY_DEFAULTS: Record<
  IntangibleAssetCategory,
  {
    code: string;
    label_ar: string;
    label_en: string;
    defaultLifeType: IntangibleUsefulLifeType;
    defaultLifeMonths: number;
    defaultMethod: IntangibleAmortizationMethod;
  }
> = {
  software: {
    code: "110201",
    label_ar: "البرامج والتطبيقات والأنظمة",
    label_en: "Software & Applications",
    defaultLifeType: "finite",
    defaultLifeMonths: 36,
    defaultMethod: "straight_line",
  },
  license: {
    code: "110202",
    label_ar: "تراخيص استخدام البرامج",
    label_en: "Software Licenses",
    defaultLifeType: "finite",
    defaultLifeMonths: 36,
    defaultMethod: "straight_line",
  },
  patent: {
    code: "110203",
    label_ar: "براءات الاختراع",
    label_en: "Patents",
    defaultLifeType: "finite",
    defaultLifeMonths: 120,
    defaultMethod: "straight_line",
  },
  copyright: {
    code: "110204",
    label_ar: "حقوق التأليف والنشر",
    label_en: "Copyrights",
    defaultLifeType: "finite",
    defaultLifeMonths: 60,
    defaultMethod: "straight_line",
  },
  trademark: {
    code: "110205",
    label_ar: "العلامات التجارية",
    label_en: "Trademarks",
    defaultLifeType: "indefinite",
    defaultLifeMonths: 0,
    defaultMethod: "none_indefinite",
  },
  franchise: {
    code: "110206",
    label_ar: "حقوق الامتياز التجاري",
    label_en: "Franchise Rights",
    defaultLifeType: "finite",
    defaultLifeMonths: 60,
    defaultMethod: "straight_line",
  },
  goodwill: {
    code: "110207",
    label_ar: "الشهرة (عمر غير محدد — اختبار اضمحلال سنوي IAS 36)",
    label_en: "Goodwill (Indefinite — Annual IAS 36 Impairment Test)",
    defaultLifeType: "indefinite",
    defaultLifeMonths: 0,
    defaultMethod: "none_indefinite",
  },
  other: {
    code: "110289",
    label_ar: "التراخيص والحقوق غير الملموسة الأخرى",
    label_en: "Other Licenses & Intangible Rights",
    defaultLifeType: "finite",
    defaultLifeMonths: 60,
    defaultMethod: "straight_line",
  },
};
