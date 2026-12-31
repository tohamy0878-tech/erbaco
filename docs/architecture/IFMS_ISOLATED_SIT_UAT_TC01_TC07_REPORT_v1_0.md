# تقرير تنفيذ حزمة اختبارات SIT/UAT العملية (TC-01 إلى TC-07)
## IFMS Isolated SIT/UAT Practical Test Execution Report — `CFO-SIT-UAT-ORDER-2026-12-29` + `TAX-001` (`PILOT / NON-STATUTORY`)

> **تنبيه وضع التشغيل التجريبي الميداني (`PILOT / NON-STATUTORY`):** المخرجات والتقارير الحالية مخصّصة للاختبار التجريبي الميداني فقط، وليست اعتماداً رسمياً أو إقراراً ضريبياً.  
> **النتيجة الإجمالية:** `7 / 7 PASS` (`0 FAIL`) • **تاريخ التنفيذ:** `2026-12-29` • **الوضع:** `PILOT / NON-STATUTORY — ISOLATED SIT/UAT (NON-POSTING)`  
> **القيود الثابتة الإلزامية (متحقق منها آلياً):** `GL Posted = FALSE` | شجرة الـ `407` حسابات (`01_COA_Master_Current.xlsx`) **دون أي تعديل أو إضافة** | `BUDGET_MODULE_ENABLED=FALSE` | `BUDGET_CONTROL_ENABLED=FALSE` | `BUDGET_PLANNING_MODE=DISABLED` | `110104` مغلق الترحيل ومؤجل للحصر.

---

## 1. جدول نتائج الاختبارات المختصر (`Pass / Fail` مع الأكواد الحاكمة والأدلة)

| الكود | الحالة | نطاق الاختبار | الحسابات / العناصر | الأكواد والضوابط الحاكمة | الدليل التنفيذي المختصر |
|---|---|---|---|---|---|
| **TC-01** | **PASS** | قاعدة TAX-001 — ضريبة القيمة المضافة (الفصل الإلزامي + شروط 12060701 + عزل 110103) | `220401`, `12060701`, `110103` | `TAX-001`, `REVIEW_MODE`, `BLOCKED_TAX001_MIXED_LINE_SEPARATION`, `BLOCKED_TAX001_INPUT_VAT_INELIGIBLE`, `SIMULATED_TAX001_VAT_REVIEW_READY_NON_POSTING` | وضع مراجعة مع استثناء المعفى؛ رفض دمج 14% ومعفى في سطر واحد؛ رفض 12060701 عند نقص الفاتورة الضريبية/السداد؛ عزل ضريبة معمل 110103 (25,200.0000 = 14% × 180,000) في سلة FIXED_ASSET_LAB_110103 مع GL=FALSE. |
| **TC-02** | **PASS** | قاعدة TAX-001 — الخصم والتحصيل (يدوي للمراجعة + العقود المختلطة والتصعيد القانوني) | `220402`, `12060702` | `TAX-001`, `BLOCKED_AUTO_WHT_PROHIBITED`, `ESCALATED_TAX001_LEGAL_REVIEW_REQUIRED`, `SIMULATED_TAX001_WHT_MANUAL_REVIEW_NON_POSTING` | منع الاستقطاع الآلي غير المراجع على الموردين؛ تصعيد العقد المختلط غير القابل للفصل للمراجعة القانونية (requires_legal_review=true)؛ قبول العقد المفصول يدوياً (120,000 توريد + 30,000 تركيب) على 220402 مع GL=FALSE. |
| **TC-03** | **PASS** | الحسابات البنكية والخزائن وسعر الصرف (CBE + يدوي) وعمولات البنك (BANK-002) | `12010201`, `12010202`, `12010101`, `12010102`, `120102 (BLOCKED)` | `BANK-002`, `CENTRAL_BANK_OF_EGYPT`, `MANUAL_FOR_REVIEW`, `W-02`, `W-06` | تأكيد فاعلية وقابلية الترحيل للبنوك المحلية/الأجنبية وخزينتي القاهرة والإسكندرية مع استمرار حظر الأب 120102؛ تفعيل مرجع البنك المركزي مع الإدخال اليدوي؛ إبقاء BANK-002 يدوية للمراجعة ومنع القيد الآلي (GL=FALSE). |
| **TC-04** | **PASS** | الأصول الثابتة FA-001 (إهلاك 110103 على 60 شهراً + أبعاد 101/104 + فصل البيع B2B/B2C) | `110103`, `11019008`, `550107`, `120405`, `120404`, `51020201`, `510201` | `FA-001`, `CFO-FA-001-2026-12-29`, `BLOCKED_DIMENSION_VIOLATION`, `BLOCKED_CHANNEL_COGS_MISMATCH` | تثبيت 60 شهراً (180,000 ← 3,000/شهر نشاط 104 + 72,000 ← 1,200/شهر نشاط 101 = 4,200/شهر على 550107 / 11019008)؛ رفض نقص الأبعاد؛ منع إدراج البيع في 110103 وفصل تكلفة B2B (51020201) عن B2C (510201) عند POD فقط. |
| **TC-05** | **PASS** | إغلاق 110104 والأصول الإضافية + ثوابت الـ 407 حسابات والموازنة المعطّلة | `110104 (CLOSED/HOLD)` | `DEFERRED_FOR_PHYSICAL_INVENTORY`, `W-02`, `W-06`, `BUDGET_MODULE_ENABLED=FALSE`, `BUDGET_CONTROL_ENABLED=FALSE` | تأكيد إغلاق الترحيل على 110104 (posting_allowed=false + رفض validatePilotAssetAssignment) وبقاء الأصول الإضافية بقائمة الحصر؛ شجرة الـ 407 حسابات دون أي تعديل؛ الموازنة معطّلة بالكامل (FALSE/DISABLED) وGL=FALSE. |
| **TC-06** | **PASS** | بوابة إقفال الشهر الموحّدة (PAY-009 + INV-011 + مطابقة TAX-001 + توازن القوائم التجريبية) | `120403`, `OH_CLEARING_PENDING`, `220401`, `12060701`, `220402`, `12060702` | `BLOCKED_PERIOD_CLOSE_UNDISTRIBUTED_LABOR`, `EXCEPTION_APPROVED_BY_CFO_ESCALATION_NON_POSTING`, `READY_FOR_MONTH_CLOSE_100_PCT_DISTRIBUTED`, `BLOCKED_DISALLOWED_DRIVER_BASIS`, `BLOCKED_CFO_VARIANCE_REVIEW_REQUIRED`, `BLOCKED_TAX001_UNRECONCILED_MONTH_CLOSE`, `TAX001_RECONCILED_WITH_DOCUMENTED_TIMING_ITEM_NON_POSTING` | منع الإقفال عند عمالة غير موزّعة ثم الفتح بتصعيد CFO أو توزيع 100%؛ حظر نسبة المواد في INV-011 وفرض مراجعة CFO للفروق؛ منع الإقفال عند فرق ضريبي غير موثّق (1,500) والفتح بتوثيق البند الزمني؛ ميزان مراجعة متوازن (1,767,200) وصافي ربح (+12,200) ومركز مالي متوازن (1,555,200) بـ GL=FALSE. |
| **TC-07** | **PASS** | مطابقة وتحديث سجل البصمات SHA256_Manifest v0.2 بعد التصدير دون استبدال صامت لـ v0.1 | `01_COA_Master_Current.xlsx (407)`, `27/27 Base ZIP Files` | `GAP-01`, `SHA256-IND-VER-2026-12-28-01`, `SHA256-SIT-UAT-TC07-2026-12-29` | مطابقة 27/27 ملفاً في الحزمة المرجعية (بصمة 01_COA_Master_Current.xlsx ثابتة 34ebf6bb...864f73 وبصمتا v0.1 التاريخيتان محفوظتان) + توثيق ومطابقة بصمات SHA-256 لـ 5 مخرجات مصدّرة؛ بصمة سجل v0.2 النهائية: 0cb6aab226b8d4e2… (18827 بايت). |

