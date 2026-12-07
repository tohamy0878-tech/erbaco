# Multi-Company Financial ERP — Entity Relationship Diagram (ERD)

## 1. Complete 26-Table Enterprise ERD

All operational, accounting, commercial, banking, and cost-accounting tables enforce **strict tenant isolation** via `company_id` and **composite foreign keys** `(company_id, id)` to guarantee that cross-company data references are impossible at the PostgreSQL engine level.

```mermaid
erDiagram
    %% =========================================================================
    %% MODULE 1: ORGANIZATION
    %% =========================================================================
    CURRENCIES ||--o{ COMPANIES : "base_currency / reporting_currency"
    COMPANIES ||--o{ COMPANY_MEMBERSHIPS : "grants access to"
    COMPANIES ||--o{ BRANCHES : "operates"
    COMPANIES ||--o{ DEPARTMENTS : "structures"
    BRANCHES ||--o{ DEPARTMENTS : "hosts"
    COMPANIES ||--o{ FISCAL_YEARS : "defines"
    FISCAL_YEARS ||--o{ FISCAL_PERIODS : "divides into"
    COMPANIES ||--o{ EXCHANGE_RATES : "maintains rates"
    CURRENCIES ||--o{ EXCHANGE_RATES : "from_currency / to_currency"

    %% =========================================================================
    %% MODULE 2: GENERAL ACCOUNTING
    %% =========================================================================
    COMPANIES ||--o{ CHART_OF_ACCOUNTS : "owns COA"
    CHART_OF_ACCOUNTS ||--o{ CHART_OF_ACCOUNTS : "parent_account_id"
    COMPANIES ||--o{ POSTING_SEQUENCES : "generates gapless numbers"
    FISCAL_YEARS ||--o{ POSTING_SEQUENCES : "scopes sequence"
    COMPANIES ||--o{ ACCOUNTING_DOCUMENTS : "stores source docs"
    COMPANIES ||--o{ JOURNAL_ENTRIES : "records headers"
    FISCAL_YEARS ||--o{ JOURNAL_ENTRIES : "governs year"
    FISCAL_PERIODS ||--o{ JOURNAL_ENTRIES : "governs period"
    BRANCHES ||--o{ JOURNAL_ENTRIES : "originates in"
    ACCOUNTING_DOCUMENTS ||--o{ JOURNAL_ENTRIES : "attaches to"
    JOURNAL_ENTRIES ||--o| JOURNAL_ENTRIES : "reversed_entry_id"
    JOURNAL_ENTRIES ||--|{ JOURNAL_ENTRY_LINES : "contains balanced lines"
    CHART_OF_ACCOUNTS ||--o{ JOURNAL_ENTRY_LINES : "posts to leaf account"
    DEPARTMENTS ||--o{ JOURNAL_ENTRY_LINES : "tags department"
    COMPANIES ||--o{ AUDIT_LOGS : "records immutable trail"

    %% =========================================================================
    %% MODULE 3: COMMERCIAL OPERATIONS & BANKING
    %% =========================================================================
    COMPANIES ||--o{ CUSTOMERS : "manages AR partners"
    COMPANIES ||--o{ SUPPLIERS : "manages AP partners"
    CHART_OF_ACCOUNTS ||--o{ CUSTOMERS : "receivable_account_id"
    CHART_OF_ACCOUNTS ||--o{ SUPPLIERS : "payable_account_id"
    CUSTOMERS ||--o{ SALES_INVOICES : "billed via"
    SALES_INVOICES ||--|{ SALES_INVOICE_LINES : "itemizes"
    JOURNAL_ENTRIES ||--o| SALES_INVOICES : "posted_journal_entry_id"
    SUPPLIERS ||--o{ PURCHASE_INVOICES : "billed via"
    PURCHASE_INVOICES ||--|{ PURCHASE_INVOICE_LINES : "itemizes"
    JOURNAL_ENTRIES ||--o| PURCHASE_INVOICES : "posted_journal_entry_id"
    COMPANIES ||--o{ BANK_ACCOUNTS : "holds accounts"
    CHART_OF_ACCOUNTS ||--o{ BANK_ACCOUNTS : "gl_account_id"
    BANK_ACCOUNTS ||--o{ BANK_TRANSACTIONS : "records statement lines"
    CUSTOMERS ||--o{ RECEIPTS : "pays via"
    BANK_ACCOUNTS ||--o{ RECEIPTS : "deposited into"
    JOURNAL_ENTRIES ||--o| RECEIPTS : "posted_journal_entry_id"
    SUPPLIERS ||--o{ PAYMENTS : "paid via"
    BANK_ACCOUNTS ||--o{ PAYMENTS : "disbursed from"
    JOURNAL_ENTRIES ||--o| PAYMENTS : "posted_journal_entry_id"

    %% =========================================================================
    %% MODULE 4: COST ACCOUNTING & BUDGETING
    %% =========================================================================
    COMPANIES ||--o{ COST_CENTERS : "defines cost hierarchy"
    COST_CENTERS ||--o{ COST_CENTERS : "parent_cost_center_id"
    DEPARTMENTS ||--o{ COST_CENTERS : "linked to"
    COMPANIES ||--o{ PROJECTS : "manages projects/events"
    CUSTOMERS ||--o{ PROJECTS : "contracted for"
    COST_CENTERS ||--o{ PROJECTS : "default_cost_center_id"
    COST_CENTERS ||--o{ JOURNAL_ENTRY_LINES : "allocates cost"
    PROJECTS ||--o{ JOURNAL_ENTRY_LINES : "tracks project WBS"
    COMPANIES ||--o{ ALLOCATION_RULES : "configures overhead rules"
    COST_CENTERS ||--o{ ALLOCATION_RULES : "source_cost_center_id"
    ALLOCATION_RULES ||--o{ COST_ALLOCATIONS : "executes run"
    FISCAL_PERIODS ||--o{ COST_ALLOCATIONS : "period allocation"
    JOURNAL_ENTRIES ||--o| COST_ALLOCATIONS : "posted_journal_entry_id"
    COMPANIES ||--o{ BUDGETS : "approves budgets"
    FISCAL_YEARS ||--o{ BUDGETS : "for fiscal year"
    BUDGETS ||--|{ BUDGET_LINES : "allocates by period/account/dimension"
    CHART_OF_ACCOUNTS ||--o{ BUDGET_LINES : "budgeted account"
    FISCAL_PERIODS ||--o{ BUDGET_LINES : "budgeted period"
    COST_CENTERS ||--o{ BUDGET_LINES : "budgeted cost center"
    PROJECTS ||--o{ BUDGET_LINES : "budgeted project"
```

---

## 2. Composite Foreign Key Isolation Pattern

Every child relation in the schema includes `company_id UUID NOT NULL` and references its parent via a **two-column composite foreign key** `(company_id, <parent_id>)`:

```mermaid
flowchart LR
    subgraph Company_A ["Company A (company_id = UUID-A)"]
        COA_A["chart_of_accounts (company_id=UUID-A, id=ACC-1)"]
        FP_A["fiscal_periods (company_id=UUID-A, id=PER-1)"]
        JE_A["journal_entries (company_id=UUID-A, id=JE-1)"]
        JEL_A["journal_entry_lines (company_id=UUID-A, account_id=ACC-1)"]
    end

    subgraph Company_B ["Company B (company_id = UUID-B)"]
        COA_B["chart_of_accounts (company_id=UUID-B, id=ACC-9)"]
    end

    JE_A -->|"(company_id, fiscal_period_id)"| FP_A
    JEL_A -->|"(company_id, journal_entry_id)"| JE_A
    JEL_A -->|"(company_id, account_id)"| COA_A
    JEL_A -.->|"BLOCKED BY COMPOSITE FK"| COA_B
```
