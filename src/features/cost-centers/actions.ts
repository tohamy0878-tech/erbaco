"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCompanyPermission } from "@/features/auth/services/rbac-guard";
import {
  assertNoDuplicatePeriodAllocation,
  computeDriverBasedCostAllocation,
} from "@/lib/accounting/cost-accounting";
import {
  IFMS_APPROVED_COST_CENTERS,
  IFMS_APPROVED_COST_CENTER_CODES,
} from "@/lib/accounting/ifms-cost-dimensions";
import { IFMS_BUDGET_MODULE_SETTINGS } from "@/lib/accounting/ifms-readiness-governance";
import type { ActionResult } from "@/features/companies/actions";

// -----------------------------------------------------------------------------
// 1. CREATE COST CENTER (HIERARCHICAL)
// -----------------------------------------------------------------------------
const createCostCenterSchema = z.object({
  company_id: z.string().uuid(),
  branch_id: z.string().uuid().nullable().optional(),
  department_id: z.string().uuid().nullable().optional(),
  parent_cost_center_id: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(30),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  is_postable: z.boolean().default(true),
});

export async function createCostCenterAction(
  rawInput: z.infer<typeof createCostCenterSchema>
): Promise<ActionResult<{ costCenterId: string }>> {
  try {
    const parsed = createCostCenterSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات مركز التكلفة غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "cost_accounting.manage"
    );

    // IFMS Governance Control: Prevent creating sub-cost-centers under the 10 approved independent centers (01–10)
    if (input.parent_cost_center_id) {
      const { data: parentRow } = await supabase
        .from("cost_centers")
        .select("code, name_ar, name_en")
        .eq("company_id", input.company_id)
        .eq("id", input.parent_cost_center_id)
        .maybeSingle();

      if (parentRow && IFMS_APPROVED_COST_CENTER_CODES.has(String(parentRow.code))) {
        return {
          success: false,
          message_en: `IFMS Governance Violation: Cost Center ${parentRow.code} (${parentRow.name_en}) is an independent main cost center — no sub-cost-centers are permitted. Use Activities & Analytical Dimensions instead.`,
          message_ar: `ضابط حوكمة IFMS: مركز التكلفة ${parentRow.code} (${parentRow.name_ar}) مركز رئيسي مستقل ولا توجد له مراكز فرعية معتمدة؛ استخدم بُعد النشاط والأبعاد التحليلية للتفصيل بدلاً من إنشاء مركز فرعي.`,
        };
      }
    }

    const { data: created, error } = await supabase
      .from("cost_centers")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        department_id: input.department_id || null,
        parent_cost_center_id: input.parent_cost_center_id || null,
        code: input.code.toUpperCase(),
        name_en: input.name_en,
        name_ar: input.name_ar,
        is_postable: input.is_postable,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create cost center",
        message_ar: `تعذر إنشاء مركز التكلفة: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "cost_centers",
      record_id: created.id,
      action: "INSERT",
      new_data: { code: input.code, name_en: input.name_en },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Cost Center ${input.code} created.`,
      message_ar: `تمت إضافة مركز التكلفة (${input.name_ar}) بنجاح.`,
      data: { costCenterId: created.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}

// -----------------------------------------------------------------------------
// 1B. ONE-CLICK SYNC IFMS APPROVED COST CENTERS TREE (01–10, INDEPENDENT)
// -----------------------------------------------------------------------------
export async function seedIfmsApprovedCostCentersAction(
  companyId: string
): Promise<
  ActionResult<{
    syncedCount: number;
    cleanedLegacyCount: number;
    preservedUsedCount: number;
  }>
> {
  try {
    const parsedId = z.string().uuid().safeParse(companyId);
    if (!parsedId.success) {
      return {
        success: false,
        message_en: "Invalid company identifier.",
        message_ar: "معرّف الشركة غير صالح.",
      };
    }

    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "cost_accounting.manage"
    );

    // 1. Upsert all 10 approved independent IFMS Cost Centers (01–10, strictly root-level)
    const upsertRows = IFMS_APPROVED_COST_CENTERS.map((cc) => ({
      company_id: companyId,
      code: cc.code,
      name_ar: cc.name_ar,
      name_en: cc.name_en,
      parent_cost_center_id: null,
      is_postable: true,
      is_active: true,
    }));

    const { error: upsertErr } = await supabase
      .from("cost_centers")
      .upsert(upsertRows, { onConflict: "company_id,code" });

    if (upsertErr) {
      return {
        success: false,
        message_en: `Failed to sync IFMS cost centers: ${upsertErr.message}`,
        message_ar: `تعذر مزامنة مراكز التكلفة المعتمدة: ${upsertErr.message}`,
      };
    }

    // 2. Safely clean up unused legacy cost centers not in 01–10 (strictly preserve any referenced ones!)
    const { data: allExisting } = await supabase
      .from("cost_centers")
      .select("id, code, parent_cost_center_id")
      .eq("company_id", companyId);

    const legacyRows = (allExisting ?? []).filter(
      (r) => !IFMS_APPROVED_COST_CENTER_CODES.has(String(r.code))
    );

    let cleanedLegacyCount = 0;
    let preservedUsedCount = 0;

    if (legacyRows.length > 0) {
      const [jelRes, projRes, ruleRes, budRes] = await Promise.all([
        supabase
          .from("journal_entry_lines")
          .select("cost_center_id")
          .eq("company_id", companyId)
          .not("cost_center_id", "is", null),
        supabase
          .from("projects")
          .select("default_cost_center_id")
          .eq("company_id", companyId)
          .not("default_cost_center_id", "is", null),
        supabase
          .from("allocation_rules")
          .select("source_cost_center_id")
          .eq("company_id", companyId),
        supabase
          .from("budget_lines")
          .select("cost_center_id")
          .eq("company_id", companyId)
          .not("cost_center_id", "is", null),
      ]);

      const protectedIds = new Set<string>();
      for (const r of jelRes.data ?? []) {
        if (r.cost_center_id) protectedIds.add(String(r.cost_center_id));
      }
      for (const r of projRes.data ?? []) {
        if (r.default_cost_center_id) protectedIds.add(String(r.default_cost_center_id));
      }
      for (const r of ruleRes.data ?? []) {
        if (r.source_cost_center_id) protectedIds.add(String(r.source_cost_center_id));
      }
      for (const r of budRes.data ?? []) {
        if (r.cost_center_id) protectedIds.add(String(r.cost_center_id));
      }

      // Delete children first to avoid parent_cost_center_id FK violation
      const sortedLegacy = [...legacyRows].sort((a, b) =>
        (b.parent_cost_center_id ? 1 : 0) - (a.parent_cost_center_id ? 1 : 0)
      );

      for (const leg of sortedLegacy) {
        if (protectedIds.has(String(leg.id))) {
          preservedUsedCount++;
          continue;
        }
        const { error: delErr } = await supabase
          .from("cost_centers")
          .delete()
          .eq("company_id", companyId)
          .eq("id", leg.id);
        if (!delErr) {
          cleanedLegacyCount++;
        } else {
          preservedUsedCount++;
        }
      }
    }

    await supabase.from("audit_logs").insert({
      company_id: companyId,
      actor_user_id: user.id,
      table_name: "cost_centers",
      record_id: companyId,
      action: "SYNC_IFMS_COST_CENTERS",
      new_data: {
        synced_codes: IFMS_APPROVED_COST_CENTERS.map((c) => c.code),
        cleaned_legacy: cleanedLegacyCount,
        preserved_used: preservedUsedCount,
      },
    });

    revalidatePath("/", "layout");

    const cleanAr =
      cleanedLegacyCount > 0
        ? ` وتم تنظيف (${cleanedLegacyCount}) مركزاً قديماً غير مستخدم.`
        : "";
    const keepAr =
      preservedUsedCount > 0
        ? ` (تم الإبقاء على ${preservedUsedCount} مركزاً قديماً لارتباطه بقيود أو مشاريع).`
        : "";
    const cleanEn =
      cleanedLegacyCount > 0
        ? ` Cleaned ${cleanedLegacyCount} unused legacy center(s).`
        : "";
    const keepEn =
      preservedUsedCount > 0
        ? ` (${preservedUsedCount} legacy center(s) preserved due to active links).`
        : "";

    return {
      success: true,
      message_en: `Synced all 10 IFMS Approved Independent Cost Centers (01–10) successfully.${cleanEn}${keepEn}`,
      message_ar: `تم اعتماد ومزامنة شجرة مراكز التكلفة الـ 10 المعتمدة (01–10) بنجاح.${cleanAr}${keepAr}`,
      data: {
        syncedCount: IFMS_APPROVED_COST_CENTERS.length,
        cleanedLegacyCount,
        preservedUsedCount,
      },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Sync failed",
      message_ar: err instanceof Error ? err.message : "فشلت مزامنة مراكز التكلفة",
    };
  }
}

