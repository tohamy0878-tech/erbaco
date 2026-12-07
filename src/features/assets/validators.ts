import { z } from "zod";
import { MONEY_DECIMALS, parseDecimalToBigInt } from "@/lib/accounting/decimal";

const positiveMoneyString = z
  .string()
  .trim()
  .refine((val) => {
    try {
      return parseDecimalToBigInt(val, MONEY_DECIMALS) > 0n;
    } catch {
      return false;
    }
  }, "Amount must be a valid number greater than zero.");

const nonNegativeMoneyString = z
  .string()
  .trim()
  .refine((val) => {
    try {
      return parseDecimalToBigInt(val || "0", MONEY_DECIMALS) >= 0n;
    } catch {
      return false;
    }
  }, "Amount must be a valid non-negative number.");

// =============================================================================
// 1. FIXED ASSETS (IAS 16) VALIDATORS
// =============================================================================
export const createFixedAssetSchema = z
  .object({
    company_id: z.string().uuid(),
    asset_code: z.string().trim().min(1).max(40),
    serial_number: z.string().trim().max(100).nullable().optional(),
    barcode: z.string().trim().max(100).nullable().optional(),
    category: z.enum([
      "land",
      "buildings",
      "machinery",
      "vehicles",
      "furniture",
      "computers",
      "office_equipment",
      "other",
    ]),
    name_ar: z.string().trim().min(2).max(200),
    name_en: z.string().trim().max(200).optional().default(""),
    branch_id: z.string().uuid().nullable().optional(),
    department_id: z.string().uuid().nullable().optional(),
    cost_center_id: z.string().uuid().nullable().optional(),
    project_id: z.string().uuid().nullable().optional(),
    supplier_id: z.string().uuid().nullable().optional(),
    custodian_name: z.string().trim().max(150).nullable().optional(),
    location: z.string().trim().max(200).nullable().optional(),
    acquisition_date: z.string().date(),
    available_for_use_date: z.string().date(),
    acquisition_cost: positiveMoneyString,
    salvage_value: nonNegativeMoneyString.default("0.0000"),
    useful_life_months: z.coerce.number().int().min(0).max(1200).default(60),
    depreciation_method: z
      .enum([
        "straight_line",
        "declining_balance",
        "units_of_production",
        "non_depreciable",
      ])
      .default("straight_line"),
    declining_rate_pct: nonNegativeMoneyString.default("0.0000"),
    total_expected_units: nonNegativeMoneyString.default("0.0000"),
    asset_account_id: z.string().uuid(),
    accumulated_dep_account_id: z.string().uuid().nullable().optional(),
    dep_expense_account_id: z.string().uuid().nullable().optional(),
    impairment_account_id: z.string().uuid().nullable().optional(),
    post_acquisition_journal: z.boolean().default(false),
    funding_account_id: z.string().uuid().nullable().optional(),
    fiscal_period_id: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const cost = parseDecimalToBigInt(data.acquisition_cost, MONEY_DECIMALS);
    const salvage = parseDecimalToBigInt(
      data.salvage_value || "0",
      MONEY_DECIMALS
    );
    if (salvage > cost) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["salvage_value"],
        message: "Salvage value cannot exceed acquisition cost.",
      });
    }
    if (
      data.category !== "land" &&
      data.depreciation_method !== "non_depreciable"
    ) {
      if (
        data.depreciation_method === "straight_line" &&
        data.useful_life_months <= 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["useful_life_months"],
          message: "Useful life (months) must be greater than zero.",
        });
      }
      if (
        data.depreciation_method === "declining_balance" &&
        parseDecimalToBigInt(data.declining_rate_pct || "0", MONEY_DECIMALS) <=
          0n
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["declining_rate_pct"],
          message: "Annual declining rate (%) must be greater than zero.",
        });
      }
      if (
        data.depreciation_method === "units_of_production" &&
        parseDecimalToBigInt(data.total_expected_units || "0", MONEY_DECIMALS) <=
          0n
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["total_expected_units"],
          message: "Total expected units must be greater than zero.",
        });
      }
    }
    if (data.post_acquisition_journal) {
      if (!data.funding_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["funding_account_id"],
          message:
            "Funding account (Cash/Bank/Supplier) is required to auto-post acquisition journal.",
        });
      }
      if (!data.fiscal_period_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fiscal_period_id"],
          message:
            "Open fiscal period is required to auto-post acquisition journal.",
        });
      }
    }
  });

