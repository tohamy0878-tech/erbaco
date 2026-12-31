/**
 * IFMS AUTHORITATIVE COST CENTERS, ACTIVITIES & ANALYTICAL DIMENSIONS MODEL
 * -----------------------------------------------------------------------------
 * Sources (IFMS Antigravity Design Package v0.1 — 26 December 2026):
 * - 02_Cost_Centers_Activities_Analytical_Dimensions_Approved_Reference.pdf
 *     (FINAL_RECONCILED 17-Dec-2026, SHA-256: 79422c33e0879e6db373adf33fa5205144b3919b12f9b6e5afe5593522d03bd7)
 * - 03_Analytical_Dimension_Rules_F13_Rev7.docx
 *     (Rev7, 22-Dec-2026, SHA-256: 9cdc622a6a327b3a193839786946b5956ae2b549d57a7d35f2cdfd78f2c6a93e)
 * - 04_Activity_Dimension_Matrix_F13_Rev7_1.xlsx
 *     (Rev7.1, 22-Dec-2026, SHA-256: 658bdf61fa47640f50d6075f9669eced137859f56d95f3ac20f04d73eafdb4a4)
 * - 05_Project_Reference_Register_v115_Update123.xlsx
 *     (Updates 1–22, 88–101, SHA-256: 9a7f8e3139c5edf09bc5f8b928503dc9a2fae486b098339f56a1a0620c6d3ae9)
 *
 * Non-Negotiable Governance Controls:
 * 1. Exactly 10 independent main Cost Centers (01–10); NO sub-cost-centers permitted.
 * 2. Activity is an independent analytical dimension linked ONLY to executing Cost Centers (01–04).
 * 3. Centers 05–10 have NO approved sub-activities; costs post directly to the cost center level.
 * 4. Design 3 (Mixed Design): unified core analytical dimensions + specialized dimensions when applicable.
 * 5. Zero invented codes, statuses, activities, dimensions, or dummy defaults.
 */

export type DimensionRequirement = "mandatory" | "conditional" | "not_applicable";

export type AnalyticalDimensionKey =
  | "activity"
  | "contract"
  | "school"
  | "academic_year"
  | "event"
  | "course_type"
  | "course"
  | "customer"
  | "product_sku"
  | "project"
  | "project_classification"
  | "product_target"
  | "support_type"
  | "inspection_type"
  | "software_asset";

export interface IfmsApprovedCostCenter {
  code: string;
  name_ar: string;
  name_en: string;
  has_activities: boolean;
  activity_codes: string[];
  responsibility_ar: string;
  responsibility_en: string;
  operational_note_ar: string;
  operational_note_en: string;
  authority: string;
}

export interface ActivityDimensionRule {
  dimension: AnalyticalDimensionKey;
  label_ar: string;
  label_en: string;
  requirement: DimensionRequirement;
  condition_ar?: string;
  condition_en?: string;
  authority?: string;
}

export interface IfmsApprovedActivity {
  code: string;
  cost_center_code: string;
  name_ar: string;
  name_en: string;
  purpose_ar: string;
  purpose_en: string;
  authority: string;
  dimensions: ActivityDimensionRule[];
}

export interface IfmsReferenceCodeItem {
  group_code: "ST" | "IN" | "RD" | "CT" | "AC" | "PS" | "PURPOSE" | "LAB_STATE";
  group_name_ar: string;
  group_name_en: string;
  code: string;
  name_ar: string;
  name_en: string;
  is_active: boolean;
  status_label_ar: string;
  status_label_en: string;
  note_ar?: string;
  note_en?: string;
  authority: string;
}

export interface IfmsMasterDataCodePattern {
  entity_key: string;
  entity_ar: string;
  entity_en: string;
  pattern_example: string;
  regex_source: string;
  rejected_pattern?: string;
  note_ar: string;
  note_en: string;
  authority: string;
}

export interface IfmsOwnerDecisionRecord {
  id: string;
  date: string;
  status: "APPROVED";
  scope: string;
  title_ar: string;
  title_en: string;
  rule_ar: string;
  rule_en: string;
}

export interface IfmsProjectTypeSpec {
  code: string | null;
  name_ar: string;
  name_en: string;
  mandatory_activity_code: string | null;
  project_code_suffix: "PREP" | "DEV" | null;
  requires_original_project_ref: boolean;
  authority: string;
}

// =============================================================================
// 1. APPROVED 10 INDEPENDENT COST CENTERS (01–10 — STRICTLY NO SUB-CENTERS)
// =============================================================================
export const IFMS_APPROVED_COST_CENTERS: readonly IfmsApprovedCostCenter[] = [
  {
    code: "01",
    name_ar: "التشغيل",
    name_en: "Operations",
    has_activities: true,
    activity_codes: ["101", "102", "103", "104", "105", "106"],
    responsibility_ar:
      "تنفيذ الخدمات والأنشطة التشغيلية للمدارس والأفراد، بما يشمل B2B وB2C والعقود والفعاليات والدورات ومبيعات الأفراد. وتتبع إدارة المشروعات التشغيل تنظيمياً دون إنشاء مركز فرعي.",
    responsibility_en:
      "Executes B2B & B2C operational services for schools and individuals, including contracts, events, courses, and individual sales. Projects Management reports operationally without creating a sub-cost-center.",
    operational_note_ar:
      "تتبعها إدارة المشروعات (Projects Management) تنظيمياً دون تحويلها لمركز تكلفة فرعي.",
    operational_note_en:
      "Projects Management reports operationally here without creating a sub-cost-center.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    code: "02",
    name_ar: "الإدارة التكنولوجية",
    name_en: "Technology Management",
    has_activities: true,
    activity_codes: ["201", "202", "203", "204"],
    responsibility_ar:
      "مسؤولة عن البحث والتطوير والإنتاج والدعم الفني والجودة، وتشمل تحديد مواصفات ومشتريات مكونات المعامل والأطقم التعليمية. ينتقل الإنتاج إلى المخزون أولاً ثم تتولى إدارة التشغيل البيع أو تقديم الخدمة.",
    responsibility_en:
      "Responsible for R&D, Production, Technical Support, and Quality, including lab & educational kit technical specs. Production output transfers to Inventory first before Operations sells or delivers.",
    operational_note_ar:
      "تطوير المنتجات (Product Development) يقع ضمن R&D هنا؛ والمشتريات تُنفذ عبر المشتريات المركزية (Update 2).",
    operational_note_en:
      "Product Development sits inside R&D; procurement executes via Centralized Procurement (Update 2).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 2",
  },
  {
    code: "03",
    name_ar: "تطوير البرمجيات",
    name_en: "Software Development",
    has_activities: true,
    activity_codes: ["301", "302", "303"],
    responsibility_ar:
      "تطوير البرمجيات الداخلية، والمنتجات البرمجية التعليمية المملوكة للشركة، والبرمجيات المخصصة للعملاء بموجب تعاقد.",
    responsibility_en:
      "Develops internal software systems, company-owned educational software products, and custom client software under contract.",
    operational_note_ar:
      "الفصل الصارم بين تكاليف المنتجات المملوكة للشركة وتكاليف البرمجيات المخصصة للعملاء (Update 88).",
    operational_note_en:
      "Strict separation between company-owned software products and custom client software (Update 88).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 88",
  },
  {
    code: "04",
    name_ar: "تطوير المناهج",
    name_en: "Curriculum Development",
    has_activities: true,
    activity_codes: ["401", "402", "403", "404"],
    responsibility_ar:
      "مركز مستقل لتكاليف إعداد وتطوير المناهج التعليمية ومحتوى البرامج التدريبية. تم اعتماد الأنشطة المستقلة 401–404 وفق القرارات 89–90 ومصفوفة F13 Rev7 (OD-01 إلى OD-07).",
    responsibility_en:
      "Independent cost center for educational curriculum & training program content development. Independent activities 401–404 approved per Decisions 89–90 & F13 Rev7 (OD-01–OD-07).",
    operational_note_ar:
      "يبقى مركز تكلفة واحداً مستقلاً؛ الأنشطة 401–404 أبعاد Activity مستقلة وليست مراكز فرعية. ساعات Work Sheet غير المرتبطة بمشروع مسجل تُحمّل على المركز 04 مع Activity إلزامي (OD-06).",
    operational_note_en:
      "Remains one independent cost center; Activities 401–404 are independent Activity dimensions. Unlinked approved Work Sheet hours charge to CC 04 with Activity mandatory (OD-06).",
    authority: "Decisions 89–90, 93–101 & F13 Rev7 (OD-01–OD-07)",
  },
  {
    code: "05",
    name_ar: "المبيعات والتسويق",
    name_en: "Sales & Marketing",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف المبيعات والتسويق. لا توجد أنشطة فرعية معتمدة؛ تُسجل التكاليف على مستوى المركز نفسه.",
    responsibility_en:
      "Independent cost center for Sales & Marketing. No approved sub-activities; costs post directly at cost center level.",
    operational_note_ar:
      "إدارة مستقلة؛ تبقى تكاليفها على المركز دون توزيع تقديري (Update 91).",
    operational_note_en:
      "Independent department; costs stay on center without estimated allocations (Update 91).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 91",
  },
  {
    code: "06",
    name_ar: "الإدارة المالية",
    name_en: "Finance",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف الإدارة المالية والوظائف المالية. لا توجد أنشطة فرعية معتمدة.",
    responsibility_en:
      "Independent cost center for Finance department and financial functions. No approved sub-activities.",
    operational_note_ar:
      "لا تُوزع تكاليف الإدارة المالية تلقائياً على الإدارات المستفيدة (Update 91).",
    operational_note_en:
      "Finance costs are not auto-allocated across other departments (Update 91).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 91",
  },
  {
    code: "07",
    name_ar: "الموارد البشرية",
    name_en: "Human Resources",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف الموارد البشرية. لا توجد أنشطة فرعية معتمدة.",
    responsibility_en:
      "Independent cost center for Human Resources. No approved sub-activities.",
    operational_note_ar:
      "تبقى تكلفة الموارد البشرية على مركزها الأصلي ولا تُوزع تلقائياً (Update 91).",
    operational_note_en:
      "HR costs remain on their original cost center without automatic allocation (Update 91).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 91",
  },
  {
    code: "08",
    name_ar: "الشؤون الإدارية",
    name_en: "Administrative Affairs",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف الشؤون الإدارية والخدمات الإدارية. لا توجد أنشطة فرعية معتمدة.",
    responsibility_en:
      "Independent cost center for Administrative Affairs & shared administrative services. No approved sub-activities.",
    operational_note_ar:
      "تشمل تنظيمياً المشتريات والعقود المركزية والمخازن واللوجستيات المركزية دون إنشاء مراكز تكلفة فرعية.",
    operational_note_en:
      "Operationally encompasses Centralized Procurement & Contracts and Centralized Stores & Logistics without creating sub-cost-centers.",
    authority: "Approved Reference PDF (17-Dec-2026) & Updates 2, 91",
  },
  {
    code: "09",
    name_ar: "تكنولوجيا المعلومات الداخلية",
    name_en: "Internal IT",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف تكنولوجيا المعلومات الداخلية والبنية والأنظمة والدعم الداخلي. لا توجد أنشطة فرعية معتمدة.",
    responsibility_en:
      "Independent cost center for Internal IT infrastructure, systems, and internal support. No approved sub-activities.",
    operational_note_ar:
      "منفصل تماماً عن مركز 02 الإدارة التكنولوجية ولا تُخلط تكاليفهما (Update 91).",
    operational_note_en:
      "Strictly separated from CC 02 Technology Management; costs must never be commingled (Update 91).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 91",
  },
  {
    code: "10",
    name_ar: "الإدارة التنفيذية",
    name_en: "Executive Management",
    has_activities: false,
    activity_codes: [],
    responsibility_ar:
      "مركز مستقل لتكاليف الإدارة التنفيذية. لا توجد أنشطة فرعية معتمدة.",
    responsibility_en:
      "Independent cost center for Executive Management. No approved sub-activities.",
    operational_note_ar:
      "تبقى تكلفة الإدارة التنفيذية على مركزها الأصلي ولا تُوزع تلقائياً (Update 91).",
    operational_note_en:
      "Executive costs remain on CC 10 without automatic allocation (Update 91).",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 91",
  },
];

