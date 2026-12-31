/**
 * IFMS GAP, CONFLICT & OPEN-QUESTIONS REGISTER (LINKED TO G-01–G-53)
 * + STRICTLY NON-POSTING PROTOTYPE VALIDATORS (STAGE v0.1)
 * -----------------------------------------------------------------------------
 * Authoritative References:
 *   - ANTIGRAVITY_MASTER_INSTRUCTIONS_v1.2_2026-12-26.md (§2, §4, §5, §6, §7)
 *   - SHA256_Manifest_Antigravity_Design_Package_v0_1.json (2026-12-27)
 *   - 01_COA_Master_Current.xlsx (407 accounts — sole account authority)
 *   - 02_Cost_Centers_Activities_Analytical_Dimensions_Approved_Reference.pdf
 *   - 03_Analytical_Dimension_Rules_F13_Rev7.docx / 04_..._F13_Rev7_1.xlsx
 *   - IFMS_Unified_Accounting_Posting_Matrix_and_Module_Controls_Rev0_1.xlsx
 *   - IFMS_External_Inventory_Internal_Production_Costing_Design_Rev0_7.xlsx
 *   - IFMS_Payroll_Accounting_and_Cost_Allocation_Design_Rev0_2.xlsx
 *   - IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx
 *   - IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx
 */

import { FINAL_APPROVED_COA } from "@/lib/accounting/final-approved-coa";
import { isValidAcademicYearCode } from "@/lib/accounting/ifms-cost-dimensions";
import { IFMS_COA_CHANGE_REQUEST_ACCOUNTS } from "@/lib/accounting/ifms-coa-change-request";

export type GapSeverity = "critical" | "high" | "medium";
export type GapCategory =
  | "manifest_integrity"
  | "coa_eligibility"
  | "schema_compatibility"
  | "module_boundary"
  | "policy_hold";

export interface IfmsGapConflictRecord {
  id: string;
  category: GapCategory;
  severity: GapSeverity;
  linked_gates: string[];
  source_artifacts: string;
  dependent_module: string;
  title_ar: string;
  title_en: string;
  business_question_ar: string;
  business_question_en: string;
  current_status: string;
  evidence_required_ar: string;
  owner_approver: string;
  implementation_blocked: boolean;
  safe_non_breaking_rule_ar: string;
}

