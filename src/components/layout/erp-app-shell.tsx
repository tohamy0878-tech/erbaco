"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { BRAND } from "@/config/brand";
import { useLocale } from "@/lib/i18n/locale-context";
import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";
import { ErpHeader } from "@/components/layout/erp-header";
import { ErpSidebar } from "@/components/layout/erp-sidebar";
import type { CompanyMembership } from "@/types/erp";

interface ErpAppShellProps {
  memberships: CompanyMembership[];
  activeCompanyId: string | null;
  isDatabaseConnected: boolean;
  userEmail: string | null;
  children: React.ReactNode;
}

export function ErpAppShell({
  memberships,
  activeCompanyId,
  isDatabaseConnected,
  userEmail,
  children,
}: ErpAppShellProps) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-background erp-surface-mesh">
      <ErpHeader
        memberships={memberships}
        activeCompanyId={activeCompanyId}
        isDatabaseConnected={isDatabaseConnected}
        userEmail={userEmail}
        onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
      />

      <div className="flex flex-1">
        <ErpSidebar
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
        <main className="flex-1 w-full overflow-x-hidden flex flex-col justify-between">
          <div
            key={pathname}
            className="erp-page-enter mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-7 space-y-6"
          >
            {children}
          </div>

          <footer className="mt-8 border-t border-slate-200/70 bg-white/75 backdrop-blur-sm">
            <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-7 text-[11px] text-slate-500">
              <div className="flex items-center gap-2.5">
                <BrandLogoMark size="xs" />
                <BrandWordmark height={16} width={88} />
                <span className="hidden sm:inline text-slate-300">|</span>
                <span className="hidden sm:inline font-semibold text-slate-700">
                  {isAr ? BRAND.nameAr : BRAND.nameEn}
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                IFRS MULTI-COMPANY FINANCIAL ERP • RLS SECURED
              </span>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
