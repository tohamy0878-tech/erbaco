"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  CheckCircle2,
  Coins,
  GitBranch,
  KeyRound,
  Lock,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { getLocalizedName } from "@/lib/utils";
import {
  ALL_BUSINESS_ROLES,
  dbRoleToBusinessRole,
  ERP_ROLE_DEFINITIONS,
  getRoleLabel,
  hasMembershipPermission,
} from "@/features/auth/roles";
import {
  assignCompanyMemberRoleAction,
  createBranchAction,
  createCompanyAction,
  createDepartmentAction,
  createExchangeRateAction,
  createFiscalYearAction,
  switchActiveCompanyAction,
  updateCompanyAction,
  updateFiscalPeriodStatusAction,
} from "@/features/companies/actions";
import type { ActiveCompanyWorkspaceData } from "@/features/companies/services/company-workspace-service";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { IfmsReadinessGovernancePanel } from "@/features/companies/components/ifms-readiness-governance-panel";
import { tryCreateSupabaseBrowserClient } from "@/lib/supabase/client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  AccountingPeriodStatus,
  BusinessActivityType,
  ErpBusinessRole,
} from "@/types/erp";

interface OrganizationSettingsHubProps {
  authContext: ErpAuthSessionContext;
  workspaceData: ActiveCompanyWorkspaceData;
  initialTab?: string;
}

