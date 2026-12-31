"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCompanyPermission } from "@/features/auth/services/rbac-guard";
import {
  convertTransactionToBaseAmount,
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  bulkImportChartOfAccountsSchema,
  createChartOfAccountSchema,
  createJournalEntrySchema,
  updateChartOfAccountSchema,
  type CreateJournalEntryInput,
} from "@/features/general-ledger/validators";
import {
  FULL_MASTER_IFRS_COA,
  MASTER_IFRS_ASSETS_COA,
  MASTER_IFRS_CLASSES_4_TO_5,
  MASTER_IFRS_LIABILITIES_EQUITY_COA,
} from "@/lib/accounting/master-ifrs-coa";
import { validateJournalLinesIfmsDimensions } from "@/lib/accounting/ifms-cost-dimensions";
import type { ActionResult } from "@/features/companies/actions";
import type { AccountClass } from "@/types/erp";

// -----------------------------------------------------------------------------
// 1. CREATE CHART OF ACCOUNT NODE
// -----------------------------------------------------------------------------
export async function createChartOfAccountAction(
  rawInput: z.infer<typeof createChartOfAccountSchema>
): Promise<ActionResult<{ accountId: string }>> {
  try {
    const parsed = createChartOfAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات الحساب غير صحيحة أو غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "coa.manage"
    );

    let level = 1;
    if (input.parent_account_id) {
      const { data: parentRow, error: parentErr } = await supabase
        .from("chart_of_accounts")
        .select("id, level, is_postable")
        .eq("company_id", input.company_id)
        .eq("id", input.parent_account_id)
        .single();

      if (parentErr || !parentRow) {
        return {
          success: false,
          message_en: "Parent account not found in the active company.",
          message_ar: "الحساب الأب غير موجود في الشركة النشطة.",
        };
      }
      level = Number(parentRow.level ?? 1) + 1;
    }

    const resolvedNameAr = input.name_ar.trim() || input.name_en.trim();
    const resolvedNameEn = input.name_en.trim() || input.name_ar.trim();

    const { data: created, error } = await supabase
      .from("chart_of_accounts")
      .insert({
        company_id: input.company_id,
        parent_account_id: input.parent_account_id || null,
        account_code: input.account_code.trim(),
        name_en: resolvedNameEn,
        name_ar: resolvedNameAr,
        account_class: input.account_class,
        normal_balance: input.normal_balance,
        sub_ledger_type: input.sub_ledger_type,
        level,
        is_postable: input.is_postable,
        requires_cost_center: input.requires_cost_center,
        requires_project: input.requires_project,
        requires_partner: input.requires_partner,
        currency_code: input.currency_code || null,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create account",
        message_ar: `تعذر إنشاء الحساب: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "chart_of_accounts",
      record_id: created.id,
      action: "INSERT",
      new_data: {
        account_code: input.account_code,
        name_en: resolvedNameEn,
        name_ar: resolvedNameAr,
        account_class: input.account_class,
        is_postable: input.is_postable,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Account ${input.account_code} created successfully.`,
      message_ar: `تمت إضافة الحساب (${input.account_code} - ${resolvedNameAr}) بنجاح.`,
      data: { accountId: created.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create account",
      message_ar: err instanceof Error ? err.message : "فشل إنشاء الحساب",
    };
  }
}

// -----------------------------------------------------------------------------
// 2. TOGGLE ACCOUNT ACTIVE STATUS
// -----------------------------------------------------------------------------
const toggleAccountSchema = z.object({
  company_id: z.string().uuid(),
  account_id: z.string().uuid(),
  is_active: z.boolean(),
});

export async function toggleChartOfAccountStatusAction(
  rawInput: z.infer<typeof toggleAccountSchema>
): Promise<ActionResult> {
  try {
    const parsed = toggleAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid account status payload.",
        message_ar: "بيانات تحديث حالة الحساب غير صالحة.",
      };
    }

    const { supabase, user } = await requireCompanyPermission(
      parsed.data.company_id,
      "coa.manage"
    );

    const { error } = await supabase
      .from("chart_of_accounts")
      .update({
        is_active: parsed.data.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", parsed.data.company_id)
      .eq("id", parsed.data.account_id);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تحديث حالة الحساب: ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: parsed.data.company_id,
      actor_user_id: user.id,
      table_name: "chart_of_accounts",
      record_id: parsed.data.account_id,
      action: "UPDATE",
      new_data: { is_active: parsed.data.is_active },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: parsed.data.is_active
        ? "Account activated."
        : "Account deactivated.",
      message_ar: parsed.data.is_active
        ? "تم تفعيل الحساب بنجاح."
        : "تم إيقاف الحساب بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Update failed",
      message_ar: err instanceof Error ? err.message : "فشل التحديث",
    };
  }
}

// -----------------------------------------------------------------------------
// 3. SEED OFFICIAL FINAL APPROVED CONSOLIDATED CHART OF ACCOUNTS (407 ACCOUNTS — REV2)
// -----------------------------------------------------------------------------
export async function seedStandardChartOfAccountsAction(
  companyId: string
): Promise<
  ActionResult<{
    importedCount: number;
    cleanedLegacyCount?: number;
    preservedUsedCount?: number;
  }>
> {
  return seedFullMasterIfrsChartOfAccountsAction(companyId);
}

