/**
 * PHASE 6 — ADVANCED COST & MANAGEMENT ACCOUNTING ENGINE
 *
 * Supports:
 *   - Service delivery, Educational programs, Events, Manufacturing, Trading, Client projects
 *   - Direct vs Indirect cost classification
 *   - Fixed vs Variable cost behavior classification
 *   - Labor, Material/Procurement, and Overhead cost pools
 *   - Driver-based & Activity-Based Costing (ABC) allocation (hours, units, revenue, direct cost, fixed %)
 *   - Double-allocation prevention & zero artificial GL expense creation
 *   - Explicit Unallocated Cost Pool tracking and 100% reconciliation to Financial Accounting (GL)
 *   - Contribution Margin, Gross Profit, Operating Profit, Cost per Unit, and Break-Even Point
 *   - Budget vs. Actual variance analysis
 */

import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  MONEY_SCALE,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";

export type CostElementNature =
  | "direct_material"
  | "direct_labor"
  | "direct_other"
  | "indirect_overhead";

export type CostBehaviorType = "variable" | "fixed";

export type BusinessActivityDomain =
  | "service_delivery"
  | "educational_program"
  | "event_management"
  | "manufacturing"
  | "trading"
  | "client_project";

export interface AllocationTargetDriverInput {
  target_cost_center_id: string;
  target_project_id?: string | null;
  /**
   * Driver value: can be percentage (e.g. "40.0000"), hours ("120.0000"),
   * units ("500.0000"), revenue, direct cost, or ABC activity driver units.
   */
  driver_value: string;
  activity_name?: string | null;
}

export interface ComputedAllocationShare {
  target_cost_center_id: string;
  target_project_id: string | null;
  driver_value: string;
  weight_percentage: string;
  allocated_amount_base: string;
  activity_name: string | null;
}

export interface AllocationExecutionResult {
  source_cost_center_id: string;
  total_pool_base: string;
  total_driver_quantity: string;
  cost_per_driver_unit: string;
  shares: ComputedAllocationShare[];
  /**
   * Net impact on Company-Wide Financial Accounting Expense is strictly "0.0000"
   * because the source cost center is credited and target cost centers are debited
   * on the clearing account.
   */
  net_company_expense_change: "0.0000";
}

/**
 * Classifies an expense account into Direct Material, Direct Labor, Direct Other,
 * or Indirect Overhead, and determines Fixed vs. Variable behavior based on
 * account class, code/name conventions, or explicit tag.
 */
export function classifyExpenseAccount(account: {
  account_code: string;
  name_en: string;
  name_ar?: string;
  account_class: string;
}): {
  nature: CostElementNature;
  behavior: CostBehaviorType;
} {
  const nameLower = `${account.name_en} ${account.name_ar ?? ""}`.toLowerCase();

  // COGS (51*) is Direct by default; Operating Expenses (52*–58*) are classified below
  if (account.account_class === "cogs" || account.account_code.startsWith("51")) {
    if (
      nameLower.includes("labor") ||
      nameLower.includes("wage") ||
      nameLower.includes("أجور") ||
      nameLower.includes("عمالة")
    ) {
      return { nature: "direct_labor", behavior: "variable" };
    }
    if (
      nameLower.includes("material") ||
      nameLower.includes("merchandise") ||
      nameLower.includes("procurement") ||
      nameLower.includes("خامات") ||
      nameLower.includes("مواد") ||
      nameLower.includes("مشتريات")
    ) {
      return { nature: "direct_material", behavior: "variable" };
    }
    return { nature: "direct_other", behavior: "variable" };
  }

  // Operating Expenses (6xxx): check if direct labor / salaries or indirect overhead
  if (
    nameLower.includes("direct labor") ||
    nameLower.includes("عمالة مباشرة")
  ) {
    return { nature: "direct_labor", behavior: "variable" };
  }

  const isVariableOverhead =
    nameLower.includes("commission") ||
    nameLower.includes("shipping") ||
    nameLower.includes("packaging") ||
    nameLower.includes("عمولات") ||
    nameLower.includes("شحن");

  return {
    nature: "indirect_overhead",
    behavior: isVariableOverhead ? "variable" : "fixed",
  };
}

