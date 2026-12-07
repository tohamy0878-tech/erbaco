import type {
  CompanyMembership,
  DbCompanyRole,
  ErpBusinessRole,
  ErpPermission,
  Locale,
} from "@/types/erp";

export interface RoleDefinition {
  businessRole: ErpBusinessRole;
  dbRole: DbCompanyRole;
  label_en: string;
  label_ar: string;
  description_en: string;
  description_ar: string;
  defaultPermissions: ErpPermission[];
}

export const ERP_ROLE_DEFINITIONS: Record<ErpBusinessRole, RoleDefinition> = {
  organization_admin: {
    businessRole: "organization_admin",
    dbRole: "owner",
    label_en: "Organization Administrator",
    label_ar: "مدير المنظمة (المالك)",
    description_en:
      "Full cross-module authority including company creation, role assignments, period locking, and system settings.",
    description_ar:
      "صلاحيات كاملة لإدارة الشركات، الفروع، السنوات المالية، تعيين صلاحيات المستخدمين، وإغلاق الفترات المحاسبية.",
    defaultPermissions: [
      "company.manage",
      "branch.manage",
      "fiscal.manage",
      "memberships.manage",
      "coa.manage",
      "coa.view",
      "gl.create_draft",
      "gl.approve",
      "gl.post",
      "gl.reverse",
      "sales.manage",
      "purchases.manage",
      "treasury.manage",
      "cost_accounting.manage",
      "assets.manage",
      "reports.view",
      "settings.manage",
    ],
  },
  company_admin: {
    businessRole: "company_admin",
    dbRole: "company_admin",
    label_en: "Company Administrator",
    label_ar: "مدير الشركة",
    description_en:
      "Manages company profile, branches, departments, user invitations, fiscal calendars, and operational modules.",
    description_ar:
      "إدارة بيانات الشركة، الفروع، الأقسام، دعوات المستخدمين، السنوات المالية، والعمليات التشغيلية.",
    defaultPermissions: [
      "company.manage",
      "branch.manage",
      "fiscal.manage",
      "memberships.manage",
      "coa.manage",
      "coa.view",
      "gl.create_draft",
      "gl.approve",
      "gl.post",
      "gl.reverse",
      "sales.manage",
      "purchases.manage",
      "treasury.manage",
      "cost_accounting.manage",
      "assets.manage",
      "reports.view",
      "settings.manage",
    ],
  },
  finance_manager: {
    businessRole: "finance_manager",
    dbRole: "chief_accountant",
    label_en: "Finance Manager",
    label_ar: "المدير المالي",
    description_en:
      "Oversees Chart of Accounts, fiscal period soft-close/lock, journal approval, posting, reversals, and financial reports.",
    description_ar:
      "الإشراف على شجرة الحسابات، إغلاق الفترات المحاسبية، اعتماد وترحيل وعكس القيود، وإصدار القوائم المالية.",
    defaultPermissions: [
      "fiscal.manage",
      "coa.manage",
      "coa.view",
      "gl.create_draft",
      "gl.approve",
      "gl.post",
      "gl.reverse",
      "sales.manage",
      "purchases.manage",
      "treasury.manage",
      "cost_accounting.manage",
      "assets.manage",
      "reports.view",
    ],
  },
  accountant: {
    businessRole: "accountant",
    dbRole: "accountant",
    label_en: "Accountant",
    label_ar: "محاسب عام",
    description_en:
      "Prepares and posts daily general ledger entries, sales invoices, purchase bills, receipts, and payments.",
    description_ar:
      "إعداد وترحيل قيود اليومية، فواتير المبيعات والمشتريات، وسندات القبض والصرف والتسويات البنكية.",
    defaultPermissions: [
      "coa.view",
      "gl.create_draft",
      "gl.post",
      "sales.manage",
      "purchases.manage",
      "treasury.manage",
      "assets.manage",
      "reports.view",
    ],
  },
  cost_accountant: {
    businessRole: "cost_accountant",
    dbRole: "project_manager",
    label_en: "Cost Accountant",
    label_ar: "محاسب تكاليف ومشاريع",
    description_en:
      "Manages cost centers, projects, allocation rules, cost allocation runs, budgets, and project profitability.",
    description_ar:
      "إدارة مراكز التكلفة، المشاريع، قواعد وتوزيعات التكاليف، الموازنات التقديرية، وتحليل ربحية المشاريع.",
    defaultPermissions: [
      "coa.view",
      "gl.create_draft",
      "cost_accounting.manage",
      "reports.view",
    ],
  },
  viewer: {
    businessRole: "viewer",
    dbRole: "viewer",
    label_en: "Viewer",
    label_ar: "مستعرض (قراءة فقط)",
    description_en:
      "Read-only access to dashboards, ledgers, financial statements, and analytics within assigned companies.",
    description_ar:
      "صلاحية قراءة واستعراض فقط للوحات القيادة، دفاتر الأستاذ، القوائم المالية، والتحليلات.",
    defaultPermissions: ["coa.view", "reports.view"],
  },
};

