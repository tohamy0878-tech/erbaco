import { z } from "zod";
import {
  convertTransactionToBaseAmount,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";

const decimalAmountRegex = /^\d{1,15}(\.\d{1,4})?$/;
const exchangeRateRegex = /^\d{1,10}(\.\d{1,8})?$/;

export function parseAmountToScaledBigInt(amountStr: string): bigint {
  return parseDecimalToBigInt(amountStr, MONEY_DECIMALS);
}

export const createChartOfAccountSchema = z
  .object({
    company_id: z.string().uuid(),
    parent_account_id: z.string().uuid().nullable().optional(),
    account_code: z
      .string()
      .trim()
      .min(1, "Account code is required")
      .max(30, "Account code cannot exceed 30 characters"),
    name_en: z.string().trim().max(200).optional().default(""),
    name_ar: z.string().trim().max(200).optional().default(""),
    account_class: z.enum([
      "asset",
      "liability",
      "equity",
      "revenue",
      "cogs",
      "expense",
    ]),
    normal_balance: z.enum(["debit", "credit"]),
    sub_ledger_type: z
      .enum([
        "none",
        "accounts_receivable",
        "accounts_payable",
        "bank_cash",
        "tax_control",
        "inventory",
        "work_in_progress",
      ])
      .default("none"),
    is_postable: z.boolean().default(true),
    requires_cost_center: z.boolean().default(false),
    requires_project: z.boolean().default(false),
    requires_partner: z.boolean().default(false),
    currency_code: z.string().trim().length(3).nullable().optional(),
  })
  .superRefine((acc, ctx) => {
    if (acc.name_ar.trim().length < 2 && acc.name_en.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "يرجى إدخال اسم الحساب (بالعربية أو الإنجليزية) بحرفين على الأقل / Account name (Arabic or English) must be at least 2 characters.",
        path: ["name_ar"],
      });
    }
  });

export const updateChartOfAccountSchema = z
  .object({
    company_id: z.string().uuid(),
    account_id: z.string().uuid(),
    parent_account_id: z.string().uuid().nullable().optional(),
    account_code: z
      .string()
      .trim()
      .min(1, "Account code is required")
      .max(30, "Account code cannot exceed 30 characters"),
    name_en: z.string().trim().max(200).optional().default(""),
    name_ar: z.string().trim().max(200).optional().default(""),
    account_class: z.enum([
      "asset",
      "liability",
      "equity",
      "revenue",
      "cogs",
      "expense",
    ]),
    normal_balance: z.enum(["debit", "credit"]),
    sub_ledger_type: z
      .enum([
        "none",
        "accounts_receivable",
        "accounts_payable",
        "bank_cash",
        "tax_control",
        "inventory",
        "work_in_progress",
      ])
      .default("none"),
    is_postable: z.boolean().default(true),
    requires_cost_center: z.boolean().default(false),
    requires_project: z.boolean().default(false),
    requires_partner: z.boolean().default(false),
  })
  .superRefine((acc, ctx) => {
    if (acc.name_ar.trim().length < 2 && acc.name_en.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "يرجى إدخال اسم الحساب (بالعربية أو الإنجليزية) بحرفين على الأقل / Account name (Arabic or English) must be at least 2 characters.",
        path: ["name_ar"],
      });
    }
  });

export const bulkImportChartOfAccountsSchema = z.object({
  company_id: z.string().uuid(),
  rows: z
    .array(
      z.object({
        account_code: z.string().trim().min(1).max(30),
        parent_account_code: z.string().trim().max(30).nullable().optional(),
        name_ar: z.string().trim().max(200).optional().default(""),
        name_en: z.string().trim().max(200).optional().default(""),
        account_class: z.enum([
          "asset",
          "liability",
          "equity",
          "revenue",
          "cogs",
          "expense",
        ]),
        normal_balance: z.enum(["debit", "credit"]),
        sub_ledger_type: z
          .enum([
            "none",
            "accounts_receivable",
            "accounts_payable",
            "bank_cash",
            "tax_control",
            "inventory",
            "work_in_progress",
          ])
          .default("none"),
        is_postable: z.boolean().default(true),
        requires_cost_center: z.boolean().default(false),
        requires_project: z.boolean().default(false),
      })
    )
    .min(1, "At least one account row is required for import")
    .max(2000, "Maximum 2,000 accounts per import batch"),
});