export const IFMS_GAP_CONFLICT_MATRIX: readonly IfmsGapConflictRecord[] = [
  {
    id: "GAP-01",
    category: "manifest_integrity",
    severity: "critical",
    linked_gates: ["G-06", "G-07"],
    source_artifacts:
      "SHA256_Manifest_Antigravity_Design_Package_v0_1.json; IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx; IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx",
    dependent_module: "Governance & Package Integrity",
    title_ar: "اختلاف بصمة SHA-256 لملفين داخل حزمة READINESS_UPDATED عن Manifest",
    title_en: "SHA-256 Manifest Mismatch on 2 Workbooks in READINESS_UPDATED Package",
    business_question_ar:
      "هل الملفان الفعليان داخل الـ ZIP هما النسخة المعتمدة الأحدث ويُطلب إعادة إصدار SHA256_Manifest مطابق لهما قبل أي مرحلة لاحقة؟",
    business_question_en:
      "Are the 2 actual XLSX files in the ZIP the authoritative latest revisions requiring a refreshed SHA256_Manifest?",
    current_status: "CONDITIONALLY APPROVED (v0.2 — IFMS-CDA-2026-12-28-v1.0) – v0.1 AUDIT TRAIL PRESERVED",
    evidence_required_ar:
      "تم تثبيت الاعتماد التصميمي المشروط لـ SHA256_Manifest v0.2 (IFMS-CDA-2026-12-28-v1.0) تحت وضع PROTOTYPE — NON-POSTING مع حفظ بصمتي v0.1 التاريخيتين دون استبدال صامت.",
    owner_approver: "Project Owner / Governance Lead",
    implementation_blocked: false,
    safe_non_breaking_rule_ar:
      "عدم الاستبدال الصامت لأي ملف؛ توثيق البصمتين الفعلية والمسجّلة بشفافية تامة في تقارير التسليم ولوحة الحوكمة.",
  },
  {
    id: "GAP-02",
    category: "coa_eligibility",
    severity: "critical",
    linked_gates: ["G-01", "G-03", "G-13", "G-16", "G-53"],
    source_artifacts:
      "01_COA_Master_Current.xlsx; Unified Matrix (COA-CHK-01/02, COA Detailed Crosscheck)",
    dependent_module: "GL, Fixed Assets, Intangibles, Custody, COGS, Annual Close",
    title_ar: "حسابات نشطة لكن غير قابلة للترحيل (Active = True, Posting Allowed = False)",
    title_en: "Active but Non-Postable COA Accounts Guard (COA-CHK-01/02)",
    business_question_ar:
      "الحسابات 110101 (الأراضي)، 110102 (المباني)، 110104 (السيارات)، 110203/05/06، 110301، 120602، 311501/02، 510202، 550101/03 نشطة ولكنها غير قابلة للترحيل؛ ما الحسابات التفصيلية المعتمدة عند الحاجة لترحيلها؟",
    business_question_en:
      "110101, 110102, 110104, 110203/05/06, 110301, 120602, 311501/02, 510202, 550101/03 are Active yet posting_allowed=False; what approved detail accounts will be used?",
    current_status: "HOLD – BLOCKED FROM POSTING",
    evidence_required_ar:
      "قرار تغيير رسمي مضبوط على 01_COA_Master_Current.xlsx أو اعتماد حسابات فرعية تفصيلية قبل أي ترحيل.",
    owner_approver: "Finance Director / Project Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "فرض شرط (is_active = true AND is_postable = true) في كل طبقة ومنع أي ترحيل أو اقتراح تلقائي لهذه الحسابات.",
  },
  {
    id: "GAP-03",
    category: "schema_compatibility",
    severity: "high",
    linked_gates: ["G-07", "G-44"],
    source_artifacts:
      "supabase/schema/04_cost_accounting.sql; 05_Project_Reference_Register_v115_Update123.xlsx (Update 3)",
    dependent_module: "Project Master / Schema Compatibility",
    title_ar: "فجوة توافق Enum حالة المشروع بين الجدول القائم وقرار Update 3",
    title_en: "Legacy project_status Enum Compatibility Gap vs Update 3",
    business_question_ar:
      "هل تُضاف القيم (draft, planned, closed) إضافياً إلى public.project_status مع الإبقاء على planning للسجلات القائمة دون حذف؟",
    business_question_en:
      "Should draft, planned, and closed be appended via additive ALTER TYPE while keeping legacy 'planning' intact?",
    current_status: "PROPOSED – ADDITIVE MIGRATION READY",
    evidence_required_ar:
      "مراجعة واعتماد التصميم الفني WS-21 لقائمة حالات المشروع النهائية وتوحيد العرض.",
    owner_approver: "Project Owner / Technical Lead",
    implementation_blocked: false,
    safe_non_breaking_rule_ar:
      "استخدام ALTER TYPE ADD VALUE IF NOT EXISTS فقط؛ يُمنع حذف أو إعادة تسمية القيمة القائمة planning.",
  },
  {
    id: "GAP-04",
    category: "schema_compatibility",
    severity: "medium",
    linked_gates: ["G-44"],
    source_artifacts:
      "05_Project_Reference_Register_v115_Update123.xlsx (Updates 3, 94, 95, 97)",
    dependent_module: "Project Master (CC 04 Curriculum & Training)",
    title_ar: "عدم اعتماد أكواد PTxx لأنواع مشروعات تطوير المناهج والبرامج التدريبية الأربعة",
    title_en: "Unassigned PTxx Codes for Approved Curriculum & Training Project Types",
    business_question_ar:
      "تم اعتماد أنواع المشروعات الأربعة ولاحقات الأكواد (-PREP / -DEV) وربطها الإلزامي بـ 401–404 دون اعتماد أكواد PT لها بعد؛ هل ستعتمد أكواد رمزية لاحقاً؟",
    business_question_en:
      "Updates 94–97 approved the 4 curriculum/training project types and -PREP/-DEV suffixes without PTxx codes; will formal codes be issued?",
    current_status: "OPEN – NO INVENTED CODES",
    evidence_required_ar:
      "قرار مالك المشروع بنمط ترميز أنواع المشروعات الأربعة قبل تخصيص أي كود PT.",
    owner_approver: "Project Owner",
    implementation_blocked: false,
    safe_non_breaking_rule_ar:
      "تخزين الاسم المعتمد وربطه الإلزامي بالنشاط (401–404) مع إبقاء حقل الكود null (قيد الترميز) دون اختراع PT06–PT09.",
  },
  {
    id: "GAP-05",
    category: "coa_eligibility",
    severity: "high",
    linked_gates: ["G-16", "G-48", "G-50"],
    source_artifacts:
      "01_COA_Master_Current.xlsx; IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx (PFA-02..05)",
    dependent_module: "Fixed Assets & Intangibles",
    title_ar: "عدم وجود مجمعات إهلاك تفصيلية في COA لكل فئات الأصول الثابتة عدا 11019007 و11019008",
    title_en: "PPE Accumulated Depreciation Detail Gap Beyond 11019007 & 11019008",
    business_question_ar:
      "تحت مجمع الإهلاك 110190 (غير قابل للترحيل) يوجد فقط 11019007 و11019008؛ كيف يُرحّل إهلاك الآلات 110103 والأثاث 110105 والحاسبات 110106 والمعدات المكتبية 110107؟",
    business_question_en:
      "Under non-postable 110190, only 11019007 and 11019008 exist; which postable accumulated depreciation accounts apply to 110103/110105/110106/110107?",
    current_status:
      "FA-001 CFO CLOSED IN PROTOTYPE (110103 + 11019008/550107; RESALE ON 120405/04) – BASE 407 COA UNCHANGED",
    evidence_required_ar:
      "اعتماد المدير المالي لـ FA-001 (CFO-FA-001-2026-12-29): ربط معدات المعامل للاستخدام/التأجير بـ 110103 والإهلاك بـ 11019008/550107 مع الأبعاد (101/104) وفصل البيع على 120405/120404 عند التسليم؛ مع إبقاء ملحق 11019002/04/05/06 ودليل الـ 407 دون تعديل حي.",
    owner_approver: "Finance Director / Project Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "عدم اختراع 11019001..11019006؛ منع ترحيل الإهلاك للفئات غير المحسومة حتى اعتماد الحساب المقابل.",
  },
  {
    id: "GAP-06",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-08", "G-25", "G-26", "G-27"],
    source_artifacts:
      "IFMS_Payroll_Accounting_and_Cost_Allocation_Design_Rev0_2.xlsx (PAY-MAP-04, 07, 08, 14)",
    dependent_module: "Payroll Accounting & Statutory Liabilities",
    title_ar: "تقييد 5403 بالإدارة العامة فقط وتعليق مصروف تأمينات صاحب العمل لباقي المراكز وحسابات البنوك",
    title_en: "Payroll Non-G&A Employer SI Expense (5403 Boundary) & Bank Counterparts",
    business_question_ar:
      "حساب 5403 مقصور على الإدارة العامة (G&A) فقط؛ ما الحسابات التفصيلية لمصروف التأمينات الاجتماعية لصاحب العمل في التشغيل/التكنولوجيا/البرمجيات/المناهج/المبيعات، وما حسابات البنوك الفعلية للصرف؟",
    business_question_en:
      "5403 is strictly G&A; what employer SI expense accounts apply to Operations/Tech/SW/Curriculum/Sales, and which actual bank accounts settle payroll?",
    current_status: "CONDITIONALLY APPROVED (5207/5313 — DESIGN ONLY) – BANK MASTER STILL HOLD",
    evidence_required_ar:
      "تم تثبيت الاعتماد التصميمي المشروط لـ 5207 و5313 وحصر 5403 على CC 06–CC 10 والفصل التحليلي في 220405 (IFMS-CDA-2026-12-28-v1.0)؛ ويبقى Bank Master والاستقطاعات الأخرى تحت HOLD (G-08/G-20).",
    owner_approver: "Finance & HR Owners",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "عدم تعميم 5403 خارج G&A؛ إبقاء قيود الرواتب غير المحسومة معلّقة والاكتفاء بنموذج Work Sheet غير المرحّل.",
  },
  {
    id: "GAP-07",
    category: "module_boundary",
    severity: "critical",
    linked_gates: ["G-09"],
    source_artifacts:
      "IFMS_Payroll_Accounting_and_Cost_Allocation_Design_Rev0_2.xlsx (LAB-03, LAB-04, PAY-MAP-15)",
    dependent_module: "Payroll ↔ Production WIP Costing",
    title_ar: "غياب حساب تسوية/مقاصة العمالة المباشرة (Labor Clearing) للتحميل على 120403 WIP دون ازدواج",
    title_en: "Missing Production Direct Labor Absorption Clearing Account (No Double-Counting)",
    business_question_ar:
      "بعد إثبات الرواتب أولاً على مصروفات الأجور، ما هو حساب التسوية/المقابل المعتمد لتحويل العمالة المباشرة إلى 120403 WIP دون مضاعفة المصروف أو تشويه أرصدة الأجور؟",
    business_question_en:
      "After initial payroll recognition, what approved labor clearing counterpart transfers direct labor into 120403 WIP without double-counting expense?",
    current_status: "PROTOTYPE RULE UPDATED (PAY-009 + SOD-08) – LIVE POSTING HOLD",
    evidence_required_ar:
      "تم تفعيل محاكاة Labor Clearing إلى 120403 بمطابقة Original=Dist+Undist وSOD-08 في وضع PROTOTYPE؛ الترحيل الحي يبقى محجوباً حتى الاعتماد التنفيذي.",
    owner_approver: "Finance & Cost Accounting Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "حظر ترحيل قيد (مدين 120403 / دائن مصروف الرواتب) حتى اعتماد آلية Clearing رسمية.",
  },
  {
    id: "GAP-08",
    category: "module_boundary",
    severity: "critical",
    linked_gates: ["G-10", "G-11", "G-12", "G-13", "G-14", "G-15", "G-24"],
    source_artifacts:
      "IFMS_External_Inventory_Internal_Production_Costing_Design_Rev0_7.xlsx (OD-INV-01..11)",
    dependent_module: "External Inventory Boundary & Internal Production Costing",
    title_ar: "حدود المخزون الخارجي معتمدة (OD-INV-03) بينما التقييم والمزود والـ Overhead والهالك وCOGS معلّقة",
    title_en: "External Inventory Valuation, Vendor Protocol, Overhead Pools, Scrap & COGS Detail",
    business_question_ar:
      "ما المزود/البروتوكول المعتمد للنظام الخارجي، وطريقة تقييم المخزون، ومحركات التكاليف الصناعية غير المباشرة، ومعالجة الهالك غير الطبيعي، وحسابات COGS التفصيلية (510202 غير قابل للترحيل)؟",
    business_question_en:
      "What external vendor/API protocol, valuation method, overhead drivers, scrap policy, and postable COGS accounts (510202 is non-postable) are approved?",
    current_status:
      "INV-011 & INV-013 CONDITIONALLY APPROVED (SIMULATION ONLY — OPTION B) – LIVE POSTING & EXT-01..07 REMAIN HOLD / GATED",
    evidence_required_ar:
      "تُحاكى INV-011 (مدين 120403 / دائن OH_CLEARING_PENDING مع مراجعة المدير المالي للفروق) وINV-013 (مدين 51* تفصيلي / دائن 120404 عند POD فقط دون فاتورة مبدئية أو دفعة مقدمة) في وضع PROTOTYPE — NON-POSTING فقط؛ بينما يبقى الترحيل الحي وEXT-01..EXT-07 (OD-INV-03) وحجب Baseline Freeze / DOC-06 / SIT-UAT قائماً لحين اعتماد السياسات التنفيذية.",
    owner_approver: "Operations, Tech & Finance Owners",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "بناء طبقة استقبال أحداث EXT-01..EXT-07 غير مرحّلة (Prototype) ترفض أي قيد وارد وتمنع التكرار بـ Unique Event ID دون اتصال خارجي حي.",
  },
  {
    id: "GAP-09",
    category: "coa_eligibility",
    severity: "high",
    linked_gates: ["G-17", "G-49"],
    source_artifacts:
      "05_Project_Reference_Register_v115_Update123.xlsx (Update 93, 100); FA/CIP Design (INT-FA-07, PFA-06)",
    dependent_module: "Curriculum Development & Intangible Assets",
    title_ar: "قصر الحساب 11030201 على البرامج والتطبيقات والمنصات ومنع تعميمه على المناهج والمحتوى التعليمي",
    title_en: "11030201 Restricted Strictly to Software/Platforms — Not Curriculum/Content",
    business_question_ar:
      "في حال استيفاء مشروع إعداد منهج أو محتوى تدريبي عام لمعايير الرسملة IAS 38، ما الحساب التفصيلي المعتمد في COA؟",
    business_question_en:
      "If a curriculum or reusable training content project meets IAS 38 capitalization criteria, which approved COA account will hold its CIP/Intangible balance?",
    current_status: "HOLD – PENDING ACCOUNT REQUIREMENT",
    evidence_required_ar:
      "تقييم أهلية الرسملة المستقل + اعتماد حساب تفصيلي جديد عبر تغيير مضبوط على COA عند الحاجة.",
    owner_approver: "Finance Director / Project Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "منع ربط أنشطة 401–404 تلقائياً بالحساب 11030201؛ عدم الرسملة التلقائية لمجرد نوع المشروع أو النشاط.",
  },
  {
    id: "GAP-10",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-34", "G-35", "G-36"],
    source_artifacts:
      "SHA256_Manifest (budget_module_status); Unified Matrix (Budget Module Settings, Budget Control Settings)",
    dependent_module: "Budget Planning & Budgetary Control (Cross-Cutting)",
    title_ar: "تعطيل موديول الموازنة والرقابة الموازنية بقرار المالك (BUDGET_MODULE_ENABLED=FALSE)",
    title_en: "Budget Module & Budgetary Control Strictly Disabled per Owner Directive",
    business_question_ar:
      "متى تُعتمد سياسة الموازنات ونطاقها وشروط التفعيل الستة لإصدار تفويض مستقل بتفعيل التخطيط ثم الرقابة؟",
    business_question_en:
      "When will company budget policy and the 6 activation preconditions be approved for future enablement?",
    current_status: "DISABLED BY OWNER DECISION (HOLD)",
    evidence_required_ar:
      "اعتماد سياسة الموازنات + مرجع موافقة + تاريخ سريان + SIT/UAT منفصل قبل التفعيل.",
    owner_approver: "Project Owner / Executive Management",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "الإبقاء على BUDGET_MODULE_ENABLED=FALSE وBUDGET_CONTROL_ENABLED=FALSE وBUDGET_PLANNING_MODE=DISABLED؛ إبقاء الجداول التاريخية للقراءة فقط واستمرار PR/PO/GL دون تأثر.",
  },
  {
    id: "GAP-11",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-19", "G-37", "G-38", "G-39", "G-40", "G-41", "G-42", "G-43"],
    source_artifacts:
      "Unified Matrix (Revenue to Cash Design, Revenue Evidence Controls REV-EV-01..12); HOLD Register",
    dependent_module: "Revenue Recognition & Accounts Receivable (AR)",
    title_ar: "اعتماد سياسات الاعتراف بالإيراد وضرائب القيمة المضافة والمقدمات والمقابل المتغير ونموذج ECL",
    title_en: "Revenue Recognition Policy, Contract Assets/Liabilities, Tax Rates & ECL Model",
    business_question_ar:
      "ما قواعد الاعتراف بالإيراد (عند نقطة زمنية أم على مدار الزمن) لكل نوع عقد، ونسب الضرائب السارية، ومعالجة التحصيلات غير المخصصة ونموذج الخسائر الائتمانية ECL؟",
    business_question_en:
      "What IFRS 15 timing rules per contract type, statutory tax rates, unallocated cash handling, and ECL model parameters are approved?",
    current_status: "HOLD – POLICY DEPENDENT POSTINGS",
    evidence_required_ar:
      "سياسة إيرادات وضرائب معتمدة + مصفوفة ربط الخدمات بحسابات الإيرادات والالتزامات والضرائب.",
    owner_approver: "Finance Director / Tax Advisor",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "تطوير إدارة العملاء وأدلة التسليم والقبول دون تفعيل قيود اعتراف أو نسب ضرائب مفترضة.",
  },
  {
    id: "GAP-12",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-18", "G-30"],
    source_artifacts:
      "Unified Matrix (Procurement to Pay Design, AP & AR Close Reconciliation); HOLD Register",
    dependent_module: "Accounts Payable (AP) & Procurement-to-Pay",
    title_ar: "دفعات الموردين المقدمة والاستقطاعات الضريبية وحسابات المقاصة الوسيطة غير المحسومة",
    title_en: "AP/AR Unmapped Clearing Accounts, Advances & Withholding Tax Rules",
    business_question_ar:
      "ما الحسابات التفصيلية المعتمدة لدفعات الموردين المقدمة والاستقطاعات الضريبية وحسابات GRNI/المقاصة؟",
    business_question_en:
      "Which detailed COA accounts govern supplier advances, withholding deductions, and GRNI/AP clearing?",
    current_status: "HOLD – POLICY & MAPPING PENDING",
    evidence_required_ar:
      "خرائط الحسابات التفصيلية وسياسة الضرائب والاستقطاعات المعتمدة.",
    owner_approver: "Finance Director",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "تطوير دورة الطلب/الاستلام/المطابقة الثلاثية مع حظر ترحيل الحالات غير المحسومة.",
  },
  {
    id: "GAP-13",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-20", "G-28", "G-29"],
    source_artifacts:
      "Unified Matrix (Bank & Treasury Design); HOLD Register (G-20, G-28, G-29)",
    dependent_module: "Cash, Bank & Treasury Management",
    title_ar: "سجل الحسابات البنكية الفعلية (Bank Master) وصيغ كشوف البنوك والرسوم ومصدر FX",
    title_en: "Actual Legal-Entity Bank Master, Statement Formats, Bank Fees & FX Source",
    business_question_ar:
      "ما قائمة الحسابات البنكية الفعلية لكل كيان قانوني وربطها بـ 12010201/12010202، وصيغة كشف البنك، ومعالجة المصاريف البنكية ومصدر سعر الصرف الرسمي؟",
    business_question_en:
      "What actual bank accounts map to 12010201/12010202, and what bank statement formats, fee rules, and FX rate source are approved?",
    current_status: "HOLD – MASTER DATA & FX POLICY",
    evidence_required_ar:
      "Bank Master معتمد + عينات كشوف بنكية + سياسة التسوية البنكية ومصدر FX.",
    owner_approver: "Treasury & Finance Director",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "منع التسوية/الترحيل البنكي النهائي دون حساب بنكي فعلي معتمد؛ لا شطب تلقائي لفروق التسوية.",
  },
  {
    id: "GAP-14",
    category: "policy_hold",
    severity: "medium",
    linked_gates: ["G-21", "G-31", "G-32", "G-33"],
    source_artifacts:
      "Unified Matrix (Expenses & Advances Design); HOLD Register (G-21, G-31..G-33)",
    dependent_module: "Expenses, Employee Advances & Custody",
    title_ar: "سياسة حدود السلف والعهد وسجل العهد الدائمة وربط فئات المصروفات ومستحقات الموظفين",
    title_en: "Expenses Category Mapping, Employee Payables, Custody Thresholds & Payroll Offset",
    business_question_ar:
      "بعد التحقق من 120601 و12060201 و12010103 (وحظر 120602)، ما حدود الصرف ومواعيد التسوية وسجل أمناء العهد الدائمة وحسابات فئات المصروفات ومستحقات الموظفين؟",
    business_question_en:
      "With 120601/12060201/12010103 verified (and 120602 blocked), what limits, deadlines, permanent custodian register, and expense/payable mappings apply?",
    current_status: "HOLD – POLICY & MAPPING",
    evidence_required_ar:
      "سياسة السلف والعهد المعتمدة + مصفوفة فئات المصروفات + تفويضات الصرف والمقاصة.",
    owner_approver: "Finance & Admin Affairs Owners",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "عدم السماح بالترحيل إلى 120602 الأب أبداً؛ تعليق الصرف/المقاصة التي تفتقر لحساب أو سياسة معتمدة.",
  },
  {
    id: "GAP-15",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-22", "G-45", "G-46", "G-47"],
    source_artifacts:
      "Unified Matrix (Project Cost Ledger PCL-01..14, Project Cost Drivers & Margin); HOLD Register",
    dependent_module: "Cost Accounting & Project Profitability",
    title_ar: "مجمعات ومحركات توزيع التكاليف غير المباشرة ومنهج تكلفة ساعة العمل والهامش الكامل",
    title_en: "Indirect Cost Pools/Drivers, Direct Labor Hourly Rate & Full Margin Definitions",
    business_question_ar:
      "ما مجمعات التكاليف المشتركة ومحركات التوزيع المعتمدة، وكيف يُحتسب معدل تكلفة الساعة المباشرة ومعادلة التوقع عند الإنجاز (EAC)؟",
    business_question_en:
      "What overhead pools/drivers, direct labor rate methodology, and EAC / full-margin definitions are approved?",
    current_status: "HOLD – ALLOCATION & MARGIN POLICY",
    evidence_required_ar:
      "اعتماد مجمعات ومحركات التوزيع ومنهج تسعير العمالة وتعريف الهامش المباشر والكامل.",
    owner_approver: "Cost Accounting & Finance Director",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "تجميع التكاليف المباشرة المصدرية وفصلها عن غير المباشرة والتوقعات دون افتراض محركات توزيع تلقائية.",
  },
  {
    id: "GAP-16",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-16", "G-17", "G-48", "G-49", "G-50"],
    source_artifacts:
      "IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx (PFA-08..11, INT-FA-01..09)",
    dependent_module: "Fixed Assets, CIP & Intangible Assets",
    title_ar: "حد الرسملة والأعمار الإنتاجية وطرق الإهلاك/الإطفاء وشهادة الجاهزية للاستخدام وإقفال CIP",
    title_en: "Capitalization Threshold, Useful Lives, Depreciation/Amortization Policy & CIP Closeout",
    business_question_ar:
      "ما الحد الأدنى للرسملة، والأعمار الإنتاجية المعتمدة لكل فئة أصل ملموس وغير ملموس، ونموذج شهادة الجاهزية لتحويل CIP؟",
    business_question_en:
      "What capitalization threshold, approved useful lives/methods per asset class, and ready-for-use certificate rules govern CIP transfer?",
    current_status: "HOLD – ASSET ACCOUNTING POLICY",
    evidence_required_ar:
      "سياسة الأصول الثابتة وغير الملموسة المعتمدة + نموذج شهادة الجاهزية للاستخدام.",
    owner_approver: "Finance Director / Asset Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "منع التحويل التلقائي من CIP أو بدء الإهلاك/الإطفاء دون شهادة جاهزية وسياسة معتمدة.",
  },
  {
    id: "GAP-17",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-05", "G-23", "G-51", "G-52", "G-53"],
    source_artifacts:
      "Unified Matrix (GL Period Close GLC-01..28, Financial Reporting Catalogue); HOLD Register",
    dependent_module: "GL Period Close, Financial Statements & Security Governance",
    title_ar: "التقويم المالي، الجوهرية، خريطة القوائم المالية، قيد إقفال الفترة (311501/02) والمستند الرسمي للمعايير",
    title_en: "Fiscal Close Calendar, Materiality, Statement Mapping, Period-Result Close & EAS Evidence",
    business_question_ar:
      "ما مواعيد الإقفال وحدود الجوهرية، وخريطة عرض القوائم المالية وفق المعايير المصرية السارية، وآلية إقفال نتيجة الفترة مع كون 311501/311502 غير قابلين للترحيل اليدوي؟",
    business_question_en:
      "What close calendar, materiality thresholds, EAS statement mapping, and period-closing mechanism apply given 311501/311502 disallow manual posting?",
    current_status: "HOLD – CLOSE & REPORTING GOVERNANCE",
    evidence_required_ar:
      "سياسة الإقفال وخريطة القوائم + مستند رسمي للمعايير المصرية (G-05) + اعتماد أمني (G-23).",
    owner_approver: "CFO / Finance Director / Internal Audit",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "عدم إصدار قوائم نهائية معتمدة أو تنفيذ إقفال سنوي آلي قبل استيفاء G-51..G-53.",
  },
  {
    id: "GAP-18",
    category: "policy_hold",
    severity: "high",
    linked_gates: ["G-01", "G-02", "G-03", "G-04", "G-06", "G-07"],
    source_artifacts:
      "00_IFMS_Unified_Current_Source_and_Open_Gates_Register_v0_2.xlsx; 11_EX39_Action_and_PreImplementation_Test_Register_Rev3.xlsx",
    dependent_module: "EX-39 Legacy Mappings, WS-01 Closure & SIT/UAT",
    title_ar: "إغلاق بنود EX-39 التفصيلية، حذف 570501–570503 بلا بديل، وفتح WS-01 وعدم بدء SIT/UAT",
    title_en: "EX-39 Row-Level Mappings, Deleted 570501–570503, Open WS-01 & Unexecuted SIT/UAT",
    business_question_ar:
      "متى تُستكمل مراجعة صفوف EX-39 المعلقة وتحديد استحقاقات الإيجار (220701/210201) قبل إغلاق WS-01 واعتماد Baseline Freeze وتفويض DOC-06؟",
    business_question_en:
      "When will residual EX-39 row-level items and lease maturity splits be resolved to close WS-01 and authorize Baseline Freeze / DOC-06?",
    current_status: "WS-01 OPEN – NOT FROZEN – SIT/UAT NOT EXECUTED",
    evidence_required_ar:
      "مراجعة صفية لملحق EX-39 + إغلاق البوابات الحرجة + موافقة مستقلة لـ Baseline Freeze وDOC-06.",
    owner_approver: "Project Owner",
    implementation_blocked: true,
    safe_non_breaking_rule_ar:
      "عدم افتراض بديل للأكواد المحذوفة 570501–570503، وعدم الادعاء بأي تنفيذ حي أو SIT/UAT أو Baseline Freeze.",
  },
];