// =============================================================================
// 2. APPROVED 17 INDEPENDENT ACTIVITIES (101–106, 201–204, 301–303, 401–404)
// =============================================================================
export const IFMS_APPROVED_ACTIVITIES: readonly IfmsApprovedActivity[] = [
  // --- Cost Center 01: Operations ---
  {
    code: "101",
    cost_center_code: "01",
    name_ar: "الحلول المتكاملة (Full Solution)",
    name_en: "Full Solution",
    purpose_ar:
      "تنفيذ الحل المتكامل للمدرسة بموجب عقد، مع تتبع المدرسة والسنة الدراسية.",
    purpose_en:
      "Deliver integrated school solution under contract while tracking School and Academic Year.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "contract", label_ar: "العقد", label_en: "Contract", requirement: "mandatory" },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "mandatory" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "mandatory" },
    ],
  },
  {
    code: "102",
    cost_center_code: "01",
    name_ar: "STEAM Attack",
    name_en: "STEAM Attack",
    purpose_ar: "تنفيذ النشاط وربطه بالعقد والمدرسة والسنة الدراسية.",
    purpose_en: "Execute STEAM Attack program linked to Contract, School, and Academic Year.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "contract", label_ar: "العقد", label_en: "Contract", requirement: "mandatory" },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "mandatory" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "mandatory" },
    ],
  },
  {
    code: "103",
    cost_center_code: "01",
    name_ar: "فعاليات Tech Day",
    name_en: "Tech Day Events",
    purpose_ar: "تتبع الفعالية المحددة وربطها بالمدرسة والسنة الدراسية.",
    purpose_en: "Track specific Tech Day event linked to School and Academic Year.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "event", label_ar: "الفعالية", label_en: "Event", requirement: "mandatory" },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "mandatory" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "mandatory" },
    ],
  },
  {
    code: "104",
    cost_center_code: "01",
    name_ar: "حلول المعامل (Lab Solution)",
    name_en: "Lab Solution",
    purpose_ar:
      "تنفيذ حلول المعامل للمدارس بموجب عقد، مع تتبع المدرسة والسنة الدراسية (يشمل نموذج تأجير معامل STEAM).",
    purpose_en:
      "Deliver school lab solutions under contract tracking School and Academic Year (includes STEAM lab rental model).",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "contract", label_ar: "العقد", label_en: "Contract", requirement: "mandatory" },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "mandatory" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "mandatory" },
    ],
  },
  {
    code: "105",
    cost_center_code: "01",
    name_ar: "الدورات التعليمية للأفراد (B2C)",
    name_en: "Individual Educational Courses (B2C)",
    purpose_ar: "تتبع نوع الدورة والدورة المحددة والعميل الفردي.",
    purpose_en: "Track Course Type (TOT / Student Courses), specific Course, and individual Customer.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "course_type", label_ar: "نوع الدورة (CT01/CT02)", label_en: "Course Type (CT01/CT02)", requirement: "mandatory" },
      { dimension: "course", label_ar: "الدورة", label_en: "Course", requirement: "mandatory" },
      { dimension: "customer", label_ar: "العميل الفردي", label_en: "Customer", requirement: "mandatory" },
    ],
  },
  {
    code: "106",
    cost_center_code: "01",
    name_ar: "مبيعات الأفراد (B2C Sales)",
    name_en: "Individual Sales (B2C Sales)",
    purpose_ar: "تتبع المنتج أو وحدة حفظ المخزون التي تمت مبيعاتها للأفراد.",
    purpose_en: "Track Product / SKU sold to individual retail customers.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "product_sku", label_ar: "المنتج / SKU", label_en: "Product / SKU", requirement: "mandatory" },
    ],
  },

  // --- Cost Center 02: Technology Management ---
  {
    code: "201",
    cost_center_code: "02",
    name_ar: "البحث والتطوير (R&D)",
    name_en: "Research & Development (R&D)",
    purpose_ar:
      "يرتبط العمل بمشروع وتصنيف المشروع (RD01 بحثي / RD02 تطويري). لا يُنشأ كود مستقل لبعد Product Target.",
    purpose_en:
      "Links work to a Project and Project Classification (RD01 Research / RD02 Development). No standalone code is invented for Product Target.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "project", label_ar: "المشروع", label_en: "Project", requirement: "mandatory" },
      {
        dimension: "project_classification",
        label_ar: "تصنيف المشروع (RD01/RD02)",
        label_en: "Project Classification (RD01/RD02)",
        requirement: "mandatory",
      },
      {
        dimension: "product_target",
        label_ar: "المنتج المستهدف (Product Target)",
        label_en: "Product Target",
        requirement: "conditional",
        condition_ar: "عند الانطباق فقط دون اختراع كود مستقل",
        condition_en: "When applicable only; no standalone code invented",
      },
    ],
  },
  {
    code: "202",
    cost_center_code: "02",
    name_ar: "الإنتاج (Production)",
    name_en: "Production",
    purpose_ar:
      "تُتبع تكلفة الإنتاج على مستوى المنتج أو SKU، ثم ينتقل الناتج إلى المخزون أولاً قبل البيع عبر Operations.",
    purpose_en:
      "Tracks production cost per Product / SKU; completed output transfers to Inventory first before Operations sells or delivers.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "product_sku", label_ar: "المنتج / SKU", label_en: "Product / SKU", requirement: "mandatory" },
    ],
  },
  {
    code: "203",
    cost_center_code: "02",
    name_ar: "الدعم الفني (Technical Support)",
    name_en: "Technical Support",
    purpose_ar: "يحدد نوع الدعم (ST01–ST03)، ويضاف العقد أو المنتج عند الحاجة الفعلية.",
    purpose_en:
      "Identifies Support Type (ST01–ST03), attaching Contract or Product only when factually applicable.",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      {
        dimension: "support_type",
        label_ar: "نوع الدعم (ST01–ST03)",
        label_en: "Support Type (ST01–ST03)",
        requirement: "mandatory",
      },
      {
        dimension: "contract",
        label_ar: "العقد",
        label_en: "Contract",
        requirement: "conditional",
        condition_ar: "عند الحاجة الفعلية (مثل ST02)",
        condition_en: "When factually applicable (e.g. ST02)",
      },
      {
        dimension: "product_sku",
        label_ar: "المنتج / SKU",
        label_en: "Product / SKU",
        requirement: "conditional",
        condition_ar: "عند الحاجة الفعلية",
        condition_en: "When factually applicable",
      },
    ],
  },
  {
    code: "204",
    cost_center_code: "02",
    name_ar: "الجودة (Quality)",
    name_en: "Quality",
    purpose_ar: "يحدد نوع الفحص أو التفتيش المرتبط بنشاط الجودة (IN01–IN03 نشط؛ IN04–IN05 مستقبلي غير مفعل).",
    purpose_en:
      "Specifies the Inspection Type (IN01–IN03 active; IN04–IN05 future/inactive).",
    authority: "Approved Reference PDF (17-Dec-2026)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      {
        dimension: "inspection_type",
        label_ar: "نوع الفحص (IN01–IN03 نشط)",
        label_en: "Inspection Type (IN01–IN03 Active)",
        requirement: "mandatory",
      },
    ],
  },

  // --- Cost Center 03: Software Development ---
  {
    code: "301",
    cost_center_code: "03",
    name_ar: "تطوير البرمجيات الداخلية",
    name_en: "Internal Software Development",
    purpose_ar: "تطوير الأنظمة للاستخدام الداخلي، وتتبع مشروع التطوير أو الأصل البرمجي عند الاقتضاء.",
    purpose_en:
      "Develops systems for internal company use, tracking Development Project or Software Asset when applicable.",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 88",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      {
        dimension: "project",
        label_ar: "مشروع التطوير / الأصل البرمجي",
        label_en: "Development Project / Software Asset",
        requirement: "conditional",
        condition_ar: "عند الاقتضاء",
        condition_en: "When applicable",
      },
    ],
  },
  {
    code: "302",
    cost_center_code: "03",
    name_ar: "تطوير المنتجات البرمجية التعليمية",
    name_en: "Educational Software Products",
    purpose_ar: "تطوير منتجات برمجية مملوكة للشركة وتُباع أو تُطرح بترخيص أو اشتراك، وتتبع كل منتج مستقلاً.",
    purpose_en:
      "Develops company-owned educational software products offered for sale, license, or subscription; each product tracked separately.",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 88",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      {
        dimension: "software_asset",
        label_ar: "المنتج البرمجي / الأصل",
        label_en: "Software Product / Asset",
        requirement: "mandatory",
      },
    ],
  },
  {
    code: "303",
    cost_center_code: "03",
    name_ar: "تطوير البرمجيات للعملاء",
    name_en: "Custom Software Development",
    purpose_ar: "تطوير برمجيات مخصصة للعميل بموجب عقد أو مشروع، وتمييزها عن المنتجات المملوكة للشركة.",
    purpose_en:
      "Develops custom client software under a contract or project, segregated from company-owned software products.",
    authority: "Approved Reference PDF (17-Dec-2026) & Update 88",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory" },
      { dimension: "contract", label_ar: "العقد / المشروع", label_en: "Contract / Project", requirement: "mandatory" },
    ],
  },

  // --- Cost Center 04: Curriculum Development (Decisions 89–90 & F13 Rev7 / Rev7.1 OD-01–OD-07) ---
  {
    code: "401",
    cost_center_code: "04",
    name_ar: "إعداد مناهج جديدة",
    name_en: "New Curriculum Development",
    purpose_ar:
      "إعداد منهج تعليمي جديد من البداية. يخضع لقواعد F13 Rev7 (OD-01 إلى OD-07)؛ لا رسملة تلقائية دون استيفاء شروط الاعتراف.",
    purpose_en:
      "Creates a new educational curriculum from scratch. Governed by F13 Rev7 (OD-01–OD-07); no automatic capitalization.",
    authority: "Decisions 89–90, 94–95 & F13 Rev7 (OD-01–OD-07)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory", authority: "Decisions 89–90" },
      {
        dimension: "project",
        label_ar: "المشروع (Project Master)",
        label_en: "Project Master",
        requirement: "conditional",
        condition_ar: "إلزامي فقط للمشروع المستقل المسجل (PRJ-xxxxxx-PREP)؛ غير مطلوب للأعمال المتكررة وتُسجل على مركز 04 (OD-03/OD-06)",
        condition_en: "Mandatory only for separately registered projects (PRJ-xxxxxx-PREP); otherwise charge CC 04 with Activity mandatory (OD-03/OD-06)",
        authority: "OD-03 / Update 97",
      },
      {
        dimension: "school",
        label_ar: "المدرسة",
        label_en: "School",
        requirement: "not_applicable",
        condition_ar: "غير منطبق نهائياً وفق OD-01 — يمنع إنشاء مرجع وهمي أو توزيع على مدارس",
        condition_en: "Strictly Not Applicable per OD-01 — no dummy School or school cost allocation",
        authority: "OD-01",
      },
      {
        dimension: "academic_year",
        label_ar: "السنة الدراسية",
        label_en: "Academic Year",
        requirement: "not_applicable",
        condition_ar: "غير منطبق كبعد إلزامي وفق OD-02 — يمنع الاستنتاج التلقائي أو القيم الافتراضية",
        condition_en: "Not Applicable as mandatory per OD-02 — no automatic inference or dummy value",
        authority: "OD-02",
      },
      {
        dimension: "course",
        label_ar: "مرجع الدورة",
        label_en: "Course Reference",
        requirement: "not_applicable",
        condition_ar: "غير منطبق للأنشطة 401/402 (OD-05)",
        condition_en: "Not Applicable to 401/402 (OD-05)",
        authority: "OD-05",
      },
      {
        dimension: "contract",
        label_ar: "مرجع العقد",
        label_en: "Contract Reference",
        requirement: "not_applicable",
        condition_ar: "لا توجد عقود حالياً للأنشطة 401–404 (OD-07)",
        condition_en: "No current contracts for 401–404 (OD-07)",
        authority: "OD-07",
      },
    ],
  },
  {
    code: "402",
    cost_center_code: "04",
    name_ar: "تطوير مناهج قائمة",
    name_en: "Existing Curriculum Enhancement",
    purpose_ar:
      "مراجعة وتحسين منهج قائم. عند تسجيله كمشروع تطوير يُنشأ بكود مستقل (PRJ-xxxxxx-DEV) مرتبط إلزامياً بمشروع الإعداد الأصلي (Updates 96–98).",
    purpose_en:
      "Reviews and enhances an existing curriculum. Registered enhancement projects use PRJ-xxxxxx-DEV linked to the Original Project Reference (Updates 96–98).",
    authority: "Decisions 89–90, 94–98 & F13 Rev7 (OD-01–OD-07)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory", authority: "Decisions 89–90" },
      {
        dimension: "project",
        label_ar: "المشروع (Project Master)",
        label_en: "Project Master",
        requirement: "conditional",
        condition_ar: "إلزامي فقط للمشروع المسجل (PRJ-xxxxxx-DEV + مرجع المشروع الأصلي)؛ وإلا مركز 04 (OD-03)",
        condition_en: "Mandatory only for registered projects (PRJ-xxxxxx-DEV + Original Project Ref); otherwise CC 04 (OD-03)",
        authority: "OD-03 / Updates 96–98",
      },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-01", condition_en: "Not Applicable per OD-01", authority: "OD-01" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-02", condition_en: "Not Applicable per OD-02", authority: "OD-02" },
      { dimension: "course", label_ar: "مرجع الدورة", label_en: "Course Reference", requirement: "not_applicable", condition_ar: "غير منطبق للأنشطة 401/402", condition_en: "Not Applicable to 401/402", authority: "OD-05" },
      { dimension: "contract", label_ar: "مرجع العقد", label_en: "Contract Reference", requirement: "not_applicable", condition_ar: "لا توجد عقود حالياً (OD-07)", condition_en: "No current contracts (OD-07)", authority: "OD-07" },
    ],
  },
  {
    code: "403",
    cost_center_code: "04",
    name_ar: "إعداد محتوى برامج تدريبية",
    name_en: "Training Program Content Development",
    purpose_ar:
      "إعداد محتوى تدريبي لبرنامج جديد. يلزم مرجع الدورة فقط للمحتوى المخصص لدورة بعينها، ولا يلزم للمحتوى العام القابل لإعادة الاستخدام (Update 100 / OD-05).",
    purpose_en:
      "Develops new training program content. Course Reference is conditional: required only for course-specific content, not general reusable content (Update 100 / OD-05).",
    authority: "Decisions 89–90, 94–100 & F13 Rev7 (OD-01–OD-07)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory", authority: "Decisions 89–90" },
      {
        dimension: "project",
        label_ar: "المشروع (Project Master)",
        label_en: "Project Master",
        requirement: "conditional",
        condition_ar: "إلزامي فقط للمشروع المسجل (PRJ-xxxxxx-PREP)؛ وإلا مركز 04 (OD-03)",
        condition_en: "Mandatory only for registered projects (PRJ-xxxxxx-PREP); otherwise CC 04 (OD-03)",
        authority: "OD-03 / Update 97",
      },
      {
        dimension: "course",
        label_ar: "مرجع الدورة (Course Reference)",
        label_en: "Course Reference",
        requirement: "conditional",
        condition_ar: "إلزامي فقط للمحتوى التدريبي المخصص لدورة محددة وفق خطة/سجل معتمد؛ غير مطلوب للمحتوى العام (OD-05)",
        condition_en: "Required only for course-specific content backed by approved course plan/record; not for general content (OD-05)",
        authority: "Update 100 / OD-05",
      },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-01", condition_en: "Not Applicable per OD-01", authority: "OD-01" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-02", condition_en: "Not Applicable per OD-02", authority: "OD-02" },
      { dimension: "contract", label_ar: "مرجع العقد", label_en: "Contract Reference", requirement: "not_applicable", condition_ar: "لا توجد عقود حالياً (OD-07)", condition_en: "No current contracts (OD-07)", authority: "OD-07" },
    ],
  },
  {
    code: "404",
    cost_center_code: "04",
    name_ar: "تطوير محتوى برامج تدريبية",
    name_en: "Existing Training Content Enhancement",
    purpose_ar:
      "تحديث وتحسين محتوى برنامج تدريبي قائم. يلزم مرجع الدورة فقط للمحتوى المخصص لدورة محددة، ومشروع التطوير المسجل يستخدم PRJ-xxxxxx-DEV مرتبطاً بالمشروع الأصلي.",
    purpose_en:
      "Enhances existing training program content. Course Reference applies only to course-specific content; registered enhancement projects use PRJ-xxxxxx-DEV linked to the Original Project.",
    authority: "Decisions 89–90, 94–100 & F13 Rev7 (OD-01–OD-07)",
    dimensions: [
      { dimension: "activity", label_ar: "النشاط", label_en: "Activity", requirement: "mandatory", authority: "Decisions 89–90" },
      {
        dimension: "project",
        label_ar: "المشروع (Project Master)",
        label_en: "Project Master",
        requirement: "conditional",
        condition_ar: "إلزامي فقط للمشروع المسجل (PRJ-xxxxxx-DEV + مرجع المشروع الأصلي)؛ وإلا مركز 04 (OD-03)",
        condition_en: "Mandatory only for registered projects (PRJ-xxxxxx-DEV + Original Project Ref); otherwise CC 04 (OD-03)",
        authority: "OD-03 / Updates 96–98",
      },
      {
        dimension: "course",
        label_ar: "مرجع الدورة (Course Reference)",
        label_en: "Course Reference",
        requirement: "conditional",
        condition_ar: "إلزامي فقط عند تحسين محتوى مخصص لدورة محددة؛ غير مطلوب للمحتوى العام (OD-05)",
        condition_en: "Required only when enhancing course-specific content; not for general reusable content (OD-05)",
        authority: "Update 100 / OD-05",
      },
      { dimension: "school", label_ar: "المدرسة", label_en: "School", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-01", condition_en: "Not Applicable per OD-01", authority: "OD-01" },
      { dimension: "academic_year", label_ar: "السنة الدراسية", label_en: "Academic Year", requirement: "not_applicable", condition_ar: "غير منطبق وفق OD-02", condition_en: "Not Applicable per OD-02", authority: "OD-02" },
      { dimension: "contract", label_ar: "مرجع العقد", label_en: "Contract Reference", requirement: "not_applicable", condition_ar: "لا توجد عقود حالياً (OD-07)", condition_en: "No current contracts (OD-07)", authority: "OD-07" },
    ],
  },
];

