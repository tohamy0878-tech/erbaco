import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  classifyExpenseAccount,
  computeBudgetVsActualVariance,
  computeCostObjectProfitability,
  reconcileCostAccountingToGeneralLedger,
  type BudgetVarianceRow,
  type CostObjectProfitabilityMetrics,
  type CostToFinancialReconciliation,
} from "@/lib/accounting/cost-accounting";
import { getAccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import type {
  ChartOfAccountNode,
  CostCenter,
  Department,
  ErpProject,
  FiscalPeriod,
} from "@/types/erp";

export interface AllocationRuleRecord {
  id: string;
  company_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  source_cost_center_id: string;
  clearing_account_id: string;
  allocation_basis:
    | "fixed_percentage"
    | "headcount"
    | "floor_area"
    | "direct_cost_ratio"
    | "revenue_ratio";
  target_distributions: Array<{
    target_cost_center_id: string;
    target_project_id?: string | null;
    driver_value: string;
    activity_name?: string | null;
  }>;
  is_active: boolean;
}

export interface CostAllocationRunRecord {
  id: string;
  company_id: string;
  fiscal_year_id: string;
  fiscal_period_id: string;
  allocation_rule_id: string;
  allocation_number: string;
  allocation_date: string;
  base_currency: string;
  total_allocated_base: string;
  status: string;
  posted_journal_entry_id: string | null;
}

export interface CostCenterPerformanceRow {
  cost_center_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  department_id: string | null;
  direct_material_base: string;
  direct_labor_base: string;
  direct_other_base: string;
  indirect_overhead_base: string;
  total_net_cost_base: string;
}

export interface DepartmentCostSummaryRow {
  department_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  direct_cost_base: string;
  indirect_cost_base: string;
  total_cost_base: string;
}

export interface ProjectProfitabilityRow {
  project: ErpProject;
  metrics: CostObjectProfitabilityMetrics;
  budget_variance_base: string;
}

export interface CostAccountingWorkspaceSnapshot {
  costCenters: CostCenter[];
  projects: ErpProject[];
  departments: Department[];
  allocationRules: AllocationRuleRecord[];
  costAllocations: CostAllocationRunRecord[];
  accounts: ChartOfAccountNode[];
  fiscalPeriods: FiscalPeriod[];
  reconciliation: CostToFinancialReconciliation;
  costCenterPerformance: CostCenterPerformanceRow[];
  departmentCostSummary: DepartmentCostSummaryRow[];
  projectProfitability: ProjectProfitabilityRow[];
  budgetVariances: BudgetVarianceRow[];
}

export async function getCostAccountingWorkspaceSnapshot(
  activeCompanyId: string | null
): Promise<CostAccountingWorkspaceSnapshot> {
  const accountingSnap = await getAccountingWorkspaceSnapshot(activeCompanyId);

  const emptyRec: CostToFinancialReconciliation = {
    total_gl_expense_base: "0.0000",
    allocated_to_cost_centers_base: "0.0000",
    unallocated_expense_pool_base: "0.0000",
    total_cost_accounting_base: "0.0000",
    variance_base: "0.0000",
    isReconciled: true,
  };

  if (!activeCompanyId) {
    return {
      costCenters: [],
      projects: [],
      departments: [],
      allocationRules: [],
      costAllocations: [],
      accounts: accountingSnap.accounts,
      fiscalPeriods: accountingSnap.fiscalPeriods,
      reconciliation: emptyRec,
      costCenterPerformance: [],
      departmentCostSummary: [],
      projectProfitability: [],
      budgetVariances: [],
    };
  }

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase server client unavailable");
  }

  const [deptRes, rulesRes, allocRes, budgetLinesRes] = await Promise.all([
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("allocation_rules")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("cost_allocations")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("allocation_date", { ascending: false }),
    supabase
      .from("budget_lines")
      .select("*")
      .eq("company_id", activeCompanyId),
  ]);

  const departments = (deptRes.data ?? []) as Department[];
  const allocationRules = (rulesRes.data ?? []) as AllocationRuleRecord[];
  const costAllocations = (allocRes.data ?? []) as CostAllocationRunRecord[];
  const budgetLines = (budgetLinesRes.data ?? []) as Array<{
    id: string;
    account_id: string;
    cost_center_id: string | null;
    project_id: string | null;
    budgeted_debit_base: string;
    budgeted_credit_base: string;
  }>;

  const accountById = new Map<string, ChartOfAccountNode>();
  for (const acc of accountingSnap.accounts) {
    accountById.set(acc.id, acc);
  }

  // Extract all posted journal lines
  const postedEntries = accountingSnap.journalEntries.filter(
    (je) => je.status === "posted" || je.status === "reversed"
  );

  const postedExpenseLinesForRec: Array<{
    company_id: string;
    account_class: string;
    cost_center_id: string | null;
    project_id: string | null;
    base_debit: string;
    base_credit: string;
  }> = [];

  // Maps for Cost Center, Department, Project, and Account actuals
  const ccBuckets = new Map<
    string,
    { dm: bigint; dl: bigint; dOther: bigint; indOh: bigint }
  >();
  for (const cc of accountingSnap.costCenters) {
    ccBuckets.set(cc.id, { dm: 0n, dl: 0n, dOther: 0n, indOh: 0n });
  }

  const deptBuckets = new Map<string, { direct: bigint; indirect: bigint }>();
  for (const d of departments) {
    deptBuckets.set(d.id, { direct: 0n, indirect: 0n });
  }

  const projBuckets = new Map<
    string,
    { rev: bigint; dm: bigint; dl: bigint; dOther: bigint; indOh: bigint }
  >();
  for (const p of accountingSnap.projects) {
    projBuckets.set(p.id, { rev: 0n, dm: 0n, dl: 0n, dOther: 0n, indOh: 0n });
  }

  const actualExpenseByAccountId = new Map<string, bigint>();

  for (const je of postedEntries) {
    for (const line of je.lines) {
      const acc = accountById.get(line.account_id);
      if (!acc) continue;

      const d = parseDecimalToBigInt(line.base_debit, MONEY_DECIMALS);
      const c = parseDecimalToBigInt(line.base_credit, MONEY_DECIMALS);

      if (acc.account_class === "revenue") {
        const netRev = c - d;
        if (line.project_id && projBuckets.has(line.project_id)) {
          const pb = projBuckets.get(line.project_id)!;
          pb.rev += netRev;
        }
      } else if (
        acc.account_class === "cogs" ||
        acc.account_class === "expense"
      ) {
        const netExp = d - c;
        actualExpenseByAccountId.set(
          acc.id,
          (actualExpenseByAccountId.get(acc.id) ?? 0n) + netExp
        );

        postedExpenseLinesForRec.push({
          company_id: line.company_id,
          account_class: acc.account_class,
          cost_center_id: line.cost_center_id,
          project_id: line.project_id,
          base_debit: line.base_debit,
          base_credit: line.base_credit,
        });

        const classification = classifyExpenseAccount(acc);

        // Cost Center aggregation
        if (line.cost_center_id && ccBuckets.has(line.cost_center_id)) {
          const cb = ccBuckets.get(line.cost_center_id)!;
          if (classification.nature === "direct_material") cb.dm += netExp;
          else if (classification.nature === "direct_labor") cb.dl += netExp;
          else if (classification.nature === "direct_other")
            cb.dOther += netExp;
          else cb.indOh += netExp;

          const ccObj = accountingSnap.costCenters.find(
            (x) => x.id === line.cost_center_id
          );
          const deptId = line.department_id || ccObj?.department_id || null;
          if (deptId && deptBuckets.has(deptId)) {
            const db = deptBuckets.get(deptId)!;
            if (classification.nature === "indirect_overhead") {
              db.indirect += netExp;
            } else {
              db.direct += netExp;
            }
          }
        } else if (line.department_id && deptBuckets.has(line.department_id)) {
          const db = deptBuckets.get(line.department_id)!;
          if (classification.nature === "indirect_overhead") {
            db.indirect += netExp;
          } else {
            db.direct += netExp;
          }
        }

        // Project aggregation
        if (line.project_id && projBuckets.has(line.project_id)) {
          const pb = projBuckets.get(line.project_id)!;
          if (classification.nature === "direct_material") pb.dm += netExp;
          else if (classification.nature === "direct_labor") pb.dl += netExp;
          else if (classification.nature === "direct_other")
            pb.dOther += netExp;
          else pb.indOh += netExp;
        }
      }
    }
  }

  const reconciliation = reconcileCostAccountingToGeneralLedger(
    postedExpenseLinesForRec,
    activeCompanyId
  );

  const costCenterPerformance: CostCenterPerformanceRow[] =
    accountingSnap.costCenters.map((cc) => {
      const b = ccBuckets.get(cc.id)!;
      const totalNet = b.dm + b.dl + b.dOther + b.indOh;
      return {
        cost_center_id: cc.id,
        code: cc.code,
        name_en: cc.name_en,
        name_ar: cc.name_ar,
        department_id: cc.department_id ?? null,
        direct_material_base: formatBigIntToDecimal(b.dm, MONEY_DECIMALS),
        direct_labor_base: formatBigIntToDecimal(b.dl, MONEY_DECIMALS),
        direct_other_base: formatBigIntToDecimal(b.dOther, MONEY_DECIMALS),
        indirect_overhead_base: formatBigIntToDecimal(b.indOh, MONEY_DECIMALS),
        total_net_cost_base: formatBigIntToDecimal(totalNet, MONEY_DECIMALS),
      };
    });

  const departmentCostSummary: DepartmentCostSummaryRow[] = departments.map(
    (d) => {
      const b = deptBuckets.get(d.id)!;
      const tot = b.direct + b.indirect;
      return {
        department_id: d.id,
        code: d.code,
        name_en: d.name_en,
        name_ar: d.name_ar,
        direct_cost_base: formatBigIntToDecimal(b.direct, MONEY_DECIMALS),
        indirect_cost_base: formatBigIntToDecimal(b.indirect, MONEY_DECIMALS),
        total_cost_base: formatBigIntToDecimal(tot, MONEY_DECIMALS),
      };
    }
  );

  const projectProfitability: ProjectProfitabilityRow[] =
    accountingSnap.projects.map((p) => {
      const b = projBuckets.get(p.id)!;
      const effectiveRev =
        b.rev > 0n
          ? formatBigIntToDecimal(b.rev, MONEY_DECIMALS)
          : p.contract_value;

      const metrics = computeCostObjectProfitability({
        revenueBase: effectiveRev,
        directMaterialBase: formatBigIntToDecimal(b.dm, MONEY_DECIMALS),
        directLaborBase: formatBigIntToDecimal(b.dl, MONEY_DECIMALS),
        directOtherBase: formatBigIntToDecimal(b.dOther, MONEY_DECIMALS),
        indirectOverheadBase: formatBigIntToDecimal(b.indOh, MONEY_DECIMALS),
        outputUnitsQuantity: "1.0000",
      });

      const budgetCostBig = parseDecimalToBigInt(p.budget_cost, MONEY_DECIMALS);
      const actualCostBig = parseDecimalToBigInt(
        metrics.total_cost_base,
        MONEY_DECIMALS
      );

      return {
        project: p,
        metrics,
        budget_variance_base: formatBigIntToDecimal(
          budgetCostBig - actualCostBig,
          MONEY_DECIMALS
        ),
      };
    });

  // Aggregate Budget Lines by Account
  const budgetByAccount = new Map<string, bigint>();
  for (const bl of budgetLines) {
    const bd = parseDecimalToBigInt(bl.budgeted_debit_base, MONEY_DECIMALS);
    const bc = parseDecimalToBigInt(bl.budgeted_credit_base, MONEY_DECIMALS);
    budgetByAccount.set(
      bl.account_id,
      (budgetByAccount.get(bl.account_id) ?? 0n) + bd - bc
    );
  }

  const budgetVariances: BudgetVarianceRow[] = [];
  for (const [accId, budgetBig] of budgetByAccount.entries()) {
    const acc = accountById.get(accId);
    if (!acc) continue;
    const actualBig = actualExpenseByAccountId.get(accId) ?? 0n;
    budgetVariances.push(
      computeBudgetVsActualVariance({
        dimensionKey: acc.account_code,
        labelEn: `${acc.account_code} - ${acc.name_en}`,
        labelAr: `${acc.account_code} - ${acc.name_ar}`,
        budgetAmountBase: formatBigIntToDecimal(budgetBig, MONEY_DECIMALS),
        actualAmountBase: formatBigIntToDecimal(actualBig, MONEY_DECIMALS),
      })
    );
  }

  return {
    costCenters: accountingSnap.costCenters,
    projects: accountingSnap.projects,
    departments,
    allocationRules,
    costAllocations,
    accounts: accountingSnap.accounts,
    fiscalPeriods: accountingSnap.fiscalPeriods,
    reconciliation,
    costCenterPerformance,
    departmentCostSummary,
    projectProfitability,
    budgetVariances,
  };
}
