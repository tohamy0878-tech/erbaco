"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Database,
  Lock,
  PlusCircle,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { getLocalizedName } from "@/lib/utils";
import { getRoleLabel, hasMembershipPermission } from "@/features/auth/roles";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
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
import type { ErpPermission } from "@/types/erp";

export interface ModuleSubTableInfo {
  tableName: string;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  recordCount: number;
}

interface DomainModuleWorkspaceProps {
  authContext: ErpAuthSessionContext;
  moduleTitle_ar: string;
  moduleTitle_en: string;
  moduleSubtitle_ar: string;
  moduleSubtitle_en: string;
  requiredPermission: ErpPermission;
  tables: ModuleSubTableInfo[];
  children?: React.ReactNode;
}

export function DomainModuleWorkspace({
  authContext,
  moduleTitle_ar,
  moduleTitle_en,
  moduleSubtitle_ar,
  moduleSubtitle_en,
  requiredPermission,
  tables,
  children,
}: DomainModuleWorkspaceProps) {
  const { locale } = useLocale();
  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;
  const hasWriteAccess = hasMembershipPermission(
    activeMembership,
    requiredPermission
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <div className="space-y-6">
        {/* Module Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border bg-card p-6 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="font-mono text-[11px]">
                {requiredPermission}
              </Badge>
              {activeCompany && (
                <Badge variant="secondary" className="gap-1">
                  <Building2 className="h-3 w-3 text-primary" />
                  <span>
                    {getLocalizedName(activeCompany, locale)} (
                    {activeCompany.base_currency})
                  </span>
                </Badge>
              )}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {locale === "ar" ? moduleTitle_ar : moduleTitle_en}
            </h2>
            <p className="text-xs text-muted-foreground max-w-3xl leading-relaxed">
              {locale === "ar" ? moduleSubtitle_ar : moduleSubtitle_en}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!authContext.isAuthenticated ? (
              <Button asChild size="sm">
                <Link href="/login">
                  <Lock className="h-4 w-4" />
                  <span>
                    {locale === "ar" ? "تسجيل الدخول" : "Sign In Required"}
                  </span>
                </Link>
              </Button>
            ) : !activeCompany ? (
              <Button asChild size="sm">
                <Link href="/settings?tab=companies">
                  <PlusCircle className="h-4 w-4" />
                  <span>
                    {locale === "ar"
                      ? "إنشاء أول شركة للبدء"
                      : "Create First Company"}
                  </span>
                </Link>
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Badge variant={hasWriteAccess ? "success" : "secondary"}>
                  <ShieldCheck className="h-3.5 w-3.5 me-1" />
                  {hasWriteAccess
                    ? locale === "ar"
                      ? "صلاحية إدخال وتعديل مفعّلة"
                      : "Write Access Granted"
                    : locale === "ar"
                    ? "وضع الاستعراض (قراءة فقط)"
                    : "Read-Only Mode"}
                </Badge>
                <Button asChild size="sm" variant="outline">
                  <Link href="/settings">
                    <Settings className="h-4 w-4" />
                    <span>
                      {locale === "ar" ? "إعدادات الشركة" : "Company Settings"}
                    </span>
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Company / Auth Gate Notice */}
        {!activeCompany ? (
          <Alert variant="warning">
            <Lock className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              {locale === "ar"
                ? "لم يتم تحديد كيان قانوني (شركة نشطة) بعد"
                : "No Active Legal Entity Selected"}
            </AlertTitle>
            <AlertDescription className="text-xs mt-1">
              {locale === "ar"
                ? "جميع السجلات المحاسبية والتجارية معزولة تماماً حسب الشركة (company_id). يرجى إنشاء شركة جديدة أو اختيار شركة من قسم الإعدادات أولاً."
                : "All accounting and commercial records are strictly isolated by company_id. Please create or select a company in Settings first."}
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="success">
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle className="text-xs font-semibold">
              {locale === "ar"
                ? `متصل ببيانات شركة: ${getLocalizedName(activeCompany, locale)} (${activeCompany.code})`
                : `Scoped to Legal Entity: ${getLocalizedName(activeCompany, locale)} (${activeCompany.code})`}
            </AlertTitle>
            <AlertDescription className="text-xs mt-1">
              {locale === "ar"
                ? `العملة الأساسية: ${activeCompany.base_currency} | عملة التقارير: ${activeCompany.reporting_currency} | دورك الوظيفي: ${
                    activeMembership
                      ? getRoleLabel(
                          activeMembership.role,
                          locale,
                          activeMembership.permissions
                        )
                      : ""
                  }`
                : `Base Currency: ${activeCompany.base_currency} | Reporting Currency: ${activeCompany.reporting_currency} | Active Role: ${
                    activeMembership
                      ? getRoleLabel(
                          activeMembership.role,
                          locale,
                          activeMembership.permissions
                        )
                      : ""
                  }`}
            </AlertDescription>
          </Alert>
        )}

        {/* Connected Database Tables & Live Record Counts */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tables.map((tInfo) => (
            <Card key={tInfo.tableName}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-primary" />
                    <CardTitle className="text-sm">
                      {locale === "ar" ? tInfo.title_ar : tInfo.title_en}
                    </CardTitle>
                  </div>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    public.{tInfo.tableName}
                  </Badge>
                </div>
                <CardDescription className="text-xs pt-1 leading-relaxed">
                  {locale === "ar"
                    ? tInfo.description_ar
                    : tInfo.description_en}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-2 border-t flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {locale === "ar"
                    ? "عدد السجلات الفعلية للشركة النشطة:"
                    : "Live Records for Active Company:"}
                </span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {tInfo.recordCount}
                </Badge>
              </CardContent>
            </Card>
          ))}
        </div>

        {children}
      </div>
    </ErpAppShell>
  );
}