// =============================================================================
// STRICTLY NON-POSTING PROTOTYPE VALIDATORS (CLIENT/UNIT-TEST SIMULATION ONLY)
// =============================================================================

export type AcademicYearState =
  | "Draft"
  | "Planned"
  | "Active"
  | "On Hold"
  | "Completed"
  | "Closed";

const APPROVED_AY_TRANSITIONS: Record<AcademicYearState, AcademicYearState[]> = {
  Draft: ["Planned"],
  Planned: ["Draft", "Active"],
  Active: ["On Hold", "Completed"],
  "On Hold": ["Active"],
  Completed: ["Closed"],
  Closed: [],
};

/**
 * Validates Academic Year code format (Update 4: AYYYYY-YYYY) and
 * lifecycle transition rules (Update 5: no resumption after Completed/Closed).
 */
export function validateAcademicYearPrototype(input: {
  code: string;
  startDate: string;
  endDate: string;
  fromStatus: AcademicYearState;
  toStatus: AcademicYearState;
}): { valid: boolean; errors_ar: string[]; errors_en: string[] } {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  if (!isValidAcademicYearCode(input.code)) {
    errors_ar.push(
      `صيغة كود السنة الدراسية (${input.code}) غير مطابقة لقرار Update 4؛ النمط المعتمد هو AY2026-2027 (صيغة AY-YYYY-YYYY مرفوضة).`
    );
    errors_en.push(
      `Academic Year code (${input.code}) violates Update 4; approved pattern is AY2026-2027 (AY-YYYY-YYYY rejected).`
    );
  }
  if (!input.startDate || !input.endDate || input.endDate <= input.startDate) {
    errors_ar.push("يجب أن يكون تاريخ نهاية السنة الدراسية بعد تاريخ البداية.");
    errors_en.push("Academic Year End Date must be strictly after Start Date.");
  }
  if (input.fromStatus !== input.toStatus) {
    const allowed = APPROVED_AY_TRANSITIONS[input.fromStatus] ?? [];
    if (!allowed.includes(input.toStatus)) {
      errors_ar.push(
        `انتقال حالة غير مسموح وفق Update 5: لا يجوز الانتقال من ${input.fromStatus} إلى ${input.toStatus}. (لا يُسمح باستئناف السنة بعد Completed أو Closed).`
      );
      errors_en.push(
        `Disallowed lifecycle transition per Update 5: ${input.fromStatus} → ${input.toStatus} is prohibited (no resumption after Completed/Closed).`
      );
    }
  }

  return { valid: errors_ar.length === 0, errors_ar, errors_en };
}

