# IFMS – المقترح المعماري والـ Schema الإضافي الأولي (v0.1)
## Initial Technical Architecture & Additive Schema Proposal (Non-Breaking / Prototype Stage)

> **حالة الوثيقة:** `PROPOSAL / STAGED DESIGN HANDOFF – NOT BASELINE FROZEN – NOT PRODUCTION AUTHORIZATION`  
> **تاريخ الإعداد:** 28 ديسمبر 2026  
> **الحزمة المرجعية:** `IFMS_Antigravity_Design_Package_v0_1_2026-12-26_READINESS_UPDATED.zip`  
> **تعليمات الحوكمة:** `ANTIGRAVITY_MASTER_INSTRUCTIONS_v1.2_2026-12-26.md` (`SHA-256: fb20b8f9...b38a27`)  
> **حالة التنفيذ:** لا ترحيل حي (`Live Posting`)، لا اتصال خارجي (`External Integration`)، لا تفعيل للموازنة (`BUDGET_MODULE_ENABLED=FALSE`)، ولم تُنفّذ اختبارات `SIT/UAT`.

---

## 1. ملخص تدقيق المصادر وبصمات `SHA-256`

| الملف المرجعي | الدور والسلطة | حالة البصمة ضد Manifest | الملاحظة الحاكمة |
|---|---|---|---|
| `01_COA_Master_Current.xlsx` | **المرجع الوحيد** للأكواد والأسماء وصلاحية الترحيل (407 حسابات — Rev2) | ✅ مطابق (`34ebf6bb...864f73`) | لم يُعدَّل؛ 288 قابلاً للترحيل، 119 تجميعياً غير قابل للترحيل |
| `02_Cost_Centers_Activities_Analytical_Dimensions_Approved_Reference.pdf` | مرجع محمي لمراكز التكلفة (01–10) والأنشطة والأبعاد | ✅ مطابق (`79422c33...2d03bd7`) | محمي دون تعديل؛ تُطبّق معه قرارات `F13 OD-01–OD-07` و`Updates 89–101` |
| `03_Analytical_Dimension_Rules_F13_Rev7.docx` | قواعد انطباق الأبعاد للأنشطة 401–404 (`OD-01–OD-07`) | ✅ مطابق (`9cdc622a...c6a93e`) | محفوظ دون تعديل |
| `04_Activity_Dimension_Matrix_F13_Rev7_1.xlsx` | مصفوفة انطباق الأبعاد المرافقة لـ F13 | ✅ مطابق (`658bdf61...fdb4a4`) | محفوظ دون تعديل |
| `IFMS_Unified_Accounting_Posting_Matrix_and_Module_Controls_Rev0_1.xlsx` | مصفوفة الجاهزية (16 مجالاً)، `SoD`، `Budget OFF`، `Journal Lifecycle` | ✅ مطابق (`8833a14d...555e0b`) | 41 شيتاً؛ مسودة تصميم مشروطة |
| `IFMS_External_Inventory_Internal_Production_Costing_Design_Rev0_7.xlsx` | حدود المخزون الخارجي وتكلفة الإنتاج (`EXT-01..EXT-07`) | ✅ مطابق (`2ae83c1c...5dcf0a`) | قرار `OD-INV-03` معتمد؛ `G-10..G-15` معلقة `HOLD` |
| `IFMS_Payroll_Accounting_and_Cost_Allocation_Design_Rev0_2.xlsx` | مسودة الرواتب وتوزيع التكلفة (`PAY-MAP-01..15`, `LAB-01..06`) | ✅ مطابق (`cac68d32...9c299d`) | `G-08` و`G-09` معلقة `HOLD` |
| `IFMS_Antigravity_Pending_Decisions_and_HOLD_Register_v0_1.xlsx` | سجل بوابات `HOLD` (`G-01–G-53`) | ⚠️ **اختلاف بصمة** (`0512c8b1...` مقابل `9be6e086...`) | **مسجّل كـ `GAP-01` — يلزم تحديث Manifest من مالك الحزمة** |
| `IFMS_FA_CIP_Intangibles_Accounting_Design_Rev0_3.xlsx` | مسودة الأصول الثابتة وCIP والأصول غير الملموسة | ⚠️ **اختلاف بصمة** (`3124648d...` مقابل `6dcc0ec9...`) | **مسجّل كـ `GAP-01` — يلزم تحديث Manifest من مالك الحزمة** |

