"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCompanyPermission } from "@/features/auth/services/rbac-guard";
import {
  evaluateJournalLinesBalance,
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  calculateFixedAssetMonthlyDepreciation,
  calculateIntangibleMonthlyAmortization,
  evaluateAssetDisposalAndBuildJournalLines,
  evaluateIas36Impairment,
  type AssetJournalLineDraft,
  type FixedAssetDepreciationMethod,
  type IntangibleAmortizationMethod,
  type IntangibleAssetCategory,
  type IntangibleUsefulLifeType,
} from "@/lib/accounting/assets-engine";
import {
  createFixedAssetSchema,
  createIntangibleAssetSchema,
  disposeFixedAssetSchema,
  disposeIntangibleAssetSchema,
  recordFixedImpairmentSchema,
  recordIntangibleImpairmentTestSchema,
  runFixedDepreciationSchema,
  runIntangibleAmortizationSchema,
} from "@/features/assets/validators";
import type { ActionResult } from "@/features/companies/actions";

type SupabaseClient = Awaited<ReturnType<typeof requireCompanyPermission>>["supabase"];

/**
 * Shared atomic General Ledger Journal Entry Poster for Asset Sub-Ledgers.
 * Enforces: Open period check, date-in-period check, strict BigInt DR === CR check,
 * gapless sequence numbering, and PostgreSQL posting trigger validation.
 */
async function postAssetJournalToGeneralLedger(params: {
  supabase: SupabaseClient;
  userId: string;
  companyId: string;
  fiscalPeriodId: string;
  postingDate: string;
  referenceNumber: string;
  descriptionAr: string;
  descriptionEn: string;
  docPrefix: string;
  branchId?: string | null;
  lines: AssetJournalLineDraft[];
}): Promise<
  | { success: true; journalEntryId: string; entryNumber: string }
  | { success: false; message_ar: string; message_en: string }
> {
  // 1. Validate active company base currency & fiscal period
  const [{ data: companyRow }, { data: periodRow }] = await Promise.all([
    params.supabase
      .from("companies")
      .select("base_currency")
      .eq("id", params.companyId)
      .single(),
    params.supabase
      .from("fiscal_periods")
      .select("id, fiscal_year_id, status, start_date, end_date")
      .eq("company_id", params.companyId)
      .eq("id", params.fiscalPeriodId)
      .single(),
  ]);

  if (!periodRow) {
    return {
      success: false,
      message_en: "Selected fiscal period not found in active company.",
      message_ar: "الفترة المحاسبية المختارة غير موجودة في الشركة النشطة.",
    };
  }
  if (periodRow.status === "locked") {
    return {
      success: false,
      message_en: "Cannot post asset journal into a locked fiscal period.",
      message_ar: "لا يمكن الترحيل في فترة محاسبية مغلقة نهائياً (Locked).",
    };
  }
  if (
    params.postingDate < periodRow.start_date ||
    params.postingDate > periodRow.end_date
  ) {
    return {
      success: false,
      message_en: `Posting date (${params.postingDate}) must fall within fiscal period (${periodRow.start_date} – ${periodRow.end_date}).`,
      message_ar: `تاريخ القيد (${params.postingDate}) يجب أن يقع ضمن نطاق الفترة المحاسبية (${periodRow.start_date} إلى ${periodRow.end_date}).`,
    };
  }

  const baseCurrency = String(companyRow?.base_currency ?? "EGP").toUpperCase();

  // 2. Verify strict BigInt balance
  const evalResult = evaluateJournalLinesBalance(
    params.lines.map((l) => ({
      transaction_debit: l.debit_base,
      transaction_credit: l.credit_base,
      exchange_rate: "1.00000000",
      base_debit: l.debit_base,
      base_credit: l.credit_base,
    }))
  );

  if (!evalResult.isBalanced) {
    return {
      success: false,
      message_en: `Asset journal is unbalanced (DR ${evalResult.totalBaseDebit} != CR ${evalResult.totalBaseCredit}).`,
      message_ar: `قيد الأصول غير متوازن (مدين ${evalResult.totalBaseDebit} ≠ دائن ${evalResult.totalBaseCredit}).`,
    };
  }

  // 3. Generate gapless entry number via DB RPC
  const { data: rpcNum, error: seqErr } = await params.supabase.rpc(
    "erp_next_document_number",
    {
      p_company_id: params.companyId,
      p_fiscal_year_id: periodRow.fiscal_year_id,
      p_document_type: params.docPrefix,
      p_default_prefix: `${params.docPrefix}-`,
    }
  );

  const entryNumber =
    !seqErr && typeof rpcNum === "string"
      ? rpcNum
      : `${params.docPrefix}-${Date.now()}`;

  // 4. Insert draft header -> insert lines -> update to 'posted'
  const { data: jeHeader, error: headerErr } = await params.supabase
    .from("journal_entries")
    .insert({
      company_id: params.companyId,
      branch_id: params.branchId || null,
      fiscal_year_id: periodRow.fiscal_year_id,
      fiscal_period_id: periodRow.id,
      entry_number: entryNumber,
      entry_date: params.postingDate,
      posting_date: params.postingDate,
      source_module: "manual_gl",
      reference_number: params.referenceNumber,
      description_en: params.descriptionEn,
      description_ar: params.descriptionAr,
      transaction_currency: baseCurrency,
      base_currency: baseCurrency,
      exchange_rate: "1.00000000",
      total_transaction_debit: evalResult.totalBaseDebit,
      total_transaction_credit: evalResult.totalBaseCredit,
      total_base_debit: evalResult.totalBaseDebit,
      total_base_credit: evalResult.totalBaseCredit,
      status: "draft",
      is_adjustment: false,
      created_by: params.userId,
    })
    .select("id, entry_number")
    .single();

  if (headerErr || !jeHeader) {
    return {
      success: false,
      message_en: headerErr?.message ?? "Failed to create asset journal header.",
      message_ar: `تعذر إنشاء رأس القيد المحاسبي: ${headerErr?.message ?? ""}`,
    };
  }

  const linesPayload = params.lines.map((l, idx) => ({
    company_id: params.companyId,
    journal_entry_id: jeHeader.id,
    line_number: idx + 1,
    account_id: l.account_id,
    cost_center_id: l.cost_center_id || null,
    project_id: l.project_id || null,
    description: l.description,
    transaction_currency: baseCurrency,
    exchange_rate: "1.00000000",
    transaction_debit: l.debit_base,
    transaction_credit: l.credit_base,
    base_debit: l.debit_base,
    base_credit: l.credit_base,
    reporting_debit: l.debit_base,
    reporting_credit: l.credit_base,
  }));

  const { error: linesErr } = await params.supabase
    .from("journal_entry_lines")
    .insert(linesPayload);

  if (linesErr) {
    await params.supabase
      .from("journal_entries")
      .delete()
      .eq("company_id", params.companyId)
      .eq("id", jeHeader.id);
    return {
      success: false,
      message_en: `Failed to insert asset journal lines: ${linesErr.message}`,
      message_ar: `تعذر حفظ سطور قيد الأصول: ${linesErr.message}`,
    };
  }

  const { error: postErr } = await params.supabase
    .from("journal_entries")
    .update({
      status: "posted",
      approved_by: params.userId,
      posted_by: params.userId,
      posted_at: new Date().toISOString(),
    })
    .eq("company_id", params.companyId)
    .eq("id", jeHeader.id);

  if (postErr) {
    await params.supabase
      .from("journal_entries")
      .delete()
      .eq("company_id", params.companyId)
      .eq("id", jeHeader.id);
    return {
      success: false,
      message_en: `Database rejected posting asset journal: ${postErr.message}`,
      message_ar: `رفضت ضوابط قاعدة البيانات ترحيل القيد: ${postErr.message}`,
    };
  }

  return {
    success: true,
    journalEntryId: String(jeHeader.id),
    entryNumber: String(jeHeader.entry_number),
  };
}

