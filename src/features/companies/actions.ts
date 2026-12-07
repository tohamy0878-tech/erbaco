"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { ACTIVE_COMPANY_COOKIE_NAME } from "@/features/auth/services/auth-service";
import {
  requireAuthenticatedUser,
  requireCompanyPermission,
} from "@/features/auth/services/rbac-guard";
import {
  businessRoleToDbRole,
  ERP_ROLE_DEFINITIONS,
  validateRoleAssignmentAuthorization,
} from "@/features/auth/roles";
import type { ErpBusinessRole } from "@/types/erp";

export interface ActionResult<T = unknown> {
  success: boolean;
  message_en: string;
  message_ar: string;
  data?: T;
}

// -----------------------------------------------------------------------------
// 1. SWITCH ACTIVE COMPANY
// -----------------------------------------------------------------------------
export async function switchActiveCompanyAction(
  companyId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAuthenticatedUser();

    const { data: membership, error } = await supabase
      .from("company_memberships")
      .select("id, company_id")
      .eq("company_id", companyId)
      .eq("user_id", user.id)
      .eq("is_active", true)
      .single();

    if (error || !membership) {
      return {
        success: false,
        message_en: "You do not have active access to the selected company.",
        message_ar: "ليس لديك صلاحية وصول نشطة لهذه الشركة.",
      };
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_COMPANY_COOKIE_NAME, companyId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Switched active company successfully.",
      message_ar: "تم تبديل الشركة النشطة بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to switch company",
      message_ar: "تعذر تبديل الشركة النشطة.",
    };
  }
}

// -----------------------------------------------------------------------------
// 2. CREATE NEW COMPANY + BOOTSTRAP OWNER MEMBERSHIP + HQ BRANCH
// -----------------------------------------------------------------------------
const createCompanySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/i, "Company code must be alphanumeric"),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  legal_name_en: z.string().trim().min(2).max(200),
  legal_name_ar: z.string().trim().min(2).max(200),
  business_activity: z.enum([
    "services",
    "trading",
    "manufacturing",
    "projects",
    "events",
  ]),
  tax_registration_number: z.string().trim().max(50).optional().nullable(),
  commercial_registration: z.string().trim().max(50).optional().nullable(),
  country_code: z.string().trim().length(2).default("SA"),
  base_currency: z.string().trim().length(3),
  reporting_currency: z.string().trim().length(3),
});

export async function createCompanyAction(
  rawInput: z.infer<typeof createCompanySchema>
): Promise<ActionResult<{ companyId: string }>> {
  try {
    const parsed = createCompanySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات الشركة غير مكتملة أو غير صحيحة.",
      };
    }

    const { supabase, user } = await requireAuthenticatedUser();
    const input = parsed.data;

    // 1. Insert company
    const { data: company, error: companyError } = await supabase
      .from("companies")
      .insert({
        code: input.code.toUpperCase(),
        name_en: input.name_en,
        name_ar: input.name_ar,
        legal_name_en: input.legal_name_en,
        legal_name_ar: input.legal_name_ar,
        business_activity: input.business_activity,
        tax_registration_number: input.tax_registration_number || null,
        commercial_registration: input.commercial_registration || null,
        country_code: input.country_code.toUpperCase(),
        base_currency: input.base_currency.toUpperCase(),
        reporting_currency: input.reporting_currency.toUpperCase(),
        created_by: user.id,
        is_active: true,
      })
      .select("id")
      .single();

    if (companyError || !company) {
      return {
        success: false,
        message_en: companyError?.message ?? "Failed to create company",
        message_ar: `فشل إنشاء الشركة: ${companyError?.message ?? ""}`,
      };
    }

    // 2. Bootstrap Organization Administrator ('owner') membership for creator
    const orgAdminPermissions = [
      "role:organization_admin",
      ...ERP_ROLE_DEFINITIONS.organization_admin.defaultPermissions,
    ];

    const { error: membershipError } = await supabase
      .from("company_memberships")
      .insert({
        company_id: company.id,
        user_id: user.id,
        role: "owner",
        permissions: orgAdminPermissions,
        is_default: true,
        is_active: true,
      });

    if (membershipError) {
      return {
        success: false,
        message_en: `Company created, but membership assignment failed: ${membershipError.message}`,
        message_ar: `تم إنشاء الشركة ولكن تعذر ربط الصلاحية: ${membershipError.message}`,
      };
    }

    // 3. Create default Headquarters Branch ('HQ')
    await supabase.from("branches").insert({
      company_id: company.id,
      code: "HQ",
      name_en: "Main Headquarters",
      name_ar: "المركز الرئيسي",
      is_headquarters: true,
      is_active: true,
    });

    // 4. Set as active company cookie
    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_COMPANY_COOKIE_NAME, company.id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    });

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Company and headquarters branch created successfully.",
      message_ar: "تم إنشاء الشركة والفرع الرئيسي وتعيينك كمدير للمنظمة بنجاح.",
      data: { companyId: company.id },
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Unexpected error",
      message_ar: err instanceof Error ? err.message : "حدث خطأ غير متوقع",
    };
  }
}

