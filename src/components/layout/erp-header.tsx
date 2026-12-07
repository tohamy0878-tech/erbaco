"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, Menu, Plus } from "lucide-react";
import { BRAND } from "@/config/brand";
import { useLocale } from "@/lib/i18n/locale-context";
import { tryCreateSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { CompanySwitcher } from "@/features/companies/components/company-switcher";
import type { CompanyMembership } from "@/types/erp";

interface ErpHeaderProps {
  memberships: CompanyMembership[];
  activeCompanyId: string | null;
  isDatabaseConnected: boolean;
  userEmail: string | null;
  onToggleMobileSidebar?: () => void;
}

export function ErpHeader({
  memberships,
  activeCompanyId,
  isDatabaseConnected,
  userEmail,
  onToggleMobileSidebar,
}: ErpHeaderProps) {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = React.useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const supabase = tryCreateSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signOut();
      }
      router.push("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  const userInitial = userEmail ? userEmail.charAt(0).toUpperCase() : "U";

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 bg-white/90 backdrop-blur-md shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
      <div className="flex h-full items-center justify-between gap-3 px-4 md:px-6">
        {/* Brand & Mobile Toggle */}
        <div className="flex items-center gap-3 min-w-0">
          {onToggleMobileSidebar && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden h-9 w-9 shrink-0"
              onClick={onToggleMobileSidebar}
              aria-label="Toggle navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
          )}

          <Link href="/" className="flex items-center gap-3 group min-w-0">
            <BrandLogoMark size="sm" priority />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm md:text-[15px] font-extrabold tracking-tight text-slate-900 group-hover:text-orange-700 transition-colors">
                  {isAr ? BRAND.erpLabelAr : BRAND.erpLabelEn}
                </span>
                <span className="hidden xl:inline-flex items-center border-s border-slate-200 ps-2">
                  <BrandWordmark height={15} width={82} />
                </span>
                <span
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
                  title={
                    isDatabaseConnected
                      ? isAr
                        ? "متصل بقاعدة البيانات السحابية"
                        : "Connected to Cloud PostgreSQL"
                      : isAr
                        ? "بانتظار الاتصال بقاعدة البيانات"
                        : "Database Disconnected"
                  }
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${isDatabaseConnected
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-amber-500"
                      }`}
                  />
                  <span>
                    {isDatabaseConnected
                      ? isAr
                        ? "متصل"
                        : "Live"
                      : isAr
                        ? "غير متصل"
                        : "Offline"}
                  </span>
                </span>
              </div>
              <p className="hidden md:block truncate text-[11px] font-medium text-slate-500">
                {isAr ? BRAND.taglineAr : BRAND.taglineEn}
              </p>
            </div>
          </Link>
        </div>

        {/* Right Controls: Company Switcher, Quick Action, Locale, User */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <CompanySwitcher
            memberships={memberships}
            activeCompanyId={activeCompanyId}
            isDatabaseConnected={isDatabaseConnected}
            isAuthenticated={Boolean(userEmail)}
          />

          {userEmail && activeCompanyId && (
            <Button
              asChild
              size="sm"
              className="erp-btn-sheen hidden xl:inline-flex h-9 bg-gradient-to-l from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-700 shadow-sm"
            >
              <Link href="/accounting">
                <Plus className="h-3.5 w-3.5 text-orange-400" />
                <span>{isAr ? "قيد يومية" : "New Journal"}</span>
              </Link>
            </Button>
          )}

          <LanguageToggle />

          {userEmail ? (
            <div className="flex items-center gap-1.5 border-s border-slate-200/90 ps-2">
              <Link
                href="/settings?tab=profile"
                className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-slate-50/90 py-1 pe-3 ps-1 text-xs font-medium text-slate-700 hover:border-orange-200 hover:bg-orange-50/40 transition-all"
                title={userEmail}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-slate-900 to-orange-600 text-[11px] font-bold text-white shadow-sm">
                  {userInitial}
                </span>
                <span className="hidden lg:inline max-w-[140px] truncate font-mono text-[11px]">
                  {userEmail}
                </span>
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="h-9 w-9 rounded-full text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                title={isAr ? "تسجيل الخروج" : "Sign Out"}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button asChild size="sm" variant="default" className="erp-btn-sheen h-9">
              <Link href="/login">
                <LogIn className="h-4 w-4" />
                <span>{t.nav.signIn}</span>
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
