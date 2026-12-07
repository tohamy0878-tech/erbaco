import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import type {
  AccountClass,
  ChartOfAccountNode,
  JournalSourceModule,
  JournalStatus,
  NormalBalance,
} from "@/types/erp";

export interface JournalLineRecord {
  id: string;
  company_id: string;
  journal_entry_id: string;
  line_number: number;
  account_id: string;
  department_id: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  customer_id: string | null;
  supplier_id: string | null;
  description: string | null;
  transaction_currency: string;
  exchange_rate: string;
  transaction_debit: string;
  transaction_credit: string;
  base_debit: string;
  base_credit: string;
  reporting_debit: string;
  reporting_credit: string;
}

export interface JournalEntryRecord {
  id: string;
  company_id: string;
  branch_id: string | null;
  fiscal_year_id: string;
  fiscal_period_id: string;
  accounting_document_id: string | null;
  entry_number: string;
  idempotency_key: string | null;
  entry_date: string;
  posting_date: string;
  source_module: JournalSourceModule;
  reference_number: string | null;
  description_en: string;
  description_ar: string | null;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  total_transaction_debit: string;
  total_transaction_credit: string;
  total_base_debit: string;
  total_base_credit: string;
  status: JournalStatus;
  is_adjustment: boolean;
  reversed_entry_id: string | null;
  reversal_reason: string | null;
  created_by: string | null;
  approved_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  created_at: string;
  lines: JournalLineRecord[];
}

export interface ComputedTrialBalanceRow {
  account_id: string;
  account_code: string;
  name_en: string;
  name_ar: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  level: number;
  is_postable: boolean;
  opening_debit: string;
  opening_credit: string;
  period_debit: string;
  period_credit: string;
  closing_debit: string;
  closing_credit: string;
}

export interface ComputedTrialBalanceReport {
  rows: ComputedTrialBalanceRow[];
  totals: {
    opening_debit: string;
    opening_credit: string;
    period_debit: string;
    period_credit: string;
    closing_debit: string;
    closing_credit: string;
    isBalanced: boolean;
  };
}

export interface AccountStatementLineItem {
  line_id: string;
  journal_entry_id: string;
  entry_number: string;
  posting_date: string;
  reference_number: string | null;
  description: string;
  base_debit: string;
  base_credit: string;
  running_balance: string;
  running_side: "DR" | "CR" | "ZERO";
}

/**
 * Pure, deterministic Trial Balance and Account Statement computation engine
 * using exact BigInt fixed-point arithmetic (scale = 10^4).
 * Strictly filters by `company_id` and posted journal statuses ('posted' / 'reversed').
 */
