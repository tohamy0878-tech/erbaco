/**
 * Commercial Operations (AR, AP, Treasury & Bank Reconciliation) Pure Accounting Engine.
 *
 * CRITICAL RULES ENFORCED:
 * 1. Zero IEEE-754 floating-point math — all calculations use scaled BigInt (NUMERIC(19,4)).
 * 2. Zero hardcoded country tax rates — tax rates are explicit per-line parameters (defaulting to "0.0000").
 * 3. Draft documents never affect GL; only 'posted' documents generate balanced GL lines.
 * 4. Supports Sales Invoices, Credit Notes, Purchase Invoices, Debit Notes, Partial/Full Settlements,
 *    Internal Bank/Cash Transfers, Aging Buckets, Control Account Reconciliation, and Bank Reconciliation.
 */

import {
  convertTransactionToBaseAmount,
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  MONEY_SCALE,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";

export type SalesDocumentKind = "sales_invoice" | "credit_note";
export type PurchaseDocumentKind = "purchase_invoice" | "debit_note";

export interface CommercialInvoiceLineCalcInput {
  description_en: string;
  description_ar?: string | null;
  account_id: string; // revenue_account_id for AR, expense_or_asset_account_id for AP
  tax_account_id?: string | null;
  cost_center_id?: string | null;
  project_id?: string | null;
  quantity: string;
  unit_price_transaction: string;
  /**
   * Explicit configurable percentage rate (e.g., "0", "5", "15" — never hardcoded).
   */
  tax_rate: string;
}

export interface ComputedInvoiceLine {
  line_number: number;
  description_en: string;
  description_ar: string | null;
  account_id: string;
  tax_account_id: string | null;
  cost_center_id: string | null;
  project_id: string | null;
  quantity: string;
  unit_price_transaction: string;
  tax_rate: string;
  line_subtotal_transaction: string;
  line_tax_transaction: string;
  line_total_transaction: string;
  line_subtotal_base: string;
  line_tax_base: string;
  line_total_base: string;
}

export interface ComputedInvoiceTotals {
  lines: ComputedInvoiceLine[];
  subtotal_transaction: string;
  tax_transaction: string;
  total_transaction: string;
  subtotal_base: string;
  tax_base: string;
  total_base: string;
}

/**
 * Multiplies two NUMERIC(19,4) strings (`a * b / 10^4`) with half-up rounding.
 */
export function multiplyMoneyDecimals(a: string, b: string): string {
  const aScaled = parseDecimalToBigInt(a, MONEY_DECIMALS);
  const bScaled = parseDecimalToBigInt(b, MONEY_DECIMALS);
  const product = aScaled * bScaled;
  const half = MONEY_SCALE / 2n;
  const rounded =
    product >= 0n
      ? (product + half) / MONEY_SCALE
      : (product - half) / MONEY_SCALE;
  return formatBigIntToDecimal(rounded, MONEY_DECIMALS);
}

/**
 * Computes tax amount from a subtotal and an explicit percentage tax rate (`subtotal * rate / 100`)
 * using exact BigInt fixed-point arithmetic.
 */
export function computeConfigurableTaxAmount(
  subtotalAmount: string,
  taxRatePercent: string
): string {
  const subScaled = parseDecimalToBigInt(subtotalAmount, MONEY_DECIMALS);
  const rateScaled = parseDecimalToBigInt(taxRatePercent || "0", MONEY_DECIMALS);
  if (rateScaled < 0n) {
    throw new Error("Tax rate cannot be negative.");
  }
  if (rateScaled === 0n || subScaled === 0n) {
    return "0.0000";
  }
  const divisor = 100n * MONEY_SCALE;
  const product = subScaled * rateScaled;
  const rounded = (product + divisor / 2n) / divisor;
  return formatBigIntToDecimal(rounded, MONEY_DECIMALS);
}

/**
 * Calculates exact line and header subtotals, configurable tax amounts, and base-currency equivalents
 * for Sales Invoices, Credit Notes, Purchase Invoices, and Debit Notes.
 */
export function calculateCommercialInvoiceTotals(
  rawLines: CommercialInvoiceLineCalcInput[],
  exchangeRate: string
): ComputedInvoiceTotals {
  if (rawLines.length === 0) {
    throw new Error("Invoice must contain at least one line item.");
  }

  let subTxSum = 0n;
  let taxTxSum = 0n;
  let subBaseSum = 0n;
  let taxBaseSum = 0n;

  const computedLines: ComputedInvoiceLine[] = rawLines.map((line, index) => {
    const qtyScaled = parseDecimalToBigInt(line.quantity, MONEY_DECIMALS);
    const priceScaled = parseDecimalToBigInt(
      line.unit_price_transaction,
      MONEY_DECIMALS
    );

    if (qtyScaled <= 0n) {
      throw new Error(`Line #${index + 1}: Quantity must be greater than zero.`);
    }
    if (priceScaled < 0n) {
      throw new Error(`Line #${index + 1}: Unit price cannot be negative.`);
    }

    const lineSubtotalTx = multiplyMoneyDecimals(
      line.quantity,
      line.unit_price_transaction
    );
    const lineTaxTx = computeConfigurableTaxAmount(
      lineSubtotalTx,
      line.tax_rate || "0"
    );

    if (
      parseDecimalToBigInt(lineTaxTx, MONEY_DECIMALS) > 0n &&
      !line.tax_account_id
    ) {
      throw new Error(
        `Line #${index + 1}: A Tax Account is required when tax rate (${line.tax_rate}%) is greater than zero.`
      );
    }

    const subTxBig = parseDecimalToBigInt(lineSubtotalTx, MONEY_DECIMALS);
    const taxTxBig = parseDecimalToBigInt(lineTaxTx, MONEY_DECIMALS);
    const totTxBig = subTxBig + taxTxBig;

    const lineSubtotalBase = convertTransactionToBaseAmount(
      lineSubtotalTx,
      exchangeRate
    );
    const lineTaxBase = convertTransactionToBaseAmount(lineTaxTx, exchangeRate);

    const subBaseBig = parseDecimalToBigInt(lineSubtotalBase, MONEY_DECIMALS);
    const taxBaseBig = parseDecimalToBigInt(lineTaxBase, MONEY_DECIMALS);
    const totBaseBig = subBaseBig + taxBaseBig;

    subTxSum += subTxBig;
    taxTxSum += taxTxBig;
    subBaseSum += subBaseBig;
    taxBaseSum += taxBaseBig;

    return {
      line_number: index + 1,
      description_en: line.description_en,
      description_ar: line.description_ar ?? null,
      account_id: line.account_id,
      tax_account_id: line.tax_account_id ?? null,
      cost_center_id: line.cost_center_id ?? null,
      project_id: line.project_id ?? null,
      quantity: formatBigIntToDecimal(qtyScaled, MONEY_DECIMALS),
      unit_price_transaction: formatBigIntToDecimal(
        priceScaled,
        MONEY_DECIMALS
      ),
      tax_rate: formatBigIntToDecimal(
        parseDecimalToBigInt(line.tax_rate || "0", MONEY_DECIMALS),
        MONEY_DECIMALS
      ),
      line_subtotal_transaction: lineSubtotalTx,
      line_tax_transaction: lineTaxTx,
      line_total_transaction: formatBigIntToDecimal(totTxBig, MONEY_DECIMALS),
      line_subtotal_base: lineSubtotalBase,
      line_tax_base: lineTaxBase,
      line_total_base: formatBigIntToDecimal(totBaseBig, MONEY_DECIMALS),
    };
  });

  const totalTxBig = subTxSum + taxTxSum;
  const totalBaseBig = subBaseSum + taxBaseSum;

  return {
    lines: computedLines,
    subtotal_transaction: formatBigIntToDecimal(subTxSum, MONEY_DECIMALS),
    tax_transaction: formatBigIntToDecimal(taxTxSum, MONEY_DECIMALS),
    total_transaction: formatBigIntToDecimal(totalTxBig, MONEY_DECIMALS),
    subtotal_base: formatBigIntToDecimal(subBaseSum, MONEY_DECIMALS),
    tax_base: formatBigIntToDecimal(taxBaseSum, MONEY_DECIMALS),
    total_base: formatBigIntToDecimal(totalBaseBig, MONEY_DECIMALS),
  };
}

/**
 * Generates balanced General Ledger journal lines for a Sales Invoice or Credit Note.
 * - Standard Sales Invoice: Debit Customer AR (`receivable_account_id`), Credit Revenue & Tax.
 * - Credit Note: Debit Revenue & Tax, Credit Customer AR (`receivable_account_id`).
 */
export interface GeneratedGlLine {
  line_number: number;
  account_id: string;
  description: string;
  cost_center_id: string | null;
  project_id: string | null;
  customer_id: string | null;
  supplier_id: string | null;
  transaction_currency: string;
  exchange_rate: string;
  transaction_debit: string;
  transaction_credit: string;
  base_debit: string;
  base_credit: string;
}

export function buildSalesDocumentGlLines(params: {
  docKind: SalesDocumentKind;
  customerId: string;
  receivableAccountId: string;
  invoiceNumber: string;
  transactionCurrency: string;
  exchangeRate: string;
  totals: ComputedInvoiceTotals;
}): GeneratedGlLine[] {
  const {
    docKind,
    customerId,
    receivableAccountId,
    invoiceNumber,
    transactionCurrency,
    exchangeRate,
    totals,
  } = params;

  const isCreditNote = docKind === "credit_note";
  const glLines: GeneratedGlLine[] = [];
  let lineNo = 1;

  // 1. AR Control Account Line
  glLines.push({
    line_number: lineNo++,
    account_id: receivableAccountId,
    description: `${isCreditNote ? "Credit Note" : "Sales Invoice"} ${invoiceNumber} - AR Control`,
    cost_center_id: null,
    project_id: null,
    customer_id: customerId,
    supplier_id: null,
    transaction_currency: transactionCurrency,
    exchange_rate: exchangeRate,
    transaction_debit: isCreditNote ? "0.0000" : totals.total_transaction,
    transaction_credit: isCreditNote ? totals.total_transaction : "0.0000",
    base_debit: isCreditNote ? "0.0000" : totals.total_base,
    base_credit: isCreditNote ? totals.total_base : "0.0000",
  });

  // 2. Revenue & Tax Lines
  for (const item of totals.lines) {
    glLines.push({
      line_number: lineNo++,
      account_id: item.account_id,
      description: item.description_en,
      cost_center_id: item.cost_center_id,
      project_id: item.project_id,
      customer_id: customerId,
      supplier_id: null,
      transaction_currency: transactionCurrency,
      exchange_rate: exchangeRate,
      transaction_debit: isCreditNote ? item.line_subtotal_transaction : "0.0000",
      transaction_credit: isCreditNote
        ? "0.0000"
        : item.line_subtotal_transaction,
      base_debit: isCreditNote ? item.line_subtotal_base : "0.0000",
      base_credit: isCreditNote ? "0.0000" : item.line_subtotal_base,
    });

    if (
      parseDecimalToBigInt(item.line_tax_base, MONEY_DECIMALS) > 0n &&
      item.tax_account_id
    ) {
      glLines.push({
        line_number: lineNo++,
        account_id: item.tax_account_id,
        description: `Tax (${item.tax_rate}%) - ${item.description_en}`,
        cost_center_id: item.cost_center_id,
        project_id: item.project_id,
        customer_id: customerId,
        supplier_id: null,
        transaction_currency: transactionCurrency,
        exchange_rate: exchangeRate,
        transaction_debit: isCreditNote ? item.line_tax_transaction : "0.0000",
        transaction_credit: isCreditNote ? "0.0000" : item.line_tax_transaction,
        base_debit: isCreditNote ? item.line_tax_base : "0.0000",
        base_credit: isCreditNote ? "0.0000" : item.line_tax_base,
      });
    }
  }

  return glLines;
}

/**
 * Generates balanced General Ledger journal lines for a Purchase Invoice or Debit Note.
 * - Standard Purchase Invoice: Debit Expense/Asset & Tax, Credit Supplier AP (`payable_account_id`).
 * - Debit Note: Debit Supplier AP (`payable_account_id`), Credit Expense/Asset & Tax.
 */
export function buildPurchaseDocumentGlLines(params: {
  docKind: PurchaseDocumentKind;
  supplierId: string;
  payableAccountId: string;
  invoiceNumber: string;
  transactionCurrency: string;
  exchangeRate: string;
  totals: ComputedInvoiceTotals;
}): GeneratedGlLine[] {
  const {
    docKind,
    supplierId,
    payableAccountId,
    invoiceNumber,
    transactionCurrency,
    exchangeRate,
    totals,
  } = params;

  const isDebitNote = docKind === "debit_note";
  const glLines: GeneratedGlLine[] = [];
  let lineNo = 1;

  // 1. Expense/Asset & Tax Lines
  for (const item of totals.lines) {
    glLines.push({
      line_number: lineNo++,
      account_id: item.account_id,
      description: item.description_en,
      cost_center_id: item.cost_center_id,
      project_id: item.project_id,
      customer_id: null,
      supplier_id: supplierId,
      transaction_currency: transactionCurrency,
      exchange_rate: exchangeRate,
      transaction_debit: isDebitNote ? "0.0000" : item.line_subtotal_transaction,
      transaction_credit: isDebitNote
        ? item.line_subtotal_transaction
        : "0.0000",
      base_debit: isDebitNote ? "0.0000" : item.line_subtotal_base,
      base_credit: isDebitNote ? item.line_subtotal_base : "0.0000",
    });

    if (
      parseDecimalToBigInt(item.line_tax_base, MONEY_DECIMALS) > 0n &&
      item.tax_account_id
    ) {
      glLines.push({
        line_number: lineNo++,
        account_id: item.tax_account_id,
        description: `Input Tax (${item.tax_rate}%) - ${item.description_en}`,
        cost_center_id: item.cost_center_id,
        project_id: item.project_id,
        customer_id: null,
        supplier_id: supplierId,
        transaction_currency: transactionCurrency,
        exchange_rate: exchangeRate,
        transaction_debit: isDebitNote ? "0.0000" : item.line_tax_transaction,
        transaction_credit: isDebitNote ? item.line_tax_transaction : "0.0000",
        base_debit: isDebitNote ? "0.0000" : item.line_tax_base,
        base_credit: isDebitNote ? item.line_tax_base : "0.0000",
      });
    }
  }

  // 2. AP Control Account Line
  glLines.push({
    line_number: lineNo++,
    account_id: payableAccountId,
    description: `${isDebitNote ? "Debit Note" : "Purchase Invoice"} ${invoiceNumber} - AP Control`,
    cost_center_id: null,
    project_id: null,
    customer_id: null,
    supplier_id: supplierId,
    transaction_currency: transactionCurrency,
    exchange_rate: exchangeRate,
    transaction_debit: isDebitNote ? totals.total_transaction : "0.0000",
    transaction_credit: isDebitNote ? "0.0000" : totals.total_transaction,
    base_debit: isDebitNote ? totals.total_base : "0.0000",
    base_credit: isDebitNote ? "0.0000" : totals.total_base,
  });

  return glLines;
}

/**
 * Computes settlement progression (`settled_transaction`, `remaining_transaction`, and next status)
 * when applying a partial payment, full payment, or credit/debit note to an invoice.
 */
export function evaluateInvoiceSettlement(params: {
  totalTransaction: string;
  currentSettledTransaction: string;
  paymentAmountTransaction: string;
}): {
  newSettledTransaction: string;
  remainingTransaction: string;
  nextStatus: "partially_settled" | "settled";
} {
  const totalBig = parseDecimalToBigInt(
    params.totalTransaction,
    MONEY_DECIMALS
  );
  const currentSettledBig = parseDecimalToBigInt(
    params.currentSettledTransaction,
    MONEY_DECIMALS
  );
  const paymentBig = parseDecimalToBigInt(
    params.paymentAmountTransaction,
    MONEY_DECIMALS
  );

  if (paymentBig <= 0n) {
    throw new Error("Settlement amount must be strictly greater than zero.");
  }

  const nextSettledBig = currentSettledBig + paymentBig;
  if (nextSettledBig > totalBig) {
    throw new Error(
      `Over-settlement Violation: Settlement (${formatBigIntToDecimal(nextSettledBig, MONEY_DECIMALS)}) exceeds invoice total (${formatBigIntToDecimal(totalBig, MONEY_DECIMALS)}).`
    );
  }

  const remainingBig = totalBig - nextSettledBig;
  return {
    newSettledTransaction: formatBigIntToDecimal(
      nextSettledBig,
      MONEY_DECIMALS
    ),
    remainingTransaction: formatBigIntToDecimal(remainingBig, MONEY_DECIMALS),
    nextStatus: remainingBig === 0n ? "settled" : "partially_settled",
  };
}

/**
 * Aging Buckets Computation for AR (Customers) and AP (Suppliers).
 */
export interface AgingBucketRow {
  partner_id: string;
  partner_code: string;
  partner_name_en: string;
  partner_name_ar: string;
  current_not_due: string;
  days_1_to_30: string;
  days_31_to_60: string;
  days_61_to_90: string;
  days_over_90: string;
  total_outstanding_base: string;
}

export interface AgingReportSummary {
  rows: AgingBucketRow[];
  totals: {
    current_not_due: string;
    days_1_to_30: string;
    days_31_to_60: string;
    days_61_to_90: string;
    days_over_90: string;
    total_outstanding_base: string;
  };
}

export function computePartnerAgingReport(
  partners: Array<{
    id: string;
    code: string;
    name_en: string;
    name_ar: string;
  }>,
  documents: Array<{
    partner_id: string;
    invoice_number: string;
    due_date: string;
    exchange_rate: string;
    total_transaction: string;
    settled_transaction: string;
    status: string;
  }>,
  asOfDate: string
): AgingReportSummary {
  const asOfMs = new Date(`${asOfDate}T00:00:00Z`).getTime();

  const bucketsByPartner = new Map<
    string,
    {
      current: bigint;
      d30: bigint;
      d60: bigint;
      d90: bigint;
      over90: bigint;
      total: bigint;
    }
  >();

  for (const p of partners) {
    bucketsByPartner.set(p.id, {
      current: 0n,
      d30: 0n,
      d60: 0n,
      d90: 0n,
      over90: 0n,
      total: 0n,
    });
  }

  for (const doc of documents) {
    if (
      doc.status !== "posted" &&
      doc.status !== "partially_settled"
    ) {
      continue;
    }

    // Credit notes / debit notes prefixed with CRN- or DBN- reduce outstanding balance if not settled
    const isReductionNote =
      doc.invoice_number.startsWith("CRN-") ||
      doc.invoice_number.startsWith("DBN-");

    const totalTx = parseDecimalToBigInt(doc.total_transaction, MONEY_DECIMALS);
    const settledTx = parseDecimalToBigInt(
      doc.settled_transaction,
      MONEY_DECIMALS
    );
    const openTx = totalTx - settledTx;
    if (openTx <= 0n) continue;

    const openBaseStr = convertTransactionToBaseAmount(
      formatBigIntToDecimal(openTx, MONEY_DECIMALS),
      doc.exchange_rate || "1.00000000"
    );
    const signedOpenBase = isReductionNote
      ? -parseDecimalToBigInt(openBaseStr, MONEY_DECIMALS)
      : parseDecimalToBigInt(openBaseStr, MONEY_DECIMALS);

    const b = bucketsByPartner.get(doc.partner_id);
    if (!b) continue;

    const dueMs = new Date(`${doc.due_date}T00:00:00Z`).getTime();
    const daysPastDue = Math.floor((asOfMs - dueMs) / (1000 * 60 * 60 * 24));

    if (daysPastDue <= 0) {
      b.current += signedOpenBase;
    } else if (daysPastDue <= 30) {
      b.d30 += signedOpenBase;
    } else if (daysPastDue <= 60) {
      b.d60 += signedOpenBase;
    } else if (daysPastDue <= 90) {
      b.d90 += signedOpenBase;
    } else {
      b.over90 += signedOpenBase;
    }
    b.total += signedOpenBase;
  }

  let totCurrent = 0n;
  let tot30 = 0n;
  let tot60 = 0n;
  let tot90 = 0n;
  let totOver90 = 0n;
  let totAll = 0n;

  const rows: AgingBucketRow[] = partners.map((p) => {
    const b = bucketsByPartner.get(p.id)!;
    totCurrent += b.current;
    tot30 += b.d30;
    tot60 += b.d60;
    tot90 += b.d90;
    totOver90 += b.over90;
    totAll += b.total;

    return {
      partner_id: p.id,
      partner_code: p.code,
      partner_name_en: p.name_en,
      partner_name_ar: p.name_ar,
      current_not_due: formatBigIntToDecimal(b.current, MONEY_DECIMALS),
      days_1_to_30: formatBigIntToDecimal(b.d30, MONEY_DECIMALS),
      days_31_to_60: formatBigIntToDecimal(b.d60, MONEY_DECIMALS),
      days_61_to_90: formatBigIntToDecimal(b.d90, MONEY_DECIMALS),
      days_over_90: formatBigIntToDecimal(b.over90, MONEY_DECIMALS),
      total_outstanding_base: formatBigIntToDecimal(b.total, MONEY_DECIMALS),
    };
  });

  return {
    rows,
    totals: {
      current_not_due: formatBigIntToDecimal(totCurrent, MONEY_DECIMALS),
      days_1_to_30: formatBigIntToDecimal(tot30, MONEY_DECIMALS),
      days_31_to_60: formatBigIntToDecimal(tot60, MONEY_DECIMALS),
      days_61_to_90: formatBigIntToDecimal(tot90, MONEY_DECIMALS),
      days_over_90: formatBigIntToDecimal(totOver90, MONEY_DECIMALS),
      total_outstanding_base: formatBigIntToDecimal(totAll, MONEY_DECIMALS),
    },
  };
}

/**
 * Reconciles Sub-Ledger (AR or AP) total against its General Ledger Control Account balance.
 */
export function reconcileSubLedgerToControlAccount(params: {
  subLedgerOutstandingBase: string;
  controlAccountClosingDebit: string;
  controlAccountClosingCredit: string;
  controlNormalBalance: "debit" | "credit";
}): {
  subLedgerBalance: string;
  glControlBalance: string;
  variance: string;
  isReconciled: boolean;
} {
  const subBig = parseDecimalToBigInt(
    params.subLedgerOutstandingBase,
    MONEY_DECIMALS
  );
  const glDebitBig = parseDecimalToBigInt(
    params.controlAccountClosingDebit,
    MONEY_DECIMALS
  );
  const glCreditBig = parseDecimalToBigInt(
    params.controlAccountClosingCredit,
    MONEY_DECIMALS
  );

  const glNetBig =
    params.controlNormalBalance === "debit"
      ? glDebitBig - glCreditBig
      : glCreditBig - glDebitBig;

  const varianceBig = subBig - glNetBig;

  return {
    subLedgerBalance: formatBigIntToDecimal(subBig, MONEY_DECIMALS),
    glControlBalance: formatBigIntToDecimal(glNetBig, MONEY_DECIMALS),
    variance: formatBigIntToDecimal(varianceBig, MONEY_DECIMALS),
    isReconciled: varianceBig === 0n,
  };
}

/**
 * Computes Bank Reconciliation Summary for a Bank Account.
 */
export function computeBankReconciliationSummary(params: {
  glBookBalanceBase: string;
  statementLines: Array<{
    debit_amount_base: string;
    credit_amount_base: string;
    is_reconciled: boolean;
  }>;
}): {
  glBookBalanceBase: string;
  reconciledStatementBalanceBase: string;
  unreconciledDepositsBase: string;
  unreconciledWithdrawalsBase: string;
  reconciledVarianceBase: string;
  isReconciled: boolean;
} {
  const glBig = parseDecimalToBigInt(params.glBookBalanceBase, MONEY_DECIMALS);
  let reconciledNet = 0n;
  let unreconciledDeposits = 0n;
  let unreconciledWithdrawals = 0n;

  for (const line of params.statementLines) {
    const dep = parseDecimalToBigInt(line.debit_amount_base, MONEY_DECIMALS);
    const wth = parseDecimalToBigInt(line.credit_amount_base, MONEY_DECIMALS);

    if (line.is_reconciled) {
      reconciledNet += dep - wth;
    } else {
      unreconciledDeposits += dep;
      unreconciledWithdrawals += wth;
    }
  }

  const variance = glBig - reconciledNet;

  return {
    glBookBalanceBase: formatBigIntToDecimal(glBig, MONEY_DECIMALS),
    reconciledStatementBalanceBase: formatBigIntToDecimal(
      reconciledNet,
      MONEY_DECIMALS
    ),
    unreconciledDepositsBase: formatBigIntToDecimal(
      unreconciledDeposits,
      MONEY_DECIMALS
    ),
    unreconciledWithdrawalsBase: formatBigIntToDecimal(
      unreconciledWithdrawals,
      MONEY_DECIMALS
    ),
    reconciledVarianceBase: formatBigIntToDecimal(variance, MONEY_DECIMALS),
    isReconciled:
      variance === 0n &&
      unreconciledDeposits === 0n &&
      unreconciledWithdrawals === 0n,
  };
}
