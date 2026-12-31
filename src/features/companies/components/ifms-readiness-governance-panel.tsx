"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import {
  IFMS_BUDGET_ACTIVATION_CONDITIONS,
  IFMS_BUDGET_MODULE_SETTINGS,
  IFMS_CFO_SIT_UAT_FINAL_ORDER,
  IFMS_FIELD_PILOT_MODE,
  IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY,
  IFMS_HOLD_GATES_REGISTER,
  IFMS_JOURNAL_LIFECYCLE_STAGES,
  IFMS_LOGICAL_ROLES_MATRIX,
  IFMS_MODULE_READINESS_MATRIX,
  IFMS_RELEASE_GOVERNANCE_SUMMARY,
  IFMS_SOD_RULES,
  getHoldGateBucket,
  type IfmsHoldGateBucket,
} from "@/lib/accounting/ifms-readiness-governance";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type SubView = "readiness" | "gates" | "sod" | "lifecycle";

export function IfmsReadinessGovernancePanel() {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const [subView, setSubView] = React.useState<SubView>("readiness");
  const [search, setSearch] = React.useState("");
  const [workstreamFilter, setWorkstreamFilter] = React.useState("ALL");
  const [bucketFilter, setBucketFilter] = React.useState<IfmsHoldGateBucket | "ALL">("ALL");

  const workstreams = React.useMemo(() => {
    const set = new Set<string>();
    for (const g of IFMS_HOLD_GATES_REGISTER) {
      if (g.workstream) set.add(g.workstream);
    }
    return Array.from(set);
  }, []);

  const filteredReadiness = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return IFMS_MODULE_READINESS_MATRIX;
    return IFMS_MODULE_READINESS_MATRIX.filter((r) =>
      `${r.domain_ar} ${r.readiness_status} ${r.available_scope} ${r.hold_gates} ${r.blockers}`
        .toLowerCase()
        .includes(q)
    );
  }, [search]);

  const filteredGates = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return IFMS_HOLD_GATES_REGISTER.filter((g) => {
      if (workstreamFilter !== "ALL" && g.workstream !== workstreamFilter) {
        return false;
      }
      if (bucketFilter !== "ALL" && getHoldGateBucket(g.gate_id) !== bucketFilter) {
        return false;
      }
      if (!q) return true;
      return `${g.gate_id} ${g.workstream} ${g.pending_item} ${g.disposition} ${g.evidence_required} ${g.dependency_control}`
        .toLowerCase()
        .includes(q);
    });
  }, [search, workstreamFilter, bucketFilter]);

  function handleExportReadinessWorkbook() {
    exportMultiSheetExcelXlsx({
      filename: `IFMS_Readiness_Governance_Register_${IFMS_RELEASE_GOVERNANCE_SUMMARY.reviewDate}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: "Module Readiness (16)",
          columns: [
            { key: "domain", header: isAr ? "المجال / الموديول" : "Domain / Module" },
            { key: "status", header: isAr ? "حالة الجاهزية" : "Readiness Status" },
            { key: "scope", header: isAr ? "النطاق المتاح" : "Available Scope" },
            { key: "gates", header: isAr ? "بوابات HOLD" : "HOLD Gates" },
            { key: "blockers", header: isAr ? "الموانع المتبقية" : "Remaining Blockers" },
            { key: "boundary", header: isAr ? "حدود التسليم" : "Handoff Boundary" },
          ],
          rows: IFMS_MODULE_READINESS_MATRIX.map((r) => ({
            domain: r.domain_ar,
            status: r.readiness_status,
            scope: r.available_scope,
            gates: r.hold_gates,
            blockers: r.blockers,
            boundary: r.handoff_boundary,
          })),
        },
        {
          sheetName: "HOLD Gates (53)",
          columns: [
            { key: "id", header: "Gate ID" },
            { key: "bucket", header: isAr ? "التصنيف المختصر" : "Classification" },
            { key: "ws", header: "Workstream" },
            { key: "item", header: "Pending Item" },
            { key: "disp", header: "Disposition" },
            { key: "ev", header: "Evidence Required" },
            { key: "ctrl", header: "Control" },
          ],
          rows: IFMS_HOLD_GATES_REGISTER.map((g) => {
            const b = getHoldGateBucket(g.gate_id);
            const bucketInfo = IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.find((x) => x.bucket === b);
            return {
              id: g.gate_id,
              bucket: bucketInfo ? (isAr ? bucketInfo.label_ar : bucketInfo.label_en) : b,
              ws: g.workstream,
              item: g.pending_item,
              disp: g.disposition,
              ev: g.evidence_required,
              ctrl: g.dependency_control,
            };
          }),
        },
        {
          sheetName: "Budget Settings (OFF)",
          columns: [
            { key: "key", header: "Setting Key" },
            { key: "val", header: "Current Value" },
          ],
          rows: [
            { key: "BUDGET_MODULE_ENABLED", val: String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED) },
            { key: "BUDGET_PLANNING_MODE", val: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE },
            { key: "BUDGET_CONTROL_ENABLED", val: String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED) },
            { key: "BUDGET_CONTROL_MODE", val: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_MODE },
            { key: "BUDGET_CONTROL_SCOPE", val: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_SCOPE },
          ],
        },
        {
          sheetName: "SoD Rules (14)",
          columns: [
            { key: "id", header: "ID" },
            { key: "a", header: isAr ? "النشاط الأول" : "Activity A" },
            { key: "b", header: isAr ? "النشاط المتعارض" : "Conflicting Activity B" },
            { key: "rule", header: isAr ? "قاعدة الفصل" : "Rule" },
            { key: "ctrl", header: isAr ? "التحكم المطلوب" : "Required Control" },
          ],
          rows: IFMS_SOD_RULES.map((s) => ({
            id: s.id,
            a: s.activity_a,
            b: s.conflicting_activity_b,
            rule: s.rule_ar,
            ctrl: s.required_control_ar,
          })),
        },
        {
          sheetName: "Journal Lifecycle (8)",
          columns: [
            { key: "stage", header: isAr ? "المرحلة" : "Stage" },
            { key: "trans", header: isAr ? "الانتقال" : "Transition" },
            { key: "val", header: isAr ? "التحقق الرقابي" : "Validation" },
            { key: "ctrl", header: isAr ? "ضابط المنع" : "Prevention Control" },
          ],
          rows: IFMS_JOURNAL_LIFECYCLE_STAGES.map((j) => ({
            stage: j.stage,
            trans: j.transition,
            val: j.accounting_validation,
            ctrl: j.prevention_control,
          })),
        },
      ],
    });
  }

  return (
    <div className="space-y-6">
      {/* 0. MANDATORY FIELD PILOT / NON-STATUTORY NOTICE BANNER */}
      <Alert className="border-2 border-amber-500 bg-gradient-to-l from-amber-50 via-orange-50/70 to-rose-50/60 text-slate-900 shadow-sm">
        <AlertTriangle className="h-5 w-5 text-amber-700" />
        <AlertTitle className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-amber-950">
          <span>{isAr ? IFMS_FIELD_PILOT_MODE.bannerTitle_ar : IFMS_FIELD_PILOT_MODE.bannerTitle_en}</span>
          <Badge className="bg-amber-600 text-white hover:bg-amber-600 font-mono text-[10px]">
            {IFMS_FIELD_PILOT_MODE.mode}
          </Badge>
          <Badge variant="outline" className="border-rose-300 bg-rose-50 font-mono text-[10px] text-rose-900">
            GL Posted = FALSE
          </Badge>
        </AlertTitle>
        <AlertDescription className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-900">
          <p className="font-bold text-rose-950">
            {isAr ? IFMS_FIELD_PILOT_MODE.bannerMessage_ar : IFMS_FIELD_PILOT_MODE.bannerMessage_en}
          </p>
          <p className="text-[11px] text-slate-700">
            {isAr ? IFMS_FIELD_PILOT_MODE.guardrailsSummary_ar : IFMS_FIELD_PILOT_MODE.guardrailsSummary_en}
          </p>
        </AlertDescription>
      </Alert>

      {/* 1. Release Decision & Governance Status Banner */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-l from-slate-900 via-slate-900 to-slate-800 p-5 text-white shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-orange-400" />
              <span className="text-sm font-bold">
                {isAr
                  ? `مركز حوكمة وجاهزية نظام IFMS — الاعتماد التصميمي المشروط (${IFMS_RELEASE_GOVERNANCE_SUMMARY.reviewDate})`
                  : `IFMS Governance & Module Readiness Hub — Conditional Design Approval (${IFMS_RELEASE_GOVERNANCE_SUMMARY.reviewDate})`}
              </span>
              <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/40 text-[10px]">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.handoffDecision}
              </Badge>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAr
                ? `سجل الاعتماد المشروط (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId}) في وضع PROTOTYPE — NON-POSTING، مع مصفوفة الجاهزية لـ 16 مجالاً و53 بوابة HOLD وضوابط فصل المهام (SOD-01–SOD-14) وحالة تعطيل موديول الموازنة.`
                : `Conditional Design Approval (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId}) under PROTOTYPE — NON-POSTING, with 16-domain Module Readiness Matrix, 53 HOLD gates, SoD (SOD-01–SOD-14), and disabled Budget Module governance.`}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportReadinessWorkbook}
            className="h-9 shrink-0 gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? "تصدير سجل الجاهزية والحوكمة (.xlsx)"
                : "Export Readiness Register (.xlsx)"}
            </span>
          </Button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: "WS-01", value: IFMS_RELEASE_GOVERNANCE_SUMMARY.ws01Status },
            { label: "Baseline Freeze", value: IFMS_RELEASE_GOVERNANCE_SUMMARY.baselineFreezeStatus },
            { label: "DOC-06", value: IFMS_RELEASE_GOVERNANCE_SUMMARY.doc06Status },
            { label: "SIT / UAT", value: IFMS_RELEASE_GOVERNANCE_SUMMARY.sitUatStatus },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-2"
            >
              <span className="text-[10px] font-mono text-slate-400 block">
                {item.label}
              </span>
              <span className="font-mono text-[11px] font-bold text-amber-300">
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 1B. Conditional Design Approval Summary Card (IFMS-CDA-2026-12-28-v1.0) */}
      <Card className="border-emerald-200/90 bg-emerald-50/30">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2 text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <span>
                {isAr
                  ? `سجل الاعتماد التصميمي المشروط (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId} — PROTOTYPE — NON-POSTING)`
                  : `Conditional Design Approval Record (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId} — PROTOTYPE — NON-POSTING)`}
              </span>
            </CardTitle>
            <Badge className="bg-emerald-700 text-white hover:bg-emerald-700 font-mono text-[10px]">
              GAP-01 • COA-CR v1.0 • FA-001 CFO CLOSED • INV-011/013 (SIM ONLY)
            </Badge>
          </div>
          <CardDescription className="text-xs text-slate-700">
            {isAr
              ? "اعتماد تصميمي مشروط تحت وضع المحاكاة غير المرحّلة فقط — يشمل خيار ب لمحاكاة INV-011 وINV-013 دون أي ترحيل حي أو تعديل لدليل الـ 407 حسابات أو تنفيذ ترحيل SQL حي أو اتصال خارجي."
              : "Conditional design approval strictly under PROTOTYPE — NON-POSTING — includes Option B simulation-only scope for INV-011 & INV-013 with zero live GL postings, zero 407 COA mutations, zero live DB migrations, and zero external connections."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
            <div className="rounded-xl border border-emerald-200/80 bg-white p-3 space-y-1">
              <span className="font-mono text-[10px] font-bold text-emerald-800 block">
                1. GAP-01 (SHA256_Manifest v0.2)
              </span>
              <p className="text-slate-700 leading-relaxed">
                {isAr
                  ? "مثبّت كاعتماد تصميمي مشروط مع الاحتفاظ الكامل ببصمات v0.1 التاريخية ضمن مسار التدقيق دون استبدال صامت."
                  : "Conditionally approved with full predecessor v0.1 SHA-256 audit trail preserved without silent overwrite."}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-white p-3 space-y-1">
              <span className="font-mono text-[10px] font-bold text-emerald-800 block">
                2. COA-CR v1.0 &amp; FA-001 (CFO CLOSED)
              </span>
              <p className="text-slate-700 leading-relaxed">
                {isAr
                  ? "إغلاق FA-001 بقرار المدير المالي (CFO-FA-001-2026-12-29): معدات المعامل للاستخدام/التأجير ← 110103 + إهلاك 11019008/550107 مع الأبعاد (101/104)، والبيع خارج الأصول على 120405/120404 عند التسليم؛ مع بقاء دليل الـ 407 وحظر W-02/W-06 دون تعديل."
                  : "FA-001 CFO Closed (CFO-FA-001-2026-12-29): Ready lab equipment (Direct Use/Lease) → 110103 + Dep 11019008/550107 with Contract/School/AY dimensions (101/104); resale separated on 120405/120404 → COGS on POD; base 407 COA & W-02/W-06 untouched."}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-1">
              <span className="font-mono text-[10px] font-bold text-indigo-900 block">
                3. PAY-009, INV-011 &amp; INV-013 (SIMULATION ONLY)
              </span>
              <p className="text-slate-700 leading-relaxed">
                {isAr
                  ? "INV-011: ساعات العمل المباشرة كأساس تحميل وحيد إلى 120403 / OH_CLEARING_PENDING (إيقاف نسبة المواد) + مراجعة CFO للفروق قبل الإقفال؛ PAY-009: منع إقفال الشهر تلقائياً (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR) إذا كان LABOR_UNDISTRIBUTED_PENDING > 0 إلا بتصعيد CFO موثّق؛ INV-013: مدين 51* / دائن 120404 عند POD فقط."
                  : "INV-011: Direct Labor Hours sole basis to 120403 / OH_CLEARING_PENDING (Materials % disabled) + pre-close CFO variance review; PAY-009: auto-blocks month close (BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR) if LABOR_UNDISTRIBUTED_PENDING > 0 unless documented CFO escalation; INV-013: DR 51* / CR 120404 on POD only."}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-1">
              <span className="font-mono text-[10px] font-bold text-rose-900 block">
                4. EXT QUARANTINE &amp; GATES BLOCKED
              </span>
              <p className="text-slate-700 leading-relaxed">
                {isAr
                  ? "EXT-01..EXT-07 / OD-INV-03 عزل فقط؛ proposed_0009 غير مُنفّذ حياً؛ BUDGET=FALSE/DISABLED؛ لا إعلان لـ Baseline Freeze أو DOC-06 أو SIT/UAT."
                  : "EXT-01..EXT-07 / OD-INV-03 quarantine only; proposed_0009 NOT executed live; BUDGET=FALSE/DISABLED; NO Baseline Freeze, DOC-06, or SIT/UAT."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 1C. CFO Unified Approval Order for Isolated SIT/UAT (6 Decisions + TAX-001 — CFO-SIT-UAT-ORDER-2026-12-29) */}
      <Card className="border-blue-200/90 bg-blue-50/30">
        <CardHeader className="pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2 text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-blue-700" />
              <span>
                {isAr
                  ? `أمر الاعتماد الموحّد للمدير المالي (${IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef} + قاعدة ${IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef})`
                  : `CFO Unified Approval Order for Wider Isolated SIT/UAT (${IFMS_CFO_SIT_UAT_FINAL_ORDER.orderRef} + ${IFMS_CFO_SIT_UAT_FINAL_ORDER.taxRuleRef})`}
              </span>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-indigo-700 text-white hover:bg-indigo-700 font-mono text-[10px]">
                TAX-001 ENFORCED
              </Badge>
              <Badge className="bg-blue-700 text-white hover:bg-blue-700 font-mono text-[10px]">
                GL=FALSE • 407 COA UNCHANGED • BUDGET=OFF
              </Badge>
              <a
                href={IFMS_CFO_SIT_UAT_FINAL_ORDER.checklistUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-bold text-blue-900 hover:bg-blue-50"
              >
                {isAr ? "فتح نموذج الاعتماد التفاعلي (HTML) ↗" : "Open Approval Checklist (HTML) ↗"}
              </a>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-[11px]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {IFMS_CFO_SIT_UAT_FINAL_ORDER.items.map((item) => (
              <div key={item.id} className="rounded-xl border border-blue-200/80 bg-white p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-bold text-slate-900">{isAr ? item.title_ar : item.title_en}</span>
                  <Badge variant="outline" className="font-mono text-[9.5px] shrink-0">
                    {item.accounts.join(" / ")}
                  </Badge>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  {isAr ? item.decision_ar : item.decision_en}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/40 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-indigo-950">
                {isAr
                  ? "ثانياً: قاعدة الترحيل الضريبي المختصرة (TAX-001 — محاكاة ورقابة قبل الترحيل فقط)"
                  : "Part II: Concise Tax Posting & Pre-Close Reconciliation Rule (TAX-001 — Non-Posting)"}
              </span>
              <Badge variant="outline" className="border-indigo-300 bg-white font-mono text-[10px] text-indigo-900">
                220401 / 12060701 • 220402 / 12060702 • 110103
              </Badge>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {IFMS_CFO_SIT_UAT_FINAL_ORDER.tax001Rules.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-indigo-200 bg-white p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-bold text-indigo-950">{isAr ? rule.title_ar : rule.title_en}</span>
                    <Badge variant="outline" className="font-mono text-[9px] border-indigo-200 text-indigo-800 shrink-0">
                      {rule.id}
                    </Badge>
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    {isAr ? rule.rule_ar : rule.rule_en}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 1D. Governed v0.3 Pilot Release Card (COA-CR-FA-2026-12-29 + Rev4 Locked — 427 Overlay) */}
      <Card className="border-violet-200/90 bg-violet-50/30">
        <CardHeader className="pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2 text-slate-900">
              <FileCheck2 className="h-4 w-4 text-violet-700" />
              <span>
                {isAr
                  ? `الترقية المحكومة لإصدار v0.3 (${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.releaseId} — PILOT / NON-STATUTORY)`
                  : `Governed v0.3 Pilot Release (${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.releaseId} — PILOT / NON-STATUTORY)`}
              </span>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge className="bg-violet-700 text-white hover:bg-violet-700 font-mono text-[10px]">
                v0.3 • 427 OVERLAY (0 DUPLICATES)
              </Badge>
              <Badge variant="outline" className="border-rose-300 bg-rose-50 font-mono text-[10px] text-rose-900">
                GL Posted = FALSE • BUDGET = FALSE
              </Badge>
            </div>
          </div>
          <CardDescription className="text-xs text-slate-700">
            {isAr
              ? "دمج محاكاة COA-CR-FA-2026-12-29 (Rev3) مع قرارات Rev4 المقفلة في Overlay موحّد من 427 حساباً في الذاكرة (407 أصل + 11 Rev3 + 9 Rev4) مع حفظ شجرة الـ 407 ونسخة احتياطية كاملة من سجل v0.2 دون تعديل."
              : "Unified 427-account in-memory overlay (407 base + 11 Rev3 + 9 Rev4, 0 duplicates) with dedicated v0.3 SHA-256 manifest, immutable v0.2 backup, GL Posted = FALSE, and Budget Module disabled."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
            <div className="rounded-xl border border-violet-200 bg-white p-2.5 space-y-1">
              <span className="font-mono text-[10px] font-bold text-violet-900 block">
                {isAr ? "1. بصمة سجل v0.3 الجديدة (SHA-256)" : "1. New v0.3 Manifest SHA-256"}
              </span>
              <p className="font-mono text-[10px] text-slate-800 break-all" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestSha256}
              </p>
              <p className="font-mono text-[9.5px] text-slate-500 break-all" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestFile}
              </p>
            </div>
            <div className="rounded-xl border border-violet-200 bg-white p-2.5 space-y-1">
              <span className="font-mono text-[10px] font-bold text-violet-900 block">
                {isAr ? "2. بصمة الـ Overlay الموحّد (427 / 0 تكرار)" : "2. Canonical 427 Overlay SHA-256"}
              </span>
              <p className="font-mono text-[10px] text-slate-800 break-all" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.canonicalOverlay427Sha256}
              </p>
              <p className="text-[10px] text-slate-600">
                {isAr
                  ? `${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayPostableCount} قابل للترحيل / ${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayNonPostableCount} مغلق (407 الأصل محفوظ)`
                  : `${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayPostableCount} postable / ${IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.unifiedOverlayNonPostableCount} non-postable (407 base intact)`}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-2.5 space-y-1">
              <span className="font-mono text-[10px] font-bold text-emerald-900 block">
                {isAr ? "3. النسخة الاحتياطية المحفوظة لبصمة v0.2" : "3. Preserved v0.2 Backup SHA-256"}
              </span>
              <p className="font-mono text-[10px] text-slate-800 break-all" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.predecessorV02ManifestSha256}
              </p>
              <p className="font-mono text-[9.5px] text-slate-500 break-all" dir="ltr">
                {IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.predecessorV02BackupFile}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. SHA-256 Package Manifest Integrity Audit Alert + Version Roles + Independent Verification Reference */}
      {IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.discrepancyCount > 0 && (
        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle className="text-xs font-bold">
            {isAr
              ? `تنبيه الحوكمة وسجل بصمات SHA-256: INV-011 وINV-013 معتمدان كمحاكاة فقط (SIMULATION ONLY) مع بقاء Baseline Freeze وDOC-06 وSIT/UAT موقوفة`
              : `Governance & SHA-256 Integrity Alert: INV-011 & INV-013 Approved as SIMULATION ONLY — Baseline Freeze, DOC-06 & SIT/UAT Remain Halted`}
          </AlertTitle>
          <AlertDescription className="text-[11px] space-y-1.5 mt-1.5">
            <p className="rounded-lg border border-amber-300/80 bg-white/80 px-2.5 py-1.5 text-slate-900 leading-relaxed">
              <strong className="text-slate-950">
                {isAr ? "أدوار الإصدارات المعتمدة: " : "Authoritative Version Roles: "}
              </strong>
              <span className="font-mono font-bold text-slate-900">v0.1</span>{" "}
              {isAr
                ? "(الحزمة المرجعية الأساسية — 27 ملفاً ودليل الـ 407 حسابات)"
                : "(Base Reference Package — 27 files & 407 COA)"}{" "}
              • <span className="font-mono font-bold text-slate-900">v0.2</span>{" "}
              {isAr
                ? "(بصمات SHA-256 المحدّثة لـ GAP-01 مع حفظ بصمتي v0.1 ونسخة احتياطية مطابقة)"
                : "(Reconciled SHA-256 Manifest for GAP-01 preserving v0.1 trail & backup)"}{" "}
              • <span className="font-mono font-bold text-violet-900">v0.3</span>{" "}
              {isAr
                ? "(إصدار الاختبار الميداني المحكوم لـ COA-CR-FA-2026-12-29 + Rev4 Locked — 427 حساباً بصفر تكرار، GL Posted = FALSE)"
                : "(Governed PILOT release for COA-CR-FA-2026-12-29 + Rev4 Locked — 427-account zero-duplicate overlay, GL Posted = FALSE)"}{" "}
              • <span className="font-mono font-bold text-slate-900">v1.0</span>{" "}
              {isAr
                ? "(ملحق طلب تغيير الشجرة COA-CR-2026-12-28-v1.0 والاعتماد التصميمي المشروط لمحاكاة PAY-009 وINV-010..013)."
                : "(COA-CR-2026-12-28-v1.0 Addendum & Conditional Design Approval for PAY-009 / INV-010..013 simulations)."}
            </p>
            <p className="text-slate-800">
              {isAr
                ? `مرجع التحقق المستقل لبصمتي v0.2 (${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verificationId} • ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verifiedAtUtc} • فحص مباشر لمحتوى الـ ZIP عبر SHA-256):`
                : `Independent SHA-256 Verification Reference for v0.2 (${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verificationId} • ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verifiedAtUtc} • direct ZIP stream SHA-256):`}
            </p>
            <ul className="list-disc ps-4 font-mono text-[10.5px] space-y-0.5" dir="ltr">
              {IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.verifiedEntries.map(
                (entry) => (
                  <li key={entry.file}>
                    {entry.file} ({entry.sizeBytes.toLocaleString("en-US")} B) — v0.1 audit:{" "}
                    {entry.v01HistoricalSha256.slice(0, 12)}… → v0.2 verified:{" "}
                    {entry.v02VerifiedSha256.slice(0, 16)}… [{entry.matchResult}]
                  </li>
                )
              )}
            </ul>
            <p className="pt-0.5 font-semibold text-emerald-900">
              {isAr
                ? `نطاق الاعتماد (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId} — PROTOTYPE — NON-POSTING): INV-011 وINV-013 معتمدان كمحاكاة فقط (SIMULATION ONLY)؛ Baseline Freeze وDOC-06 وSIT/UAT موقوفة تماماً؛ مرجع تقرير عينة المحاكاة والتحقق: ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.evidenceDoc}.`
                : `Approval Scope (${IFMS_RELEASE_GOVERNANCE_SUMMARY.conditionalDesignApproval.approvalId} — PROTOTYPE — NON-POSTING): INV-011 & INV-013 approved as SIMULATION ONLY; Baseline Freeze, DOC-06 & SIT/UAT remain halted; Verification & Simulation Sample Report: ${IFMS_RELEASE_GOVERNANCE_SUMMARY.manifestIntegrity.independentVerification.evidenceDoc}.`}
            </p>
          </AlertDescription>
        </Alert>
      )}

      {/* 2B. Concise 3-Bucket Classification of All 53 HOLD Gates */}
      <Card className="border-slate-200">
        <CardHeader className="pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm font-bold text-slate-900">
              {isAr
                ? `التصنيف المختصر لبوابات HOLD الـ ${IFMS_HOLD_GATES_REGISTER.length} (G-01 إلى G-53)`
                : `Concise Classification of All ${IFMS_HOLD_GATES_REGISTER.length} HOLD Gates (G-01 to G-53)`}
            </CardTitle>
            {bucketFilter !== "ALL" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setBucketFilter("ALL")}
                className="h-7 text-[11px]"
              >
                {isAr ? "إظهار جميع البوابات (53)" : "Show All Gates (53)"}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.map((item) => {
              const isSelected = subView === "gates" && bucketFilter === item.bucket;
              const tone =
                item.bucket === "closed_by_simulation"
                  ? "border-emerald-200 bg-emerald-50/50 text-emerald-950"
                  : item.bucket === "pending_policy_decision"
                    ? "border-amber-200 bg-amber-50/50 text-amber-950"
                    : "border-slate-300 bg-slate-100/70 text-slate-900";
              return (
                <button
                  key={item.bucket}
                  type="button"
                  onClick={() => {
                    setSubView("gates");
                    setBucketFilter(item.bucket);
                  }}
                  className={`text-start rounded-xl border p-3 space-y-1.5 transition-all hover:shadow-sm ${tone} ${
                    isSelected ? "ring-2 ring-slate-900" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs">
                      {isAr ? item.label_ar : item.label_en}
                    </span>
                    <Badge variant="outline" className="font-mono text-[11px] font-extrabold bg-white">
                      {item.gate_ids.length} / {IFMS_HOLD_GATES_REGISTER.length}
                    </Badge>
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {isAr ? item.description_ar : item.description_en}
                  </p>
                  <p className="font-mono text-[10px] opacity-80 truncate" dir="ltr">
                    {item.gate_ids.join(", ")}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 3. Budget Module & Budgetary Control Status Card (Disabled per Owner Directive) */}
      <Card className="border-amber-200/90 bg-amber-50/30">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm flex items-center gap-2 text-slate-900">
              <Lock className="h-4 w-4 text-amber-700" />
              <span>
                {isAr
                  ? "حالة موديول الموازنة والرقابة الموازنية (معطّل بقرار مالك المشروع — G-34 إلى G-36)"
                  : "Budget Module & Budgetary Control Settings (DISABLED per Owner Directive — G-34..G-36)"}
              </span>
            </CardTitle>
            <Badge variant="secondary" className="font-mono text-[10px] bg-amber-100 text-amber-900">
              BUDGET_MODULE_ENABLED = FALSE • BUDGET_CONTROL_ENABLED = FALSE
            </Badge>
          </div>
          <CardDescription className="text-xs text-slate-700">
            {isAr
              ? IFMS_BUDGET_MODULE_SETTINGS.policy_note_ar
              : IFMS_BUDGET_MODULE_SETTINGS.policy_note_en}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
            {[
              { k: "BUDGET_MODULE_ENABLED", v: String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_MODULE_ENABLED).toUpperCase() },
              { k: "BUDGET_PLANNING_MODE", v: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_PLANNING_MODE },
              { k: "BUDGET_CONTROL_ENABLED", v: String(IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_ENABLED).toUpperCase() },
              { k: "BUDGET_CONTROL_MODE", v: IFMS_BUDGET_MODULE_SETTINGS.BUDGET_CONTROL_MODE },
            ].map((item) => (
              <div key={item.k} className="rounded-lg border bg-white px-3 py-2">
                <span className="text-[10px] text-slate-500 block">{item.k}</span>
                <span className="font-bold text-rose-700">{item.v}</span>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-amber-200/70 bg-white p-3 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-800">
              {isAr
                ? "شروط التفعيل المستقبلية الإلزامية (لا يُفعّل الموديول قبل استيفائها):"
                : "Mandatory Preconditions Prior to Future Activation:"}
            </p>
            <ol className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-slate-600 list-decimal ps-5">
              {IFMS_BUDGET_ACTIVATION_CONDITIONS.map((c) => (
                <li key={c.step}>{isAr ? c.ar : c.en}</li>
              ))}
            </ol>
          </div>
        </CardContent>
      </Card>

      {/* 4. Sub-View Switcher + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            {
              id: "readiness" as SubView,
              icon: ClipboardCheck,
              labelAr: `مصفوفة جاهزية المجالات (${IFMS_MODULE_READINESS_MATRIX.length})`,
              labelEn: `Module Readiness (${IFMS_MODULE_READINESS_MATRIX.length})`,
            },
            {
              id: "gates" as SubView,
              icon: AlertTriangle,
              labelAr: `سجل بوابات HOLD (${IFMS_HOLD_GATES_REGISTER.length})`,
              labelEn: `HOLD Gates (${IFMS_HOLD_GATES_REGISTER.length})`,
            },
            {
              id: "sod" as SubView,
              icon: Users,
              labelAr: `الأدوار وفصل المهام (${IFMS_SOD_RULES.length} SoD)`,
              labelEn: `Roles & SoD (${IFMS_SOD_RULES.length})`,
            },
            {
              id: "lifecycle" as SubView,
              icon: FileCheck2,
              labelAr: `دورة القيد والرقابة (${IFMS_JOURNAL_LIFECYCLE_STAGES.length})`,
              labelEn: `Journal Lifecycle (${IFMS_JOURNAL_LIFECYCLE_STAGES.length})`,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  active
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isAr ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>

        {(subView === "readiness" || subView === "gates") && (
          <div className="flex items-center gap-2">
            {subView === "gates" && (
              <>
                <select
                  value={bucketFilter}
                  onChange={(e) =>
                    setBucketFilter(e.target.value as IfmsHoldGateBucket | "ALL")
                  }
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs max-w-[190px]"
                >
                  <option value="ALL">
                    {isAr ? "جميع التصنيفات (53)" : "All Classifications (53)"}
                  </option>
                  {IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.map((b) => (
                    <option key={b.bucket} value={b.bucket}>
                      {isAr ? b.label_ar : b.label_en} ({b.gate_ids.length})
                    </option>
                  ))}
                </select>
                <select
                  value={workstreamFilter}
                  onChange={(e) => setWorkstreamFilter(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs max-w-[180px]"
                >
                  <option value="ALL">
                    {isAr ? "جميع المسارات" : "All Workstreams"}
                  </option>
                  {workstreams.map((ws) => (
                    <option key={ws} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>
              </>
            )}
            <div className="relative w-56">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? "بحث سريع..." : "Quick search..."}
                className="h-8 ps-8 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* View A: 16-Domain Module Readiness Matrix */}
      {subView === "readiness" && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3 text-start">{isAr ? "المجال / الموديول" : "Module / Domain"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "حالة الجاهزية" : "Status"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "بوابات HOLD" : "HOLD Gates"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "النطاق المتاح وحدود التسليم" : "Available Scope & Boundary"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الموانع والخطوة المطلوبة" : "Blockers & Next Step"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredReadiness.map((row) => {
                    const isDisabled = row.readiness_status.includes("معطل");
                    return (
                      <tr key={row.domain_ar} className="hover:bg-slate-50/70 align-top">
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {row.domain_ar}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge
                            variant={isDisabled ? "destructive" : "secondary"}
                            className="text-[10px] whitespace-nowrap"
                          >
                            {row.readiness_status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-amber-800 whitespace-nowrap">
                          {row.hold_gates}
                        </td>
                        <td className="py-2.5 px-3 space-y-1 max-w-xs">
                          <p className="text-slate-800">{row.available_scope}</p>
                          <p className="text-[11px] text-emerald-800 bg-emerald-50/70 rounded px-1.5 py-0.5">
                            {row.handoff_boundary}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 space-y-1 max-w-xs">
                          <p className="text-slate-600">{row.blockers}</p>
                          <p className="text-[11px] font-medium text-slate-900">
                            ← {row.required_step}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* View B: 53 Pending HOLD Gates Register */}
      {subView === "gates" && (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 z-10">
                  <tr className="border-b text-slate-700">
                    <th className="py-2.5 px-3 text-start font-mono">Gate</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "التصنيف" : "Bucket"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "المسار" : "Workstream"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "البند المعلق" : "Pending Item"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الدليل / القرار المطلوب" : "Required Evidence"}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? "الضابط" : "Control"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredGates.map((g) => {
                    const b = getHoldGateBucket(g.gate_id);
                    const bInfo = IFMS_HOLD_GATES_CLASSIFICATION_SUMMARY.find((x) => x.bucket === b);
                    return (
                      <tr key={g.gate_id} className="hover:bg-amber-50/30 align-top">
                        <td className="py-2 px-3 font-mono font-bold text-amber-800 whitespace-nowrap">
                          {g.gate_id}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <Badge
                            variant={
                              b === "closed_by_simulation"
                                ? "success"
                                : b === "out_of_current_scope"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="text-[9.5px]"
                          >
                            {bInfo ? (isAr ? bInfo.label_ar : bInfo.label_en) : b}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-700 whitespace-nowrap">
                          {g.workstream}
                        </td>
                        <td className="py-2 px-3 space-y-0.5 max-w-xs">
                          <p className="font-semibold text-slate-900">{g.pending_item}</p>
                          <Badge variant="outline" className="text-[9.5px] font-mono">
                            {g.implementation_status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600 max-w-xs">
                          {g.evidence_required}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600 max-w-xs">
                          {g.dependency_control}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* View C: Logical Roles (SEC-01..12) & Segregation of Duties (SOD-01..14) */}
      {subView === "sod" && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  {isAr
                    ? "مصفوفة فصل المهام الإلزامية (SOD-01 إلى SOD-14) — SOD-04 مفعّل برمجياً"
                    : "Mandatory Segregation of Duties Matrix (SOD-01 to SOD-14) — SOD-04 Active on Server"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="py-2 px-3 text-start font-mono">ID</th>
                      <th className="py-2 px-3 text-start">{isAr ? "النشاط الأول" : "Activity A"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "النشاط المتعارض" : "Conflicting Activity B"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "قاعدة الفصل" : "Rule"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "التحكم المطلوب" : "Required Control"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {IFMS_SOD_RULES.map((s) => (
                      <tr
                        key={s.id}
                        className={s.id === "SOD-04" ? "bg-emerald-50/50" : "hover:bg-slate-50/60"}
                      >
                        <td className="py-2 px-3 font-mono font-bold text-primary whitespace-nowrap">
                          {s.id}
                          {s.id === "SOD-04" && (
                            <Badge variant="success" className="ms-1.5 text-[9px] px-1">
                              {isAr ? "مفعّل" : "LIVE"}
                            </Badge>
                          )}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">{s.activity_a}</td>
                        <td className="py-2 px-3 font-medium text-rose-800">{s.conflicting_activity_b}</td>
                        <td className="py-2 px-3 text-slate-700">{s.rule_ar}</td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">{s.required_control_ar}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {isAr
                  ? "الأدوار الوظيفية المنطقية (SEC-01 إلى SEC-12)"
                  : "Logical Security Roles Matrix (SEC-01 to SEC-12)"}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="py-2 px-3 text-start font-mono">ID</th>
                      <th className="py-2 px-3 text-start">{isAr ? "الدور الوظيفي" : "Role"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "المسموح وظيفياً" : "Permitted"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "التعارضات / الممنوعات" : "Prohibited"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "قاعدة التحكم" : "Control Rule"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {IFMS_LOGICAL_ROLES_MATRIX.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/60 align-top">
                        <td className="py-2 px-3 font-mono font-bold text-slate-800">{r.id}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">{r.role_ar}</td>
                        <td className="py-2 px-3 text-[11px] text-slate-700">{r.permitted_ar}</td>
                        <td className="py-2 px-3 text-[11px] text-rose-800">{r.prohibited_ar}</td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">{r.control_rule_ar}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* View D: 8-Stage Journal Lifecycle & Verified Custody/Advances COA */}
      {subView === "lifecycle" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3.5 text-xs text-emerald-950 space-y-1">
            <p className="font-bold">
              {isAr
                ? "حسابات السلف والعهد المعتمدة والمتحقق منها مقابل COA Rev2 (2026-12-27):"
                : "Verified Advances & Custody Accounts against COA Rev2 (2026-12-27):"}
            </p>
            <p className="font-mono text-[11px]">
              120601 (السلف الشخصية — Postable) • 12060201 (العهد المؤقتة — Postable) • 12010103 (العهد النقدية الدائمة / خزائن أخرى — Postable) • 120602 (الأب التجميعي — NON-POSTABLE)
            </p>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="py-2.5 px-3 text-start">{isAr ? "المرحلة" : "Stage"}</th>
                      <th className="py-2.5 px-3 text-start font-mono">{isAr ? "الانتقال" : "Transition"}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "التحقق المحاسبي والرقابي" : "Validation"}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? "ضابط المنع والاستثناء" : "Prevention Control"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {IFMS_JOURNAL_LIFECYCLE_STAGES.map((st) => (
                      <tr key={st.stage} className="hover:bg-slate-50/70 align-top">
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {st.stage}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-orange-700 whitespace-nowrap">
                          {st.transition}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-700">
                          {st.accounting_validation}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-rose-800">
                          {st.prevention_control}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
