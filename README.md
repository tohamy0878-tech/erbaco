# Pro Pyramakerz Global (Pyramakerz®) — Enterprise Financial ERP
## برو بريمكيزر جلوبل — منظومة الإدارة المالية والمحاسبية متعددة الشركات (عربي / English)

Production-grade bilingual (**Arabic RTL** / **English LTR**) Multi-Company Financial & Cost Accounting ERP built on **Next.js 15 App Router**, **TypeScript (strict)**, **Tailwind CSS**, and **Supabase PostgreSQL 17 (RLS)**.

### Core Modules
- **Executive Command Dashboard:** Real-time financial KPIs, period performance analytics, financial position breakdown, and recent posted journals.
- **General Ledger & Final Approved Unified IFRS COA (406 Accounts):** Hierarchical 6-level Chart of Accounts (Classes `1–5`), double-entry journals with PostgreSQL balancing triggers, Trial Balance, Account Statements, and bulk Excel/CSV/PDF import & export.
- **Sales & Receivables (AR) / Purchases & Payables (AP):** Full invoicing, credit/debit notes, payments/receipts, and aging schedules.
- **Cash & Treasury:** Cashboxes, bank accounts, internal transfers, and reconciliation.
- **Cost Accounting & Projects:** Cost centers, project profitability, overhead allocation, budgets, and break-even analysis.
- **Fixed Assets (IAS 16) & Intangible Assets (IAS 38 / IAS 36):** Asset registers, automated monthly depreciation/amortization schedules, impairment testing, license expiry alerts, and balanced disposal journals.
- **Financial Statements & Intelligence:** Balance Sheet, Income Statement, Cash Flow Statement, Group Consolidation, financial ratios, and comparative variance analysis.
- **Multi-Company Governance & RBAC:** Tenant-isolated entities, branches, departments, fiscal calendars, and granular role permissions.

---

## Environment Variables (`.env.local`)

Copy `.env.example` to `.env.local` and configure your Supabase credentials (never commit `.env.local`):

| Variable | Scope | Required | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Yes | Your Supabase Project URL (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Yes | Your Supabase anonymous/publishable key |
| `NEXT_PUBLIC_APP_URL` | Public | Optional | Defaults to `http://localhost:3000` |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | Public | Optional | Defaults to `ar` (`ar` for Arabic RTL, `en` for English LTR) |
| `DATABASE_URL` | Server-Only | Optional | PostgreSQL connection string for SQL inspection scripts |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-Only | Optional | Service role key (never exposed to browser) |

---

## Development & Verification Commands

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Run TypeScript check and full test suite
npm run test:all

# Production build
npm run build
```