// =============================================================================
// 3. APPROVED REFERENCE CODE SETS (ST, IN, RD, CT, AC, PS, PURPOSE, LAB_STATE)
// =============================================================================
export const IFMS_APPROVED_REFERENCE_CODES: readonly IfmsReferenceCodeItem[] = [
  // Support Type (ST)
  {
    group_code: "ST",
    group_name_ar: "نوع الدعم الفني (Support Type)",
    group_name_en: "Support Type",
    code: "ST01",
    name_ar: "دعم داخلي",
    name_en: "Internal Support",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "ST",
    group_name_ar: "نوع الدعم الفني (Support Type)",
    group_name_en: "Support Type",
    code: "ST02",
    name_ar: "دعم تعاقدي خارجي",
    name_en: "External Contract Support",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "ST",
    group_name_ar: "نوع الدعم الفني (Support Type)",
    group_name_en: "Support Type",
    code: "ST03",
    name_ar: "دعم خارجي عام",
    name_en: "External General Support",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },

  // Inspection Type (IN)
  {
    group_code: "IN",
    group_name_ar: "نوع الفحص والجودة (Inspection Type)",
    group_name_en: "Inspection Type",
    code: "IN01",
    name_ar: "فحص الوارد",
    name_en: "Incoming Inspection",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "IN",
    group_name_ar: "نوع الفحص والجودة (Inspection Type)",
    group_name_en: "Inspection Type",
    code: "IN02",
    name_ar: "فحص ما قبل التسليم",
    name_en: "Pre-Dispatch Inspection",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "IN",
    group_name_ar: "نوع الفحص والجودة (Inspection Type)",
    group_name_en: "Inspection Type",
    code: "IN03",
    name_ar: "فحص المرتجعات الإيجارية",
    name_en: "Rental Return Inspection",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "IN",
    group_name_ar: "نوع الفحص والجودة (Inspection Type)",
    group_name_en: "Inspection Type",
    code: "IN04",
    name_ar: "فحص الجودة أثناء التشغيل",
    name_en: "In-Process Quality Inspection",
    is_active: false,
    status_label_ar: "مستقبلي غير مفعل",
    status_label_en: "Future, Inactive",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "IN",
    group_name_ar: "نوع الفحص والجودة (Inspection Type)",
    group_name_en: "Inspection Type",
    code: "IN05",
    name_ar: "الفحص النهائي للإنتاج",
    name_en: "Final Production Inspection",
    is_active: false,
    status_label_ar: "مستقبلي غير مفعل",
    status_label_en: "Future, Inactive",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },

  // Project Classification (RD)
  {
    group_code: "RD",
    group_name_ar: "تصنيف مشروع R&D (Project Classification)",
    group_name_en: "Project Classification",
    code: "RD01",
    name_ar: "مشروع بحثي — يعالج كمصروف بحث",
    name_en: "Research Project — Research Expense",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    note_ar: "لا يُدمج مع RD02 في قيمة عامة باسم R&D Project.",
    note_en: "Strictly separate from RD02; never merged into a single generic R&D Project value.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "RD",
    group_name_ar: "تصنيف مشروع R&D (Project Classification)",
    group_name_en: "Project Classification",
    code: "RD02",
    name_ar: "مشروع تطوير — الرسملة مشروطة باستيفاء معايير الاعتراف",
    name_en: "Development Project — Capitalization Subject to Recognition Criteria",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    note_ar: "لا يترتب عليه رسملة تلقائية؛ يتطلب استيفاء معايير الاعتراف المحاسبي IAS 38.",
    note_en: "Does not auto-capitalize; subject to independent IAS 38 recognition criteria.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },

  // Course Type (CT)
  {
    group_code: "CT",
    group_name_ar: "نوع الدورة التعليمية (Course Type)",
    group_name_en: "Course Type",
    code: "CT01",
    name_ar: "تدريب المدربين (TOT)",
    name_en: "Training of Trainers (TOT)",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "CT",
    group_name_ar: "نوع الدورة التعليمية (Course Type)",
    group_name_en: "Course Type",
    code: "CT02",
    name_ar: "دورات الطلاب",
    name_en: "Student Courses",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },

  // Product Accounting Classification (AC) — Product Master attribute only
  {
    group_code: "AC",
    group_name_ar: "التصنيف المحاسبي للمنتج (Product Master فقط)",
    group_name_en: "Product Accounting Classification (Product Master Only)",
    code: "AC01",
    name_ar: "مخزون",
    name_en: "Inventory",
    is_active: true,
    status_label_ar: "صفة منتج",
    status_label_en: "Product Attribute",
    note_ar: "صفة محاسبية داخل سجل المنتج وليست مركز تكلفة أو نشاطاً.",
    note_en: "Accounting attribute in Product Master — NOT a cost center or activity.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "AC",
    group_name_ar: "التصنيف المحاسبي للمنتج (Product Master فقط)",
    group_name_en: "Product Accounting Classification (Product Master Only)",
    code: "AC02",
    name_ar: "أصل ثابت",
    name_en: "Fixed Asset",
    is_active: true,
    status_label_ar: "صفة منتج",
    status_label_en: "Product Attribute",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "AC",
    group_name_ar: "التصنيف المحاسبي للمنتج (Product Master فقط)",
    group_name_en: "Product Accounting Classification (Product Master Only)",
    code: "AC03",
    name_ar: "مستهلكات / مصروف",
    name_en: "Consumables / Expense",
    is_active: true,
    status_label_ar: "صفة منتج",
    status_label_en: "Product Attribute",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "AC",
    group_name_ar: "التصنيف المحاسبي للمنتج (Product Master فقط)",
    group_name_en: "Product Accounting Classification (Product Master Only)",
    code: "AC04",
    name_ar: "تكلفة بضاعة مباعة (نتيجة محاسبية عند البيع)",
    name_en: "Cost of Goods Sold (Accounting Outcome on Sale)",
    is_active: true,
    status_label_ar: "نتيجة عند البيع",
    status_label_en: "Sale Outcome",
    note_ar: "AC04 نتيجة محاسبية عند البيع وليست تصنيفاً لرصيد مخزوني.",
    note_en: "Accounting outcome upon sale, not an inventory balance classification.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },

  // School_Academic_Year Participation Status (PS) — Update 18
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS01",
    name_ar: "مخططة",
    name_en: "Planned",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS02",
    name_ar: "نشطة",
    name_en: "Active",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS03",
    name_ar: "متوقفة مؤقتاً",
    name_en: "On Hold",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS04",
    name_ar: "مكتملة",
    name_en: "Completed",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS05",
    name_ar: "ملغاة",
    name_en: "Cancelled",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },
  {
    group_code: "PS",
    group_name_ar: "حالة مشاركة المدرسة بالسنة الدراسية (School_Academic_Year)",
    group_name_en: "School Participation Status (School_Academic_Year)",
    code: "PS06",
    name_ar: "مغلقة",
    name_en: "Closed",
    is_active: true,
    status_label_ar: "نشط",
    status_label_en: "Active",
    authority: "Project Register Update 18 (17-Dec-2026)",
  },

  // Project Purpose (Update 3)
  {
    group_code: "PURPOSE",
    group_name_ar: "غرض المشروع (Project Purpose)",
    group_name_en: "Project Purpose",
    code: "INT",
    name_ar: "داخلي",
    name_en: "Internal",
    is_active: true,
    status_label_ar: "معتمد",
    status_label_en: "Approved",
    authority: "Project Register Update 3 (17-Dec-2026)",
  },
  {
    group_code: "PURPOSE",
    group_name_ar: "غرض المشروع (Project Purpose)",
    group_name_en: "Project Purpose",
    code: "EXT",
    name_ar: "خارجي",
    name_en: "External",
    is_active: true,
    status_label_ar: "معتمد",
    status_label_en: "Approved",
    authority: "Project Register Update 3 (17-Dec-2026)",
  },

  // STEAM Lab Rental Return Technical States (Operational only — NOT Cost Center or Activity)
  {
    group_code: "LAB_STATE",
    group_name_ar: "حالات المعامل المرتجعة الفنية (تشغيلية فقط)",
    group_name_en: "STEAM Lab Return Condition (Operational Only)",
    code: "A",
    name_ar: "جديد",
    name_en: "New",
    is_active: true,
    status_label_ar: "حالة فنية",
    status_label_en: "Technical State",
    note_ar: "حالة فنية/تشغيلية وليست مركز تكلفة أو نشاطاً.",
    note_en: "Operational/technical state only — NOT a cost center or activity.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "LAB_STATE",
    group_name_ar: "حالات المعامل المرتجعة الفنية (تشغيلية فقط)",
    group_name_en: "STEAM Lab Return Condition (Operational Only)",
    code: "B",
    name_ar: "مستعمل وصالح للاستخدام",
    name_en: "Used & Serviceable",
    is_active: true,
    status_label_ar: "حالة فنية",
    status_label_en: "Technical State",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    group_code: "LAB_STATE",
    group_name_ar: "حالات المعامل المرتجعة الفنية (تشغيلية فقط)",
    group_name_en: "STEAM Lab Return Condition (Operational Only)",
    code: "C",
    name_ar: "تالف أو قابل للإصلاح (يستلزم تقريراً فنياً)",
    name_en: "Damaged / Repairable (Technical Report Required)",
    is_active: true,
    status_label_ar: "حالة فنية",
    status_label_en: "Technical State",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
];

// =============================================================================
// 4. APPROVED MASTER DATA CODING PATTERNS
// =============================================================================
export const IFMS_MASTER_DATA_PATTERNS: readonly IfmsMasterDataCodePattern[] = [
  {
    entity_key: "contract",
    entity_ar: "العقد (Contract)",
    entity_en: "Contract",
    pattern_example: "CTR-000001",
    regex_source: "^CTR-\\d{6}$",
    note_ar: "سجل رئيسي واحد لكل عقد؛ يرتبط بالسنوات الدراسية عبر Contract_Academic_Year وبالمشروعات عبر Project_Contract (M:N).",
    note_en: "Single Contract Master record; M:N to Academic Year and Project.",
    authority: "Approved Reference PDF & Updates 8, 101",
  },
  {
    entity_key: "project",
    entity_ar: "المشروع العام (Project)",
    entity_en: "General Project",
    pattern_example: "PRJ-000001",
    regex_source: "^PRJ-\\d{6}$",
    note_ar: "الكود ثابت بعد الإنشاء ولا يعدل (Update 99). لأنواع PT01–PT05.",
    note_en: "Immutable after creation (Update 99). Used for PT01–PT05.",
    authority: "Approved Reference PDF & Update 99",
  },
  {
    entity_key: "project_curriculum_prep",
    entity_ar: "مشروع إعداد مناهج / برامج تدريبية",
    entity_en: "Curriculum / Training Preparation Project",
    pattern_example: "PRJ-000001-PREP",
    regex_source: "^PRJ-\\d{6}-PREP$",
    note_ar: "مشروع إعداد أصلي مرتبط إلزامياً بالنشاط 401 أو 403 (Updates 95–97).",
    note_en: "Original preparation project mandatorily linked to Activity 401 or 403 (Updates 95–97).",
    authority: "Project Register Update 97 (20-Dec-2026)",
  },
  {
    entity_key: "project_curriculum_dev",
    entity_ar: "مشروع تطوير مناهج / برامج تدريبية",
    entity_en: "Curriculum / Training Enhancement Project",
    pattern_example: "PRJ-000002-DEV",
    regex_source: "^PRJ-\\d{6}-DEV$",
    note_ar: "مشروع تطوير مستقل مرتبط إلزامياً بـ Original Project Reference وبالنشاط 402 أو 404؛ يسمح بتعدد مشروعات التطوير لنفس المشروع الأصلي (Updates 96–98).",
    note_en: "Independent enhancement project linked to Original Project Ref & Activity 402/404; multiple DEV projects allowed per PREP project (Updates 96–98).",
    authority: "Project Register Updates 96–98 (20-Dec-2026)",
  },
  {
    entity_key: "product_sku",
    entity_ar: "المنتج / وحدة حفظ المخزون (Product / SKU)",
    entity_en: "Product / SKU",
    pattern_example: "SKU-000001",
    regex_source: "^SKU-\\d{6}$",
    note_ar: "العلاقة Product × Activity متعددة إلى متعددة مع تاريخ سريان؛ لا يُخزن مركز التكلفة كقيمة ثابتة داخل سجل المنتج.",
    note_en: "Product × Activity is M:N with effective date; Cost Center is NEVER stored as a fixed attribute on Product.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    entity_key: "school",
    entity_ar: "المدرسة (School)",
    entity_en: "School",
    pattern_example: "SCH-000001",
    regex_source: "^SCH-\\d{6}$",
    note_ar: "بُعد مستقل عن السنة الدراسية (M:N عبر School_Academic_Year). غير منطبق للأنشطة 401–404 (OD-01).",
    note_en: "Independent from Academic Year (M:N via School_Academic_Year). Not Applicable to 401–404 (OD-01).",
    authority: "Approved Reference PDF & Updates 7, OD-01",
  },
  {
    entity_key: "customer",
    entity_ar: "العميل (Customer)",
    entity_en: "Customer",
    pattern_example: "CUS-000001",
    regex_source: "^CUS-\\d{6}$",
    note_ar: "يُستخدم لتتبع العميل الفردي (B2C) في النشاط 105 والعملاء في الأنشطة التعاقدية.",
    note_en: "Tracks individual B2C customer in Activity 105 and commercial customers.",
    authority: "Approved Reference PDF (17-Dec-2026)",
  },
  {
    entity_key: "course",
    entity_ar: "الدورة التدريبية (Course)",
    entity_en: "Course",
    pattern_example: "CRS-000001",
    regex_source: "^CRS-\\d{6}$",
    note_ar: "إلزامي في النشاط 105، ومشروط في 403/404 للمحتوى المخصص لدورة بعينها فقط (Update 100 / OD-05).",
    note_en: "Mandatory in 105; conditional in 403/404 for course-specific content only (Update 100 / OD-05).",
    authority: "Approved Reference PDF & Update 100 / OD-05",
  },
  {
    entity_key: "academic_year",
    entity_ar: "السنة الدراسية (Academic Year)",
    entity_en: "Academic Year",
    pattern_example: "AY2026-2027",
    regex_source: "^AY\\d{4}-\\d{4}$",
    rejected_pattern: "AY-2026-2027",
    note_ar: "سجل موحد على مستوى الشركة ومستقل عن السنة المالية؛ الصيغة AY-YYYY-YYYY مرفوضة (Update 4). غير إلزامي للأنشطة 401–404 (OD-02).",
    note_en: "Company-wide master independent of fiscal year; AY-YYYY-YYYY is rejected (Update 4). Not Applicable to 401–404 (OD-02).",
    authority: "Project Register Updates 4–16 & OD-02",
  },
];

// =============================================================================
// 5. F13 REV7 / REV7.1 APPROVED OWNER DECISIONS (OD-01 TO OD-07)
// =============================================================================
export const IFMS_F13_OWNER_DECISIONS: readonly IfmsOwnerDecisionRecord[] = [
  {
    id: "OD-01",
    date: "2026-12-21",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "عدم انطباق بُعد المدرسة (School Reference)",
    title_en: "School Reference = Not Applicable",
    rule_ar:
      "بُعد المدرسة غير منطبق على الأنشطة 401–404 على مستويي المشروع والمعاملة (بما في ذلك ساعات العمل والتكاليف). يُمنع إنشاء علاقة Project–School أو توزيع تكلفة على مدارس أو إدخال مدرسة افتراضية/وهمية.",
    rule_en:
      "School Reference is Not Applicable at Project and Transaction levels for Activities 401–404. No Project–School link, school cost allocation, or dummy School value.",
  },
  {
    id: "OD-02",
    date: "2026-12-21",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "عدم إلزامية بُعد السنة الدراسية (Academic Year)",
    title_en: "Academic Year Reference = Not Applicable as Mandatory",
    rule_ar:
      "السنة الدراسية غير مطلوبة كبعد إلزامي للأنشطة 401–404 على مستويي المشروع والمعاملة، ويُمنع استنتاجها من التواريخ أو السنة المالية أو مدة المشروع أو الإطفاء. سجل Academic Year Master يبقى دون تعديل.",
    rule_en:
      "Academic Year is Not Applicable as mandatory for 401–404 at Project or Transaction levels. No inference from dates, fiscal year, duration, or amortization.",
  },
  {
    id: "OD-03",
    date: "2026-12-21",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "مشروطية سجل المشروع (Project Master Conditional)",
    title_en: "Project Master = Conditional",
    rule_ar:
      "إلزامي فقط للأعمال المنفذة ضمن مشروع مستقل مسجل ومعاملاته المرتبطة. أما الأعمال المتكررة/الصغيرة غير المسجلة كمشروع فتُسجل على مركز التكلفة المسؤول (04) مع بقاء Activity إلزامياً؛ ويُمنع إنشاء مشروع وهمي.",
    rule_en:
      "Mandatory only for separately registered projects and related time/cost records. Ongoing/minor recurring work posts to responsible Cost Center (04) with Activity mandatory; no dummy project.",
  },
  {
    id: "OD-04",
    date: "2026-12-22",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "وحدة المشروع متعدد المدارس/السنوات",
    title_en: "Single Project Across Multiple Schools/Years",
    rule_ar:
      "يظل المشروع المستقل الواحد مشروعاً واحداً حتى لو خدم أكثر من مدرسة أو سنة دراسية؛ لا يُقسّم المشروع لمجرد تعدد المدارس أو السنوات.",
    rule_en:
      "One separately registered project remains one project even when serving multiple schools or academic years; never split solely due to school/year multiplicity.",
  },
  {
    id: "OD-05",
    date: "2026-12-22",
    status: "APPROVED",
    scope: "Activities 403–404 (CC 04)",
    title_ar: "مشروطية مرجع الدورة (Course Reference)",
    title_en: "Course Reference = Course-Specific Content Only",
    rule_ar:
      "يلزم مرجع الدورة فقط للأنشطة 403/404 عندما يكون المحتوى التدريبي مخصصاً لدورة بعينها تدعمها خطة/سجل معتمد؛ ولا يلزم للمحتوى العام أو للأنشطة 401/402. صفة المحتوى لا تحسم وحدها المصروف مقابل الرسملة.",
    rule_en:
      "Required for 403/404 only for course-specific training content backed by an approved course plan/record; not required for general content or 401/402. Content type alone does not decide expense vs capitalization.",
  },
  {
    id: "OD-06",
    date: "2026-12-22",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "توجيه ساعات Work Sheet لمركز التكلفة 04",
    title_en: "Work Sheet Hour Routing to Project vs CC 04",
    rule_ar:
      "ساعات Work Sheet المعتمدة المحددة لمشروع مسجل تُحمّل على المشروع؛ والساعات غير المحددة لمشروع تُحمّل على مركز تكلفة 04 مع Activity إلزامي. لا تقسيم مباشر/غير مباشر هنا ولا بُعد جديد، مع حفظ مطابقة (الأصلي = الموزع + غير الموزع).",
    rule_en:
      "Project-identifiable approved Work Sheet hours charge to the project; unlinked hours charge to CC 04 with Activity mandatory. No direct/indirect split or new dimension; Original Labor = Distributed + Undistributed preserved.",
  },
  {
    id: "OD-07",
    date: "2026-12-22",
    status: "APPROVED",
    scope: "Activities 401–404 (CC 04)",
    title_ar: "عدم انطباق العقود حالياً (Contract Reference)",
    title_en: "Contract Reference = Not Applicable Currently",
    rule_ar:
      "لا توجد عقود حالياً لأنشطة تطوير المناهج والمحتوى التدريبي 401–404؛ لذلك لا يُستخدم Contract Reference أو Project_Contract لها حالياً، ويعاد التقييم بإجراء تغيير معتمد فقط إذا نشأ عقد فعلي.",
    rule_en:
      "No current contracts exist for 401–404; Contract Reference / Project_Contract is not used currently. Reassess under change control only if an actual contract arises.",
  },
];

// =============================================================================
// 6. APPROVED PROJECT TYPES (Updates 3, 94, 95)
// =============================================================================
export const IFMS_APPROVED_PROJECT_TYPES: readonly IfmsProjectTypeSpec[] = [
  {
    code: "PT01",
    name_ar: "مشروع بحث وتطوير (R&D)",
    name_en: "R&D",
    mandatory_activity_code: null,
    project_code_suffix: null,
    requires_original_project_ref: false,
    authority: "Project Register Update 3",
  },
  {
    code: "PT02",
    name_ar: "تطوير برمجيات داخلية",
    name_en: "Internal Software Development",
    mandatory_activity_code: null,
    project_code_suffix: null,
    requires_original_project_ref: false,
    authority: "Project Register Update 3",
  },
  {
    code: "PT03",
    name_ar: "تطوير منتج برمجي تعليمي",
    name_en: "Educational Software Product Development",
    mandatory_activity_code: null,
    project_code_suffix: null,
    requires_original_project_ref: false,
    authority: "Project Register Update 3",
  },
  {
    code: "PT04",
    name_ar: "تطوير برمجيات مخصصة للعملاء",
    name_en: "Custom Software Development",
    mandatory_activity_code: null,
    project_code_suffix: null,
    requires_original_project_ref: false,
    authority: "Project Register Update 3",
  },
  {
    code: "PT05",
    name_ar: "أخرى",
    name_en: "Other",
    mandatory_activity_code: null,
    project_code_suffix: null,
    requires_original_project_ref: false,
    authority: "Project Register Update 3",
  },
  // Approved Curriculum & Training Project Types (Updates 94–97 — no PTxx code invented prior to coding-pattern approval)
  {
    code: null,
    name_ar: "مشروع إعداد مناهج تعليمية",
    name_en: "Educational Curriculum Preparation Project",
    mandatory_activity_code: "401",
    project_code_suffix: "PREP",
    requires_original_project_ref: false,
    authority: "Updates 94–97 (Mandatory link ↔ Activity 401)",
  },
  {
    code: null,
    name_ar: "مشروع تطوير مناهج تعليمية",
    name_en: "Educational Curriculum Enhancement Project",
    mandatory_activity_code: "402",
    project_code_suffix: "DEV",
    requires_original_project_ref: true,
    authority: "Updates 94–98 (Mandatory link ↔ Activity 402 + Original Project Ref)",
  },
  {
    code: null,
    name_ar: "مشروع إعداد برامج تدريبية",
    name_en: "Training Program Preparation Project",
    mandatory_activity_code: "403",
    project_code_suffix: "PREP",
    requires_original_project_ref: false,
    authority: "Updates 94–97, 100 (Mandatory link ↔ Activity 403)",
  },
  {
    code: null,
    name_ar: "مشروع تطوير برامج تدريبية",
    name_en: "Training Program Enhancement Project",
    mandatory_activity_code: "404",
    project_code_suffix: "DEV",
    requires_original_project_ref: true,
    authority: "Updates 94–98, 100 (Mandatory link ↔ Activity 404 + Original Project Ref)",
  },
];

// =============================================================================
// 7. HELPER & VALIDATION UTILITIES (GOVERNANCE ENFORCEMENT)
// =============================================================================

export const IFMS_APPROVED_COST_CENTER_CODES = new Set(
  IFMS_APPROVED_COST_CENTERS.map((c) => c.code)
);

export function getIfmsCostCenterByCode(
  code: string | null | undefined
): IfmsApprovedCostCenter | undefined {
  if (!code) return undefined;
  const normalized = code.trim().padStart(2, "0");
  return IFMS_APPROVED_COST_CENTERS.find(
    (c) => c.code === code.trim() || c.code === normalized
  );
}

export function getIfmsActivitiesForCostCenter(
  costCenterCode: string | null | undefined
): IfmsApprovedActivity[] {
  const cc = getIfmsCostCenterByCode(costCenterCode);
  if (!cc) return [];
  return IFMS_APPROVED_ACTIVITIES.filter(
    (a) => a.cost_center_code === cc.code
  );
}

export function getIfmsActivityByCode(
  activityCode: string | null | undefined
): IfmsApprovedActivity | undefined {
  if (!activityCode) return undefined;
  return IFMS_APPROVED_ACTIVITIES.find((a) => a.code === activityCode.trim());
}

export function isValidAcademicYearCode(code: string): boolean {
  const m = /^AY(\d{4})-(\d{4})$/.exec(code.trim());
  if (!m) return false;
  return Number(m[2]) === Number(m[1]) + 1;
}

export interface ActivityDimensionCheckInput {
  account_code?: string | null;
  cost_center_code?: string | null;
  activity_code?: string | null;
  school_code?: string | null;
  academic_year_code?: string | null;
  contract_code?: string | null;
  course_code?: string | null;
  project_code?: string | null;
  support_type_code?: string | null;
  inspection_type_code?: string | null;
  project_classification_code?: string | null;
  course_type_code?: string | null;
  product_sku?: string | null;
  is_course_specific_training?: boolean;
  is_registered_project?: boolean;
}

export const IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST = {
  always_allowed_prefixes: ["4", "5"] as const,
  wip_account_code: "120403" as const,
  wip_allowed_activity_code: "202" as const,
  entitlement_exact_accounts: ["110109", "110201"] as const,
  entitlement_cip_detail_prefix: "1103" as const,
  blocked_cip_parent_accounts: ["1103", "110301", "110302"] as const,
} as const;

export interface ActivityDimensionCheckResult {
  valid: boolean;
  errors_ar: string[];
  errors_en: string[];
  warnings_ar: string[];
  warnings_en: string[];
}

/**
 * Validates analytical dimension combinations strictly against the approved
 * IFMS Reference PDF (17-Dec-2026) and F13 Rev7/Rev7.1 (OD-01–OD-07),
 * including:
 *   1. Account-class guard for Activities 101–404 (4xxx/5xxx + explicit whitelist only).
 *   2. Rejection of any Activity without an executing Cost Center (01–04).
 *   3. Hard blocking enforcement of OD-02 (Academic Year prohibited on 401–404).
 */
export function validateIfmsActivityDimensions(
  input: ActivityDimensionCheckInput
): ActivityDimensionCheckResult {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];
  const warnings_ar: string[] = [];
  const warnings_en: string[] = [];

  const rawCc = input.cost_center_code?.trim() ?? "";
  const rawAct = input.activity_code?.trim() ?? "";
  const rawAccount = input.account_code?.trim() ?? "";

  const cc = getIfmsCostCenterByCode(rawCc || null);
  const act = getIfmsActivityByCode(rawAct || null);

  if (rawCc && !cc) {
    errors_ar.push(
      `كود مركز التكلفة (${rawCc}) غير موجود ضمن مراكز التكلفة العشرة المعتمدة (01–10).`
    );
    errors_en.push(
      `Cost Center code (${rawCc}) is not among the 10 approved Cost Centers (01–10).`
    );
  }

  if (rawAct && !act) {
    errors_ar.push(`كود النشاط (${rawAct}) غير موجود ضمن الأنشطة الـ 17 المعتمدة.`);
    errors_en.push(`Activity code (${rawAct}) is not among the 17 approved activities.`);
  }

  // Guard #2: Reject Activity whenever cost_center_code is empty / null
  if (rawAct && !rawCc) {
    errors_ar.push(
      `مخالف لقاعدة ارتباط النشاط بمركز التكلفة: يُمنع إدخال النشاط (${rawAct}) دون تحديد مركز التكلفة التنفيذي المرتبط به (01–04).`
    );
    errors_en.push(
      `Missing Cost Center Violation: Activity (${rawAct}) cannot be posted without specifying its executing Cost Center (01–04).`
    );
  }

  if (cc && !cc.has_activities && act) {
    errors_ar.push(
      `مركز التكلفة ${cc.code} (${cc.name_ar}) لا توجد له أنشطة فرعية معتمدة؛ تُسجل التكاليف على مستوى المركز فقط.`
    );
    errors_en.push(
      `Cost Center ${cc.code} (${cc.name_en}) has no approved sub-activities; post directly at cost center level.`
    );
  }

  if (cc && act && act.cost_center_code !== cc.code) {
    errors_ar.push(
      `النشاط ${act.code} (${act.name_ar}) يتبع مركز التكلفة ${act.cost_center_code} وليس المركز ${cc.code}.`
    );
    errors_en.push(
      `Activity ${act.code} (${act.name_en}) belongs to Cost Center ${act.cost_center_code}, not ${cc.code}.`
    );
  }

  // Guard #1: Account-Class Activity Guard (101–404 restricted to 4xxx/5xxx + explicit whitelist only)
  if (act && rawAccount) {
    const isRevOrExp = rawAccount.startsWith("4") || rawAccount.startsWith("5");
    if (!isRevOrExp) {
      if (rawAccount === IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.wip_account_code) {
        if (act.code !== IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.wip_allowed_activity_code) {
          errors_ar.push(
            `مخالف لحاجز فئة الحساب (120403 WIP): يُسمح بربط الحساب 120403 حصراً بالنشاط 202 (الإنتاج — مركز 02) وليس بالنشاط ${act.code}.`
          );
          errors_en.push(
            `Account-Class Guard Violation (120403 WIP): Account 120403 is strictly restricted to Activity 202 (Production — CC 02), not Activity ${act.code}.`
          );
        }
      } else if (
        (IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.blocked_cip_parent_accounts as readonly string[]).includes(
          rawAccount
        )
      ) {
        errors_ar.push(
          `مخالف لحاجز فئة الحساب (W-02/W-06): الحساب ${rawAccount} حساب أب غير قابل للترحيل ضمن 1103؛ يُسمح بالربط فقط على حسابات 1103* التفصيلية المعتمدة.`
        );
        errors_en.push(
          `Account-Class Guard Violation (W-02/W-06): ${rawAccount} is a non-postable parent CIP account; only approved detail 1103* accounts are permitted.`
        );
      } else {
        const isWhitelistedExact = (
          IFMS_ACTIVITY_ACCOUNT_CLASS_WHITELIST.entitlement_exact_accounts as readonly string[]
        ).includes(rawAccount);
        const isWhitelistedCipDetail = /^1103\d{2,}$/.test(rawAccount);
        if (!isWhitelistedExact && !isWhitelistedCipDetail) {
          errors_ar.push(
            `مخالف لحاجز فئة الحساب: يُمنع ربط النشاط ${act.code} (${act.name_ar}) بحساب (${rawAccount}) خارج فئتي الإيرادات والمصروفات (4xxx/5xxx)؛ الاستثناءات البيضاء المعتمدة محصورة في 120403 (مع النشاط 202 فقط)، و110109 و110201 وتفصيلي 1103* عند الاستحقاق المعتمد.`
          );
          errors_en.push(
            `Account-Class Activity Guard Violation: Activity ${act.code} (${act.name_en}) cannot be linked to account (${rawAccount}) outside 4xxx/5xxx; approved whitelist exceptions are strictly 120403 (Activity 202 only), 110109, 110201, and detail 1103* upon approved entitlement.`
          );
        }
      }
    }
  }

  if (input.academic_year_code && !isValidAcademicYearCode(input.academic_year_code)) {
    errors_ar.push(
      `صيغة السنة الدراسية (${input.academic_year_code}) غير صحيحة؛ النمط المعتمد هو AY2026-2027 (صيغة AY-YYYY-YYYY مرفوضة وفق Update 4).`
    );
    errors_en.push(
      `Invalid Academic Year format (${input.academic_year_code}); approved pattern is AY2026-2027 (AY-YYYY-YYYY is rejected per Update 4).`
    );
  }

  if (input.inspection_type_code && (input.inspection_type_code === "IN04" || input.inspection_type_code === "IN05")) {
    errors_ar.push(
      `كود الفحص ${input.inspection_type_code} مصنف «مستقبلي غير مفعل» ولا يُستخدم حالياً (المفعل فقط: IN01–IN03).`
    );
    errors_en.push(
      `Inspection Type ${input.inspection_type_code} is Future/Inactive and cannot be used currently (active: IN01–IN03).`
    );
  }

  if (act && ["401", "402", "403", "404"].includes(act.code)) {
    if (input.school_code?.trim()) {
      errors_ar.push(
        `مخالف لقرار OD-01: بُعد المدرسة غير منطبق للأنشطة 401–404 ولا يجوز ربطها بمدرسة أو قيمة افتراضية.`
      );
      errors_en.push(
        `OD-01 Violation: School Reference is Not Applicable for Activities 401–404; no School or dummy value permitted.`
      );
    }
    // Guard #3: Upgraded OD-02 from warning to hard blocking error (valid = false)
    if (input.academic_year_code?.trim()) {
      errors_ar.push(
        `مخالف لقرار OD-02 (خطأ مانع): يُمنع ربط السنة الدراسية (${input.academic_year_code.trim()}) بالأنشطة 401–404 أو فرضها أو استنتاجها تلقائياً.`
      );
      errors_en.push(
        `OD-02 Blocking Violation: Academic Year (${input.academic_year_code.trim()}) is strictly prohibited on Activities 401–404; do not attach, infer, or default.`
      );
    }
    if (input.contract_code?.trim()) {
      errors_ar.push(
        `مخالف لقرار OD-07: لا توجد عقود حالياً للأنشطة 401–404 ولا يُستخدم مرجع العقد لها في الوضع الحالي.`
      );
      errors_en.push(
        `OD-07 Violation: No current contracts exist for Activities 401–404; Contract Reference is not used currently.`
      );
    }
    if ((act.code === "401" || act.code === "402") && input.course_code?.trim()) {
      errors_ar.push(
        `مخالف لقرار OD-05: مرجع الدورة غير منطبق للأنشطة 401 و402.`
      );
      errors_en.push(
        `OD-05 Violation: Course Reference is Not Applicable for Activities 401 and 402.`
      );
    }
    if (
      (act.code === "403" || act.code === "404") &&
      input.is_course_specific_training &&
      !input.course_code?.trim()
    ) {
      errors_ar.push(
        `مطلوب وفق Update 100 / OD-05: المحتوى التدريبي المخصص لدورة محددة يتطلب تحديد مرجع الدورة (CRS-000001).`
      );
      errors_en.push(
        `Required per Update 100 / OD-05: Course-specific training content requires a Course Reference (CRS-000001).`
      );
    }
    if (input.is_registered_project && !input.project_code?.trim()) {
      errors_ar.push(
        `مطلوب وفق OD-03: العمل المنفذ ضمن مشروع مستقل مسجل يتطلب تحديد Project Master.`
      );
      errors_en.push(
        `Required per OD-03: Separately registered project work requires a Project Master reference.`
      );
    }
  }

  return {
    valid: errors_ar.length === 0,
    errors_ar,
    errors_en,
    warnings_ar,
    warnings_en,
  };
}

// =============================================================================
// 8. STRUCTURED JOURNAL LINE ANALYTICAL DIMENSION TAG SERIALIZER / PARSER
//    Preserves clean backward compatibility with `journal_entry_lines.description`
//    while providing structured Activity + Analytical Dimension badges everywhere!
// =============================================================================
export interface ParsedLineDimensions {
  cleanDescription: string;
  activityCode?: string;
  schoolCode?: string;
  academicYear?: string;
  contractCode?: string;
  courseCode?: string;
  courseType?: string;
  supportType?: string;
  inspectionType?: string;
  projectClassification?: string;
  productSku?: string;
}

const IFMS_TAG_REGEX = /\s*\[IFMS:([^\]]+)\]\s*$/;

