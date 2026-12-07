# Multi-Company Financial ERP — Phase 2 Migration Review Checklist

> **CRITICAL GOVERNANCE RULE:** Do not apply these draft migrations locally or remotely without explicit architectural review and approval.

---

## 1. Pre-Migration Verification Checklist

- [x] **Live Baseline Verified**: Ran `npm.cmd run db:inspect` against `https://hdokapcxnaeqpdbfppwz.supabase.co` (`PostgreSQL 17.12`).
- [x] **Zero Data Loss Risk Confirmed**: Confirmed that existing Phase 1 tables (`companies`, `company_memberships`, `fiscal_years`, `accounting_periods`, `chart_of_accounts`, `cost_centers`, `projects`, `business_partners`, `journal_entries`, `journal_lines`, `exchange_rates`) contain `0` operational rows, and `currencies` contains `10` ISO-4217 rows.
- [x] **Composite Foreign Key Integrity**: Every child table includes `company_id UUID NOT NULL` and references parent tables via `FOREIGN KEY (company_id, <parent_id>) REFERENCES public.<parent_table> (company_id, id)`.
- [x] **Exact Decimal Arithmetic**: All monetary columns use `NUMERIC(19, 4)`, exchange rates use `NUMERIC(19, 8)`, and tax/allocation rates use `NUMERIC(9, 4)`. No `FLOAT` or `REAL` types exist anywhere in the schema.
- [x] **Privilege Escalation Prevention**: `company_memberships` is guarded by both `user_can_insert_membership()` RLS `WITH CHECK` policy and `trg_enforce_company_membership_security` `BEFORE INSERT OR UPDATE OR DELETE` trigger.

---

## 2. Ordered Migration Execution Sequence (Upon Approval)

1. **[0002_phase2_organization_and_accounting.sql](../../supabase/migrations/0002_phase2_organization_and_accounting.sql)**
   - Creates `branches`, `departments`, `posting_sequences`, `accounting_documents`, `audit_logs`.
   - Harmonizes `accounting_periods` → `fiscal_periods` and `journal_lines` → `journal_entry_lines`.
   - Standardizes `base_debit` / `base_credit` and adds multi-currency header totals and `idempotency_key` to `journal_entries`.
2. **[0003_phase2_commercial_and_banking.sql](../../supabase/migrations/0003_phase2_commercial_and_banking.sql)**
   - Creates `customers`, `suppliers`, `sales_invoices`, `sales_invoice_lines`, `purchase_invoices`, `purchase_invoice_lines`, `bank_accounts`, `bank_transactions`, `receipts`, `payments`.
3. **[0004_phase2_cost_accounting_and_budgets.sql](../../supabase/migrations/0004_phase2_cost_accounting_and_budgets.sql)**
   - Enhances `cost_centers` and `projects` with `branch_id` and `department_id`.
   - Creates `allocation_rules`, `cost_allocations`, `budgets`, `budget_lines`.
   - Links invoice lines and journal lines to cost centers and projects via composite foreign keys.
4. **[0005_phase2_posting_engine_audit_and_rls.sql](../../supabase/migrations/0005_phase2_posting_engine_audit_and_rls.sql)**
   - Creates all composite indexes for multi-company queries.
   - Installs `prevent_audit_log_mutation()`, `enforce_company_membership_security()`, `erp_next_document_number()`, `enforce_journal_line_immutability()`, `enforce_journal_posting_invariants()`, and `erp_reverse_journal_entry()`.
   - Enables and forces Row-Level Security (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`) across all 26 tables.

---

## 3. Post-Migration Verification Checklist (After Approval)

- [ ] Run [scripts/test-phase2-schema.sql](../../scripts/test-phase2-schema.sql) in the Supabase SQL Editor and confirm output: `ALL PHASE 2 FINANCIAL & SECURITY INVARIANT TESTS PASSED SUCCESSFULLY!`.
- [ ] Run `npm.cmd run db:inspect` and confirm all 26 Phase 2 tables report `EXISTS`.
- [ ] Run [scripts/inspect-database.sql](../../scripts/inspect-database.sql) and verify `rls_enabled = true` and `rls_forced = true` on all 26 tables.