// -----------------------------------------------------------------------------
// 4. CREATE JOURNAL ENTRY (DRAFT / SUBMIT FOR APPROVAL / POST IMMEDIATELY)
// -----------------------------------------------------------------------------
export async function createJournalEntryAction(
  rawInput: CreateJournalEntryInput
): Promise<ActionResult<{ journalEntryId: string; entryNumber: string }>> {
  try {
    const parsed = createJournalEntrySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: `فشل التحقق من توازن أو صحة القيد: ${parsed.error.issues
          .map((i) => i.message)
          .join(" | ")}`,
      };
    }

    const input = parsed.data;
    const requiredPerm =
      input.initial_action === "post_immediately"
        ? "gl.post"
        : "gl.create_draft";

    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      requiredPerm
    );

    // 1. Idempotency check
    if (input.idempotency_key) {
      const { data: existingEntry } = await supabase
        .from("journal_entries")
        .select("id, entry_number")
        .eq("company_id", input.company_id)
        .eq("idempotency_key", input.idempotency_key)
        .maybeSingle();

      if (existingEntry) {
        return {
          success: true,
          message_en: `Idempotent request: Journal ${existingEntry.entry_number} already exists.`,
          message_ar: `طلب مكرر آمن: القيد رقم (${existingEntry.entry_number}) مسجل مسبقاً.`,
          data: {
            journalEntryId: existingEntry.id,
            entryNumber: existingEntry.entry_number,
          },
        };
      }
    }

    // 2. Verify fiscal period status before creating
    const { data: periodRow, error: periodErr } = await supabase
      .from("fiscal_periods")
      .select("id, status, start_date, end_date, fiscal_year_id")
      .eq("company_id", input.company_id)
      .eq("id", input.fiscal_period_id)
      .single();

    if (periodErr || !periodRow) {
      return {
        success: false,
        message_en: "Selected fiscal period not found in active company.",
        message_ar: "الفترة المحاسبية المختارة غير موجودة في الشركة النشطة.",
      };
    }

    if (periodRow.status === "locked") {
      return {
        success: false,
        message_en:
          "Period Lock Violation: Cannot record journals in a locked fiscal period.",
        message_ar:
          "ممنوع: الفترة المحاسبية مغلقة نهائياً (Locked) ولا تقبل أي قيود.",
      };
    }

    if (
      input.posting_date < periodRow.start_date ||
      input.posting_date > periodRow.end_date
    ) {
      return {
        success: false,
        message_en: `Posting date (${input.posting_date}) must fall within period (${periodRow.start_date} to ${periodRow.end_date}).`,
        message_ar: `تاريخ الترحيل (${input.posting_date}) يجب أن يقع ضمن نطاق الفترة المحاسبية (${periodRow.start_date} إلى ${periodRow.end_date}).`,
      };
    }

    // 2B. Server-side IFMS Activity, Account-Class Guard, Cost Center & F13 (OD-01..OD-07) Verification
    const uniqueAccountIds = Array.from(new Set(input.lines.map((l) => l.account_id)));
    const uniqueCostCenterIds = Array.from(
      new Set(input.lines.map((l) => l.cost_center_id).filter((id): id is string => Boolean(id)))
    );

    const [accountsLookup, costCentersLookup] = await Promise.all([
      supabase
        .from("chart_of_accounts")
        .select("id, account_code")
        .eq("company_id", input.company_id)
        .in("id", uniqueAccountIds),
      uniqueCostCenterIds.length > 0
        ? supabase
            .from("cost_centers")
            .select("id, code")
            .eq("company_id", input.company_id)
            .in("id", uniqueCostCenterIds)
        : Promise.resolve({ data: [] as { id: string; code: string }[], error: null }),
    ]);

    const accountCodeById = new Map<string, string>(
      (accountsLookup.data ?? []).map((a) => [a.id, a.account_code])
    );
    const costCenterCodeById = new Map<string, string>(
      (costCentersLookup.data ?? []).map((c) => [c.id, c.code])
    );

    const ifmsServerCheck = validateJournalLinesIfmsDimensions(
      input.lines.map((l, idx) => ({
        lineNumber: idx + 1,
        accountCode: accountCodeById.get(l.account_id) ?? null,
        costCenterCode: l.cost_center_id ? (costCenterCodeById.get(l.cost_center_id) ?? null) : null,
        description: l.description ?? null,
      }))
    );

    if (!ifmsServerCheck.valid) {
      return {
        success: false,
        message_en: `Line #${ifmsServerCheck.failedLineNumber}: ${ifmsServerCheck.errors_en.join(" | ")}`,
        message_ar: `سطر #${ifmsServerCheck.failedLineNumber}: ${ifmsServerCheck.errors_ar.join(" | ")}`,
      };
    }

    // 3. Optional supporting accounting document attachment
    let accountingDocumentId: string | null = null;
    if (input.document_attachment?.document_number) {
      const { data: docRow, error: docErr } = await supabase
        .from("accounting_documents")
        .upsert(
          {
            company_id: input.company_id,
            document_number: input.document_attachment.document_number.trim(),
            document_type: input.document_attachment.document_type,
            title_en: input.document_attachment.title_en.trim(),
            title_ar: input.document_attachment.title_ar?.trim() || null,
            document_date: input.entry_date,
            storage_path: input.document_attachment.storage_path?.trim() || null,
            created_by: user.id,
          },
          { onConflict: "company_id,document_number" }
        )
        .select("id")
        .single();

      if (!docErr && docRow) {
        accountingDocumentId = docRow.id;
      }
    }

    // 4. Generate gapless journal entry number via database RPC
    const { data: rpcNumber, error: seqErr } = await supabase.rpc(
      "erp_next_document_number",
      {
        p_company_id: input.company_id,
        p_fiscal_year_id: input.fiscal_year_id,
        p_document_type: "JE",
        p_default_prefix: null,
      }
    );

    const entryNumber =
      !seqErr && typeof rpcNumber === "string"
        ? rpcNumber
        : `JE-${Date.now()}`;

    // 5. Compute exact BigInt fixed-point totals
    let txDebitTotal = 0n;
    let txCreditTotal = 0n;
    let baseDebitTotal = 0n;
    let baseCreditTotal = 0n;

    const preparedLines = input.lines.map((line, idx) => {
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

      txDebitTotal += parseDecimalToBigInt(
        line.transaction_debit,
        MONEY_DECIMALS
      );
      txCreditTotal += parseDecimalToBigInt(
        line.transaction_credit,
        MONEY_DECIMALS
      );
      baseDebitTotal += parseDecimalToBigInt(baseD, MONEY_DECIMALS);
      baseCreditTotal += parseDecimalToBigInt(baseC, MONEY_DECIMALS);

      return {
        company_id: input.company_id,
        line_number: idx + 1,
        account_id: line.account_id,
        department_id: line.department_id || null,
        cost_center_id: line.cost_center_id || null,
        project_id: line.project_id || null,
        customer_id: line.customer_id || null,
        supplier_id: line.supplier_id || null,
        description: line.description || null,
        transaction_currency: line.transaction_currency.toUpperCase(),
        exchange_rate: line.exchange_rate,
        transaction_debit: line.transaction_debit,
        transaction_credit: line.transaction_credit,
        base_debit: baseD,
        base_credit: baseC,
        reporting_debit: baseD,
        reporting_credit: baseC,
      };
    });

    // 6. Insert Journal Header as 'draft' first so lines can be attached before posting trigger fires
    const initialHeaderStatus =
      input.initial_action === "submit_for_approval"
        ? "pending_approval"
        : "draft";

    const resolvedDescEn =
      input.description_en?.trim() ||
      input.description_ar?.trim() ||
      "Journal Entry";
    const resolvedDescAr =
      input.description_ar?.trim() || input.description_en?.trim() || null;

    const { data: jeHeader, error: jeError } = await supabase
      .from("journal_entries")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        accounting_document_id: accountingDocumentId,
        entry_number: entryNumber,
        idempotency_key: input.idempotency_key || null,
        entry_date: input.entry_date,
        posting_date: input.posting_date,
        source_module: input.source_module,
        reference_number: input.reference_number || null,
        description_en: resolvedDescEn,
        description_ar: resolvedDescAr,
        transaction_currency: input.transaction_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        total_transaction_debit: formatBigIntToDecimal(
          txDebitTotal,
          MONEY_DECIMALS
        ),
        total_transaction_credit: formatBigIntToDecimal(
          txCreditTotal,
          MONEY_DECIMALS
        ),
        total_base_debit: formatBigIntToDecimal(baseDebitTotal, MONEY_DECIMALS),
        total_base_credit: formatBigIntToDecimal(
          baseCreditTotal,
          MONEY_DECIMALS
        ),
        status: initialHeaderStatus,
        is_adjustment: input.is_adjustment,
        created_by: user.id,
      })
      .select("id, entry_number")
      .single();

    if (jeError || !jeHeader) {
      return {
        success: false,
        message_en: jeError?.message ?? "Failed to create journal header",
        message_ar: `تعذر إنشاء رأس القيد: ${jeError?.message ?? ""}`,
      };
    }

    // 7. Insert all Journal Entry Lines
    const linesWithEntryId = preparedLines.map((l) => ({
      ...l,
      journal_entry_id: jeHeader.id,
    }));

    const { error: linesError } = await supabase
      .from("journal_entry_lines")
      .insert(linesWithEntryId);

    if (linesError) {
      // Rollback draft header if lines failed
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", input.company_id)
        .eq("id", jeHeader.id);

      return {
        success: false,
        message_en: `Failed to insert journal lines: ${linesError.message}`,
        message_ar: `تعذر حفظ سطور القيد: ${linesError.message}`,
      };
    }

    // 8. If requested to post immediately, transition to 'posted' (fires PostgreSQL trigger validation & audit log)
    if (input.initial_action === "post_immediately") {
      const { error: postError } = await supabase
        .from("journal_entries")
        .update({
          status: "posted",
          approved_by: user.id,
          posted_by: user.id,
          posted_at: new Date().toISOString(),
        })
        .eq("company_id", input.company_id)
        .eq("id", jeHeader.id);

      if (postError) {
        return {
          success: false,
          message_en: `Saved as draft (${jeHeader.entry_number}), but posting was rejected by database controls: ${postError.message}`,
          message_ar: `تم حفظ المسودة (${jeHeader.entry_number}) ولكن تم رفض الترحيل بواسطة ضوابط قاعدة البيانات: ${postError.message}`,
          data: {
            journalEntryId: jeHeader.id,
            entryNumber: jeHeader.entry_number,
          },
        };
      }
    } else {
      await supabase.from("audit_logs").insert({
        company_id: input.company_id,
        actor_user_id: user.id,
        table_name: "journal_entries",
        record_id: jeHeader.id,
        action: "INSERT",
        new_data: {
          entry_number: jeHeader.entry_number,
          status: initialHeaderStatus,
          total_base_debit: formatBigIntToDecimal(
            baseDebitTotal,
            MONEY_DECIMALS
          ),
        },
        idempotency_key: input.idempotency_key || null,
      });
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en:
        input.initial_action === "post_immediately"
          ? `Journal Entry ${jeHeader.entry_number} posted successfully.`
          : input.initial_action === "submit_for_approval"
            ? `Journal Entry ${jeHeader.entry_number} submitted for approval.`
            : `Draft Journal Entry ${jeHeader.entry_number} saved.`,
      message_ar:
        input.initial_action === "post_immediately"
          ? `تم ترحيل قيد اليومية (${jeHeader.entry_number}) إلى الأستاذ العام بنجاح.`
          : input.initial_action === "submit_for_approval"
            ? `تم إرسال القيد (${jeHeader.entry_number}) للاعتماد.`
            : `تم حفظ مسودة القيد (${jeHeader.entry_number}) بنجاح.`,
      data: {
        journalEntryId: jeHeader.id,
        entryNumber: jeHeader.entry_number,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Journal operation failed",
      message_ar: err instanceof Error ? err.message : "فشلت عملية القيد",
    };
  }
}