---

## 2. أدلة التوازن المحاسبي لدورة الشهر المعزولة (`TC-06` — `GL Posted = FALSE`)

- **ميزان المراجعة التجريبي:** متوازن (`Ending DR = Ending CR = 1767200.0000 EGP`) — 12 قيد محاكاة غير مرحّل (`gl_posting_executed = false`).
- **قائمة الدخل التجريبية:** إجمالي الإيرادات `220000.0000` | تكلفة B2B عقود حلول المعامل (`51020201`) = `117400.0000` | تكلفة B2C مبيعات الأفراد (`510201`) = `26200.0000` | مجمل الربح `76400.0000` | صافي الربح التجريبي `+12200.0000 EGP`.
- **قائمة المركز المالي التجريبية:** متوازنة (`إجمالي الأصول = إجمالي الالتزامات وحقوق الملكية = 1555200.0000 EGP`).

---

## 3. دليل المطابقة التشفيرية لبصمات `SHA-256` بعد التصدير (`TC-07`)

- **الحزمة المرجعية (`IFMS_Antigravity_Design_Package_v0_1_2026-12-26_READINESS_UPDATED.zip`):** تطابق فعلي **`27 / 27`** ملفاً مع سجل `v0.2` (بصمة `01_COA_Master_Current.xlsx` ثابتة `34ebf6bbe8f9ee8b44392de9bfdd7548b517d4c27357cb60f5d144a188864f73`، وبصمتا `v0.1` التاريخيتان محفوظتان في `superseded_predecessor_audit_trail` دون استبدال صامت).
- **البصمة النهائية لملف السجل `docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json`:** `0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4` (`18827` bytes).

| الملف المصدّر / المرجعي | الحجم (Bytes) | بصمة SHA-256 المتطابقة فعلياً |
|---|---:|---|
| `docs/coa/final_approved_chart_of_accounts.csv` | 175378 | `6dd81803bb684a43838e2207c0edc9fd4f1e28ccfc4cc81a262ff1efc234f13e` |
| `public/ifms-checklist-approval.html` | 42253 | `537393f2fefcf86aa0895bb668b99290a06b1a1e83e18ae20b721264cd4edcf9` |
| `docs/architecture/IFMS_COA_CHANGE_REQUEST_ADDENDUM_v1_0.md` | 15252 | `c34ac6d0297e70f6999fb69a0295b139ccb10516bb061f2dbb2693122bfb7065` |
| `docs/architecture/IFMS_ISOLATED_SIT_UAT_FULL_MONTH_REPORT_v1_0.md` | 6244 | `0c93f94ccec798481db3180f6563d96566412c1aed4f2b1245ef6213eb08c2c0` |
| `docs/architecture/IFMS_ISOLATED_SIT_UAT_TC01_TC07_EVIDENCE_2026-12-29.json` | 8987 | `c933d8b7726400a3543580ec251c05a704f2bd8353f2e9a764ab3b4fef0f3c12` |