export function computeLedgerReportsFromPostedJournals(
  accounts: ChartOfAccountNode[],
  journalEntries: JournalEntryRecord[],
  targetCompanyId?: string
): {
  trialBalance: ComputedTrialBalanceReport;
  accountStatementsByAccountId: Record<string, AccountStatementLineItem[]>;
} {
  const scopedAccounts = targetCompanyId
    ? accounts.filter((a) => a.company_id === targetCompanyId)
    : accounts;

  const postedEntries = journalEntries
    .filter(
      (je) =>
        (!targetCompanyId || je.company_id === targetCompanyId) &&
        (je.status === "posted" || je.status === "reversed")
    )
    .sort((a, b) => {
      const dateCmp = a.posting_date.localeCompare(b.posting_date);
      if (dateCmp !== 0) return dateCmp;
      return a.entry_number.localeCompare(b.entry_number);
    });

  const openingDebitMap = new Map<string, bigint>();
  const openingCreditMap = new Map<string, bigint>();
  const periodDebitMap = new Map<string, bigint>();
  const periodCreditMap = new Map<string, bigint>();
  const statementsMap: Record<string, AccountStatementLineItem[]> = {};
  const runningNetDebitMinusCreditMap = new Map<string, bigint>();

  for (const acc of scopedAccounts) {
    openingDebitMap.set(acc.id, 0n);
    openingCreditMap.set(acc.id, 0n);
    periodDebitMap.set(acc.id, 0n);
    periodCreditMap.set(acc.id, 0n);
    statementsMap[acc.id] = [];
    runningNetDebitMinusCreditMap.set(acc.id, 0n);
  }

  for (const je of postedEntries) {
    const isOpening =
      je.reference_number?.toUpperCase() === "OPENING-BALANCE" ||
      je.description_en.toUpperCase().startsWith("[OPENING]");

    for (const line of je.lines) {
      if (targetCompanyId && line.company_id !== targetCompanyId) {
        continue;
      }
      if (!openingDebitMap.has(line.account_id)) {
        continue;
      }

      const d = parseDecimalToBigInt(line.base_debit, MONEY_DECIMALS);
      const c = parseDecimalToBigInt(line.base_credit, MONEY_DECIMALS);

      if (isOpening) {
        openingDebitMap.set(
          line.account_id,
          (openingDebitMap.get(line.account_id) ?? 0n) + d
        );
        openingCreditMap.set(
          line.account_id,
          (openingCreditMap.get(line.account_id) ?? 0n) + c
        );
      } else {
        periodDebitMap.set(
          line.account_id,
          (periodDebitMap.get(line.account_id) ?? 0n) + d
        );
        periodCreditMap.set(
          line.account_id,
          (periodCreditMap.get(line.account_id) ?? 0n) + c
        );
      }

      const prevNet = runningNetDebitMinusCreditMap.get(line.account_id) ?? 0n;
      const nextNet = prevNet + d - c;
      runningNetDebitMinusCreditMap.set(line.account_id, nextNet);

      const absRunning = nextNet < 0n ? -nextNet : nextNet;
      const runningSide: "DR" | "CR" | "ZERO" =
        nextNet > 0n ? "DR" : nextNet < 0n ? "CR" : "ZERO";

      const list = statementsMap[line.account_id] ?? [];
      list.push({
        line_id: line.id,
        journal_entry_id: je.id,
        entry_number: je.entry_number,
        posting_date: je.posting_date,
        reference_number: je.reference_number,
        description: line.description || je.description_ar || je.description_en,
        base_debit: formatBigIntToDecimal(d, MONEY_DECIMALS),
        base_credit: formatBigIntToDecimal(c, MONEY_DECIMALS),
        running_balance: formatBigIntToDecimal(absRunning, MONEY_DECIMALS),
        running_side: runningSide,
      });
      statementsMap[line.account_id] = list;
    }
  }

  let totalOpDebit = 0n;
  let totalOpCredit = 0n;
  let totalPerDebit = 0n;
  let totalPerCredit = 0n;
  let totalCloseDebit = 0n;
  let totalCloseCredit = 0n;

  const sortedAccounts = [...scopedAccounts].sort((a, b) =>
    a.account_code.localeCompare(b.account_code)
  );

  const rows: ComputedTrialBalanceRow[] = sortedAccounts.map((acc) => {
    const opD = openingDebitMap.get(acc.id) ?? 0n;
    const opC = openingCreditMap.get(acc.id) ?? 0n;
    const perD = periodDebitMap.get(acc.id) ?? 0n;
    const perC = periodCreditMap.get(acc.id) ?? 0n;

    const net = opD + perD - (opC + perC);
    const closeD = net > 0n ? net : 0n;
    const closeC = net < 0n ? -net : 0n;

    if (acc.is_postable) {
      totalOpDebit += opD;
      totalOpCredit += opC;
      totalPerDebit += perD;
      totalPerCredit += perC;
      totalCloseDebit += closeD;
      totalCloseCredit += closeC;
    }

    return {
      account_id: acc.id,
      account_code: acc.account_code,
      name_en: acc.name_en,
      name_ar: acc.name_ar,
      account_class: acc.account_class,
      normal_balance: acc.normal_balance,
      level: acc.level,
      is_postable: acc.is_postable,
      opening_debit: formatBigIntToDecimal(opD, MONEY_DECIMALS),
      opening_credit: formatBigIntToDecimal(opC, MONEY_DECIMALS),
      period_debit: formatBigIntToDecimal(perD, MONEY_DECIMALS),
      period_credit: formatBigIntToDecimal(perC, MONEY_DECIMALS),
      closing_debit: formatBigIntToDecimal(closeD, MONEY_DECIMALS),
      closing_credit: formatBigIntToDecimal(closeC, MONEY_DECIMALS),
    };
  });

  return {
    trialBalance: {
      rows,
      totals: {
        opening_debit: formatBigIntToDecimal(totalOpDebit, MONEY_DECIMALS),
        opening_credit: formatBigIntToDecimal(totalOpCredit, MONEY_DECIMALS),
        period_debit: formatBigIntToDecimal(totalPerDebit, MONEY_DECIMALS),
        period_credit: formatBigIntToDecimal(totalPerCredit, MONEY_DECIMALS),
        closing_debit: formatBigIntToDecimal(totalCloseDebit, MONEY_DECIMALS),
        closing_credit: formatBigIntToDecimal(totalCloseCredit, MONEY_DECIMALS),
        isBalanced:
          totalOpDebit === totalOpCredit &&
          totalPerDebit === totalPerCredit &&
          totalCloseDebit === totalCloseCredit,
      },
    },
    accountStatementsByAccountId: statementsMap,
  };
}
