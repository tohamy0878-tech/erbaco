"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCompanyPermission } from "@/features/auth/services/rbac-guard";
import { convertTransactionToBaseAmount } from "@/lib/accounting/decimal";
import {
  buildPurchaseDocumentGlLines,
  buildSalesDocumentGlLines,
  calculateCommercialInvoiceTotals,
  evaluateInvoiceSettlement,
} from "@/lib/accounting/commercial-operations";
import type { ActionResult } from "@/features/companies/actions";

// -----------------------------------------------------------------------------
// 1. CUSTOMER & SUPPLIER MASTER ACTIONS
// -----------------------------------------------------------------------------
const createCustomerSchema = z.object({
  company_id: z.string().uuid(),
  code: z.string().trim().min(1).max(30),
  name_en: z.string().trim().min(2).max(200),
  name_ar: z.string().trim().min(2).max(200),
  tax_number: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().max(150).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  billing_address: z.string().trim().max(300).nullable().optional(),
  default_currency: z.string().trim().length(3),
  receivable_account_id: z.string().uuid(),
  credit_limit: z.string().trim().default("0.0000"),
  payment_terms_days: z.number().int().min(0).default(30),
});

export async function createCustomerAction(
  rawInput: z.infer<typeof createCustomerSchema>
): Promise<ActionResult<{ customerId: string }>> {
  try {
    const parsed = createCustomerSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات العميل غير مكتملة أو غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "sales.manage"
    );

    const { data: customer, error } = await supabase
      .from("customers")
      .insert({
        company_id: input.company_id,
        code: input.code.toUpperCase(),
        name_en: input.name_en,
        name_ar: input.name_ar,
        tax_number: input.tax_number || null,
        email: input.email || null,
        phone: input.phone || null,
        billing_address: input.billing_address || null,
        default_currency: input.default_currency.toUpperCase(),
        receivable_account_id: input.receivable_account_id,
        credit_limit: input.credit_limit || "0.0000",
        payment_terms_days: input.payment_terms_days,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !customer) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create customer",
        message_ar: `تعذر إضافة العميل: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "customers",
      record_id: customer.id,
      action: "INSERT",
      new_data: { code: input.code, name_en: input.name_en },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Customer ${input.code} created successfully.`,
      message_ar: `تمت إضافة العميل (${input.name_ar}) بنجاح.`,
      data: { customerId: customer.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create customer",
      message_ar: err instanceof Error ? err.message : "فشل إضافة العميل",
    };
  }
}

const createSupplierSchema = z.object({
  company_id: z.string().uuid(),
  code: z.string().trim().min(1).max(30),
  name_en: z.string().trim().min(2).max(200),
  name_ar: z.string().trim().min(2).max(200),
  tax_number: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().max(150).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  remittance_address: z.string().trim().max(300).nullable().optional(),
  default_currency: z.string().trim().length(3),
  payable_account_id: z.string().uuid(),
  payment_terms_days: z.number().int().min(0).default(30),
});

export async function createSupplierAction(
  rawInput: z.infer<typeof createSupplierSchema>
): Promise<ActionResult<{ supplierId: string }>> {
  try {
    const parsed = createSupplierSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات المورد غير مكتملة أو غير صحيحة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "purchases.manage"
    );

    const { data: supplier, error } = await supabase
      .from("suppliers")
      .insert({
        company_id: input.company_id,
        code: input.code.toUpperCase(),
        name_en: input.name_en,
        name_ar: input.name_ar,
        tax_number: input.tax_number || null,
        email: input.email || null,
        phone: input.phone || null,
        remittance_address: input.remittance_address || null,
        default_currency: input.default_currency.toUpperCase(),
        payable_account_id: input.payable_account_id,
        payment_terms_days: input.payment_terms_days,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !supplier) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create supplier",
        message_ar: `تعذر إضافة المورد: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "suppliers",
      record_id: supplier.id,
      action: "INSERT",
      new_data: { code: input.code, name_en: input.name_en },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Supplier ${input.code} created successfully.`,
      message_ar: `تمت إضافة المورد (${input.name_ar}) بنجاح.`,
      data: { supplierId: supplier.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create supplier",
      message_ar: err instanceof Error ? err.message : "فشل إضافة المورد",
    };
  }
}

