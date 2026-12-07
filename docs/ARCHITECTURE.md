# Multi-Company Accounting & Financial Management ERP — Architecture Specification

## 1. Executive Summary

This system is a production-grade **Multi-Company Accounting & Financial Management ERP** architected for legally independent entities operating across diverse business models:
- **Services** (professional services, consulting, recurring billing)
- **Trading** (wholesale/retail distribution, procurement, landed cost, inventory valuation)
- **Manufacturing** (bill of materials, work-in-progress, production cost absorption)
- **Projects** (contract accounting, milestone billing, WBS cost tracking, retention)
- **Events** (event budgeting, sponsorship/ticketing revenue, vendor commitment tracking)

The platform natively supports **English (LTR)** and **Arabic (RTL)** interfaces and dual-language master data (`name_en`, `name_ar`) while enforcing strict **IFRS / GAAP double-entry bookkeeping** at both the application and PostgreSQL database levels.

---

## 2. Technology Stack & Architectural Layers

| Layer | Technology | Role & Justification |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + React 19 | Hybrid Server Components (RSC) for secure server-side data fetching and Client Components for interactive ledger grids |
| **Language** | TypeScript (`strict: true`) | End-to-end compile-time type safety with `noUncheckedIndexedAccess` |
| **Styling & RTL/LTR** | Tailwind CSS + Logical Properties + `shadcn/ui` | Direction-aware (`dir="rtl"` / `dir="ltr"`) UI primitives using CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`) |
| **Database** | Supabase PostgreSQL | ACID-compliant relational engine with Row-Level Security (RLS), `NUMERIC(19,4)` fixed-point arithmetic, and PL/pgSQL transactional integrity |
| **Authentication** | Supabase Auth (`@supabase/ssr`) | Cookie-based SSR session management, JWT claims, multi-company membership resolution |
| **Validation** | Zod | Runtime schema validation for environment variables, API payloads, and double-entry balance invariants |
| **Analytics** | Recharts | Responsive financial visualizations (cash flow trends, revenue/expense breakdown, budget vs. actuals) |
| **Deployment** | Vercel | Edge-ready serverless deployment with strict server/client environment isolation |

---

## 3. Multi-Company Tenancy & Domain Isolation Model

Every legally independent company (`company_id`) functions as a **strictly isolated accounting boundary** while allowing authorized users (e.g., group CFOs, external auditors, shared service accountants) to switch seamlessly between companies they have permission to access.

```mermaid
erDiagram
    USERS ||--o{ COMPANY_MEMBERSHIPS : "has access via"
    COMPANIES ||--o{ COMPANY_MEMBERSHIPS : "grants access to"
    COMPANIES ||--o{ FISCAL_YEARS : "defines"
    FISCAL_YEARS ||--o{ ACCOUNTING_PERIODS : "contains"
    COMPANIES ||--o{ CHART_OF_ACCOUNTS : "owns"
    COMPANIES ||--o{ COST_CENTERS : "structures"
    COMPANIES ||--o{ PROJECTS : "manages"
    COMPANIES ||--o{ BUSINESS_PARTNERS : "transacts with (Customers/Suppliers)"
    COMPANIES ||--o{ JOURNAL_ENTRIES : "records"
    JOURNAL_ENTRIES ||--|{ JOURNAL_LINES : "comprises (Debit = Credit)"
    CHART_OF_ACCOUNTS ||--o{ JOURNAL_LINES : "posts to"
    COST_CENTERS ||--o{ JOURNAL_LINES : "allocates to"
    PROJECTS ||--o{ JOURNAL_LINES : "tracks"
    ACCOUNTING_PERIODS ||--o{ JOURNAL_ENTRIES : "governs posting window"
```

### 3.1 Multi-Entity Isolation Invariants
1. **Mandatory `company_id` Partitioning**: Every operational and financial table (`chart_of_accounts`, `fiscal_years`, `accounting_periods`, `customers`, `suppliers`, `cost_centers`, `projects`, `journal_entries`, `journal_lines`) carries a `NOT NULL` `company_id` foreign key and composite foreign keys `(company_id, id)` to prevent cross-company reference leakage.
2. **Independent Accounting Configurations per Company**:
   - **Business Activity Type**: `services` | `trading` | `manufacturing` | `projects` | `events` (or hybrid).
   - **Currency Configuration**: Functional/Base Currency (e.g., `SAR`, `AED`, `EGP`, `USD`) and Reporting Currency, with historical exchange rate tables.
   - **Independent Chart of Accounts (COA)**: Hierarchical tree with company-specific account codes, bilingual titles (`name_en`, `name_ar`), account nature (`asset`, `liability`, `equity`, `revenue`, `cogs`, `expense`), and postability rules.
   - **Independent Fiscal Calendars**: Custom fiscal year start/end dates and monthly/quarterly periods (`open`, `soft_closed`, `locked`).

---

## 4. Core ERP Modules

### Module 1: Organization, Companies & Access Control (`src/features/companies`)
- Legal entity profile (Commercial Registration, Tax/VAT Number, Base & Reporting Currencies, Business Activity Profile).
- User-to-Company role assignments (`owner`, `company_admin`, `chief_accountant`, `accountant`, `project_manager`, `auditor`, `viewer`).
- Granular permission matrix per module (`gl.post`, `gl.approve`, `period.close`, `ar.invoice`, `ap.bill`, `reports.view`).

### Module 2: Fiscal Years & Accounting Periods (`src/features/fiscal-periods`)
- Fiscal year lifecycle (`draft` -> `active` -> `closed`).
- Accounting period states:
  - `open`: Standard posting permitted.
  - `soft_closed`: Only users with `period.override` (Chief Accountant/Admin) can post adjusting entries.
  - `locked`: Permanently sealed; no insertions or mutations allowed.
- Automated Year-End Closing routine that closes `revenue`, `cogs`, and `expense` accounts into `retained_earnings`.

### Module 3: Chart of Accounts (`src/features/chart-of-accounts`)
- Multi-level hierarchical structure (`parent_account_id`, materialized `path` or `level`).
- Distinction between **Control/Header Accounts** (`is_postable = false`) and **Ledger/Leaf Accounts** (`is_postable = true`).
- Sub-ledger control flags (`ar_control`, `ap_control`, `bank_cash`, `tax_control`, `inventory_control`).
- Mandatory dimension rules per account (e.g., requiring `cost_center_id` or `project_id` on all P&L accounts).

### Module 4: General Ledger & Double-Entry Engine (`src/features/general-ledger`)
- **Strict Double-Entry Invariant**:
  $$\sum_{i=1}^{n} \text{Debit}_i = \sum_{i=1}^{n} \text{Credit}_i \quad \text{and} \quad \forall i, \; (\text{Debit}_i > 0 \;\oplus\; \text{Credit}_i > 0)$$
- Multi-currency support on every journal line:
  - `transaction_currency`, `exchange_rate`
  - `transaction_debit`, `transaction_credit`
  - `functional_debit`, `functional_credit` (stored as `NUMERIC(19, 4)`)
- Immutable posting workflow: `draft` -> `pending_approval` -> `posted` -> `reversed` (via linked reversal entry; posted entries are never mutated or deleted).

### Module 5: Customers / AR & Suppliers / AP (`src/features/partners`)
- Unified or segregated Customer & Supplier sub-ledgers linked to COA Receivable/Payable control accounts.
- Credit limits, payment terms, tax profiles (VAT/WHT), sales invoices, purchase bills, receipt/payment vouchers, and aging schedules (0–30, 31–60, 61–90, 90+ days).

### Module 6: Cost Centers & Projects (`src/features/cost-centers`, `src/features/projects`)
- **Cost Centers**: Hierarchical cost/profit centers for departmental, branch, or production line allocation.
- **Projects & Events**: Project master with client linkage, contract value, budget baselines, start/end dates, status (`planning`, `active`, `on_hold`, `completed`, `cancelled`), and real-time profitability derived from tagged GL lines.

### Module 7: Financial Statements & Analytics (`src/features/reports`)
- **Trial Balance**: Opening balance, period movement (Debit/Credit), and closing balance by account hierarchy.
- **Statement of Profit or Loss (Income Statement)**: Multi-step P&L filterable by period, cost center, and project.
- **Statement of Financial Position (Balance Sheet)**: Assets = Liabilities + Equity verification across any reporting date.
- **Statement of Cash Flows**: Direct/Indirect cash flow categorization.
- **Zero Fake Numbers Policy**: All financial figures are computed exclusively from database queries over posted journal lines using exact decimal arithmetic (`NUMERIC(19,4)`).

---

## 5. Bilingual (Arabic & English) & RTL/LTR Architecture

1. **Locale Routing & Context**:
   - Instant toggle between **English (`en`, `dir="ltr"`)** and **Arabic (`ar`, `dir="rtl"`)** persisted via cookie (`NEXT_LOCALE`) and React context.
2. **Logical CSS Layout**:
   - All components use Tailwind logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s`, `border-e`) so layouts mirror cleanly between LTR and RTL without layout shift.
3. **Bilingual Database Records**:
   - Master records (Companies, Accounts, Cost Centers, Projects, Partners) maintain `name_en` and `name_ar` columns, displaying the active locale's label with automatic fallback.
4. **Financial Typography**:
   - Tabular numerals (`font-variant-numeric: tabular-nums`) ensure vertical decimal alignment in all financial statements and journal entry tables regardless of active language.

---

## 6. Security Architecture

1. **Zero Secret Exposure**:
   - Browser code receives only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are restricted to server-only modules protected by `import "server-only"` and strict Zod runtime checks.
2. **Row-Level Security (RLS) by Default**:
   - Every table in `public` must have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.
   - RLS policies verify that `auth.uid()` holds an active membership in `company_memberships` for the row's `company_id` with the required role/permission.
3. **Database-Enforced Accounting Integrity**:
   - Posting a journal entry is executed inside a single PostgreSQL transaction (RPC) that verifies:
     - Target accounting period is `open` (or `soft_closed` with override privilege).
     - All referenced accounts, cost centers, and projects belong to the same `company_id`.
     - All referenced accounts have `is_postable = true` and `is_active = true`.
     - Total functional debits equal total functional credits (`SUM(functional_debit) = SUM(functional_credit) > 0`).
4. **Resilient Authentication Layer**:
   - During Phase 1 and initial onboarding (before migrations are applied), the authentication and session layer gracefully inspects whether `auth.uid()` is authenticated and handles missing ERP tables (`42P01` `undefined_table`) without crashing the UI, surfacing a clear schema-readiness status instead.

---

## 7. Phased Implementation Roadmap

| Phase | Milestone | Scope & Deliverables |
| :--- | :--- | :--- |
| **Phase 1** | **Foundation, SSR Auth, i18n & DB Inspection** *(Current)* | Project initialization, feature-based architecture, strict TypeScript/Zod env validation, Supabase SSR clients, resilient auth middleware, RTL/LTR Arabic & English workspace shell, read-only SQL inspection suite, architecture specification. |
| **Phase 2** | **Core Database Schema, RLS & Accounting Invariants** | DDL migrations for `companies`, `company_memberships`, `currencies`, `fiscal_years`, `accounting_periods`, `chart_of_accounts`, `cost_centers`, `projects`, `partners`, `journal_entries`, `journal_lines`, RLS policies, and atomic posting PL/pgSQL functions. |
| **Phase 3** | **Multi-Company Onboarding, RBAC & Master Data** | Company creation/switching, user invitations & role matrices, Fiscal Calendar manager, hierarchical Chart of Accounts builder (with industry templates for Services, Trading, Manufacturing, Projects, Events). |
| **Phase 4** | **General Ledger, Journal Entry Workstation & Approval Workflow** | Split-pane bilingual Journal Entry grid, real-time balance validation, multi-currency conversion, cost center/project tagging, draft -> approval -> posting -> reversal lifecycle. |
| **Phase 5** | **Sub-Ledgers: Customers (AR), Suppliers (AP), Cost Centers & Projects** | Customer & supplier master, sales invoices, purchase bills, payment/receipt vouchers with automatic GL posting, project budget vs. actual tracking. |
| **Phase 6** | **Financial Statements, Consolidation & Executive Analytics** | Trial Balance, Income Statement, Balance Sheet, Cash Flow Statement, Aging Reports, Cost Center & Project Profitability matrices, Recharts drill-down analytics. |
| **Phase 7** | **Audit Trail, Period Closing & Production Hardening** | Immutable audit logs, automated Year-End Closing wizard, CSV/Excel/PDF bilingual financial exports, E2E verification, and Vercel deployment readiness. |

---

## 8. Verified Phase 1 Database Inspection Baseline

- **Inspected Timestamp**: `2026-11-17T09:41:39.657109+00:00`
- **Supabase Project**: `https://hdokapcxnaeqpdbfppwz.supabase.co`
- **PostgreSQL Engine**: `PostgreSQL 17.12 on aarch64-unknown-linux-gnu (64-bit)`
- **Server Timezone**: `UTC`
- **Installed Extensions**: `plpgsql (1.0)`, `pgcrypto (1.3)`, `uuid-ossp (1.1)`, `pg_stat_statements (1.11)`, `supabase_vault (0.3.2)`
- **Existing Schemas**: `public`, `auth`, `storage`, `realtime`, `extensions`, `graphql`, `graphql_public`, `vault`
- **Public Schema State**: Clean greenfield state (`0` tables, `0` views, `0` columns, `0` constraints, `0` indexes, `0` RLS policies, `0` custom enums, `0` custom triggers/functions).

