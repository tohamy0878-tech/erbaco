# Multi-Company Financial ERP — PostgreSQL Data Dictionary

All monetary amounts use fixed-point `NUMERIC(19, 4)`. All exchange rates use `NUMERIC(19, 8)`. All timestamps use `TIMESTAMPTZ` stored in UTC. Every company-scoped table exposes a composite unique key `UNIQUE (company_id, id)` so child tables can enforce strict cross-company isolation via composite foreign keys.

---

## Module 1: Organization (8 Tables)

### 1.1 `public.currencies`
Global ISO-4217 currency reference table.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `code` | `CHAR(3)` | `NOT NULL` | — | `PRIMARY KEY`, `CHECK (code ~ '^[A-Z]{3}$')` (e.g., `SAR`, `EGP`, `AED`, `USD`) |
| `name_en` | `TEXT` | `NOT NULL` | — | English currency name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Arabic currency name |
| `symbol` | `TEXT` | `NOT NULL` | — | Currency symbol |
| `decimal_places` | `SMALLINT` | `NOT NULL` | `2` | `CHECK (decimal_places BETWEEN 0 AND 4)` |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active flag |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Record creation timestamp |

### 1.2 `public.companies`
Legally independent accounting entities.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE` short entity code |
| `name_en` | `TEXT` | `NOT NULL` | — | English display name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Arabic display name |
| `legal_name_en` | `TEXT` | `NOT NULL` | — | Official English legal name |
| `legal_name_ar` | `TEXT` | `NOT NULL` | — | Official Arabic legal name |
| `business_activity` | `business_activity_type` | `NOT NULL` | `'services'` | Primary activity (`services`, `trading`, `manufacturing`, `projects`, `events`) |
| `secondary_activities` | `business_activity_type[]` | `NOT NULL` | `'{}'` | Additional supported business activities |
| `tax_registration_number` | `TEXT` | `NULL` | `NULL` | VAT / Tax Registration Number (TRN) |
| `commercial_registration` | `TEXT` | `NULL` | `NULL` | Commercial Registration (CR) number |
| `country_code` | `CHAR(2)` | `NOT NULL` | `'SA'` | ISO-3166 alpha-2 country code |
| `base_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` Functional/base ledger currency |
| `reporting_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` Presentation/reporting currency |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Entity operational status |
| `created_by` | `UUID` | `NULL` | `auth.uid()` | `FK -> auth.users(id)` Creator user |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.3 `public.company_memberships`
User-to-company access control and RBAC/ABAC permissions. Guarded by anti-privilege-escalation triggers.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `user_id` | `UUID` | `NOT NULL` | — | `FK -> auth.users(id) ON DELETE CASCADE`, `UNIQUE (user_id, company_id)` |
| `role` | `company_role` | `NOT NULL` | `'viewer'` | `owner`, `company_admin`, `chief_accountant`, `accountant`, `project_manager`, `auditor`, `viewer` |
| `permissions` | `TEXT[]` | `NOT NULL` | `'{}'` | Fine-grained permission array |
| `is_default` | `BOOLEAN` | `NOT NULL` | `false` | Default company on sign-in |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Membership active flag |
| `invited_by` | `UUID` | `NULL` | `NULL` | `FK -> auth.users(id)` Admin/Owner who granted membership |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.4 `public.branches`
Physical or operational branches belonging to a company.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, code)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Branch English name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Branch Arabic name |
| `city` | `TEXT` | `NULL` | `NULL` | City / location |
| `address` | `TEXT` | `NULL` | `NULL` | Full address |
| `is_headquarters` | `BOOLEAN` | `NOT NULL` | `false` | HQ indicator |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.5 `public.departments`
Organizational departments within a company and optional branch.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `branch_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, branch_id) -> branches(company_id, id)` |
| `parent_department_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, parent_department_id) -> departments(company_id, id)` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, code)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Department English name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Department Arabic name |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.6 `public.fiscal_years`
Company-specific fiscal years.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, code)` (e.g., `FY2026`) |
| `name_en` | `TEXT` | `NOT NULL` | — | Fiscal Year English title |
| `name_ar` | `TEXT` | `NOT NULL` | — | Fiscal Year Arabic title |
| `start_date` | `DATE` | `NOT NULL` | — | Inclusive start date |
| `end_date` | `DATE` | `NOT NULL` | — | Inclusive end date (`CHECK (end_date > start_date)`) |
| `status` | `fiscal_year_status` | `NOT NULL` | `'draft'` | `'draft'`, `'open'`, `'closed'` |
| `retained_earnings_account_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, retained_earnings_account_id) -> chart_of_accounts(company_id, id)` |
| `closed_at` | `TIMESTAMPTZ` | `NULL` | `NULL` | Year-end closing timestamp |
| `closed_by` | `UUID` | `NULL` | `NULL` | `FK -> auth.users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.7 `public.fiscal_periods`
Monthly, quarterly, or year-end adjustment accounting periods within a fiscal year.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `fiscal_year_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, fiscal_year_id) -> fiscal_years(company_id, id)` |
| `period_number` | `SMALLINT` | `NOT NULL` | — | `CHECK (period_number BETWEEN 1 AND 16)`, `UNIQUE (company_id, fiscal_year_id, period_number)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Period English name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Period Arabic name |
| `start_date` | `DATE` | `NOT NULL` | — | Period start date |
| `end_date` | `DATE` | `NOT NULL` | — | Period end date (`CHECK (end_date >= start_date)`) |
| `status` | `accounting_period_status` | `NOT NULL` | `'open'` | `'open'`, `'soft_closed'`, `'locked'` |
| `is_adjustment_period` | `BOOLEAN` | `NOT NULL` | `false` | True for 13th/audit adjustment periods |
| `locked_at` | `TIMESTAMPTZ` | `NULL` | `NULL` | Timestamp when locked |
| `locked_by` | `UUID` | `NULL` | `NULL` | `FK -> auth.users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 1.8 `public.exchange_rates`
Historical daily currency conversion rates per company.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `from_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `to_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `rate_date` | `DATE` | `NOT NULL` | — | Effective rate date, `UNIQUE (company_id, from_currency, to_currency, rate_date)` |
| `exchange_rate` | `NUMERIC(19,8)` | `NOT NULL` | — | `CHECK (exchange_rate > 0)` |
| `source` | `TEXT` | `NOT NULL` | `'manual'` | Rate source (`manual`, `central_bank`, `revaluation`) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |

---

## Module 2: General Accounting (6 Tables)

### 2.1 `public.chart_of_accounts`
Hierarchical Chart of Accounts isolated per company.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `parent_account_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, parent_account_id) -> chart_of_accounts(company_id, id)` |
| `account_code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, account_code)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Account English name |
| `name_ar` | `TEXT` | `NOT NULL` | — | Account Arabic name |
| `account_class` | `account_class` | `NOT NULL` | — | `asset`, `liability`, `equity`, `revenue`, `cogs`, `expense` |
| `normal_balance` | `normal_balance` | `NOT NULL` | — | `debit` or `credit` |
| `sub_ledger_type` | `sub_ledger_control_type` | `NOT NULL` | `'none'` | `none`, `accounts_receivable`, `accounts_payable`, `bank_cash`, `tax_control`, `inventory`, `work_in_progress` |
| `level` | `SMALLINT` | `NOT NULL` | `1` | Tree depth (`CHECK (level BETWEEN 1 AND 10)`) |
| `is_postable` | `BOOLEAN` | `NOT NULL` | `true` | Only `true` (leaf) accounts accept journal lines |
| `requires_cost_center` | `BOOLEAN` | `NOT NULL` | `false` | Enforces `cost_center_id IS NOT NULL` when posting |
| `requires_project` | `BOOLEAN` | `NOT NULL` | `false` | Enforces `project_id IS NOT NULL` when posting |
| `requires_partner` | `BOOLEAN` | `NOT NULL` | `false` | Enforces customer/supplier reference when posting |
| `currency_code` | `CHAR(3)` | `NULL` | `NULL` | Optional foreign currency restriction (`FK -> currencies(code)`) |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 2.2 `public.posting_sequences`
Atomic gapless sequence generator per company, fiscal year, and document type.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `fiscal_year_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, fiscal_year_id) -> fiscal_years(company_id, id)` |
| `document_type` | `TEXT` | `NOT NULL` | — | `JE`, `SINV`, `PINV`, `RCV`, `PAY`, `ALLOC` (`UNIQUE (company_id, fiscal_year_id, document_type)`) |
| `prefix` | `TEXT` | `NOT NULL` | — | Prefix string (e.g., `JE-2026-`) |
| `current_value` | `BIGINT` | `NOT NULL` | `0` | Monotonically increasing counter (`CHECK (current_value >= 0)`) |
| `padding_length` | `SMALLINT` | `NOT NULL` | `6` | Zero-pad width (`CHECK (padding_length BETWEEN 3 AND 12)`) |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Last sequence increment timestamp |

