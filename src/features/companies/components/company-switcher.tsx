"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Check,
  ChevronDown,
  PlusCircle,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { getLocalizedName } from "@/lib/utils";
import { getRoleLabel } from "@/features/auth/roles";
import { switchActiveCompanyAction } from "@/features/companies/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CompanyMembership } from "@/types/erp";

interface CompanySwitcherProps {
  memberships: CompanyMembership[];
  activeCompanyId: string | null;
  isDatabaseConnected: boolean;
  isAuthenticated?: boolean;
}

export function CompanySwitcher({
  memberships,
  activeCompanyId,
  isDatabaseConnected,
  isAuthenticated = false,
}: CompanySwitcherProps) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [isPending, setIsPending] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const activeMembership =
    memberships.find((m) => m.company_id === activeCompanyId) ??
    memberships[0] ??
    null;

  async function handleSelectCompany(companyId: string) {
    setOpen(false);
    if (companyId === activeMembership?.company_id) return;
    setIsPending(true);
    try {
      await switchActiveCompanyAction(companyId);
      router.refresh();
    } finally {
      setIsPending(false);
    }
  }

  if (!activeMembership || !activeMembership.company) {
    return (
      <div className="hidden sm:flex items-center gap-2 rounded-lg border border-dashed border-orange-300 bg-orange-50/70 px-3 py-1.5 text-xs">
        <Building2 className="h-4 w-4 text-orange-600 shrink-0" />
        <span className="font-medium text-slate-700">
          {!isDatabaseConnected
            ? t.companySwitcher.awaitingDatabaseConnection
            : isAuthenticated
              ? locale === "ar"
                ? "لا توجد شركة نشطة"
                : "No Active Company"
              : locale === "ar"
                ? "وضع الاستعراض العام"
                : "Guest Mode"}
        </span>
        {isAuthenticated && (
          <Button
            asChild
            size="sm"
            variant="default"
            className="h-7 px-2.5 text-[11px] ms-1"
          >
            <Link href="/settings?tab=companies">
              <PlusCircle className="h-3.5 w-3.5" />
              <span>{locale === "ar" ? "إنشاء شركة" : "New Company"}</span>
            </Link>
          </Button>
        )}
      </div>
    );
  }

  const company = activeMembership.company;
  const companyTitle = getLocalizedName(company, locale);
  const roleLabel = getRoleLabel(
    activeMembership.role,
    locale,
    activeMembership.permissions
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        disabled={isPending}
        className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 hover:bg-white hover:border-slate-300 transition-all px-2.5 py-1.5 text-xs shadow-sm text-start"
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100 text-orange-700 shrink-0">
          <Building2 className="h-3.5 w-3.5" />
        </div>
        <div className="hidden sm:flex flex-col leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-900 max-w-[150px] truncate">
              {companyTitle}
            </span>
            <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
              {company.base_currency}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 truncate max-w-[190px]">
            {roleLabel} • {company.code}
          </span>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""
            }`}
        />
      </button>

      {open && (
        <div className="absolute end-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-xl ring-1 ring-slate-900/5 z-50">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-100 mb-1">
            <span className="text-[11px] font-bold text-slate-500">
              {locale === "ar"
                ? `الكيانات القانونية (${memberships.length})`
                : `Authorized Entities (${memberships.length})`}
            </span>
            <Badge variant="outline" className="text-[10px] font-mono">
              RLS
            </Badge>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1 py-1">
            {memberships.map((m) => {
              if (!m.company) return null;
              const isSelected = m.company_id === company.id;
              const itemName = getLocalizedName(m.company, locale);
              const itemRole = getRoleLabel(m.role, locale, m.permissions);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectCompany(m.company_id)}
                  className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors text-start ${isSelected
                      ? "bg-orange-50 text-orange-800 font-semibold ring-1 ring-orange-200/80"
                      : "hover:bg-slate-50 text-slate-700"
                    }`}
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="truncate">{itemName}</span>
                    <span className="text-[11px] text-slate-500 font-normal">
                      {itemRole} •{" "}
                      <span className="font-mono">
                        {m.company.base_currency}
                      </span>
                    </span>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 text-orange-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 pt-2 mt-1">
            <Link
              href="/settings?tab=companies"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <PlusCircle className="h-3.5 w-3.5 text-orange-400" />
              <span>
                {locale === "ar"
                  ? "إدارة الشركات / إضافة شركة جديدة"
                  : "Manage or Create Company"}
              </span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
