"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, ShieldAlert } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PeriodFinancialMetricPoint } from "@/features/reports/types";

interface FinancialAnalyticsPanelProps {
  /**
   * Real ledger-derived period metrics.
   * In Phase 1 (before database connection or posted GL entries), this is strictly empty (`[]`).
   * Never pass synthetic or hardcoded financial numbers.
   */
  postedLedgerMetrics: PeriodFinancialMetricPoint[];
}

export function FinancialAnalyticsEmptyState({
  postedLedgerMetrics,
}: FinancialAnalyticsPanelProps) {
  const { locale, t } = useLocale();

  return (
    <Card className="border-slate-200 dark:border-slate-800">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2 text-primary">
          <BarChart3 className="h-5 w-5" />
          <CardTitle className="text-base">
            {t.analyticsEmptyState.title}
          </CardTitle>
        </div>
        <CardDescription className="text-xs leading-relaxed">
          {t.analyticsEmptyState.subtitle}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {postedLedgerMetrics.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-muted/30 p-8 text-center">
            <ShieldAlert className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-xs font-medium text-foreground max-w-xl leading-relaxed">
              {t.analyticsEmptyState.strictRuleNotice}
            </p>
          </div>
        ) : (
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={postedLedgerMetrics}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis
                  dataKey={
                    locale === "ar" ? "period_label_ar" : "period_label_en"
                  }
                  fontSize={12}
                />
                <YAxis fontSize={12} />
                <Tooltip />
                <Bar
                  dataKey="revenue_functional"
                  fill="hsl(var(--chart-1))"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="expense_functional"
                  fill="hsl(var(--chart-2))"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