// -----------------------------------------------------------------------------
// 2. SALES INVOICES & CREDIT NOTES (DRAFT vs ATOMIC GL POSTING)
// -----------------------------------------------------------------------------
const createSalesDocSchema = z.object({
  company_id: z.string().uuid(),
  doc_kind: z.enum(["sales_invoice", "credit_note"]).default("sales_invoice"),
  branch_id: z.string().uuid().nullable().optional(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  customer_id: z.string().uuid(),
  invoice_date: z.string().date(),
  due_date: z.string().date(),
  transaction_currency: z.string().trim().length(3),
  base_currency: z.string().trim().length(3),
  exchange_rate: z.string().trim(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotency_key: z.string().trim().max(150).nullable().optional(),
  initial_action: z
    .enum(["save_draft", "post_immediately"])
    .default("save_draft"),
  lines: z
    .array(
      z.object({
        description_en: z.string().trim().min(2),
        description_ar: z.string().trim().nullable().optional(),
        account_id: z.string().uuid(),
        tax_account_id: z.string().uuid().nullable().optional(),
        cost_center_id: z.string().uuid().nullable().optional(),
        project_id: z.string().uuid().nullable().optional(),
        quantity: z.string().trim(),
        unit_price_transaction: z.string().trim(),
        tax_rate: z.string().trim().default("0.0000"),
      })
    )
    .min(1),
});

export async function createSalesDocumentAction(
  rawInput: z.infer<typeof createSalesDocSchema>
): Promise<ActionResult<{ salesInvoiceId: string; invoiceNumber: string }>> {
  try {
    const parsed = createSalesDocSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات فاتورة المبيعات / الإشعار الدائن غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "sales.manage"
    );

    const totals = calculateCommercialInvoiceTotals(
      input.lines,
      input.exchange_rate
    );

    const prefix = input.doc_kind === "credit_note" ? "CRN-" : null;
    const { data: rpcNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "SINV",
      p_default_prefix: prefix,
    });

    const invoiceNumber =
      typeof rpcNum === "string"
        ? input.doc_kind === "credit_note" && !rpcNum.startsWith("CRN-")
          ? `CRN-${rpcNum}`
          : rpcNum
        : `${input.doc_kind === "credit_note" ? "CRN" : "SINV"}-${Date.now()}`;

    // 1. Insert Sales Invoice Header as 'draft' (Rule 2: Drafts never affect GL)
    const { data: inv, error: invErr } = await supabase
      .from("sales_invoices")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        customer_id: input.customer_id,
        invoice_number: invoiceNumber,
        idempotency_key: input.idempotency_key || null,
        invoice_date: input.invoice_date,
        due_date: input.due_date,
        transaction_currency: input.transaction_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        subtotal_transaction: totals.subtotal_transaction,
        tax_transaction: totals.tax_transaction,
        total_transaction: totals.total_transaction,
        subtotal_base: totals.subtotal_base,
        tax_base: totals.tax_base,
        total_base: totals.total_base,
        settled_transaction: "0.0000",
        status: "draft",
        notes:
          input.doc_kind === "credit_note"
            ? `[CREDIT_NOTE] ${input.notes || ""}`.trim()
            : input.notes || null,
        created_by: user.id,
      })
      .select("id, invoice_number")
      .single();

    if (invErr || !inv) {
      return {
        success: false,
        message_en: invErr?.message ?? "Failed to create sales document",
        message_ar: `تعذر حفظ الفاتورة: ${invErr?.message ?? ""}`,
      };
    }

    // 2. Insert Sales Invoice Lines
    const lineRows = totals.lines.map((l) => ({
      company_id: input.company_id,
      sales_invoice_id: inv.id,
      line_number: l.line_number,
      description_en: l.description_en,
      description_ar: l.description_ar,
      revenue_account_id: l.account_id,
      tax_account_id: l.tax_account_id,
      cost_center_id: l.cost_center_id,
      project_id: l.project_id,
      quantity: l.quantity,
      unit_price_transaction: l.unit_price_transaction,
      tax_rate: l.tax_rate,
      line_subtotal_transaction: l.line_subtotal_transaction,
      line_tax_transaction: l.line_tax_transaction,
      line_total_transaction: l.line_total_transaction,
      line_subtotal_base: l.line_subtotal_base,
      line_tax_base: l.line_tax_base,
      line_total_base: l.line_total_base,
    }));

    const { error: linesErr } = await supabase
      .from("sales_invoice_lines")
      .insert(lineRows);

    if (linesErr) {
      await supabase
        .from("sales_invoices")
        .delete()
        .eq("company_id", input.company_id)
        .eq("id", inv.id);
      return {
        success: false,
        message_en: `Failed to insert invoice lines: ${linesErr.message}`,
        message_ar: `تعذر حفظ بنود الفاتورة: ${linesErr.message}`,
      };
    }

    // 3. If post_immediately is requested, execute atomic GL posting
    if (input.initial_action === "post_immediately") {
      const postRes = await postSalesDocumentAction(input.company_id, inv.id);
      if (!postRes.success) {
        return {
          success: false,
          message_en: `Saved as Draft (${inv.invoice_number}), but GL posting failed: ${postRes.message_en}`,
          message_ar: `تم حفظ الفاتورة كمسودة (${inv.invoice_number}) ولكن فشل الترحيل للأستاذ العام: ${postRes.message_ar}`,
          data: { salesInvoiceId: inv.id, invoiceNumber: inv.invoice_number },
        };
      }
    } else {
      await supabase.from("audit_logs").insert({
        company_id: input.company_id,
        actor_user_id: user.id,
        table_name: "sales_invoices",
        record_id: inv.id,
        action: "INSERT",
        new_data: {
          invoice_number: inv.invoice_number,
          status: "draft",
          total_base: totals.total_base,
        },
      });
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en:
        input.initial_action === "post_immediately"
          ? `${inv.invoice_number} created and posted to General Ledger.`
          : `Draft ${inv.invoice_number} saved (General Ledger unaffected until posted).`,
      message_ar:
        input.initial_action === "post_immediately"
          ? `تم إصدار وترحيل (${inv.invoice_number}) إلى الأستاذ العام بنجاح.`
          : `تم حفظ المسودة (${inv.invoice_number}) بنجاح دون التأثير على الأستاذ العام.`,
      data: { salesInvoiceId: inv.id, invoiceNumber: inv.invoice_number },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Operation failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}

export async function postSalesDocumentAction(
  companyId: string,
  salesInvoiceId: string
): Promise<ActionResult<{ journalEntryId: string }>> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "sales.manage"
    );

    const { data: inv, error: invErr } = await supabase
      .from("sales_invoices")
      .select("*, customer:customers(id, receivable_account_id, name_en, name_ar)")
      .eq("company_id", companyId)
      .eq("id", salesInvoiceId)
      .single();

    if (invErr || !inv) {
      return {
        success: false,
        message_en: "Sales invoice not found.",
        message_ar: "الفاتورة غير موجودة.",
      };
    }

    // Idempotency guard: if already posted, return existing journal entry
    if (inv.status === "posted" && inv.posted_journal_entry_id) {
      return {
        success: true,
        message_en: `Invoice ${inv.invoice_number} is already posted.`,
        message_ar: `الفاتورة (${inv.invoice_number}) مرحّلة مسبقاً.`,
        data: { journalEntryId: inv.posted_journal_entry_id },
      };
    }

    if (inv.status !== "draft" && inv.status !== "approved") {
      return {
        success: false,
        message_en: `Cannot post invoice in status '${inv.status}'.`,
        message_ar: `لا يمكن ترحيل فاتورة في حالة (${inv.status}).`,
      };
    }

    const { data: lineRows } = await supabase
      .from("sales_invoice_lines")
      .select("*")
      .eq("company_id", companyId)
      .eq("sales_invoice_id", inv.id)
      .order("line_number", { ascending: true });

    const customerObj = inv.customer as unknown as {
      id: string;
      receivable_account_id: string;
      name_en: string;
      name_ar: string;
    };

    const docKind =
      String(inv.invoice_number).startsWith("CRN-") ||
      String(inv.notes ?? "").startsWith("[CREDIT_NOTE]")
        ? "credit_note"
        : "sales_invoice";

    const totals = calculateCommercialInvoiceTotals(
      (lineRows ?? []).map((l) => ({
        description_en: String(l.description_en),
        description_ar: l.description_ar ? String(l.description_ar) : null,
        account_id: String(l.revenue_account_id),
        tax_account_id: l.tax_account_id ? String(l.tax_account_id) : null,
        cost_center_id: l.cost_center_id ? String(l.cost_center_id) : null,
        project_id: l.project_id ? String(l.project_id) : null,
        quantity: String(l.quantity),
        unit_price_transaction: String(l.unit_price_transaction),
        tax_rate: String(l.tax_rate),
      })),
      String(inv.exchange_rate)
    );

    const glLines = buildSalesDocumentGlLines({
      docKind,
      customerId: customerObj.id,
      receivableAccountId: customerObj.receivable_account_id,
      invoiceNumber: String(inv.invoice_number),
      transactionCurrency: String(inv.transaction_currency),
      exchangeRate: String(inv.exchange_rate),
      totals,
    });

    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: companyId,
      p_fiscal_year_id: inv.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });

    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-AR-${Date.now()}`;

    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: companyId,
        branch_id: inv.branch_id,
        fiscal_year_id: inv.fiscal_year_id,
        fiscal_period_id: inv.fiscal_period_id,
        entry_number: entryNumber,
        idempotency_key: `POST-SINV-${inv.id}`,
        entry_date: inv.invoice_date,
        posting_date: inv.invoice_date,
        source_module: "accounts_receivable",
        source_document_id: inv.id,
        reference_number: inv.invoice_number,
        description_en: `${docKind === "credit_note" ? "Sales Credit Note" : "Sales Invoice"} ${inv.invoice_number} - ${customerObj.name_en}`,
        description_ar: `${docKind === "credit_note" ? "إشعار دائن مبيعات" : "فاتورة مبيعات"} ${inv.invoice_number} - ${customerObj.name_ar}`,
        transaction_currency: inv.transaction_currency,
        base_currency: inv.base_currency,
        exchange_rate: inv.exchange_rate,
        total_transaction_debit: totals.total_transaction,
        total_transaction_credit: totals.total_transaction,
        total_base_debit: totals.total_base,
        total_base_credit: totals.total_base,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create GL journal header",
        message_ar: `تعذر إنشاء قيد اليومية: ${jeErr?.message ?? ""}`,
      };
    }

    const { error: jelErr } = await supabase.from("journal_entry_lines").insert(
      glLines.map((gl) => ({
        ...gl,
        company_id: companyId,
        journal_entry_id: jeHeader.id,
        reporting_debit: gl.base_debit,
        reporting_credit: gl.base_credit,
      }))
    );

    if (jelErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", companyId)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `GL line creation failed: ${jelErr.message}`,
        message_ar: `فشل إنشاء سطور قيد اليومية: ${jelErr.message}`,
      };
    }

    // Transition journal entry to 'posted' (fires PostgreSQL balance & period lock trigger)
    const { error: postJeErr } = await supabase
      .from("journal_entries")
      .update({
        status: "posted",
        approved_by: user.id,
        posted_by: user.id,
        posted_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", jeHeader.id);

    if (postJeErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", companyId)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `GL posting rejected: ${postJeErr.message}`,
        message_ar: `رفض ترحيل القيد: ${postJeErr.message}`,
      };
    }

    // Link posted journal entry to sales_invoices
    await supabase
      .from("sales_invoices")
      .update({
        status: "posted",
        posted_journal_entry_id: jeHeader.id,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", inv.id);

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Posted ${inv.invoice_number} and generated GL entry ${entryNumber}.`,
      message_ar: `تم ترحيل (${inv.invoice_number}) وتوليد القيد المحاسبي (${entryNumber}) بنجاح.`,
      data: { journalEntryId: jeHeader.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Posting failed",
      message_ar: err instanceof Error ? err.message : "فشل الترحيل",
    };
  }
}