/**
 * Validates School × Academic Year participation dates strictly within parent AY bounds (Update 16).
 */
export function validateSchoolParticipationPrototype(input: {
  schoolCode: string;
  ayStartDate: string;
  ayEndDate: string;
  participationStart: string;
  participationEnd: string;
  participationStatus: string;
}): { valid: boolean; errors_ar: string[]; errors_en: string[] } {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  if (!/^SCH-\d{6}$/.test(input.schoolCode.trim())) {
    errors_ar.push("كود المدرسة يجب أن يتبع النمط المعتمد SCH-000001.");
    errors_en.push("School code must follow approved pattern SCH-000001.");
  }
  if (!/^PS0[1-6]$/.test(input.participationStatus)) {
    errors_ar.push("حالة المشاركة يجب أن تكون من القائمة المعتمدة PS01–PS06 (Update 18).");
    errors_en.push("Participation Status must be in approved list PS01–PS06 (Update 18).");
  }
  if (input.participationEnd <= input.participationStart) {
    errors_ar.push("تاريخ نهاية مشاركة المدرسة يجب أن يكون بعد تاريخ البداية (Update 16).");
    errors_en.push("Participation End Date must be strictly after Participation Start Date (Update 16).");
  }
  if (
    input.participationStart < input.ayStartDate ||
    input.participationEnd > input.ayEndDate
  ) {
    errors_ar.push(
      `مخالف لقرار Update 16: يجب أن تقع فترة مشاركة المدرسة بالكامل داخل حدود السنة الدراسية الرئيسية (${input.ayStartDate} → ${input.ayEndDate}).`
    );
    errors_en.push(
      `Update 16 Violation: School participation dates must fall entirely within parent Academic Year bounds (${input.ayStartDate} → ${input.ayEndDate}).`
    );
  }

  return { valid: errors_ar.length === 0, errors_ar, errors_en };
}

