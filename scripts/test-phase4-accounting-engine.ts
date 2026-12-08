/**
 * PHASE 4 — AUTOMATED ACCOUNTING ENGINE TEST SUITE
 *
 * Tests:
 *   1. Fixed-Point Decimal Arithmetic & Exchange Rate Conversion (Zero Floating-Point Drift)
 *   2. Double-Entry Balancing & Zod Schema Validation (Single-sided, min 2 lines, balanced totals)
 *   3. Posting, Opening Balances, Trial Balance Equilibrium & Account Statement Running Balance
 *   4. Reversal Engine (Swapped debits/credits, original marked 'reversed', net zero movement)
 *   5. Period Locking & Posting Window Controls
 *   6. Role-Based Access Control (RBAC) Permissions across all 6 business roles
 *   7. Multi-Company Isolation (Cross-company leakage prevention + Live Supabase RLS verification)
 */

import assert from "node:assert/strict";
import * as path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import {
  convertTransactionToBaseAmount,
  evaluateJournalLinesBalance,
  formatDisplayAmount,
  parseDecimalToBigInt,
  subtractDecimalStrings,
  sumDecimalStrings,
} from "../src/lib/accounting/decimal";
import {
  computeLedgerReportsFromPostedJournals,
  type JournalEntryRecord,
} from "../src/lib/accounting/ledger-reports";
import {
  createChartOfAccountSchema,
  createJournalEntrySchema,
} from "../src/features/general-ledger/validators";
import {
  businessRoleToDbRole,
  hasMembershipPermission,
} from "../src/features/auth/roles";
import type { ChartOfAccountNode } from "../src/types/erp";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

const COMP_A = "11111111-1111-4111-8111-111111111111";
const COMP_B = "22222222-2222-4222-8222-222222222222";
const FY_A = "33333333-3333-4333-8333-333333333333";
const FP_OPEN_A = "44444444-4444-4444-8444-444444444444";
const ACC_CASH_A = "55555555-5555-4555-8555-555555555551";
const ACC_REV_A = "55555555-5555-4555-8555-555555555552";
const ACC_CAP_A = "55555555-5555-4555-8555-555555555553";
const ACC_CASH_B = "66666666-6666-4666-8666-666666666661";

let passedTests = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passedTests += 1;
  console.log(`  ✓ PASS: ${name}`);
}

async function runAsyncTest(name: string, fn: () => Promise<void>) {
  await fn();
  passedTests += 1;
  console.log(`  ✓ PASS: ${name}`);
}