export function OrganizationSettingsHub({
  authContext,
  workspaceData,
  initialTab = "companies",
}: OrganizationSettingsHubProps) {
  const { locale, t, toggleLocale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || initialTab;

  const [activeTab, setActiveTab] = React.useState(tabParam);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;

  const canManageCompany = hasMembershipPermission(
    activeMembership,
    "company.manage"
  );
  const canManageBranches = hasMembershipPermission(
    activeMembership,
    "branch.manage"
  );
  const canManageFiscal = hasMembershipPermission(
    activeMembership,
    "fiscal.manage"
  );
  const canManageMemberships = hasMembershipPermission(
    activeMembership,
    "memberships.manage"
  );
  const canManageSettings = hasMembershipPermission(
    activeMembership,
    "settings.manage"
  );

  // --- Create Company State ---
  const [compCode, setCompCode] = React.useState("");
  const [compNameEn, setCompNameEn] = React.useState("");
  const [compNameAr, setCompNameAr] = React.useState("");
  const [compLegalEn, setCompLegalEn] = React.useState("");
  const [compLegalAr, setCompLegalAr] = React.useState("");
  const [compActivity, setCompActivity] =
    React.useState<BusinessActivityType>("services");
  const [compTax, setCompTax] = React.useState("");
  const [compCr, setCompCr] = React.useState("");
  const [compCountry, setCompCountry] = React.useState("SA");
  const [compBaseCurr, setCompBaseCurr] = React.useState("SAR");
  const [compRepCurr, setCompRepCurr] = React.useState("USD");
  const [companySearch, setCompanySearch] = React.useState("");

  // --- Edit Active Company State ---
  const [editNameEn, setEditNameEn] = React.useState(
    activeCompany?.name_en ?? ""
  );
  const [editNameAr, setEditNameAr] = React.useState(
    activeCompany?.name_ar ?? ""
  );
  const [editLegalEn, setEditLegalEn] = React.useState(
    activeCompany?.legal_name_en ?? ""
  );
  const [editLegalAr, setEditLegalAr] = React.useState(
    activeCompany?.legal_name_ar ?? ""
  );
  const [editActivity, setEditActivity] = React.useState<BusinessActivityType>(
    activeCompany?.business_activity ?? "services"
  );
  const [editTax, setEditTax] = React.useState(
    activeCompany?.tax_registration_number ?? ""
  );
  const [editCr, setEditCr] = React.useState(
    activeCompany?.commercial_registration ?? ""
  );
  const [editCountry, setEditCountry] = React.useState(
    activeCompany?.country_code ?? "SA"
  );

  React.useEffect(() => {
    if (activeCompany) {
      setEditNameEn(activeCompany.name_en);
      setEditNameAr(activeCompany.name_ar);
      setEditLegalEn(activeCompany.legal_name_en);
      setEditLegalAr(activeCompany.legal_name_ar);
      setEditActivity(activeCompany.business_activity);
      setEditTax(activeCompany.tax_registration_number ?? "");
      setEditCr(activeCompany.commercial_registration ?? "");
      setEditCountry(activeCompany.country_code);
    }
  }, [activeCompany]);

  // --- Branch & Department State ---
  const [branchCode, setBranchCode] = React.useState("");
  const [branchNameEn, setBranchNameEn] = React.useState("");
  const [branchNameAr, setBranchNameAr] = React.useState("");
  const [branchCity, setBranchCity] = React.useState("");
  const [branchAddress, setBranchAddress] = React.useState("");
  const [branchIsHq, setBranchIsHq] = React.useState(false);

  const [deptCode, setDeptCode] = React.useState("");
  const [deptNameEn, setDeptNameEn] = React.useState("");
  const [deptNameAr, setDeptNameAr] = React.useState("");
  const [deptBranchId, setDeptBranchId] = React.useState("");

  // --- Fiscal Year State ---
  const [fyCode, setFyCode] = React.useState("FY2026");
  const [fyNameEn, setFyNameEn] = React.useState("Fiscal Year 2026");
  const [fyNameAr, setFyNameAr] = React.useState("السنة المالية 2026");
  const [fyStart, setFyStart] = React.useState("2026-01-01");
  const [fyEnd, setFyEnd] = React.useState("2026-12-31");
  const [fyAutoPeriods, setFyAutoPeriods] = React.useState(true);

  // --- Membership / Invitation State ---
  const [targetUserId, setTargetUserId] = React.useState("");
  const [selectedRole, setSelectedRole] =
    React.useState<ErpBusinessRole>("accountant");

  // --- Exchange Rate State ---
  const [rateFrom, setRateFrom] = React.useState("USD");
  const [rateTo, setRateTo] = React.useState(
    activeCompany?.base_currency ?? "SAR"
  );
  const [rateDate, setRateDate] = React.useState("2026-01-01");
  const [rateValue, setRateValue] = React.useState("3.75000000");

  // --- Profile Password State ---
  const [newPassword, setNewPassword] = React.useState("");

  function showResult(res: {
    success: boolean;
    message_en: string;
    message_ar: string;
  }) {
    setFeedback({
      type: res.success ? "success" : "error",
      message: locale === "ar" ? res.message_ar : res.message_en,
    });
    if (res.success) {
      router.refresh();
    }
  }

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createCompanyAction({
        code: compCode,
        name_en: compNameEn,
        name_ar: compNameAr,
        legal_name_en: compLegalEn || compNameEn,
        legal_name_ar: compLegalAr || compNameAr,
        business_activity: compActivity,
        tax_registration_number: compTax || null,
        commercial_registration: compCr || null,
        country_code: compCountry,
        base_currency: compBaseCurr,
        reporting_currency: compRepCurr,
      });
      showResult(res);
      if (res.success) {
        setCompCode("");
        setCompNameEn("");
        setCompNameAr("");
        setCompLegalEn("");
        setCompLegalAr("");
        setCompTax("");
        setCompCr("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdateCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await updateCompanyAction({
        company_id: activeCompany.id,
        name_en: editNameEn,
        name_ar: editNameAr,
        legal_name_en: editLegalEn,
        legal_name_ar: editLegalAr,
        business_activity: editActivity,
        tax_registration_number: editTax || null,
        commercial_registration: editCr || null,
        country_code: editCountry,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createBranchAction({
        company_id: activeCompany.id,
        code: branchCode,
        name_en: branchNameEn,
        name_ar: branchNameAr,
        city: branchCity || null,
        address: branchAddress || null,
        is_headquarters: branchIsHq,
      });
      showResult(res);
      if (res.success) {
        setBranchCode("");
        setBranchNameEn("");
        setBranchNameAr("");
        setBranchCity("");
        setBranchAddress("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateDepartment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createDepartmentAction({
        company_id: activeCompany.id,
        branch_id: deptBranchId || null,
        code: deptCode,
        name_en: deptNameEn,
        name_ar: deptNameAr,
      });
      showResult(res);
      if (res.success) {
        setDeptCode("");
        setDeptNameEn("");
        setDeptNameAr("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateFiscalYear(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createFiscalYearAction({
        company_id: activeCompany.id,
        code: fyCode,
        name_en: fyNameEn,
        name_ar: fyNameAr,
        start_date: fyStart,
        end_date: fyEnd,
        status: "open",
        auto_generate_periods: fyAutoPeriods,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePeriodStatusChange(
    periodId: string,
    nextStatus: AccountingPeriodStatus
  ) {
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await updateFiscalPeriodStatusAction({
        company_id: activeCompany.id,
        period_id: periodId,
        status: nextStatus,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAssignMemberRole(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await assignCompanyMemberRoleAction({
        company_id: activeCompany.id,
        target_user_id: targetUserId.trim(),
        business_role: selectedRole,
      });
      showResult(res);
      if (res.success) {
        setTargetUserId("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateExchangeRate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createExchangeRateAction({
        company_id: activeCompany.id,
        from_currency: rateFrom,
        to_currency: rateTo,
        rate_date: rateDate,
        exchange_rate: rateValue,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      setFeedback({
        type: "error",
        message:
          locale === "ar"
            ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل."
            : "Password must be at least 6 characters.",
      });
      return;
    }
    const supabase = tryCreateSupabaseBrowserClient();
    if (!supabase) return;
    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setFeedback({ type: "error", message: error.message });
      } else {
        setNewPassword("");
        setFeedback({
          type: "success",
          message:
            locale === "ar"
              ? "تم تحديث كلمة المرور بنجاح."
              : "Password updated successfully.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const filteredMemberships = authContext.memberships.filter((m) => {
    if (!companySearch.trim()) return true;
    const q = companySearch.toLowerCase();
    return (
      m.company?.code.toLowerCase().includes(q) ||
      m.company?.name_en.toLowerCase().includes(q) ||
      m.company?.name_ar.toLowerCase().includes(q)
    );
  });

  if (!authContext.isAuthenticated) {
    return (
      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-5 w-5" />
            <CardTitle className="text-lg">
              {locale === "ar"
                ? "يجب تسجيل الدخول للوصول إلى إدارة الشركات والإعدادات"
                : "Authentication Required for Organization & Company Management"}
            </CardTitle>
          </div>
          <CardDescription>
            {locale === "ar"
              ? "يرجى تسجيل الدخول أو إنشاء حساب جديد في Supabase لإدارة الشركات والفروع والسنوات المالية والصلاحيات."
              : "Please sign in or create an account to manage companies, branches, fiscal years, and role-based access control."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/login">
              {locale === "ar"
                ? "الذهاب إلى صفحة تسجيل الدخول / إنشاء حساب"
                : "Go to Sign In / Create Account"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {locale === "ar"
              ? "إدارة المنظمة، الشركات، الفروع، والصلاحيات"
              : "Organization, Companies, Fiscal Calendars & RBAC"}
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            {locale === "ar"
              ? "تحكم كامل في الكيانات القانونية المستقلة، الفروع، السنوات والفترات المحاسبية، وصلاحيات المستخدمين."
              : "Manage legally independent companies, branches, fiscal periods, user roles, and system settings."}
          </p>
        </div>

        {activeCompany && activeMembership && (
          <div className="flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2 text-xs">
            <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
            <span>
              {locale === "ar" ? "دورك في الشركة النشطة:" : "Your Active Role:"}
            </span>
            <Badge variant="default">
              {getRoleLabel(
                activeMembership.role,
                locale,
                activeMembership.permissions
              )}
            </Badge>
          </div>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <AlertTitle className="text-xs font-semibold">
            {feedback.type === "success"
              ? locale === "ar"
                ? "تمت العملية بنجاح"
                : "Operation Successful"
              : locale === "ar"
              ? "تنبيه / خطأ"
              : "Validation / Security Notice"}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {feedback.message}
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="companies" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" />
            <span>{locale === "ar" ? "الشركات" : "Companies"}</span>
          </TabsTrigger>
          <TabsTrigger value="branches" className="gap-1.5 text-xs">
            <GitBranch className="h-3.5 w-3.5" />
            <span>
              {locale === "ar" ? "الفروع والأقسام" : "Branches & Depts"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="fiscal-years" className="gap-1.5 text-xs">
            <CalendarRange className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? "السنوات والفترات المالية"
                : "Fiscal Years & Periods"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="memberships" className="gap-1.5 text-xs">
            <Users className="h-3.5 w-3.5" />
            <span>
              {locale === "ar" ? "المستخدمون والصلاحيات" : "Users & RBAC"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="profile" className="gap-1.5 text-xs">
            <UserCheck className="h-3.5 w-3.5" />
            <span>{locale === "ar" ? "الملف الشخصي" : "User Profile"}</span>
          </TabsTrigger>
          <TabsTrigger value="system" className="gap-1.5 text-xs">
            <Settings2 className="h-3.5 w-3.5" />
            <span>
              {locale === "ar"
                ? "إعدادات النظام والعملات"
                : "System & Currencies"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="ifms-governance" className="gap-1.5 text-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-orange-600" />
            <span>
              {locale === "ar"
                ? "حوكمة وجاهزية IFMS (16 • 53 HOLD)"
                : "IFMS Readiness & Governance (16 • 53 HOLD)"}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            TAB 1: COMPANIES MANAGEMENT
        =================================================================== */}
        <TabsContent value="companies" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Create New Legal Entity */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-primary">
                  <Plus className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "تأسيس شركة / كيان قانوني جديد"
                      : "Create New Legal Entity / Company"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "يتم إنشاء الشركة مع فرع المركز الرئيسي (HQ) وتعيينك تلقائياً كمدير للمنظمة (Organization Administrator)."
                    : "Creates an isolated legal entity with an HQ branch and assigns you as Organization Administrator."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateCompany} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "كود الشركة (Unique Code)"
                          : "Company Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        placeholder="ACME-SA"
                        value={compCode}
                        onChange={(e) => setCompCode(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "النشاط الأساسي" : "Business Activity"}
                      </Label>
                      <select
                        value={compActivity}
                        onChange={(e) =>
                          setCompActivity(
                            e.target.value as BusinessActivityType
                          )
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
                      >
                        <option value="services">
                          {t.businessActivities.services}
                        </option>
                        <option value="trading">
                          {t.businessActivities.trading}
                        </option>
                        <option value="manufacturing">
                          {t.businessActivities.manufacturing}
                        </option>
                        <option value="projects">
                          {t.businessActivities.projects}
                        </option>
                        <option value="events">
                          {t.businessActivities.events}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "اسم الشركة (عربي)"
                          : "Company Name (Arabic)"}
                      </Label>
                      <Input
                        required
                        dir="rtl"
                        placeholder="شركة النخبة للحلول المتكاملة"
                        value={compNameAr}
                        onChange={(e) => setCompNameAr(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "اسم الشركة (English)"
                          : "Company Name (English)"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        placeholder="Elite Integrated Solutions"
                        value={compNameEn}
                        onChange={(e) => setCompNameEn(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الاسم القانوني الرسمي (عربي)"
                          : "Legal Name (Arabic)"}
                      </Label>
                      <Input
                        dir="rtl"
                        placeholder="شركة النخبة ذ.م.م"
                        value={compLegalAr}
                        onChange={(e) => setCompLegalAr(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الاسم القانوني الرسمي (English)"
                          : "Legal Name (English)"}
                      </Label>
                      <Input
                        dir="ltr"
                        placeholder="Elite Solutions LLC"
                        value={compLegalEn}
                        onChange={(e) => setCompLegalEn(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "العملة الأساسية (Base)"
                          : "Base Currency"}
                      </Label>
                      <select
                        value={compBaseCurr}
                        onChange={(e) => setCompBaseCurr(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm font-mono"
                      >
                        {workspaceData.currencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} - {locale === "ar" ? c.name_ar : c.name_en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "عملة التقارير"
                          : "Reporting Currency"}
                      </Label>
                      <select
                        value={compRepCurr}
                        onChange={(e) => setCompRepCurr(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm font-mono"
                      >
                        {workspaceData.currencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} - {locale === "ar" ? c.name_ar : c.name_en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "رمز الدولة (ISO)" : "Country Code"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        maxLength={2}
                        placeholder="SA"
                        value={compCountry}
                        onChange={(e) => setCompCountry(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الرقم الضريبي (VAT / TRN)"
                          : "Tax Registration Number"}
                      </Label>
                      <Input
                        dir="ltr"
                        placeholder="300000000000003"
                        value={compTax}
                        onChange={(e) => setCompTax(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "السجل التجاري (CR)"
                          : "Commercial Registration"}
                      </Label>
                      <Input
                        dir="ltr"
                        placeholder="1010000000"
                        value={compCr}
                        onChange={(e) => setCompCr(e.target.value)}
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {locale === "ar"
                        ? "إنشاء الشركة وتفعيلها الآن"
                        : "Create & Activate Company"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Edit Active Company Profile */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "تعديل بيانات الشركة النشطة"
                    : "Edit Active Company Profile"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {activeCompany
                    ? `${getLocalizedName(activeCompany, locale)} (${activeCompany.code})`
                    : locale === "ar"
                    ? "اختر أو أنشئ شركة أولاً لتعديل بياناتها."
                    : "Select or create a company first to edit its settings."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!activeCompany ? (
                  <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "لا توجد شركة نشطة حالياً. قم بإنشاء أول شركة من النموذج المجاور."
                      : "No active company selected. Create your first company using the form."}
                  </div>
                ) : (
                  <form onSubmit={handleUpdateCompany} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "اسم الشركة (عربي)"
                            : "Name (Arabic)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageCompany}
                          value={editNameAr}
                          onChange={(e) => setEditNameAr(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "اسم الشركة (English)"
                            : "Name (English)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageCompany}
                          value={editNameEn}
                          onChange={(e) => setEditNameEn(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "الاسم القانوني (عربي)"
                            : "Legal Name (Arabic)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageCompany}
                          value={editLegalAr}
                          onChange={(e) => setEditLegalAr(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "الاسم القانوني (English)"
                            : "Legal Name (English)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageCompany}
                          value={editLegalEn}
                          onChange={(e) => setEditLegalEn(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar" ? "النشاط" : "Activity"}
                        </Label>
                        <select
                          disabled={!canManageCompany}
                          value={editActivity}
                          onChange={(e) =>
                            setEditActivity(
                              e.target.value as BusinessActivityType
                            )
                          }
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
                        >
                          <option value="services">
                            {t.businessActivities.services}
                          </option>
                          <option value="trading">
                            {t.businessActivities.trading}
                          </option>
                          <option value="manufacturing">
                            {t.businessActivities.manufacturing}
                          </option>
                          <option value="projects">
                            {t.businessActivities.projects}
                          </option>
                          <option value="events">
                            {t.businessActivities.events}
                          </option>
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar" ? "الرقم الضريبي" : "Tax ID"}
                        </Label>
                        <Input
                          disabled={!canManageCompany}
                          value={editTax}
                          onChange={(e) => setEditTax(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {locale === "ar" ? "السجل التجاري" : "CR Number"}
                        </Label>
                        <Input
                          disabled={!canManageCompany}
                          value={editCr}
                          onChange={(e) => setEditCr(e.target.value)}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="outline"
                      disabled={!canManageCompany || isSubmitting}
                      className="w-full"
                    >
                      {locale === "ar"
                        ? "حفظ تعديلات الشركة النشطة"
                        : "Save Company Changes"}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Companies Directory Table */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? `سجل الشركات المصرح لك بالوصول إليها (${authContext.memberships.length})`
                      : `Your Authorized Companies (${authContext.memberships.length})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "يمكنك التبديل الفوري بين الشركات، وتُطبق صلاحياتك الخاصة بكل شركة على حدة."
                      : "Switch between companies at any time; your role is evaluated per company."}
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-muted-foreground absolute top-2.5 start-3" />
                  <Input
                    value={companySearch}
                    onChange={(e) => setCompanySearch(e.target.value)}
                    placeholder={
                      locale === "ar"
                        ? "بحث بكود أو اسم الشركة..."
                        : "Filter companies..."
                    }
                    className="ps-9 text-xs"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredMemberships.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                  {locale === "ar"
                    ? "لا توجد شركات مطابقة للبحث."
                    : "No companies found matching your filter."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {locale === "ar" ? "الكود" : "Code"}
                        </th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {locale === "ar" ? "الاسم (عربي / EN)" : "Company Name"}
                        </th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {locale === "ar" ? "النشاط" : "Activity"}
                        </th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {locale === "ar" ? "العملات" : "Currencies"}
                        </th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {locale === "ar" ? "دورك الوظيفي" : "Your Role"}
                        </th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {locale === "ar" ? "الحالة / الإجراء" : "Action"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredMemberships.map((m) => {
                        if (!m.company) return null;
                        const isCurrent = m.company_id === activeCompany?.id;
                        return (
                          <tr key={m.id} className="hover:bg-muted/30">
                            <td className="py-2.5 px-3 font-mono font-semibold">
                              {m.company.code}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-foreground">
                                {m.company.name_ar}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {m.company.name_en}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="secondary">
                                {
                                  t.businessActivities[
                                    m.company.business_activity
                                  ]
                                }
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {m.company.base_currency} /{" "}
                              {m.company.reporting_currency}
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="outline">
                                {getRoleLabel(m.role, locale, m.permissions)}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-end">
                              {isCurrent ? (
                                <Badge variant="success">
                                  {locale === "ar"
                                    ? "الشركة النشطة"
                                    : "Active Entity"}
                                </Badge>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    const res = await switchActiveCompanyAction(
                                      m.company_id
                                    );
                                    showResult(res);
                                  }}
                                >
                                  {locale === "ar" ? "تفعيل" : "Switch To"}
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 2: BRANCHES & DEPARTMENTS
        =================================================================== */}
        <TabsContent value="branches" className="space-y-6">
          {!activeCompany ? (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {locale === "ar"
                  ? "يرجى إنشاء أو اختيار شركة أولاً لإدارة الفروع والأقسام."
                  : "Please create or select an active company first to manage branches and departments."}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Create Branch + Branches List */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? `فروع الشركة (${workspaceData.branches.length})`
                      : `Company Branches (${workspaceData.branches.length})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "إضافة وإدارة الفروع الفعلية والتشغيلية للشركة النشطة."
                      : "Add and manage operational branches for the active company."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form
                    onSubmit={handleCreateBranch}
                    className="space-y-3 rounded-lg border bg-muted/20 p-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "كود الفرع" : "Branch Code"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="ltr"
                          placeholder="BR-RYD"
                          value={branchCode}
                          onChange={(e) => setBranchCode(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "الاسم (عربي)" : "Name (Arabic)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="rtl"
                          placeholder="فرع الرياض"
                          value={branchNameAr}
                          onChange={(e) => setBranchNameAr(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "الاسم (EN)" : "Name (English)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="ltr"
                          placeholder="Riyadh Branch"
                          value={branchNameEn}
                          onChange={(e) => setBranchNameEn(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "المدينة" : "City"}
                        </Label>
                        <Input
                          disabled={!canManageBranches}
                          placeholder={locale === "ar" ? "الرياض" : "Riyadh"}
                          value={branchCity}
                          onChange={(e) => setBranchCity(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "العنوان" : "Address"}
                        </Label>
                        <Input
                          disabled={!canManageBranches}
                          placeholder={
                            locale === "ar"
                              ? "طريق الملك فهد"
                              : "King Fahd Road"
                          }
                          value={branchAddress}
                          onChange={(e) => setBranchAddress(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={branchIsHq}
                          onChange={(e) => setBranchIsHq(e.target.checked)}
                          disabled={!canManageBranches}
                        />
                        <span>
                          {locale === "ar"
                            ? "مركز رئيسي (HQ)"
                            : "Headquarters (HQ)"}
                        </span>
                      </label>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!canManageBranches || isSubmitting}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {locale === "ar" ? "إضافة فرع" : "Add Branch"}
                        </span>
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {workspaceData.branches.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-primary">
                              {b.code}
                            </span>
                            <span className="font-medium">
                              {getLocalizedName(b, locale)}
                            </span>
                            {b.is_headquarters && (
                              <Badge variant="secondary" className="text-[10px]">
                                HQ
                              </Badge>
                            )}
                          </div>
                          {b.city && (
                            <p className="text-[11px] text-muted-foreground">
                              {b.city} {b.address ? `— ${b.address}` : ""}
                            </p>
                          )}
                        </div>
                        <Badge variant={b.is_active ? "success" : "outline"}>
                          {b.is_active
                            ? locale === "ar"
                              ? "نشط"
                              : "Active"
                            : locale === "ar"
                            ? "غير نشط"
                            : "Inactive"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Create Department + Departments List */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? `الأقسام والإدارات (${workspaceData.departments.length})`
                      : `Departments (${workspaceData.departments.length})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "ربط الإدارات بالفروع ومراكز التكلفة."
                      : "Organizational departments linked to company branches."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form
                    onSubmit={handleCreateDepartment}
                    className="space-y-3 rounded-lg border bg-muted/20 p-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-xs">
                          {locale === "ar" ? "كود القسم" : "Department Code"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="ltr"
                          placeholder="DEPT-FIN"
                          value={deptCode}
                          onChange={(e) => setDeptCode(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "الفرع التابع له"
                            : "Assigned Branch"}
                        </Label>
                        <select
                          disabled={!canManageBranches}
                          value={deptBranchId}
                          onChange={(e) => setDeptBranchId(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
                        >
                          <option value="">
                            {locale === "ar"
                              ? "-- عام على مستوى الشركة --"
                              : "-- Company-wide --"}
                          </option>
                          {workspaceData.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.code} - {getLocalizedName(b, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "اسم القسم (عربي)"
                            : "Department Name (AR)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="rtl"
                          placeholder="الإدارة المالية"
                          value={deptNameAr}
                          onChange={(e) => setDeptNameAr(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">
                          {locale === "ar"
                            ? "اسم القسم (EN)"
                            : "Department Name (EN)"}
                        </Label>
                        <Input
                          required
                          disabled={!canManageBranches}
                          dir="ltr"
                          placeholder="Finance Department"
                          value={deptNameEn}
                          onChange={(e) => setDeptNameEn(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!canManageBranches || isSubmitting}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {locale === "ar" ? "إضافة قسم" : "Add Department"}
                        </span>
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-2">
                    {workspaceData.departments.length === 0 ? (
                      <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                        {locale === "ar"
                          ? "لم يتم إضافة أقسام بعد."
                          : "No departments created yet."}
                      </div>
                    ) : (
                      workspaceData.departments.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-primary">
                              {d.code}
                            </span>
                            <span className="font-medium">
                              {getLocalizedName(d, locale)}
                            </span>
                          </div>
                          <Badge variant="success">
                            {locale === "ar" ? "نشط" : "Active"}
                          </Badge>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* ===================================================================
            TAB 3: FISCAL YEARS & ACCOUNTING PERIODS
        =================================================================== */}
        <TabsContent value="fiscal-years" className="space-y-6">
          {!activeCompany ? (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                {locale === "ar"
                  ? "يرجى اختيار أو إنشاء شركة أولاً لإدارة السنوات والفترات المالية."
                  : "Please select or create a company first to configure fiscal years."}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "إنشاء سنة مالية جديدة وتوليد الفترات المحاسبية"
                      : "Create Fiscal Year & Auto-Generate Accounting Periods"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {locale === "ar"
                      ? "تتحكم الفترات المحاسبية في السماح أو منع ترحيل القيود والفواتير على مستوى قاعدة البيانات."
                      : "Fiscal periods enforce database-level posting controls (Open, Soft-Closed, Locked)."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={handleCreateFiscalYear}
                    className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
                  >
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "كود السنة" : "Code"}
                      </Label>
                      <Input
                        required
                        disabled={!canManageFiscal}
                        dir="ltr"
                        value={fyCode}
                        onChange={(e) => setFyCode(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "الاسم (عربي)" : "Title (AR)"}
                      </Label>
                      <Input
                        required
                        disabled={!canManageFiscal}
                        dir="rtl"
                        value={fyNameAr}
                        onChange={(e) => setFyNameAr(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "تاريخ البداية" : "Start Date"}
                      </Label>
                      <Input
                        required
                        type="date"
                        disabled={!canManageFiscal}
                        dir="ltr"
                        value={fyStart}
                        onChange={(e) => setFyStart(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar" ? "تاريخ النهاية" : "End Date"}
                      </Label>
                      <Input
                        required
                        type="date"
                        disabled={!canManageFiscal}
                        dir="ltr"
                        value={fyEnd}
                        onChange={(e) => setFyEnd(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={!canManageFiscal || isSubmitting}
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {locale === "ar"
                          ? "إنشاء + 12 فترة"
                          : "Create + 12 Periods"}
                      </span>
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Fiscal Years & Periods List */}
              {workspaceData.fiscalYears.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "لم يتم تعريف سنوات مالية لهذه الشركة بعد. اضغط على (إنشاء + 12 فترة) أعلاه."
                      : "No fiscal years configured for this company yet."}
                  </CardContent>
                </Card>
              ) : (
                workspaceData.fiscalYears.map((fy) => {
                  const periods = workspaceData.fiscalPeriods.filter(
                    (p) => p.fiscal_year_id === fy.id
                  );
                  return (
                    <Card key={fy.id}>
                      <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <Badge variant="default" className="font-mono">
                              {fy.code}
                            </Badge>
                            <CardTitle className="text-base">
                              {getLocalizedName(fy, locale)}
                            </CardTitle>
                            <span className="text-xs text-muted-foreground font-mono">
                              ({fy.start_date} → {fy.end_date})
                            </span>
                          </div>
                          <Badge
                            variant={
                              fy.status === "open" ? "success" : "secondary"
                            }
                          >
                            {fy.status.toUpperCase()}
                          </Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                          {periods.map((p) => (
                            <div
                              key={p.id}
                              className="flex flex-col justify-between rounded-lg border bg-card p-3 text-xs space-y-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-foreground">
                                  #{p.period_number} —{" "}
                                  {getLocalizedName(p, locale)}
                                </span>
                                <Badge
                                  variant={
                                    p.status === "open"
                                      ? "success"
                                      : p.status === "soft_closed"
                                      ? "warning"
                                      : "destructive"
                                  }
                                  className="text-[10px]"
                                >
                                  {p.status === "open"
                                    ? locale === "ar"
                                      ? "مفتوحة"
                                      : "OPEN"
                                    : p.status === "soft_closed"
                                    ? locale === "ar"
                                      ? "إغلاق مبدئي"
                                      : "SOFT CLOSED"
                                    : locale === "ar"
                                    ? "مغلقة نهائياً"
                                    : "LOCKED"}
                                </Badge>
                              </div>
                              <div className="text-[11px] font-mono text-muted-foreground">
                                {p.start_date} → {p.end_date}
                              </div>
                              {canManageFiscal && (
                                <div className="flex items-center gap-1 pt-1 border-t">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                      p.status === "open"
                                        ? "default"
                                        : "outline"
                                    }
                                    className="h-7 px-2 text-[10px] flex-1"
                                    onClick={() =>
                                      handlePeriodStatusChange(p.id, "open")
                                    }
                                  >
                                    <Unlock className="h-3 w-3" />
                                    <span>
                                      {locale === "ar" ? "فتح" : "Open"}
                                    </span>
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                      p.status === "soft_closed"
                                        ? "secondary"
                                        : "outline"
                                    }
                                    className="h-7 px-2 text-[10px] flex-1"
                                    onClick={() =>
                                      handlePeriodStatusChange(
                                        p.id,
                                        "soft_closed"
                                      )
                                    }
                                  >
                                    <span>
                                      {locale === "ar" ? "مبدئي" : "Soft"}
                                    </span>
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                      p.status === "locked"
                                        ? "destructive"
                                        : "outline"
                                    }
                                    className="h-7 px-2 text-[10px] flex-1"
                                    onClick={() =>
                                      handlePeriodStatusChange(p.id, "locked")
                                    }
                                  >
                                    <Lock className="h-3 w-3" />
                                    <span>
                                      {locale === "ar" ? "قفل" : "Lock"}
                                    </span>
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          )}
        </TabsContent>

        {/* ===================================================================
            TAB 4: USER INVITATIONS, MEMBERSHIPS & RBAC
        =================================================================== */}
        <TabsContent value="memberships" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Assign User Role to Active Company */}
            <Card className="xl:col-span-1">
              <CardHeader>
                <div className="flex items-center gap-2 text-primary">
                  <UserPlus className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "ربط مستخدم وتعيين الدور الوظيفي"
                      : "Assign User & Company Role"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "يتم التحقق من صلاحيتك على الخادم وفي قاعدة البيانات لمنع أي تصعيد غير مصرح به."
                    : "Verified server-side and guarded by PostgreSQL anti-privilege-escalation triggers."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!activeCompany ? (
                  <p className="text-xs text-muted-foreground">
                    {locale === "ar"
                      ? "اختر أو أنشئ شركة أولاً."
                      : "Select or create a company first."}
                  </p>
                ) : (
                  <form onSubmit={handleAssignMemberRole} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "معرف المستخدم (Supabase User UUID)"
                          : "Target User UUID"}
                      </Label>
                      <Input
                        required
                        dir="ltr"
                        disabled={!canManageMemberships}
                        placeholder="00000000-0000-0000-0000-000000000000"
                        value={targetUserId}
                        onChange={(e) => setTargetUserId(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {locale === "ar"
                          ? "الدور الوظيفي في هذه الشركة"
                          : "Role in Active Company"}
                      </Label>
                      <select
                        disabled={!canManageMemberships}
                        value={selectedRole}
                        onChange={(e) =>
                          setSelectedRole(e.target.value as ErpBusinessRole)
                        }
                        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm"
                      >
                        {ALL_BUSINESS_ROLES.map((rKey) => {
                          const def = ERP_ROLE_DEFINITIONS[rKey];
                          return (
                            <option key={rKey} value={rKey}>
                              {locale === "ar" ? def.label_ar : def.label_en}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={!canManageMemberships || isSubmitting}
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>
                        {locale === "ar"
                          ? "حفظ وتعيين الصلاحية"
                          : "Assign Role in Company"}
                      </span>
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Active Company Members Table */}
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? `أعضاء الشركة النشطة (${workspaceData.companyMembers.length})`
                    : `Active Company Members (${workspaceData.companyMembers.length})`}
                </CardTitle>
                <CardDescription className="text-xs">
                  {locale === "ar"
                    ? "قائمة المستخدمين المرتبطين بالشركة النشطة وأدوارهم المعتمدة."
                    : "Users with active access to the currently selected company."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-muted/50 text-muted-foreground">
                        <th className="py-2 px-3 text-start">User UUID</th>
                        <th className="py-2 px-3 text-start">
                          {locale === "ar" ? "الدور الوظيفي" : "Business Role"}
                        </th>
                        <th className="py-2 px-3 text-start">
                          {locale === "ar" ? "عدد الصلاحيات" : "Permissions"}
                        </th>
                        <th className="py-2 px-3 text-end">
                          {locale === "ar" ? "الحالة" : "Status"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {workspaceData.companyMembers.map((cm) => {
                        const busRole = dbRoleToBusinessRole(
                          cm.role,
                          cm.permissions
                        );
                        const def = ERP_ROLE_DEFINITIONS[busRole];
                        return (
                          <tr key={cm.id}>
                            <td className="py-2.5 px-3 font-mono text-[11px]">
                              {cm.user_id}
                              {cm.user_id === authContext.user?.id && (
                                <Badge
                                  variant="secondary"
                                  className="ms-2 text-[10px]"
                                >
                                  {locale === "ar" ? "أنت" : "You"}
                                </Badge>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-medium">
                              {locale === "ar" ? def.label_ar : def.label_en}
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant="outline" className="font-mono">
                                {def.defaultPermissions.length} permissions
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-end">
                              <Badge variant="success">
                                {locale === "ar" ? "نشط" : "Active"}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 6-Role Enterprise RBAC Reference Matrix */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {locale === "ar"
                  ? "مصفوفة الأدوار الوظيفية والصلاحيات المعتمدة (6 أدوار قياسية)"
                  : "Enterprise Role-Based Access Control (RBAC) Matrix"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {ALL_BUSINESS_ROLES.map((rKey) => {
                  const def = ERP_ROLE_DEFINITIONS[rKey];
                  return (
                    <div
                      key={rKey}
                      className="rounded-xl border bg-card p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-foreground">
                          {locale === "ar" ? def.label_ar : def.label_en}
                        </span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          DB: {def.dbRole}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground leading-relaxed">
                        {locale === "ar"
                          ? def.description_ar
                          : def.description_en}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {def.defaultPermissions.map((perm) => (
                          <Badge
                            key={perm}
                            variant="secondary"
                            className="font-mono text-[10px]"
                          >
                            {perm}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 5: USER PROFILE & SECURITY
        =================================================================== */}
        <TabsContent value="profile" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? "بيانات الحساب والمصادقة"
                    : "Authenticated User Profile"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground">
                    {locale === "ar" ? "البريد الإلكتروني" : "Email Address"}
                  </span>
                  <span className="font-mono font-semibold">
                    {authContext.user?.email}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground">
                    {locale === "ar" ? "معرف المستخدم (UUID)" : "User UUID"}
                  </span>
                  <span className="font-mono text-[11px]">
                    {authContext.user?.id}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground">
                    {locale === "ar"
                      ? "عدد الشركات المرتبطة"
                      : "Authorized Companies"}
                  </span>
                  <Badge variant="default">
                    {authContext.memberships.length}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-primary">
                  <KeyRound className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "تغيير كلمة المرور"
                      : "Update Account Password"}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {locale === "ar"
                        ? "كلمة المرور الجديدة"
                        : "New Password"}
                    </Label>
                    <Input
                      type="password"
                      dir="ltr"
                      required
                      placeholder="••••••••"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={isSubmitting}>
                    {locale === "ar"
                      ? "تحديث كلمة المرور"
                      : "Update Password"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 6: SYSTEM SETTINGS, CURRENCIES & EXCHANGE RATES
        =================================================================== */}
        <TabsContent value="system" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-primary">
                  <Coins className="h-5 w-5" />
                  <CardTitle className="text-base">
                    {locale === "ar"
                      ? "أسعار صرف العملات للشركة النشطة"
                      : "Active Company Exchange Rates"}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeCompany && (
                  <form
                    onSubmit={handleCreateExchangeRate}
                    className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end rounded-lg border bg-muted/20 p-3"
                  >
                    <div>
                      <Label className="text-xs">From</Label>
                      <select
                        disabled={!canManageSettings}
                        value={rateFrom}
                        onChange={(e) => setRateFrom(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs font-mono"
                      >
                        {workspaceData.currencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">To</Label>
                      <select
                        disabled={!canManageSettings}
                        value={rateTo}
                        onChange={(e) => setRateTo(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-xs font-mono"
                      >
                        {workspaceData.currencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "التاريخ" : "Date"}
                      </Label>
                      <Input
                        type="date"
                        dir="ltr"
                        disabled={!canManageSettings}
                        value={rateDate}
                        onChange={(e) => setRateDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">
                        {locale === "ar" ? "سعر الصرف" : "Rate"}
                      </Label>
                      <div className="flex gap-1.5">
                        <Input
                          dir="ltr"
                          disabled={!canManageSettings}
                          value={rateValue}
                          onChange={(e) => setRateValue(e.target.value)}
                          className="font-mono"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!canManageSettings || isSubmitting}
                        >
                          +
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="space-y-2">
                  {workspaceData.exchangeRates.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      {locale === "ar"
                        ? "لم يتم تسجيل أسعار صرف مخصصة بعد."
                        : "No exchange rates recorded for this company yet."}
                    </p>
                  ) : (
                    workspaceData.exchangeRates.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-mono"
                      >
                        <span>
                          1 {r.from_currency} = {r.exchange_rate}{" "}
                          {r.to_currency}
                        </span>
                        <span className="text-muted-foreground">
                          {r.rate_date}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {locale === "ar"
                    ? `العملات القياسية المعتمدة (${workspaceData.currencies.length} ISO-4217)`
                    : `Supported ISO-4217 Currencies (${workspaceData.currencies.length})`}
                </CardTitle>
                <CardDescription className="text-xs">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={toggleLocale}
                    className="mt-1"
                  >
                    {locale === "ar"
                      ? "تبديل لغة الواجهة إلى الإنجليزية (LTR)"
                      : "Switch Interface Language to Arabic (RTL)"}
                  </Button>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {workspaceData.currencies.map((c) => (
                    <div
                      key={c.code}
                      className="flex items-center justify-between rounded-lg border px-3 py-2"
                    >
                      <div>
                        <span className="font-mono font-bold text-primary">
                          {c.code}
                        </span>
                        <p className="text-[11px] text-muted-foreground">
                          {locale === "ar" ? c.name_ar : c.name_en}
                        </p>
                      </div>
                      <Badge variant="secondary" className="font-mono">
                        {c.symbol}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 7: IFMS MODULE READINESS, BUDGET GOVERNANCE & HOLD REGISTER
        =================================================================== */}
        <TabsContent value="ifms-governance" className="space-y-6">
          <IfmsReadinessGovernancePanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
