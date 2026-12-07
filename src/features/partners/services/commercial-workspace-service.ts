import "server-only";

import { tryCreateSupabaseServerClient } from "@/lib/supabase/server";
import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  computeBankReconciliationSummary,
  computePartnerAgingReport,
  reconcileSubLedgerToControlAccount,
  type AgingReportSummary,
} from "@/lib/accounting/commercial-operations";
import { getAccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import type {
  ChartOfAccountNode,
  Currency,
  FiscalPeriod,
} from "@/types/erp";

export interface CustomerRecord {
  id: string;
  company_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  tax_number: string | null;
  email: string | null;
  phone: string | null;
  billing_address: string | null;
  default_currency: string;
  receivable_account_id: string;
  credit_limit: string;
  payment_terms_days: number;
  is_active: boolean;
}

export interface SupplierRecord {
  id: string;
  company_id: string;
  code: string;
  name_en: string;
  name_ar: string;
  tax_number: string | null;
  email: string | null;
  phone: string | null;
  remittance_address: string | null;
  default_currency: string;
  payable_account_id: string;
  payment_terms_days: number;
  is_active: boolean;
}

export interface SalesInvoiceRecord {
  id: string;
  company_id: string;
  fiscal_year_id: string;
  fiscal_period_id: string;
  customer_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  subtotal_transaction: string;
  tax_transaction: string;
  total_transaction: string;
  subtotal_base: string;
  tax_base: string;
  total_base: string;
  settled_transaction: string;
  status: string;
  posted_journal_entry_id: string | null;
  notes: string | null;
}

export interface PurchaseInvoiceRecord {
  id: string;
  company_id: string;
  fiscal_year_id: string;
  fiscal_period_id: string;
  supplier_id: string;
  invoice_number: string;
  supplier_reference_number: string | null;
  invoice_date: string;
  due_date: string;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  subtotal_transaction: string;
  tax_transaction: string;
  total_transaction: string;
  subtotal_base: string;
  tax_base: string;
  total_base: string;
  settled_transaction: string;
  status: string;
  posted_journal_entry_id: string | null;
  notes: string | null;
}

export interface BankAccountRecord {
  id: string;
  company_id: string;
  code: string;
  account_name_en: string;
  account_name_ar: string;
  bank_name_en: string;
  bank_name_ar: string | null;
  account_number: string | null;
  iban: string | null;
  currency_code: string;
  gl_account_id: string;
  is_active: boolean;
}

export interface BankTransactionRecord {
  id: string;
  company_id: string;
  bank_account_id: string;
  transaction_date: string;
  reference_number: string | null;
  description: string;
  transaction_currency: string;
  exchange_rate: string;
  debit_amount_transaction: string;
  credit_amount_transaction: string;
  debit_amount_base: string;
  credit_amount_base: string;
  is_reconciled: boolean;
  reconciled_journal_entry_id: string | null;
  reconciled_at: string | null;
}

export interface ReceiptRecord {
  id: string;
  company_id: string;
  customer_id: string;
  bank_account_id: string;
  sales_invoice_id: string | null;
  receipt_number: string;
  receipt_date: string;
  payment_method: string;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  amount_transaction: string;
  amount_base: string;
  status: string;
  posted_journal_entry_id: string | null;
}

export interface PaymentRecord {
  id: string;
  company_id: string;
  supplier_id: string;
  bank_account_id: string;
  purchase_invoice_id: string | null;
  payment_number: string;
  payment_date: string;
  payment_method: string;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  amount_transaction: string;
  amount_base: string;
  status: string;
  posted_journal_entry_id: string | null;
}

export interface PartnerStatementLine {
  doc_id: string;
  doc_number: string;
  doc_date: string;
  doc_type: string;
  debit_base: string;
  credit_base: string;
  running_balance_base: string;
  running_side: "DR" | "CR" | "ZERO";
}

export interface CommercialWorkspaceSnapshot {
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  salesInvoices: SalesInvoiceRecord[];
  purchaseInvoices: PurchaseInvoiceRecord[];
  bankAccounts: BankAccountRecord[];
  bankTransactions: BankTransactionRecord[];
  receipts: ReceiptRecord[];
  payments: PaymentRecord[];
  accounts: ChartOfAccountNode[];
  fiscalPeriods: FiscalPeriod[];
  currencies: Currency[];
  arAging: AgingReportSummary;
  apAging: AgingReportSummary;
  arReconciliation: {
    subLedgerBalance: string;
    glControlBalance: string;
    variance: string;
    isReconciled: boolean;
  };
  apReconciliation: {
    subLedgerBalance: string;
    glControlBalance: string;
    variance: string;
    isReconciled: boolean;
  };
  customerStatements: Record<string, PartnerStatementLine[]>;
  supplierStatements: Record<string, PartnerStatementLine[]>;
  bankReconciliations: Record<
    string,
    ReturnType<typeof computeBankReconciliationSummary>
  >;
}

export async function getCommercialWorkspaceSnapshot(
  activeCompanyId: string | null
): Promise<CommercialWorkspaceSnapshot> {
  const accountingSnap = await getAccountingWorkspaceSnapshot(activeCompanyId);

  const emptyAging: AgingReportSummary = {
    rows: [],
    totals: {
      current_not_due: "0.0000",
      days_1_to_30: "0.0000",
      days_31_to_60: "0.0000",
      days_61_to_90: "0.0000",
      days_over_90: "0.0000",
      total_outstanding_base: "0.0000",
    },
  };

  if (!activeCompanyId) {
    return {
      customers: [],
      suppliers: [],
      salesInvoices: [],
      purchaseInvoices: [],
      bankAccounts: [],
      bankTransactions: [],
      receipts: [],
      payments: [],
      accounts: accountingSnap.accounts,
      fiscalPeriods: accountingSnap.fiscalPeriods,
      currencies: accountingSnap.currencies,
      arAging: emptyAging,
      apAging: emptyAging,
      arReconciliation: {
        subLedgerBalance: "0.0000",
        glControlBalance: "0.0000",
        variance: "0.0000",
        isReconciled: true,
      },
      apReconciliation: {
        subLedgerBalance: "0.0000",
        glControlBalance: "0.0000",
        variance: "0.0000",
        isReconciled: true,
      },
      customerStatements: {},
      supplierStatements: {},
      bankReconciliations: {},
    };
  }

  const supabase = await tryCreateSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase server client unavailable");
  }

  const [
    custRes,
    suppRes,
    sinvRes,
    pinvRes,
    bankRes,
    btxRes,
    rcvRes,
    payRes,
  ] = await Promise.all([
    supabase
      .from("customers")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("suppliers")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("sales_invoices")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("invoice_date", { ascending: false }),
    supabase
      .from("purchase_invoices")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("invoice_date", { ascending: false }),
    supabase
      .from("bank_accounts")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("code"),
    supabase
      .from("bank_transactions")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("transaction_date", { ascending: false }),
    supabase
      .from("receipts")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("receipt_date", { ascending: false }),
    supabase
      .from("payments")
      .select("*")
      .eq("company_id", activeCompanyId)
      .order("payment_date", { ascending: false }),
  ]);

  const customers = (custRes.data ?? []) as CustomerRecord[];
  const suppliers = (suppRes.data ?? []) as SupplierRecord[];
  const salesInvoices = (sinvRes.data ?? []) as SalesInvoiceRecord[];
  const purchaseInvoices = (pinvRes.data ?? []) as PurchaseInvoiceRecord[];
  const bankAccounts = (bankRes.data ?? []) as BankAccountRecord[];
  const bankTransactions = (btxRes.data ?? []) as BankTransactionRecord[];
  const receipts = (rcvRes.data ?? []) as ReceiptRecord[];
  const payments = (payRes.data ?? []) as PaymentRecord[];

  const asOfDate = new Date().toISOString().slice(0, 10);

  // 1. AR & AP Aging Reports
  const arAging = computePartnerAgingReport(
    customers,
    salesInvoices.map((inv) => ({
      partner_id: inv.customer_id,
      invoice_number: inv.invoice_number,
      due_date: inv.due_date,
      exchange_rate: inv.exchange_rate,
      total_transaction: inv.total_transaction,
      settled_transaction: inv.settled_transaction,
      status: inv.status,
    })),
    asOfDate
  );

  const apAging = computePartnerAgingReport(
    suppliers,
    purchaseInvoices.map((inv) => ({
      partner_id: inv.supplier_id,
      invoice_number: inv.invoice_number,
      due_date: inv.due_date,
      exchange_rate: inv.exchange_rate,
      total_transaction: inv.total_transaction,
      settled_transaction: inv.settled_transaction,
      status: inv.status,
    })),
    asOfDate
  );

  // 2. Customer Statements
  const customerStatements: Record<string, PartnerStatementLine[]> = {};
  for (const c of customers) {
    const rawEvents: Array<{
      id: string;
      num: string;
      date: string;
      type: string;
      debit: bigint;
      credit: bigint;
    }> = [];

    for (const inv of salesInvoices.filter(
      (x) =>
        x.customer_id === c.id &&
        (x.status === "posted" ||
          x.status === "partially_settled" ||
          x.status === "settled")
    )) {
      const isCrn = inv.invoice_number.startsWith("CRN-");
      const amt = parseDecimalToBigInt(inv.total_base, MONEY_DECIMALS);
      rawEvents.push({
        id: inv.id,
        num: inv.invoice_number,
        date: inv.invoice_date,
        type: isCrn ? "Credit Note" : "Sales Invoice",
        debit: isCrn ? 0n : amt,
        credit: isCrn ? amt : 0n,
      });
    }

    for (const rcv of receipts.filter(
      (x) => x.customer_id === c.id && x.status === "posted"
    )) {
      const amt = parseDecimalToBigInt(rcv.amount_base, MONEY_DECIMALS);
      rawEvents.push({
        id: rcv.id,
        num: rcv.receipt_number,
        date: rcv.receipt_date,
        type: "Receipt",
        debit: 0n,
        credit: amt,
      });
    }

    rawEvents.sort((a, b) => a.date.localeCompare(b.date));
    let running = 0n;
    customerStatements[c.id] = rawEvents.map((ev) => {
      running += ev.debit - ev.credit;
      const absRun = running < 0n ? -running : running;
      return {
        doc_id: ev.id,
        doc_number: ev.num,
        doc_date: ev.date,
        doc_type: ev.type,
        debit_base: formatBigIntToDecimal(ev.debit, MONEY_DECIMALS),
        credit_base: formatBigIntToDecimal(ev.credit, MONEY_DECIMALS),
        running_balance_base: formatBigIntToDecimal(absRun, MONEY_DECIMALS),
        running_side: running > 0n ? "DR" : running < 0n ? "CR" : "ZERO",
      };
    });
  }

  // 3. Supplier Statements
  const supplierStatements: Record<string, PartnerStatementLine[]> = {};
  for (const s of suppliers) {
    const rawEvents: Array<{
      id: string;
      num: string;
      date: string;
      type: string;
      debit: bigint;
      credit: bigint;
    }> = [];

    for (const inv of purchaseInvoices.filter(
      (x) =>
        x.supplier_id === s.id &&
        (x.status === "posted" ||
          x.status === "partially_settled" ||
          x.status === "settled")
    )) {
      const isDbn = inv.invoice_number.startsWith("DBN-");
      const amt = parseDecimalToBigInt(inv.total_base, MONEY_DECIMALS);
      rawEvents.push({
        id: inv.id,
        num: inv.invoice_number,
        date: inv.invoice_date,
        type: isDbn ? "Debit Note" : "Purchase Invoice",
        debit: isDbn ? amt : 0n,
        credit: isDbn ? 0n : amt,
      });
    }

    for (const pay of payments.filter(
      (x) => x.supplier_id === s.id && x.status === "posted"
    )) {
      const amt = parseDecimalToBigInt(pay.amount_base, MONEY_DECIMALS);
      rawEvents.push({
        id: pay.id,
        num: pay.payment_number,
        date: pay.payment_date,
        type: "Payment",
        debit: amt,
        credit: 0n,
      });
    }

    rawEvents.sort((a, b) => a.date.localeCompare(b.date));
    let running = 0n;
    supplierStatements[s.id] = rawEvents.map((ev) => {
      running += ev.credit - ev.debit; // AP normal balance is Credit
      const absRun = running < 0n ? -running : running;
      return {
        doc_id: ev.id,
        doc_number: ev.num,
        doc_date: ev.date,
        doc_type: ev.type,
        debit_base: formatBigIntToDecimal(ev.debit, MONEY_DECIMALS),
        credit_base: formatBigIntToDecimal(ev.credit, MONEY_DECIMALS),
        running_balance_base: formatBigIntToDecimal(absRun, MONEY_DECIMALS),
        running_side: running > 0n ? "CR" : running < 0n ? "DR" : "ZERO",
      };
    });
  }

  // 4. Reconcile AR & AP against GL Control Accounts
  const arControlIds = new Set(customers.map((c) => c.receivable_account_id));
  const apControlIds = new Set(suppliers.map((s) => s.payable_account_id));

  let arGlDebit = 0n;
  let arGlCredit = 0n;
  let apGlDebit = 0n;
  let apGlCredit = 0n;

  for (const row of accountingSnap.trialBalance.rows) {
    if (arControlIds.has(row.account_id)) {
      arGlDebit += parseDecimalToBigInt(row.closing_debit, MONEY_DECIMALS);
      arGlCredit += parseDecimalToBigInt(row.closing_credit, MONEY_DECIMALS);
    }
    if (apControlIds.has(row.account_id)) {
      apGlDebit += parseDecimalToBigInt(row.closing_debit, MONEY_DECIMALS);
      apGlCredit += parseDecimalToBigInt(row.closing_credit, MONEY_DECIMALS);
    }
  }

  let arCustomerStatementsSum = 0n;
  for (const c of customers) {
    const lines = customerStatements[c.id] ?? [];
    const last = lines[lines.length - 1];
    if (last) {
      const val = parseDecimalToBigInt(
        last.running_balance_base,
        MONEY_DECIMALS
      );
      arCustomerStatementsSum += last.running_side === "CR" ? -val : val;
    }
  }

  let apSupplierStatementsSum = 0n;
  for (const s of suppliers) {
    const lines = supplierStatements[s.id] ?? [];
    const last = lines[lines.length - 1];
    if (last) {
      const val = parseDecimalToBigInt(
        last.running_balance_base,
        MONEY_DECIMALS
      );
      apSupplierStatementsSum += last.running_side === "DR" ? -val : val;
    }
  }

  const arReconciliation = reconcileSubLedgerToControlAccount({
    subLedgerOutstandingBase: formatBigIntToDecimal(
      arCustomerStatementsSum,
      MONEY_DECIMALS
    ),
    controlAccountClosingDebit: formatBigIntToDecimal(
      arGlDebit,
      MONEY_DECIMALS
    ),
    controlAccountClosingCredit: formatBigIntToDecimal(
      arGlCredit,
      MONEY_DECIMALS
    ),
    controlNormalBalance: "debit",
  });

  const apReconciliation = reconcileSubLedgerToControlAccount({
    subLedgerOutstandingBase: formatBigIntToDecimal(
      apSupplierStatementsSum,
      MONEY_DECIMALS
    ),
    controlAccountClosingDebit: formatBigIntToDecimal(
      apGlDebit,
      MONEY_DECIMALS
    ),
    controlAccountClosingCredit: formatBigIntToDecimal(
      apGlCredit,
      MONEY_DECIMALS
    ),
    controlNormalBalance: "credit",
  });

  // 5. Bank Reconciliations per Bank Account
  const bankReconciliations: Record<
    string,
    ReturnType<typeof computeBankReconciliationSummary>
  > = {};

  for (const b of bankAccounts) {
    const tbRow = accountingSnap.trialBalance.rows.find(
      (r) => r.account_id === b.gl_account_id
    );
    const glNet = tbRow
      ? parseDecimalToBigInt(tbRow.closing_debit, MONEY_DECIMALS) -
        parseDecimalToBigInt(tbRow.closing_credit, MONEY_DECIMALS)
      : 0n;

    const txLines = bankTransactions.filter((t) => t.bank_account_id === b.id);
    bankReconciliations[b.id] = computeBankReconciliationSummary({
      glBookBalanceBase: formatBigIntToDecimal(glNet, MONEY_DECIMALS),
      statementLines: txLines,
    });
  }

  return {
    customers,
    suppliers,
    salesInvoices,
    purchaseInvoices,
    bankAccounts,
    bankTransactions,
    receipts,
    payments,
    accounts: accountingSnap.accounts,
    fiscalPeriods: accountingSnap.fiscalPeriods,
    currencies: accountingSnap.currencies,
    arAging,
    apAging,
    arReconciliation,
    apReconciliation,
    customerStatements,
    supplierStatements,
    bankReconciliations,
  };
}
