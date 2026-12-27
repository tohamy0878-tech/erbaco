"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Filter,
  GitFork,
  Info,
  KeyRound,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import {
  IFMS_APPROVED_ACTIVITIES,
  IFMS_APPROVED_COST_CENTERS,
  IFMS_APPROVED_PROJECT_TYPES,
  IFMS_APPROVED_REFERENCE_CODES,
  IFMS_F13_OWNER_DECISIONS,
  IFMS_MASTER_DATA_PATTERNS,
  getIfmsActivitiesForCostCenter,
  validateIfmsActivityDimensions,
  type DimensionRequirement,
} from "@/lib/accounting/ifms-cost-dimensions";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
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
import { Label } from "@/components/ui/label";

export function exportIfmsDimensionsWorkbook(locale: "ar" | "en") {
  const isAr = locale === "ar";
  exportMultiSheetExcelXlsx({
    filename: `IFMS_Cost_Centers_Activities_Dimensions_${new Date().toISOString().slice(0, 10)}.xlsx`,
    rtl: isAr,
    sheets: [
      {
        sheetName: isAr ? "مراكز التكلفة (01-10)" : "Cost Centers (01-10)",
        columns: [
          { key: "code", header: isAr ? "الكود" : "Code" },
          { key: "name_ar", header: "الاسم بالعربية" },
          { key: "name_en", header: "Name (English)" },
          { key: "activities", header: isAr ? "الأنشطة المرتبطة" : "Linked Activities" },
          { key: "responsibility", header: isAr ? "نطاق المسؤولية" : "Responsibility Scope" },
          { key: "authority", header: isAr ? "المرجع المعتمد" : "Authority" },
        ],
        rows: IFMS_APPROVED_COST_CENTERS.map((cc) => ({
          code: cc.code,
          name_ar: cc.name_ar,
          name_en: cc.name_en,
          activities:
            cc.activity_codes.length > 0
              ? cc.activity_codes.join(", ")
              : isAr
                ? "لا توجد أنشطة فرعية"
                : "No sub-activities",
          responsibility: isAr ? cc.responsibility_ar : cc.responsibility_en,
          authority: cc.authority,
        })),
      },
      {
        sheetName: isAr ? "الأنشطة المعتمدة (17)" : "Approved Activities (17)",
        columns: [
          { key: "code", header: isAr ? "كود النشاط" : "Activity Code" },
          { key: "cc", header: isAr ? "مركز التكلفة" : "Cost Center" },
          { key: "name_ar", header: "النشاط بالعربية" },
          { key: "name_en", header: "Activity (English)" },
          { key: "mandatory", header: isAr ? "الأبعاد الإلزامية" : "Mandatory Dimensions" },
          { key: "conditional", header: isAr ? "الأبعاد المشروطة" : "Conditional Dimensions" },
          { key: "na", header: isAr ? "الأبعاد غير المنطبقة" : "Not Applicable Dimensions" },
          { key: "purpose", header: isAr ? "الغرض" : "Purpose" },
        ],
        rows: IFMS_APPROVED_ACTIVITIES.map((a) => ({
          code: a.code,
          cc: a.cost_center_code,
          name_ar: a.name_ar,
          name_en: a.name_en,
          mandatory: a.dimensions
            .filter((d) => d.requirement === "mandatory")
            .map((d) => (isAr ? d.label_ar : d.label_en))
            .join("؛ "),
          conditional: a.dimensions
            .filter((d) => d.requirement === "conditional")
            .map((d) => (isAr ? d.label_ar : d.label_en))
            .join("؛ "),
          na: a.dimensions
            .filter((d) => d.requirement === "not_applicable")
            .map((d) => (isAr ? d.label_ar : d.label_en))
            .join("؛ "),
          purpose: isAr ? a.purpose_ar : a.purpose_en,
        })),
      },
      {
        sheetName: isAr ? "قرارات F13 (OD-01-07)" : "F13 Decisions OD-01-07",
        columns: [
          { key: "id", header: "ID" },
          { key: "date", header: isAr ? "تاريخ الاعتماد" : "Approval Date" },
          { key: "status", header: isAr ? "الحالة" : "Status" },
          { key: "scope", header: isAr ? "النطاق" : "Scope" },
          { key: "title", header: isAr ? "القرار" : "Decision" },
          { key: "rule", header: isAr ? "القاعدة المعتمدة" : "Approved Rule" },
        ],
        rows: IFMS_F13_OWNER_DECISIONS.map((od) => ({
          id: od.id,
          date: od.date,
          status: od.status,
          scope: od.scope,
          title: isAr ? od.title_ar : od.title_en,
          rule: isAr ? od.rule_ar : od.rule_en,
        })),
      },
      {
        sheetName: isAr ? "الأكواد المرجعية" : "Reference Code Sets",
        columns: [
          { key: "group", header: isAr ? "المجموعة" : "Group" },
          { key: "code", header: isAr ? "الكود" : "Code" },
          { key: "name_ar", header: "المسمى بالعربية" },
          { key: "name_en", header: "Name (English)" },
          { key: "status", header: isAr ? "الحالة" : "Status" },
          { key: "authority", header: isAr ? "المرجع" : "Authority" },
        ],
        rows: IFMS_APPROVED_REFERENCE_CODES.map((rc) => ({
          group: `${rc.group_code} — ${isAr ? rc.group_name_ar : rc.group_name_en}`,
          code: rc.code,
          name_ar: rc.name_ar,
          name_en: rc.name_en,
          status: isAr ? rc.status_label_ar : rc.status_label_en,
          authority: rc.authority,
        })),
      },
      {
        sheetName: isAr ? "أنماط الترميز" : "Coding Patterns",
        columns: [
          { key: "entity", header: isAr ? "الكيان" : "Entity" },
          { key: "pattern", header: isAr ? "النمط المعتمد" : "Approved Pattern" },
          { key: "rejected", header: isAr ? "نمط مرفوض" : "Rejected Pattern" },
          { key: "note", header: isAr ? "قواعد الربط" : "Rules" },
          { key: "authority", header: isAr ? "المرجع" : "Authority" },
        ],
        rows: IFMS_MASTER_DATA_PATTERNS.map((p) => ({
          entity: isAr ? p.entity_ar : p.entity_en,
          pattern: p.pattern_example,
          rejected: p.rejected_pattern ?? "—",
          note: isAr ? p.note_ar : p.note_en,
          authority: p.authority,
        })),
      },
    ],
  });
}