export const runFixedDepreciationSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  posting_date: z.string().date(),
  asset_id: z.string().uuid().nullable().optional(),
  units_by_asset_id: z.record(z.string().uuid(), nonNegativeMoneyString).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const recordFixedImpairmentSchema = z.object({
  company_id: z.string().uuid(),
  asset_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  event_date: z.string().date(),
  recoverable_amount: nonNegativeMoneyString,
  impairment_expense_account_id: z.string().uuid(),
  accumulated_impairment_account_id: z.string().uuid(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const disposeFixedAssetSchema = z.object({
  company_id: z.string().uuid(),
  asset_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  disposal_date: z.string().date(),
  disposal_proceeds: nonNegativeMoneyString.default("0.0000"),
  proceeds_account_id: z.string().uuid().nullable().optional(),
  gain_account_id: z.string().uuid().nullable().optional(),
  loss_account_id: z.string().uuid().nullable().optional(),
  is_write_off: z.boolean().default(false),
  notes: z.string().trim().max(500).nullable().optional(),
});

// =============================================================================
// 2. INTANGIBLE ASSETS (IAS 38 & IAS 36) VALIDATORS
// =============================================================================
export const createIntangibleAssetSchema = z
  .object({
    company_id: z.string().uuid(),
    asset_code: z.string().trim().min(1).max(40),
    registration_number: z.string().trim().max(100).nullable().optional(),
    category: z.enum([
      "software",
      "license",
      "patent",
      "copyright",
      "trademark",
      "franchise",
      "goodwill",
      "other",
    ]),
    name_ar: z.string().trim().min(2).max(200),
    name_en: z.string().trim().max(200).optional().default(""),
    acquisition_mode: z
      .enum(["purchased", "internally_developed", "business_combination"])
      .default("purchased"),
    useful_life_type: z.enum(["finite", "indefinite"]).default("finite"),
    branch_id: z.string().uuid().nullable().optional(),
    department_id: z.string().uuid().nullable().optional(),
    cost_center_id: z.string().uuid().nullable().optional(),
    project_id: z.string().uuid().nullable().optional(),
    supplier_id: z.string().uuid().nullable().optional(),
    vendor_or_registrar: z.string().trim().max(150).nullable().optional(),
    acquisition_date: z.string().date(),
    available_for_use_date: z.string().date(),
    expiry_or_renewal_date: z.string().date().nullable().optional(),
    acquisition_cost: positiveMoneyString,
    residual_value: nonNegativeMoneyString.default("0.0000"),
    useful_life_months: z.coerce.number().int().min(0).max(1200).default(36),
    amortization_method: z
      .enum(["straight_line", "usage_based", "none_indefinite"])
      .default("straight_line"),
    asset_account_id: z.string().uuid(),
    accumulated_amort_account_id: z.string().uuid().nullable().optional(),
    amort_expense_account_id: z.string().uuid().nullable().optional(),
    impairment_account_id: z.string().uuid().nullable().optional(),
    post_acquisition_journal: z.boolean().default(false),
    funding_account_id: z.string().uuid().nullable().optional(),
    fiscal_period_id: z.string().uuid().nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const cost = parseDecimalToBigInt(data.acquisition_cost, MONEY_DECIMALS);
    const residual = parseDecimalToBigInt(
      data.residual_value || "0",
      MONEY_DECIMALS
    );
    if (residual > cost) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["residual_value"],
        message: "Residual value cannot exceed acquisition cost.",
      });
    }
    const effectiveLifeType =
      data.category === "goodwill" ? "indefinite" : data.useful_life_type;
    if (effectiveLifeType === "finite" && data.useful_life_months <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["useful_life_months"],
        message:
          "Useful life (months) must be greater than zero for finite-life intangible assets.",
      });
    }
    if (data.post_acquisition_journal) {
      if (!data.funding_account_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["funding_account_id"],
          message:
            "Funding account (Cash/Bank/Supplier) is required to auto-post acquisition journal.",
        });
      }
      if (!data.fiscal_period_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fiscal_period_id"],
          message:
            "Open fiscal period is required to auto-post acquisition journal.",
        });
      }
    }
  });

export const runIntangibleAmortizationSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  posting_date: z.string().date(),
  asset_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const recordIntangibleImpairmentTestSchema = z.object({
  company_id: z.string().uuid(),
  asset_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid().nullable().optional(),
  test_date: z.string().date(),
  recoverable_amount: nonNegativeMoneyString,
  impairment_expense_account_id: z.string().uuid().nullable().optional(),
  accumulated_impairment_account_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const disposeIntangibleAssetSchema = z.object({
  company_id: z.string().uuid(),
  asset_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  disposal_date: z.string().date(),
  disposal_proceeds: nonNegativeMoneyString.default("0.0000"),
  proceeds_account_id: z.string().uuid().nullable().optional(),
  gain_account_id: z.string().uuid().nullable().optional(),
  loss_account_id: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