export async function cancelOrReverseSalesDocumentAction(
  companyId: string,
  salesInvoiceId: string,
  reason: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireCompanyPermission(
      companyId,
      "sales.manage"
    );

    const { data: inv } = await supabase
      .from("sales_invoices")
      .select("*")
      .eq("company_id", companyId)
      .eq("id", salesInvoiceId)
      .single();

    if (!inv) {
      return {
        success: false,
        message_en: "Sales document not found.",
        message_ar: "المستند غير موجود.",
      };
    }

    if (Number(inv.settled_transaction) > 0) {
      return {
        success: false,
        message_en:
          "Cannot cancel an invoice that has active settlements/receipts.",
        message_ar: "لا يمكن إلغاء فاتورة تم تحصيل دفعات عليها.",
      };
    }

    if (inv.status === "posted" && inv.posted_journal_entry_id) {
      const { error: revErr } = await supabase.rpc(
        "erp_reverse_journal_entry",
        {
          p_company_id: companyId,
          p_original_entry_id: inv.posted_journal_entry_id,
          p_reversal_date: inv.invoice_date,
          p_target_fiscal_period_id: inv.fiscal_period_id,
          p_reversal_reason:
            reason.trim() || `Cancellation of ${inv.invoice_number}`,
          p_idempotency_key: `CANCEL-SINV-${inv.id}`,
        }
      );

      if (revErr) {
        return {
          success: false,
          message_en: `Failed to reverse GL entry: ${revErr.message}`,
          message_ar: `تعذر عكس قيد اليومية: ${revErr.message}`,
        };
      }
    }

    await supabase
      .from("sales_invoices")
      .update({
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", salesInvoiceId);

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Document ${inv.invoice_number} cancelled and reversed.`,
      message_ar: `تم إلغاء المستند (${inv.invoice_number}) وعكس أثره المالي بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Cancellation failed",
      message_ar: err instanceof Error ? err.message : "فشل الإلغاء",
    };
  }
}