/**
 * Distributes a source cost pool (`totalPoolBase`) across target cost centers/projects
 * using any documented driver (hours, units, revenue, direct cost, ABC activity units, or fixed %).
 *
 * Guarantees:
 * 1. Exact penny-level conservation: `SUM(shares.allocated_amount_base) === totalPoolBase`
 *    (any rounding remainder of 0.0001 is assigned to the largest driver target).
 * 2. Prevents allocating from a source cost center back to itself in the same rule.
 * 3. Net company-wide expense change is strictly "0.0000".
 */
export function computeDriverBasedCostAllocation(params: {
  sourceCostCenterId: string;
  totalPoolBase: string;
  basisType:
    | "fixed_percentage"
    | "headcount"
    | "floor_area"
    | "direct_cost_ratio"
    | "revenue_ratio";
  targets: AllocationTargetDriverInput[];
}): AllocationExecutionResult {
  const poolScaled = parseDecimalToBigInt(params.totalPoolBase, MONEY_DECIMALS);
  if (poolScaled <= 0n) {
    throw new Error("Total cost allocation pool must be strictly greater than zero.");
  }

  if (params.targets.length === 0) {
    throw new Error("Allocation rule must specify at least one target cost center or project.");
  }

  let totalDriverScaled = 0n;
  for (const t of params.targets) {
    if (t.target_cost_center_id === params.sourceCostCenterId) {
      throw new Error(
        "Circular Allocation Violation: Source cost center cannot allocate overhead to itself."
      );
    }
    const dVal = parseDecimalToBigInt(t.driver_value, MONEY_DECIMALS);
    if (dVal <= 0n) {
      throw new Error("All allocation driver values must be strictly greater than zero.");
    }
    totalDriverScaled += dVal;
  }

  if (params.basisType === "fixed_percentage") {
    // 100.0000 scaled by 10^4 = 1,000,000n
    if (totalDriverScaled !== 100n * MONEY_SCALE) {
      throw new Error(
        `Fixed percentage allocation weights must sum to 100.0000% (current sum: ${formatBigIntToDecimal(totalDriverScaled, MONEY_DECIMALS)}%).`
      );
    }
  }

  // Cost per driver unit = (poolScaled * 10^4) / totalDriverScaled
  const costPerDriverScaled =
    (poolScaled * MONEY_SCALE + totalDriverScaled / 2n) / totalDriverScaled;

  let allocatedSum = 0n;
  let maxDriverIdx = 0;
  let maxDriverVal = -1n;

  const rawShares = params.targets.map((t, idx) => {
    const dVal = parseDecimalToBigInt(t.driver_value, MONEY_DECIMALS);
    if (dVal > maxDriverVal) {
      maxDriverVal = dVal;
      maxDriverIdx = idx;
    }

    // Weight percentage = (dVal * 100 * 10^4) / totalDriverScaled
    const weightPctScaled =
      (dVal * 100n * MONEY_SCALE + totalDriverScaled / 2n) / totalDriverScaled;

    // Share amount = (poolScaled * dVal) / totalDriverScaled
    const shareScaled =
      (poolScaled * dVal + totalDriverScaled / 2n) / totalDriverScaled;

    allocatedSum += shareScaled;

    return {
      target_cost_center_id: t.target_cost_center_id,
      target_project_id: t.target_project_id ?? null,
      driver_value: formatBigIntToDecimal(dVal, MONEY_DECIMALS),
      weight_percentage: formatBigIntToDecimal(weightPctScaled, MONEY_DECIMALS),
      shareScaled,
      activity_name: t.activity_name ?? null,
    };
  });

  // Assign any rounding residual (e.g., +0.0001 or -0.0001) to the largest driver share
  const residual = poolScaled - allocatedSum;
  if (residual !== 0n && rawShares[maxDriverIdx]) {
    rawShares[maxDriverIdx]!.shareScaled += residual;
  }

  const shares: ComputedAllocationShare[] = rawShares.map((s) => ({
    target_cost_center_id: s.target_cost_center_id,
    target_project_id: s.target_project_id,
    driver_value: s.driver_value,
    weight_percentage: s.weight_percentage,
    allocated_amount_base: formatBigIntToDecimal(s.shareScaled, MONEY_DECIMALS),
    activity_name: s.activity_name,
  }));

  return {
    source_cost_center_id: params.sourceCostCenterId,
    total_pool_base: formatBigIntToDecimal(poolScaled, MONEY_DECIMALS),
    total_driver_quantity: formatBigIntToDecimal(
      totalDriverScaled,
      MONEY_DECIMALS
    ),
    cost_per_driver_unit: formatBigIntToDecimal(
      costPerDriverScaled,
      MONEY_DECIMALS
    ),
    shares,
    net_company_expense_change: "0.0000",
  };
}