// -----------------------------------------------------------------------------
// 3. UPDATE COMPANY PROFILE
// -----------------------------------------------------------------------------
const updateCompanySchema = z.object({
  company_id: z.string().uuid(),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  legal_name_en: z.string().trim().min(2).max(200),
  legal_name_ar: z.string().trim().min(2).max(200),
  business_activity: z.enum([
    "services",
    "trading",
    "manufacturing",
    "projects",
    "events",
  ]),
  tax_registration_number: z.string().trim().max(50).optional().nullable(),
  commercial_registration: z.string().trim().max(50).optional().nullable(),
  country_code: z.string().trim().length(2),
});

export async function updateCompanyAction(
  rawInput: z.infer<typeof updateCompanySchema>
): Promise<ActionResult> {
  try {
    const parsed = updateCompanySchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات التحديث غير صالحة.",
      };
    }

    const { supabase } = await requireCompanyPermission(
      parsed.data.company_id,
      "company.manage"
    );

    const { error } = await supabase
      .from("companies")
      .update({
        name_en: parsed.data.name_en,
        name_ar: parsed.data.name_ar,
        legal_name_en: parsed.data.legal_name_en,
        legal_name_ar: parsed.data.legal_name_ar,
        business_activity: parsed.data.business_activity,
        tax_registration_number: parsed.data.tax_registration_number || null,
        commercial_registration: parsed.data.commercial_registration || null,
        country_code: parsed.data.country_code.toUpperCase(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.company_id);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `فشل تحديث بيانات الشركة: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Company settings updated successfully.",
      message_ar: "تم تحديث بيانات الشركة بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Update failed",
      message_ar: err instanceof Error ? err.message : "فشل التحديث",
    };
  }
}

// -----------------------------------------------------------------------------
// 4. BRANCH & DEPARTMENT MANAGEMENT
// -----------------------------------------------------------------------------
const createBranchSchema = z.object({
  company_id: z.string().uuid(),
  code: z.string().trim().min(1).max(20),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  city: z.string().trim().max(100).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  is_headquarters: z.boolean().default(false),
});

export async function createBranchAction(
  rawInput: z.infer<typeof createBranchSchema>
): Promise<ActionResult> {
  try {
    const parsed = createBranchSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات الفرع غير صحيحة.",
      };
    }

    const { supabase } = await requireCompanyPermission(
      parsed.data.company_id,
      "branch.manage"
    );

    const { error } = await supabase.from("branches").insert({
      company_id: parsed.data.company_id,
      code: parsed.data.code.toUpperCase(),
      name_en: parsed.data.name_en,
      name_ar: parsed.data.name_ar,
      city: parsed.data.city || null,
      address: parsed.data.address || null,
      is_headquarters: parsed.data.is_headquarters,
      is_active: true,
    });

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر إضافة الفرع: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Branch created successfully.",
      message_ar: "تمت إضافة الفرع بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create branch",
      message_ar: err instanceof Error ? err.message : "فشل إنشاء الفرع",
    };
  }
}

const createDepartmentSchema = z.object({
  company_id: z.string().uuid(),
  branch_id: z.string().uuid().optional().nullable(),
  code: z.string().trim().min(1).max(20),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
});

export async function createDepartmentAction(
  rawInput: z.infer<typeof createDepartmentSchema>
): Promise<ActionResult> {
  try {
    const parsed = createDepartmentSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات القسم غير صحيحة.",
      };
    }

    const { supabase } = await requireCompanyPermission(
      parsed.data.company_id,
      "branch.manage"
    );

    const { error } = await supabase.from("departments").insert({
      company_id: parsed.data.company_id,
      branch_id: parsed.data.branch_id || null,
      code: parsed.data.code.toUpperCase(),
      name_en: parsed.data.name_en,
      name_ar: parsed.data.name_ar,
      is_active: true,
    });

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر إضافة القسم: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Department created successfully.",
      message_ar: "تمت إضافة القسم بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create department",
      message_ar: err instanceof Error ? err.message : "فشل إنشاء القسم",
    };
  }
}

// -----------------------------------------------------------------------------
// 5. FISCAL YEAR & AUTOMATIC 12-PERIOD GENERATION
// -----------------------------------------------------------------------------
const createFiscalYearSchema = z.object({
  company_id: z.string().uuid(),
  code: z.string().trim().min(2).max(20),
  name_en: z.string().trim().min(2).max(150),
  name_ar: z.string().trim().min(2).max(150),
  start_date: z.string().date(),
  end_date: z.string().date(),
  status: z.enum(["draft", "open"]).default("open"),
  auto_generate_periods: z.boolean().default(true),
});

const MONTH_NAMES_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTH_NAMES_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export async function createFiscalYearAction(
  rawInput: z.infer<typeof createFiscalYearSchema>
): Promise<ActionResult> {
  try {
    const parsed = createFiscalYearSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات السنة المالية غير صحيحة.",
      };
    }

    const { supabase } = await requireCompanyPermission(
      parsed.data.company_id,
      "fiscal.manage"
    );

    const { data: fy, error: fyError } = await supabase
      .from("fiscal_years")
      .insert({
        company_id: parsed.data.company_id,
        code: parsed.data.code.toUpperCase(),
        name_en: parsed.data.name_en,
        name_ar: parsed.data.name_ar,
        start_date: parsed.data.start_date,
        end_date: parsed.data.end_date,
        status: parsed.data.status,
      })
      .select("id")
      .single();

    if (fyError || !fy) {
      return {
        success: false,
        message_en: fyError?.message ?? "Failed to create fiscal year",
        message_ar: `فشل إنشاء السنة المالية: ${fyError?.message ?? ""}`,
      };
    }

    if (parsed.data.auto_generate_periods) {
      const startParts = parsed.data.start_date.split("-").map(Number);
      const startYear = startParts[0] ?? 2026;
      const startMonthIndex = (startParts[1] ?? 1) - 1;

      const periodPayloads = Array.from({ length: 12 }, (_, idx) => {
        const periodDate = new Date(Date.UTC(startYear, startMonthIndex + idx, 1));
        const pYear = periodDate.getUTCFullYear();
        const pMonth = periodDate.getUTCMonth();
        const lastDay = new Date(Date.UTC(pYear, pMonth + 1, 0)).getUTCDate();
        const monthStr = String(pMonth + 1).padStart(2, "0");

        return {
          company_id: parsed.data.company_id,
          fiscal_year_id: fy.id,
          period_number: idx + 1,
          name_en: `${MONTH_NAMES_EN[pMonth]} ${pYear}`,
          name_ar: `${MONTH_NAMES_AR[pMonth]} ${pYear}`,
          start_date: `${pYear}-${monthStr}-01`,
          end_date: `${pYear}-${monthStr}-${String(lastDay).padStart(2, "0")}`,
          status: "open" as const,
          is_adjustment_period: false,
        };
      });

      await supabase.from("fiscal_periods").insert(periodPayloads);
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en:
        "Fiscal year and 12 accounting periods created successfully.",
      message_ar: "تم إنشاء السنة المالية وتوليد الـ 12 فترة محاسبية بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to create fiscal year",
      message_ar: err instanceof Error ? err.message : "فشل إنشاء السنة المالية",
    };
  }
}

const updateFiscalPeriodStatusSchema = z.object({
  company_id: z.string().uuid(),
  period_id: z.string().uuid(),
  status: z.enum(["open", "soft_closed", "locked"]),
});

export async function updateFiscalPeriodStatusAction(
  rawInput: z.infer<typeof updateFiscalPeriodStatusSchema>
): Promise<ActionResult> {
  try {
    const parsed = updateFiscalPeriodStatusSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: "Invalid period status payload.",
        message_ar: "بيانات حالة الفترة غير صالحة.",
      };
    }

    const { supabase, user } = await requireCompanyPermission(
      parsed.data.company_id,
      "fiscal.manage"
    );

    const { error } = await supabase
      .from("fiscal_periods")
      .update({
        status: parsed.data.status,
        locked_at:
          parsed.data.status === "locked" ? new Date().toISOString() : null,
        locked_by: parsed.data.status === "locked" ? user.id : null,
        updated_at: new Date().toISOString(),
      })
      .eq("company_id", parsed.data.company_id)
      .eq("id", parsed.data.period_id);

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تحديث حالة الفترة: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: `Period status updated to '${parsed.data.status}'.`,
      message_ar: "تم تحديث حالة الفترة المحاسبية بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to update period",
      message_ar: err instanceof Error ? err.message : "فشل تحديث الفترة",
    };
  }
}

// -----------------------------------------------------------------------------
// 6. USER INVITATIONS, MEMBERSHIPS & RBAC ROLE ASSIGNMENT
// -----------------------------------------------------------------------------
const assignMembershipSchema = z.object({
  company_id: z.string().uuid(),
  target_user_id: z.string().uuid("User ID must be a valid UUID"),
  business_role: z.enum([
    "organization_admin",
    "company_admin",
    "finance_manager",
    "accountant",
    "cost_accountant",
    "viewer",
  ]),
});

export async function assignCompanyMemberRoleAction(
  rawInput: z.infer<typeof assignMembershipSchema>
): Promise<ActionResult> {
  try {
    const parsed = assignMembershipSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "يرجى إدخال معرف مستخدم (UUID) صحيح واختيار الدور الوظيفي.",
      };
    }

    const { supabase, user, membership } = await requireCompanyPermission(
      parsed.data.company_id,
      "memberships.manage"
    );

    const busRole = parsed.data.business_role as ErpBusinessRole;

    // Fetch existing target user membership (if any) to prevent non-owner from modifying an owner
    const { data: existingTarget } = await supabase
      .from("company_memberships")
      .select("role")
      .eq("company_id", parsed.data.company_id)
      .eq("user_id", parsed.data.target_user_id)
      .maybeSingle();

    const guard = validateRoleAssignmentAuthorization({
      actorMembership: membership,
      requestedBusinessRole: busRole,
      existingTargetDbRole: existingTarget?.role ?? null,
    });

    if (!guard.allowed) {
      return {
        success: false,
        message_en: guard.reason_en ?? "Privilege escalation blocked.",
        message_ar: guard.reason_ar ?? "تم حظر تصعيد الصلاحيات.",
      };
    }

    const dbRole = businessRoleToDbRole(busRole);
    const permissions = [
      `role:${busRole}`,
      ...ERP_ROLE_DEFINITIONS[busRole].defaultPermissions,
    ];

    const { error } = await supabase.from("company_memberships").upsert(
      {
        company_id: parsed.data.company_id,
        user_id: parsed.data.target_user_id,
        role: dbRole,
        permissions,
        invited_by: user.id,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,company_id" }
    );

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر تعيين الصلاحية: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "User membership and role assigned successfully.",
      message_ar: "تم ربط المستخدم بالشركة وتحديث صلاحياته بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to assign role",
      message_ar: err instanceof Error ? err.message : "فشل تعيين الدور الوظيفي",
    };
  }
}

// -----------------------------------------------------------------------------
// 7. EXCHANGE RATES MANAGEMENT
// -----------------------------------------------------------------------------
const createExchangeRateSchema = z.object({
  company_id: z.string().uuid(),
  from_currency: z.string().trim().length(3),
  to_currency: z.string().trim().length(3),
  rate_date: z.string().date(),
  exchange_rate: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,8})?$/, "Invalid exchange rate"),
});

export async function createExchangeRateAction(
  rawInput: z.infer<typeof createExchangeRateSchema>
): Promise<ActionResult> {
  try {
    const parsed = createExchangeRateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        message_en: parsed.error.issues.map((i) => i.message).join(", "),
        message_ar: "بيانات سعر الصرف غير صحيحة.",
      };
    }

    const { supabase } = await requireCompanyPermission(
      parsed.data.company_id,
      "settings.manage"
    );

    const { error } = await supabase.from("exchange_rates").upsert(
      {
        company_id: parsed.data.company_id,
        from_currency: parsed.data.from_currency.toUpperCase(),
        to_currency: parsed.data.to_currency.toUpperCase(),
        rate_date: parsed.data.rate_date,
        exchange_rate: parsed.data.exchange_rate,
        source: "manual",
      },
      { onConflict: "company_id,from_currency,to_currency,rate_date" }
    );

    if (error) {
      return {
        success: false,
        message_en: error.message,
        message_ar: `تعذر حفظ سعر الصرف: ${error.message}`,
      };
    }

    revalidatePath("/", "layout");
    return {
      success: true,
      message_en: "Exchange rate saved successfully.",
      message_ar: "تم حفظ سعر الصرف بنجاح.",
    };
  } catch (err) {
    return {
      success: false,
      message_en: err instanceof Error ? err.message : "Failed to save rate",
      message_ar: err instanceof Error ? err.message : "فشل حفظ سعر الصرف",
    };
  }
}
