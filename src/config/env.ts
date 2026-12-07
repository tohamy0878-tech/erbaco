import { z } from "zod";

/**
 * Schema for public environment variables safe to expose to both browser and server.
 */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS/HTTP URL (e.g., https://<project-ref>.supabase.co)"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .trim()
    .min(20, "NEXT_PUBLIC_SUPABASE_ANON_KEY must be a valid Supabase anonymous/publishable key"),
  NEXT_PUBLIC_APP_URL: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_APP_URL must be a valid URL")
    .default("http://localhost:3000"),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(["ar", "en"]).default("ar"),
});

/**
 * Schema for sensitive server-only environment variables.
 * NEVER import or evaluate these in browser client bundles.
 */
export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .trim()
    .min(20, "SUPABASE_SERVICE_ROLE_KEY must be at least 20 characters when provided")
    .optional()
    .or(z.literal("")),
  DATABASE_URL: z
    .string()
    .trim()
    .refine(
      (val) =>
        !val ||
        val.startsWith("postgres://") ||
        val.startsWith("postgresql://"),
      "DATABASE_URL must start with postgres:// or postgresql://"
    )
    .optional()
    .or(z.literal("")),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface EnvValidationDiagnostic {
  isPublicEnvValid: boolean;
  isDatabaseUrlConfigured: boolean;
  isServiceRoleConfigured: boolean;
  missingOrInvalidVars: Array<{
    variable: string;
    scope: "public" | "server";
    requiredFor: string;
    message: string;
  }>;
  publicEnv: Partial<PublicEnv>;
}

/**
 * Strictly validates public environment variables.
 * Throws a descriptive ZodError if required variables are missing.
 */
export function getValidatedPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    NEXT_PUBLIC_DEFAULT_LOCALE:
      process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "ar",
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `[ERP Environment Validation Error] Invalid or missing public environment variables: ${details}`
    );
  }

  return parsed.data;
}

/**
 * Strictly validates server-only environment variables.
 * Throws immediately if invoked in a browser context.
 */
export function getValidatedServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error(
      "[Security Violation] Attempted to access server-only environment variables in the browser."
    );
  }

  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    DATABASE_URL: process.env.DATABASE_URL,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `[ERP Environment Validation Error] Invalid server environment variables: ${details}`
    );
  }

  return parsed.data;
}

/**
 * Non-throwing diagnostic check for UI status banners and CLI preflight checks.
 * Never returns secret values.
 */
export function inspectEnvironmentStatus(): EnvValidationDiagnostic {
  const missingOrInvalidVars: EnvValidationDiagnostic["missingOrInvalidVars"] =
    [];

  const publicResult = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    NEXT_PUBLIC_DEFAULT_LOCALE:
      process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "ar",
  });

  if (!publicResult.success) {
    for (const issue of publicResult.error.issues) {
      const varName = String(issue.path[0] ?? "UNKNOWN");
      missingOrInvalidVars.push({
        variable: varName,
        scope: "public",
        requiredFor:
          varName === "NEXT_PUBLIC_SUPABASE_URL"
            ? "Supabase API & Auth Connection"
            : "Supabase Browser & SSR Authentication",
        message: issue.message,
      });
    }
  }

  let isDatabaseUrlConfigured = false;
  let isServiceRoleConfigured = false;

  if (typeof window === "undefined") {
    const rawDbUrl = process.env.DATABASE_URL?.trim() ?? "";
    const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

    isDatabaseUrlConfigured =
      rawDbUrl.startsWith("postgres://") ||
      rawDbUrl.startsWith("postgresql://");
    isServiceRoleConfigured = rawServiceKey.length >= 20;

    if (!isDatabaseUrlConfigured) {
      missingOrInvalidVars.push({
        variable: "DATABASE_URL",
        scope: "server",
        requiredFor:
          "Read-Only PostgreSQL Catalog Inspection (schemas, tables, constraints, indexes, RLS policies)",
        message:
          "Missing or invalid PostgreSQL connection string (postgresql://...)",
      });
    }
  }

  return {
    isPublicEnvValid: publicResult.success,
    isDatabaseUrlConfigured,
    isServiceRoleConfigured,
    missingOrInvalidVars,
    publicEnv: {
      NEXT_PUBLIC_SUPABASE_URL: publicResult.success
        ? publicResult.data.NEXT_PUBLIC_SUPABASE_URL
        : undefined,
      NEXT_PUBLIC_APP_URL:
        process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      NEXT_PUBLIC_DEFAULT_LOCALE:
        process.env.NEXT_PUBLIC_DEFAULT_LOCALE === "en" ? "en" : "ar",
    },
  };
}
