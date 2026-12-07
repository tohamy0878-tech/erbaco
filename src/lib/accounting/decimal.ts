/**
 * Exact Fixed-Point Decimal Arithmetic Library for Financial ERP.
 *
 * CRITICAL FINANCIAL RULE:
 * Never use IEEE-754 floating-point (`number` addition/multiplication) for money.
 * All monetary values are represented as exact strings ("1250.5000") and converted
 * to scaled `BigInt` minor units (scale = 10^4 for NUMERIC(19,4), 10^8 for NUMERIC(19,8)).
 */

export const MONEY_DECIMALS = 4;
export const MONEY_SCALE = 10_000n; // 10^4 -> NUMERIC(19, 4)

export const RATE_DECIMALS = 8;
export const RATE_SCALE = 100_000_000n; // 10^8 -> NUMERIC(19, 8)

const SIGNED_DECIMAL_REGEX = /^-?\d+(\.\d+)?$/;

/**
 * Parses a decimal string into a scaled BigInt with `decimals` fractional digits.
 * Uses half-up rounding if the input string has more fractional digits than `decimals`.
 */
export function parseDecimalToBigInt(
  value: string | number | null | undefined,
  decimals: number = MONEY_DECIMALS
): bigint {
  if (value === null || value === undefined || value === "") {
    return 0n;
  }

  const raw = String(value).trim();
  if (!SIGNED_DECIMAL_REGEX.test(raw)) {
    throw new Error(`Invalid decimal value: "${raw}"`);
  }

  const isNegative = raw.startsWith("-");
  const unsigned = isNegative ? raw.slice(1) : raw;
  const [intPart = "0", fracPart = ""] = unsigned.split(".");

  const paddedFrac = fracPart.padEnd(decimals + 1, "0");
  const mainFrac = paddedFrac.slice(0, decimals);
  const nextDigit = Number(paddedFrac.charAt(decimals) || "0");

  const scaleFactor = 10n ** BigInt(decimals);
  let scaled =
    BigInt(intPart) * scaleFactor +
    (mainFrac.length > 0 ? BigInt(mainFrac) : 0n);

  if (nextDigit >= 5) {
    scaled += 1n;
  }

  return isNegative ? -scaled : scaled;
}

/**
 * Formats a scaled BigInt back into an exact fixed-point string (e.g., "1250.5000").
 */
export function formatBigIntToDecimal(
  scaled: bigint,
  decimals: number = MONEY_DECIMALS
): string {
  const isNegative = scaled < 0n;
  const absVal = isNegative ? -scaled : scaled;
  const scaleFactor = 10n ** BigInt(decimals);

  const intPart = absVal / scaleFactor;
  const fracPart = absVal % scaleFactor;

  const fracStr =
    decimals > 0 ? `.${fracPart.toString().padStart(decimals, "0")}` : "";

  return `${isNegative ? "-" : ""}${intPart.toString()}${fracStr}`;
}

/**
 * Formats a NUMERIC(19,4) string or scaled BigInt for human display with thousand separators
 * (default 2 or 4 display decimals) without using floating-point math.
 */
export function formatDisplayAmount(
  value: string | bigint | null | undefined,
  displayDecimals: number = 2
): string {
  const scaled =
    typeof value === "bigint"
      ? value
      : parseDecimalToBigInt(value ?? "0", MONEY_DECIMALS);

  const fullStr = formatBigIntToDecimal(scaled, MONEY_DECIMALS);
  const isNegative = fullStr.startsWith("-");
  const unsigned = isNegative ? fullStr.slice(1) : fullStr;
  const [intPart = "0", fracPart = "0000"] = unsigned.split(".");

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const trimmedFrac =
    displayDecimals >= 4
      ? fracPart
      : fracPart.slice(0, displayDecimals).padEnd(displayDecimals, "0");

  return `${isNegative ? "-" : ""}${formattedInt}${
    displayDecimals > 0 ? `.${trimmedFrac}` : ""
  }`;
}

/**
 * Exact addition of an array of monetary decimal strings.
 */
export function sumDecimalStrings(values: Array<string | null | undefined>): string {
  let total = 0n;
  for (const v of values) {
    if (v !== null && v !== undefined && v !== "") {
      total += parseDecimalToBigInt(v, MONEY_DECIMALS);
    }
  }
  return formatBigIntToDecimal(total, MONEY_DECIMALS);
}

/**
 * Exact subtraction: `a - b` in NUMERIC(19,4).
 */
export function subtractDecimalStrings(a: string, b: string): string {
  const diff =
    parseDecimalToBigInt(a, MONEY_DECIMALS) -
    parseDecimalToBigInt(b, MONEY_DECIMALS);
  return formatBigIntToDecimal(diff, MONEY_DECIMALS);
}

