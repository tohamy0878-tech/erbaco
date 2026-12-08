/**
 * Read-Only Supabase PostgreSQL Inspection Runner (`npm run db:inspect`)
 *
 * CRITICAL RULES ENFORCED:
 * 1. Strictly read-only (`SET default_transaction_read_only = on`).
 * 2. Never creates, modifies, or deletes any database objects.
 * 3. Never fabricates or pretends the database was inspected when credentials are missing.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";
import { inspectEnvironmentStatus } from "../src/config/env";

// Load .env.local first, then fallback to .env
const rootDir = process.cwd();
const envLocalPath = path.join(rootDir, ".env.local");
const envPath = path.join(rootDir, ".env");

if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

async function runDatabaseInspection(): Promise<void> {
  console.log("=============================================================================");
  console.log(" MULTI-COMPANY FINANCIAL ERP — READ-ONLY DATABASE INSPECTION");
  console.log("=============================================================================");
  console.log(`Timestamp : ${new Date().toISOString()}`);
  console.log(`Workspace : ${rootDir}`);
  console.log("-----------------------------------------------------------------------------");

  const envStatus = inspectEnvironmentStatus();

  if (!envStatus.isPublicEnvValid && !envStatus.isDatabaseUrlConfigured) {
    console.log("\n[STATUS] DATABASE NOT INSPECTED — CREDENTIALS ARE MISSING\n");
    console.log("No Supabase or PostgreSQL connection credentials were found in `.env.local` or `.env`.");
    console.log("In accordance with strict architectural rules, no database results have been fabricated.\n");
    console.log("Missing / Invalid Environment Variables:");
    for (const item of envStatus.missingOrInvalidVars) {
      console.log(`  - ${item.variable} (${item.scope}): ${item.message}`);
      console.log(`    Required for: ${item.requiredFor}`);
    }
    console.log("\nExact Connection Requirements to Enable Inspection:");
    console.log("  1. Copy `.env.example` to `.env.local` in the project root (`d:\\aco erb\\.env.local`).");
    console.log("  2. Populate the following variables from your Supabase Dashboard (Project Settings -> API & Database):");
    console.log("     - NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co");
    console.log("     - NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-public-key>");
    console.log("     - DATABASE_URL=postgresql://postgres.<your-project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres");
    console.log("  3. Re-run: `npm run db:inspect` (or execute `scripts/inspect-database.sql` directly in the Supabase SQL Editor).");
    console.log("=============================================================================");
    process.exitCode = 0;
    return;
  }

  // Case 1: Direct PostgreSQL connection string (`DATABASE_URL`) is available for full catalog inspection
  if (envStatus.isDatabaseUrlConfigured && process.env.DATABASE_URL) {
    console.log("[MODE] Direct Read-Only PostgreSQL Catalog Inspection via DATABASE_URL\n");
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      statement_timeout: 15000,
      query_timeout: 15000,
    });

    try {
      await client.connect();
      // Enforce read-only session at the PostgreSQL transaction level
      await client.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY;");

      const metaRes = await client.query<{
        database_name: string;
        connected_role: string;
        postgres_version: string;
        server_timezone: string;
      }>(`
        SELECT
          current_database() AS database_name,
          current_user AS connected_role,
          version() AS postgres_version,
          current_setting('TimeZone') AS server_timezone;
      `);

      const meta = metaRes.rows[0];
      console.log(`Connected Database : ${meta?.database_name}`);
      console.log(`Connected Role     : ${meta?.connected_role}`);
      console.log(`Server Timezone    : ${meta?.server_timezone}`);
      console.log(`PostgreSQL Version : ${meta?.postgres_version}\n`);

      // 1. Schemas
      const schemasRes = await client.query<{
        schema_name: string;
        schema_owner: string;
      }>(`
        SELECT
          n.nspname AS schema_name,
          pg_catalog.pg_get_userbyid(n.nspowner) AS schema_owner
        FROM pg_catalog.pg_namespace n
        WHERE n.nspname NOT LIKE 'pg_%'
          AND n.nspname <> 'information_schema'
        ORDER BY n.nspname;
      `);
      console.log(`--- 1. Non-System Schemas (${schemasRes.rowCount ?? 0}) ---`);
      console.table(schemasRes.rows);

      // 2. Tables & RLS status in public and application schemas
      const tablesRes = await client.query<{
        schema_name: string;
        table_name: string;
        object_type: string;
        rls_enabled: boolean;
        rls_forced: boolean;
        estimated_rows: string;
      }>(`
        SELECT
          n.nspname AS schema_name,
          c.relname AS table_name,
          CASE c.relkind
            WHEN 'r' THEN 'TABLE'
            WHEN 'p' THEN 'PARTITIONED TABLE'
            WHEN 'v' THEN 'VIEW'
            WHEN 'm' THEN 'MATERIALIZED VIEW'
            ELSE c.relkind::text
          END AS object_type,
          c.relrowsecurity AS rls_enabled,
          c.relforcerowsecurity AS rls_forced,
          c.reltuples::bigint::text AS estimated_rows
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname NOT IN (
          'pg_catalog', 'information_schema', 'pg_toast',
          'auth', 'storage', 'realtime', 'supabase_functions',
          'supabase_migrations', 'extensions', 'graphql',
          'graphql_public', 'pgsodium', 'pgsodium_masks', 'vault', 'net', 'cron'
        )
        AND n.nspname NOT LIKE 'pg_temp_%'
        AND c.relkind IN ('r', 'p', 'v', 'm')
        ORDER BY n.nspname, c.relname;
      `);
      console.log(`\n--- 2. Application Tables & Views (${tablesRes.rowCount ?? 0}) ---`);
      if ((tablesRes.rowCount ?? 0) === 0) {
        console.log("No application tables exist in `public` or custom schemas yet.");
      } else {
        console.table(tablesRes.rows);
      }

      // 3. Constraints
      const constraintsRes = await client.query<{
        schema_name: string;
        table_name: string;
        constraint_name: string;
        constraint_type: string;
        definition: string;
      }>(`
        SELECT
          n.nspname AS schema_name,
          t.relname AS table_name,
          con.conname AS constraint_name,
          CASE con.contype
            WHEN 'p' THEN 'PRIMARY KEY'
            WHEN 'f' THEN 'FOREIGN KEY'
            WHEN 'u' THEN 'UNIQUE'
            WHEN 'c' THEN 'CHECK'
            WHEN 'x' THEN 'EXCLUSION'
            ELSE con.contype::text
          END AS constraint_type,
          pg_catalog.pg_get_constraintdef(con.oid, true) AS definition
        FROM pg_catalog.pg_constraint con
        JOIN pg_catalog.pg_class t ON t.oid = con.conrelid
        JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname IN ('public', 'erp', 'accounting', 'finance', 'core')
        ORDER BY n.nspname, t.relname, con.contype, con.conname;
      `);
      console.log(`\n--- 3. Application Constraints (${constraintsRes.rowCount ?? 0}) ---`);
      if ((constraintsRes.rowCount ?? 0) > 0) {
        console.table(constraintsRes.rows);
      } else {
        console.log("No application constraints found.");
      }

      // 4. Indexes
      const indexesRes = await client.query<{
        schema_name: string;
        table_name: string;
        index_name: string;
        is_unique: boolean;
        is_primary: boolean;
      }>(`
        SELECT
          i.schemaname AS schema_name,
          i.tablename AS table_name,
          i.indexname AS index_name,
          idx.indisunique AS is_unique,
          idx.indisprimary AS is_primary
        FROM pg_catalog.pg_indexes i
        JOIN pg_catalog.pg_class c ON c.relname = i.indexname
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = i.schemaname
        JOIN pg_catalog.pg_index idx ON idx.indexrelid = c.oid
        WHERE i.schemaname IN ('public', 'erp', 'accounting', 'finance', 'core')
        ORDER BY i.schemaname, i.tablename, i.indexname;
      `);
      console.log(`\n--- 4. Application Indexes (${indexesRes.rowCount ?? 0}) ---`);
      if ((indexesRes.rowCount ?? 0) > 0) {
        console.table(indexesRes.rows);
      } else {
        console.log("No application indexes found.");
      }

      // 5. RLS Policies
      const policiesRes = await client.query<{
        schema_name: string;
        table_name: string;
        policy_name: string;
        cmd: string;
        permissive: string;
      }>(`
        SELECT
          p.schemaname AS schema_name,
          p.tablename AS table_name,
          p.policyname AS policy_name,
          p.cmd,
          p.permissive
        FROM pg_catalog.pg_policies p
        WHERE p.schemaname IN ('public', 'erp', 'accounting', 'finance', 'core')
        ORDER BY p.schemaname, p.tablename, p.policyname;
      `);
      console.log(`\n--- 5. Row-Level Security (RLS) Policies (${policiesRes.rowCount ?? 0}) ---`);
      if ((policiesRes.rowCount ?? 0) > 0) {
        console.table(policiesRes.rows);
      } else {
        console.log("No RLS policies found in application schemas.");
      }
    } catch (error) {
      console.error(
        "\n[ERROR] Failed to complete PostgreSQL catalog inspection:",
        error instanceof Error ? error.message : String(error)
      );
      process.exitCode = 1;
    } finally {
      await client.end().catch(() => undefined);
    }
    return;
  }

  // Case 2: Only NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY are configured
  if (envStatus.isPublicEnvValid) {
    console.log("[MODE] Supabase REST / PostgREST Schema & Auth Inspection (DATABASE_URL not set)\n");
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    // 1. Inspect PostgREST OpenAPI definition to discover all exposed tables/views in `public`
    try {
      const openApiRes = await fetch(`${supabaseUrl}/rest/v1/`, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });

      if (openApiRes.ok) {
        const spec = (await openApiRes.json()) as {
          definitions?: Record<
            string,
            {
              properties?: Record<string, { type?: string; format?: string; description?: string }>;
              required?: string[];
            }
          >;
          paths?: Record<string, unknown>;
        };

        const definitions = spec.definitions ?? {};
        const discoveredTables = Object.keys(definitions);
        console.log(
          `Discovered Public Tables/Views via PostgREST (${discoveredTables.length}):`
        );

        if (discoveredTables.length === 0) {
          console.log("  -> NONE (The `public` schema currently has 0 exposed tables or views).\n");
        } else {
          for (const tableName of discoveredTables) {
            const props = definitions[tableName]?.properties ?? {};
            const colSummary = Object.entries(props)
              .map(([col, info]) => `${col}:${info.format ?? info.type ?? "unknown"}`)
              .join(", ");
            console.log(`  - ${tableName}: [${colSummary}]`);
          }
          console.log("");
        }
      } else {
        console.log(
          `PostgREST OpenAPI endpoint returned HTTP ${openApiRes.status}: ${openApiRes.statusText}\n`
        );
      }
    } catch (err) {
      console.log(
        `Failed to fetch PostgREST OpenAPI schema: ${err instanceof Error ? err.message : String(err)}\n`
      );
    }

    // 2. Probe candidate ERP tables using standard GET select (not HEAD)
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });

    const candidateTables = [
      // Organization
      "companies",
      "company_memberships",
      "branches",
      "departments",
      "fiscal_years",
      "fiscal_periods",
      "accounting_periods",
      "currencies",
      "exchange_rates",
      // General Accounting
      "chart_of_accounts",
      "journal_entries",
      "journal_entry_lines",
      "journal_lines",
      "accounting_documents",
      "posting_sequences",
      "audit_logs",
      // Commercial Operations
      "customers",
      "suppliers",
      "business_partners",
      "sales_invoices",
      "sales_invoice_lines",
      "purchase_invoices",
      "purchase_invoice_lines",
      "payments",
      "receipts",
      "bank_accounts",
      "bank_transactions",
      // Cost Accounting
      "cost_centers",
      "projects",
      "cost_allocations",
      "allocation_rules",
      "budgets",
      "budget_lines",
    ];

    console.log("Probing Required ERP Core Tables:");
    for (const tableName of candidateTables) {
      const { data, error } = await supabase.from(tableName).select("*").limit(1);
      if (error) {
        console.log(
          `  - ${tableName.padEnd(22)} : NOT PRESENT (${error.code ?? "ERR"}: ${error.message})`
        );
      } else {
        console.log(
          `  - ${tableName.padEnd(22)} : EXISTS (Sample rows returned: ${data?.length ?? 0})`
        );
      }
    }

    console.log(
      "\n[NOTE] PostgREST cannot inspect pg_catalog constraints, indexes, or RLS policy expressions directly."
    );
    console.log(
      "Provide `DATABASE_URL` in `.env.local` or copy the JSON result from `scripts/inspect-database.sql` in the Supabase SQL Editor for full catalog details."
    );
  }
}

void runDatabaseInspection();