/**
 * Validates Curriculum / Training PREP & DEV projects against Updates 94–100 & F13 OD-01..OD-07.
 */
export function validateCurriculumProjectPrototype(input: {
  projectCode: string;
  activityCode: "401" | "402" | "403" | "404";
  originalProjectCode?: string;
  courseCode?: string;
  isCourseSpecific?: boolean;
  schoolCode?: string;
  contractCode?: string;
}): { valid: boolean; errors_ar: string[]; errors_en: string[] } {
  const errors_ar: string[] = [];
  const errors_en: string[] = [];

  const isPrep = input.activityCode === "401" || input.activityCode === "403";
  const isDev = input.activityCode === "402" || input.activityCode === "404";

  if (isPrep && !/^PRJ-\d{6}-PREP$/.test(input.projectCode.trim())) {
    errors_ar.push(
      `مخالف لقرار Update 97: مشروعات الإعداد للنشاط ${input.activityCode} يجب أن تتبع النمط PRJ-000001-PREP.`
    );
    errors_en.push(
      `Update 97 Violation: Preparation projects for Activity ${input.activityCode} must follow PRJ-000001-PREP.`
    );
  }

  if (isDev) {
    if (!/^PRJ-\d{6}-DEV$/.test(input.projectCode.trim())) {
      errors_ar.push(
        `مخالف لقرار Update 97: مشروعات التطوير للنشاط ${input.activityCode} يجب أن تتبع النمط PRJ-000002-DEV.`
      );
      errors_en.push(
        `Update 97 Violation: Enhancement projects for Activity ${input.activityCode} must follow PRJ-000002-DEV.`
      );
    }
    const orig = (input.originalProjectCode ?? "").trim();
    if (!orig) {
      errors_ar.push(
        "مخالف لقرار Update 96: مشروع التطوير (-DEV) يتطلب إلزامياً تحديد مرجع المشروع الأصلي (Original Project Reference)."
      );
      errors_en.push(
        "Update 96 Violation: Enhancement project (-DEV) requires Original Project Reference."
      );
    } else if (/-DEV$/i.test(orig) || !/^PRJ-\d{6}-PREP$/.test(orig)) {
      errors_ar.push(
        "مخالف لقرار Update 98: يُمنع ربط مشروع تطوير بمشروع تطوير آخر؛ يجب أن يشير المرجع الأصلي إلى مشروع إعداد صالح (PRJ-xxxxxx-PREP)."
      );
      errors_en.push(
        "Update 98 Violation: DEV→DEV links are prohibited; Original Project Reference must point to a valid PREP project (PRJ-xxxxxx-PREP)."
      );
    }
  }

  if (input.schoolCode?.trim()) {
    errors_ar.push("مخالف لقرار OD-01: بُعد المدرسة غير منطبق للأنشطة 401–404.");
    errors_en.push("OD-01 Violation: School Reference is Not Applicable for Activities 401–404.");
  }
  if (input.contractCode?.trim()) {
    errors_ar.push("مخالف لقرار OD-07: لا توجد عقود حالياً للأنشطة 401–404.");
    errors_en.push("OD-07 Violation: Contract Reference is Not Applicable currently for Activities 401–404.");
  }
  if ((input.activityCode === "401" || input.activityCode === "402") && input.courseCode?.trim()) {
    errors_ar.push("مخالف لقرار OD-05: مرجع الدورة غير منطبق للأنشطة 401 و402.");
    errors_en.push("OD-05 Violation: Course Reference is Not Applicable to 401/402.");
  }
  if (
    (input.activityCode === "403" || input.activityCode === "404") &&
    input.isCourseSpecific &&
    !/^CRS-\d{6}$/.test((input.courseCode ?? "").trim())
  ) {
    errors_ar.push(
      "مطلوب وفق Update 100 / OD-05: المحتوى التدريبي المخصص لدورة محددة يتطلب كود دورة صالح (CRS-000001)."
    );
    errors_en.push(
      "Required per Update 100 / OD-05: Course-specific training content requires a valid Course code (CRS-000001)."
    );
  }

  return { valid: errors_ar.length === 0, errors_ar, errors_en };
}