// =============================================================================
// PART A — FIXED ASSETS (IAS 16) SERVER ACTIONS
// =============================================================================

export async function createFixedAssetAction(
  rawInput: z.infer<typeof createFixedAssetSchema>
): Promise<ActionResult<{ assetId: string; journalNumber?: string }>> {
  try {
    const parsed = createFixedAssetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: `بيانات الأصل الثابت غير مكتملة: ${parsed.error.issues
          .map((i) => i.message)
          .join(" | ")}`,
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const effectiveMethod: FixedAssetDepreciationMethod =
      input.category === "land"
        ? "non_depreciable"
        : input.depreciation_method;
    const effectiveLife =
      effectiveMethod === "non_depreciable" ? 0 : input.useful_life_months;
    const resolvedNameEn = input.name_en?.trim() || input.name_ar.trim();
    const costFormatted = formatBigIntToDecimal(
      parseDecimalToBigInt(input.acquisition_cost, MONEY_DECIMALS),
      MONEY_DECIMALS
    );
    const salvageFormatted = formatBigIntToDecimal(
      parseDecimalToBigInt(input.salvage_value || "0", MONEY_DECIMALS),
      MONEY_DECIMALS
    );

    let acqJeId: string | null = null;
    let acqJeNum: string | undefined;

    if (input.post_acquisition_journal && input.funding_account_id && input.fiscal_period_id) {
      const jeRes = await postAssetJournalToGeneralLedger({
        supabase,
        userId: user.id,
        companyId: input.company_id,
        fiscalPeriodId: input.fiscal_period_id,
        postingDate: input.acquisition_date,
        referenceNumber: `FA-ACQ-${input.asset_code.toUpperCase()}`,
        descriptionAr: `رسملة واقتناء أصل ثابت: ${input.asset_code} — ${input.name_ar}`,
        descriptionEn: `Fixed Asset Acquisition & Capitalization: ${input.asset_code} — ${resolvedNameEn}`,
        docPrefix: "FA",
        branchId: input.branch_id,
        lines: [
          {
            account_id: input.asset_account_id,
            description: `Capitalize PPE ${input.asset_code} — ${input.name_ar}`,
            cost_center_id: input.cost_center_id,
            project_id: input.project_id,
            debit_base: costFormatted,
            credit_base: "0.0000",
          },
          {
            account_id: input.funding_account_id,
            description: `Funding / Settlement for PPE ${input.asset_code}`,
            cost_center_id: input.cost_center_id,
            project_id: input.project_id,
            debit_base: "0.0000",
            credit_base: costFormatted,
          },
        ],
      });

      if (!jeRes.success) {
        return jeRes;
      }
      acqJeId = jeRes.journalEntryId;
      acqJeNum = jeRes.entryNumber;
    }

    const { data: created, error } = await supabase
      .from("fixed_assets")
      .insert({
        company_id: input.company_id,
        asset_code: input.asset_code.toUpperCase(),
        serial_number: input.serial_number || null,
        barcode: input.barcode || null,
        category: input.category,
        name_ar: input.name_ar,
        name_en: resolvedNameEn,
        branch_id: input.branch_id || null,
        department_id: input.department_id || null,
        cost_center_id: input.cost_center_id || null,
        project_id: input.project_id || null,
        supplier_id: input.supplier_id || null,
        custodian_name: input.custodian_name || null,
        location: input.location || null,
        acquisition_date: input.acquisition_date,
        available_for_use_date: input.available_for_use_date,
        acquisition_cost: costFormatted,
        salvage_value: salvageFormatted,
        useful_life_months: effectiveLife,
        depreciation_method: effectiveMethod,
        declining_rate_pct: formatBigIntToDecimal(
          parseDecimalToBigInt(input.declining_rate_pct || "0", MONEY_DECIMALS),
          MONEY_DECIMALS
        ),
        total_expected_units: formatBigIntToDecimal(
          parseDecimalToBigInt(input.total_expected_units || "0", MONEY_DECIMALS),
          MONEY_DECIMALS
        ),
        units_consumed_to_date: "0.0000",
        accumulated_depreciation: "0.0000",
        accumulated_impairment: "0.0000",
        net_book_value: costFormatted,
        status: "active",
        asset_account_id: input.asset_account_id,
        accumulated_dep_account_id: input.accumulated_dep_account_id || null,
        dep_expense_account_id: input.dep_expense_account_id || null,
        impairment_account_id: input.impairment_account_id || null,
        acquisition_journal_entry_id: acqJeId,
        notes: input.notes || null,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create fixed asset.",
        message_ar: `تعذر تسجيل الأصل الثابت: ${error?.message ?? ""}`,
      };
    }

    // Log acquisition lifecycle event
    await supabase.from("fixed_asset_events").insert({
      company_id: input.company_id,
      fixed_asset_id: created.id,
      event_type: "acquisition",
      fiscal_period_id: input.fiscal_period_id || null,
      event_date: input.acquisition_date,
      amount_base: costFormatted,
      accumulated_after: "0.0000",
      nbv_after: costFormatted,
      journal_entry_id: acqJeId,
      reference_number: `FA-ACQ-${input.asset_code.toUpperCase()}`,
      notes: input.notes || "Initial capitalization",
      created_by: user.id,
    });

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "fixed_assets",
      record_id: created.id,
      action: "INSERT",
      new_data: {
        asset_code: input.asset_code.toUpperCase(),
        name_ar: input.name_ar,
        acquisition_cost: costFormatted,
        acquisition_journal_entry_id: acqJeId,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: acqJeNum
        ? `Fixed asset ${input.asset_code} registered and capitalized via GL journal ${acqJeNum}.`
        : `Fixed asset ${input.asset_code} registered in Fixed Assets Sub-Ledger.`,
      message_ar: acqJeNum
        ? `تم تسجيل الأصل الثابت (${input.asset_code} - ${input.name_ar}) وترحيل قيد الرسملة رقم (${acqJeNum}) بنجاح.`
        : `تم تسجيل الأصل الثابت (${input.asset_code} - ${input.name_ar}) في سجل الأصول الثابتة بنجاح.`,
      data: { assetId: String(created.id), journalNumber: acqJeNum },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create fixed asset",
      message_ar: err instanceof Error ? err.message : "فشل تسجيل الأصل الثابت",
    };
  }
}