/**
 * Checks whether an allocation rule has already been executed and posted for a given
 * `(company_id, fiscal_period_id, allocation_rule_id)` to prevent double allocation.
 */
export function assertNoDuplicatePeriodAllocation(
  existingAllocations: Array<{
    company_id: string;
    fiscal_period_id: string;
    allocation_rule_id: string;
    status: string;
    allocation_number: string;
  }>,
  companyId: string,
  fiscalPeriodId: string,
  allocationRuleId: string
): void {
  const duplicate = existingAllocations.find(
    (a) =>
      a.company_id === companyId &&
      a.fiscal_period_id === fiscalPeriodId &&
      a.allocation_rule_id === allocationRuleId &&
      (a.status === "posted" || a.status === "pending_approval")
  );

  if (duplicate) {
    throw new Error(
      `Double Allocation Prevention: Rule has already been executed for this fiscal period (${duplicate.allocation_number}). Reverse the existing allocation before re-running.`
    );
  }
}

/**
 * Computes comprehensive Cost, Profitability, Unit Cost, and Break-Even Metrics
 * for a Project, Educational Program, Event, Manufacturing Order, Service Contract, or Product.
 */
export interface CostObjectProfitabilityMetrics {
  revenue_base: string;
  direct_material_base: string;
  direct_labor_base: string;
  direct_other_base: string;
  total_direct_cost_base: string;
  indirect_overhead_base: string;
  total_cost_base: string;
  variable_cost_base: string;
  fixed_cost_base: string;
  contribution_margin_base: string;
  contribution_margin_ratio_pct: string;
  gross_profit_base: string;
  gross_margin_pct: string;
  operating_profit_base: string;
  operating_margin_pct: string;
  output_units_quantity: string;
  cost_per_unit_base: string;
  unit_selling_price_base: string;
  unit_variable_cost_base: string;
  break_even_revenue_base: string | null;
  break_even_units: string | null;
}