/**
 * Checks COA posting eligibility strictly against 01_COA_Master_Current.xlsx (407 accounts Rev2),
 * with optional awareness of approved additive COA-CR-2026-12-28 addendum accounts (prototype/design only).
 * W-02/W-06 non-postable accounts (110101, 110102, 110104, 110301, 120602, 311501, 311502, 510202)
 * remain strictly BLOCKED under ALL modes.
 */
export function checkCoaPostingEligibility(
  accountCode: string,
  options?: { includeApprovedCrAddendum?: boolean }
): {
  found: boolean;
  eligible: boolean;
  status_code:
    | "PASS_POSTABLE"
    | "PASS_APPROVED_CR_ADDENDUM"
    | "BLOCK_NON_POSTABLE"
    | "BLOCK_NOT_FOUND";
  account?: (typeof FINAL_APPROVED_COA)[number];
  crAccount?: (typeof IFMS_COA_CHANGE_REQUEST_ACCOUNTS)[number];
  message_ar: string;
  message_en: string;
} {
  const code = accountCode.trim();
  const acc = FINAL_APPROVED_COA.find((a) => a.account_code === code);
  if (!acc) {
    if (options?.includeApprovedCrAddendum) {
      const cr = IFMS_COA_CHANGE_REQUEST_ACCOUNTS.find((c) => c.code === code);
      if (cr) {
        return {
          found: true,
          eligible: true,
          status_code: "PASS_APPROVED_CR_ADDENDUM",
          crAccount: cr,
          message_ar: `معتمد في سجل طلب التغيير الموحّد (COA-CR-v1.0 — تصميمي/Prototype فقط): ${cr.code} — ${cr.name_ar} (غير مضاف بعد لملف 01_COA_Master_Current.xlsx الحي).`,
          message_en: `Approved in COA Change Request Addendum (COA-CR-v1.0 — Prototype/Design Only): ${cr.code} — ${cr.name_en} (base 407 COA unchanged).`,
        };
      }
    }
    return {
      found: false,
      eligible: false,
      status_code: "BLOCK_NOT_FOUND",
      message_ar: `الحساب (${accountCode}) غير موجود في 01_COA_Master_Current.xlsx (407 حسابات). يُمنع اختراع أكواد خارج الدليل.`,
      message_en: `Account (${accountCode}) does not exist in authoritative 01_COA_Master_Current.xlsx (407 accounts). Invented accounts are prohibited.`,
    };
  }
  if (!acc.is_active || !acc.is_postable) {
    return {
      found: true,
      eligible: false,
      status_code: "BLOCK_NON_POSTABLE",
      account: acc,
      message_ar: `محظور الترحيل (BLOCK – ACTIVE BUT NON-POSTABLE): الحساب ${acc.account_code} (${acc.name_ar}) تجميعي/غير مسموح بالترحيل إليه في COA Master.`,
      message_en: `BLOCK – NON-POSTABLE: Account ${acc.account_code} (${acc.name_en}) has posting_allowed=False in authoritative COA Master.`,
    };
  }
  return {
    found: true,
    eligible: true,
    status_code: "PASS_POSTABLE",
    account: acc,
    message_ar: `صالح للترحيل (PASS – ACTIVE & POSTABLE): ${acc.account_code} — ${acc.name_ar} (${acc.name_en}).`,
    message_en: `PASS – ACTIVE & POSTABLE: ${acc.account_code} — ${acc.name_en} (${acc.name_ar}).`,
  };
}