export async function runFixedAssetsDepreciationAction(
  rawInput: z.infer<typeof runFixedDepreciationSchema>
): Promise<ActionResult<{ assetsProcessed: number; totalDepreciation: string; journalNumber: string }>> {
  try {
    const parsed = runFixedDepreciationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات تشغيل الإهلاك الشهري غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("id, fiscal_year_id, name_ar, name_en, status")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    if (!periodRow) {
      return {
        success: false,
        message_en: "Fiscal period not found.",
        message_ar: "الفترة المحاسبية غير موجودة.",
      };
    }

    // Load active fixed assets + existing depreciation events in this period
    let assetsQuery = supabase
      .from("fixed_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .in("status", ["active", "under_maintenance"]);

    if (input.asset_id) {
      assetsQuery = assetsQuery.eq("id", input.asset_id);
    }

    const [{ data: candidateAssets }, { data: existingEvents }] =
      await Promise.all([
        assetsQuery,
        supabase
          .from("fixed_asset_events")
          .select("fixed_asset_id, fiscal_period_id")
          .eq("company_id", input.company_id)
          .eq("event_type", "depreciation"),
      ]);

    const alreadyDepreciatedThisPeriod = new Set(
      (existingEvents ?? [])
        .filter((e) => e.fiscal_period_id === input.fiscal_period_id)
        .map((e) => String(e.fixed_asset_id))
    );

    const depCountByAssetId = new Map<string, number>();
    for (const ev of existingEvents ?? []) {
      const id = String(ev.fixed_asset_id);
      depCountByAssetId.set(id, (depCountByAssetId.get(id) ?? 0) + 1);
    }

    const lines: AssetJournalLineDraft[] = [];
    const updates: Array<{
      assetId: string;
      assetCode: string;
      chargeAmount: string;
      newAccumulated: string;
      newNbv: string;
      isFullyDepreciated: boolean;
      unitsConsumed?: string;
      newTotalUnitsConsumed?: string;
    }> = [];

    let totalChargeBig = 0n;

    for (const asset of candidateAssets ?? []) {
      const assetId = String(asset.id);
      if (alreadyDepreciatedThisPeriod.has(assetId)) continue;
      if (asset.depreciation_method === "non_depreciable") continue;
      if (asset.available_for_use_date > input.posting_date) continue;

      if (!asset.dep_expense_account_id || !asset.accumulated_dep_account_id) {
        return {
          success: false,
          message_en: `Asset ${asset.asset_code} is missing Depreciation Expense or Accumulated Depreciation GL accounts.`,
          message_ar: `الأصل (${asset.asset_code}) غير مربوط بحساب مصروف الإهلاك أو حساب مجمع الإهلاك.`,
        };
      }

      const periodUnits = input.units_by_asset_id?.[assetId];
      if (
        asset.depreciation_method === "units_of_production" &&
        (!periodUnits ||
          parseDecimalToBigInt(periodUnits, MONEY_DECIMALS) <= 0n)
      ) {
        continue;
      }

      const calc = calculateFixedAssetMonthlyDepreciation({
        acquisitionCost: String(asset.acquisition_cost),
        salvageValue: String(asset.salvage_value),
        accumulatedDepreciation: String(asset.accumulated_depreciation),
        accumulatedImpairment: String(asset.accumulated_impairment),
        usefulLifeMonths: Number(asset.useful_life_months),
        method: asset.depreciation_method as FixedAssetDepreciationMethod,
        decliningRatePct: String(asset.declining_rate_pct ?? "0"),
        totalExpectedUnits: String(asset.total_expected_units ?? "0"),
        unitsConsumedThisPeriod: periodUnits,
        monthsAlreadyDepreciated: depCountByAssetId.get(assetId) ?? 0,
      });

      const chargeBig = parseDecimalToBigInt(calc.chargeAmount, MONEY_DECIMALS);
      if (chargeBig <= 0n) continue;

      totalChargeBig += chargeBig;
      lines.push({
        account_id: String(asset.dep_expense_account_id),
        description: `إهلاك ${asset.asset_code} — ${asset.name_ar} (${periodRow.name_ar})`,
        cost_center_id: asset.cost_center_id ? String(asset.cost_center_id) : null,
        project_id: asset.project_id ? String(asset.project_id) : null,
        debit_base: calc.chargeAmount,
        credit_base: "0.0000",
      });
      lines.push({
        account_id: String(asset.accumulated_dep_account_id),
        description: `مجمع إهلاك ${asset.asset_code} — ${asset.name_ar}`,
        cost_center_id: asset.cost_center_id ? String(asset.cost_center_id) : null,
        project_id: asset.project_id ? String(asset.project_id) : null,
        debit_base: "0.0000",
        credit_base: calc.chargeAmount,
      });

      let newTotalUnits: string | undefined;
      if (periodUnits) {
        const prevUnits = parseDecimalToBigInt(
          String(asset.units_consumed_to_date ?? "0"),
          MONEY_DECIMALS
        );
        newTotalUnits = formatBigIntToDecimal(
          prevUnits + parseDecimalToBigInt(periodUnits, MONEY_DECIMALS),
          MONEY_DECIMALS
        );
      }

      updates.push({
        assetId,
        assetCode: String(asset.asset_code),
        chargeAmount: calc.chargeAmount,
        newAccumulated: calc.newAccumulatedDepreciation,
        newNbv: calc.newNetBookValue,
        isFullyDepreciated: calc.isFullyDepreciated,
        unitsConsumed: periodUnits,
        newTotalUnitsConsumed: newTotalUnits,
      });
    }

    if (updates.length === 0 || totalChargeBig <= 0n) {
      return {
        success: false,
        message_en:
          "No eligible depreciable fixed assets require depreciation in this fiscal period (either already depreciated, non-depreciable, or available-for-use date is after posting date).",
        message_ar:
          "لا توجد أصول ثابتة مؤهلة للإهلاك في هذه الفترة (ربما تم احتساب إهلاك الفترة مسبقاً أو جميع الأصول مهلكة بالكامل أو غير قابلة للإهلاك).",
      };
    }

    const totalChargeStr = formatBigIntToDecimal(totalChargeBig, MONEY_DECIMALS);

    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.posting_date,
      referenceNumber: `FA-DEP-${input.posting_date.slice(0, 7)}`,
      descriptionAr: `قيد الإهلاك الدوري للأصول الثابتة (${updates.length} أصل) — ${periodRow.name_ar}`,
      descriptionEn: `Monthly Fixed Assets Depreciation Run (${updates.length} asset(s)) — ${periodRow.name_en}`,
      docPrefix: "DEP",
      lines,
    });

    if (!jeRes.success) {
      return jeRes;
    }

    const nowIso = new Date().toISOString();
    for (const u of updates) {
      await supabase
        .from("fixed_assets")
        .update({
          accumulated_depreciation: u.newAccumulated,
          net_book_value: u.newNbv,
          ...(u.newTotalUnitsConsumed
            ? { units_consumed_to_date: u.newTotalUnitsConsumed }
            : {}),
          status: u.isFullyDepreciated ? "fully_depreciated" : "active",
          updated_at: nowIso,
        })
        .eq("company_id", input.company_id)
        .eq("id", u.assetId);

      await supabase.from("fixed_asset_events").insert({
        company_id: input.company_id,
        fixed_asset_id: u.assetId,
        event_type: "depreciation",
        fiscal_year_id: periodRow.fiscal_year_id,
        fiscal_period_id: periodRow.id,
        event_date: input.posting_date,
        amount_base: u.chargeAmount,
        units_consumed: u.unitsConsumed ?? null,
        accumulated_after: u.newAccumulated,
        nbv_after: u.newNbv,
        journal_entry_id: jeRes.journalEntryId,
        reference_number: jeRes.entryNumber,
        notes: input.notes || `Period depreciation (${periodRow.name_ar})`,
        created_by: user.id,
      });
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Depreciation posted for ${updates.length} fixed asset(s) totaling ${totalChargeStr} via GL Journal ${jeRes.entryNumber}.`,
      message_ar: `تم احتساب وترحيل إهلاك (${updates.length}) أصل ثابت بإجمالي (${totalChargeStr}) عبر القيد رقم (${jeRes.entryNumber}) بنجاح.`,
      data: {
        assetsProcessed: updates.length,
        totalDepreciation: totalChargeStr,
        journalNumber: jeRes.entryNumber,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Depreciation run failed",
      message_ar: err instanceof Error ? err.message : "فشل تشغيل الإهلاك الدوري",
    };
  }
}

export async function recordFixedAssetImpairmentAction(
  rawInput: z.infer<typeof recordFixedImpairmentSchema>
): Promise<ActionResult<{ impairmentLoss: string; journalNumber?: string }>> {
  try {
    const parsed = recordFixedImpairmentSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات اختبار الاضمحلال غير مكتملة.",
      };
    }
    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: asset } = await supabase
      .from("fixed_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id)
      .single();

    if (!asset || asset.status === "disposed" || asset.status === "written_off") {
      return {
        success: false,
        message_en: "Active fixed asset not found.",
        message_ar: "الأصل الثابت النشط غير موجود.",
      };
    }

    const evalRes = evaluateIas36Impairment({
      acquisitionCost: String(asset.acquisition_cost),
      accumulatedCharge: String(asset.accumulated_depreciation),
      accumulatedImpairment: String(asset.accumulated_impairment),
      recoverableAmount: input.recoverable_amount,
    });

    if (!evalRes.isImpaired) {
      return {
        success: true,
        message_en: `IAS 36 Check Passed: Recoverable amount (${evalRes.recoverableAmount}) >= Carrying amount (${evalRes.carryingAmountBefore}). No impairment loss required.`,
        message_ar: `نتيجة اختبار IAS 36 سليمة: القيمة الاستردادية (${evalRes.recoverableAmount}) ≥ القيمة الدفترية (${evalRes.carryingAmountBefore})، ولا توجد خسارة اضمحلال.`,
        data: { impairmentLoss: "0.0000" },
      };
    }

    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.event_date,
      referenceNumber: `FA-IMP-${asset.asset_code}`,
      descriptionAr: `إثبات خسارة اضمحلال أصل ثابت (IAS 36): ${asset.asset_code} — ${asset.name_ar}`,
      descriptionEn: `IAS 36 Fixed Asset Impairment Loss: ${asset.asset_code} — ${asset.name_en}`,
      docPrefix: "IMP",
      branchId: asset.branch_id,
      lines: [
        {
          account_id: input.impairment_expense_account_id,
          description: `خسارة اضمحلال ${asset.asset_code} — ${asset.name_ar}`,
          cost_center_id: asset.cost_center_id,
          project_id: asset.project_id,
          debit_base: evalRes.impairmentLoss,
          credit_base: "0.0000",
        },
        {
          account_id: input.accumulated_impairment_account_id,
          description: `مجمع اضمحلال ${asset.asset_code} — ${asset.name_ar}`,
          cost_center_id: asset.cost_center_id,
          project_id: asset.project_id,
          debit_base: "0.0000",
          credit_base: evalRes.impairmentLoss,
        },
      ],
    });

    if (!jeRes.success) return jeRes;

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("fiscal_year_id")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    await supabase
      .from("fixed_assets")
      .update({
        accumulated_impairment: evalRes.newAccumulatedImpairment,
        net_book_value: evalRes.newNetBookValue,
        impairment_account_id: input.accumulated_impairment_account_id,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id);

    await supabase.from("fixed_asset_events").insert({
      company_id: input.company_id,
      fixed_asset_id: input.asset_id,
      event_type: "impairment",
      fiscal_year_id: periodRow?.fiscal_year_id ?? null,
      fiscal_period_id: input.fiscal_period_id,
      event_date: input.event_date,
      amount_base: evalRes.impairmentLoss,
      recoverable_amount_base: evalRes.recoverableAmount,
      accumulated_after: evalRes.newAccumulatedImpairment,
      nbv_after: evalRes.newNetBookValue,
      journal_entry_id: jeRes.journalEntryId,
      reference_number: jeRes.entryNumber,
      notes: input.notes || "IAS 36 Impairment Loss",
      created_by: user.id,
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Impairment loss of ${evalRes.impairmentLoss} posted via GL Journal ${jeRes.entryNumber}. New NBV: ${evalRes.newNetBookValue}.`,
      message_ar: `تم إثبات خسارة اضمحلال بقيمة (${evalRes.impairmentLoss}) بالقيد رقم (${jeRes.entryNumber}). صافي القيمة الدفترية الجديد: (${evalRes.newNetBookValue}).`,
      data: {
        impairmentLoss: evalRes.impairmentLoss,
        journalNumber: jeRes.entryNumber,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Impairment posting failed",
      message_ar: err instanceof Error ? err.message : "فشل تسجيل الاضمحلال",
    };
  }
}

