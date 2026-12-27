import type {
  AccountClass,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";
import {
  FINAL_APPROVED_COA,
  FINAL_APPROVED_COA_STATS,
} from "@/lib/accounting/final-approved-coa";

export interface MasterIfrsAccountSeed {
  account_code: string;
  legacy_code: string;
  parent_account_code: string | null;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  name_ar: string;
  name_en: string;
  account_type: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  sub_ledger_type: SubLedgerControlType;
  is_postable: boolean;
  is_active?: boolean;
  requires_cost_center?: boolean;
  requires_project?: boolean;
  statement_section: string;
  description_ar: string;
  approval_status?: string;
  decision_date?: string;
}

/**
 * OFFICIAL FINAL APPROVED CONSOLIDATED CHART OF ACCOUNTS (407 ACCOUNTS — CORRECTED REV2, CLASSES 1–5, LEVELS 1–6)
 * Source of truth: 01_COA_Master_Current.xlsx (IFMS Antigravity Design Package v0.1, Corrected Rev2)
 *                  synced to docs/coa/final_approved_chart_of_accounts.csv
 * - Class 1 (132 accounts): Assets (11 Non-Current + 12 Current, Levels 1–5, incl. 11019008 ↔ 550107 & 11019007 ↔ 550106)
 * - Class 2 (49 accounts):  Liabilities (21 Non-Current incl. 2108 + 22 Current, Levels 1–4)
 * - Class 3 (26 accounts):  Equity (3110–3116 Share Capital, Reserves, OCI, Retained Earnings, NCI)
 * - Class 4 (47 accounts):  Revenues & Gains (41–46 including 43/44 Contra Revenue & 4501 Rental Income)
 * - Class 5 (153 accounts): Cost of Revenue 51* (34 accounts, up to Level 6) + Expenses 5, 52*–58* (119 accounts, incl. 5706)
 */
export const FULL_MASTER_IFRS_COA: MasterIfrsAccountSeed[] =
  FINAL_APPROVED_COA.map((a) => ({
    account_code: a.account_code,
    legacy_code: a.account_code,
    parent_account_code: a.parent_account_code,
    level: a.level,
    name_ar: a.name_ar,
    name_en: a.name_en,
    account_type: a.is_contra
      ? a.account_class === "asset"
        ? "Contra Asset"
        : a.account_class === "revenue"
          ? "Contra Revenue"
          : "Contra Equity"
      : a.classification,
    account_class: a.account_class,
    normal_balance: a.normal_balance,
    sub_ledger_type: a.sub_ledger_type,
    is_postable: a.is_postable,
    is_active: a.is_active,
    requires_cost_center: a.requires_cost_center,
    requires_project: a.requires_project,
    statement_section: a.statement_section,
    description_ar: a.source_note,
    approval_status: a.approval_status,
    decision_date: a.decision_date,
  }));

export const MASTER_IFRS_ASSETS_COA: MasterIfrsAccountSeed[] =
  FULL_MASTER_IFRS_COA.filter((a) => a.account_class === "asset");

export const MASTER_IFRS_LIABILITIES_EQUITY_COA: MasterIfrsAccountSeed[] =
  FULL_MASTER_IFRS_COA.filter(
    (a) => a.account_class === "liability" || a.account_class === "equity"
  );

export const MASTER_IFRS_CLASSES_4_TO_5: MasterIfrsAccountSeed[] =
  FULL_MASTER_IFRS_COA.filter(
    (a) =>
      a.account_class === "revenue" ||
      a.account_class === "cogs" ||
      a.account_class === "expense"
  );

export const MASTER_IFRS_CLASSES_2_TO_5: MasterIfrsAccountSeed[] = [
  ...MASTER_IFRS_LIABILITIES_EQUITY_COA,
  ...MASTER_IFRS_CLASSES_4_TO_5,
];

export { FINAL_APPROVED_COA_STATS };