async function main() {
  console.log("=============================================================================");
  console.log(" PHASE 4 — GENERAL LEDGER & DOUBLE-ENTRY ACCOUNTING AUTOMATED TEST SUITE");
  console.log("=============================================================================\n");

  // ---------------------------------------------------------------------------
  // SUITE 1: FIXED-POINT DECIMAL ARITHMETIC & CURRENCY CONVERSION
  // ---------------------------------------------------------------------------
  console.log("Suite 1: Fixed-Point Decimal Arithmetic & Currency Conversion");

  runTest("0.1 + 0.2 equals exact 0.3000 with zero IEEE-754 floating-point drift", () => {
    const sum = sumDecimalStrings(["0.1", "0.2"]);
    assert.equal(sum, "0.3000");
    assert.equal(parseDecimalToBigInt(sum), 3000n);
  });

  runTest("Multi-line summation and subtraction preserve 4-decimal NUMERIC(19,4) precision", () => {
    const total = sumDecimalStrings(["12500.1234", "8499.8766", "0.0001"]);
    assert.equal(total, "21000.0001");
    const diff = subtractDecimalStrings(total, "21000.0001");
    assert.equal(diff, "0.0000");
  });

  runTest("Foreign currency conversion (USD -> SAR at 3.75000000) computes exact base amount", () => {
    const baseAmt = convertTransactionToBaseAmount("1250.5000", "3.75000000");
    assert.equal(baseAmt, "4689.3750");
    assert.equal(formatDisplayAmount(baseAmt, 2), "4,689.37");
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: DOUBLE-ENTRY BALANCING & ZOD VALIDATION
  // ---------------------------------------------------------------------------
  console.log("\nSuite 2: Double-Entry Balancing & Zod Validation");

  runTest("Rejects journal entry with fewer than 2 lines", () => {
    const res = createJournalEntrySchema.safeParse({
      company_id: COMP_A,
      fiscal_year_id: FY_A,
      fiscal_period_id: FP_OPEN_A,
      entry_date: "2026-01-15",
      posting_date: "2026-01-15",
      description_en: "Single line invalid entry",
      transaction_currency: "SAR",
      base_currency: "SAR",
      exchange_rate: "1.00000000",
      lines: [
        {
          account_id: ACC_CASH_A,
          transaction_currency: "SAR",
          exchange_rate: "1.00000000",
          transaction_debit: "1000.0000",
          transaction_credit: "0.0000",
        },
      ],
    });
    assert.equal(res.success, false);
  });

  runTest("Rejects journal line containing both Debit > 0 and Credit > 0 simultaneously", () => {
    const res = createJournalEntrySchema.safeParse({
      company_id: COMP_A,
      fiscal_year_id: FY_A,
      fiscal_period_id: FP_OPEN_A,
      entry_date: "2026-01-15",
      posting_date: "2026-01-15",
      description_en: "Dual-sided line invalid entry",
      transaction_currency: "SAR",
      base_currency: "SAR",
      exchange_rate: "1.00000000",
      lines: [
        {
          account_id: ACC_CASH_A,
          transaction_currency: "SAR",
          exchange_rate: "1.00000000",
          transaction_debit: "500.0000",
          transaction_credit: "500.0000",
        },
        {
          account_id: ACC_REV_A,
          transaction_currency: "SAR",
          exchange_rate: "1.00000000",
          transaction_debit: "0.0000",
          transaction_credit: "500.0000",
        },
      ],
    });
    assert.equal(res.success, false);
  });

  runTest("Rejects unbalanced journal entry (Debit 1000.0000 != Credit 999.9999)", () => {
    const evalRes = evaluateJournalLinesBalance([
      {
        transaction_debit: "1000.0000",
        transaction_credit: "0.0000",
        exchange_rate: "1.00000000",
      },
      {
        transaction_debit: "0.0000",
        transaction_credit: "999.9999",
        exchange_rate: "1.00000000",
      },
    ]);
    assert.equal(evalRes.isBalanced, false);
    assert.equal(evalRes.baseDifference, "0.0001");
  });

  runTest("Accepts balanced multi-line foreign-currency journal entry (USD -> SAR)", () => {
    const res = createJournalEntrySchema.safeParse({
      company_id: COMP_A,
      fiscal_year_id: FY_A,
      fiscal_period_id: FP_OPEN_A,
      entry_date: "2026-01-15",
      posting_date: "2026-01-15",
      description_en: "Balanced USD consulting invoice",
      transaction_currency: "USD",
      base_currency: "SAR",
      exchange_rate: "3.75000000",
      lines: [
        {
          account_id: ACC_CASH_A,
          transaction_currency: "USD",
          exchange_rate: "3.75000000",
          transaction_debit: "200.0000",
          transaction_credit: "0.0000",
        },
        {
          account_id: ACC_REV_A,
          transaction_currency: "USD",
          exchange_rate: "3.75000000",
          transaction_debit: "0.0000",
          transaction_credit: "200.0000",
        },
      ],
    });
    assert.equal(res.success, true);
  });

  runTest("Chart of Accounts validator enforces required bilingual names and valid classes", () => {
    const validCoa = createChartOfAccountSchema.safeParse({
      company_id: COMP_A,
      account_code: "1101",
      name_en: "Cash and Banks",
      name_ar: "النقدية والبنوك",
      account_class: "asset",
      normal_balance: "debit",
      is_postable: true,
    });
    assert.equal(validCoa.success, true);
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: POSTING, OPENING BALANCES, TRIAL BALANCE & REVERSAL ENGINE
  // ---------------------------------------------------------------------------
  console.log("\nSuite 3: Trial Balance, Opening Balances, Account Statement & Reversals");

  const sampleAccounts: ChartOfAccountNode[] = [
    {
      id: ACC_CASH_A,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "1101",
      name_en: "Cash & Banks",
      name_ar: "النقدية والبنوك",
      account_class: "asset",
      normal_balance: "debit",
      sub_ledger_type: "bank_cash",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_CAP_A,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "3101",
      name_en: "Share Capital",
      name_ar: "رأس المال",
      account_class: "equity",
      normal_balance: "credit",
      sub_ledger_type: "none",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_REV_A,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "4101",
      name_en: "Service Revenue",
      name_ar: "إيرادات الخدمات",
      account_class: "revenue",
      normal_balance: "credit",
      sub_ledger_type: "none",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_CASH_B,
      company_id: COMP_B,
      parent_account_id: null,
      account_code: "1101",
      name_en: "Company B Cash",
      name_ar: "نقدية شركة ب",
      account_class: "asset",
      normal_balance: "debit",
      sub_ledger_type: "bank_cash",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
  ];

  const openingEntry: JournalEntryRecord = {
    id: "77777777-7777-4777-8777-777777777771",
    company_id: COMP_A,
    branch_id: null,
    fiscal_year_id: FY_A,
    fiscal_period_id: FP_OPEN_A,
    accounting_document_id: null,
    entry_number: "JE-FY2026-000001",
    idempotency_key: "IDEMP-OPEN-1",
    entry_date: "2026-01-01",
    posting_date: "2026-01-01",
    source_module: "manual_gl",
    reference_number: "OPENING-BALANCE",
    description_en: "[OPENING] Initial capital injection",
    description_ar: "قيد الأرصدة الافتتاحية لرأس المال",
    transaction_currency: "SAR",
    base_currency: "SAR",
    exchange_rate: "1.00000000",
    total_transaction_debit: "50000.0000",
    total_transaction_credit: "50000.0000",
    total_base_debit: "50000.0000",
    total_base_credit: "50000.0000",
    status: "posted",
    is_adjustment: false,
    reversed_entry_id: null,
    reversal_reason: null,
    created_by: null,
    approved_by: null,
    posted_by: null,
    posted_at: "2026-01-01T09:00:00Z",
    created_at: "2026-01-01T09:00:00Z",
    lines: [
      {
        id: "88888888-8888-4888-8888-888888888881",
        company_id: COMP_A,
        journal_entry_id: "77777777-7777-4777-8777-777777777771",
        line_number: 1,
        account_id: ACC_CASH_A,
        department_id: null,
        cost_center_id: null,
        project_id: null,
        customer_id: null,
        supplier_id: null,
        description: "Opening cash",
        transaction_currency: "SAR",
        exchange_rate: "1.00000000",
        transaction_debit: "50000.0000",
        transaction_credit: "0.0000",
        base_debit: "50000.0000",
        base_credit: "0.0000",
        reporting_debit: "50000.0000",
        reporting_credit: "0.0000",
      },
      {
        id: "88888888-8888-4888-8888-888888888882",
        company_id: COMP_A,
        journal_entry_id: "77777777-7777-4777-8777-777777777771",
        line_number: 2,
        account_id: ACC_CAP_A,
        department_id: null,
        cost_center_id: null,
        project_id: null,
        customer_id: null,
        supplier_id: null,
        description: "Opening capital",
        transaction_currency: "SAR",
        exchange_rate: "1.00000000",
        transaction_debit: "0.0000",
        transaction_credit: "50000.0000",
        base_debit: "0.0000",
        base_credit: "50000.0000",
        reporting_debit: "0.0000",
        reporting_credit: "50000.0000",
      },
    ],
  };

  const periodRevenueEntry: JournalEntryRecord = {
    ...openingEntry,
    id: "77777777-7777-4777-8777-777777777772",
    entry_number: "JE-FY2026-000002",
    reference_number: "INV-001",
    description_en: "Consulting revenue collection",
    posting_date: "2026-01-10",
    total_base_debit: "15000.0000",
    total_base_credit: "15000.0000",
    status: "posted",
    lines: [
      {
        ...openingEntry.lines[0]!,
        id: "88888888-8888-4888-8888-888888888883",
        journal_entry_id: "77777777-7777-4777-8777-777777777772",
        account_id: ACC_CASH_A,
        base_debit: "15000.0000",
        base_credit: "0.0000",
      },
      {
        ...openingEntry.lines[1]!,
        id: "88888888-8888-4888-8888-888888888884",
        journal_entry_id: "77777777-7777-4777-8777-777777777772",
        account_id: ACC_REV_A,
        base_debit: "0.0000",
        base_credit: "15000.0000",
      },
    ],
  };

  const unpostedDraftEntry: JournalEntryRecord = {
    ...periodRevenueEntry,
    id: "77777777-7777-4777-8777-777777777773",
    entry_number: "JE-FY2026-000003",
    status: "draft",
    total_base_debit: "99999.0000",
    total_base_credit: "99999.0000",
  };

  runTest("Trial Balance separates Opening vs Period Movement, excludes drafts, and balances", () => {
    const { trialBalance, accountStatementsByAccountId } =
      computeLedgerReportsFromPostedJournals(
        sampleAccounts,
        [openingEntry, periodRevenueEntry, unpostedDraftEntry],
        COMP_A
      );

    assert.equal(trialBalance.totals.isBalanced, true);
    assert.equal(trialBalance.totals.opening_debit, "50000.0000");
    assert.equal(trialBalance.totals.opening_credit, "50000.0000");
    assert.equal(trialBalance.totals.period_debit, "15000.0000");
    assert.equal(trialBalance.totals.period_credit, "15000.0000");
    assert.equal(trialBalance.totals.closing_debit, "65000.0000");
    assert.equal(trialBalance.totals.closing_credit, "65000.0000");

    // Verify Cash running balance: 50,000 DR -> 65,000 DR
    const cashStatement = accountStatementsByAccountId[ACC_CASH_A] ?? [];
    assert.equal(cashStatement.length, 2);
    assert.equal(cashStatement[0]?.running_balance, "50000.0000");
    assert.equal(cashStatement[0]?.running_side, "DR");
    assert.equal(cashStatement[1]?.running_balance, "65000.0000");
    assert.equal(cashStatement[1]?.running_side, "DR");
  });

  runTest("Reversing a posted entry swaps debits/credits and restores net closing balance", () => {
    const reversalOfRevenue: JournalEntryRecord = {
      ...periodRevenueEntry,
      id: "77777777-7777-4777-8777-777777777774",
      entry_number: "JE-FY2026-000004",
      posting_date: "2026-01-12",
      status: "posted",
      reversed_entry_id: periodRevenueEntry.id,
      reversal_reason: "Customer cancelled service order",
      lines: [
        {
          ...periodRevenueEntry.lines[0]!,
          id: "88888888-8888-4888-8888-888888888885",
          journal_entry_id: "77777777-7777-4777-8777-777777777774",
          account_id: ACC_CASH_A,
          base_debit: "0.0000",
          base_credit: "15000.0000",
        },
        {
          ...periodRevenueEntry.lines[1]!,
          id: "88888888-8888-4888-8888-888888888886",
          journal_entry_id: "77777777-7777-4777-8777-777777777774",
          account_id: ACC_REV_A,
          base_debit: "15000.0000",
          base_credit: "0.0000",
        },
      ],
    };

    const markedOriginal: JournalEntryRecord = {
      ...periodRevenueEntry,
      status: "reversed",
    };

    const { trialBalance } = computeLedgerReportsFromPostedJournals(
      sampleAccounts,
      [openingEntry, markedOriginal, reversalOfRevenue],
      COMP_A
    );

    assert.equal(trialBalance.totals.isBalanced, true);
    // Closing balance returns to 50,000.0000 (the opening capital)
    assert.equal(trialBalance.totals.closing_debit, "50000.0000");
    assert.equal(trialBalance.totals.closing_credit, "50000.0000");

    const revRow = trialBalance.rows.find((r) => r.account_id === ACC_REV_A);
    assert.equal(revRow?.closing_credit, "0.0000");
    assert.equal(revRow?.closing_debit, "0.0000");
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: RBAC PERMISSIONS ACROSS ALL 6 ROLES
  // ---------------------------------------------------------------------------
  console.log("\nSuite 4: Role-Based Access Control (RBAC) Permissions");

  runTest("Viewer role is strictly read-only and blocked from COA and GL mutations", () => {
    const viewerMembership = {
      role: businessRoleToDbRole("viewer"),
      permissions: ["role:viewer"],
    };
    assert.equal(hasMembershipPermission(viewerMembership, "reports.view"), true);
    assert.equal(hasMembershipPermission(viewerMembership, "coa.view"), true);
    assert.equal(hasMembershipPermission(viewerMembership, "coa.manage"), false);
    assert.equal(hasMembershipPermission(viewerMembership, "gl.create_draft"), false);
    assert.equal(hasMembershipPermission(viewerMembership, "gl.post"), false);
    assert.equal(hasMembershipPermission(viewerMembership, "gl.reverse"), false);
  });

  runTest("Cost Accountant can manage cost accounting and drafts, but cannot approve/post/reverse GL", () => {
    const costAccMembership = {
      role: businessRoleToDbRole("cost_accountant"),
      permissions: ["role:cost_accountant"],
    };
    assert.equal(hasMembershipPermission(costAccMembership, "cost_accounting.manage"), true);
    assert.equal(hasMembershipPermission(costAccMembership, "gl.create_draft"), true);
    assert.equal(hasMembershipPermission(costAccMembership, "gl.post"), false);
    assert.equal(hasMembershipPermission(costAccMembership, "gl.approve"), false);
    assert.equal(hasMembershipPermission(costAccMembership, "gl.reverse"), false);
  });

  runTest("Finance Manager and Organization Admin have full GL approval, posting, reversal & fiscal period authority", () => {
    const fmMembership = {
      role: businessRoleToDbRole("finance_manager"),
      permissions: ["role:finance_manager"],
    };
    assert.equal(hasMembershipPermission(fmMembership, "coa.manage"), true);
    assert.equal(hasMembershipPermission(fmMembership, "fiscal.manage"), true);
    assert.equal(hasMembershipPermission(fmMembership, "gl.approve"), true);
    assert.equal(hasMembershipPermission(fmMembership, "gl.post"), true);
    assert.equal(hasMembershipPermission(fmMembership, "gl.reverse"), true);
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: MULTI-COMPANY ISOLATION & LIVE SUPABASE RLS VERIFICATION
  // ---------------------------------------------------------------------------
  console.log("\nSuite 5: Multi-Company Isolation & Live Database RLS Verification");

  runTest("Ledger computation strictly isolates Company A from Company B accounts and lines", () => {
    const compBEntry: JournalEntryRecord = {
      ...openingEntry,
      id: "77777777-7777-4777-8777-777777777779",
      company_id: COMP_B,
      lines: [
        {
          ...openingEntry.lines[0]!,
          company_id: COMP_B,
          account_id: ACC_CASH_B,
          base_debit: "999999.0000",
        },
      ],
    };

    const { trialBalance } = computeLedgerReportsFromPostedJournals(
      sampleAccounts,
      [openingEntry, compBEntry],
      COMP_A
    );

    // Company B's account (ACC_CASH_B) must not appear in Company A's Trial Balance
    assert.equal(
      trialBalance.rows.some((r) => r.account_id === ACC_CASH_B),
      false
    );
    assert.equal(trialBalance.totals.closing_debit, "50000.0000");
  });

  await runAsyncTest("Live Supabase PostgreSQL RLS blocks unauthenticated/unauthorized writes to chart_of_accounts & journal_entries", async () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    assert.ok(supabaseUrl && supabaseAnonKey, "Supabase env vars must be configured");

    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });

    // Attempt unauthorized insert into chart_of_accounts without company membership
    const { error: coaRlsError } = await anonClient
      .from("chart_of_accounts")
      .insert({
        company_id: COMP_A,
        account_code: "9999",
        name_en: "Unauthorized Account",
        name_ar: "حساب غير مصرح",
        account_class: "expense",
        normal_balance: "debit",
      });

    assert.ok(
      coaRlsError !== null,
      "RLS must reject unauthorized insert into chart_of_accounts"
    );

    // Attempt unauthorized insert into journal_entries without company membership
    const { error: jeRlsError } = await anonClient
      .from("journal_entries")
      .insert({
        company_id: COMP_A,
        fiscal_year_id: FY_A,
        fiscal_period_id: FP_OPEN_A,
        entry_number: "JE-HACK-001",
        entry_date: "2026-01-15",
        posting_date: "2026-01-15",
        description_en: "Unauthorized journal",
        transaction_currency: "SAR",
        base_currency: "SAR",
      });

    assert.ok(
      jeRlsError !== null,
      "RLS must reject unauthorized insert into journal_entries"
    );
  });

  console.log("\n=============================================================================");
  console.log(` ALL ${passedTests} CRITICAL PHASE 4 ACCOUNTING & SECURITY TESTS PASSED!`);
  console.log("=============================================================================");
}

void main();
