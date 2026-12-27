"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Coins,
  FileText,
  Layers,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { formatDisplayAmount } from "@/lib/accounting/decimal";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  getIfmsActivityByCode,
  parseLineIfmsDimensions,
} from "@/lib/accounting/ifms-cost-dimensions";
import { formatBilingualAccountName } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface JournalEntryDetailLine {
  id: string;
  line_number: number;
  account_code: string;
  account_name_ar: string;
  account_name_en: string;
  description: string | null;
  cost_center_label?: string | null;
  project_label?: string | null;
  transaction_currency: string;
  transaction_debit: string;
  transaction_credit: string;
  base_debit: string;
  base_credit: string;
}

export interface JournalEntryDetailModel {
  id: string;
  entry_number: string;
  entry_date: string;
  posting_date: string;
  status: string;
  source_module: string;
  reference_number: string | null;
  description_ar: string | null;
  description_en: string;
  transaction_currency: string;
  base_currency: string;
  exchange_rate: string;
  total_base_debit: string;
  total_base_credit: string;
  reversal_reason?: string | null;
  fiscal_period_label?: string | null;
  branch_label?: string | null;
  posted_at?: string | null;
  lines: JournalEntryDetailLine[];
}

interface JournalEntryDetailDialogProps {
  entry: JournalEntryDetailModel | null;
  companyName?: string;
  companyCode?: string;
  onClose: () => void;
  showRegisterLink?: boolean;
  isSubmitting?: boolean;
  canSubmit?: boolean;
  canPost?: boolean;
  canReverse?: boolean;
  onSubmitForApproval?: (entryId: string) => void;
  onApproveAndPost?: (entryId: string) => void;
  onRequestReverse?: (entryId: string) => void;
}

export function getJournalStatusMeta(status: string, isAr: boolean): {
  label: string;
  variant: "success" | "warning" | "destructive" | "secondary";
} {
  switch (status) {
    case "posted":
      return { label: isAr ? "مرحّل (Posted)" : "Posted", variant: "success" };
    case "pending_approval":
      return {
        label: isAr ? "بانتظار الاعتماد" : "Pending Approval",
        variant: "warning",
      };
    case "reversed":
      return {
        label: isAr ? "معكوس (Reversed)" : "Reversed",
        variant: "destructive",
      };
    case "void":
      return { label: isAr ? "ملغي (Void)" : "Void", variant: "destructive" };
    default:
      return { label: isAr ? "مسودة (Draft)" : "Draft", variant: "secondary" };
  }
}

function getSourceModuleLabel(source: string, isAr: boolean): string {
  switch (source) {
    case "manual_gl":
      return isAr ? "قيد يومية يدوي" : "Manual GL";
    case "sales":
      return isAr ? "المبيعات والعملاء" : "Sales & AR";
    case "purchases":
      return isAr ? "المشتريات والموردون" : "Purchases & AP";
    case "treasury":
      return isAr ? "الخزينة والبنوك" : "Cash & Treasury";
    case "fixed_assets":
      return isAr ? "الأصول الثابتة (IAS 16)" : "Fixed Assets";
    case "intangible_assets":
      return isAr ? "الأصول غير الملموسة (IAS 38)" : "Intangible Assets";
    case "cost_allocation":
      return isAr ? "توزيع التكاليف" : "Cost Allocation";
    case "reversal":
      return isAr ? "قيد عكسي" : "Reversal Entry";
    default:
      return source;
  }
}