export const journalLineInputSchema = z
  .object({
    account_id: z.string().uuid("Account ID must be a valid UUID"),
    description: z.string().trim().max(500).nullable().optional(),
    department_id: z.string().uuid().nullable().optional(),
    cost_center_id: z.string().uuid().nullable().optional(),
    project_id: z.string().uuid().nullable().optional(),
    customer_id: z.string().uuid().nullable().optional(),
    supplier_id: z.string().uuid().nullable().optional(),
    transaction_currency: z
      .string()
      .trim()
      .length(3, "Currency must be a 3-letter ISO-4217 code"),
    exchange_rate: z
      .string()
      .trim()
      .regex(exchangeRateRegex, "Invalid exchange rate"),
    transaction_debit: z
      .string()
      .trim()
      .regex(decimalAmountRegex, "Invalid transaction debit amount"),
    transaction_credit: z
      .string()
      .trim()
      .regex(decimalAmountRegex, "Invalid transaction credit amount"),
    base_debit: z
      .string()
      .trim()
      .regex(decimalAmountRegex, "Invalid base debit amount")
      .optional(),
    base_credit: z
      .string()
      .trim()
      .regex(decimalAmountRegex, "Invalid base credit amount")
      .optional(),
  })
  .superRefine((line, ctx) => {
    const txDebit = parseDecimalToBigInt(line.transaction_debit, MONEY_DECIMALS);
    const txCredit = parseDecimalToBigInt(
      line.transaction_credit,
      MONEY_DECIMALS
    );

    const baseDebitStr =
      line.base_debit ??
      convertTransactionToBaseAmount(
        line.transaction_debit,
        line.exchange_rate
      );
    const baseCreditStr =
      line.base_credit ??
      convertTransactionToBaseAmount(
        line.transaction_credit,
        line.exchange_rate
      );

    const baseDebit = parseDecimalToBigInt(baseDebitStr, MONEY_DECIMALS);
    const baseCredit = parseDecimalToBigInt(baseCreditStr, MONEY_DECIMALS);

    if (txDebit === 0n && txCredit === 0n) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Journal line must have a non-zero debit or credit amount.",
        path: ["transaction_debit"],
      });
    }

    if ((txDebit > 0n && txCredit > 0n) || (baseDebit > 0n && baseCredit > 0n)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "A single journal line cannot contain both a Debit and a Credit simultaneously.",
        path: ["transaction_credit"],
      });
    }
  });

export const createJournalEntrySchema = z
  .object({
    company_id: z.string().uuid("Company ID must be a valid UUID"),
    branch_id: z.string().uuid().nullable().optional(),
    fiscal_year_id: z.string().uuid("Fiscal Year ID must be a valid UUID"),
    fiscal_period_id: z
      .string()
      .uuid("Fiscal Period ID must be a valid UUID"),
    entry_date: z.string().date("Entry date must be YYYY-MM-DD"),
    posting_date: z.string().date("Posting date must be YYYY-MM-DD"),
    source_module: z
      .enum([
        "manual_gl",
        "accounts_receivable",
        "accounts_payable",
        "cash_bank",
        "inventory_manufacturing",
        "projects_events",
        "cost_allocation",
        "period_closing",
      ])
      .default("manual_gl"),
    reference_number: z.string().trim().max(120).nullable().optional(),
    description_en: z.string().trim().max(1000).optional().default(""),
    description_ar: z.string().trim().max(1000).nullable().optional(),
    transaction_currency: z.string().trim().length(3),
    base_currency: z.string().trim().length(3),
    exchange_rate: z.string().trim().regex(exchangeRateRegex),
    is_adjustment: z.boolean().default(false),
    idempotency_key: z.string().trim().max(150).nullable().optional(),
    initial_action: z
      .enum(["save_draft", "submit_for_approval", "post_immediately"])
      .default("save_draft"),
    document_attachment: z
      .object({
        document_number: z.string().trim().min(1).max(80),
        document_type: z
          .enum([
            "journal_voucher",
            "sales_invoice",
            "purchase_invoice",
            "receipt_voucher",
            "payment_voucher",
            "bank_statement",
            "cost_allocation",
            "contract",
          ])
          .default("journal_voucher"),
        title_en: z.string().trim().min(2).max(200),
        title_ar: z.string().trim().max(200).nullable().optional(),
        storage_path: z.string().trim().max(500).nullable().optional(),
      })
      .nullable()
      .optional(),
    lines: z
      .array(journalLineInputSchema)
      .min(2, "A double-entry journal requires at least two lines."),
  })
  .superRefine((entry, ctx) => {
    const descEnLen = entry.description_en?.trim().length ?? 0;
    const descArLen = entry.description_ar?.trim().length ?? 0;
    if (descEnLen < 2 && descArLen < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "يرجى إدخال بيان/شرح القيد (بالعربية أو الإنجليزية) بحرفين على الأقل / Journal narration (Arabic or English) must be at least 2 characters.",
        path: ["description_ar"],
      });
    }

    let totalTxDebit = 0n;
    let totalTxCredit = 0n;
    let totalBaseDebit = 0n;
    let totalBaseCredit = 0n;

    for (const line of entry.lines) {
      totalTxDebit += parseDecimalToBigInt(
        line.transaction_debit,
        MONEY_DECIMALS
      );
      totalTxCredit += parseDecimalToBigInt(
        line.transaction_credit,
        MONEY_DECIMALS
      );

      const baseD =
        line.base_debit ??
        convertTransactionToBaseAmount(
          line.transaction_debit,
          line.exchange_rate
        );
      const baseC =
        line.base_credit ??
        convertTransactionToBaseAmount(
          line.transaction_credit,
          line.exchange_rate
        );

      totalBaseDebit += parseDecimalToBigInt(baseD, MONEY_DECIMALS);
      totalBaseCredit += parseDecimalToBigInt(baseC, MONEY_DECIMALS);
    }

    if (totalBaseDebit <= 0n || totalBaseCredit <= 0n) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Journal entry total debit and credit must be strictly greater than zero.",
        path: ["lines"],
      });
    }

    if (totalBaseDebit !== totalBaseCredit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Unbalanced Journal Entry in Base Currency: Total Base Debit must strictly equal Total Base Credit.",
        path: ["lines"],
      });
    }

    if (totalTxDebit !== totalTxCredit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Unbalanced Journal Entry in Transaction Currency: Total Transaction Debit must strictly equal Total Transaction Credit.",
        path: ["lines"],
      });
    }
  });

export type CreateJournalEntryInput = z.infer<typeof createJournalEntrySchema>;