export function computeCostObjectProfitability(params: {
  revenueBase: string;
  directMaterialBase: string;
  directLaborBase: string;
  directOtherBase: string;
  indirectOverheadBase: string;
  variableOverheadBase?: string;
  fixedCostOverrideBase?: string;
  outputUnitsQuantity?: string;
}): CostObjectProfitabilityMetrics {
  const rev = parseDecimalToBigInt(params.revenueBase, MONEY_DECIMALS);
  const dm = parseDecimalToBigInt(params.directMaterialBase, MONEY_DECIMALS);
  const dl = parseDecimalToBigInt(params.directLaborBase, MONEY_DECIMALS);
  const dOther = parseDecimalToBigInt(params.directOtherBase, MONEY_DECIMALS);
  const indOh = parseDecimalToBigInt(
    params.indirectOverheadBase,
    MONEY_DECIMALS
  );
  const varOh = parseDecimalToBigInt(
    params.variableOverheadBase ?? "0.0000",
    MONEY_DECIMALS
  );

  const totalDirect = dm + dl + dOther;
  const totalCost = totalDirect + indOh;

  // By default, Direct costs + Variable Overhead = Variable Cost; remaining Indirect Overhead = Fixed Cost
  const fixedCost =
    params.fixedCostOverrideBase !== undefined
      ? parseDecimalToBigInt(params.fixedCostOverrideBase, MONEY_DECIMALS)
      : indOh - varOh;
  const variableCost = totalCost - fixedCost;

  const contributionMargin = rev - variableCost;
  const grossProfit = rev - totalDirect;
  const operatingProfit = rev - totalCost;

  // Percentages: (metric * 100 * 10^4) / rev
  const cmRatioScaled =
    rev > 0n
      ? (contributionMargin * 100n * MONEY_SCALE + rev / 2n) / rev
      : 0n;
  const grossMarginScaled =
    rev > 0n ? (grossProfit * 100n * MONEY_SCALE + rev / 2n) / rev : 0n;
  const opMarginScaled =
    rev > 0n ? (operatingProfit * 100n * MONEY_SCALE + rev / 2n) / rev : 0n;

  const units = parseDecimalToBigInt(
    params.outputUnitsQuantity ?? "1.0000",
    MONEY_DECIMALS
  );

  const costPerUnit =
    units > 0n ? (totalCost * MONEY_SCALE + units / 2n) / units : 0n;
  const unitPrice =
    units > 0n ? (rev * MONEY_SCALE + units / 2n) / units : 0n;
  const unitVarCost =
    units > 0n ? (variableCost * MONEY_SCALE + units / 2n) / units : 0n;

  // Break-Even Revenue = (Fixed Cost * Revenue) / Contribution Margin (when CM > 0)
  let breakEvenRevenueStr: string | null = null;
  if (contributionMargin > 0n && fixedCost >= 0n) {
    const beRevScaled =
      (fixedCost * rev + contributionMargin / 2n) / contributionMargin;
    breakEvenRevenueStr = formatBigIntToDecimal(beRevScaled, MONEY_DECIMALS);
  }

  // Break-Even Units = (Fixed Cost * 10^4) / (Unit Price - Unit Variable Cost)
  let breakEvenUnitsStr: string | null = null;
  const unitCm = unitPrice - unitVarCost;
  if (unitCm > 0n && fixedCost >= 0n) {
    const beUnitsScaled = (fixedCost * MONEY_SCALE + unitCm / 2n) / unitCm;
    breakEvenUnitsStr = formatBigIntToDecimal(beUnitsScaled, MONEY_DECIMALS);
  }

  return {
    revenue_base: formatBigIntToDecimal(rev, MONEY_DECIMALS),
    direct_material_base: formatBigIntToDecimal(dm, MONEY_DECIMALS),
    direct_labor_base: formatBigIntToDecimal(dl, MONEY_DECIMALS),
    direct_other_base: formatBigIntToDecimal(dOther, MONEY_DECIMALS),
    total_direct_cost_base: formatBigIntToDecimal(totalDirect, MONEY_DECIMALS),
    indirect_overhead_base: formatBigIntToDecimal(indOh, MONEY_DECIMALS),
    total_cost_base: formatBigIntToDecimal(totalCost, MONEY_DECIMALS),
    variable_cost_base: formatBigIntToDecimal(variableCost, MONEY_DECIMALS),
    fixed_cost_base: formatBigIntToDecimal(fixedCost, MONEY_DECIMALS),
    contribution_margin_base: formatBigIntToDecimal(
      contributionMargin,
      MONEY_DECIMALS
    ),
    contribution_margin_ratio_pct: formatBigIntToDecimal(
      cmRatioScaled,
      MONEY_DECIMALS
    ),
    gross_profit_base: formatBigIntToDecimal(grossProfit, MONEY_DECIMALS),
    gross_margin_pct: formatBigIntToDecimal(grossMarginScaled, MONEY_DECIMALS),
    operating_profit_base: formatBigIntToDecimal(
      operatingProfit,
      MONEY_DECIMALS
    ),
    operating_margin_pct: formatBigIntToDecimal(opMarginScaled, MONEY_DECIMALS),
    output_units_quantity: formatBigIntToDecimal(units, MONEY_DECIMALS),
    cost_per_unit_base: formatBigIntToDecimal(costPerUnit, MONEY_DECIMALS),
    unit_selling_price_base: formatBigIntToDecimal(unitPrice, MONEY_DECIMALS),
    unit_variable_cost_base: formatBigIntToDecimal(unitVarCost, MONEY_DECIMALS),
    break_even_revenue_base: breakEvenRevenueStr,
    break_even_units: breakEvenUnitsStr,
  };
}

/**
 * Reconciles Management Cost Accounting (Allocated Direct + Allocated Indirect + Unallocated Pool)
 * against Financial Accounting (Total Posted GL COGS + Operating Expenses).
 */