---

## 2. المعمارية المستهدفة وحدود الموديولات

```mermaid
flowchart TD
  subgraph EXT["النظام الخارجي للمخزون (External Inventory — System of Record)"]
    INV_M["Item/SKU Master, Warehouses, Lots/Serials, Stock Balances"]
    INV_E["Events EXT-01..EXT-07: Movements + Quantities + Valuation ONLY (NO JOURNALS)"]
    INV_M --> INV_E
  end

  subgraph CORE["منظومة IFMS الأساسية (Authoritative Financial & Analytical Core)"]
    COA["01_COA_Master_Current Rev2 (407 Accounts • Active & Postable Guard)"]
    DIM["Cost Centers 01–10 (No Sub-Centers) + 17 Independent Activities + F13 OD-01–07"]
    GOV["Governance Engine: SOD-01..14 • SEC-01..12 • Audit Log • Idempotency"]
    BUD["Budget Module & Control: BUDGET_MODULE_ENABLED=FALSE • CONTROL=FALSE • PLANNING=DISABLED"]
  end

  subgraph STAGING["طبقة الاستقبال والنماذج الأولية غير المرحّلة (PROTOTYPE / NON-POSTING)"]
    STG_INV["External Inventory Event Staging & Quarantine (Unique Event ID — Zero GL Posting while G-10..G-15 HOLD)"]
    STG_PROD["Internal Production Orders & Material WIP Build-up (Labor/Overhead HELD per G-09/G-11)"]
    STG_MD["Approved Master Data Workbench: Academic Years, Schools, Courses, Contracts, Projects PREP/DEV"]
    STG_PAY["Payroll Work Sheet Hours Traceability (Original = Distributed + Undistributed — Non-Posting while G-08/G-09 HOLD)"]
  end

  subgraph GL["الأستاذ العام والدفاتر المساعدة (GL & Subledgers — Conditional Scope)"]
    GL_ENG["Journal Lifecycle (8 Stages) • Period Controls • SOD-04 Maker != Approver"]
    SUB["AR / AP / Treasury / FA & CIP / Cost Ledger (Policy-Dependent Postings HELD per G-01..G-53)"]
  end

  INV_E -->|"Idempotent Event Payload (NO Journals)"| STG_INV
  STG_INV --> STG_PROD
  COA --> GL_ENG
  DIM --> STG_MD
  DIM --> GL_ENG
  GOV --> GL_ENG
  BUD -.->|"DISABLED — No PR/PO/GL Blocking"| SUB
  STG_MD -.->|"Validation Only (Prototype)"| GL_ENG
  SUB --> GL_ENG
```

---

## 3. مخطط البيانات التوافقي للكيانات المعتمدة (Additive Entity-Relationship Model)

```mermaid
erDiagram
  COMPANIES ||--o{ COST_CENTERS : owns
  COMPANIES ||--o{ CHART_OF_ACCOUNTS : owns
  COMPANIES ||--o{ IFMS_COMPANY_FEATURE_FLAGS : configures
  COST_CENTERS ||--o{ IFMS_ACTIVITIES : executes_01_to_04
  COMPANIES ||--o{ ACADEMIC_YEARS : defines_company_wide
  COMPANIES ||--o{ SCHOOLS : defines
  SCHOOLS ||--o{ SCHOOL_ACADEMIC_YEARS : participates_MN
  ACADEMIC_YEARS ||--o{ SCHOOL_ACADEMIC_YEARS : includes_MN
  COMPANIES ||--o{ IFMS_COURSES : defines
  COMPANIES ||--o{ IFMS_CONTRACTS : owns
  IFMS_CONTRACTS ||--o{ CONTRACT_ACADEMIC_YEARS : spans_MN
  ACADEMIC_YEARS ||--o{ CONTRACT_ACADEMIC_YEARS : covers_MN
  COMPANIES ||--o{ PROJECTS : owns
  PROJECTS ||--o{ PROJECTS : original_prep_to_dev_1N
  PROJECTS ||--o{ PROJECT_CONTRACTS : links_MN
  IFMS_CONTRACTS ||--o{ PROJECT_CONTRACTS : links_MN
  COMPANIES ||--o{ IFMS_EXTERNAL_INVENTORY_EVENTS : stages_idempotently
  COMPANIES ||--o{ IFMS_PRODUCTION_ORDERS : tracks_wip_build_up
  COMPANIES ||--o{ IFMS_PAYROLL_WORKSHEETS : tracks_actual_hours
```

