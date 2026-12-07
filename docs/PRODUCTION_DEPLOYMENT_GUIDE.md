# Multi-Company Financial ERP — Production Deployment, Migration & Rollback Guide

## 1. Environment Separation Architecture

Never share a single Supabase database or secret key across local development and production. Maintain three strictly isolated environments:

| Environment | Hosting / Runtime | Supabase Project | Branch | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Development (`local`)** | `http://localhost:3000` | `erp-dev` (or local Supabase CLI) | Feature branches | Local coding, unit/integration testing |
| **Preview / Staging (`preview`)** | `https://<branch>-erp.vercel.app` | `erp-staging` | Pull Requests / `staging` | Pre-release QA, UAT, migration rehearsals |
| **Production (`production`)** | `https://erp.yourdomain.com` | `erp-production` | `main` | Live financial operations |

---

## 2. Connecting GitHub to Vercel

1. **Push Repository to GitHub**:
   - Confirm `.gitignore` excludes `.env`, `.env*.local`, `.vercel`, and `/node_modules`.
   - Confirm `.env.example` and `.env.production.example` contain **zero** real JWT keys or passwords (`npm run test:readiness` verifies this automatically).
2. **Import Project in Vercel**:
   - Sign in to [Vercel Dashboard](https://vercel.com/dashboard) $\rightarrow$ **Add New...** $\rightarrow$ **Project**.
   - Select the GitHub repository.
   - **Framework Preset**: `Next.js`
   - **Build Command**: `npm run build`
   - **Install Command**: `npm install`
   - **Output Directory**: `.next` (default)

---

## 3. Environment Variables & Secret Management in Vercel

Navigate to **Vercel Project $\rightarrow$ Settings $\rightarrow$ Environment Variables** and configure the following variables scoped separately for **Production** vs. **Preview**:

| Variable Name | Visibility Scope | Required | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser & Server) | **Yes** | HTTPS URL of the target Supabase project (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Browser & Server) | **Yes** | Publishable anonymous (`anon`) JWT key for the target Supabase project |
| `NEXT_PUBLIC_APP_URL` | Public (Browser & Server) | **Yes** | Canonical HTTPS URL of the deployment (`https://erp.yourdomain.com`) |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | Public (Browser & Server) | **Yes** | Default UI language (`ar` for Arabic RTL or `en` for English LTR) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only (Sensitive)** | Optional | Service Role key (mark **Sensitive** in Vercel; never prefix with `NEXT_PUBLIC_`) |
| `DATABASE_URL` | **Server-Only (Sensitive)** | Optional | Transaction Pooler PostgreSQL URI (`port 6543` with `?pgbouncer=true`) for read-only catalog inspection |

### Critical Secret Hygiene Rules
- **Never** prefix `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` with `NEXT_PUBLIC_`.
- If a `SUPABASE_SERVICE_ROLE_KEY` or database password is ever pasted into a tracked file or chat log, rotate it immediately in **Supabase Dashboard $\rightarrow$ Project Settings $\rightarrow$ API / Database**.

---

## 4. Supabase Authentication & Security Configuration

In your Production **Supabase Dashboard**:
1. **Authentication $\rightarrow$ URL Configuration**:
   - Set **Site URL** to `https://erp.yourdomain.com`.
   - Add Redirect URLs:
     - `https://erp.yourdomain.com/**`
     - `https://erp.yourdomain.com/reset-password`
     - `https://*-<your-vercel-team>.vercel.app/**` (if using Preview deployments with Staging Supabase)
2. **Authentication $\rightarrow$ Providers $\rightarrow$ Email**:
   - Enable **Confirm email** in production.
   - Configure custom SMTP (e.g., Resend, AWS SES, Postmark) for reliable delivery of password resets and user invitations.

---

## 5. Controlled Database Migration Procedure

Never execute unreviewed or destructive SQL against the production database.

### Step 1 — Pre-Migration Inspection
Run the read-only catalog inspector against the target database before applying any migration:
```bash
npm run db:inspect
```

### Step 2 — Ordered Schema Migrations
Apply the approved migrations in strict numerical order during a scheduled maintenance window:
1. `supabase/migrations/0001_erp_core_schema.sql` — Organization, Currencies, Fiscal Periods, COA, Journal Entries, Partners, Cost Centers, Projects, RLS helpers, and triggers.
2. `supabase/migrations/0002_complete_phase2_schema.sql` — Accounting Documents, Posting Sequences, Sales/Purchase Invoices & Lines, Receipts, Payments, Bank Accounts & Transactions, Cost Allocations, Allocation Rules, Budgets & Lines, and atomic reversal RPCs.

### Step 3 — Post-Migration Verification
Immediately after applying migrations, run:
```bash
npm run db:inspect
npm run test:readiness
```
Confirm all **26 tables** exist in `public` and all **Row-Level Security (RLS)** policies are active.

---

## 6. Backups, Point-in-Time Recovery (PITR) & Rollback Procedures

### 6.1 Database Backup Strategy
1. **Automated Daily Backups & PITR**:
   - Enable **Point-in-Time Recovery (PITR)** in Supabase Production (allows restoring the PostgreSQL cluster to any second within the retention window).
2. **Pre-Release Logical Snapshot**:
   - Before applying any schema migration, take a manual logical backup:
     ```bash
     pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="backup_pre_release_$(date +%Y%m%d_%H%M%S).dump"
     ```

### 6.2 Application Rollback (Vercel Instant Rollback)
If a frontend or Server Action regression is detected after deployment:
1. Open **Vercel Dashboard $\rightarrow$ Deployments**.
2. Locate the last known-good production deployment.
3. Click **$\cdots$ $\rightarrow$ Instant Rollback** (restores traffic in $< 5$ seconds without rebuilding).

### 6.3 Database & Financial Rollback Rules
- **Schema Rollback**:
  - Prefer forward-compatible migrations (add nullable columns/tables first; never drop columns containing financial history).
  - If a catastrophic database failure occurs during a maintenance window, restore from the pre-release `pg_dump` snapshot or Supabase PITR timestamp immediately prior to the migration.
- **Financial Data Correction**:
  - **Posted journal entries (`status = 'posted'`) must never be deleted or mutated via SQL.**
  - Any erroneous financial posting in production must be corrected using the built-in atomic reversal RPC (`public.erp_reverse_journal_entry`) so a complete, immutable audit trail is preserved in `journal_entries` and `audit_logs`.