export function JournalEntryDetailDialog({
  entry,
  companyName,
  companyCode,
  onClose,
  showRegisterLink = false,
  isSubmitting = false,
  canSubmit = false,
  canPost = false,
  canReverse = false,
  onSubmitForApproval,
  onApproveAndPost,
  onRequestReverse,
}: JournalEntryDetailDialogProps) {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  React.useEffect(() => {
    if (!entry) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  const statusMeta = getJournalStatusMeta(entry.status, isAr);
  const isForeignCurrency =
    entry.transaction_currency &&
    entry.base_currency &&
    entry.transaction_currency !== entry.base_currency;
  const isBalanced = entry.total_base_debit === entry.total_base_credit;

  function handlePrintVoucherPdf() {
    if (!entry) return;
    exportBrandedPdfDocument({
      title: isAr
        ? `سند قيد يومية رقم ${entry.entry_number}`
        : `Journal Voucher #${entry.entry_number}`,
      subtitle: `${isAr ? "تاريخ الترحيل:" : "Posting Date:"} ${entry.posting_date} | ${isAr ? "الحالة:" : "Status:"} ${statusMeta.label}${entry.reference_number ? ` | Ref: ${entry.reference_number}` : ""}`,
      companyName:
        companyName ??
        (isAr ? "برو بريمكيزر جلوبل" : "Pro Pyramakerz Global"),
      companyCode,
      currency: entry.base_currency,
      locale,
      summaryCards: [
        {
          label: isAr ? "رقم القيد" : "Entry #",
          value: entry.entry_number,
        },
        {
          label: isAr ? "تاريخ القيد / الترحيل" : "Entry / Posting Date",
          value: `${entry.entry_date} / ${entry.posting_date}`,
        },
        {
          label: isAr ? `إجمالي المدين (${entry.base_currency})` : `Total Debit (${entry.base_currency})`,
          value: formatDisplayAmount(entry.total_base_debit, 2),
        },
        {
          label: isAr ? `إجمالي الدائن (${entry.base_currency})` : `Total Credit (${entry.base_currency})`,
          value: formatDisplayAmount(entry.total_base_credit, 2),
        },
      ],
      tables: [
        {
          sectionTitle: isAr
            ? `البيان: ${entry.description_ar || entry.description_en}`
            : `Narration: ${entry.description_en || entry.description_ar || ""}`,
          columns: [
            { key: "line", header: "#", mono: true },
            { key: "code", header: isAr ? "رقم الحساب" : "Code", mono: true },
            {
              key: "account",
              header: isAr
                ? "اسم الحساب (عربي / إنجليزي)"
                : "Account Name (AR / EN)",
            },
            { key: "desc", header: isAr ? "البيان التحليلي" : "Line Note" },
            {
              key: "debit",
              header: isAr
                ? `مدين (${entry.base_currency})`
                : `Debit (${entry.base_currency})`,
              align: "end",
              mono: true,
            },
            {
              key: "credit",
              header: isAr
                ? `دائن (${entry.base_currency})`
                : `Credit (${entry.base_currency})`,
              align: "end",
              mono: true,
            },
          ],
          rows: entry.lines.map((l) => ({
            line: String(l.line_number),
            code: l.account_code,
            account: formatBilingualAccountName(
              { name_ar: l.account_name_ar, name_en: l.account_name_en },
              locale
            ),
            desc: [l.description, l.cost_center_label, l.project_label]
              .filter(Boolean)
              .join(" • ") || "—",
            debit: formatDisplayAmount(l.base_debit, 2),
            credit: formatDisplayAmount(l.base_credit, 2),
          })),
          footerRow: {
            line: "",
            code: "",
            account: isAr ? "الإجمالي المتوازن" : "Balanced Totals",
            desc: "",
            debit: formatDisplayAmount(entry.total_base_debit, 2),
            credit: formatDisplayAmount(entry.total_base_credit, 2),
          },
        },
      ],
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="journal-detail-title"
      onClick={onClose}
    >
      <div
        className="erp-fade-up relative w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Executive Dark Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#070B14] via-slate-900 to-slate-950 px-5 sm:px-6 py-5 text-white shrink-0">
          <div className="pointer-events-none absolute inset-0 erp-hero-grid opacity-40" />
          <div className="pointer-events-none absolute -top-12 -end-12 h-40 w-40 rounded-full bg-orange-600/25 blur-2xl" />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-bold text-orange-300">
                  <FileText className="h-3 w-3" />
                  <span>{isAr ? "تفاصيل قيد اليومية" : "Journal Voucher Details"}</span>
                </span>
                <Badge variant={statusMeta.variant} className="text-[11px]">
                  {statusMeta.label}
                </Badge>
                <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] text-slate-200">
                  {getSourceModuleLabel(entry.source_module, isAr)}
                </span>
                {entry.reference_number && (
                  <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                    Ref: {entry.reference_number}
                  </span>
                )}
              </div>

              <h2
                id="journal-detail-title"
                className="font-mono text-xl sm:text-2xl font-extrabold tracking-tight text-white"
              >
                {entry.entry_number}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handlePrintVoucherPdf}
                className="h-9 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white gap-1.5"
              >
                <Printer className="h-3.5 w-3.5 text-orange-300" />
                <span className="hidden sm:inline">
                  {isAr ? "طباعة القيد PDF" : "Print PDF"}
                </span>
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={onClose}
                className="h-9 w-9 rounded-full text-slate-300 hover:bg-white/15 hover:text-white"
                aria-label={isAr ? "إغلاق" : "Close"}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Scrollable Voucher Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Summary Meta Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-orange-600" />
                <span>{isAr ? "تاريخ القيد / الترحيل" : "Entry / Posting Date"}</span>
              </div>
              <p className="mt-1.5 font-mono text-xs sm:text-sm font-bold text-slate-900">
                {entry.entry_date}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {isAr ? "ترحيل:" : "Post:"} {entry.posting_date}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Coins className="h-3.5 w-3.5 text-blue-600" />
                <span>{isAr ? "العملة وسعر الصرف" : "Currency & FX Rate"}</span>
              </div>
              <p className="mt-1.5 font-mono text-xs sm:text-sm font-bold text-slate-900">
                {entry.transaction_currency}
                {isForeignCurrency ? ` → ${entry.base_currency}` : ""}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {isAr ? "السعر:" : "Rate:"} {Number(entry.exchange_rate || 1).toFixed(4)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>{isAr ? "إجمالي القيد المتوازن" : "Balanced Entry Total"}</span>
              </div>
              <p className="mt-1.5 font-mono text-sm sm:text-base font-extrabold text-emerald-950 tabular-nums">
                {formatDisplayAmount(entry.total_base_debit, 2)}{" "}
                <span className="text-[11px] font-semibold text-emerald-700">
                  {entry.base_currency}
                </span>
              </p>
              <p className="text-[11px] font-semibold text-emerald-700">
                {isBalanced
                  ? isAr
                    ? "مدين = دائن (متوازن 100%)"
                    : "DR = CR (100% Balanced)"
                  : isAr
                    ? "غير متوازن"
                    : "Unbalanced"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                <span>{isAr ? "السجل والسطور" : "Scope & Lines"}</span>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm font-bold text-slate-900">
                {isAr
                  ? `${entry.lines.length} سطور محاسبية`
                  : `${entry.lines.length} Journal Lines`}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {[entry.fiscal_period_label, entry.branch_label]
                  .filter(Boolean)
                  .join(" • ") || (isAr ? "دفتر الأستاذ العام" : "General Ledger")}
              </p>
            </div>
          </div>

          {/* Full Bilingual Narration */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              {isAr ? "بيان القيد (Narration)" : "Journal Narration"}
            </p>
            <p className="text-sm font-semibold text-slate-900 leading-relaxed">
              {entry.description_ar || entry.description_en}
            </p>
            {entry.description_en &&
              entry.description_ar &&
              entry.description_en !== entry.description_ar && (
                <p className="text-xs text-slate-500" dir="ltr">
                  {entry.description_en}
                </p>
              )}
            {entry.reversal_reason && (
              <p className="pt-1.5 text-xs font-medium text-red-700">
                {isAr ? "سبب العكس:" : "Reversal Reason:"} {entry.reversal_reason}
              </p>
            )}
          </div>

          {/* Double-Entry Lines Table */}
          <div className="rounded-2xl border border-slate-200/90 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 text-start font-semibold">#</th>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isAr ? "رقم الحساب" : "Code"}
                    </th>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isAr
                        ? "اسم الحساب (عربي / إنجليزي)"
                        : "Account Name (AR / EN)"}
                    </th>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isAr ? "البيان والأبعاد" : "Line Note & Dimensions"}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr
                        ? `مدين (${entry.base_currency})`
                        : `Debit (${entry.base_currency})`}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr
                        ? `دائن (${entry.base_currency})`
                        : `Credit (${entry.base_currency})`}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {entry.lines.map((line) => {
                    const isDebitLine = Number(line.base_debit) > 0;
                    const isCreditLine = Number(line.base_credit) > 0;
                    const dims = parseLineIfmsDimensions(line.description);
                    const actSpec = dims.activityCode
                      ? getIfmsActivityByCode(dims.activityCode)
                      : undefined;
                    const hasAnyDimBadge = Boolean(
                      line.cost_center_label ||
                        line.project_label ||
                        dims.activityCode ||
                        dims.schoolCode ||
                        dims.academicYear ||
                        dims.contractCode ||
                        dims.courseCode ||
                        dims.courseType ||
                        dims.supportType ||
                        dims.inspectionType ||
                        dims.projectClassification ||
                        dims.productSku
                    );
                    return (
                      <tr
                        key={line.id}
                        className="hover:bg-orange-50/30 transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {line.line_number}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-orange-700 whitespace-nowrap">
                          {line.account_code}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {line.account_name_ar}
                          </div>
                          {line.account_name_en && (
                            <div
                              className="text-[11px] text-slate-500"
                              dir="ltr"
                            >
                              {line.account_name_en}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-xs">
                          <div>{dims.cleanDescription || "—"}</div>
                          {hasAnyDimBadge && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {line.cost_center_label && (
                                <span className="inline-flex rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 ring-1 ring-purple-200/70">
                                  {line.cost_center_label}
                                </span>
                              )}
                              {dims.activityCode && (
                                <span className="inline-flex rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 ring-1 ring-orange-200/80">
                                  {dims.activityCode}
                                  {actSpec
                                    ? ` — ${isAr ? actSpec.name_ar : actSpec.name_en}`
                                    : ""}
                                </span>
                              )}
                              {line.project_label && (
                                <span className="inline-flex rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 ring-1 ring-teal-200/70">
                                  {line.project_label}
                                </span>
                              )}
                              {dims.contractCode && (
                                <span className="inline-flex rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-mono text-sky-800 ring-1 ring-sky-200/70">
                                  {dims.contractCode}
                                </span>
                              )}
                              {dims.schoolCode && (
                                <span className="inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-mono text-indigo-800 ring-1 ring-indigo-200/70">
                                  {dims.schoolCode}
                                </span>
                              )}
                              {dims.academicYear && (
                                <span className="inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-mono text-emerald-800 ring-1 ring-emerald-200/70">
                                  {dims.academicYear}
                                </span>
                              )}
                              {dims.courseType && (
                                <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-mono text-amber-800 ring-1 ring-amber-200/70">
                                  {dims.courseType}
                                </span>
                              )}
                              {dims.courseCode && (
                                <span className="inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-mono text-amber-800 ring-1 ring-amber-200/70">
                                  {dims.courseCode}
                                </span>
                              )}
                              {dims.supportType && (
                                <span className="inline-flex rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-mono text-blue-800 ring-1 ring-blue-200/70">
                                  {dims.supportType}
                                </span>
                              )}
                              {dims.inspectionType && (
                                <span className="inline-flex rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-mono text-rose-800 ring-1 ring-rose-200/70">
                                  {dims.inspectionType}
                                </span>
                              )}
                              {dims.projectClassification && (
                                <span className="inline-flex rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-mono text-violet-800 ring-1 ring-violet-200/70">
                                  {dims.projectClassification}
                                </span>
                              )}
                              {dims.productSku && (
                                <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-800 ring-1 ring-slate-200">
                                  {dims.productSku}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              isDebitLine
                                ? "font-bold text-slate-900"
                                : "text-slate-300"
                            }
                          >
                            {formatDisplayAmount(line.base_debit, 2)}
                          </span>
                          {isForeignCurrency && isDebitLine && (
                            <div className="text-[10px] text-slate-400">
                              {formatDisplayAmount(line.transaction_debit, 2)}{" "}
                              {line.transaction_currency}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              isCreditLine
                                ? "font-bold text-slate-900"
                                : "text-slate-300"
                            }
                          >
                            {formatDisplayAmount(line.base_credit, 2)}
                          </span>
                          {isForeignCurrency && isCreditLine && (
                            <div className="text-[10px] text-slate-400">
                              {formatDisplayAmount(line.transaction_credit, 2)}{" "}
                              {line.transaction_currency}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-orange-50/60 font-bold text-slate-900">
                    <td colSpan={4} className="py-3 px-3 text-start">
                      {isAr
                        ? `الإجمالي الكلي (${entry.base_currency})`
                        : `Total (${entry.base_currency})`}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-orange-700">
                      {formatDisplayAmount(entry.total_base_debit, 2)}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-orange-700">
                      {formatDisplayAmount(entry.total_base_credit, 2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-50/90 px-5 sm:px-6 py-3.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {showRegisterLink && (
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link
                  href={`/accounting?tab=register&entryId=${encodeURIComponent(entry.id)}`}
                >
                  <span>
                    {isAr ? "فتح في سجل اليومية" : "Open in Journal Register"}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-orange-600" />
                </Link>
              </Button>
            )}

            {entry.status === "draft" &&
              canSubmit &&
              onSubmitForApproval && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => onSubmitForApproval(entry.id)}
                  className="gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isAr ? "إرسال للاعتماد" : "Submit"}</span>
                </Button>
              )}

            {(entry.status === "draft" ||
              entry.status === "pending_approval") &&
              canPost &&
              onApproveAndPost && (
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => onApproveAndPost(entry.id)}
                  className="gap-1.5"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{isAr ? "اعتماد وترحيل" : "Approve & Post"}</span>
                </Button>
              )}

            {entry.status === "posted" &&
              canReverse &&
              onRequestReverse && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onRequestReverse(entry.id);
                  }}
                  className="gap-1.5 text-destructive hover:text-destructive"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isAr ? "عكس القيد" : "Reverse Entry"}</span>
                </Button>
              )}
          </div>

          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            {isAr ? "إغلاق" : "Close"}
          </Button>
        </div>
      </div>
    </div>
  );
}