export const ALL_BUSINESS_ROLES: ErpBusinessRole[] = [
  "organization_admin",
  "company_admin",
  "finance_manager",
  "accountant",
  "cost_accountant",
  "viewer",
];

export function businessRoleToDbRole(
  businessRole: ErpBusinessRole
): DbCompanyRole {
  return ERP_ROLE_DEFINITIONS[businessRole].dbRole;
}

export function dbRoleToBusinessRole(
  dbRole: DbCompanyRole,
  permissions?: string[]
): ErpBusinessRole {
  if (permissions?.includes("role:cost_accountant")) return "cost_accountant";
  if (permissions?.includes("role:finance_manager")) return "finance_manager";
  if (permissions?.includes("role:organization_admin"))
    return "organization_admin";

  switch (dbRole) {
    case "owner":
      return "organization_admin";
    case "company_admin":
      return "company_admin";
    case "chief_accountant":
      return "finance_manager";
    case "accountant":
      return "accountant";
    case "project_manager":
      return "cost_accountant";
    case "auditor":
    case "viewer":
    default:
      return "viewer";
  }
}

export function getRoleLabel(
  dbRole: DbCompanyRole,
  locale: Locale,
  permissions?: string[]
): string {
  const busRole = dbRoleToBusinessRole(dbRole, permissions);
  const def = ERP_ROLE_DEFINITIONS[busRole];
  return locale === "ar" ? def.label_ar : def.label_en;
}

export function getEffectivePermissions(
  membership: Pick<CompanyMembership, "role" | "permissions"> | null | undefined
): Set<ErpPermission> {
  if (!membership) return new Set();
  const busRole = dbRoleToBusinessRole(membership.role, membership.permissions);
  const defaults = ERP_ROLE_DEFINITIONS[busRole].defaultPermissions;
  const set = new Set<ErpPermission>(defaults);
  for (const p of membership.permissions ?? []) {
    if (!p.startsWith("role:")) {
      set.add(p as ErpPermission);
    }
  }
  return set;
}

export function hasMembershipPermission(
  membership: Pick<CompanyMembership, "role" | "permissions"> | null | undefined,
  permission: ErpPermission
): boolean {
  const effective = getEffectivePermissions(membership);
  return effective.has(permission);
}

/**
 * Prevents horizontal-to-vertical privilege escalation during role assignments.
 * 1. Actor must hold `memberships.manage`.
 * 2. Only an `owner` (`organization_admin`) can grant the `organization_admin` (`owner`) role.
 * 3. A non-owner (`company_admin`) cannot modify or demote an existing `owner`.
 */
export function validateRoleAssignmentAuthorization(params: {
  actorMembership: Pick<CompanyMembership, "role" | "permissions"> | null | undefined;
  requestedBusinessRole: ErpBusinessRole;
  existingTargetDbRole?: DbCompanyRole | null;
}): { allowed: boolean; reason_en?: string; reason_ar?: string } {
  const { actorMembership, requestedBusinessRole, existingTargetDbRole } = params;

  if (!hasMembershipPermission(actorMembership, "memberships.manage")) {
    return {
      allowed: false,
      reason_en: "Forbidden: Actor lacks 'memberships.manage' permission.",
      reason_ar: "ممنوع: لا تملك صلاحية إدارة أعضاء الشركة.",
    };
  }

  const isActorOwner = actorMembership?.role === "owner";

  if (requestedBusinessRole === "organization_admin" && !isActorOwner) {
    return {
      allowed: false,
      reason_en:
        "Privilege Escalation Blocked: Only an Organization Administrator (Owner) can grant the Organization Administrator role.",
      reason_ar:
        "منع تصعيد الصلاحيات: فقط مدير المنظمة (المالك) يمكنه منح دور مدير المنظمة.",
    };
  }

  if (existingTargetDbRole === "owner" && !isActorOwner) {
    return {
      allowed: false,
      reason_en:
        "Privilege Escalation Blocked: A Company Administrator cannot modify or demote an Organization Administrator (Owner).",
      reason_ar:
        "منع تصعيد الصلاحيات: لا يمكن لمدير الشركة تعديل أو خفض صلاحيات مالك المنظمة.",
    };
  }

  return { allowed: true };
}

