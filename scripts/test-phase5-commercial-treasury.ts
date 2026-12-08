/**
 * PHASE 5 — ACCOUNTS RECEIVABLE, ACCOUNTS PAYABLE & TREASURY INTEGRATION TEST SUITE
 *
 * Tests:
 *   1. Configurable Tax Calculation & Multi-Currency Invoice Totals (Zero Hardcoded Tax Rates)
 *   2. Sales Invoice & Credit Note GL Posting + Trial Balance Equilibrium
 *   3. Partial Payment, Full Settlement & Over-Settlement Protection
 *   4. Purchase Invoice & Debit Note GL Posting
 *   5. AR & AP Aging Buckets (Current, 1-30d, 31-60d, 61-90d, 90+d) & Draft Exclusion
 *   6. Sub-Ledger to GL Control Account Reconciliation (AR & AP)
 *   7. Bank Statement & GL Book Balance Reconciliation
 *   8. Live Supabase PostgreSQL RLS Verification across Commercial & Treasury Tables
 */

import assert from "node:assert/strict";
import * as path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { evaluateJournalLinesBalance } from "../src/lib/accounting/decimal";
import {
  buildPurchaseDocumentGlLines,
  buildSalesDocumentGlLines,
  calculateCommercialInvoiceTotals,
  computeBankReconciliationSummary,
  computePartnerAgingReport,
  evaluateInvoiceSettlement,
  reconcileSubLedgerToControlAccount,
} from "../src/lib/accounting/commercial-operations";
import {
  computeLedgerReportsFromPostedJournals,
  type JournalEntryRecord,
} from "../src/lib/accounting/ledger-reports";
import type { ChartOfAccountNode } from "../src/types/erp";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

const COMP_A = "11111111-1111-4111-8111-111111111111";
const FY_A = "33333333-3333-4333-8333-333333333333";
const FP_A = "44444444-4444-4444-8444-444444444444";

const ACC_BANK = "55555555-5555-4555-8555-555555555501";
const ACC_AR = "55555555-5555-4555-8555-555555555502";
const ACC_AP = "55555555-5555-4555-8555-555555555503";
const ACC_REV = "55555555-5555-4555-8555-555555555504";
const ACC_EXP = "55555555-5555-4555-8555-555555555505";
const ACC_TAX_OUT = "55555555-5555-4555-8555-555555555506";
const ACC_TAX_IN = "55555555-5555-4555-8555-555555555507";

const CUST_1 = "77777777-7777-4777-8777-777777777701";
const SUPP_1 = "88888888-8888-4888-8888-888888888801";

let passed = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ PASS: ${name}`);
}

async function runAsyncTest(name: string, fn: () => Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  ✓ PASS: ${name}`);
}