---

## 4. سياسة الترحيلات الإضافية وعدم كسر البيانات (Zero-Breakage Additive Schema Strategy)

### أ) الجداول والقيود القائمة المحمية (يُمنع حذفها أو إعادة تسميتها)
تظل جميع الجداول الـ 26+ الأساسية القائمة دون أي حذف أو إعادة تسمية لأعمدتها أو مفاتيحها الخارجية:
`companies`, `branches`, `departments`, `fiscal_years`, `fiscal_periods`, `chart_of_accounts`, `cost_centers`, `projects`, `customers`, `suppliers`, `journal_entries`, `journal_entry_lines`, `accounting_documents`, `audit_logs`, `allocation_rules`, `cost_allocations`, `budgets`, `budget_lines`, `fixed_assets`, `intangible_assets`.

### ب) الترحيلات الإضافية المتوافقة المقترحة (Additive Only — `CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`)
1. **المقترح المرجعي الأول — `supabase/migrations/0007_ifms_cost_centers_activities_dimensions.sql`** *(معدّ كترحيل إضافي غير مكسّر)*:
   - `ifms_activities` (الأنشطة الـ 17 المستقلة مرتبطة بمراكز 01–04 فقط).
   - `ifms_reference_codes` (`ST`, `IN`, `RD`, `CT`, `AC`, `PS`, `PURPOSE`, `LAB_STATE` مع إبقاء `IN04/IN05` بوضع `is_active = false`).
   - `academic_years` (نمط `^AY[0-9]{4}-[0-9]{4}$` و6 حالات دورة حياة وفق Updates 4–5).
   - `schools` + `school_academic_years` (علاقة `M:N` وتواريخ مشاركة مستقلة وحالات `PS01–PS06` وفق Updates 7, 16–18).
   - `ifms_courses` (`^CRS-[0-9]{6}$` و`CT01`/`CT02`).
   - `ifms_contracts` + `contract_academic_years` + `project_contracts` (علاقات `M:N` وفق Updates 8, 101).
   - أعمدة تحليلية اختيارية قابلة للقيمة الفارغة (`NULL`) على `projects` و`journal_entry_lines`.
2. **المقترح المرجعي الثاني — `supabase/migrations/0008_ifms_governance_settings_and_budget_flags.sql`** *(معدّ كترحيل إضافي غير مكسّر)*:
   - `ifms_company_feature_flags` بقيود `CHECK` تحظر تفعيل الرقابة الموازنية بينما الموديول معطّل، وتفرض مرجع موافقة وتاريخ سريان عند أي تفعيل مستقبلي (`G-34..G-36`).