function getReqBadgeStyle(req: DimensionRequirement) {
  if (req === "mandatory") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (req === "conditional") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  return "border-slate-200 bg-slate-100 text-slate-600 line-through decoration-slate-400/70";
}

function getReqLabel(req: DimensionRequirement, isAr: boolean) {
  if (req === "mandatory") return isAr ? "إلزامي" : "Mandatory";
  if (req === "conditional") return isAr ? "مشروط" : "Conditional";
  return isAr ? "غير منطبق" : "N/A";
}

export function IfmsDimensionsPanel() {
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const [selectedCcFilter, setSelectedCcFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedRefGroup, setSelectedRefGroup] = React.useState<string>("ALL");

  // Interactive F13 / IFMS Dimension Compliance Tester State
  const [testCc, setTestCc] = React.useState("04");
  const [testActivity, setTestActivity] = React.useState("403");
  const [testSchool, setTestSchool] = React.useState("");
  const [testAy, setTestAy] = React.useState("");
  const [testContract, setTestContract] = React.useState("");
  const [testCourse, setTestCourse] = React.useState("");
  const [testProject, setTestProject] = React.useState("");
  const [testInspection, setTestInspection] = React.useState("");
  const [testCourseSpecific, setTestCourseSpecific] = React.useState(false);
  const [testRegisteredProj, setTestRegisteredProj] = React.useState(false);

  const testActivitiesForCc = React.useMemo(
    () => getIfmsActivitiesForCostCenter(testCc),
    [testCc]
  );

  const complianceResult = React.useMemo(
    () =>
      validateIfmsActivityDimensions({
        cost_center_code: testCc,
        activity_code: testActivity || null,
        school_code: testSchool || null,
        academic_year_code: testAy || null,
        contract_code: testContract || null,
        course_code: testCourse || null,
        project_code: testProject || null,
        inspection_type_code: testInspection || null,
        is_course_specific_training: testCourseSpecific,
        is_registered_project: testRegisteredProj,
      }),
    [
      testCc,
      testActivity,
      testSchool,
      testAy,
      testContract,
      testCourse,
      testProject,
      testInspection,
      testCourseSpecific,
      testRegisteredProj,
    ]
  );

  const filteredActivities = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return IFMS_APPROVED_ACTIVITIES.filter((act) => {
      if (selectedCcFilter !== "ALL" && act.cost_center_code !== selectedCcFilter) {
        return false;
      }
      if (!q) return true;
      return (
        act.code.toLowerCase().includes(q) ||
        act.name_ar.toLowerCase().includes(q) ||
        act.name_en.toLowerCase().includes(q) ||
        act.purpose_ar.toLowerCase().includes(q) ||
        act.purpose_en.toLowerCase().includes(q)
      );
    });
  }, [selectedCcFilter, searchQuery]);

  const refGroups = React.useMemo(() => {
    const seen = new Map<string, { ar: string; en: string }>();
    for (const rc of IFMS_APPROVED_REFERENCE_CODES) {
      if (!seen.has(rc.group_code)) {
        seen.set(rc.group_code, { ar: rc.group_name_ar, en: rc.group_name_en });
      }
    }
    return Array.from(seen.entries());
  }, []);

  const filteredRefCodes = React.useMemo(() => {
    if (selectedRefGroup === "ALL") return IFMS_APPROVED_REFERENCE_CODES;
    return IFMS_APPROVED_REFERENCE_CODES.filter(
      (r) => r.group_code === selectedRefGroup
    );
  }, [selectedRefGroup]);

  return (
    <div className="space-y-6">
      {/* Authoritative Governance Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-orange-200/80 bg-gradient-to-l from-orange-50/80 via-white to-slate-50/80 p-4 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-orange-600" />
            <span className="text-sm font-bold text-slate-900">
              {isAr
                ? "الدليل المرجعي المعتمد لمراكز التكلفة والأنشطة والأبعاد التحليلية (IFMS • Design 3 Mixed Design)"
                : "IFMS Approved Cost Centers, Activities & Analytical Dimensions Reference (Design 3 Mixed Design)"}
            </span>
            <Badge className="bg-orange-100 text-orange-900 hover:bg-orange-100 border-orange-200 text-[10px]">
              F13 Rev7 / Rev7.1 • OD-01–OD-07
            </Badge>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isAr
              ? "10 مراكز تكلفة رئيسية مستقلة (01–10) بلا مراكز فرعية • 17 نشاطاً مستقلاً مرتبطاً فقط بالمراكز المنفذة (01–04) • المراكز 05–10 تُسجل تكاليفها على مستوى المركز دون أنشطة فرعية • جميع الأكواد المرجعية وأنماط الترميز معتمدة حرفياً دون أي قيم مختلقة."
              : "10 independent main Cost Centers (01–10) with zero sub-centers • 17 independent Activities linked only to executing centers (01–04) • Centers 05–10 post at center level with no sub-activities • 100% authoritative codes & F13 Rev7 rules."}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => exportIfmsDimensionsWorkbook(locale)}
          className="h-9 shrink-0 gap-1.5 border-orange-300 bg-white text-orange-900 hover:bg-orange-50 text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" />
          <span>
            {isAr
              ? "تحميل الدليل الكامل Excel (.xlsx)"
              : "Export Full Dimensions .xlsx"}
          </span>
        </Button>
      </div>

      {/* Section 1: 17 Approved Independent Activities Directory */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <GitFork className="h-4 w-4 text-primary" />
                <span>
                  {isAr
                    ? "دليل الأنشطة المستقلة المعتمدة والأبعاد التحليلية (17 نشاطاً)"
                    : "Approved Independent Activities & Analytical Dimensions (17 Activities)"}
                </span>
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {isAr
                  ? "بُعد النشاط مستقل عن مركز التكلفة ويرتبط فقط بالمراكز 01–04 التي تنفذه. لا توجد أنشطة فرعية معتمدة للمراكز 05–10."
                  : "Activity is independent from Cost Center and links only to executing centers 01–04. Centers 05–10 have no approved sub-activities."}
              </CardDescription>
            </div>
            <div className="relative w-full md:w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-2.5" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? "بحث بالكود أو اسم النشاط..." : "Search code or activity..."}
                className="h-8 ps-8 text-xs"
              />
            </div>
          </div>

          {/* Cost Center Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-3">
            <Filter className="h-3.5 w-3.5 text-muted-foreground me-1" />
            {[
              { code: "ALL", labelAr: "الكل (17)", labelEn: "All (17)" },
              { code: "01", labelAr: "01 التشغيل (101–106)", labelEn: "01 Operations (6)" },
              { code: "02", labelAr: "02 التكنولوجية (201–204)", labelEn: "02 Tech Mgmt (4)" },
              { code: "03", labelAr: "03 البرمجيات (301–303)", labelEn: "03 Software Dev (3)" },
              { code: "04", labelAr: "04 المناهج (401–404 • F13)", labelEn: "04 Curriculum (4 • F13)" },
            ].map((pill) => (
              <button
                key={pill.code}
                type="button"
                onClick={() => setSelectedCcFilter(pill.code)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                  selectedCcFilter === pill.code
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {isAr ? pill.labelAr : pill.labelEn}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {filteredActivities.map((act) => {
              const cc = IFMS_APPROVED_COST_CENTERS.find(
                (c) => c.code === act.cost_center_code
              );
              return (
                <div
                  key={act.code}
                  className="rounded-xl border border-slate-200/90 bg-white p-4 hover:border-orange-300/80 hover:shadow-sm transition-all space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          {act.code}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {act.name_ar}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium" dir="ltr">
                        {act.name_en}
                      </p>
                    </div>
                    {cc && (
                      <Badge
                        variant="outline"
                        className="shrink-0 text-[10px] font-mono bg-slate-50"
                      >
                        CC {cc.code} • {isAr ? cc.name_ar : cc.name_en}
                      </Badge>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {isAr ? act.purpose_ar : act.purpose_en}
                  </p>

                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block">
                      {isAr ? "الأبعاد التحليلية المرتبطة:" : "Analytical Dimensions:"}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {act.dimensions.map((d) => (
                        <span
                          key={d.dimension}
                          title={isAr ? d.condition_ar : d.condition_en}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getReqBadgeStyle(
                            d.requirement
                          )}`}
                        >
                          <span>{isAr ? d.label_ar : d.label_en}</span>
                          <span className="opacity-75">
                            ({getReqLabel(d.requirement, isAr)}
                            {d.authority ? ` • ${d.authority}` : ""})
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: F13 Rev7/Rev7.1 Applicability Matrix (401–404) + Live Compliance Tester */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Card className="xl:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4 text-orange-600" />
              <span>
                {isAr
                  ? "مصفوفة انطباق الأبعاد التحليلية F13 Rev7.1 (أنشطة مركز 04: 401–404)"
                  : "F13 Rev7.1 Analytical Dimension Applicability Matrix (CC 04: 401–404)"}
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isAr
                ? "معتمدة بقرارات مالك المشروع OD-01 إلى OD-07 (21–22 ديسمبر 2026) — مركز 04 يبقى مركز تكلفة واحداً مستقلاً."
                : "Approved by Project Owner Decisions OD-01–OD-07 (21–22 Dec 2026) — CC 04 remains a single independent cost center."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-2.5 text-start">{isAr ? "البُعد التحليلي" : "Dimension"}</th>
                    <th className="py-2 px-2 text-center font-mono">401</th>
                    <th className="py-2 px-2 text-center font-mono">402</th>
                    <th className="py-2 px-2 text-center font-mono">403</th>
                    <th className="py-2 px-2 text-center font-mono">404</th>
                    <th className="py-2 px-2.5 text-start">{isAr ? "القرار الحاكم" : "Authority"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[
                    {
                      dimAr: "النشاط (Activity)",
                      dimEn: "Activity",
                      vals: ["mandatory", "mandatory", "mandatory", "mandatory"] as DimensionRequirement[],
                      auth: "Decisions 89–90",
                    },
                    {
                      dimAr: "المدرسة (School)",
                      dimEn: "School",
                      vals: ["not_applicable", "not_applicable", "not_applicable", "not_applicable"] as DimensionRequirement[],
                      auth: "OD-01 APPROVED",
                    },
                    {
                      dimAr: "السنة الدراسية (Academic Year)",
                      dimEn: "Academic Year",
                      vals: ["not_applicable", "not_applicable", "not_applicable", "not_applicable"] as DimensionRequirement[],
                      auth: "OD-02 APPROVED",
                    },
                    {
                      dimAr: "سجل المشروع (Project Master)",
                      dimEn: "Project Master",
                      vals: ["conditional", "conditional", "conditional", "conditional"] as DimensionRequirement[],
                      auth: "OD-03 APPROVED",
                    },
                    {
                      dimAr: "مرجع الدورة (Course Reference)",
                      dimEn: "Course Reference",
                      vals: ["not_applicable", "not_applicable", "conditional", "conditional"] as DimensionRequirement[],
                      auth: "Update 100 / OD-05",
                    },
                    {
                      dimAr: "مرجع العقد (Contract Reference)",
                      dimEn: "Contract Reference",
                      vals: ["not_applicable", "not_applicable", "not_applicable", "not_applicable"] as DimensionRequirement[],
                      auth: "Update 101 / OD-07",
                    },
                  ].map((row) => (
                    <tr key={row.dimEn} className="hover:bg-slate-50/70">
                      <td className="py-2 px-2.5 font-semibold text-slate-900">
                        {isAr ? row.dimAr : row.dimEn}
                      </td>
                      {row.vals.map((v, idx) => (
                        <td key={idx} className="py-2 px-1.5 text-center">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold border ${getReqBadgeStyle(
                              v
                            )}`}
                          >
                            {getReqLabel(v, isAr)}
                          </span>
                        </td>
                      ))}
                      <td className="py-2 px-2.5 font-mono text-[10px] text-slate-600">
                        {row.auth}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Owner Decisions OD-01 to OD-07 Accordion-like Compact List */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-800">
                {isAr
                  ? "ملخص قرارات مالك المشروع المعتمدة (OD-01 إلى OD-07)"
                  : "Approved Project Owner Decisions Summary (OD-01 to OD-07)"}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {IFMS_F13_OWNER_DECISIONS.map((od) => (
                  <div
                    key={od.id}
                    className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-orange-700">
                        {od.id} — {isAr ? od.title_ar : od.title_en}
                      </span>
                      <Badge variant="success" className="text-[9px] px-1.5 py-0">
                        {od.date}
                      </Badge>
                    </div>
                    <p className="text-[10.5px] text-slate-600 leading-relaxed">
                      {isAr ? od.rule_ar : od.rule_en}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Interactive Compliance Checker */}
        <Card className="xl:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <span>
                {isAr
                  ? "فاحص الامتثال الفوري للأبعاد التحليلية (F13 / IFMS)"
                  : "Live IFMS / F13 Dimension Compliance Checker"}
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              {isAr
                ? "اختبر أي تركيبة مركز تكلفة + نشاط + أبعاد للتحقق الفوري من قواعد OD-01–OD-07 وUpdate 4 وIN04/IN05."
                : "Test any Cost Center + Activity + Dimensions combination against OD-01–OD-07, Update 4, and IN04/IN05 guards."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label className="text-[11px]">{isAr ? "مركز التكلفة" : "Cost Center"}</Label>
                <select
                  value={testCc}
                  onChange={(e) => {
                    const nextCc = e.target.value;
                    setTestCc(nextCc);
                    const acts = getIfmsActivitiesForCostCenter(nextCc);
                    setTestActivity(acts[0]?.code ?? "");
                  }}
                  className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  {IFMS_APPROVED_COST_CENTERS.map((cc) => (
                    <option key={cc.code} value={cc.code}>
                      {cc.code} — {isAr ? cc.name_ar : cc.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "النشاط (Activity)" : "Activity"}</Label>
                <select
                  value={testActivity}
                  onChange={(e) => setTestActivity(e.target.value)}
                  className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="">
                    {testActivitiesForCc.length === 0
                      ? isAr
                        ? "— لا توجد أنشطة فرعية —"
                        : "— No sub-activities —"
                      : isAr
                        ? "— اختر النشاط —"
                        : "— Select Activity —"}
                  </option>
                  {IFMS_APPROVED_ACTIVITIES.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {isAr ? a.name_ar : a.name_en} (CC {a.cost_center_code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label className="text-[11px]">{isAr ? "كود المدرسة (SCH)" : "School Code"}</Label>
                <Input
                  dir="ltr"
                  placeholder="SCH-000001"
                  value={testSchool}
                  onChange={(e) => setTestSchool(e.target.value)}
                  className="mt-1 h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "السنة الدراسية (AY)" : "Academic Year"}</Label>
                <Input
                  dir="ltr"
                  placeholder="AY2026-2027"
                  value={testAy}
                  onChange={(e) => setTestAy(e.target.value)}
                  className="mt-1 h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "كود العقد (CTR)" : "Contract Code"}</Label>
                <Input
                  dir="ltr"
                  placeholder="CTR-000001"
                  value={testContract}
                  onChange={(e) => setTestContract(e.target.value)}
                  className="mt-1 h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "كود الدورة (CRS)" : "Course Code"}</Label>
                <Input
                  dir="ltr"
                  placeholder="CRS-000001"
                  value={testCourse}
                  onChange={(e) => setTestCourse(e.target.value)}
                  className="mt-1 h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "كود المشروع (PRJ)" : "Project Code"}</Label>
                <Input
                  dir="ltr"
                  placeholder="PRJ-000001-PREP"
                  value={testProject}
                  onChange={(e) => setTestProject(e.target.value)}
                  className="mt-1 h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px]">{isAr ? "نوع الفحص (IN)" : "Inspection Type"}</Label>
                <select
                  value={testInspection}
                  onChange={(e) => setTestInspection(e.target.value)}
                  className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-mono"
                >
                  <option value="">—</option>
                  <option value="IN01">IN01 (Active)</option>
                  <option value="IN02">IN02 (Active)</option>
                  <option value="IN03">IN03 (Active)</option>
                  <option value="IN04">IN04 (Future / Inactive)</option>
                  <option value="IN05">IN05 (Future / Inactive)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={testRegisteredProj}
                  onChange={(e) => setTestRegisteredProj(e.target.checked)}
                />
                <span>{isAr ? "ضمن مشروع مستقل مسجل (OD-03)" : "Registered Project (OD-03)"}</span>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={testCourseSpecific}
                  onChange={(e) => setTestCourseSpecific(e.target.checked)}
                />
                <span>{isAr ? "محتوى مخصص لدورة محددة (OD-05)" : "Course-Specific Content (OD-05)"}</span>
              </label>
            </div>

            {/* Validation Result Box */}
            <div
              className={`rounded-xl border p-3 space-y-1.5 ${
                complianceResult.valid
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
                  : "border-rose-200 bg-rose-50/80 text-rose-900"
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-xs">
                {complianceResult.valid ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                )}
                <span>
                  {complianceResult.valid
                    ? isAr
                      ? "مطابق لقواعد IFMS وF13 Rev7 المعتمدة"
                      : "Compliant with IFMS & F13 Rev7 Rules"
                    : isAr
                      ? `تم رصد ${complianceResult.errors_ar.length} مخالفة لضوابط الحوكمة`
                      : `${complianceResult.errors_en.length} Governance Violation(s) Detected`}
                </span>
              </div>
              {!complianceResult.valid && (
                <ul className="list-disc ps-4 space-y-1 text-[11px]">
                  {(isAr ? complianceResult.errors_ar : complianceResult.errors_en).map(
                    (e, i) => (
                      <li key={i}>{e}</li>
                    )
                  )}
                </ul>
              )}
              {complianceResult.warnings_ar.length > 0 && (
                <ul className="list-disc ps-4 space-y-1 text-[11px] text-amber-800 pt-1">
                  {(isAr ? complianceResult.warnings_ar : complianceResult.warnings_en).map(
                    (w, i) => (
                      <li key={i}>{w}</li>
                    )
                  )}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section 3: Approved Reference Code Sets (ST, IN, RD, CT, AC, PS, PURPOSE, LAB_STATE) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />
                <span>
                  {isAr
                    ? "القيم والأكواد المرجعية المعتمدة (ST • IN • RD • CT • AC • PS • INT/EXT • A/B/C)"
                    : "Approved Reference Code Sets (ST • IN • RD • CT • AC • PS • INT/EXT • A/B/C)"}
                </span>
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {isAr
                  ? "تشمل التمييز الإلزامي بين النشط والمستقبلي غير المفعل (IN04/IN05)، وصفات المنتج فقط (AC01–AC04)، والحالات الفنية فقط (A/B/C)."
                  : "Distinguishes Active vs Future/Inactive (IN04/IN05), Product Master attributes only (AC01–AC04), and Technical states only (A/B/C)."}
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2">
            <button
              type="button"
              onClick={() => setSelectedRefGroup("ALL")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                selectedRefGroup === "ALL"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {isAr ? `الكل (${IFMS_APPROVED_REFERENCE_CODES.length})` : `All (${IFMS_APPROVED_REFERENCE_CODES.length})`}
            </button>
            {refGroups.map(([code, labels]) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedRefGroup(code)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                  selectedRefGroup === code
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {code} — {isAr ? labels.ar.split("(")[0]?.trim() : labels.en.split("(")[0]?.trim()}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b bg-muted/50 text-muted-foreground">
                  <th className="py-2 px-2.5 text-start">{isAr ? "المجموعة" : "Group"}</th>
                  <th className="py-2 px-2.5 text-start">{isAr ? "الكود" : "Code"}</th>
                  <th className="py-2 px-2.5 text-start">{isAr ? "المسمى بالعربية" : "Arabic Name"}</th>
                  <th className="py-2 px-2.5 text-start">{isAr ? "المسمى بالإنجليزية" : "English Name"}</th>
                  <th className="py-2 px-2.5 text-center">{isAr ? "الحالة" : "Status"}</th>
                  <th className="py-2 px-2.5 text-start">{isAr ? "ملاحظات الضبط" : "Governance Note"}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredRefCodes.map((rc) => (
                  <tr key={`${rc.group_code}-${rc.code}`} className="hover:bg-slate-50/70">
                    <td className="py-2 px-2.5 font-mono font-semibold text-slate-600">
                      {rc.group_code}
                    </td>
                    <td className="py-2 px-2.5 font-mono font-bold text-primary">
                      {rc.code}
                    </td>
                    <td className="py-2 px-2.5 font-medium text-slate-900">
                      {rc.name_ar}
                    </td>
                    <td className="py-2 px-2.5 text-slate-600" dir="ltr">
                      {rc.name_en}
                    </td>
                    <td className="py-2 px-2.5 text-center">
                      <Badge
                        variant={rc.is_active ? "success" : "secondary"}
                        className="text-[10px]"
                      >
                        {isAr ? rc.status_label_ar : rc.status_label_en}
                      </Badge>
                    </td>
                    <td className="py-2 px-2.5 text-[11px] text-slate-500">
                      {isAr ? rc.note_ar ?? rc.authority : rc.note_en ?? rc.authority}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Section 4: Master Data Coding Patterns & Approved Project Types */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <span>
                {isAr
                  ? "أنماط ترميز البيانات الرئيسية المعتمدة (Master Data Coding Patterns)"
                  : "Approved Master Data Coding Patterns"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-muted/50 text-muted-foreground">
                    <th className="py-2 px-2 text-start">{isAr ? "الكيان" : "Entity"}</th>
                    <th className="py-2 px-2 text-start">{isAr ? "النمط المعتمد" : "Approved Format"}</th>
                    <th className="py-2 px-2 text-start">{isAr ? "ضوابط الربط" : "Binding Rules"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {IFMS_MASTER_DATA_PATTERNS.map((p) => (
                    <tr key={p.entity_key}>
                      <td className="py-2 px-2 font-semibold text-slate-900">
                        {isAr ? p.entity_ar : p.entity_en}
                      </td>
                      <td className="py-2 px-2 font-mono">
                        <span className="inline-block rounded bg-slate-900 text-white px-2 py-0.5 text-[11px] font-bold">
                          {p.pattern_example}
                        </span>
                        {p.rejected_pattern && (
                          <span className="block text-[10px] text-rose-600 mt-0.5">
                            ✕ {p.rejected_pattern}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-[11px] text-slate-600">
                        {isAr ? p.note_ar : p.note_en}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Info className="h-4 w-4 text-primary" />
              <span>
                {isAr
                  ? "أنواع المشروعات المعتمدة والربط الإلزامي بالأنشطة (Updates 3, 94–98)"
                  : "Approved Project Types & Mandatory Activity Linkage (Updates 3, 94–98)"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-muted/50 text-muted-foreground">
                    <th className="py-2 px-2 text-start">{isAr ? "الكود" : "Code"}</th>
                    <th className="py-2 px-2 text-start">{isAr ? "نوع المشروع (عربي / EN)" : "Project Type"}</th>
                    <th className="py-2 px-2 text-center">{isAr ? "النشاط الإلزامي" : "Mandatory Activity"}</th>
                    <th className="py-2 px-2 text-center">{isAr ? "لاحقة الكود" : "Suffix"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {IFMS_APPROVED_PROJECT_TYPES.map((pt, i) => (
                    <tr key={i}>
                      <td className="py-2 px-2 font-mono font-bold text-primary">
                        {pt.code ?? (isAr ? "قيد الترميز" : "Pending")}
                      </td>
                      <td className="py-2 px-2">
                        <span className="font-semibold text-slate-900 block">
                          {pt.name_ar}
                        </span>
                        <span className="text-[10.5px] text-slate-500" dir="ltr">
                          {pt.name_en}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center font-mono">
                        {pt.mandatory_activity_code ? (
                          <Badge className="bg-orange-100 text-orange-900 border-orange-200 hover:bg-orange-100">
                            {pt.mandatory_activity_code}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-mono text-[11px]">
                        {pt.project_code_suffix ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-800">
                            -{pt.project_code_suffix}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-[11px] text-amber-950 leading-relaxed">
              {isAr
                ? "تنبيه حوكمة (Updates 93–98): اختيار نوع المشروع أو النشاط لا يؤدي إلى رسملة تلقائية؛ يخضع الاعتراف كأصل غير ملموس لتقييم مستقل وفق السياسة المحاسبية المعتمدة. مشروعات التطوير (-DEV) ترتبط إلزامياً بالمشروع الأصلي (-PREP) عبر Original Project Reference ويُمنع ربط تطوير بتطوير."
                : "Governance Control (Updates 93–98): Project Type / Activity never triggers automatic capitalization. Enhancement projects (-DEV) require an Original Project Reference to a -PREP project (no circular DEV→DEV links)."}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
