export interface InspectedSchema {
  schema_name: string;
  schema_owner: string;
  description: string | null;
}

export interface InspectedTable {
  schema_name: string;
  table_name: string;
  object_type: string;
  rls_enabled: boolean;
  rls_forced: boolean;
  estimated_row_count: number;
  total_size: string;
  table_comment: string | null;
}

export interface InspectedConstraint {
  schema_name: string;
  table_name: string;
  constraint_name: string;
  constraint_type: string;
  constraint_definition: string;
  referenced_schema: string | null;
  referenced_table: string | null;
}

export interface InspectedIndex {
  schema_name: string;
  table_name: string;
  index_name: string;
  is_unique: boolean;
  is_primary: boolean;
  is_valid: boolean;
  index_definition: string;
}

export interface InspectedRlsPolicy {
  schema_name: string;
  table_name: string;
  policy_name: string;
  permissive_or_restrictive: string;
  applicable_roles: string[];
  command_type: string;
  using_expression: string | null;
  with_check_expression: string | null;
}

export interface DatabaseInspectionResult {
  connected: boolean;
  inspectedAt: string;
  connectionMode: "direct_postgres_catalog" | "supabase_rest_only" | "unconfigured";
  databaseName?: string;
  connectedRole?: string;
  postgresVersion?: string;
  schemas: InspectedSchema[];
  tables: InspectedTable[];
  constraints: InspectedConstraint[];
  indexes: InspectedIndex[];
  rlsPolicies: InspectedRlsPolicy[];
  missingCredentials: string[];
  errorMessage?: string;
}