// -----------------------------------------------------------------------------
// 3. PURCHASE INVOICES & DEBIT NOTES (DRAFT vs ATOMIC GL POSTING)
// -----------------------------------------------------------------------------
const createPurchaseDocSchema = z.object({
  company_id: z.string().uuid(),
  doc_kind: z
    .enum(["purchase_invoice", "debit_note"])
    .default("purchase_invoice"),
  branch_id: z.string().uuid().nullable().optional(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  supplier_id: z.string().uuid(),
  supplier_reference_number: z.string().trim().max(80).nullable().optional(),
  invoice_date: z.string().date(),
  due_date: z.string().date(),
  transaction_currency: z.string().trim().length(3),
  base_currency: z.string().trim().length(3),
  exchange_rate: z.string().trim(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotency_key: z.string().trim().max(150).nullable().optional(),
  initial_action: z
    .enum(["save_draft", "post_immediately"])
    .default("save_draft"),
  lines: z
    .array(
      z.object({
        description_en: z.string().trim().min(2),
        description_ar: z.string().trim().nullable().optional(),
        account_id: z.string().uuid(),
        tax_account_id: z.string().uuid().nullable().optional(),
        cost_center_id: z.string().uuid().nullable().optional(),
        project_id: z.string().uuid().nullable().optional(),
        quantity: z.string().trim(),
        unit_price_transaction: z.string().trim(),
        tax_rate: z.string().trim().default("0.0000"),
      })
    )
    .min(1),
});

export async function createPurchaseDocumentAction(
  rawInput: z.infer<typeof createPurchaseDocSchema>
): Promise<ActionResult<{ purchaseInvoiceId: string; invoiceNumber: string }>> {
  try {
    const parsed = createPurchaseDocSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join("; "),
        message_ar: "بيانات فاتورة المشتريات / الإشعار المدين غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "purchases.manage"
    );

    const totals = calculateCommercialInvoiceTotals(
      input.lines,
      input.exchange_rate
    );

    const prefix = input.doc_kind === "debit_note" ? "DBN-" : null;
    const { data: rpcNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "PINV",
      p_default_prefix: prefix,
    });

    const invoiceNumber =
      typeof rpcNum === "string"
        ? input.doc_kind === "debit_note" && !rpcNum.startsWith("DBN-")
          ? `DBN-${rpcNum}`
          : rpcNum
        : `${input.doc_kind === "debit_note" ? "DBN" : "PINV"}-${Date.now()}`;

    const { data: inv, error: invErr } = await supabase
      .from("purchase_invoices")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        supplier_id: input.supplier_id,
        invoice_number: invoiceNumber,
        supplier_reference_number: input.supplier_reference_number || null,
        idempotency_key: input.idempotency_key || null,
        invoice_date: input.invoice_date,
        due_date: input.due_date,
        transaction_currency: input.transaction_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        subtotal_transaction: totals.subtotal_transaction,
        tax_transaction: totals.tax_transaction,
        total_transaction: totals.total_transaction,
        subtotal_base: totals.subtotal_base,
        tax_base: totals.tax_base,
        total_base: totals.total_base,
        settled_transaction: "0.0000",
        status: "draft",
        notes:
          input.doc_kind === "debit_note"
            ? `[DEBIT_NOTE] ${input.notes || ""}`.trim()
            : input.notes || null,
        created_by: user.id,
      })
      .select("id, invoice_number")
      .single();

    if (invErr || !inv) {
      return {
        success: false,
        message_en: invErr?.message ?? "Failed to create purchase document",
        message_ar: `تعذر حفظ فاتورة المشتريات: ${invErr?.message ?? ""}`,
      };
    }

    const lineRows = totals.lines.map((l) => ({
      company_id: input.company_id,
      purchase_invoice_id: inv.id,
      line_number: l.line_number,
      description_en: l.description_en,
      description_ar: l.description_ar,
      expense_or_asset_account_id: l.account_id,
      tax_account_id: l.tax_account_id,
      cost_center_id: l.cost_center_id,
      project_id: l.project_id,
      quantity: l.quantity,
      unit_price_transaction: l.unit_price_transaction,
      tax_rate: l.tax_rate,
      line_subtotal_transaction: l.line_subtotal_transaction,
      line_tax_transaction: l.line_tax_transaction,
      line_total_transaction: l.line_total_transaction,
      line_subtotal_base: l.line_subtotal_base,
      line_tax_base: l.line_tax_base,
      line_total_base: l.line_total_base,
    }));

    const { error: linesErr } = await supabase
      .from("purchase_invoice_lines")
      .insert(lineRows);

    if (linesErr) {
      await supabase
        .from("purchase_invoices")
        .delete()
        .eq("company_id", input.company_id)
        .eq("id", inv.id);
      return {
        success: false,
        message_en: `Failed to insert purchase lines: ${linesErr.message}`,
        message_ar: `تعذر حفظ بنود الفاتورة: ${linesErr.message}`,
      };
    }

    if (input.initial_action === "post_immediately") {
      const postRes = await postPurchaseDocumentAction(
        input.company_id,
        inv.id
      );
      if (!postRes.success) {
        return {
          success: false,
          message_en: `Saved as Draft (${inv.invoice_number}), but GL posting failed: ${postRes.message_en}`,
          message_ar: `تم حفظ المسودة (${inv.invoice_number}) ولكن فشل الترحيل للأستاذ العام: ${postRes.message_ar}`,
          data: { purchaseInvoiceId: inv.id, invoiceNumber: inv.invoice_number },
        };
      }
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en:
        input.initial_action === "post_immediately"
          ? `${inv.invoice_number} created and posted to General Ledger.`
          : `Draft ${inv.invoice_number} saved.`,
      message_ar:
        input.initial_action === "post_immediately"
          ? `تم إصدار وترحيل (${inv.invoice_number}) إلى الأستاذ العام بنجاح.`
          : `تم حفظ مسودة الفاتورة (${inv.invoice_number}) بنجاح.`,
      data: { purchaseInvoiceId: inv.id, invoiceNumber: inv.invoice_number },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Operation failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}

export async function postPurchaseDocumentAction(
  companyId: string,
  purchaseInvoiceId: string
): Promise<ActionResult<{ journalEntryId: string }>> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "purchases.manage"
    );

    const { data: inv, error: invErr } = await supabase
      .from("purchase_invoices")
      .select("*, supplier:suppliers(id, payable_account_id, name_en, name_ar)")
      .eq("company_id", companyId)
      .eq("id", purchaseInvoiceId)
      .single();

    if (invErr || !inv) {
      return {
        success: false,
        message_en: "Purchase invoice not found.",
        message_ar: "فاتورة المشتريات غير موجودة.",
      };
    }

    if (inv.status === "posted" && inv.posted_journal_entry_id) {
      return {
        success: true,
        message_en: `Purchase document ${inv.invoice_number} is already posted.`,
        message_ar: `الفاتورة (${inv.invoice_number}) مرحّلة مسبقاً.`,
        data: { journalEntryId: inv.posted_journal_entry_id },
      };
    }

    const { data: lineRows } = await supabase
      .from("purchase_invoice_lines")
      .select("*")
      .eq("company_id", companyId)
      .eq("purchase_invoice_id", inv.id)
      .order("line_number", { ascending: true });

    const supplierObj = inv.supplier as unknown as {
      id: string;
      payable_account_id: string;
      name_en: string;
      name_ar: string;
    };

    const docKind =
      String(inv.invoice_number).startsWith("DBN-") ||
      String(inv.notes ?? "").startsWith("[DEBIT_NOTE]")
        ? "debit_note"
        : "purchase_invoice";

    const totals = calculateCommercialInvoiceTotals(
      (lineRows ?? []).map((l) => ({
        description_en: String(l.description_en),
        description_ar: l.description_ar ? String(l.description_ar) : null,
        account_id: String(l.expense_or_asset_account_id),
        tax_account_id: l.tax_account_id ? String(l.tax_account_id) : null,
        cost_center_id: l.cost_center_id ? String(l.cost_center_id) : null,
        project_id: l.project_id ? String(l.project_id) : null,
        quantity: String(l.quantity),
        unit_price_transaction: String(l.unit_price_transaction),
        tax_rate: String(l.tax_rate),
      })),
      String(inv.exchange_rate)
    );

    const glLines = buildPurchaseDocumentGlLines({
      docKind,
      supplierId: supplierObj.id,
      payableAccountId: supplierObj.payable_account_id,
      invoiceNumber: String(inv.invoice_number),
      transactionCurrency: String(inv.transaction_currency),
      exchangeRate: String(inv.exchange_rate),
      totals,
    });

    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: companyId,
      p_fiscal_year_id: inv.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });

    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-AP-${Date.now()}`;

    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: companyId,
        branch_id: inv.branch_id,
        fiscal_year_id: inv.fiscal_year_id,
        fiscal_period_id: inv.fiscal_period_id,
        entry_number: entryNumber,
        idempotency_key: `POST-PINV-${inv.id}`,
        entry_date: inv.invoice_date,
        posting_date: inv.invoice_date,
        source_module: "accounts_payable",
        source_document_id: inv.id,
        reference_number: inv.invoice_number,
        description_en: `${docKind === "debit_note" ? "Purchase Debit Note" : "Purchase Invoice"} ${inv.invoice_number} - ${supplierObj.name_en}`,
        description_ar: `${docKind === "debit_note" ? "إشعار مدين مشتريات" : "فاتورة مشتريات"} ${inv.invoice_number} - ${supplierObj.name_ar}`,
        transaction_currency: inv.transaction_currency,
        base_currency: inv.base_currency,
        exchange_rate: inv.exchange_rate,
        total_transaction_debit: totals.total_transaction,
        total_transaction_credit: totals.total_transaction,
        total_base_debit: totals.total_base,
        total_base_credit: totals.total_base,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create GL journal header",
        message_ar: `تعذر إنشاء قيد اليومية: ${jeErr?.message ?? ""}`,
      };
    }

    const { error: jelErr } = await supabase.from("journal_entry_lines").insert(
      glLines.map((gl) => ({
        ...gl,
        company_id: companyId,
        journal_entry_id: jeHeader.id,
        reporting_debit: gl.base_debit,
        reporting_credit: gl.base_credit,
      }))
    );

    if (jelErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", companyId)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `GL line creation failed: ${jelErr.message}`,
        message_ar: `فشل إنشاء سطور قيد اليومية: ${jelErr.message}`,
      };
    }

    const { error: postJeErr } = await supabase
      .from("journal_entries")
      .update({
        status: "posted",
        approved_by: user.id,
        posted_by: user.id,
        posted_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", jeHeader.id);

    if (postJeErr) {
      await supabase
        .from("journal_entries")
        .delete()
        .eq("company_id", companyId)
        .eq("id", jeHeader.id);
      return {
        success: false,
        message_en: `GL posting rejected: ${postJeErr.message}`,
        message_ar: `رفض ترحيل القيد: ${postJeErr.message}`,
      };
    }

    await supabase
      .from("purchase_invoices")
      .update({
        status: "posted",
        posted_journal_entry_id: jeHeader.id,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", inv.id);

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Posted ${inv.invoice_number} and generated GL entry ${entryNumber}.`,
      message_ar: `تم ترحيل (${inv.invoice_number}) وتوليد القيد المحاسبي (${entryNumber}) بنجاح.`,
      data: { journalEntryId: jeHeader.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Posting failed",
      message_ar: err instanceof Error ? err.message : "فشل الترحيل",
    };
  }
}

