# Multi-Company Financial ERP — Row-Level Security (RLS) & Access Control Specification

## 1. Security Principles

1. **Default-Deny Across All 26 Tables**:
   Every table in `public` executes both `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and `ALTER TABLE ... FORCE ROW LEVEL SECURITY`. Unauthenticated (`anon`) requests cannot read or write any company or financial data (only `public.currencies` ISO reference codes are readable).
2. **Membership-Driven Tenant Boundary (`company_id`)**:
   Every query is filtered by `public.user_has_company_access(company_id)` which verifies an active (`is_active = true`) row in `public.company_memberships` for `(company_id, auth.uid())`.
3. **Role-Scoped Mutation Boundary**:
   Write operations (`INSERT`, `UPDATE`, `DELETE`) require `public.user_has_company_write_access(company_id)` which restricts mutations to operational/accounting roles (`owner`, `company_admin`, `chief_accountant`, `accountant`, `project_manager`) while `auditor` and `viewer` roles are strictly read-only.
4. **Zero Self-Granting / Privilege Escalation Prevention (Rule 14)**:
   - **RLS Policy `memberships_insert_authorized`**: Calls `public.user_can_insert_membership(company_id, user_id, role)`.
     - An authenticated user can enroll themselves as `'owner'` **if and only if** `companies.created_by = auth.uid()` AND the company currently has `0` existing memberships (initial company creation bootstrap).
     - For any company that already has at least one member, only an active `'owner'` or `'company_admin'` of that company can insert a new membership.
     - Only an existing `'owner'` can assign `role = 'owner'`.
   - **Database Trigger `trg_enforce_company_membership_security`**:
     - Defense-in-depth trigger on `public.company_memberships` that blocks any `INSERT`, `UPDATE`, or `DELETE` attempting to self-enroll or escalate `role` or `permissions`.
5. **Immutable Audit Trail (`public.audit_logs`)**:
   - `audit_logs` defines `SELECT` and `INSERT` policies only—no `UPDATE` or `DELETE` policies exist, and `trg_prevent_audit_log_mutation` raises an exception on any `UPDATE` or `DELETE`.

---

## 2. RLS Policy Matrix by Table Group

| Table(s) | `SELECT` Policy | `INSERT` Policy | `UPDATE` Policy | `DELETE` Policy |
| :--- | :--- | :--- | :--- | :--- |
| `currencies` | `true` (All roles) | None (Admin/Migration only) | None | None |
| `companies` | `user_has_company_access(id) OR created_by = auth.uid()` | `auth.uid() IS NOT NULL AND created_by = auth.uid()` | `user_has_company_admin_access(id)` | None (Deactivate via `is_active = false`) |
| `company_memberships` | `user_id = auth.uid() OR user_has_company_access(company_id)` | `user_can_insert_membership(company_id, user_id, role)` | `user_has_company_admin_access(company_id)` | `user_has_company_admin_access(company_id)` |
| `audit_logs` | `user_has_company_access(company_id)` | `user_has_company_write_access(company_id)` | **BLOCKED ( Policy + Trigger )** | **BLOCKED ( Policy + Trigger )** |
| **All 22 Operational, Accounting, Commercial, Banking & Cost Tables** | `user_has_company_access(company_id)` | `user_has_company_write_access(company_id)` | `user_has_company_write_access(company_id)` (+ Immutability Trigger on Posted GL) | `user_has_company_write_access(company_id)` (+ Immutability Trigger on Posted GL) |