3. **المقترح المرجعي الثالث (مسودة Prototype) — `docs/architecture/proposed_additive_0009_staging_prototype.sql`** *(مقترح تصميمي فقط — غير مُنفَّذ على قاعدة البيانات)*:
   - `ifms_external_inventory_events`: استقبال `EXT-01..EXT-07` بمفتاح فريد `(company_id, external_event_id)`، وعزل الحالات المرفوضة في `quarantine_reason` دون أي عمود ترحيل آلي لحين إغلاق `G-10..G-15`.
   - `ifms_production_orders`: أوامر الإنتاج الداخلية ومجمّع تكلفة المواد والعمالة مع تعليق التكاليف الصناعية غير المباشرة (`G-11`).
   - `ifms_payroll_worksheets` و`ifms_payroll_worksheet_lines`: تتبع ساعات العمل الفعلية المعتمدة per Employee × Cost Center × Activity × Optional Project مع مطابقة `Original = Distributed + Undistributed` (`OD-03`, `OD-06`, `LAB-05`).
   - `ifms_product_activities`: علاقة `Many-to-Many` بين `Product/SKU` و`Activity` مع تاريخ سريان (`effective_from`/`effective_to`) — دون تخزين `cost_center_id` داخل سجل المنتج أبداً.

---

## 5. التحذيرات الحرجة للتوافق ومنع كسر البيانات في التحديثات اللاحقة

| # | التحذير | الأثر في حال تجاهله | الإجراء التوافقي الآمن (Additive) |
|---|---|---|---|
| **W-01** | **اختلاف قيم Enum لحالة المشروع (`public.project_status`)** | الـ Enum الحالي يحوي `('planning', 'active', 'on_hold', 'completed', 'cancelled')` بينما Update 3 يعتمد `Draft, Planned, Active, On Hold, Completed, Cancelled, Closed`. حذف `'planning'` سيكسر السجلات القائمة. | استخدام `ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS 'draft'`, `'planned'`, `'closed'` دون حذف `'planning'` أبداً، مع إبقاء خريطة تحويل عرض آمنة. |
| **W-02** | **الحسابات النشطة غير القابلة للترحيل (`COA-CHK-01/02`)** | حسابات مثل `110101`، `110102`، `110104`، `110203`، `110205`، `110206`، `110301`، `120602`، `311501`، `311502`، `510202`، `550101`، `550103` نشطة (`is_active=true`) لكنها **غير قابلة للترحيل** (`posting_allowed=false`). | فرض التحقق الثنائي `is_active = true AND is_postable = true` في كل شاشة وTrigger ومنع أي ترحيل لها ما لم يصدر قرار تعديل رسمي على `01_COA_Master_Current.xlsx`. |
| **W-03** | **إبقاء جداول `budgets` و`budget_lines` دون حذف** | حذف الجداول القائمة سيكسر الـ Foreign Keys أو سجلات التدقيق التاريخية. | إبقاء الجداول للقراءة والتدقيق فقط، وقفل الإدخال التشغيلي عبر `BUDGET_MODULE_ENABLED=FALSE` و`ifms_company_feature_flags`. |
| **W-04** | **إبقاء `cost_centers.parent_cost_center_id` قابلاً للفراغ (`NULL`)** | حذف العمود قد يكسر شركات قديمة ذات بيانات تاريخية؛ بينما يُمنع إنشاء مراكز فرعية تحت مراكز IFMS الـ 10 (`01–10`). | الإبقاء على العمود في الـ Schema مع منع إنشاء أي مركز فرعي تحت `01–10` في طبقة التطبيق والـ Trigger مستقبلاً. |
| **W-05** | **وجود `projects.project_kind = 'service_contract'` بالتوازي مع `ifms_contracts`** | قد يحدث خلط بين المشروع والعقد إذا استُخدم `projects` بديلاً لـ `ifms_contracts`. | الإبقاء على `projects` كما هو دون حذف، واستخدام جدول `ifms_contracts` + `project_contracts (M:N)` للكيان التعاقدي المعتمد (`CTR-000001`). |
| **W-06** | **تحديثات الأصول ومجمعات الإهلاك (`11019007`, `11019008`)** | لا توجد حسابات مجمع إهلاك تفصيلية في `01_COA_Master_Current.xlsx` لكل فئات الأصول (`110103/110105/110106/110107`). | عدم اختراع أكواد مثل `11019001..11019006`؛ إبقاء الفجوة معلقة تحت `G-16 / PFA-02` حتى يصدر تحديث COA رسمي معتمد. |
