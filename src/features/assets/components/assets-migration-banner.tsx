"use client";

import * as React from "react";
import { Check, Copy, Database, Terminal } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface AssetsMigrationBannerProps {
  migrationSql: string | null;
}

export function AssetsMigrationBanner({
  migrationSql,
}: AssetsMigrationBannerProps) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [copied, setCopied] = React.useState(false);
  const [showSql, setShowSql] = React.useState(false);

  if (!migrationSql) return null;

  async function handleCopy() {
    if (!migrationSql) return;
    try {
      await navigator.clipboard.writeText(migrationSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShowSql(true);
    }
  }

  return (
    <Alert variant="warning" className="border-amber-300 bg-amber-50/80">
      <Database className="h-4 w-4 text-amber-700" />
      <AlertTitle className="text-xs font-bold text-amber-950 flex flex-wrap items-center justify-between gap-2">
        <span>
          {isAr
            ? "خطوة تفعيل سريعة: جداول سجل الأصول (Migration 0006) جاهزة للتشغيل في Supabase"
            : "Quick Activation Step: Asset Register Tables (Migration 0006) Ready for Supabase"}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={handleCopy}
            className="h-7 text-[11px] gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copied
                ? isAr
                  ? "تم نسخ كود SQL بنجاح ✓"
                  : "SQL Copied ✓"
                : isAr
                  ? "نسخ كود SQL (Migration 0006)"
                  : "Copy Migration 0006 SQL"}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowSql((v) => !v)}
            className="h-7 text-[11px] gap-1 border-amber-300 bg-white text-amber-900"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>
              {showSql
                ? isAr
                  ? "إخفاء الكود"
                  : "Hide SQL"
                : isAr
                  ? "عرض الكود"
                  : "View SQL"}
            </span>
          </Button>
        </div>
      </AlertTitle>
      <AlertDescription className="text-xs text-amber-900/90 mt-1.5 space-y-2">
        <p>
          {isAr
            ? "أرصدة الأستاذ العام لحسابات الأصول (1101 / 1102) وحاسبة جدول الإهلاك والإطفاء تعمل مباشرة الآن. لتفعيل الحفظ الدائم في سجل الأصول الثابتة وغير الملموسة، انسخ ملف الترحيل "
            : "Live General Ledger balances (1101 / 1102) and the Depreciation/Amortization schedule calculator are already active. To enable persistent asset register storage, run "}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px]">
            supabase/migrations/0006_fixed_and_intangible_assets.sql
          </code>
          {isAr
            ? " وشغّله مرة واحدة داخل Supabase SQL Editor ثم حدّث الصفحة."
            : " once inside the Supabase SQL Editor, then refresh this page."}
        </p>

        {showSql && (
          <pre
            dir="ltr"
            className="max-h-64 overflow-auto rounded-lg border border-amber-200 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300"
          >
            {migrationSql}
          </pre>
        )}
      </AlertDescription>
    </Alert>
  );
}