// -----------------------------------------------------------------------------
// 5. SUBMIT DRAFT FOR APPROVAL / APPROVE & POST JOURNAL ENTRY
// -----------------------------------------------------------------------------
export async function submitJournalForApprovalAction(
  companyId: string,
  journalEntryId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "gl.create_draft"
    );

    const { error } = await supabase
      .from("journal_entries")
      .update({
        status: "pending_approval",
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", journalEntryId)
      .eq("status", "draft");

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر إرسال القيد للاعتماد: ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: companyId,
      actor_user_id: user.id,
      table_name: "journal_entries",
      record_id: journalEntryId,
      action: "APPROVE",
      new_data: { status: "pending_approval" },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Journal entry submitted for approval.",
      message_ar: "تم إرسال القيد للاعتماد بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Submission failed",
      message_ar: err instanceof Error ? err.message : "فشل الإرسال للاعتماد",
    };
  }
}

export async function postJournalEntryAction(
  companyId: string,
  journalEntryId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "gl.post"
    );

    // Fetch entry & active member count to enforce IFMS SOD-04 (Maker ≠ Approver/Poster)
    const [{ data: entryRow, error: entryFetchErr }, { count: activeMemberCount }] =
      await Promise.all([
        supabase
          .from("journal_entries")
          .select("id, entry_number, created_by, status")
          .eq("company_id", companyId)
          .eq("id", journalEntryId)
          .maybeSingle(),
        supabase
          .from("company_memberships")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .eq("is_active", true),
      ]);

    if (entryFetchErr || !entryRow) {
      return {
        success: false,
        message_en: "Journal entry not found in active company.",
        message_ar: "قيد اليومية غير موجود في الشركة النشطة.",
      };
    }

    const isSelfApproval = Boolean(
      entryRow.created_by && entryRow.created_by === user.id
    );
    const hasMultipleMembers = (activeMemberCount ?? 0) > 1;

    if (isSelfApproval && hasMultipleMembers) {
      return {
        success: false,
        message_en:
          "Segregation of Duties Violation (SOD-04): The preparer of a manual journal entry cannot approve and post their own entry. An independent approver is required.",
        message_ar:
          "مخالفة ضابط فصل المهام (SOD-04): لا يجوز لمُعدّ قيد اليومية اعتماد وترحيل قيده بنفسه؛ يلزم اعتماد القيد وترحيله من مراجع/معتمد مالي مستقل.",
      };
    }

    const { error } = await supabase
      .from("journal_entries")
      .update({
        status: "posted",
        approved_by: user.id,
        posted_by: user.id,
        posted_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", journalEntryId)
      .in("status", ["draft", "pending_approval"]);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `رفض الترحيل من قاعدة البيانات: ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: companyId,
      actor_user_id: user.id,
      table_name: "journal_entries",
      record_id: journalEntryId,
      action: "POST",
      new_data: {
        entry_number: entryRow.entry_number,
        status: "posted",
        sod_04_enforced: !isSelfApproval,
        sod_solo_workspace_exception: isSelfApproval && !hasMultipleMembers,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Journal entry approved and posted to General Ledger.",
      message_ar: "تم اعتماد وترحيل القيد إلى الأستاذ العام بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Posting failed",
      message_ar: err instanceof Error ? err.message : "فشل ترحيل القيد",
    };
  }
}

// -----------------------------------------------------------------------------
// 6. ATOMIC REVERSAL OF POSTED JOURNAL ENTRY
// -----------------------------------------------------------------------------
const reverseJournalSchema = z.object({
  company_id: z.string().uuid(),
  original_entry_id: z.string().uuid(),
  reversal_date: z.string().date(),
  target_fiscal_period_id: z.string().uuid(),
  reversal_reason: z.string().trim().min(3).max(500),
  idempotency_key: z.string().trim().max(150).optional(),
});

export async function reverseJournalEntryAction(
  rawInput: z.infer<typeof reverseJournalSchema>
): Promise<ActionResult<{ reversalEntryId: string }>> {
  try {
    const parsed = reverseJournalSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "يرجى إدخال سبب عكس القيد (3 أحرف على الأقل) وتحديد الفترة المحاسبية.",
      };
    }

    const input = parsed.data;
    const { supabase } = await requireCompanyPermission(
      input.company_id,
      "gl.reverse"
    );

    const { data: reversalId, error } = await supabase.rpc(
      "erp_reverse_journal_entry",
      {
        p_company_id: input.company_id,
        p_original_entry_id: input.original_entry_id,
        p_reversal_date: input.reversal_date,
        p_target_fiscal_period_id: input.target_fiscal_period_id,
        p_reversal_reason: input.reversal_reason,
        p_idempotency_key:
          input.idempotency_key ?? `REV-${input.original_entry_id}`,
      }
    );

    if (error || !reversalId) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to reverse journal entry",
        message_ar: `تعذر عكس القيد: ${error?.message ?? ""}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Posted journal entry reversed atomically.",
      message_ar: "تم إنشاء وترحيل القيد العكسي بنجاح وإغلاق القيد الأصلي.",
      data: { reversalEntryId: String(reversalId) },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Reversal failed",
      message_ar: err instanceof Error ? err.message : "فشل عكس القيد",
    };
  }
}

