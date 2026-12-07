import "server-only";

import * as fs from "node:fs";
import * as path from "node:path";
import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  reconcileAssetSubLedgerToGl,
  type AssetSubLedgerReconciliation,
  type FixedAssetCategory,
  type FixedAssetDepreciationMethod,
  type FixedAssetStatus,
  type IntangibleAcquisitionMode,
  type IntangibleAmortizationMethod,
  type IntangibleAssetCategory,
  type IntangibleAssetStatus,
  type IntangibleUsefulLifeType,
} from "@/lib/accounting/assets-engine";
import { getAccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import type {
  Branch,
  ChartOfAccountNode,
  CostCenter,
  Department,
  ErpProject,
  FiscalPeriod,
} from "@/types/erp";

export interface FixedAssetRecord {
  id: string;
  company_id: string;
  asset_code: string;
  serial_number: string | null;
  barcode: string | null;
  category: FixedAssetCategory;
  name_ar: string;
  name_en: string;
  branch_id: string | null;
  department_id: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  supplier_id: string | null;
  custodian_name: string | null;
  location: string | null;
  acquisition_date: string;
  available_for_use_date: string;
  acquisition_cost: string;
  salvage_value: string;
  useful_life_months: number;
  depreciation_method: FixedAssetDepreciationMethod;
  declining_rate_pct: string;
  total_expected_units: string;
  units_consumed_to_date: string;
  accumulated_depreciation: string;
  accumulated_impairment: string;
  net_book_value: string;
  status: FixedAssetStatus;
  asset_account_id: string;
  accumulated_dep_account_id: string | null;
  dep_expense_account_id: string | null;
  impairment_account_id: string | null;
  acquisition_journal_entry_id: string | null;
  disposal_date: string | null;
  disposal_proceeds: string | null;
  disposal_journal_entry_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface FixedAssetEventRecord {
  id: string;
  company_id: string;
  fixed_asset_id: string;
  event_type:
    | "acquisition"
    | "depreciation"
    | "impairment"
    | "capital_improvement"
    | "disposal"
    | "transfer";
  fiscal_year_id: string | null;
  fiscal_period_id: string | null;
  event_date: string;
  amount_base: string;
  recoverable_amount_base: string | null;
  units_consumed: string | null;
  accumulated_after: string;
  nbv_after: string;
  journal_entry_id: string | null;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface IntangibleAssetRecord {
  id: string;
  company_id: string;
  asset_code: string;
  registration_number: string | null;
  category: IntangibleAssetCategory;
  name_ar: string;
  name_en: string;
  acquisition_mode: IntangibleAcquisitionMode;
  useful_life_type: IntangibleUsefulLifeType;
  branch_id: string | null;
  department_id: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  supplier_id: string | null;
  vendor_or_registrar: string | null;
  acquisition_date: string;
  available_for_use_date: string;
  expiry_or_renewal_date: string | null;
  acquisition_cost: string;
  residual_value: string;
  useful_life_months: number;
  amortization_method: IntangibleAmortizationMethod;
  accumulated_amortization: string;
  accumulated_impairment: string;
  net_book_value: string;
  last_impairment_test_date: string | null;
  status: IntangibleAssetStatus;
  asset_account_id: string;
  accumulated_amort_account_id: string | null;
  amort_expense_account_id: string | null;
  impairment_account_id: string | null;
  acquisition_journal_entry_id: string | null;
  disposal_date: string | null;
  disposal_proceeds: string | null;
  disposal_journal_entry_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface IntangibleAssetEventRecord {
  id: string;
  company_id: string;
  intangible_asset_id: string;
  event_type:
    | "acquisition"
    | "amortization"
    | "impairment_test"
    | "impairment_loss"
    | "renewal"
    | "disposal";
  fiscal_year_id: string | null;
  fiscal_period_id: string | null;
  event_date: string;
  amount_base: string;
  recoverable_amount_base: string | null;
  accumulated_after: string;
  nbv_after: string;
  journal_entry_id: string | null;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface AssetGlAccountBalanceRow {
  account_id: string;
  account_code: string;
  name_ar: string;
  name_en: string;
  normal_balance: "debit" | "credit";
  is_contra: boolean;
  closing_debit: string;
  closing_credit: string;
  net_balance: string;
}

export interface SupplierLite {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
}

export interface FixedAssetsWorkspaceSnapshot {
  tablesReady: boolean;
  migrationSql: string | null;
  assets: FixedAssetRecord[];
  events: FixedAssetEventRecord[];
  accounts: ChartOfAccountNode[];
  fiscalPeriods: FiscalPeriod[];
  branches: Branch[];
  departments: Department[];
  costCenters: CostCenter[];
  projects: ErpProject[];
  suppliers: SupplierLite[];
  glAccountBalances: AssetGlAccountBalanceRow[];
  reconciliation: AssetSubLedgerReconciliation;
  journalNumberById: Record<string, string>;
}

export interface IntangibleAssetsWorkspaceSnapshot {
  tablesReady: boolean;
  migrationSql: string | null;
  assets: IntangibleAssetRecord[];
  events: IntangibleAssetEventRecord[];
  accounts: ChartOfAccountNode[];
  fiscalPeriods: FiscalPeriod[];
  branches: Branch[];
  departments: Department[];
  costCenters: CostCenter[];
  projects: ErpProject[];
  suppliers: SupplierLite[];
  glAccountBalances: AssetGlAccountBalanceRow[];
  reconciliation: AssetSubLedgerReconciliation;
  journalNumberById: Record<string, string>;
}

function readAssetsMigrationSql(): string {
  try {
    const filePath = path.join(
      process.cwd(),
      "supabase",
      "migrations",
      "0006_fixed_and_intangible_assets.sql"
    );
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "-- Run supabase/migrations/0006_fixed_and_intangible_assets.sql in Supabase SQL Editor.";
  }
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  return (
    err.code === "PGRST205" ||
    err.code === "42P01" ||
    msg.includes("could not find the table") ||
    msg.includes("does not exist")
  );
}

function extractGlAssetSectionSummary(
  accounts: ChartOfAccountNode[],
  trialBalanceRows: Array<{
    account_id: string;
    account_code: string;
    name_ar: string;
    name_en: string;
    closing_debit: string;
    closing_credit: string;
  }>,
  prefix: "1101" | "1102"
): {
  rows: AssetGlAccountBalanceRow[];
  glGrossCost: string;
  glAccumulatedCharge: string;
  glAccumulatedImpairment: string;
} {
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const rows: AssetGlAccountBalanceRow[] = [];

  let grossSum = 0n;
  let accChargeSum = 0n;
  let accImpSum = 0n;

  for (const tb of trialBalanceRows) {
    const acc = accById.get(tb.account_id);
    if (!acc || !acc.is_postable) continue;

    // Match Unified IFRS 1101* (PPE) or 1102* (Intangibles)
    // Also fallback match legacy 1201 (PPE) when prefix === "1101" and name mentions PPE/الأصول الثابتة
    const isCodeMatch =
      tb.account_code.startsWith(prefix) ||
      (prefix === "1101" &&
        tb.account_code === "1201" &&
        (tb.name_en.toLowerCase().includes("equipment") ||
          tb.name_ar.includes("الأصول الثابتة")));

    if (!isCodeMatch) continue;

    const closeDr = parseDecimalToBigInt(tb.closing_debit, MONEY_DECIMALS);
    const closeCr = parseDecimalToBigInt(tb.closing_credit, MONEY_DECIMALS);
    const isContra = acc.normal_balance === "credit";
    const net = isContra ? closeCr - closeDr : closeDr - closeCr;

    rows.push({
      account_id: tb.account_id,
      account_code: tb.account_code,
      name_ar: tb.name_ar,
      name_en: tb.name_en,
      normal_balance: acc.normal_balance,
      is_contra: isContra,
      closing_debit: tb.closing_debit,
      closing_credit: tb.closing_credit,
      net_balance: formatBigIntToDecimal(net, MONEY_DECIMALS),
    });

    if (!isContra) {
      grossSum += net;
    } else if (
      tb.account_code.startsWith(`${prefix}91`) ||
      tb.name_en.toLowerCase().includes("impairment") ||
      tb.name_ar.includes("اضمحلال")
    ) {
      accImpSum += net;
    } else {
      accChargeSum += net;
    }
  }

  return {
    rows,
    glGrossCost: formatBigIntToDecimal(grossSum, MONEY_DECIMALS),
    glAccumulatedCharge: formatBigIntToDecimal(accChargeSum, MONEY_DECIMALS),
    glAccumulatedImpairment: formatBigIntToDecimal(accImpSum, MONEY_DECIMALS),
  };
}

// =============================================================================
// 1. FIXED ASSETS WORKSPACE SNAPSHOT (IAS 16)
// =============================================================================
export async function getFixedAssetsWorkspaceSnapshot(
  activeCompanyId: string | null
): Promise<FixedAssetsWorkspaceSnapshot> {
  const accountingSnap = await getAccountingWorkspaceSnapshot(activeCompanyId);
  const journalNumberById: Record<string, string> = {};
  for (const je of accountingSnap.journalEntries) {
    journalNumberById[je.id] = je.entry_number;
  }

  const glSummary = extractGlAssetSectionSummary(
    accountingSnap.accounts,
    accountingSnap.trialBalance.rows,
    "1101"
  );

  const emptyReconciliation = reconcileAssetSubLedgerToGl({
    subLedgerGrossCost: "0.0000",
    subLedgerAccumulatedCharge: "0.0000",
    subLedgerAccumulatedImpairment: "0.0000",
    glGrossCost: glSummary.glGrossCost,
    glAccumulatedCharge: glSummary.glAccumulatedCharge,
    glAccumulatedImpairment: glSummary.glAccumulatedImpairment,
  });

  if (!activeCompanyId) {
    return {
      tablesReady: true,
      migrationSql: null,
      assets: [],
      events: [],
      accounts: accountingSnap.accounts,
      fiscalPeriods: accountingSnap.fiscalPeriods,
      branches: accountingSnap.branches,
      departments: [],
      costCenters: accountingSnap.costCenters,
      projects: accountingSnap.projects,
      suppliers: [],
      glAccountBalances: glSummary.rows,
      reconciliation: emptyReconciliation,
      journalNumberById,
    };
  }

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase server client unavailable");
  }

  const [deptRes, suppRes, assetsRes, eventsRes] = await Promise.all([
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("suppliers")
      .select("id, code, name_ar, name_en")
      .eq("company_id", activeCompanyId)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("fixed_assets")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("asset_code", { ascending: true }),
    supabase
      .from("fixed_asset_events")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("event_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const tablesMissing =
    isMissingTableError(assetsRes.error) || isMissingTableError(eventsRes.error);

  const assets = tablesMissing
    ? []
    : ((assetsRes.data ?? []) as FixedAssetRecord[]);
  const events = tablesMissing
    ? []
    : ((eventsRes.data ?? []) as FixedAssetEventRecord[]);

  // Active carrying assets (exclude disposed/written_off from on-balance-sheet sub-ledger total)
  let slGross = 0n;
  let slAccDep = 0n;
  let slAccImp = 0n;
  for (const a of assets) {
    if (a.status === "disposed" || a.status === "written_off") continue;
    slGross += parseDecimalToBigInt(a.acquisition_cost, MONEY_DECIMALS);
    slAccDep += parseDecimalToBigInt(a.accumulated_depreciation, MONEY_DECIMALS);
    slAccImp += parseDecimalToBigInt(a.accumulated_impairment, MONEY_DECIMALS);
  }

  const reconciliation = reconcileAssetSubLedgerToGl({
    subLedgerGrossCost: formatBigIntToDecimal(slGross, MONEY_DECIMALS),
    subLedgerAccumulatedCharge: formatBigIntToDecimal(slAccDep, MONEY_DECIMALS),
    subLedgerAccumulatedImpairment: formatBigIntToDecimal(slAccImp, MONEY_DECIMALS),
    glGrossCost: glSummary.glGrossCost,
    glAccumulatedCharge: glSummary.glAccumulatedCharge,
    glAccumulatedImpairment: glSummary.glAccumulatedImpairment,
  });

  return {
    tablesReady: !tablesMissing,
    migrationSql: tablesMissing ? readAssetsMigrationSql() : null,
    assets,
    events,
    accounts: accountingSnap.accounts,
    fiscalPeriods: accountingSnap.fiscalPeriods,
    branches: accountingSnap.branches,
    departments: (deptRes.data ?? []) as Department[],
    costCenters: accountingSnap.costCenters,
    projects: accountingSnap.projects,
    suppliers: (suppRes.data ?? []) as SupplierLite[],
    glAccountBalances: glSummary.rows,
    reconciliation,
    journalNumberById,
  };
}

// =============================================================================
// 2. INTANGIBLE ASSETS WORKSPACE SNAPSHOT (IAS 38 & IAS 36)
// =============================================================================
export async function getIntangibleAssetsWorkspaceSnapshot(
  activeCompanyId: string | null
): Promise<IntangibleAssetsWorkspaceSnapshot> {
  const accountingSnap = await getAccountingWorkspaceSnapshot(activeCompanyId);
  const journalNumberById: Record<string, string> = {};
  for (const je of accountingSnap.journalEntries) {
    journalNumberById[je.id] = je.entry_number;
  }

  const glSummary = extractGlAssetSectionSummary(
    accountingSnap.accounts,
    accountingSnap.trialBalance.rows,
    "1102"
  );

  const emptyReconciliation = reconcileAssetSubLedgerToGl({
    subLedgerGrossCost: "0.0000",
    subLedgerAccumulatedCharge: "0.0000",
    subLedgerAccumulatedImpairment: "0.0000",
    glGrossCost: glSummary.glGrossCost,
    glAccumulatedCharge: glSummary.glAccumulatedCharge,
    glAccumulatedImpairment: glSummary.glAccumulatedImpairment,
  });

  if (!activeCompanyId) {
    return {
      tablesReady: true,
      migrationSql: null,
      assets: [],
      events: [],
      accounts: accountingSnap.accounts,
      fiscalPeriods: accountingSnap.fiscalPeriods,
      branches: accountingSnap.branches,
      departments: [],
      costCenters: accountingSnap.costCenters,
      projects: accountingSnap.projects,
      suppliers: [],
      glAccountBalances: glSummary.rows,
      reconciliation: emptyReconciliation,
      journalNumberById,
    };
  }

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase server client unavailable");
  }

  const [deptRes, suppRes, assetsRes, eventsRes] = await Promise.all([
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("suppliers")
      .select("id, code, name_ar, name_en")
      .eq("company_id", activeCompanyId)
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("intangible_assets")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("asset_code", { ascending: true }),
    supabase
      .from("intangible_asset_events")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("event_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const tablesMissing =
    isMissingTableError(assetsRes.error) || isMissingTableError(eventsRes.error);

  const assets = tablesMissing
    ? []
    : ((assetsRes.data ?? []) as IntangibleAssetRecord[]);
  const events = tablesMissing
    ? []
    : ((eventsRes.data ?? []) as IntangibleAssetEventRecord[]);

  let slGross = 0n;
  let slAccAmort = 0n;
  let slAccImp = 0n;
  for (const a of assets) {
    if (a.status === "disposed") continue;
    slGross += parseDecimalToBigInt(a.acquisition_cost, MONEY_DECIMALS);
    slAccAmort += parseDecimalToBigInt(a.accumulated_amortization, MONEY_DECIMALS);
    slAccImp += parseDecimalToBigInt(a.accumulated_impairment, MONEY_DECIMALS);
  }

  const reconciliation = reconcileAssetSubLedgerToGl({
    subLedgerGrossCost: formatBigIntToDecimal(slGross, MONEY_DECIMALS),
    subLedgerAccumulatedCharge: formatBigIntToDecimal(slAccAmort, MONEY_DECIMALS),
    subLedgerAccumulatedImpairment: formatBigIntToDecimal(slAccImp, MONEY_DECIMALS),
    glGrossCost: glSummary.glGrossCost,
    glAccumulatedCharge: glSummary.glAccumulatedCharge,
    glAccumulatedImpairment: glSummary.glAccumulatedImpairment,
  });

  return {
    tablesReady: !tablesMissing,
    migrationSql: tablesMissing ? readAssetsMigrationSql() : null,
    assets,
    events,
    accounts: accountingSnap.accounts,
    fiscalPeriods: accountingSnap.fiscalPeriods,
    branches: accountingSnap.branches,
    departments: (deptRes.data ?? []) as Department[],
    costCenters: accountingSnap.costCenters,
    projects: accountingSnap.projects,
    suppliers: (suppRes.data ?? []) as SupplierLite[],
    glAccountBalances: glSummary.rows,
    reconciliation,
    journalNumberById,
  };
}