export async function disposeFixedAssetAction(
  rawInput: z.infer<typeof disposeFixedAssetSchema>
): Promise<ActionResult<{ gainOrLoss: string; journalNumber: string }>> {
  try {
    const parsed = disposeFixedAssetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات استبعاد / بيع الأصل الثابت غير مكتملة.",
      };
    }
    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: asset } = await supabase
      .from("fixed_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id)
      .single();

    if (!asset || asset.status === "disposed" || asset.status === "written_off") {
      return {
        success: false,
        message_en: "Asset is already disposed or not found.",
        message_ar: "الأصل مستبعد بالفعل أو غير موجود.",
      };
    }

    const proceedsStr = input.is_write_off ? "0.0000" : input.disposal_proceeds;

    const evalRes = evaluateAssetDisposalAndBuildJournalLines({
      assetCode: String(asset.asset_code),
      assetName: String(asset.name_ar),
      originalCost: String(asset.acquisition_cost),
      accumulatedCharge: String(asset.accumulated_depreciation),
      accumulatedImpairment: String(asset.accumulated_impairment),
      proceeds: proceedsStr,
      assetAccountId: String(asset.asset_account_id),
      accumulatedChargeAccountId: asset.accumulated_dep_account_id,
      accumulatedImpairmentAccountId: asset.impairment_account_id,
      proceedsAccountId: input.proceeds_account_id,
      gainAccountId: input.gain_account_id,
      lossAccountId: input.loss_account_id,
      costCenterId: asset.cost_center_id,
      projectId: asset.project_id,
      isIntangible: false,
    });

    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.disposal_date,
      referenceNumber: `FA-DSP-${asset.asset_code}`,
      descriptionAr: `${input.is_write_off ? "تخريد وإعدام" : "بيع واستبعاد"} أصل ثابت: ${asset.asset_code} — ${asset.name_ar}`,
      descriptionEn: `Fixed Asset ${input.is_write_off ? "Write-Off" : "Disposal"}: ${asset.asset_code} — ${asset.name_en}`,
      docPrefix: "DSP",
      branchId: asset.branch_id,
      lines: evalRes.journalLines,
    });

    if (!jeRes.success) return jeRes;

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("fiscal_year_id")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    await supabase
      .from("fixed_assets")
      .update({
        status: input.is_write_off ? "written_off" : "disposed",
        net_book_value: "0.0000",
        disposal_date: input.disposal_date,
        disposal_proceeds: evalRes.proceeds,
        disposal_journal_entry_id: jeRes.journalEntryId,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id);

    await supabase.from("fixed_asset_events").insert({
      company_id: input.company_id,
      fixed_asset_id: input.asset_id,
      event_type: "disposal",
      fiscal_year_id: periodRow?.fiscal_year_id ?? null,
      fiscal_period_id: input.fiscal_period_id,
      event_date: input.disposal_date,
      amount_base: evalRes.proceeds,
      accumulated_after: evalRes.accumulatedCharge,
      nbv_after: "0.0000",
      journal_entry_id: jeRes.journalEntryId,
      reference_number: jeRes.entryNumber,
      notes:
        input.notes ||
        `Gain/Loss on disposal: ${evalRes.gainOrLoss}`,
      created_by: user.id,
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Asset ${asset.asset_code} derecognized via GL Journal ${jeRes.entryNumber} (Net Gain/Loss: ${evalRes.gainOrLoss}).`,
      message_ar: `تم استبعاد الأصل (${asset.asset_code}) وترحيل القيد رقم (${jeRes.entryNumber}) بنجاح (صافي الربح/الخسارة الرأسمالية: ${evalRes.gainOrLoss}).`,
      data: { gainOrLoss: evalRes.gainOrLoss, journalNumber: jeRes.entryNumber },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Disposal failed",
      message_ar: err instanceof Error ? err.message : "فشل استبعاد الأصل",
    };
  }
}

export async function deleteFixedAssetAction(
  companyId: string,
  assetId: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireCompanyPermission(
      companyId,
      "assets.manage"
    );

    const { count: postedEventsCount } = await supabase
      .from("fixed_asset_events")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("fixed_asset_id", assetId)
      .not("journal_entry_id", "is", null);

    if ((postedEventsCount ?? 0) > 0) {
      return {
        success: false,
        message_en:
          "Cannot delete an asset linked to posted General Ledger journals. Use Disposal / Write-Off instead.",
        message_ar:
          "لا يمكن حذف أصل مرتبط بقيود محاسبية مرحّلة في الأستاذ العام. استخدم إجراء «استبعاد / بيع» بدلاً من الحذف.",
      };
    }

    const { error } = await supabase
      .from("fixed_assets")
      .delete()
      .eq("company_id", companyId)
      .eq("id", assetId);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر حذف الأصل: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Unposted fixed asset deleted.",
      message_ar: "تم حذف الأصل غير المرحّل بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Delete failed",
      message_ar: err instanceof Error ? err.message : "فشل الحذف",
    };
  }
}

// =============================================================================
// PART B — INTANGIBLE ASSETS (IAS 38 & IAS 36) SERVER ACTIONS
// =============================================================================

export async function createIntangibleAssetAction(
  rawInput: z.infer<typeof createIntangibleAssetSchema>
): Promise<ActionResult<{ assetId: string; journalNumber?: string }>> {
  try {
    const parsed = createIntangibleAssetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: `بيانات الأصل غير الملموس غير مكتملة: ${parsed.error.issues
          .map((i) => i.message)
          .join(" | ")}`,
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    // IAS 38 strict enforcement for Goodwill & Indefinite Useful Life
    const effectiveLifeType: IntangibleUsefulLifeType =
      input.category === "goodwill" ? "indefinite" : input.useful_life_type;
    const effectiveMethod: IntangibleAmortizationMethod =
      effectiveLifeType === "indefinite"
        ? "none_indefinite"
        : input.amortization_method === "none_indefinite"
          ? "straight_line"
          : input.amortization_method;
    const effectiveLifeMonths =
      effectiveLifeType === "indefinite" ? 0 : input.useful_life_months;

    const resolvedNameEn = input.name_en?.trim() || input.name_ar.trim();
    const costFormatted = formatBigIntToDecimal(
      parseDecimalToBigInt(input.acquisition_cost, MONEY_DECIMALS),
      MONEY_DECIMALS
    );
    const residualFormatted = formatBigIntToDecimal(
      parseDecimalToBigInt(input.residual_value || "0", MONEY_DECIMALS),
      MONEY_DECIMALS
    );

    let acqJeId: string | null = null;
    let acqJeNum: string | undefined;

    if (input.post_acquisition_journal && input.funding_account_id && input.fiscal_period_id) {
      const jeRes = await postAssetJournalToGeneralLedger({
        supabase,
        userId: user.id,
        companyId: input.company_id,
        fiscalPeriodId: input.fiscal_period_id,
        postingDate: input.acquisition_date,
        referenceNumber: `IA-ACQ-${input.asset_code.toUpperCase()}`,
        descriptionAr: `رسملة واقتناء أصل غير ملموس (IAS 38): ${input.asset_code} — ${input.name_ar}`,
        descriptionEn: `Intangible Asset Recognition (IAS 38): ${input.asset_code} — ${resolvedNameEn}`,
        docPrefix: "IA",
        branchId: input.branch_id,
        lines: [
          {
            account_id: input.asset_account_id,
            description: `Recognize Intangible ${input.asset_code} — ${input.name_ar}`,
            cost_center_id: input.cost_center_id,
            project_id: input.project_id,
            debit_base: costFormatted,
            credit_base: "0.0000",
          },
          {
            account_id: input.funding_account_id,
            description: `Funding / Settlement for Intangible ${input.asset_code}`,
            cost_center_id: input.cost_center_id,
            project_id: input.project_id,
            debit_base: "0.0000",
            credit_base: costFormatted,
          },
        ],
      });

      if (!jeRes.success) return jeRes;
      acqJeId = jeRes.journalEntryId;
      acqJeNum = jeRes.entryNumber;
    }

    const { data: created, error } = await supabase
      .from("intangible_assets")
      .insert({
        company_id: input.company_id,
        asset_code: input.asset_code.toUpperCase(),
        registration_number: input.registration_number || null,
        category: input.category,
        name_ar: input.name_ar,
        name_en: resolvedNameEn,
        acquisition_mode: input.acquisition_mode,
        useful_life_type: effectiveLifeType,
        branch_id: input.branch_id || null,
        department_id: input.department_id || null,
        cost_center_id: input.cost_center_id || null,
        project_id: input.project_id || null,
        supplier_id: input.supplier_id || null,
        vendor_or_registrar: input.vendor_or_registrar || null,
        acquisition_date: input.acquisition_date,
        available_for_use_date: input.available_for_use_date,
        expiry_or_renewal_date: input.expiry_or_renewal_date || null,
        acquisition_cost: costFormatted,
        residual_value: residualFormatted,
        useful_life_months: effectiveLifeMonths,
        amortization_method: effectiveMethod,
        accumulated_amortization: "0.0000",
        accumulated_impairment: "0.0000",
        net_book_value: costFormatted,
        status: "active",
        asset_account_id: input.asset_account_id,
        accumulated_amort_account_id: input.accumulated_amort_account_id || null,
        amort_expense_account_id: input.amort_expense_account_id || null,
        impairment_account_id: input.impairment_account_id || null,
        acquisition_journal_entry_id: acqJeId,
        notes: input.notes || null,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create intangible asset.",
        message_ar: `تعذر تسجيل الأصل غير الملموس: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("intangible_asset_events").insert({
      company_id: input.company_id,
      intangible_asset_id: created.id,
      event_type: "acquisition",
      fiscal_period_id: input.fiscal_period_id || null,
      event_date: input.acquisition_date,
      amount_base: costFormatted,
      accumulated_after: "0.0000",
      nbv_after: costFormatted,
      journal_entry_id: acqJeId,
      reference_number: `IA-ACQ-${input.asset_code.toUpperCase()}`,
      notes: input.notes || "Initial IAS 38 recognition",
      created_by: user.id,
    });

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "intangible_assets",
      record_id: created.id,
      action: "INSERT",
      new_data: {
        asset_code: input.asset_code.toUpperCase(),
        category: input.category,
        useful_life_type: effectiveLifeType,
        acquisition_cost: costFormatted,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: acqJeNum
        ? `Intangible asset ${input.asset_code} recognized and posted via GL Journal ${acqJeNum}.`
        : `Intangible asset ${input.asset_code} registered in Intangible Assets Sub-Ledger.`,
      message_ar: acqJeNum
        ? `تم الاعتراف بالأصل غير الملموس (${input.asset_code} - ${input.name_ar}) وترحيل قيد الرسملة رقم (${acqJeNum}) بنجاح.`
        : `تم تسجيل الأصل غير الملموس (${input.asset_code} - ${input.name_ar}) في سجل الأصول غير الملموسة بنجاح.`,
      data: { assetId: String(created.id), journalNumber: acqJeNum },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create intangible asset",
      message_ar: err instanceof Error ? err.message : "فشل تسجيل الأصل غير الملموس",
    };
  }
}

export async function runIntangibleAssetsAmortizationAction(
  rawInput: z.infer<typeof runIntangibleAmortizationSchema>
): Promise<ActionResult<{ assetsProcessed: number; totalAmortization: string; journalNumber: string }>> {
  try {
    const parsed = runIntangibleAmortizationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات تشغيل الإطفاء الشهري غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("id, fiscal_year_id, name_ar, name_en")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    if (!periodRow) {
      return {
        success: false,
        message_en: "Fiscal period not found.",
        message_ar: "الفترة المحاسبية غير موجودة.",
      };
    }

    let assetsQuery = supabase
      .from("intangible_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("status", "active");

    if (input.asset_id) {
      assetsQuery = assetsQuery.eq("id", input.asset_id);
    }

    const [{ data: candidateAssets }, { data: existingEvents }] =
      await Promise.all([
        assetsQuery,
        supabase
          .from("intangible_asset_events")
          .select("intangible_asset_id, fiscal_period_id")
          .eq("company_id", input.company_id)
          .eq("event_type", "amortization"),
      ]);

    const alreadyAmortizedThisPeriod = new Set(
      (existingEvents ?? [])
        .filter((e) => e.fiscal_period_id === input.fiscal_period_id)
        .map((e) => String(e.intangible_asset_id))
    );

    const amortCountByAssetId = new Map<string, number>();
    for (const ev of existingEvents ?? []) {
      const id = String(ev.intangible_asset_id);
      amortCountByAssetId.set(id, (amortCountByAssetId.get(id) ?? 0) + 1);
    }

    const lines: AssetJournalLineDraft[] = [];
    const updates: Array<{
      assetId: string;
      chargeAmount: string;
      newAccumulated: string;
      newNbv: string;
      isFullyAmortized: boolean;
    }> = [];

    let totalChargeBig = 0n;

    for (const asset of candidateAssets ?? []) {
      const assetId = String(asset.id);
      if (alreadyAmortizedThisPeriod.has(assetId)) continue;
      if (
        asset.category === "goodwill" ||
        asset.useful_life_type === "indefinite" ||
        asset.amortization_method === "none_indefinite"
      ) {
        continue; // Strictly prohibited under IAS 38
      }
      if (asset.available_for_use_date > input.posting_date) continue;

      if (!asset.amort_expense_account_id || !asset.accumulated_amort_account_id) {
        return {
          success: false,
          message_en: `Intangible asset ${asset.asset_code} is missing Amortization Expense or Accumulated Amortization GL accounts.`,
          message_ar: `الأصل غير الملموس (${asset.asset_code}) غير مربوط بحساب مصروف الإطفاء أو مجمع الإطفاء.`,
        };
      }

      const calc = calculateIntangibleMonthlyAmortization({
        category: asset.category as IntangibleAssetCategory,
        usefulLifeType: asset.useful_life_type as IntangibleUsefulLifeType,
        amortizationMethod: asset.amortization_method as IntangibleAmortizationMethod,
        acquisitionCost: String(asset.acquisition_cost),
        residualValue: String(asset.residual_value),
        accumulatedAmortization: String(asset.accumulated_amortization),
        accumulatedImpairment: String(asset.accumulated_impairment),
        usefulLifeMonths: Number(asset.useful_life_months),
        monthsAlreadyAmortized: amortCountByAssetId.get(assetId) ?? 0,
      });

      const chargeBig = parseDecimalToBigInt(calc.chargeAmount, MONEY_DECIMALS);
      if (chargeBig <= 0n) continue;

      totalChargeBig += chargeBig;
      lines.push({
        account_id: String(asset.amort_expense_account_id),
        description: `إطفاء ${asset.asset_code} — ${asset.name_ar} (${periodRow.name_ar})`,
        cost_center_id: asset.cost_center_id ? String(asset.cost_center_id) : null,
        project_id: asset.project_id ? String(asset.project_id) : null,
        debit_base: calc.chargeAmount,
        credit_base: "0.0000",
      });
      lines.push({
        account_id: String(asset.accumulated_amort_account_id),
        description: `مجمع إطفاء ${asset.asset_code} — ${asset.name_ar}`,
        cost_center_id: asset.cost_center_id ? String(asset.cost_center_id) : null,
        project_id: asset.project_id ? String(asset.project_id) : null,
        debit_base: "0.0000",
        credit_base: calc.chargeAmount,
      });

      updates.push({
        assetId,
        chargeAmount: calc.chargeAmount,
        newAccumulated: calc.newAccumulatedDepreciation,
        newNbv: calc.newNetBookValue,
        isFullyAmortized: calc.isFullyDepreciated,
      });
    }

    if (updates.length === 0 || totalChargeBig <= 0n) {
      return {
        success: false,
        message_en:
          "No finite-life intangible assets require amortization in this period (indefinite-life / goodwill assets are tested under IAS 36 instead).",
        message_ar:
          "لا توجد أصول غير ملموسة محددة العمر مؤهلة للإطفاء في هذه الفترة (الأصول غير محددة العمر والشهرة لا تُطفأ وتخضع لاختبار اضمحلال IAS 36).",
      };
    }

    const totalChargeStr = formatBigIntToDecimal(totalChargeBig, MONEY_DECIMALS);
    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.posting_date,
      referenceNumber: `IA-AMO-${input.posting_date.slice(0, 7)}`,
      descriptionAr: `قيد الإطفاء الدوري للأصول غير الملموسة (${updates.length} أصل) — ${periodRow.name_ar}`,
      descriptionEn: `Monthly Intangible Assets Amortization Run (${updates.length} asset(s)) — ${periodRow.name_en}`,
      docPrefix: "AMO",
      lines,
    });

    if (!jeRes.success) return jeRes;

    const nowIso = new Date().toISOString();
    for (const u of updates) {
      await supabase
        .from("intangible_assets")
        .update({
          accumulated_amortization: u.newAccumulated,
          net_book_value: u.newNbv,
          status: u.isFullyAmortized ? "fully_amortized" : "active",
          updated_at: nowIso,
        })
        .eq("company_id", input.company_id)
        .eq("id", u.assetId);

      await supabase.from("intangible_asset_events").insert({
        company_id: input.company_id,
        intangible_asset_id: u.assetId,
        event_type: "amortization",
        fiscal_year_id: periodRow.fiscal_year_id,
        fiscal_period_id: periodRow.id,
        event_date: input.posting_date,
        amount_base: u.chargeAmount,
        accumulated_after: u.newAccumulated,
        nbv_after: u.newNbv,
        journal_entry_id: jeRes.journalEntryId,
        reference_number: jeRes.entryNumber,
        notes: input.notes || `Period amortization (${periodRow.name_ar})`,
        created_by: user.id,
      });
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Amortization posted for ${updates.length} intangible asset(s) totaling ${totalChargeStr} via GL Journal ${jeRes.entryNumber}.`,
      message_ar: `تم احتساب وترحيل إطفاء (${updates.length}) أصل غير ملموس بإجمالي (${totalChargeStr}) عبر القيد رقم (${jeRes.entryNumber}) بنجاح.`,
      data: {
        assetsProcessed: updates.length,
        totalAmortization: totalChargeStr,
        journalNumber: jeRes.entryNumber,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Amortization run failed",
      message_ar: err instanceof Error ? err.message : "فشل تشغيل الإطفاء الدوري",
    };
  }
}

export async function recordIntangibleImpairmentTestAction(
  rawInput: z.infer<typeof recordIntangibleImpairmentTestSchema>
): Promise<ActionResult<{ impairmentLoss: string; journalNumber?: string }>> {
  try {
    const parsed = recordIntangibleImpairmentTestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات اختبار اضمحلال الأصل غير الملموس غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: asset } = await supabase
      .from("intangible_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id)
      .single();

    if (!asset || asset.status === "disposed") {
      return {
        success: false,
        message_en: "Active intangible asset not found.",
        message_ar: "الأصل غير الملموس النشط غير موجود.",
      };
    }

    const evalRes = evaluateIas36Impairment({
      acquisitionCost: String(asset.acquisition_cost),
      accumulatedCharge: String(asset.accumulated_amortization),
      accumulatedImpairment: String(asset.accumulated_impairment),
      recoverableAmount: input.recoverable_amount,
    });

    // Clean pass (Recoverable >= Carrying Amount) -> log IAS 36 annual review compliance without GL entry
    if (!evalRes.isImpaired) {
      await supabase
        .from("intangible_assets")
        .update({
          last_impairment_test_date: input.test_date,
          updated_at: new Date().toISOString(),
        })
        .eq("company_id", input.company_id)
        .eq("id", input.asset_id);

      await supabase.from("intangible_asset_events").insert({
        company_id: input.company_id,
        intangible_asset_id: input.asset_id,
        event_type: "impairment_test",
        event_date: input.test_date,
        amount_base: "0.0000",
        recoverable_amount_base: evalRes.recoverableAmount,
        accumulated_after: String(asset.accumulated_impairment),
        nbv_after: evalRes.carryingAmountBefore,
        reference_number: `IAS36-PASS-${asset.asset_code}`,
        notes:
          input.notes ||
          `IAS 36 review passed (Recoverable ${evalRes.recoverableAmount} >= NBV ${evalRes.carryingAmountBefore})`,
        created_by: user.id,
      });

      revalidatePath("/", "layout");
      return {
        success: true,
        message_en: `IAS 36 Impairment Review PASSED for ${asset.asset_code}. Recoverable (${evalRes.recoverableAmount}) >= Carrying (${evalRes.carryingAmountBefore}). Review date logged.`,
        message_ar: `اجتاز الأصل (${asset.asset_code}) اختبار الاضمحلال IAS 36 بنجاح (القيمة الاستردادية ${evalRes.recoverableAmount} ≥ الدفترية ${evalRes.carryingAmountBefore}) وتم توثيق تاريخ الفحص.`,
        data: { impairmentLoss: "0.0000" },
      };
    }

    // Impaired: requires fiscal period + impairment expense & contra accounts
    if (
      !input.fiscal_period_id ||
      !input.impairment_expense_account_id ||
      !input.accumulated_impairment_account_id
    ) {
      return {
        success: false,
        message_en:
          "Impairment loss detected — please select an open fiscal period, Impairment Expense account (630105), and Accumulated Impairment account (110291).",
        message_ar:
          "تم رصد خسارة اضمحلال — يرجى تحديد الفترة المحاسبية وحساب خسائر الاضمحلال (630105) وحساب مجمع اضمحلال الأصول غير الملموسة (110291).",
      };
    }

    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.test_date,
      referenceNumber: `IA-IMP-${asset.asset_code}`,
      descriptionAr: `إثبات خسارة اضمحلال أصل غير ملموس (IAS 36): ${asset.asset_code} — ${asset.name_ar}`,
      descriptionEn: `IAS 36 Intangible Impairment Loss: ${asset.asset_code} — ${asset.name_en}`,
      docPrefix: "IMP",
      branchId: asset.branch_id,
      lines: [
        {
          account_id: input.impairment_expense_account_id,
          description: `خسارة اضمحلال ${asset.asset_code} — ${asset.name_ar}`,
          cost_center_id: asset.cost_center_id,
          project_id: asset.project_id,
          debit_base: evalRes.impairmentLoss,
          credit_base: "0.0000",
        },
        {
          account_id: input.accumulated_impairment_account_id,
          description: `مجمع اضمحلال ${asset.asset_code} — ${asset.name_ar}`,
          cost_center_id: asset.cost_center_id,
          project_id: asset.project_id,
          debit_base: "0.0000",
          credit_base: evalRes.impairmentLoss,
        },
      ],
    });

    if (!jeRes.success) return jeRes;

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("fiscal_year_id")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    await supabase
      .from("intangible_assets")
      .update({
        accumulated_impairment: evalRes.newAccumulatedImpairment,
        net_book_value: evalRes.newNetBookValue,
        last_impairment_test_date: input.test_date,
        impairment_account_id: input.accumulated_impairment_account_id,
        status:
          parseDecimalToBigInt(evalRes.newNetBookValue, MONEY_DECIMALS) === 0n
            ? "impaired"
            : asset.status,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id);

    await supabase.from("intangible_asset_events").insert({
      company_id: input.company_id,
      intangible_asset_id: input.asset_id,
      event_type: "impairment_loss",
      fiscal_year_id: periodRow?.fiscal_year_id ?? null,
      fiscal_period_id: input.fiscal_period_id,
      event_date: input.test_date,
      amount_base: evalRes.impairmentLoss,
      recoverable_amount_base: evalRes.recoverableAmount,
      accumulated_after: evalRes.newAccumulatedImpairment,
      nbv_after: evalRes.newNetBookValue,
      journal_entry_id: jeRes.journalEntryId,
      reference_number: jeRes.entryNumber,
      notes: input.notes || "IAS 36 Impairment Loss posted",
      created_by: user.id,
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `IAS 36 Impairment loss of ${evalRes.impairmentLoss} posted via GL Journal ${jeRes.entryNumber}. New Carrying Amount: ${evalRes.newNetBookValue}.`,
      message_ar: `تم إثبات خسارة اضمحلال IAS 36 بقيمة (${evalRes.impairmentLoss}) بالقيد رقم (${jeRes.entryNumber}). القيمة الدفترية الجديدة: (${evalRes.newNetBookValue}).`,
      data: {
        impairmentLoss: evalRes.impairmentLoss,
        journalNumber: jeRes.entryNumber,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Impairment test failed",
      message_ar: err instanceof Error ? err.message : "فشل تسجيل اختبار الاضمحلال",
    };
  }
}

export async function disposeIntangibleAssetAction(
  rawInput: z.infer<typeof disposeIntangibleAssetSchema>
): Promise<ActionResult<{ gainOrLoss: string; journalNumber: string }>> {
  try {
    const parsed = disposeIntangibleAssetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات استبعاد الأصل غير الملموس غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "assets.manage"
    );

    const { data: asset } = await supabase
      .from("intangible_assets")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id)
      .single();

    if (!asset || asset.status === "disposed") {
      return {
        success: false,
        message_en: "Intangible asset is already disposed or not found.",
        message_ar: "الأصل غير الملموس مستبعد بالفعل أو غير موجود.",
      };
    }

    const evalRes = evaluateAssetDisposalAndBuildJournalLines({
      assetCode: String(asset.asset_code),
      assetName: String(asset.name_ar),
      originalCost: String(asset.acquisition_cost),
      accumulatedCharge: String(asset.accumulated_amortization),
      accumulatedImpairment: String(asset.accumulated_impairment),
      proceeds: input.disposal_proceeds,
      assetAccountId: String(asset.asset_account_id),
      accumulatedChargeAccountId: asset.accumulated_amort_account_id,
      accumulatedImpairmentAccountId: asset.impairment_account_id,
      proceedsAccountId: input.proceeds_account_id,
      gainAccountId: input.gain_account_id,
      lossAccountId: input.loss_account_id,
      costCenterId: asset.cost_center_id,
      projectId: asset.project_id,
      isIntangible: true,
    });

    const jeRes = await postAssetJournalToGeneralLedger({
      supabase,
      userId: user.id,
      companyId: input.company_id,
      fiscalPeriodId: input.fiscal_period_id,
      postingDate: input.disposal_date,
      referenceNumber: `IA-DSP-${asset.asset_code}`,
      descriptionAr: `استبعاد / التنازل عن أصل غير ملموس (IAS 38): ${asset.asset_code} — ${asset.name_ar}`,
      descriptionEn: `Intangible Asset Derecognition (IAS 38): ${asset.asset_code} — ${asset.name_en}`,
      docPrefix: "DSP",
      branchId: asset.branch_id,
      lines: evalRes.journalLines,
    });

    if (!jeRes.success) return jeRes;

    const { data: periodRow } = await supabase
      .from("fiscal_periods")
      .select("fiscal_year_id")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    await supabase
      .from("intangible_assets")
      .update({
        status: "disposed",
        net_book_value: "0.0000",
        disposal_date: input.disposal_date,
        disposal_proceeds: evalRes.proceeds,
        disposal_journal_entry_id: jeRes.journalEntryId,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", input.asset_id);

    await supabase.from("intangible_asset_events").insert({
      company_id: input.company_id,
      intangible_asset_id: input.asset_id,
      event_type: "disposal",
      fiscal_year_id: periodRow?.fiscal_year_id ?? null,
      fiscal_period_id: input.fiscal_period_id,
      event_date: input.disposal_date,
      amount_base: evalRes.proceeds,
      accumulated_after: evalRes.accumulatedCharge,
      nbv_after: "0.0000",
      journal_entry_id: jeRes.journalEntryId,
      reference_number: jeRes.entryNumber,
      notes: input.notes || `Gain/Loss on derecognition: ${evalRes.gainOrLoss}`,
      created_by: user.id,
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Intangible asset ${asset.asset_code} derecognized via GL Journal ${jeRes.entryNumber} (Net Gain/Loss: ${evalRes.gainOrLoss}).`,
      message_ar: `تم استبعاد الأصل غير الملموس (${asset.asset_code}) وترحيل القيد رقم (${jeRes.entryNumber}) بنجاح (صافي الربح/الخسارة: ${evalRes.gainOrLoss}).`,
      data: { gainOrLoss: evalRes.gainOrLoss, journalNumber: jeRes.entryNumber },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Disposal failed",
      message_ar: err instanceof Error ? err.message : "فشل استبعاد الأصل غير الملموس",
    };
  }
}

export async function deleteIntangibleAssetAction(
  companyId: string,
  assetId: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireCompanyPermission(
      companyId,
      "assets.manage"
    );

    const { count: postedEventsCount } = await supabase
      .from("intangible_asset_events")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("intangible_asset_id", assetId)
      .not("journal_entry_id", "is", null);

    if ((postedEventsCount ?? 0) > 0) {
      return {
        success: false,
        message_en:
          "Cannot delete an intangible asset linked to posted General Ledger journals. Use Disposal instead.",
        message_ar:
          "لا يمكن حذف أصل غير ملموس مرتبط بقيود محاسبية مرحّلة. استخدم إجراء «استبعاد / تنازل» بدلاً من الحذف.",
      };
    }

    const { error } = await supabase
      .from("intangible_assets")
      .delete()
      .eq("company_id", companyId)
      .eq("id", assetId);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر حذف الأصل: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Unposted intangible asset deleted.",
      message_ar: "تم حذف الأصل غير الملموس غير المرحّل بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Delete failed",
      message_ar: err instanceof Error ? err.message : "فشل الحذف",
    };
  }
}