// -----------------------------------------------------------------------------
// 7. UPDATE EXISTING CHART OF ACCOUNT NODE
// -----------------------------------------------------------------------------
export async function updateChartOfAccountAction(
  rawInput: z.infer<typeof updateChartOfAccountSchema>
): Promise<ActionResult> {
  try {
    const parsed = updateChartOfAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: parsed.error.issues.map((i) => i.message).join(" | "),
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "coa.manage"
    );

    if (input.parent_account_id === input.account_id) {
      return {
        success: false,
        message_en: "An account cannot be its own parent.",
        message_ar: "لا يمكن جعل الحساب أباً لنفسه.",
      };
    }

    let level = 1;
    if (input.parent_account_id) {
      const { data: parentRow } = await supabase
        .from("chart_of_accounts")
        .select("id, level")
        .eq("company_id", input.company_id)
        .eq("id", input.parent_account_id)
        .single();
      if (!parentRow) {
        return {
          success: false,
          message_en: "Selected parent account does not exist in this company.",
          message_ar: "الحساب الأب المختار غير موجود في هذه الشركة.",
        };
      }
      level = Number(parentRow.level ?? 1) + 1;
    }

    const resolvedNameAr = input.name_ar.trim() || input.name_en.trim();
    const resolvedNameEn = input.name_en.trim() || input.name_ar.trim();

    const { error } = await supabase
      .from("chart_of_accounts")
      .update({
        parent_account_id: input.parent_account_id || null,
        account_code: input.account_code.trim(),
        name_ar: resolvedNameAr,
        name_en: resolvedNameEn,
        account_class: input.account_class,
        normal_balance: input.normal_balance,
        sub_ledger_type: input.sub_ledger_type,
        level,
        is_postable: input.is_postable,
        requires_cost_center: input.requires_cost_center,
        requires_project: input.requires_project,
        requires_partner: input.requires_partner,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", input.account_id);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تحديث الحساب: ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "chart_of_accounts",
      record_id: input.account_id,
      action: "UPDATE",
      new_data: {
        account_code: input.account_code.trim(),
        name_ar: resolvedNameAr,
        name_en: resolvedNameEn,
        account_class: input.account_class,
        is_postable: input.is_postable,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Account ${input.account_code} updated successfully.`,
      message_ar: `تم تحديث الحساب (${input.account_code} - ${resolvedNameAr}) بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to update account",
      message_ar: err instanceof Error ? err.message : "فشل تحديث الحساب",
    };
  }
}

// -----------------------------------------------------------------------------
// 8. SAFE DELETE UNUSED CHART OF ACCOUNT NODE
// -----------------------------------------------------------------------------
export async function deleteChartOfAccountAction(
  companyId: string,
  accountId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "coa.manage"
    );

    const [{ count: childCount }, { count: jelCount }] = await Promise.all([
      supabase
        .from("chart_of_accounts")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("parent_account_id", accountId),
      supabase
        .from("journal_entry_lines")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("account_id", accountId),
    ]);

    if ((childCount ?? 0) > 0) {
      return {
        success: false,
        message_en:
          "Cannot delete an account that still has child accounts under it.",
        message_ar:
          "لا يمكن حذف حساب رئيسي يندرج تحته حسابات فرعية. احذف أو انقل الحسابات الفرعية أولاً.",
      };
    }

    if ((jelCount ?? 0) > 0) {
      return {
        success: false,
        message_en:
          "Cannot delete an account with existing journal entries. Deactivate it instead.",
        message_ar:
          "لا يمكن حذف حساب عليه قيود محاسبية مسجلة حفاظاً على سلامة السجل. يمكنك إيقاف تفعيله بدلاً من الحذف.",
      };
    }

    const { error } = await supabase
      .from("chart_of_accounts")
      .delete()
      .eq("company_id", companyId)
      .eq("id", accountId);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر حذف الحساب (قد يكون مرتبطاً بعميل أو مورد أو بنك): ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: companyId,
      actor_user_id: user.id,
      table_name: "chart_of_accounts",
      record_id: accountId,
      action: "DELETE",
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Unused account deleted successfully.",
      message_ar: "تم حذف الحساب غير المستخدم بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Delete failed",
      message_ar: err instanceof Error ? err.message : "فشل حذف الحساب",
    };
  }
}