export function formatLineWithIfmsDimensions(
  baseDescription: string,
  dims: Omit<ParsedLineDimensions, "cleanDescription">
): string {
  const clean = baseDescription.replace(IFMS_TAG_REGEX, "").trim();
  const parts: string[] = [];
  if (dims.activityCode?.trim()) parts.push(`ACT=${dims.activityCode.trim()}`);
  if (dims.schoolCode?.trim()) parts.push(`SCH=${dims.schoolCode.trim()}`);
  if (dims.academicYear?.trim()) parts.push(`AY=${dims.academicYear.trim()}`);
  if (dims.contractCode?.trim()) parts.push(`CTR=${dims.contractCode.trim()}`);
  if (dims.courseType?.trim()) parts.push(`CT=${dims.courseType.trim()}`);
  if (dims.courseCode?.trim()) parts.push(`CRS=${dims.courseCode.trim()}`);
  if (dims.supportType?.trim()) parts.push(`ST=${dims.supportType.trim()}`);
  if (dims.inspectionType?.trim()) parts.push(`IN=${dims.inspectionType.trim()}`);
  if (dims.projectClassification?.trim()) parts.push(`RD=${dims.projectClassification.trim()}`);
  if (dims.productSku?.trim()) parts.push(`SKU=${dims.productSku.trim()}`);

  if (parts.length === 0) return clean;
  const tag = `[IFMS:${parts.join("|")}]`;
  return clean ? `${clean} ${tag}` : tag;
}