/**
 * Converts a transaction-currency amount (`NUMERIC(19,4)`) into a base-currency amount (`NUMERIC(19,4)`)
 * using an explicit exchange rate (`NUMERIC(19,8)`) via exact BigInt integer arithmetic and half-up rounding.
 */
export function convertTransactionToBaseAmount(
  transactionAmount: string,
  exchangeRate: string
): string {
  const txScaled = parseDecimalToBigInt(transactionAmount, MONEY_DECIMALS); // scaled by 10^4
  const rateScaled = parseDecimalToBigInt(exchangeRate, RATE_DECIMALS); // scaled by 10^8

  if (rateScaled <= 0n) {
    throw new Error("Exchange rate must be strictly greater than zero.");
  }

  // Product is scaled by 10^12. Divide by 10^8 (RATE_SCALE) with half-up rounding to return 10^4 scale.
  const product = txScaled * rateScaled;
  const halfRateScale = RATE_SCALE / 2n;
  const roundedBase =
    product >= 0n
      ? (product + halfRateScale) / RATE_SCALE
      : (product - halfRateScale) / RATE_SCALE;

  return formatBigIntToDecimal(roundedBase, MONEY_DECIMALS);
}

/**
 * Evaluates a list of journal lines for strict double-entry balance in both
 * transaction currency and base currency.
 */
export interface JournalBalanceEvaluation {
  isBalanced: boolean;
  lineCount: number;
  hasSingleSidedViolations: boolean;
  hasZeroLineViolations: boolean;
  totalTransactionDebit: string;
  totalTransactionCredit: string;
  transactionDifference: string;
  totalBaseDebit: string;
  totalBaseCredit: string;
  baseDifference: string;
}

export function evaluateJournalLinesBalance(
  lines: Array<{
    transaction_debit: string;
    transaction_credit: string;
    exchange_rate: string;
    base_debit?: string;
    base_credit?: string;
  }>
): JournalBalanceEvaluation {
  let txDebitSum = 0n;
  let txCreditSum = 0n;
  let baseDebitSum = 0n;
  let baseCreditSum = 0n;
  let hasSingleSidedViolations = false;
  let hasZeroLineViolations = false;

  for (const line of lines) {
    const txD = parseDecimalToBigInt(line.transaction_debit || "0", MONEY_DECIMALS);
    const txC = parseDecimalToBigInt(line.transaction_credit || "0", MONEY_DECIMALS);

    const computedBaseD =
      line.base_debit !== undefined
        ? parseDecimalToBigInt(line.base_debit, MONEY_DECIMALS)
        : parseDecimalToBigInt(
            convertTransactionToBaseAmount(
              formatBigIntToDecimal(txD, MONEY_DECIMALS),
              line.exchange_rate || "1.00000000"
            ),
            MONEY_DECIMALS
          );

    const computedBaseC =
      line.base_credit !== undefined
        ? parseDecimalToBigInt(line.base_credit, MONEY_DECIMALS)
        : parseDecimalToBigInt(
            convertTransactionToBaseAmount(
              formatBigIntToDecimal(txC, MONEY_DECIMALS),
              line.exchange_rate || "1.00000000"
            ),
            MONEY_DECIMALS
          );

    if ((txD > 0n && txC > 0n) || (computedBaseD > 0n && computedBaseC > 0n) || txD < 0n || txC < 0n) {
      hasSingleSidedViolations = true;
    }

    if (txD === 0n && txC === 0n && computedBaseD === 0n && computedBaseC === 0n) {
      hasZeroLineViolations = true;
    }

    txDebitSum += txD;
    txCreditSum += txC;
    baseDebitSum += computedBaseD;
    baseCreditSum += computedBaseC;
  }

  const txDiff = txDebitSum - txCreditSum;
  const baseDiff = baseDebitSum - baseCreditSum;

  const isBalanced =
    lines.length >= 2 &&
    !hasSingleSidedViolations &&
    !hasZeroLineViolations &&
    baseDebitSum > 0n &&
    baseDebitSum === baseCreditSum &&
    txDebitSum > 0n &&
    txDebitSum === txCreditSum;

  return {
    isBalanced,
    lineCount: lines.length,
    hasSingleSidedViolations,
    hasZeroLineViolations,
    totalTransactionDebit: formatBigIntToDecimal(txDebitSum, MONEY_DECIMALS),
    totalTransactionCredit: formatBigIntToDecimal(txCreditSum, MONEY_DECIMALS),
    transactionDifference: formatBigIntToDecimal(txDiff, MONEY_DECIMALS),
    totalBaseDebit: formatBigIntToDecimal(baseDebitSum, MONEY_DECIMALS),
    totalBaseCredit: formatBigIntToDecimal(baseCreditSum, MONEY_DECIMALS),
    baseDifference: formatBigIntToDecimal(baseDiff, MONEY_DECIMALS),
  };
}