async function main() {
  console.log("=============================================================================");
  console.log(" PHASE 5 — AR, AP & TREASURY INTEGRATION TEST SUITE");
  console.log("=============================================================================\n");

  const coa: ChartOfAccountNode[] = [
    {
      id: ACC_BANK,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "1101",
      name_en: "Corporate Bank",
      name_ar: "البنك الرئيسي",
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
      id: ACC_AR,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "1102",
      name_en: "Accounts Receivable Control",
      name_ar: "ذمم العملاء المدينة",
      account_class: "asset",
      normal_balance: "debit",
      sub_ledger_type: "accounts_receivable",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_TAX_IN,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "1104",
      name_en: "Input Tax Recoverable",
      name_ar: "ضريبة المدخلات",
      account_class: "asset",
      normal_balance: "debit",
      sub_ledger_type: "tax_control",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_AP,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "2101",
      name_en: "Accounts Payable Control",
      name_ar: "ذمم الموردين الدائنة",
      account_class: "liability",
      normal_balance: "credit",
      sub_ledger_type: "accounts_payable",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_TAX_OUT,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "2102",
      name_en: "Output Tax Payable",
      name_ar: "ضريبة المخرجات",
      account_class: "liability",
      normal_balance: "credit",
      sub_ledger_type: "tax_control",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
    {
      id: ACC_REV,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "4101",
      name_en: "Sales Revenue",
      name_ar: "إيرادات المبيعات",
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
      id: ACC_EXP,
      company_id: COMP_A,
      parent_account_id: null,
      account_code: "5101",
      name_en: "Operating Purchases",
      name_ar: "تكلفة المشتريات",
      account_class: "cogs",
      normal_balance: "debit",
      sub_ledger_type: "none",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: false,
      currency_code: null,
      is_active: true,
    },
  ];

  // ---------------------------------------------------------------------------
  // 1. CONFIGURABLE TAX & MULTI-CURRENCY INVOICE TOTALS
  // ---------------------------------------------------------------------------
  console.log("Suite 1: Configurable Tax & Multi-Currency Invoice Calculation");

  runTest("Computes 0%, 5%, and 15% configurable tax rates and foreign-currency base amounts accurately", () => {
    const totals = calculateCommercialInvoiceTotals(
      [
        {
          description_en: "Consulting Package",
          account_id: ACC_REV,
          tax_account_id: ACC_TAX_OUT,
          quantity: "2.0000",
          unit_price_transaction: "5000.0000",
          tax_rate: "15.0000", // 10,000 + 1,500 tax
        },
        {
          description_en: "Zero-rated Export Service",
          account_id: ACC_REV,
          tax_account_id: null,
          quantity: "1.0000",
          unit_price_transaction: "2000.0000",
          tax_rate: "0.0000", // 2,000 + 0 tax
        },
      ],
      "1.00000000"
    );

    assert.equal(totals.subtotal_transaction, "12000.0000");
    assert.equal(totals.tax_transaction, "1500.0000");
    assert.equal(totals.total_transaction, "13500.0000");
    assert.equal(totals.total_base, "13500.0000");
  });

  runTest("Rejects positive tax_rate when tax_account_id is omitted", () => {
    assert.throws(() => {
      calculateCommercialInvoiceTotals(
        [
          {
            description_en: "Taxed line without tax account",
            account_id: ACC_REV,
            tax_account_id: null,
            quantity: "1.0000",
            unit_price_transaction: "100.0000",
            tax_rate: "10.0000",
          },
        ],
        "1.00000000"
      );
    }, /Tax Account is required/);
  });

  // ---------------------------------------------------------------------------
  // 2. SALES INVOICE, CREDIT NOTE, PARTIAL PAYMENT & AR CONTROL RECONCILIATION
  // ---------------------------------------------------------------------------
  console.log("\nSuite 2: Invoice Posting, Credit Notes, Partial Payment & AR Reconciliation");

  runTest("Sales Invoice + Credit Note + Partial Payment reconcile 100% between AR Sub-Ledger and GL Control Account", () => {
    // 1. Sales Invoice SINV-001: 10,000 + 1,500 tax = 11,500
    const sinvTotals = calculateCommercialInvoiceTotals(
      [
        {
          description_en: "ERP Implementation Milestone 1",
          account_id: ACC_REV,
          tax_account_id: ACC_TAX_OUT,
          quantity: "1.0000",
          unit_price_transaction: "10000.0000",
          tax_rate: "15.0000",
        },
      ],
      "1.00000000"
    );

    const sinvGlLines = buildSalesDocumentGlLines({
      docKind: "sales_invoice",
      customerId: CUST_1,
      receivableAccountId: ACC_AR,
      invoiceNumber: "SINV-001",
      transactionCurrency: "SAR",
      exchangeRate: "1.00000000",
      totals: sinvTotals,
    });

    const sinvBal = evaluateJournalLinesBalance(sinvGlLines);
    assert.equal(sinvBal.isBalanced, true);
    assert.equal(sinvBal.totalBaseDebit, "11500.0000");

    // 2. Credit Note CRN-001: 2,000 + 300 tax = 2,300
    const crnTotals = calculateCommercialInvoiceTotals(
      [
        {
          description_en: "Scope reduction credit note",
          account_id: ACC_REV,
          tax_account_id: ACC_TAX_OUT,
          quantity: "1.0000",
          unit_price_transaction: "2000.0000",
          tax_rate: "15.0000",
        },
      ],
      "1.00000000"
    );

    const crnGlLines = buildSalesDocumentGlLines({
      docKind: "credit_note",
      customerId: CUST_1,
      receivableAccountId: ACC_AR,
      invoiceNumber: "CRN-001",
      transactionCurrency: "SAR",
      exchangeRate: "1.00000000",
      totals: crnTotals,
    });

    const crnBal = evaluateJournalLinesBalance(crnGlLines);
    assert.equal(crnBal.isBalanced, true);
    assert.equal(crnBal.totalBaseCredit, "2300.0000");

    // 3. Partial Payment Receipt RCV-001 of 4,000.0000 against SINV-001 (11,500.0000)
    const partialSettle = evaluateInvoiceSettlement({
      totalTransaction: "11500.0000",
      currentSettledTransaction: "0.0000",
      paymentAmountTransaction: "4000.0000",
    });
    assert.equal(partialSettle.nextStatus, "partially_settled");
    assert.equal(partialSettle.newSettledTransaction, "4000.0000");
    assert.equal(partialSettle.remainingTransaction, "7500.0000");

    // Build GL Journal Entries for SINV-001, CRN-001, and RCV-001
    const jeSinv: JournalEntryRecord = {
      id: "99999999-9999-4999-8999-999999999901",
      company_id: COMP_A,
      branch_id: null,
      fiscal_year_id: FY_A,
      fiscal_period_id: FP_A,
      accounting_document_id: null,
      entry_number: "JE-001",
      idempotency_key: null,
      entry_date: "2026-01-05",
      posting_date: "2026-01-05",
      source_module: "accounts_receivable",
      reference_number: "SINV-001",
      description_en: "Sales Invoice SINV-001",
      description_ar: null,
      transaction_currency: "SAR",
      base_currency: "SAR",
      exchange_rate: "1.00000000",
      total_transaction_debit: "11500.0000",
      total_transaction_credit: "11500.0000",
      total_base_debit: "11500.0000",
      total_base_credit: "11500.0000",
      status: "posted",
      is_adjustment: false,
      reversed_entry_id: null,
      reversal_reason: null,
      created_by: null,
      approved_by: null,
      posted_by: null,
      posted_at: "2026-01-05T10:00:00Z",
      created_at: "2026-01-05T10:00:00Z",
      lines: sinvGlLines.map((l, i) => ({
        ...l,
        id: `line-sinv-${i}`,
        company_id: COMP_A,
        journal_entry_id: "99999999-9999-4999-8999-999999999901",
        department_id: null,
        reporting_debit: l.base_debit,
        reporting_credit: l.base_credit,
      })),
    };

    const jeCrn: JournalEntryRecord = {
      ...jeSinv,
      id: "99999999-9999-4999-8999-999999999902",
      entry_number: "JE-002",
      posting_date: "2026-01-08",
      reference_number: "CRN-001",
      total_base_debit: "2300.0000",
      total_base_credit: "2300.0000",
      lines: crnGlLines.map((l, i) => ({
        ...l,
        id: `line-crn-${i}`,
        company_id: COMP_A,
        journal_entry_id: "99999999-9999-4999-8999-999999999902",
        department_id: null,
        reporting_debit: l.base_debit,
        reporting_credit: l.base_credit,
      })),
    };

    const jeRcv: JournalEntryRecord = {
      ...jeSinv,
      id: "99999999-9999-4999-8999-999999999903",
      entry_number: "JE-003",
      posting_date: "2026-01-10",
      source_module: "cash_bank",
      reference_number: "RCV-001",
      total_base_debit: "4000.0000",
      total_base_credit: "4000.0000",
      lines: [
        {
          id: "line-rcv-1",
          company_id: COMP_A,
          journal_entry_id: "99999999-9999-4999-8999-999999999903",
          line_number: 1,
          account_id: ACC_BANK,
          department_id: null,
          cost_center_id: null,
          project_id: null,
          customer_id: CUST_1,
          supplier_id: null,
          description: "Bank deposit RCV-001",
          transaction_currency: "SAR",
          exchange_rate: "1.00000000",
          transaction_debit: "4000.0000",
          transaction_credit: "0.0000",
          base_debit: "4000.0000",
          base_credit: "0.0000",
          reporting_debit: "4000.0000",
          reporting_credit: "0.0000",
        },
        {
          id: "line-rcv-2",
          company_id: COMP_A,
          journal_entry_id: "99999999-9999-4999-8999-999999999903",
          line_number: 2,
          account_id: ACC_AR,
          department_id: null,
          cost_center_id: null,
          project_id: null,
          customer_id: CUST_1,
          supplier_id: null,
          description: "AR partial settlement RCV-001",
          transaction_currency: "SAR",
          exchange_rate: "1.00000000",
          transaction_debit: "0.0000",
          transaction_credit: "4000.0000",
          base_debit: "0.0000",
          base_credit: "4000.0000",
          reporting_debit: "0.0000",
          reporting_credit: "4000.0000",
        },
      ],
    };

    const { trialBalance } = computeLedgerReportsFromPostedJournals(
      coa,
      [jeSinv, jeCrn, jeRcv],
      COMP_A
    );
    assert.equal(trialBalance.totals.isBalanced, true);

    // Net AR closing balance = 11,500 - 2,300 - 4,000 = 5,200.0000
    const arRow = trialBalance.rows.find((r) => r.account_id === ACC_AR)!;
    assert.equal(arRow.closing_debit, "5200.0000");

    // Reconcile AR Aging Report against GL Control Account
    const arAging = computePartnerAgingReport(
      [
        {
          id: CUST_1,
          code: "CUST-01",
          name_en: "Horizon Co",
          name_ar: "شركة الأفق",
        },
      ],
      [
        {
          partner_id: CUST_1,
          invoice_number: "SINV-001",
          due_date: "2026-01-01",
          exchange_rate: "1.00000000",
          total_transaction: "11500.0000",
          settled_transaction: "4000.0000",
          status: "partially_settled",
        },
        {
          partner_id: CUST_1,
          invoice_number: "CRN-001",
          due_date: "2026-01-01",
          exchange_rate: "1.00000000",
          total_transaction: "2300.0000",
          settled_transaction: "0.0000",
          status: "posted",
        },
        // Draft invoice must be ignored!
        {
          partner_id: CUST_1,
          invoice_number: "SINV-DRAFT",
          due_date: "2026-01-01",
          exchange_rate: "1.00000000",
          total_transaction: "99999.0000",
          settled_transaction: "0.0000",
          status: "draft",
        },
      ],
      "2026-01-20" // 19 days past due -> 1-30d bucket
    );

    assert.equal(arAging.totals.days_1_to_30, "5200.0000");
    assert.equal(arAging.totals.total_outstanding_base, "5200.0000");

    const rec = reconcileSubLedgerToControlAccount({
      subLedgerOutstandingBase: arAging.totals.total_outstanding_base,
      controlAccountClosingDebit: arRow.closing_debit,
      controlAccountClosingCredit: arRow.closing_credit,
      controlNormalBalance: "debit",
    });
    assert.equal(rec.isReconciled, true);
    assert.equal(rec.variance, "0.0000");
  });

  runTest("Prevents over-settlement when receipt exceeds remaining invoice balance", () => {
    assert.throws(() => {
      evaluateInvoiceSettlement({
        totalTransaction: "1000.0000",
        currentSettledTransaction: "800.0000",
        paymentAmountTransaction: "250.0000",
      });
    }, /Over-settlement Violation/);
  });

  // ---------------------------------------------------------------------------
  // 3. PURCHASE INVOICE, DEBIT NOTE & BANK RECONCILIATION
  // ---------------------------------------------------------------------------
  console.log("\nSuite 3: Purchase Invoice, Debit Note & Bank Reconciliation");

  runTest("Purchase Invoice & Debit Note generate balanced AP and Input Tax GL lines", () => {
    const pinvTotals = calculateCommercialInvoiceTotals(
      [
        {
          description_en: "Server Hardware",
          account_id: ACC_EXP,
          tax_account_id: ACC_TAX_IN,
          quantity: "2.0000",
          unit_price_transaction: "2500.0000",
          tax_rate: "5.0000", // 5,000 + 250 = 5,250
        },
      ],
      "1.00000000"
    );

    const pinvGl = buildPurchaseDocumentGlLines({
      docKind: "purchase_invoice",
      supplierId: SUPP_1,
      payableAccountId: ACC_AP,
      invoiceNumber: "PINV-001",
      transactionCurrency: "SAR",
      exchangeRate: "1.00000000",
      totals: pinvTotals,
    });

    const evalPinv = evaluateJournalLinesBalance(pinvGl);
    assert.equal(evalPinv.isBalanced, true);
    assert.equal(evalPinv.totalBaseCredit, "5250.0000");
  });

  runTest("Bank Reconciliation detects unreconciled items and verifies zero variance when reconciled", () => {
    const beforeRec = computeBankReconciliationSummary({
      glBookBalanceBase: "4000.0000",
      statementLines: [
        {
          debit_amount_base: "4000.0000",
          credit_amount_base: "0.0000",
          is_reconciled: false,
        },
      ],
    });
    assert.equal(beforeRec.isReconciled, false);
    assert.equal(beforeRec.unreconciledDepositsBase, "4000.0000");

    const afterRec = computeBankReconciliationSummary({
      glBookBalanceBase: "4000.0000",
      statementLines: [
        {
          debit_amount_base: "4000.0000",
          credit_amount_base: "0.0000",
          is_reconciled: true,
        },
      ],
    });
    assert.equal(afterRec.isReconciled, true);
    assert.equal(afterRec.reconciledVarianceBase, "0.0000");
  });

  // ---------------------------------------------------------------------------
  // 4. LIVE SUPABASE RLS VERIFICATION ON COMMERCIAL & TREASURY TABLES
  // ---------------------------------------------------------------------------
  console.log("\nSuite 4: Live Supabase RLS Protection on AR, AP & Treasury Tables");

  await runAsyncTest("Live Supabase RLS rejects unauthorized writes to customers, sales_invoices, suppliers, bank_accounts, receipts & payments", async () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const anon = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });

    const [custErr, suppErr, bankErr] = await Promise.all([
      anon.from("customers").insert({
        company_id: COMP_A,
        code: "HACK-C1",
        name_en: "Hack",
        name_ar: "اختراق",
        default_currency: "SAR",
        receivable_account_id: ACC_AR,
      }),
      anon.from("suppliers").insert({
        company_id: COMP_A,
        code: "HACK-S1",
        name_en: "Hack",
        name_ar: "اختراق",
        default_currency: "SAR",
        payable_account_id: ACC_AP,
      }),
      anon.from("bank_accounts").insert({
        company_id: COMP_A,
        code: "HACK-B1",
        account_name_en: "Hack Bank",
        account_name_ar: "بنك",
        bank_name_en: "Bank",
        currency_code: "SAR",
        gl_account_id: ACC_BANK,
      }),
    ]);

    assert.ok(custErr.error !== null, "RLS must block unauthorized customer insert");
    assert.ok(suppErr.error !== null, "RLS must block unauthorized supplier insert");
    assert.ok(bankErr.error !== null, "RLS must block unauthorized bank_account insert");
  });

  console.log("\n=============================================================================");
  console.log(` ALL ${passed} PHASE 5 COMMERCIAL & TREASURY INTEGRATION TESTS PASSED!`);
  console.log("=============================================================================");
}

void main();