### 2.3 `public.accounting_documents`
Source vouchers, attachments, and legal supporting documents linked to accounting transactions.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `document_number` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, document_number)` |
| `document_type` | `TEXT` | `NOT NULL` | — | `journal_voucher`, `sales_invoice`, `purchase_invoice`, `receipt_voucher`, `payment_voucher`, `bank_statement`, `contract` |
| `title_en` | `TEXT` | `NOT NULL` | — | Document title (EN) |
| `title_ar` | `TEXT` | `NULL` | `NULL` | Document title (AR) |
| `document_date` | `DATE` | `NOT NULL` | — | Document issue date |
| `storage_path` | `TEXT` | `NULL` | `NULL` | Supabase Storage object path |
| `file_hash_sha256` | `TEXT` | `NULL` | `NULL` | Tamper-evident SHA-256 digest |
| `metadata` | `JSONB` | `NOT NULL` | `'{}'::jsonb` | Structured metadata |
| `created_by` | `UUID` | `NULL` | `auth.uid()` | `FK -> auth.users(id)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |

### 2.4 `public.journal_entries`
General Ledger journal entry headers. Immutable once `status = 'posted'`.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `branch_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, branch_id) -> branches(company_id, id)` |
| `fiscal_year_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, fiscal_year_id) -> fiscal_years(company_id, id)` |
| `fiscal_period_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, fiscal_period_id) -> fiscal_periods(company_id, id)` |
| `accounting_document_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, accounting_document_id) -> accounting_documents(company_id, id)` |
| `entry_number` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, entry_number)` |
| `idempotency_key` | `TEXT` | `NULL` | `NULL` | `UNIQUE (company_id, idempotency_key)` Prevents duplicate posting |
| `entry_date` | `DATE` | `NOT NULL` | — | Document/transaction date |
| `posting_date` | `DATE` | `NOT NULL` | — | GL effective posting date (must fall within `fiscal_period`) |
| `source_module` | `journal_source_module` | `NOT NULL` | `'manual_gl'` | Originating ERP module |
| `source_document_id` | `UUID` | `NULL` | `NULL` | Originating invoice/payment/receipt/allocation UUID |
| `reference_number` | `TEXT` | `NULL` | `NULL` | External reference |
| `description_en` | `TEXT` | `NOT NULL` | — | English narration |
| `description_ar` | `TEXT` | `NULL` | `NULL` | Arabic narration |
| `transaction_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `base_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` Matches company base currency |
| `exchange_rate` | `NUMERIC(19,8)` | `NOT NULL` | `1.00000000` | `CHECK (exchange_rate > 0)` |
| `total_transaction_debit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | Header summary of transaction debits |
| `total_transaction_credit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | Header summary of transaction credits |
| `total_base_debit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | Header summary of base currency debits |
| `total_base_credit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | Header summary of base currency credits |
| `status` | `journal_status` | `NOT NULL` | `'draft'` | `'draft'`, `'pending_approval'`, `'posted'`, `'reversed'` |
| `is_adjustment` | `BOOLEAN` | `NOT NULL` | `false` | Adjustment entry indicator |
| `reversed_entry_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, reversed_entry_id) -> journal_entries(company_id, id)` |
| `reversal_reason` | `TEXT` | `NULL` | `NULL` | Mandatory reason when reversing |
| `created_by` | `UUID` | `NULL` | `auth.uid()` | `FK -> auth.users(id)` |
| `approved_by` | `UUID` | `NULL` | `NULL` | `FK -> auth.users(id)` |
| `posted_by` | `UUID` | `NULL` | `NULL` | `FK -> auth.users(id)` |
| `posted_at` | `TIMESTAMPTZ` | `NULL` | `NULL` | Immutable posting timestamp |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 2.5 `public.journal_entry_lines`
Double-entry journal lines. Protected against mutation/deletion when parent journal entry is `posted` or `reversed`.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `journal_entry_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, journal_entry_id) -> journal_entries(company_id, id) ON DELETE CASCADE` |
| `line_number` | `INTEGER` | `NOT NULL` | — | `CHECK (line_number >= 1)`, `UNIQUE (company_id, journal_entry_id, line_number)` |
| `account_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, account_id) -> chart_of_accounts(company_id, id)` |
| `department_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, department_id) -> departments(company_id, id)` |
| `cost_center_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, cost_center_id) -> cost_centers(company_id, id)` |
| `project_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, project_id) -> projects(company_id, id)` |
| `customer_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, customer_id) -> customers(company_id, id)` |
| `supplier_id` | `UUID` | `NULL` | `NULL` | Composite `FK (company_id, supplier_id) -> suppliers(company_id, id)` |
| `description` | `TEXT` | `NULL` | `NULL` | Line narration |
| `transaction_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `exchange_rate` | `NUMERIC(19,8)` | `NOT NULL` | `1.00000000` | `CHECK (exchange_rate > 0)` |
| `transaction_debit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (transaction_debit >= 0)` |
| `transaction_credit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (transaction_credit >= 0)` |
| `base_debit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (base_debit >= 0)` Functional/base currency debit |
| `base_credit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (base_credit >= 0)` Functional/base currency credit |
| `reporting_debit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (reporting_debit >= 0)` |
| `reporting_credit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (reporting_credit >= 0)` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |

### 2.6 `public.audit_logs`
Append-only, tamper-proof financial audit trail. `UPDATE` and `DELETE` are unconditionally blocked by trigger.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE RESTRICT` |
| `actor_user_id` | `UUID` | `NULL` | `auth.uid()` | `FK -> auth.users(id)` |
| `table_name` | `TEXT` | `NOT NULL` | — | Audited table identifier |
| `record_id` | `UUID` | `NOT NULL` | — | Primary key of the affected record |
| `action` | `TEXT` | `NOT NULL` | — | `'INSERT'`, `'UPDATE'`, `'DELETE'`, `'POST'`, `'REVERSE'`, `'LOCK_PERIOD'` |
| `old_data` | `JSONB` | `NULL` | `NULL` | Snapshot before change |
| `new_data` | `JSONB` | `NULL` | `NULL` | Snapshot after change |
| `idempotency_key` | `TEXT` | `NULL` | `NULL` | Associated idempotency key |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Immutable event timestamp |