export type ExternalInventoryEventType =
  | "EXT-01"
  | "EXT-02"
  | "EXT-04"
  | "EXT-05"
  | "EXT-06"
  | "EXT-07";

export interface ExternalInventoryEventPayload {
  external_event_id: string;
  event_type: ExternalInventoryEventType;
  item_sku: string;
  warehouse_code: string;
  production_order_code?: string;
  quantity: number;
  valuation_amount: number;
  currency: string;
  // Strictly forbidden from External Inventory (OD-INV-03):
  includes_journal_entries?: boolean;
}

export interface ExternalInventoryBoundaryEvaluation {
  accepted: boolean;
  disposition:
    | "STAGED_NON_POSTING"
    | "QUARANTINED_PROHIBITED_JOURNAL"
    | "QUARANTINED_DUPLICATE_EVENT"
    | "QUARANTINED_VALIDATION_ERROR";
  gl_posting_executed: false; // Always false in non-posting prototype & while G-10..G-15 HOLD
  reason_ar: string;
  reason_en: string;
  held_gates: string[];
}

/**
 * Enforces the mandatory External Inventory / Internal Production Costing boundary (OD-INV-03):
 * - External module sends movements, quantities, and valuation amounts ONLY — NEVER journals.
 * - Enforces unique event ID idempotency.
 * - Never posts live GL journals while G-10..G-15 remain HOLD.
 */
