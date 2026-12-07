import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  generateFinancialStatementsAndIntelligence,
  type EntityStandaloneSummaryInput,
} from "@/lib/accounting/financial-intelligence";
import {
  getAccountingWorkspaceSnapshot,
  type AccountingWorkspaceSnapshot,
  type JournalEntryRecord,
  type JournalLineRecord,
} from "@/features/general-ledger/services/accounting-engine-service";
import {
  getCostAccountingWorkspaceSnapshot,
  type CostAccountingWorkspaceSnapshot,
} from "@/features/cost-centers/services/cost-accounting-service";
import type { ChartOfAccountNode, CompanyMembership } from "@/types/erp";

export interface FinancialIntelligenceWorkspaceSnapshot {
  accountingSnapshot: AccountingWorkspaceSnapshot;
  costSnapshot: CostAccountingWorkspaceSnapshot;
  multiCompanySummaries: EntityStandaloneSummaryInput[];
  groupReportingCurrency: string;
}

/**
 * Loads the complete Financial Intelligence & Statutory Statements snapshot for the active company,
 * plus standalone financial summaries for all companies the user is authorized to view
 * so Controlled Group Consolidation operates on 100% real posted GL data.
 */
export async function getFinancialIntelligenceWorkspaceSnapshot(params: {
  activeCompanyId: string | null;
  memberships: CompanyMembership[];
}): Promise<FinancialIntelligenceWorkspaceSnapshot> {
  const { activeCompanyId, memberships } = params;

  const [accountingSnapshot, costSnapshot] = await Promise.all([
    getAccountingWorkspaceSnapshot(activeCompanyId),
    getCostAccountingWorkspaceSnapshot(activeCompanyId),
  ]);

  const activeMembership =
    memberships.find((m) => m.company_id === activeCompanyId) ??
    memberships[0] ??
    null;

  const groupReportingCurrency =
    activeMembership?.company?.base_currency ?? "EGP";

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase || memberships.length === 0) {
    return {
      accountingSnapshot,
      costSnapshot,
      multiCompanySummaries: [],
      groupReportingCurrency,
    };
  }

  const companyIds = memberships.map((m) => m.company_id);

  const [allCoaRes, allJeRes, allJelRes, fxRes] = await Promise.all([
    supabase
      .from("chart_of_accounts")
      .select("*")
      .in("company_id", companyIds)
      .order("account_code", { ascending: true }),
    supabase
      .from("journal_entries")
      .select("*")
      .in("company_id", companyIds)
      .in("status", ["posted", "reversed"]),
    supabase
      .from("journal_entry_lines")
      .select("*")
      .in("company_id", companyIds),
    supabase
      .from("exchange_rates")
      .select("*")
      .in("company_id", companyIds)
      .order("effective_date", { ascending: false }),
  ]);

  const allAccounts = (allCoaRes.data ?? []) as ChartOfAccountNode[];
  const rawEntries = (allJeRes.data ?? []) as Omit<JournalEntryRecord, "lines">[];
  const rawLines = (allJelRes.data ?? []) as JournalLineRecord[];
  const fxRates = (fxRes.data ?? []) as Array<{
    company_id: string;
    from_currency: string;
    to_currency: string;
    rate: string;
  }>;

  const linesByEntryId = new Map<string, JournalLineRecord[]>();
  for (const line of rawLines) {
    const list = linesByEntryId.get(line.journal_entry_id) ?? [];
    list.push(line);
    linesByEntryId.set(line.journal_entry_id, list);
  }

  const allEntries: JournalEntryRecord[] = rawEntries.map((je) => ({
    ...je,
    lines: linesByEntryId.get(je.id) ?? [],
  }));

  const multiCompanySummaries: EntityStandaloneSummaryInput[] = memberships
    .filter((m) => Boolean(m.company))
    .map((m) => {
      const comp = m.company!;
      const stmt = generateFinancialStatementsAndIntelligence({
        accounts: allAccounts,
        journalEntries: allEntries,
        filter: { companyId: comp.id },
      });

      const cogsBig = parseDecimalToBigInt(
        stmt.incomeStatement.total_cogs_base,
        MONEY_DECIMALS
      );
      const opExBig = parseDecimalToBigInt(
        stmt.incomeStatement.total_operating_expenses_base,
        MONEY_DECIMALS
      );
      const totalExpensesBase = formatBigIntToDecimal(
        cogsBig + opExBig,
        MONEY_DECIMALS
      );

      let translationRate = "1.00000000";
      if (comp.base_currency !== groupReportingCurrency) {
        const matchedFx = fxRates.find(
          (fx) =>
            fx.from_currency === comp.base_currency &&
            fx.to_currency === groupReportingCurrency
        );
        if (matchedFx?.rate) {
          translationRate = matchedFx.rate;
        }
      }

      return {
        company_id: comp.id,
        company_code: comp.code,
        company_name_en: comp.name_en,
        company_name_ar: comp.name_ar,
        base_currency: comp.base_currency,
        translation_rate_to_group: translationRate,
        assets_base: stmt.balanceSheet.total_assets_base,
        liabilities_base: stmt.balanceSheet.total_liabilities_base,
        equity_base: stmt.balanceSheet.total_equity_base,
        revenue_base: stmt.incomeStatement.total_revenue_base,
        expenses_base: totalExpensesBase,
      };
    });

  return {
    accountingSnapshot,
    costSnapshot,
    multiCompanySummaries,
    groupReportingCurrency,
  };
}