export function parseLineIfmsDimensions(
  rawDescription: string | null | undefined
): ParsedLineDimensions {
  const raw = rawDescription ?? "";
  const match = IFMS_TAG_REGEX.exec(raw);
  if (!match || !match[1]) {
    return { cleanDescription: raw };
  }

  const parsed: ParsedLineDimensions = {
    cleanDescription: raw.replace(IFMS_TAG_REGEX, "").trim(),
  };

  for (const token of match[1].split("|")) {
    const eq = token.indexOf("=");
    if (eq <= 0) continue;
    const key = token.slice(0, eq).trim().toUpperCase();
    const val = token.slice(eq + 1).trim();
    if (!val) continue;
    if (key === "ACT") parsed.activityCode = val;
    else if (key === "SCH") parsed.schoolCode = val;
    else if (key === "AY") parsed.academicYear = val;
    else if (key === "CTR") parsed.contractCode = val;
    else if (key === "CT") parsed.courseType = val;
    else if (key === "CRS") parsed.courseCode = val;
    else if (key === "ST") parsed.supportType = val;
    else if (key === "IN") parsed.inspectionType = val;
    else if (key === "RD") parsed.projectClassification = val;
    else if (key === "SKU") parsed.productSku = val;
  }

  return parsed;
}

export interface JournalLineIfmsServerCheckInput {
  lineNumber: number;
  accountCode: string | null;
  costCenterCode: string | null;
  description?: string | null;
  activityCode?: string | null;
}

