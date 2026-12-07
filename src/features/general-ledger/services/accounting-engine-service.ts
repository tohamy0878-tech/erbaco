import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  computeLedgerReportsFromPostedJournals,
  type AccountStatementLineItem,
  type ComputedTrialBalanceReport,
  type ComputedTrialBalanceRow,
  type JournalEntryRecord,
  type JournalLineRecord,
} from "@/lib/accounting/ledger-reports";
import type {
  Branch,
  ChartOfAccountNode,
  CostCenter,
  Currency,
  ErpProject,
  FiscalPeriod,
  FiscalYear,
} from "@/types/erp";

export {
  computeLedgerReportsFromPostedJournals,
  type AccountStatementLineItem,
  type ComputedTrialBalanceReport,
  type ComputedTrialBalanceRow,
  type JournalEntryRecord,
  type JournalLineRecord,
};

export interface AuditLogRecord {
  id: string;
  company_id: string;
  actor_user_id: string | null;
  table_name: string;
  record_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  idempotency_key: string | null;
  created_at: string;
}

export interface AccountingWorkspaceSnapshot {
  accounts: ChartOfAccountNode[];
  journalEntries: JournalEntryRecord[];
  fiscalYears: FiscalYear[];
  fiscalPeriods: FiscalPeriod[];
  branches: Branch[];
  costCenters: CostCenter[];
  projects: ErpProject[];
  currencies: Currency[];
  auditLogs: AuditLogRecord[];
  trialBalance: ComputedTrialBalanceReport;
  accountStatementsByAccountId: Record<string, AccountStatementLineItem[]>;
}

/**
 * Loads all General Accounting data for the active company and computes real-time
 * Trial Balance and Account Statements.
 */
export async function getAccountingWorkspaceSnapshot(
  activeCompanyId: string | null
): Promise<AccountingWorkspaceSnapshot> {
  const emptyResult: AccountingWorkspaceSnapshot = {
    accounts: [],
    journalEntries: [],
    fiscalYears: [],
    fiscalPeriods: [],
    branches: [],
    costCenters: [],
    projects: [],
    currencies: [],
    auditLogs: [],
    trialBalance: {
      rows: [],
      totals: {
        opening_debit: "0.0000",
        opening_credit: "0.0000",
        period_debit: "0.0000",
        period_credit: "0.0000",
        closing_debit: "0.0000",
        closing_credit: "0.0000",
        isBalanced: true,
      },
    },
    accountStatementsByAccountId: {},
  };

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) return emptyResult;

  if (!activeCompanyId) {
    const { data: currRows } = await supabase
      .from("currencies")
      .select("code, name_en, name_ar, symbol, decimal_places, is_active")
      .eq("is_active", true)
      .order("code");

    return { ...emptyResult, currencies: (currRows ?? []) as Currency[] };
  }

  const [
    currRes,
    coaRes,
    jeRes,
    jelRes,
    fyRes,
    fpRes,
    branchRes,
    ccRes,
    projRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from("currencies")
      .select("code, name_en, name_ar, symbol, decimal_places, is_active")
      .eq("is_active", true)
      .order("code"),
    supabase
      .from("chart_of_accounts")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("account_code", { ascending: true }),
    supabase
      .from("journal_entries")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("posting_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("journal_entry_lines")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("line_number", { ascending: true }),
    supabase
      .from("fiscal_years")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("start_date", { ascending: false }),
    supabase
      .from("fiscal_periods")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("period_number", { ascending: true }),
    supabase
      .from("branches")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code", { ascending: true }),
    supabase
      .from("cost_centers")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code", { ascending: true }),
    supabase
      .from("projects")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code", { ascending: true }),
    supabase
      .from("audit_logs")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const accounts = (coaRes.data ?? []) as ChartOfAccountNode[];
  const rawEntries = (jeRes.data ?? []) as Omit<JournalEntryRecord, "lines">[];
  const rawLines = (jelRes.data ?? []) as JournalLineRecord[];

  const linesByEntryId = new Map<string, JournalLineRecord[]>();
  for (const line of rawLines) {
    const arr = linesByEntryId.get(line.journal_entry_id) ?? [];
    arr.push(line);
    linesByEntryId.set(line.journal_entry_id, arr);
  }

  const journalEntries: JournalEntryRecord[] = rawEntries.map((je) => ({
    ...je,
    lines: linesByEntryId.get(je.id) ?? [],
  }));

  const { trialBalance, accountStatementsByAccountId } =
    computeLedgerReportsFromPostedJournals(
      accounts,
      journalEntries,
      activeCompanyId
    );

  return {
    accounts,
    journalEntries,
    fiscalYears: (fyRes.data ?? []) as FiscalYear[],
    fiscalPeriods: (fpRes.data ?? []) as FiscalPeriod[],
    branches: (branchRes.data ?? []) as Branch[],
    costCenters: (ccRes.data ?? []) as CostCenter[],
    projects: (projRes.data ?? []) as ErpProject[],
    currencies: (currRes.data ?? []) as Currency[],
    auditLogs: (auditRes.data ?? []) as AuditLogRecord[],
    trialBalance,
    accountStatementsByAccountId,
  };
}