// -----------------------------------------------------------------------------
// 2. CREATE PROJECT / JOB / EVENT / EDUCATIONAL PROGRAM / MANUFACTURING ORDER
// -----------------------------------------------------------------------------
const createProjectSchema = z.object({
  company_id: z.string().uuid(),
  branch_id: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(30),
  project_kind: z
    .enum(["project", "event", "manufacturing_order", "service_contract"])
    .default("project"),
  name_en: z.string().trim().min(2).max(200),
  name_ar: z.string().trim().min(2).max(200),
  customer_id: z.string().uuid().nullable().optional(),
  default_cost_center_id: z.string().uuid().nullable().optional(),
  contract_value: z.string().trim().default("0.0000"),
  budget_cost: z.string().trim().default("0.0000"),
  currency_code: z.string().trim().length(3),
  start_date: z.string().date(),
  end_date: z.string().date().nullable().optional(),
  status: z
    .enum(["planning", "active", "on_hold", "completed", "cancelled"])
    .default("active"),
});

export async function createProjectAction(
  rawInput: z.infer<typeof createProjectSchema>
): Promise<ActionResult<{ projectId: string }>> {
  try {
    const parsed = createProjectSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات المشروع / الفعالية / أمر التشغيل غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "cost_accounting.manage"
    );

    // IFMS Governance Control applies only in createCostCenterAction
    const { data: created, error } = await supabase
      .from("projects")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        code: input.code.toUpperCase(),
        project_kind: input.project_kind,
        name_en: input.name_en,
        name_ar: input.name_ar,
        customer_id: input.customer_id || null,
        default_cost_center_id: input.default_cost_center_id || null,
        contract_value: input.contract_value || "0.0000",
        budget_cost: input.budget_cost || "0.0000",
        currency_code: input.currency_code.toUpperCase(),
        start_date: input.start_date,
        end_date: input.end_date || null,
        status: input.status,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create project",
        message_ar: `تعذر إنشاء المشروع: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "projects",
      record_id: created.id,
      action: "INSERT",
      new_data: {
        code: input.code,
        project_kind: input.project_kind,
        contract_value: input.contract_value,
        budget_cost: input.budget_cost,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Project/Job ${input.code} created.`,
      message_ar: `تمت إضافة المشروع / الفعالية (${input.name_ar}) بنجاح.`,
      data: { projectId: created.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}

// -----------------------------------------------------------------------------
// 3. CREATE CONFIGURABLE ALLOCATION RULE & EXECUTE ALLOCATION RUN
// -----------------------------------------------------------------------------
const createAllocationRuleSchema = z.object({
  company_id: z.string().uuid(),
  code: z.string().trim().min(1).max(30),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  source_cost_center_id: z.string().uuid(),
  clearing_account_id: z.string().uuid(),
  allocation_basis: z.enum([
    "fixed_percentage",
    "headcount",
    "floor_area",
    "direct_cost_ratio",
    "revenue_ratio",
  ]),
  targets: z
    .array(
      z.object({
        target_cost_center_id: z.string().uuid(),
        target_project_id: z.string().uuid().nullable().optional(),
        driver_value: z.string().trim(),
        activity_name: z.string().trim().nullable().optional(),
      })
    )
    .min(1),
});

export async function createAllocationRuleAction(
  rawInput: z.infer<typeof createAllocationRuleSchema>
): Promise<ActionResult> {
  try {
    const parsed = createAllocationRuleSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات قاعدة توزيع التكاليف غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase } = await requireCompanyPermission(
      input.company_id,
      "cost_accounting.manage"
    );

    // Dry-run validation with a sample 1000.0000 pool to verify driver validity & circular guard
    computeDriverBasedCostAllocation({
      sourceCostCenterId: input.source_cost_center_id,
      totalPoolBase: "1000.0000",
      basisType: input.allocation_basis,
      targets: input.targets,
    });

    const { error } = await supabase.from("allocation_rules").insert({
      company_id: input.company_id,
      code: input.code.toUpperCase(),
      name_en: input.name_en,
      name_ar: input.name_ar,
      source_cost_center_id: input.source_cost_center_id,
      clearing_account_id: input.clearing_account_id,
      allocation_basis: input.allocation_basis,
      target_distributions: input.targets,
      is_active: true,
    });

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر حفظ قاعدة التوزيع: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Allocation rule ${input.code} saved.`,
      message_ar: `تم حفظ قاعدة توزيع التكاليف (${input.name_ar}) بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed",
      message_ar: err instanceof Error ? err.message : "فشل حفظ قاعدة التوزيع",
    };
  }
}

const executeAllocationSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  allocation_rule_id: z.string().uuid(),
  allocation_date: z.string().date(),
  total_pool_base: z.string().trim(),
  base_currency: z.string().trim().length(3),
});

export async function executeAndPostCostAllocationAction(
  rawInput: z.infer<typeof executeAllocationSchema>
): Promise<ActionResult> {
  try {
    const parsed = executeAllocationSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid cost allocation execution parameters.",
        message_ar: "بيانات تشغيل التوزيع غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "cost_accounting.manage"
    );

    // 1. Check existing allocations in this period to prevent double allocation!
    const { data: existingRuns } = await supabase
      .from("cost_allocations")
      .select(
        "company_id, fiscal_period_id, allocation_rule_id, status, allocation_number"
      )
      .eq("company_id", input.company_id)
      .eq("fiscal_period_id", input.fiscal_period_id);

    assertNoDuplicatePeriodAllocation(
      (existingRuns ?? []) as Array<{
        company_id: string;
        fiscal_period_id: string;
        allocation_rule_id: string;
        status: string;
        allocation_number: string;
      }>,
      input.company_id,
      input.fiscal_period_id,
      input.allocation_rule_id
    );

    const { data: ruleRow } = await supabase
      .from("allocation_rules")
      .select("*")
      .eq("company_id", input.company_id)
      .eq("id", input.allocation_rule_id)
      .single();

    if (!ruleRow) {
      return {
        success: false,
        message_en: "Allocation rule not found.",
        message_ar: "قاعدة التوزيع غير موجودة.",
      };
    }

    const targets = (ruleRow.target_distributions ?? []) as Array<{
      target_cost_center_id: string;
      target_project_id?: string | null;
      driver_value: string;
      activity_name?: string | null;
    }>;

    const calc = computeDriverBasedCostAllocation({
      sourceCostCenterId: String(ruleRow.source_cost_center_id),
      totalPoolBase: input.total_pool_base,
      basisType: ruleRow.allocation_basis,
      targets,
    });

    const { data: allocNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "ALLOC",
      p_default_prefix: null,
    });
    const allocationNumber =
      typeof allocNum === "string" ? allocNum : `ALLOC-${Date.now()}`;

    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });
    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-ALLOC-${Date.now()}`;

    // 2. Create GL Reclassification Journal Entry on clearing_account_id
    // (Debits target cost centers, Credits source cost center -> Net company expense change = 0.0000)
    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: input.company_id,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        entry_number: entryNumber,
        idempotency_key: `ALLOC-${input.fiscal_period_id}-${input.allocation_rule_id}`,
        entry_date: input.allocation_date,
        posting_date: input.allocation_date,
        source_module: "cost_allocation",
        reference_number: allocationNumber,
        description_en: `Overhead Allocation ${allocationNumber} (${ruleRow.name_en})`,
        description_ar: `توزيع تكاليف غير مباشرة رقم ${allocationNumber} (${ruleRow.name_ar})`,
        transaction_currency: input.base_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: "1.00000000",
        total_transaction_debit: calc.total_pool_base,
        total_transaction_credit: calc.total_pool_base,
        total_base_debit: calc.total_pool_base,
        total_base_credit: calc.total_pool_base,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create allocation GL entry",
        message_ar: `تعذر إنشاء قيد التوزيع: ${jeErr?.message ?? ""}`,
      };
    }

    const glLines = [
      // Credit Source Cost Center
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 1,
        account_id: ruleRow.clearing_account_id,
        cost_center_id: ruleRow.source_cost_center_id,
        project_id: null,
        description: `Allocation Out (${ruleRow.code})`,
        transaction_currency: input.base_currency.toUpperCase(),
        exchange_rate: "1.00000000",
        transaction_debit: "0.0000",
        transaction_credit: calc.total_pool_base,
        base_debit: "0.0000",
        base_credit: calc.total_pool_base,
        reporting_debit: "0.0000",
        reporting_credit: calc.total_pool_base,
      },
      // Debit Target Cost Centers / Projects
      ...calc.shares.map((s, idx) => ({
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: idx + 2,
        account_id: ruleRow.clearing_account_id,
        cost_center_id: s.target_cost_center_id,
        project_id: s.target_project_id,
        description: `Allocation In (${s.weight_percentage}%)`,
        transaction_currency: input.base_currency.toUpperCase(),
        exchange_rate: "1.00000000",
        transaction_debit: s.allocated_amount_base,
        transaction_credit: "0.0000",
        base_debit: s.allocated_amount_base,
        base_credit: "0.0000",
        reporting_debit: s.allocated_amount_base,
        reporting_credit: "0.0000",
      })),
    ];

    const { error: jelInsertErr } = await supabase
      .from("journal_entry_lines")
      .insert(glLines);

    if (jelInsertErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", input.company_id)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `Allocation GL line creation failed: ${jelInsertErr.message}`,
        message_ar: `تعذر إنشاء سطور قيد التوزيع: ${jelInsertErr.message}`,
      };
    }

    const { error: postErr } = await supabase
      .from("journal_entries")
      .update({
        status: "posted",
        approved_by: user.id,
        posted_by: user.id,
        posted_at: new Date().toISOString(),
      })
      .eq("company_id", input.company_id)
      .eq("id", jeHeader.id);

    if (postErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", input.company_id)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `Allocation GL posting rejected: ${postErr.message}`,
        message_ar: `رفض ترحيل قيد التوزيع: ${postErr.message}`,
      };
    }

    await supabase.from("cost_allocations").insert({
      company_id: input.company_id,
      fiscal_year_id: input.fiscal_year_id,
      fiscal_period_id: input.fiscal_period_id,
      allocation_rule_id: input.allocation_rule_id,
      allocation_number: allocationNumber,
      idempotency_key: `ALLOC-${input.fiscal_period_id}-${input.allocation_rule_id}`,
      allocation_date: input.allocation_date,
      base_currency: input.base_currency.toUpperCase(),
      total_allocated_base: calc.total_pool_base,
      status: "posted",
      posted_journal_entry_id: jeHeader.id,
      created_by: user.id,
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Allocation ${allocationNumber} executed and posted (${entryNumber}) with zero artificial expense creation.`,
      message_ar: `تم تنفيذ وترحيل توزيع التكاليف (${allocationNumber}) بنجاح دون مضاعفة إجمالي مصروفات الشركة.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Allocation failed",
      message_ar: err instanceof Error ? err.message : "فشل تشغيل توزيع التكاليف",
    };
  }
}

// -----------------------------------------------------------------------------
// 4. CREATE BUDGET & PERIOD BUDGET LINE
// -----------------------------------------------------------------------------
const createBudgetSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  code: z.string().trim().min(1).max(30),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  base_currency: z.string().trim().length(3),
  account_id: z.string().uuid(),
  cost_center_id: z.string().uuid().nullable().optional(),
  project_id: z.string().uuid().nullable().optional(),
  budgeted_debit_base: z.string().trim().default("0.0000"),
});

export async function createBudgetWithLineAction(
  rawInput: z.infer<typeof createBudgetSchema>
): Promise<ActionResult> {
  try {
    // IFMS Governance Control (2026-12-27 Owner Directive — G-34, G-35, G-36):
    // Budget Module and Budgetary Control are DISABLED until company budget policy is approved.
    if (!IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED) {
      return {
        success: false,
        message_en:
          "Budget Module Disabled (BUDGET_MODULE_ENABLED=FALSE, G-34..G-36): Operational budget creation and budgetary control are currently disabled per Owner directive. Existing records remain read-only for audit, and PR/PO/GL operations continue unaffected.",
        message_ar:
          "موديول الموازنة معطّل حالياً بقرار المالك (BUDGET_MODULE_ENABLED=FALSE — بوابات G-34 إلى G-36): لا يُسمح بإنشاء أو اعتماد موازنات تشغيلية جديدة لحين اعتماد سياسة الموازنات وتفويض التفعيل. السجلات التاريخية محفوظة للقراءة والتدقيق فقط دون تأثر المشتريات أو القيود.",
      };
    }

    const parsed = createBudgetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid budget parameters.",
        message_ar: "بيانات الموازنة التقديرية غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "cost_accounting.manage"
    );

    const { data: budgetRow, error: bErr } = await supabase
      .from("budgets")
      .upsert(
        {
          company_id: input.company_id,
          fiscal_year_id: input.fiscal_year_id,
          code: input.code.toUpperCase(),
          name_en: input.name_en,
          name_ar: input.name_ar,
          version_number: 1,
          base_currency: input.base_currency.toUpperCase(),
          status: "active",
          approved_by: user.id,
          approved_at: new Date().toISOString(),
          created_by: user.id,
        },
        { onConflict: "company_id,code,version_number" }
      )
      .select("id")
      .single();

    if (bErr || !budgetRow) {
      return {
        success: false,
        message_en: bErr?.message ?? "Failed to save budget",
        message_ar: `تعذر حفظ الموازنة: ${bErr?.message ?? ""}`,
      };
    }

    const { error: lineErr } = await supabase.from("budget_lines").insert({
      company_id: input.company_id,
      budget_id: budgetRow.id,
      fiscal_period_id: input.fiscal_period_id,
      account_id: input.account_id,
      cost_center_id: input.cost_center_id || null,
      project_id: input.project_id || null,
      budgeted_debit_base: input.budgeted_debit_base,
      budgeted_credit_base: "0.0000",
    });

    if (lineErr) {
      return {
        success: false,
        message_en: lineErr.message,
        message_ar: `تعذر حفظ بند الموازنة: ${lineErr.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Budget ${input.code} and allocation line saved.`,
      message_ar: `تم اعتماد وحفظ الموازنة التقديرية (${input.name_ar}) بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}
