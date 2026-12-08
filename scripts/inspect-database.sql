-- =============================================================================
-- MULTI-COMPANY FINANCIAL ERP — READ-ONLY DATABASE INSPECTION SCRIPT
-- =============================================================================
-- Returns a single unified JSON report of your Supabase PostgreSQL database
-- (schemas, tables, columns, constraints, indexes, RLS policies, enums, triggers, functions)
-- in ONE query result so you can copy and paste the output directly from
-- the Supabase SQL Editor.
-- =============================================================================

SELECT jsonb_pretty(
  jsonb_build_object(
    '1_environment', (
      SELECT jsonb_build_object(
        'database_name', current_database(),
        'connected_role', current_user,
        'session_role', session_user,
        'postgres_version', version(),
        'server_timezone', current_setting('TimeZone'),
        'inspected_at', now()
      )
    ),
    '2_extensions', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'extension_name', e.extname,
          'version', e.extversion,
          'schema', n.nspname
        ) ORDER BY e.extname
      )
      FROM pg_catalog.pg_extension e
      JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
    ), '[]'::jsonb),
    '3_schemas', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema_name', n.nspname,
          'owner', pg_catalog.pg_get_userbyid(n.nspowner)
        ) ORDER BY n.nspname
      )
      FROM pg_catalog.pg_namespace n
      WHERE n.nspname NOT LIKE 'pg_%'
        AND n.nspname <> 'information_schema'
    ), '[]'::jsonb),
    '4_tables_and_views', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', n.nspname,
          'name', c.relname,
          'type', CASE c.relkind
            WHEN 'r' THEN 'TABLE'
            WHEN 'p' THEN 'PARTITIONED_TABLE'
            WHEN 'v' THEN 'VIEW'
            WHEN 'm' THEN 'MATERIALIZED_VIEW'
            ELSE c.relkind::text
          END,
          'rls_enabled', c.relrowsecurity,
          'rls_forced', c.relforcerowsecurity,
          'estimated_rows', c.reltuples::bigint
        ) ORDER BY n.nspname, c.relname
      )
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
    ), '[]'::jsonb),
    '5_columns', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', c.table_schema,
          'table', c.table_name,
          'position', c.ordinal_position,
          'column', c.column_name,
          'data_type', c.data_type,
          'udt_name', c.udt_name,
          'numeric_precision', c.numeric_precision,
          'numeric_scale', c.numeric_scale,
          'is_nullable', c.is_nullable,
          'default', c.column_default
        ) ORDER BY c.table_schema, c.table_name, c.ordinal_position
      )
      FROM information_schema.columns c
      WHERE c.table_schema NOT IN (
        'pg_catalog', 'information_schema', 'auth', 'storage',
        'realtime', 'supabase_functions', 'supabase_migrations',
        'extensions', 'graphql', 'graphql_public', 'pgsodium',
        'pgsodium_masks', 'vault', 'net', 'cron'
      )
    ), '[]'::jsonb),
    '6_constraints', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', n.nspname,
          'table', t.relname,
          'constraint_name', con.conname,
          'constraint_type', CASE con.contype
            WHEN 'p' THEN 'PRIMARY_KEY'
            WHEN 'f' THEN 'FOREIGN_KEY'
            WHEN 'u' THEN 'UNIQUE'
            WHEN 'c' THEN 'CHECK'
            WHEN 'x' THEN 'EXCLUSION'
            ELSE con.contype::text
          END,
          'definition', pg_catalog.pg_get_constraintdef(con.oid, true)
        ) ORDER BY n.nspname, t.relname, con.contype, con.conname
      )
      FROM pg_catalog.pg_constraint con
      JOIN pg_catalog.pg_class t ON t.oid = con.conrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname NOT IN (
        'pg_catalog', 'information_schema', 'pg_toast',
        'auth', 'storage', 'realtime', 'supabase_functions',
        'supabase_migrations', 'extensions', 'graphql',
        'graphql_public', 'pgsodium', 'pgsodium_masks', 'vault', 'net', 'cron'
      )
    ), '[]'::jsonb),
    '7_indexes', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', i.schemaname,
          'table', i.tablename,
          'index_name', i.indexname,
          'is_unique', idx.indisunique,
          'is_primary', idx.indisprimary,
          'is_valid', idx.indisvalid,
          'indexdef', i.indexdef
        ) ORDER BY i.schemaname, i.tablename, i.indexname
      )
      FROM pg_catalog.pg_indexes i
      JOIN pg_catalog.pg_class c ON c.relname = i.indexname
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace AND n.nspname = i.schemaname
      JOIN pg_catalog.pg_index idx ON idx.indexrelid = c.oid
      WHERE i.schemaname NOT IN (
        'pg_catalog', 'information_schema', 'pg_toast',
        'auth', 'storage', 'realtime', 'supabase_functions',
        'supabase_migrations', 'extensions', 'graphql',
        'graphql_public', 'pgsodium', 'pgsodium_masks', 'vault', 'net', 'cron'
      )
    ), '[]'::jsonb),
    '8_rls_policies', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', p.schemaname,
          'table', p.tablename,
          'policy_name', p.policyname,
          'permissive', p.permissive,
          'roles', p.roles,
          'command', p.cmd,
          'using_expr', p.qual,
          'with_check_expr', p.with_check
        ) ORDER BY p.schemaname, p.tablename, p.policyname
      )
      FROM pg_catalog.pg_policies p
      WHERE p.schemaname NOT IN (
        'pg_catalog', 'information_schema', 'storage', 'realtime'
      )
    ), '[]'::jsonb),
    '9_enums', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'schema', s.schema_name,
          'enum_name', s.enum_name,
          'values', s.enum_values
        )
      )
      FROM (
        SELECT
          n.nspname AS schema_name,
          t.typname AS enum_name,
          jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) AS enum_values
        FROM pg_catalog.pg_type t
        JOIN pg_catalog.pg_enum e ON t.oid = e.enumtypid
        JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname NOT IN ('pg_catalog', 'information_schema', 'auth', 'storage', 'realtime')
        GROUP BY n.nspname, t.typname
        ORDER BY n.nspname, t.typname
      ) s
    ), '[]'::jsonb),
    '10_triggers_and_functions', jsonb_build_object(
      'triggers', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'schema', event_object_schema,
            'table', event_object_table,
            'trigger_name', trigger_name,
            'event', event_manipulation,
            'timing', action_timing
          ) ORDER BY event_object_schema, event_object_table, trigger_name
        )
        FROM information_schema.triggers
        WHERE event_object_schema NOT IN (
          'pg_catalog', 'information_schema', 'auth', 'storage', 'realtime', 'supabase_functions'
        )
      ), '[]'::jsonb),
      'functions', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'schema', n.nspname,
            'function_name', p.proname,
            'arguments', pg_catalog.pg_get_function_arguments(p.oid),
            'return_type', pg_catalog.pg_get_function_result(p.oid),
            'security_definer', p.prosecdef
          ) ORDER BY n.nspname, p.proname
        )
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('public', 'erp', 'accounting', 'finance', 'core')
      ), '[]'::jsonb)
    )
  )
) AS database_inspection_report;