export function evaluateExternalInventoryEventBoundary(
  payload: ExternalInventoryEventPayload,
  existingEventIds: Set<string>
): ExternalInventoryBoundaryEvaluation {
  if (payload.includes_journal_entries) {
    return {
      accepted: false,
      disposition: "QUARANTINED_PROHIBITED_JOURNAL",
      gl_posting_executed: false,
      reason_ar:
        "مرفوض ومعزول (OD-INV-03): النظام الخارجي للمخزون يرسل حركات وكميات وقيم تقييم فقط، ويُمنع تماماً إرسال قيود محاسبية منه. IFMS هو المالك الوحيد للتحقق وإنشاء القيود.",
      reason_en:
        "QUARANTINED (OD-INV-03 Boundary Violation): External Inventory module may send movements, quantities, and valuation amounts ONLY — NEVER journal entries.",
      held_gates: ["G-10", "G-14"],
    };
  }

  if (!payload.external_event_id.trim()) {
    return {
      accepted: false,
      disposition: "QUARANTINED_VALIDATION_ERROR",
      gl_posting_executed: false,
      reason_ar: "معرّف الحدث الفريد (external_event_id) إلزامي لمنع التكرار.",
      reason_en: "Unique external_event_id is mandatory for idempotency.",
      held_gates: ["G-14"],
    };
  }

  if (existingEventIds.has(payload.external_event_id.trim())) {
    return {
      accepted: false,
      disposition: "QUARANTINED_DUPLICATE_EVENT",
      gl_posting_executed: false,
      reason_ar: `حدث مكرر معزول (Idempotency Guard): المعرّف ${payload.external_event_id} تم استقباله سابقاً؛ يُمنع الاعتراف المزدوج بنفس الحركة.`,
      reason_en: `QUARANTINED DUPLICATE (Idempotency Guard): Event ${payload.external_event_id} was already received; duplicate recognition blocked.`,
      held_gates: ["G-14"],
    };
  }

  if (!/^SKU-\d{6}$/.test(payload.item_sku.trim())) {
    return {
      accepted: false,
      disposition: "QUARANTINED_VALIDATION_ERROR",
      gl_posting_executed: false,
      reason_ar: "كود الصنف يجب أن يطابق النمط المعتمد SKU-000001.",
      reason_en: "Item SKU must match approved coding pattern SKU-000001.",
      held_gates: ["G-10"],
    };
  }

  if (payload.quantity <= 0 || payload.valuation_amount < 0) {
    return {
      accepted: false,
      disposition: "QUARANTINED_VALIDATION_ERROR",
      gl_posting_executed: false,
      reason_ar: "الكمية يجب أن تكون أكبر من صفر وقيمة التقييم غير سالبة.",
      reason_en: "Quantity must be strictly positive and valuation non-negative.",
      held_gates: ["G-10"],
    };
  }

  if (
    (payload.event_type === "EXT-01" ||
      payload.event_type === "EXT-02" ||
      payload.event_type === "EXT-04") &&
    !payload.production_order_code?.trim()
  ) {
    return {
      accepted: false,
      disposition: "QUARANTINED_VALIDATION_ERROR",
      gl_posting_executed: false,
      reason_ar: `الحدث ${payload.event_type} يتطلب ربطه بأمر إنتاج داخلي مملوك لـ IFMS.`,
      reason_en: `Event ${payload.event_type} requires an IFMS-owned Production Order reference.`,
      held_gates: ["G-10", "G-15"],
    };
  }

  return {
    accepted: true,
    disposition: "STAGED_NON_POSTING",
    gl_posting_executed: false,
    reason_ar:
      "تم قبول وتخزين الحدث مؤقتاً في طبقة Staging (PROTOTYPE — NON-POSTING) دون إنشاء قيد أستاذ عام لحين إغلاق بوابات التقييم والتكاليف G-10..G-15.",
    reason_en:
      "Event validated and staged (PROTOTYPE — NON-POSTING). No GL journal generated pending policy closure of G-10..G-15.",
    held_gates: ["G-10", "G-11", "G-12", "G-13", "G-14", "G-15"],
  };
}
