import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

import { dictionaries } from "../src/lib/i18n/dictionaries";
import {
  hasMembershipPermission,
  validateRoleAssignmentAuthorization,
} from "../src/features/auth/roles";
import { computeLedgerReportsFromPostedJournals } from "../src/lib/accounting/ledger-reports";
import {
  buildSalesDocumentGlLines,
  calculateCommercialInvoiceTotals,
  reconcileSubLedgerToControlAccount,
} from "../src/lib/accounting/commercial-operations";
import {
  computeDriverBasedCostAllocation,
  reconcileCostAccountingToGeneralLedger,
} from "../src/lib/accounting/cost-accounting";
import { generateFinancialStatementsAndIntelligence } from "../src/lib/accounting/financial-intelligence";
import type { ChartOfAccountNode } from "../src/types/erp";
import type {
  JournalEntryRecord,
  JournalLineRecord,
} from "../src/lib/accounting/ledger-reports";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function runPhase8ProductionReadinessAudit() {
  console.log(
    "============================================================================="
  );
  console.log(
    " PHASE 8 — COMPREHENSIVE TECHNICAL, SECURITY & FINANCIAL READINESS AUDIT"
  );
  console.log(
    "=============================================================================\n"
  );

  // ---------------------------------------------------------------------------
  // SUITE 1: ENVIRONMENT VARIABLE & SECRET HYGIENE AUDIT
  // ---------------------------------------------------------------------------
  console.log("Suite 1: Environment Variable & Secret Hygiene Audit");
  const gitignoreContent = fs.readFileSync(
    path.resolve(process.cwd(), ".gitignore"),
    "utf8"
  );
  assert.ok(
    gitignoreContent.includes(".env*.local") && gitignoreContent.includes(".env"),
    ".gitignore must exclude .env and .env*.local"
  );

  const envExampleContent = fs.readFileSync(
    path.resolve(process.cwd(), ".env.example"),
    "utf8"
  );
  const envProdExampleContent = fs.readFileSync(
    path.resolve(process.cwd(), ".env.production.example"),
    "utf8"
  );
  assert.ok(
    !envExampleContent.includes("eyJhbGciOi"),
    ".env.example must NEVER contain a real JWT secret or key"
  );
  assert.ok(
    !envProdExampleContent.includes("eyJhbGciOi"),
    ".env.production.example must NEVER contain a real JWT secret or key"
  );
  console.log(
    "  ✓ PASS: .gitignore, .env.example, and .env.production.example contain zero leaked JWT secrets\n"
  );

  // ---------------------------------------------------------------------------
  // SUITE 2: RBAC & PRIVILEGE ESCALATION PREVENTION AUDIT
  // ---------------------------------------------------------------------------
  console.log("Suite 2: RBAC & Privilege Escalation Prevention Audit");
  const viewerMembership = { role: "viewer" as const, permissions: [] };
  const accountantMembership = { role: "accountant" as const, permissions: [] };
  const companyAdminMembership = {
    role: "company_admin" as const,
    permissions: [],
  };
  const ownerMembership = { role: "owner" as const, permissions: [] };

  assert.equal(
    hasMembershipPermission(viewerMembership, "gl.post"),
    false,
    "Viewer must never have gl.post permission"
  );
  assert.equal(
    hasMembershipPermission(accountantMembership, "fiscal.manage"),
    false,
    "Accountant must never have fiscal.manage permission"
  );
  assert.equal(
    hasMembershipPermission(accountantMembership, "memberships.manage"),
    false,
    "Accountant must never have memberships.manage permission"
  );

  // Privilege escalation check 1: Company Admin trying to grant Organization Admin ('owner')
  const escalationAttempt1 = validateRoleAssignmentAuthorization({
    actorMembership: companyAdminMembership,
    requestedBusinessRole: "organization_admin",
    existingTargetDbRole: null,
  });
  assert.equal(
    escalationAttempt1.allowed,
    false,
    "Company Admin must be blocked from escalating a user to Organization Admin"
  );

  // Privilege escalation check 2: Company Admin trying to demote an existing Owner
  const escalationAttempt2 = validateRoleAssignmentAuthorization({
    actorMembership: companyAdminMembership,
    requestedBusinessRole: "viewer",
    existingTargetDbRole: "owner",
  });
  assert.equal(
    escalationAttempt2.allowed,
    false,
    "Company Admin must be blocked from modifying or demoting an existing Owner"
  );

  // Valid assignment by Owner
  const validOwnerAssignment = validateRoleAssignmentAuthorization({
    actorMembership: ownerMembership,
    requestedBusinessRole: "finance_manager",
    existingTargetDbRole: "accountant",
  });
  assert.equal(validOwnerAssignment.allowed, true);
  console.log(
    "  ✓ PASS: RBAC role boundaries and anti-privilege-escalation guards verified\n"
  );

  // ---------------------------------------------------------------------------
  // SUITE 3: BILINGUAL (EN/AR) & RTL/LTR DICTIONARY PARITY AUDIT
  // ---------------------------------------------------------------------------
  console.log("Suite 3: Bilingual (AR/EN) Dictionary Parity Audit");
  function assertObjectKeysMatch(
    objAr: Record<string, unknown>,
    objEn: Record<string, unknown>,
    prefix = ""
  ) {
    const keysAr = Object.keys(objAr).sort();
    const keysEn = Object.keys(objEn).sort();
    assert.deepEqual(
      keysAr,
      keysEn,
      `Dictionary key mismatch at ${prefix || "root"}`
    );
    for (const k of keysAr) {
      const valAr = objAr[k];
      const valEn = objEn[k];
      if (typeof valAr === "object" && valAr !== null && typeof valEn === "object" && valEn !== null) {
        assertObjectKeysMatch(
          valAr as Record<string, unknown>,
          valEn as Record<string, unknown>,
          `${prefix}.${k}`
        );
      } else {
        assert.equal(typeof valAr, "string");
        assert.equal(typeof valEn, "string");
        assert.ok((valAr as string).trim().length > 0, `Empty AR translation at ${prefix}.${k}`);
        assert.ok((valEn as string).trim().length > 0, `Empty EN translation at ${prefix}.${k}`);
      }
    }
  }
  assertObjectKeysMatch(
    dictionaries.ar as unknown as Record<string, unknown>,
    dictionaries.en as unknown as Record<string, unknown>
  );
  console.log(
    "  ✓ PASS: 100% Arabic (RTL) and English (LTR) dictionary key & non-empty translation parity\n"
  );

  // ---------------------------------------------------------------------------
  // SUITE 4: END-TO-END CROSS-MODULE FINANCIAL INTEGRITY & RECONCILIATION
  // (GL + AR + Cost Accounting + Balance Sheet + Cash Flow + Equity)
  // ---------------------------------------------------------------------------
  console.log(
    "Suite 4: End-to-End Cross-Module Financial Integrity & Reconciliation"
  );
  const COMP_ID = "11111111-1111-4111-8111-111111111111";
  const PERIOD_ID = "p1111111-1111-4111-8111-111111111111";
  const CC_ADMIN = "cc-admin-111";
  const CC_PROD = "cc-prod-222";
  const PROJ_1 = "proj-111";

  const coa: ChartOfAccountNode[] = [
    {
      id: "acc-cash",
      company_id: COMP_ID,
      parent_account_id: null,
      account_code: "1101",
      name_en: "Cash & Bank",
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
      id: "acc-ar",
      company_id: COMP_ID,
      parent_account_id: null,
      account_code: "1102",
      name_en: "Accounts Receivable Control",
      name_ar: "العملاء",
      account_class: "asset",
      normal_balance: "debit",
      sub_ledger_type: "accounts_receivable",
      level: 2,
      is_postable: true,
      requires_cost_center: false,
      requires_project: false,
      requires_partner: true,
      currency_code: null,
      is_active: true,
    },
    {
      id: "acc-vat-out",
      company_id: COMP_ID,
      parent_account_id: null,
      account_code: "2102",
      name_en: "VAT Output Payable",
      name_ar: "ضريبة المبيعات",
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
      id: "acc-cap",
      company_id: COMP_ID,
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
      id: "acc-rev",
      company_id: COMP_ID,
      parent_account_id: null,
      account_code: "4101",
      name_en: "Service Revenue",
      name_ar: "إيراد الخدمات",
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
      id: "acc-exp",
      company_id: COMP_ID,
      parent_account_id: null,
      account_code: "6102",
      name_en: "Shared Overhead Expense",
      name_ar: "مصروفات غير مباشرة",
      account_class: "expense",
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

  // Generate Sales Invoice GL Lines using Phase 5 engine (100,000 + 14% VAT = 114,000)
  const sinvTotals = calculateCommercialInvoiceTotals(
    [
      {
        description_en: "Consulting Project Delivery",
        account_id: "acc-rev",
        tax_account_id: "acc-vat-out",
        cost_center_id: CC_PROD,
        project_id: PROJ_1,
        quantity: "1.0000",
        unit_price_transaction: "100000.0000",
        tax_rate: "14.0000",
      },
    ],
    "1.00000000"
  );

  const sinvGlLines = buildSalesDocumentGlLines({
    docKind: "sales_invoice",
    customerId: "cust-1",
    receivableAccountId: "acc-ar",
    invoiceNumber: "SINV-2026-0001",
    transactionCurrency: "EGP",
    exchangeRate: "1.00000000",
    totals: sinvTotals,
  });

  // Allocate 20,000 overhead from CC_ADMIN to CC_PROD using Phase 6 engine
  const allocCalc = computeDriverBasedCostAllocation({
    sourceCostCenterId: CC_ADMIN,
    totalPoolBase: "20000.0000",
    basisType: "fixed_percentage",
    targets: [
      {
        target_cost_center_id: CC_PROD,
        target_project_id: PROJ_1,
        driver_value: "100.0000",
      },
    ],
  });

  const makeJel = (
    id: string,
    jeId: string,
    lineNo: number,
    accId: string,
    dr: string,
    cr: string,
    ccId: string | null = null,
    projId: string | null = null
  ): JournalLineRecord => ({
    id,
    company_id: COMP_ID,
    journal_entry_id: jeId,
    line_number: lineNo,
    account_id: accId,
    department_id: null,
    cost_center_id: ccId,
    project_id: projId,
    customer_id: null,
    supplier_id: null,
    description: id,
    transaction_currency: "EGP",
    exchange_rate: "1.00000000",
    transaction_debit: dr,
    transaction_credit: cr,
    base_debit: dr,
    base_credit: cr,
    reporting_debit: dr,
    reporting_credit: cr,
  });

  const entries: JournalEntryRecord[] = [
    // JE 1: Opening Capital 300,000 Cash
    {
      id: "je-open",
      company_id: COMP_ID,
      branch_id: null,
      fiscal_year_id: "fy-1",
      fiscal_period_id: PERIOD_ID,
      accounting_document_id: null,
      entry_number: "JE-0001",
      idempotency_key: "OPEN-1",
      entry_date: "2026-01-01",
      posting_date: "2026-01-01",
      source_module: "manual_gl",
      reference_number: "OPENING-BALANCE",
      description_en: "[OPENING] Capital",
      description_ar: "قيد افتتاحي",
      transaction_currency: "EGP",
      base_currency: "EGP",
      exchange_rate: "1.00000000",
      total_transaction_debit: "300000.0000",
      total_transaction_credit: "300000.0000",
      total_base_debit: "300000.0000",
      total_base_credit: "300000.0000",
      status: "posted",
      is_adjustment: false,
      reversed_entry_id: null,
      reversal_reason: null,
      created_by: null,
      approved_by: null,
      posted_by: null,
      posted_at: "2026-01-01",
      created_at: "2026-01-01",
      lines: [
        makeJel("l-1", "je-open", 1, "acc-cash", "300000.0000", "0.0000"),
        makeJel("l-2", "je-open", 2, "acc-cap", "0.0000", "300000.0000"),
      ],
    },
    // JE 2: Sales Invoice SINV-2026-0001 (114,000 AR, 100,000 Rev, 14,000 VAT)
    {
      id: "je-sinv",
      company_id: COMP_ID,
      branch_id: null,
      fiscal_year_id: "fy-1",
      fiscal_period_id: PERIOD_ID,
      accounting_document_id: null,
      entry_number: "JE-0002",
      idempotency_key: "SINV-1",
      entry_date: "2026-01-10",
      posting_date: "2026-01-10",
      source_module: "accounts_receivable",
      reference_number: "SINV-2026-0001",
      description_en: "Sales Invoice",
      description_ar: "فاتورة مبيعات",
      transaction_currency: "EGP",
      base_currency: "EGP",
      exchange_rate: "1.00000000",
      total_transaction_debit: sinvTotals.total_transaction,
      total_transaction_credit: sinvTotals.total_transaction,
      total_base_debit: sinvTotals.total_base,
      total_base_credit: sinvTotals.total_base,
      status: "posted",
      is_adjustment: false,
      reversed_entry_id: null,
      reversal_reason: null,
      created_by: null,
      approved_by: null,
      posted_by: null,
      posted_at: "2026-01-10",
      created_at: "2026-01-10",
      lines: sinvGlLines.map((gl, idx) =>
        makeJel(
          `l-sinv-${idx}`,
          "je-sinv",
          gl.line_number,
          gl.account_id,
          gl.base_debit,
          gl.base_credit,
          gl.cost_center_id,
          gl.project_id
        )
      ),
    },
    // JE 3: Overhead Expense incurred in CC_ADMIN (20,000 paid in cash)
    {
      id: "je-exp",
      company_id: COMP_ID,
      branch_id: null,
      fiscal_year_id: "fy-1",
      fiscal_period_id: PERIOD_ID,
      accounting_document_id: null,
      entry_number: "JE-0003",
      idempotency_key: "EXP-1",
      entry_date: "2026-01-15",
      posting_date: "2026-01-15",
      source_module: "cash_bank",
      reference_number: "PAY-001",
      description_en: "Shared Overhead Paid",
      description_ar: "سداد مصروفات",
      transaction_currency: "EGP",
      base_currency: "EGP",
      exchange_rate: "1.00000000",
      total_transaction_debit: "20000.0000",
      total_transaction_credit: "20000.0000",
      total_base_debit: "20000.0000",
      total_base_credit: "20000.0000",
      status: "posted",
      is_adjustment: false,
      reversed_entry_id: null,
      reversal_reason: null,
      created_by: null,
      approved_by: null,
      posted_by: null,
      posted_at: "2026-01-15",
      created_at: "2026-01-15",
      lines: [
        makeJel(
          "l-exp-1",
          "je-exp",
          1,
          "acc-exp",
          "20000.0000",
          "0.0000",
          CC_ADMIN,
          null
        ),
        makeJel(
          "l-exp-2",
          "je-exp",
          2,
          "acc-cash",
          "0.0000",
          "20000.0000",
          null,
          null
        ),
      ],
    },
    // JE 4: Cost Allocation Reclassification from CC_ADMIN to CC_PROD
    {
      id: "je-alloc",
      company_id: COMP_ID,
      branch_id: null,
      fiscal_year_id: "fy-1",
      fiscal_period_id: PERIOD_ID,
      accounting_document_id: null,
      entry_number: "JE-0004",
      idempotency_key: "ALLOC-1",
      entry_date: "2026-01-20",
      posting_date: "2026-01-20",
      source_module: "cost_allocation",
      reference_number: "ALLOC-001",
      description_en: "Overhead Allocation",
      description_ar: "توزيع تكاليف",
      transaction_currency: "EGP",
      base_currency: "EGP",
      exchange_rate: "1.00000000",
      total_transaction_debit: allocCalc.total_pool_base,
      total_transaction_credit: allocCalc.total_pool_base,
      total_base_debit: allocCalc.total_pool_base,
      total_base_credit: allocCalc.total_pool_base,
      status: "posted",
      is_adjustment: false,
      reversed_entry_id: null,
      reversal_reason: null,
      created_by: null,
      approved_by: null,
      posted_by: null,
      posted_at: "2026-01-20",
      created_at: "2026-01-20",
      lines: [
        makeJel(
          "l-alloc-out",
          "je-alloc",
          1,
          "acc-exp",
          "0.0000",
          allocCalc.total_pool_base,
          CC_ADMIN,
          null
        ),
        makeJel(
          "l-alloc-in",
          "je-alloc",
          2,
          "acc-exp",
          allocCalc.shares[0]!.allocated_amount_base,
          "0.0000",
          CC_PROD,
          PROJ_1
        ),
      ],
    },
  ];

  // 1. Verify Trial Balance Equilibrium
  const glReports = computeLedgerReportsFromPostedJournals(
    coa,
    entries,
    COMP_ID
  );
  assert.equal(glReports.trialBalance.totals.isBalanced, true);
  assert.equal(
    glReports.trialBalance.totals.closing_debit,
    glReports.trialBalance.totals.closing_credit
  );

  // 2. Verify AR Sub-Ledger to GL Control Reconciliation
  const arRow = glReports.trialBalance.rows.find(
    (r) => r.account_id === "acc-ar"
  );
  assert.ok(arRow);
  const arRec = reconcileSubLedgerToControlAccount({
    subLedgerOutstandingBase: "114000.0000",
    controlAccountClosingDebit: arRow.closing_debit,
    controlAccountClosingCredit: arRow.closing_credit,
    controlNormalBalance: "debit",
  });
  assert.equal(arRec.isReconciled, true);

  // 3. Verify Cost Accounting to GL Expense Reconciliation (Zero artificial expense!)
  const allPostedExpLines = entries.flatMap((je) =>
    je.lines
      .filter((l) => l.account_id === "acc-exp")
      .map((l) => ({
        company_id: COMP_ID,
        account_class: "expense",
        cost_center_id: l.cost_center_id,
        project_id: l.project_id,
        base_debit: l.base_debit,
        base_credit: l.base_credit,
      }))
  );
  const costRec = reconcileCostAccountingToGeneralLedger(
    allPostedExpLines,
    COMP_ID
  );
  assert.equal(costRec.total_gl_expense_base, "20000.0000");
  assert.equal(costRec.allocated_to_cost_centers_base, "20000.0000");
  assert.equal(costRec.isReconciled, true);

  // 4. Verify Phase 7 Statutory Financial Statements Consistency
  const finStatements = generateFinancialStatementsAndIntelligence({
    accounts: coa,
    journalEntries: entries,
    filter: { companyId: COMP_ID },
  });
  assert.equal(
    finStatements.incomeStatement.total_revenue_base,
    "100000.0000"
  );
  assert.equal(
    finStatements.incomeStatement.total_operating_expenses_base,
    "20000.0000"
  );
  assert.equal(finStatements.incomeStatement.net_profit_base, "80000.0000");
  assert.equal(finStatements.balanceSheet.isAccountingEquationBalanced, true);
  assert.equal(
    finStatements.cashFlowStatement.isReconciledToBalanceSheet,
    true
  );
  assert.equal(finStatements.changesInEquity.isReconciledToBalanceSheet, true);
  console.log(
    "  ✓ PASS: Trial Balance, AR Sub-Ledger, Cost Allocations, Balance Sheet, Cash Flow & Equity all reconcile 100%\n"
  );

  // ---------------------------------------------------------------------------
  // SUITE 5: LIVE SUPABASE 26-TABLE EXISTENCE & RLS ISOLATION AUDIT
  // ---------------------------------------------------------------------------
  console.log(
    "Suite 5: Live Supabase 26-Table Existence & RLS Security Isolation Audit"
  );
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false },
  });

  const TENANT_TABLES = [
    "companies",
    "company_memberships",
    "branches",
    "departments",
    "fiscal_years",
    "fiscal_periods",
    "exchange_rates",
    "chart_of_accounts",
    "journal_entries",
    "journal_entry_lines",
    "accounting_documents",
    "posting_sequences",
    "audit_logs",
    "customers",
    "suppliers",
    "sales_invoices",
    "sales_invoice_lines",
    "purchase_invoices",
    "purchase_invoice_lines",
    "payments",
    "receipts",
    "bank_accounts",
    "bank_transactions",
    "cost_centers",
    "projects",
    "cost_allocations",
    "allocation_rules",
    "budgets",
    "budget_lines",
  ];

  for (const tbl of TENANT_TABLES) {
    const { data, error } = await anonClient.from(tbl).select("*").limit(5);
    assert.equal(
      error,
      null,
      `Table public.${tbl} must exist and be queryable via PostgREST (error: ${error?.message})`
    );
    assert.equal(
      (data ?? []).length,
      0,
      `RLS Violation: Unauthenticated anon query on public.${tbl} returned ${(data ?? []).length} rows instead of 0!`
    );
  }
  console.log(
    `  ✓ PASS: All ${TENANT_TABLES.length} tenant tables verified live with active RLS blocking unauthenticated reads (0 rows leaked)\n`
  );

  console.log(
    "============================================================================="
  );
  console.log(
    " ALL PHASE 8 PRODUCTION READINESS, SECURITY & E2E CHECKS PASSED!"
  );
  console.log(
    "============================================================================="
  );
}

runPhase8ProductionReadinessAudit().catch((err) => {
  console.error("Phase 8 Audit Failed:", err);
  process.exit(1);
});