---

## Module 3: Commercial Operations & Banking (10 Tables)

### 3.1 `public.customers`
Accounts Receivable (AR) customer master per company.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, code)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Customer name (EN) |
| `name_ar` | `TEXT` | `NOT NULL` | — | Customer name (AR) |
| `tax_number` | `TEXT` | `NULL` | `NULL` | Customer VAT/Tax ID |
| `email` | `TEXT` | `NULL` | `NULL` | Billing email |
| `phone` | `TEXT` | `NULL` | `NULL` | Contact phone |
| `billing_address` | `TEXT` | `NULL` | `NULL` | Billing address |
| `default_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `receivable_account_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, receivable_account_id) -> chart_of_accounts(company_id, id)` |
| `credit_limit` | `NUMERIC(19,4)` | `NOT NULL` | `0` | `CHECK (credit_limit >= 0)` |
| `payment_terms_days` | `INTEGER` | `NOT NULL` | `30` | `CHECK (payment_terms_days >= 0)` |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 3.2 `public.suppliers`
Accounts Payable (AP) supplier/vendor master per company.

| Column | Type | Nullable | Default | Constraints & Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | `NOT NULL` | `gen_random_uuid()` | `PRIMARY KEY`, `UNIQUE (company_id, id)` |
| `company_id` | `UUID` | `NOT NULL` | — | `FK -> companies(id) ON DELETE CASCADE` |
| `code` | `TEXT` | `NOT NULL` | — | `UNIQUE (company_id, code)` |
| `name_en` | `TEXT` | `NOT NULL` | — | Supplier name (EN) |
| `name_ar` | `TEXT` | `NOT NULL` | — | Supplier name (AR) |
| `tax_number` | `TEXT` | `NULL` | `NULL` | Supplier VAT/Tax ID |
| `email` | `TEXT` | `NULL` | `NULL` | Contact email |
| `phone` | `TEXT` | `NULL` | `NULL` | Contact phone |
| `remittance_address` | `TEXT` | `NULL` | `NULL` | Address |
| `default_currency` | `CHAR(3)` | `NOT NULL` | — | `FK -> currencies(code)` |
| `payable_account_id` | `UUID` | `NOT NULL` | — | Composite `FK (company_id, payable_account_id) -> chart_of_accounts(company_id, id)` |
| `payment_terms_days` | `INTEGER` | `NOT NULL` | `30` | `CHECK (payment_terms_days >= 0)` |
| `is_active` | `BOOLEAN` | `NOT NULL` | `true` | Active status |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Created timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | `now()` | Updated timestamp |

### 3.3 `public.sales_invoices` & 3.4 `public.sales_invoice_lines`
Customer AR invoices and line items with transaction & base currency amounts, tax amounts, cost center/project dimensions, and link to `posted_journal_entry_id`.

### 3.5 `public.purchase_invoices` & 3.6 `public.purchase_invoice_lines`
Supplier AP bills and line items with transaction & base currency amounts, tax amounts, cost center/project dimensions, and link to `posted_journal_entry_id`.

### 3.7 `public.bank_accounts` & 3.8 `public.bank_transactions`
Company bank/cash accounts linked to a COA `bank_cash` GL control account (`gl_account_id`), IBAN/account number, currency, and statement transactions for bank reconciliation.

### 3.9 `public.receipts` & 3.10 `public.payments`
Customer cash/bank receipts (`receipts`) and Supplier disbursements (`payments`) with explicit `transaction_currency`, `base_currency`, `exchange_rate`, `idempotency_key`, and `posted_journal_entry_id`.

---

## Module 4: Cost Accounting & Budgeting (6 Tables)

### 4.1 `public.cost_centers`
Hierarchical cost centers per company (`parent_cost_center_id`, `department_id`, `is_postable`).

### 4.2 `public.projects`
Projects, Events, Service Contracts, and Manufacturing Orders per company (`project_kind`, `customer_id`, `default_cost_center_id`, `branch_id`, `contract_value`, `budget_cost`, `status`).

### 4.3 `public.allocation_rules` & 4.4 `public.cost_allocations`
Overhead and shared-cost distribution rules (`allocation_rules` with JSONB target weights totaling 100%) and executed period cost allocation runs (`cost_allocations`) linked to their generated `posted_journal_entry_id`.

### 4.5 `public.budgets` & 4.6 `public.budget_lines`
Approved financial budgets per company and fiscal year (`budgets`), broken down by `fiscal_period_id`, `account_id`, `cost_center_id`, and `project_id` (`budget_lines`) for real-time Budget vs. Actual variance reporting.
