"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Building2,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FlaskConical,
  GitBranch,
  HardDrive,
  Landmark,
  Layers,
  LayoutDashboard,
  PieChart,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { cn } from "@/lib/utils";
import { BrandLogoMark } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";

export interface ErpNavItem {
  id: string;
  href: string;
  label_ar: string;
  label_en: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ErpNavSection {
  id: string;
  title_ar: string;
  title_en: string;
  items: ErpNavItem[];
}

export const ERP_NAV_SECTIONS: ErpNavSection[] = [
  {
    id: "overview",
    title_ar: "مركز القيادة",
    title_en: "Command Center",
    items: [
      {
        id: "dashboard",
        href: "/",
        label_ar: "لوحة القيادة التنفيذية",
        label_en: "Executive Dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: "operations",
    title_ar: "العمليات المحاسبية والتشغيلية",
    title_en: "Financial Operations",
    items: [
      {
        id: "accounting",
        href: "/accounting",
        label_ar: "المحاسبة العامة والأستاذ",
        label_en: "General Ledger & COA",
        icon: BookOpen,
      },
      {
        id: "sales",
        href: "/sales",
        label_ar: "المبيعات والعملاء",
        label_en: "Sales & Receivables",
        icon: Receipt,
      },
      {
        id: "purchases",
        href: "/purchases",
        label_ar: "المشتريات والموردون",
        label_en: "Purchases & Payables",
        icon: ShoppingCart,
      },
      {
        id: "treasury",
        href: "/treasury",
        label_ar: "الخزينة والبنوك",
        label_en: "Cash & Treasury",
        icon: Landmark,
      },
      {
        id: "cost-accounting",
        href: "/cost-accounting",
        label_ar: "محاسبة التكاليف والمشاريع",
        label_en: "Cost Accounting & Projects",
        icon: Layers,
      },
      {
        id: "fixed-assets",
        href: "/fixed-assets",
        label_ar: "الأصول الثابتة (IAS 16)",
        label_en: "Fixed Assets (IAS 16)",
        icon: HardDrive,
      },
      {
        id: "intangible-assets",
        href: "/intangible-assets",
        label_ar: "الأصول غير الملموسة (IAS 38)",
        label_en: "Intangible Assets (IAS 38)",
        icon: Award,
      },
    ],
  },
  {
    id: "reporting",
    title_ar: "التقارير والذكاء المالي",
    title_en: "Reporting & Intelligence",
    items: [
      {
        id: "reports",
        href: "/reports",
        label_ar: "القوائم والتقارير المالية",
        label_en: "Financial Statements",
        icon: FileSpreadsheet,
      },
      {
        id: "analytics",
        href: "/analytics",
        label_ar: "الذكاء المالي والتحليلات",
        label_en: "Financial Intelligence",
        icon: PieChart,
      },
    ],
  },
  {
    id: "governance",
    title_ar: "إدارة المؤسسة والحوكمة",
    title_en: "Organization & Governance",
    items: [
      {
        id: "ifms-prototype",
        href: "/ifms-prototype",
        label_ar: "نماذج وهيكلة IFMS (Prototype)",
        label_en: "IFMS Prototype & Gaps",
        icon: FlaskConical,
      },
      {
        id: "settings",
        href: "/settings",
        label_ar: "الإعدادات والشركات",
        label_en: "Companies & Settings",
        icon: Settings,
      },
    ],
  },
];

export const ORG_QUICK_LINKS: ErpNavItem[] = [
  {
    id: "settings-companies",
    href: "/settings?tab=companies",
    label_ar: "الكيانات والشركات",
    label_en: "Legal Entities",
    icon: Building2,
  },
  {
    id: "settings-branches",
    href: "/settings?tab=branches",
    label_ar: "الفروع والأقسام",
    label_en: "Branches & Depts",
    icon: GitBranch,
  },
  {
    id: "settings-fiscal",
    href: "/settings?tab=fiscal-years",
    label_ar: "السنوات والفترات المالية",
    label_en: "Fiscal Calendar",
    icon: CalendarRange,
  },
  {
    id: "settings-members",
    href: "/settings?tab=memberships",
    label_ar: "المستخدمون والصلاحيات",
    label_en: "Users & RBAC",
    icon: Users,
  },
];

interface ErpSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function ErpSidebar({
  mobileOpen = false,
  onCloseMobile,
}: ErpSidebarProps) {
  const { locale, dir } = useLocale();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("ppg_sidebar_collapsed");
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleCollapse = React.useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("ppg_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const CollapseIcon =
    dir === "rtl"
      ? collapsed
        ? ChevronLeft
        : ChevronRight
      : collapsed
        ? ChevronRight
        : ChevronLeft;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-5">
        {/* Sidebar Top Utility Row */}
        <div className="flex items-center justify-between px-1.5">
          {!collapsed && (
            <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              {locale === "ar" ? "التنقل في المنظومة" : "Workspace Navigation"}
            </span>
          )}
          <div className="flex items-center gap-1 ms-auto">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleCollapse}
              className="hidden lg:inline-flex h-7 w-7 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title={
                collapsed
                  ? locale === "ar"
                    ? "توسيع القائمة الجانبية"
                    : "Expand sidebar"
                  : locale === "ar"
                    ? "طي القائمة الجانبية"
                    : "Collapse sidebar"
              }
            >
              <CollapseIcon className="h-4 w-4" />
            </Button>
            {onCloseMobile && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onCloseMobile}
                className="lg:hidden h-7 w-7 text-slate-500"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Grouped Navigation Sections */}
        <nav className="space-y-4">
          {ERP_NAV_SECTIONS.map((section) => (
            <div key={section.id} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400">
                  {locale === "ar" ? section.title_ar : section.title_en}
                </p>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onCloseMobile}
                      title={locale === "ar" ? item.label_ar : item.label_en}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-200",
                        isActive
                          ? "bg-gradient-to-l from-orange-50 to-orange-50/50 text-orange-700 font-bold ring-1 ring-orange-200/80 shadow-sm"
                          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 hover:translate-x-0.5 rtl:hover:-translate-x-0.5",
                        collapsed && "justify-center px-2 hover:translate-x-0 rtl:hover:translate-x-0"
                      )}
                    >
                      {isActive && !collapsed && (
                        <span className="absolute inset-y-2 start-0 w-1 rounded-e-full bg-orange-600" />
                      )}
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                          isActive
                            ? "bg-orange-600 text-white shadow-sm"
                            : "bg-slate-100/80 text-slate-500 group-hover:bg-white group-hover:text-slate-800 group-hover:shadow-sm"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      {!collapsed && (
                        <span className="truncate text-start">
                          {locale === "ar" ? item.label_ar : item.label_en}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Quick Organization Sub-Links */}
        {!collapsed && (
          <div className="border-t border-slate-200/80 pt-3.5 space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400">
              {locale === "ar" ? "اختصارات الحوكمة" : "Quick Governance"}
            </p>
            <div className="grid grid-cols-1 gap-0.5">
              {ORG_QUICK_LINKS.map((q) => {
                const QIcon = q.icon;
                return (
                  <Link
                    key={q.id}
                    href={q.href}
                    onClick={onCloseMobile}
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-900 transition-colors"
                  >
                    <QIcon className="h-3.5 w-3.5 text-orange-600/80 shrink-0" />
                    <span className="truncate">
                      {locale === "ar" ? q.label_ar : q.label_en}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Compact Branded Security Strip */}
      {!collapsed ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-gradient-to-r from-slate-50 to-orange-50/40 px-2.5 py-2 text-[11px] font-semibold text-slate-700">
          <span className="flex items-center gap-2 min-w-0">
            <BrandLogoMark size="xs" />
            <span className="truncate">
              {locale === "ar" ? "رقابة RLS نشطة" : "RLS Active"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <ShieldCheck className="h-3 w-3" />
            IFRS
          </span>
        </div>
      ) : (
        <div className="flex justify-center pt-1">
          <BrandLogoMark size="xs" />
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 border-e border-slate-200/80 bg-white/95 p-3.5 transition-all duration-200 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto",
          collapsed ? "w-[74px]" : "w-[264px]"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-e border-slate-200 p-4 shadow-2xl h-full overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