export interface JournalLinesIfmsServerCheckResult {
  valid: boolean;
  failedLineNumber: number | null;
  errors_ar: string[];
  errors_en: string[];
}

/**
 * Server-side IFMS validation bridge used by `createJournalEntryAction` to
 * enforce Account-Class Activity Guard, Missing Cost Center Guard, and F13
 * OD-01..OD-07 (including blocking OD-02) consistently with the UI workstation.
 */
export function validateJournalLinesIfmsDimensions(
  lines: readonly JournalLineIfmsServerCheckInput[]
): JournalLinesIfmsServerCheckResult {
  for (const line of lines) {
    const parsed = parseLineIfmsDimensions(line.description);
    const effectiveActivity = line.activityCode?.trim() || parsed.activityCode || null;

    const hasAnyIfmsDimension = Boolean(
      effectiveActivity ||
        line.costCenterCode?.trim() ||
        parsed.schoolCode ||
        parsed.academicYear ||
        parsed.contractCode ||
        parsed.courseCode ||
        parsed.courseType ||
        parsed.supportType ||
        parsed.inspectionType ||
        parsed.projectClassification ||
        parsed.productSku
    );

    if (!hasAnyIfmsDimension) continue;

    const check = validateIfmsActivityDimensions({
      account_code: line.accountCode,
      cost_center_code: line.costCenterCode,
      activity_code: effectiveActivity,
      school_code: parsed.schoolCode ?? null,
      academic_year_code: parsed.academicYear ?? null,
      contract_code: parsed.contractCode ?? null,
      course_code: parsed.courseCode ?? null,
      course_type_code: parsed.courseType ?? null,
      support_type_code: parsed.supportType ?? null,
      inspection_type_code: parsed.inspectionType ?? null,
      project_classification_code: parsed.projectClassification ?? null,
      product_sku: parsed.productSku ?? null,
    });

    if (!check.valid) {
      return {
        valid: false,
        failedLineNumber: line.lineNumber,
        errors_ar: check.errors_ar,
        errors_en: check.errors_en,
      };
    }
  }

  return {
    valid: true,
    failedLineNumber: null,
    errors_ar: [],
    errors_en: [],
  };
}