// -----------------------------------------------------------------------------
// 4. TREASURY: BANK/CASH ACCOUNTS, RECEIPTS, PAYMENTS, INTERNAL TRANSFERS & RECONCILIATION
// -----------------------------------------------------------------------------
const createBankAccountSchema = z.object({
  company_id: z.string().uuid(),
  branch_id: z.string().uuid().nullable().optional(),
  code: z.string().trim().min(1).max(30),
  account_name_en: z.string().trim().min(2).max(150),
  account_name_ar: z.string().trim().min(2).max(150),
  bank_name_en: z.string().trim().min(2).max(150),
  bank_name_ar: z.string().trim().max(150).nullable().optional(),
  account_number: z.string().trim().max(80).nullable().optional(),
  iban: z.string().trim().max(60).nullable().optional(),
  currency_code: z.string().trim().length(3),
  gl_account_id: z.string().uuid(),
});

export async function createBankAccountAction(
  rawInput: z.infer<typeof createBankAccountSchema>
): Promise<ActionResult> {
  try {
    const parsed = createBankAccountSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات الحساب البنكي / النقدي غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "treasury.manage"
    );

    const { data: created, error } = await supabase
      .from("bank_accounts")
      .insert({
        company_id: input.company_id,
        branch_id: input.branch_id || null,
        code: input.code.toUpperCase(),
        account_name_en: input.account_name_en,
        account_name_ar: input.account_name_ar,
        bank_name_en: input.bank_name_en,
        bank_name_ar: input.bank_name_ar || input.bank_name_en,
        account_number: input.account_number || null,
        iban: input.iban || null,
        currency_code: input.currency_code.toUpperCase(),
        gl_account_id: input.gl_account_id,
        is_active: true,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        message_en: error?.message ?? "Failed to create bank/cash account",
        message_ar: `تعذر إضافة الحساب البنكي/النقدي: ${error?.message ?? ""}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: input.company_id,
      actor_user_id: user.id,
      table_name: "bank_accounts",
      record_id: created.id,
      action: "INSERT",
      new_data: { code: input.code, account_name_en: input.account_name_en },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Bank/Cash account ${input.code} created.`,
      message_ar: `تمت إضافة الحساب البنكي/النقدي (${input.account_name_ar}) بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create bank account",
      message_ar: err instanceof Error ? err.message : "فشل إضافة الحساب",
    };
  }
}

const createReceiptSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  customer_id: z.string().uuid(),
  bank_account_id: z.string().uuid(),
  sales_invoice_id: z.string().uuid().nullable().optional(),
  receipt_date: z.string().date(),
  payment_method: z
    .enum(["bank_transfer", "check", "cash", "card", "online"])
    .default("bank_transfer"),
  reference_number: z.string().trim().max(80).nullable().optional(),
  transaction_currency: z.string().trim().length(3),
  base_currency: z.string().trim().length(3),
  exchange_rate: z.string().trim().default("1.00000000"),
  amount_transaction: z.string().trim(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function createCustomerReceiptAction(
  rawInput: z.infer<typeof createReceiptSchema>
): Promise<ActionResult> {
  try {
    const parsed = createReceiptSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات سند القبض غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "treasury.manage"
    );

    const amountBase = convertTransactionToBaseAmount(
      input.amount_transaction,
      input.exchange_rate
    );

    const [custRes, bankRes] = await Promise.all([
      supabase
        .from("customers")
        .select("id, name_en, name_ar, receivable_account_id")
        .eq("company_id", input.company_id)
        .eq("id", input.customer_id)
        .single(),
      supabase
        .from("bank_accounts")
        .select("id, gl_account_id, account_name_en, account_name_ar")
        .eq("company_id", input.company_id)
        .eq("id", input.bank_account_id)
        .single(),
    ]);

    if (!custRes.data || !bankRes.data) {
      return {
        success: false,
        message_en: "Customer or Bank/Cash account not found.",
        message_ar: "العميل أو الحساب البنكي غير موجود.",
      };
    }

    // If settling a specific invoice, verify settlement progression first
    let nextInvSettlement: {
      newSettledTransaction: string;
      nextStatus: "partially_settled" | "settled";
    } | null = null;

    if (input.sales_invoice_id) {
      const { data: invRow } = await supabase
        .from("sales_invoices")
        .select("id, total_transaction, settled_transaction, status")
        .eq("company_id", input.company_id)
        .eq("id", input.sales_invoice_id)
        .single();

      if (!invRow) {
        return {
          success: false,
          message_en: "Target sales invoice not found.",
          message_ar: "الفاتورة المراد تسويتها غير موجودة.",
        };
      }

      const evalSettle = evaluateInvoiceSettlement({
        totalTransaction: String(invRow.total_transaction),
        currentSettledTransaction: String(invRow.settled_transaction),
        paymentAmountTransaction: input.amount_transaction,
      });

      nextInvSettlement = {
        newSettledTransaction: evalSettle.newSettledTransaction,
        nextStatus: evalSettle.nextStatus,
      };
    }

    const { data: rcvNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "RCV",
      p_default_prefix: null,
    });
    const receiptNumber =
      typeof rcvNum === "string" ? rcvNum : `RCV-${Date.now()}`;

    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });
    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-RCV-${Date.now()}`;

    // 1. Create and post GL Journal Entry (Debit Bank/Cash, Credit Customer AR)
    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: input.company_id,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        entry_number: entryNumber,
        idempotency_key: `RCV-JE-${receiptNumber}`,
        entry_date: input.receipt_date,
        posting_date: input.receipt_date,
        source_module: "cash_bank",
        reference_number: receiptNumber,
        description_en: `Customer Receipt ${receiptNumber} from ${custRes.data.name_en}`,
        description_ar: `سند قبض رقم ${receiptNumber} من العميل ${custRes.data.name_ar}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        total_transaction_debit: input.amount_transaction,
        total_transaction_credit: input.amount_transaction,
        total_base_debit: amountBase,
        total_base_credit: amountBase,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create receipt GL entry",
        message_ar: `تعذر إنشاء قيد سند القبض: ${jeErr?.message ?? ""}`,
      };
    }

    await supabase.from("journal_entry_lines").insert([
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 1,
        account_id: bankRes.data.gl_account_id,
        customer_id: input.customer_id,
        description: `Receipt ${receiptNumber} into ${bankRes.data.account_name_en}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        transaction_debit: input.amount_transaction,
        transaction_credit: "0.0000",
        base_debit: amountBase,
        base_credit: "0.0000",
        reporting_debit: amountBase,
        reporting_credit: "0.0000",
      },
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 2,
        account_id: custRes.data.receivable_account_id,
        customer_id: input.customer_id,
        description: `AR Settlement ${receiptNumber} - ${custRes.data.name_en}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        transaction_debit: "0.0000",
        transaction_credit: input.amount_transaction,
        base_debit: "0.0000",
        base_credit: amountBase,
        reporting_debit: "0.0000",
        reporting_credit: amountBase,
      },
    ]);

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
        message_en: `Receipt GL posting failed: ${postErr.message}`,
        message_ar: `رفض ترحيل قيد سند القبض: ${postErr.message}`,
      };
    }

    // 2. Insert Receipt Record
    await supabase.from("receipts").insert({
      company_id: input.company_id,
      fiscal_year_id: input.fiscal_year_id,
      fiscal_period_id: input.fiscal_period_id,
      customer_id: input.customer_id,
      bank_account_id: input.bank_account_id,
      sales_invoice_id: input.sales_invoice_id || null,
      receipt_number: receiptNumber,
      receipt_date: input.receipt_date,
      payment_method: input.payment_method,
      reference_number: input.reference_number || null,
      transaction_currency: input.transaction_currency.toUpperCase(),
      base_currency: input.base_currency.toUpperCase(),
      exchange_rate: input.exchange_rate,
      amount_transaction: input.amount_transaction,
      amount_base: amountBase,
      status: "posted",
      posted_journal_entry_id: jeHeader.id,
      notes: input.notes || null,
      created_by: user.id,
    });

    // 3. Update Invoice Settlement if linked
    if (input.sales_invoice_id && nextInvSettlement) {
      await supabase
        .from("sales_invoices")
        .update({
          settled_transaction: nextInvSettlement.newSettledTransaction,
          status: nextInvSettlement.nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("company_id", input.company_id)
        .eq("id", input.sales_invoice_id);
    }

    // 4. Record Bank Transaction Line
    await supabase.from("bank_transactions").insert({
      company_id: input.company_id,
      bank_account_id: input.bank_account_id,
      transaction_date: input.receipt_date,
      value_date: input.receipt_date,
      reference_number: receiptNumber,
      description: `Customer Receipt ${receiptNumber} - ${custRes.data.name_en}`,
      transaction_currency: input.transaction_currency.toUpperCase(),
      exchange_rate: input.exchange_rate,
      debit_amount_transaction: input.amount_transaction,
      credit_amount_transaction: "0.0000",
      debit_amount_base: amountBase,
      credit_amount_base: "0.0000",
      is_reconciled: true,
      reconciled_journal_entry_id: jeHeader.id,
      reconciled_at: new Date().toISOString(),
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Receipt ${receiptNumber} posted and settled against AR & Bank.`,
      message_ar: `تم إصدار وترحيل سند القبض (${receiptNumber}) وتحديث رصيد العميل والبنك بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Receipt failed",
      message_ar: err instanceof Error ? err.message : "فشل إصدار سند القبض",
    };
  }
}

const createPaymentSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  supplier_id: z.string().uuid(),
  bank_account_id: z.string().uuid(),
  purchase_invoice_id: z.string().uuid().nullable().optional(),
  payment_date: z.string().date(),
  payment_method: z
    .enum(["bank_transfer", "check", "cash", "card", "online"])
    .default("bank_transfer"),
  reference_number: z.string().trim().max(80).nullable().optional(),
  transaction_currency: z.string().trim().length(3),
  base_currency: z.string().trim().length(3),
  exchange_rate: z.string().trim().default("1.00000000"),
  amount_transaction: z.string().trim(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function createSupplierPaymentAction(
  rawInput: z.infer<typeof createPaymentSchema>
): Promise<ActionResult> {
  try {
    const parsed = createPaymentSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات سند الصرف غير مكتملة.",
      };
    }

    const input = parsed.data;
    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "treasury.manage"
    );

    const amountBase = convertTransactionToBaseAmount(
      input.amount_transaction,
      input.exchange_rate
    );

    const [suppRes, bankRes] = await Promise.all([
      supabase
        .from("suppliers")
        .select("id, name_en, name_ar, payable_account_id")
        .eq("company_id", input.company_id)
        .eq("id", input.supplier_id)
        .single(),
      supabase
        .from("bank_accounts")
        .select("id, gl_account_id, account_name_en, account_name_ar")
        .eq("company_id", input.company_id)
        .eq("id", input.bank_account_id)
        .single(),
    ]);

    if (!suppRes.data || !bankRes.data) {
      return {
        success: false,
        message_en: "Supplier or Bank/Cash account not found.",
        message_ar: "المورد أو الحساب البنكي غير موجود.",
      };
    }

    let nextBillSettlement: {
      newSettledTransaction: string;
      nextStatus: "partially_settled" | "settled";
    } | null = null;

    if (input.purchase_invoice_id) {
      const { data: billRow } = await supabase
        .from("purchase_invoices")
        .select("id, total_transaction, settled_transaction, status")
        .eq("company_id", input.company_id)
        .eq("id", input.purchase_invoice_id)
        .single();

      if (!billRow) {
        return {
          success: false,
          message_en: "Target purchase invoice not found.",
          message_ar: "فاتورة المشتريات المراد سدادها غير موجودة.",
        };
      }

      const evalSettle = evaluateInvoiceSettlement({
        totalTransaction: String(billRow.total_transaction),
        currentSettledTransaction: String(billRow.settled_transaction),
        paymentAmountTransaction: input.amount_transaction,
      });

      nextBillSettlement = {
        newSettledTransaction: evalSettle.newSettledTransaction,
        nextStatus: evalSettle.nextStatus,
      };
    }

    const { data: payNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "PAY",
      p_default_prefix: null,
    });
    const paymentNumber =
      typeof payNum === "string" ? payNum : `PAY-${Date.now()}`;

    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });
    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-PAY-${Date.now()}`;

    // 1. Create and post GL Journal Entry (Debit Supplier AP, Credit Bank/Cash)
    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: input.company_id,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        entry_number: entryNumber,
        idempotency_key: `PAY-JE-${paymentNumber}`,
        entry_date: input.payment_date,
        posting_date: input.payment_date,
        source_module: "cash_bank",
        reference_number: paymentNumber,
        description_en: `Supplier Payment ${paymentNumber} to ${suppRes.data.name_en}`,
        description_ar: `سند صرف رقم ${paymentNumber} للمورد ${suppRes.data.name_ar}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        total_transaction_debit: input.amount_transaction,
        total_transaction_credit: input.amount_transaction,
        total_base_debit: amountBase,
        total_base_credit: amountBase,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create payment GL entry",
        message_ar: `تعذر إنشاء قيد سند الصرف: ${jeErr?.message ?? ""}`,
      };
    }

    await supabase.from("journal_entry_lines").insert([
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 1,
        account_id: suppRes.data.payable_account_id,
        supplier_id: input.supplier_id,
        description: `AP Settlement ${paymentNumber} - ${suppRes.data.name_en}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        transaction_debit: input.amount_transaction,
        transaction_credit: "0.0000",
        base_debit: amountBase,
        base_credit: "0.0000",
        reporting_debit: amountBase,
        reporting_credit: "0.0000",
      },
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 2,
        account_id: bankRes.data.gl_account_id,
        supplier_id: input.supplier_id,
        description: `Disbursement ${paymentNumber} from ${bankRes.data.account_name_en}`,
        transaction_currency: input.transaction_currency.toUpperCase(),
        exchange_rate: input.exchange_rate,
        transaction_debit: "0.0000",
        transaction_credit: input.amount_transaction,
        base_debit: "0.0000",
        base_credit: amountBase,
        reporting_debit: "0.0000",
        reporting_credit: amountBase,
      },
    ]);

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
        message_en: `Payment GL posting failed: ${postErr.message}`,
        message_ar: `رفض ترحيل قيد سند الصرف: ${postErr.message}`,
      };
    }

    await supabase.from("payments").insert({
      company_id: input.company_id,
      fiscal_year_id: input.fiscal_year_id,
      fiscal_period_id: input.fiscal_period_id,
      supplier_id: input.supplier_id,
      bank_account_id: input.bank_account_id,
      purchase_invoice_id: input.purchase_invoice_id || null,
      payment_number: paymentNumber,
      payment_date: input.payment_date,
      payment_method: input.payment_method,
      reference_number: input.reference_number || null,
      transaction_currency: input.transaction_currency.toUpperCase(),
      base_currency: input.base_currency.toUpperCase(),
      exchange_rate: input.exchange_rate,
      amount_transaction: input.amount_transaction,
      amount_base: amountBase,
      status: "posted",
      posted_journal_entry_id: jeHeader.id,
      notes: input.notes || null,
      created_by: user.id,
    });

    if (input.purchase_invoice_id && nextBillSettlement) {
      await supabase
        .from("purchase_invoices")
        .update({
          settled_transaction: nextBillSettlement.newSettledTransaction,
          status: nextBillSettlement.nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("company_id", input.company_id)
        .eq("id", input.purchase_invoice_id);
    }

    await supabase.from("bank_transactions").insert({
      company_id: input.company_id,
      bank_account_id: input.bank_account_id,
      transaction_date: input.payment_date,
      value_date: input.payment_date,
      reference_number: paymentNumber,
      description: `Supplier Payment ${paymentNumber} - ${suppRes.data.name_en}`,
      transaction_currency: input.transaction_currency.toUpperCase(),
      exchange_rate: input.exchange_rate,
      debit_amount_transaction: "0.0000",
      credit_amount_transaction: input.amount_transaction,
      debit_amount_base: "0.0000",
      credit_amount_base: amountBase,
      is_reconciled: true,
      reconciled_journal_entry_id: jeHeader.id,
      reconciled_at: new Date().toISOString(),
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Payment ${paymentNumber} posted and settled against AP & Bank.`,
      message_ar: `تم إصدار وترحيل سند الصرف (${paymentNumber}) وتحديث رصيد المورد والبنك بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Payment failed",
      message_ar: err instanceof Error ? err.message : "فشل إصدار سند الصرف",
    };
  }
}

// -----------------------------------------------------------------------------
// 5. INTERNAL CASH / BANK TRANSFER
// -----------------------------------------------------------------------------
const internalTransferSchema = z.object({
  company_id: z.string().uuid(),
  fiscal_year_id: z.string().uuid(),
  fiscal_period_id: z.string().uuid(),
  from_bank_account_id: z.string().uuid(),
  to_bank_account_id: z.string().uuid(),
  transfer_date: z.string().date(),
  amount_base: z.string().trim(),
  reference_number: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().min(3),
});

export async function createInternalTreasuryTransferAction(
  rawInput: z.infer<typeof internalTransferSchema>
): Promise<ActionResult> {
  try {
    const parsed = internalTransferSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid internal transfer parameters.",
        message_ar: "بيانات التحويل الداخلي غير صحيحة.",
      };
    }

    const input = parsed.data;
    if (input.from_bank_account_id === input.to_bank_account_id) {
      return {
        success: false,
        message_en: "Source and destination bank/cash accounts must differ.",
        message_ar: "يجب أن يختلف حساب المصدر عن حساب الوجهة.",
      };
    }

    const { supabase, user } = await requireCompanyPermission(
      input.company_id,
      "treasury.manage"
    );

    const [fromBankRes, toBankRes, compRes] = await Promise.all([
      supabase
        .from("bank_accounts")
        .select("*")
        .eq("company_id", input.company_id)
        .eq("id", input.from_bank_account_id)
        .single(),
      supabase
        .from("bank_accounts")
        .select("*")
        .eq("company_id", input.company_id)
        .eq("id", input.to_bank_account_id)
        .single(),
      supabase
        .from("companies")
        .select("base_currency")
        .eq("id", input.company_id)
        .single(),
    ]);

    if (!fromBankRes.data || !toBankRes.data || !compRes.data) {
      return {
        success: false,
        message_en: "Source or destination account not found.",
        message_ar: "حساب المصدر أو الوجهة غير موجود.",
      };
    }

    const baseCurr = String(compRes.data.base_currency);
    const { data: jeNum } = await supabase.rpc("erp_next_document_number", {
      p_company_id: input.company_id,
      p_fiscal_year_id: input.fiscal_year_id,
      p_document_type: "JE",
      p_default_prefix: null,
    });
    const entryNumber =
      typeof jeNum === "string" ? jeNum : `JE-TRF-${Date.now()}`;

    const { data: jeHeader, error: jeErr } = await supabase
      .from("journal_entries")
      .insert({
        company_id: input.company_id,
        fiscal_year_id: input.fiscal_year_id,
        fiscal_period_id: input.fiscal_period_id,
        entry_number: entryNumber,
        entry_date: input.transfer_date,
        posting_date: input.transfer_date,
        source_module: "cash_bank",
        reference_number: input.reference_number || entryNumber,
        description_en: `Internal Transfer: ${fromBankRes.data.account_name_en} -> ${toBankRes.data.account_name_en} (${input.description})`,
        description_ar: `تحويل داخلي: ${fromBankRes.data.account_name_ar} ← ${toBankRes.data.account_name_ar} (${input.description})`,
        transaction_currency: baseCurr,
        base_currency: baseCurr,
        exchange_rate: "1.00000000",
        total_transaction_debit: input.amount_base,
        total_transaction_credit: input.amount_base,
        total_base_debit: input.amount_base,
        total_base_credit: input.amount_base,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (jeErr || !jeHeader) {
      return {
        success: false,
        message_en: jeErr?.message ?? "Failed to create transfer GL entry",
        message_ar: `تعذر إنشاء قيد التحويل: ${jeErr?.message ?? ""}`,
      };
    }

    await supabase.from("journal_entry_lines").insert([
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 1,
        account_id: toBankRes.data.gl_account_id,
        description: `Transfer In from ${fromBankRes.data.code}`,
        transaction_currency: baseCurr,
        exchange_rate: "1.00000000",
        transaction_debit: input.amount_base,
        transaction_credit: "0.0000",
        base_debit: input.amount_base,
        base_credit: "0.0000",
        reporting_debit: input.amount_base,
        reporting_credit: "0.0000",
      },
      {
        company_id: input.company_id,
        journal_entry_id: jeHeader.id,
        line_number: 2,
        account_id: fromBankRes.data.gl_account_id,
        description: `Transfer Out to ${toBankRes.data.code}`,
        transaction_currency: baseCurr,
        exchange_rate: "1.00000000",
        transaction_debit: "0.0000",
        transaction_credit: input.amount_base,
        base_debit: "0.0000",
        base_credit: input.amount_base,
        reporting_debit: "0.0000",
        reporting_credit: input.amount_base,
      },
    ]);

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
        message_en: postErr.message,
        message_ar: `فشل ترحيل التحويل الداخلي: ${postErr.message}`,
      };
    }

    await supabase.from("bank_transactions").insert([
      {
        company_id: input.company_id,
        bank_account_id: input.from_bank_account_id,
        transaction_date: input.transfer_date,
        value_date: input.transfer_date,
        reference_number: entryNumber,
        description: `Internal Transfer Out -> ${toBankRes.data.code}`,
        transaction_currency: baseCurr,
        exchange_rate: "1.00000000",
        debit_amount_transaction: "0.0000",
        credit_amount_transaction: input.amount_base,
        debit_amount_base: "0.0000",
        credit_amount_base: input.amount_base,
        is_reconciled: true,
        reconciled_journal_entry_id: jeHeader.id,
        reconciled_at: new Date().toISOString(),
      },
      {
        company_id: input.company_id,
        bank_account_id: input.to_bank_account_id,
        transaction_date: input.transfer_date,
        value_date: input.transfer_date,
        reference_number: entryNumber,
        description: `Internal Transfer In <- ${fromBankRes.data.code}`,
        transaction_currency: baseCurr,
        exchange_rate: "1.00000000",
        debit_amount_transaction: input.amount_base,
        credit_amount_transaction: "0.0000",
        debit_amount_base: input.amount_base,
        credit_amount_base: "0.0000",
        is_reconciled: true,
        reconciled_journal_entry_id: jeHeader.id,
        reconciled_at: new Date().toISOString(),
      },
    ]);

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Internal transfer (${entryNumber}) posted successfully.`,
      message_ar: `تم تنفيذ وترحيل التحويل الداخلي (${entryNumber}) بنجاح.`,
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Transfer failed",
      message_ar: err instanceof Error ? err.message : "فشل التحويل الداخلي",
    };
  }
}

// -----------------------------------------------------------------------------
// 6. BANK STATEMENT TRANSACTION & RECONCILIATION ACTIONS
// -----------------------------------------------------------------------------
const createBankTxSchema = z.object({
  company_id: z.string().uuid(),
  bank_account_id: z.string().uuid(),
  transaction_date: z.string().date(),
  reference_number: z.string().trim().max(80).nullable().optional(),
  description: z.string().trim().min(2),
  direction: z.enum(["deposit", "withdrawal"]),
  amount_base: z.string().trim(),
  currency_code: z.string().trim().length(3),
});

export async function createBankStatementLineAction(
  rawInput: z.infer<typeof createBankTxSchema>
): Promise<ActionResult> {
  try {
    const parsed = createBankTxSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid bank statement line.",
        message_ar: "بيانات سطر كشف البنك غير صالحة.",
      };
    }

    const input = parsed.data;
    const { supabase } = await requireCompanyPermission(
      input.company_id,
      "treasury.manage"
    );

    const isDeposit = input.direction === "deposit";
    const { error } = await supabase.from("bank_transactions").insert({
      company_id: input.company_id,
      bank_account_id: input.bank_account_id,
      transaction_date: input.transaction_date,
      value_date: input.transaction_date,
      reference_number: input.reference_number || null,
      description: input.description,
      transaction_currency: input.currency_code.toUpperCase(),
      exchange_rate: "1.00000000",
      debit_amount_transaction: isDeposit ? input.amount_base : "0.0000",
      credit_amount_transaction: isDeposit ? "0.0000" : input.amount_base,
      debit_amount_base: isDeposit ? input.amount_base : "0.0000",
      credit_amount_base: isDeposit ? "0.0000" : input.amount_base,
      is_reconciled: false,
    });

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تسجيل سطر كشف الحساب: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Bank statement line recorded.",
      message_ar: "تم تسجيل حركة كشف البنك بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed",
      message_ar: err instanceof Error ? err.message : "فشلت العملية",
    };
  }
}

export async function reconcileBankTransactionAction(
  companyId: string,
  bankTransactionId: string,
  journalEntryId: string | null
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireCompanyPermission(
      companyId,
      "treasury.manage"
    );

    const { error } = await supabase
      .from("bank_transactions")
      .update({
        is_reconciled: true,
        reconciled_journal_entry_id: journalEntryId,
        reconciled_at: new Date().toISOString(),
      })
      .eq("company_id", companyId)
      .eq("id", bankTransactionId);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تسوية حركة البنك: ${error.message}`,
      };
    }

    await supabase.from("audit_logs").insert({
      company_id: companyId,
      actor_user_id: user.id,
      table_name: "bank_transactions",
      record_id: bankTransactionId,
      action: "APPROVE",
      new_data: {
        is_reconciled: true,
        reconciled_journal_entry_id: journalEntryId,
      },
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Bank statement transaction reconciled.",
      message_ar: "تمت تسوية ومطابقة حركة البنك بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Reconciliation failed",
      message_ar: err instanceof Error ? err.message : "فشلت التسوية",
    };
  }
}