// -----------------------------------------------------------------------------
// 9. BULK IMPORT CHART OF ACCOUNTS (FROM EXCEL .XLSX / .CSV OR .PDF)
// -----------------------------------------------------------------------------
export async function bulkImportChartOfAccountsAction(
  rawInput: z.infer<typeof bulkImportChartOfAccountsSchema>
): Promise<ActionResult<{ importedCount: number }>> {
  try {
    const parsed = bulkImportChartOfAccountsSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: `بيانات الاستيراد غير صالحة: ${parsed.error.issues
          .map((i) => i.message)
          .join(" | ")}`,
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "coa.manage"
    );

    // Load existing accounts to resolve parent_account_code references
    const { data: existingRows } = await supabase
      .from("chart_of_accounts")
      .select("id, account_code, level")
      .eq("company_id", input.company_id);

    const codeToMeta = new Map<string, { id: string; level: number }>();
    for (const r of existingRows ?? []) {
      codeToMeta.set(String(r.account_code).trim(), {
        id: String(r.id),
        level: Number(r.level ?? 1),
      });
    }

    // Deduplicate by trimmed account_code and topologically bucket by dependency depth
    // so every parent level is batch-upserted before its children (5 round-trips instead of 319!).
    const byCode = new Map<string, (typeof input.rows)[number]>();
    for (const r of input.rows) {
      const code = r.account_code.trim();
      const resolvedAr = r.name_ar.trim() || r.name_en.trim();
      if (!code || !resolvedAr) continue;
      byCode.set(code, r);
    }

    const depthMemo = new Map<string, number>();
    const getDepth = (code: string, trail = new Set<string>()): number => {
      if (depthMemo.has(code)) return depthMemo.get(code)!;
      if (trail.has(code)) return 0;
      const row = byCode.get(code);
      const pCode = row?.parent_account_code?.trim();
      if (!pCode || !byCode.has(pCode) || pCode === code) {
        depthMemo.set(code, 0);
        return 0;
      }
      trail.add(code);
      const d = 1 + getDepth(pCode, trail);
      depthMemo.set(code, d);
      return d;
    };

    const bucketsByDepth = new Map<number, Array<(typeof input.rows)[number]>>();
    for (const [code, row] of byCode.entries()) {
      const d = getDepth(code);
      const list = bucketsByDepth.get(d) ?? [];
      list.push(row);
      bucketsByDepth.set(d, list);
    }

    const sortedDepths = [...bucketsByDepth.keys()].sort((a, b) => a - b);
    const nowIso = new Date().toISOString();
    const CHUNK_SIZE = 150;
    let importedCount = 0;

    for (const depth of sortedDepths) {
      const depthRows = (bucketsByDepth.get(depth) ?? []).sort((a, b) =>
        a.account_code.trim().localeCompare(b.account_code.trim())
      );

      for (let i = 0; i < depthRows.length; i += CHUNK_SIZE) {
        const chunk = depthRows.slice(i, i + CHUNK_SIZE);
        const payloads = chunk.map((row) => {
          const cleanCode = row.account_code.trim();
          const parentCode = row.parent_account_code?.trim() || null;
          const parentMeta =
            parentCode && parentCode !== cleanCode
              ? codeToMeta.get(parentCode) ?? null
              : null;
          const resolvedNameAr = row.name_ar.trim() || row.name_en.trim();
          const resolvedNameEn = row.name_en.trim() || row.name_ar.trim();
          const level = parentMeta ? parentMeta.level + 1 : 1;

          return {
            company_id: input.company_id,
            parent_account_id: parentMeta?.id ?? null,
            account_code: cleanCode,
            name_ar: resolvedNameAr,
            name_en: resolvedNameEn,
            account_class: row.account_class,
            normal_balance: row.normal_balance,
            sub_ledger_type: row.sub_ledger_type,
            level,
            is_postable: row.is_postable,
            requires_cost_center: row.requires_cost_center,
            requires_project: row.requires_project,
            is_active: true,
            updated_at: nowIso,
          };
        });

        const { data: upsertedRows, error } = await supabase
          .from("chart_of_accounts")
          .upsert(payloads, { onConflict: "company_id,account_code" })
          .select("id, account_code, level");

        if (error) {
          return {
            success: false,
            message_en: `Import failed at depth ${depth + 1}: ${error.message}`,
            message_ar: `توقف الاستيراد عند المستوى (${depth + 1}): ${error.message}`,
          };
        }

        for (const u of upsertedRows ?? []) {
          codeToMeta.set(String(u.account_code).trim(), {
            id: String(u.id),
            level: Number(u.level ?? depth + 1),
          });
          importedCount += 1;
        }
      }
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "chart_of_accounts",
      record_id: input.company_id,
      action: "INSERT",
      new_data: {
        bulk_import: true,
        imported_count: importedCount,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Successfully imported and synced ${importedCount} account(s) into the Chart of Accounts.`,
      message_ar: `تم استيراد ومزامنة (${importedCount}) حساباً في دليل الحسابات بنجاح.`,
      data: { importedCount },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Bulk import failed",
      message_ar: err instanceof Error ? err.message : "فشل استيراد الحسابات",
    };
  }
}

/**
 * Safely deletes unused accounts whose account_code is NOT in `keepCodeSet`
 * (optionally restricted to specific account classes). Runs bottom-up by level
 * and NEVER deletes accounts linked to journal_entry_lines or foreign keys.
 */
async function deleteUnusedAccountsNotInCodeSet(
  companyId: string,
  keepCodeSet: Set<string>,
  classFilter?: AccountClass[]
): Promise<{ deletedCount: number; preservedUsedCount: number }> {
  let deletedCount = 0;
  const protectedIds = new Set<string>();

  try {
    const { supabase } = await requireCompanyPermission(
      companyId,
      "coa.manage"
    );

    for (let pass = 0; pass < 6; pass++) {
      let query = supabase
        .from("chart_of_accounts")
        .select("id, account_code, level")
        .eq("company_id", companyId)
        .order("level", { ascending: false });

      if (classFilter && classFilter.length > 0) {
        query = query.in("account_class", classFilter);
      }

      const { data: existingRows } = await query;
      const candidates = (existingRows ?? []).filter(
        (r) =>
          !keepCodeSet.has(String(r.account_code).trim()) &&
          !protectedIds.has(String(r.id))
      );

      if (candidates.length === 0) break;

      let deletedThisPass = 0;

      for (const row of candidates) {
        const [{ count: childCount }, { count: jelCount }] = await Promise.all([
          supabase
            .from("chart_of_accounts")
            .select("id", { count: "exact", head: true })
            .eq("company_id", companyId)
            .eq("parent_account_id", row.id),
          supabase
            .from("journal_entry_lines")
            .select("id", { count: "exact", head: true })
            .eq("company_id", companyId)
            .eq("account_id", row.id),
        ]);

        if ((jelCount ?? 0) > 0) {
          protectedIds.add(String(row.id));
          continue;
        }

        if ((childCount ?? 0) === 0) {
          const { error: delErr } = await supabase
            .from("chart_of_accounts")
            .delete()
            .eq("company_id", companyId)
            .eq("id", row.id);
          if (!delErr) {
            deletedCount += 1;
            deletedThisPass += 1;
          } else {
            protectedIds.add(String(row.id));
          }
        }
      }

      if (deletedThisPass === 0) break;
    }
  } catch {
    // Cleanup is strictly best-effort; never fail a completed COA sync.
  }

  return { deletedCount, preservedUsedCount: protectedIds.size };
}

// -----------------------------------------------------------------------------
// 10. ONE-CLICK SYNC FINAL APPROVED ASSETS TREE (131 ACCOUNTS — CLASS 1)
// -----------------------------------------------------------------------------
export async function seedRecodedAssetsChartOfAccountsAction(
  companyId: string
): Promise<
  ActionResult<{
    importedCount: number;
    cleanedLegacyCount?: number;
    preservedUsedCount?: number;
  }>
> {
  const result = await bulkImportChartOfAccountsAction({
    company_id: companyId,
    rows: MASTER_IFRS_ASSETS_COA.map((a) => ({
      account_code: a.account_code,
      parent_account_code: a.parent_account_code,
      name_ar: a.name_ar,
      name_en: a.name_en,
      account_class: a.account_class,
      normal_balance: a.normal_balance,
      sub_ledger_type: a.sub_ledger_type,
      is_postable: a.is_postable,
      requires_cost_center: false,
      requires_project: false,
    })),
  });

  if (!result.success) return result;

  const keepSet = new Set(MASTER_IFRS_ASSETS_COA.map((a) => a.account_code));
  const { deletedCount, preservedUsedCount } =
    await deleteUnusedAccountsNotInCodeSet(companyId, keepSet, ["asset"]);

  revalidatePath("/", "layout");
  const importedCount =
    result.data?.importedCount ?? MASTER_IFRS_ASSETS_COA.length;
  const cleanAr =
    deletedCount > 0
      ? ` وتم حذف (${deletedCount}) حساب أصول قديم غير مستخدم.`
      : "";
  const cleanEn =
    deletedCount > 0
      ? ` Removed ${deletedCount} unused superseded Asset account(s).`
      : "";

  return {
    success: true,
    message_en: `Successfully synced Final Approved Assets COA (${importedCount} accounts).${cleanEn}`,
    message_ar: `تم اعتماد ومزامنة شجرة الأصول النهائية (${importedCount} حساباً) بنجاح.${cleanAr}`,
    data: { importedCount, cleanedLegacyCount: deletedCount, preservedUsedCount },
  };
}

// -----------------------------------------------------------------------------
// 10B. ONE-CLICK SYNC FINAL APPROVED LIABILITIES & EQUITY TREE (75 ACCOUNTS — CLASSES 2 & 3)
// -----------------------------------------------------------------------------
export async function seedRecodedLiabilitiesEquityChartOfAccountsAction(
  companyId: string
): Promise<
  ActionResult<{
    importedCount: number;
    cleanedLegacyCount?: number;
    preservedUsedCount?: number;
  }>
> {
  const result = await bulkImportChartOfAccountsAction({
    company_id: companyId,
    rows: MASTER_IFRS_LIABILITIES_EQUITY_COA.map((a) => ({
      account_code: a.account_code,
      parent_account_code: a.parent_account_code,
      name_ar: a.name_ar,
      name_en: a.name_en,
      account_class: a.account_class,
      normal_balance: a.normal_balance,
      sub_ledger_type: a.sub_ledger_type,
      is_postable: a.is_postable,
      requires_cost_center: false,
      requires_project: false,
    })),
  });

  if (!result.success) return result;

  const activeSet = new Set(
    MASTER_IFRS_LIABILITIES_EQUITY_COA.map((a) => a.account_code)
  );
  const { deletedCount: cleanedLegacyCount, preservedUsedCount } =
    await deleteUnusedAccountsNotInCodeSet(companyId, activeSet, [
      "liability",
      "equity",
    ]);

  revalidatePath("/", "layout");
  const importedCount =
    result.data?.importedCount ?? MASTER_IFRS_LIABILITIES_EQUITY_COA.length;
  const cleanupNoteAr =
    cleanedLegacyCount > 0
      ? ` كما تم حذف وتنظيف (${cleanedLegacyCount}) حساباً قديماً غير مستخدم في الالتزامات وحقوق الملكية.`
      : "";
  const cleanupNoteEn =
    cleanedLegacyCount > 0
      ? ` Cleaned up ${cleanedLegacyCount} unused superseded Class 2/3 account(s).`
      : "";

  return {
    success: true,
    message_en: `Successfully synced Final Approved Liabilities & Equity (${importedCount} accounts: 49 Liabilities + 26 Equity).${cleanupNoteEn}`,
    message_ar: `تم اعتماد ومزامنة شجرة الالتزامات وحقوق الملكية النهائية (${importedCount} حساباً: 49 التزامات + 26 حقوق ملكية) بنجاح.${cleanupNoteAr}`,
    data: { importedCount, cleanedLegacyCount, preservedUsedCount },
  };
}

// -----------------------------------------------------------------------------
// 10C. REPLACE REVENUES, COGS & EXPENSES TREE (DELETE OLD + SYNC 200 APPROVED ACCOUNTS)
// -----------------------------------------------------------------------------
export async function replaceRevenuesAndExpensesChartOfAccountsAction(
  companyId: string
): Promise<
  ActionResult<{
    importedCount: number;
    deletedOldCount: number;
    preservedUsedCount: number;
  }>
> {
  const newCodeSet = new Set(
    MASTER_IFRS_CLASSES_4_TO_5.map((a) => a.account_code)
  );

  // 1. Batch-upsert all 200 official Revenue, Cost of Revenue & Expense accounts (Levels 1–6)
  const result = await bulkImportChartOfAccountsAction({
    company_id: companyId,
    rows: MASTER_IFRS_CLASSES_4_TO_5.map((a) => ({
      account_code: a.account_code,
      parent_account_code: a.parent_account_code,
      name_ar: a.name_ar,
      name_en: a.name_en,
      account_class: a.account_class,
      normal_balance: a.normal_balance,
      sub_ledger_type: a.sub_ledger_type,
      is_postable: a.is_postable,
      requires_cost_center: Boolean(a.requires_cost_center),
      requires_project: Boolean(a.requires_project),
    })),
  });

  if (!result.success) {
    return {
      success: false,
      message_en: result.message_en,
      message_ar: result.message_ar,
    };
  }

  // 2. Delete all unused previous Revenue / COGS / Expense accounts not in the approved release
  const { deletedCount, preservedUsedCount } =
    await deleteUnusedAccountsNotInCodeSet(companyId, newCodeSet, [
      "revenue",
      "cogs",
      "expense",
    ]);

  revalidatePath("/", "layout");
  const importedCount =
    result.data?.importedCount ?? MASTER_IFRS_CLASSES_4_TO_5.length;
  const delNoteAr =
    deletedCount > 0
      ? ` وتم حذف (${deletedCount}) حساب إيرادات/مصروفات قديم غير مستخدم.`
      : "";
  const delNoteEn =
    deletedCount > 0
      ? ` Removed ${deletedCount} unused previous Revenue/COGS/Expense account(s).`
      : "";
  const keptNoteAr =
    preservedUsedCount > 0
      ? ` (تم الإبقاء على ${preservedUsedCount} حساباً قديماً لارتباطه بقيود مرحّلة حفاظاً على سلامة الدفاتر).`
      : "";
  const keptNoteEn =
    preservedUsedCount > 0
      ? ` (${preservedUsedCount} legacy account(s) preserved because they have posted journal entries).`
      : "";

  return {
    success: true,
    message_en: `Successfully synced Final Approved Revenues, COGS & Expenses (${importedCount} accounts: 47 Revenues + 34 COGS + 119 Expenses).${delNoteEn}${keptNoteEn}`,
    message_ar: `تم اعتماد ومزامنة شجرة الإيرادات والتكاليف والمصروفات النهائية بنجاح (${importedCount} حساباً: 47 إيرادات ومكاسب + 34 تكلفة إيرادات + 119 مصروفات عبر 6 مستويات).${delNoteAr}${keptNoteAr}`,
    data: {
      importedCount,
      deletedOldCount: deletedCount,
      preservedUsedCount,
    },
  };
}

// -----------------------------------------------------------------------------
// 11. ONE-CLICK SYNC FULL FINAL APPROVED CONSOLIDATED COA (407 ACCOUNTS — REV2, CLASSES 1–5, 6 LEVELS)
// -----------------------------------------------------------------------------
export async function seedFullMasterIfrsChartOfAccountsAction(
  companyId: string
): Promise<
  ActionResult<{
    importedCount: number;
    cleanedLegacyCount?: number;
    preservedUsedCount?: number;
  }>
> {
  const masterCodeSet = new Set(FULL_MASTER_IFRS_COA.map((a) => a.account_code));

  // 1. Batch-upsert all 407 final approved accounts (Corrected Rev2, Classes 1–5, Levels 1–6)
  const result = await bulkImportChartOfAccountsAction({
    company_id: companyId,
    rows: FULL_MASTER_IFRS_COA.map((a) => ({
      account_code: a.account_code,
      parent_account_code: a.parent_account_code,
      name_ar: a.name_ar,
      name_en: a.name_en,
      account_class: a.account_class,
      normal_balance: a.normal_balance,
      sub_ledger_type: a.sub_ledger_type,
      is_postable: a.is_postable,
      requires_cost_center: Boolean(a.requires_cost_center),
      requires_project: Boolean(a.requires_project),
    })),
  });

  if (!result.success) {
    return result;
  }

  // 2. Safely delete ALL unused previous/superseded accounts across ALL classes not in the 407 approved release
  const { deletedCount: cleanedLegacyCount, preservedUsedCount } =
    await deleteUnusedAccountsNotInCodeSet(companyId, masterCodeSet);

  revalidatePath("/", "layout");
  const importedCount = result.data?.importedCount ?? FULL_MASTER_IFRS_COA.length;
  const cleanupNoteAr =
    cleanedLegacyCount > 0
      ? ` كما تم حذف وتنظيف (${cleanedLegacyCount}) حساباً قديماً/مستبدلاً غير مستخدم تلقائياً.`
      : "";
  const cleanupNoteEn =
    cleanedLegacyCount > 0
      ? ` Cleaned up ${cleanedLegacyCount} unused superseded account(s).`
      : "";
  const keptNoteAr =
    preservedUsedCount > 0
      ? ` (مع الإبقاء على ${preservedUsedCount} حساباً قديماً لارتباطه بقيود أو أصول مسجلة).`
      : "";
  const keptNoteEn =
    preservedUsedCount > 0
      ? ` (${preservedUsedCount} legacy account(s) preserved due to existing postings/links).`
      : "";

  return {
    success: true,
    message_en: `Final Approved Master IFRS Chart of Accounts (${importedCount} accounts across 6 levels, Classes 1–5) synced successfully.${cleanupNoteEn}${keptNoteEn}`,
    message_ar: `تم اعتماد ومزامنة شجرة الحسابات النهائية الموحدة (${importedCount} حساباً عبر 6 مستويات للأقسام 1–5) بنجاح.${cleanupNoteAr}${keptNoteAr}`,
    data: { importedCount, cleanedLegacyCount, preservedUsedCount },
  };
}