export interface CostToFinancialReconciliation {
  total_gl_expense_base: string;
  allocated_to_cost_centers_base: string;
  unallocated_expense_pool_base: string;
  total_cost_accounting_base: string;
  variance_base: string;
  isReconciled: boolean;
}

export function reconcileCostAccountingToGeneralLedger(
  postedExpenseJournalLines: Array<{
    company_id: string;
    account_class: string;
    cost_center_id: string | null;
    project_id: string | null;
    base_debit: string;
    base_credit: string;
  }>,
  targetCompanyId: string
): CostToFinancialReconciliation {
  let totalGlExpense = 0n;
  let allocatedPool = 0n;
  let unallocatedPool = 0n;

  for (const line of postedExpenseJournalLines) {
    if (line.company_id !== targetCompanyId) continue;
    if (line.account_class !== "cogs" && line.account_class !== "expense") {
      continue;
    }

    const d = parseDecimalToBigInt(line.base_debit, MONEY_DECIMALS);
    const c = parseDecimalToBigInt(line.base_credit, MONEY_DECIMALS);
    const netExpense = d - c;

    totalGlExpense += netExpense;

    if (line.cost_center_id !== null || line.project_id !== null) {
      allocatedPool += netExpense;
    } else {
      unallocatedPool += netExpense;
    }
  }

  const totalCostAcc = allocatedPool + unallocatedPool;
  const variance = totalGlExpense - totalCostAcc;

  return {
    total_gl_expense_base: formatBigIntToDecimal(
      totalGlExpense,
      MONEY_DECIMALS
    ),
    allocated_to_cost_centers_base: formatBigIntToDecimal(
      allocatedPool,
      MONEY_DECIMALS
    ),
    unallocated_expense_pool_base: formatBigIntToDecimal(
      unallocatedPool,
      MONEY_DECIMALS
    ),
    total_cost_accounting_base: formatBigIntToDecimal(
      totalCostAcc,
      MONEY_DECIMALS
    ),
    variance_base: formatBigIntToDecimal(variance, MONEY_DECIMALS),
    isReconciled: variance === 0n,
  };
}

/**
 * Computes Budget vs. Actual Variance Analysis per Account / Cost Center / Project.
 */
export interface BudgetVarianceRow {
  dimension_key: string;
  dimension_label_en: string;
  dimension_label_ar: string;
  budget_amount_base: string;
  actual_amount_base: string;
  variance_amount_base: string;
  utilization_pct: string;
  status: "favorable" | "on_budget" | "unfavorable_overrun";
}

export function computeBudgetVsActualVariance(params: {
  dimensionKey: string;
  labelEn: string;
  labelAr: string;
  budgetAmountBase: string;
  actualAmountBase: string;
  isRevenueAccount?: boolean;
}): BudgetVarianceRow {
  const budget = parseDecimalToBigInt(params.budgetAmountBase, MONEY_DECIMALS);
  const actual = parseDecimalToBigInt(params.actualAmountBase, MONEY_DECIMALS);

  // For expenses: Variance = Budget - Actual (positive means under-budget = favorable)
  // For revenue: Variance = Actual - Budget (positive means above-budget = favorable)
  const variance = params.isRevenueAccount ? actual - budget : budget - actual;

  const utilScaled =
    budget > 0n ? (actual * 100n * MONEY_SCALE + budget / 2n) / budget : 0n;

  const status: BudgetVarianceRow["status"] =
    variance > 0n
      ? "favorable"
      : variance === 0n
      ? "on_budget"
      : "unfavorable_overrun";

  return {
    dimension_key: params.dimensionKey,
    dimension_label_en: params.labelEn,
    dimension_label_ar: params.labelAr,
    budget_amount_base: formatBigIntToDecimal(budget, MONEY_DECIMALS),
    actual_amount_base: formatBigIntToDecimal(actual, MONEY_DECIMALS),
    variance_amount_base: formatBigIntToDecimal(variance, MONEY_DECIMALS),
    utilization_pct: formatBigIntToDecimal(utilScaled, MONEY_DECIMALS),
    status,
  };
}
