import type { AccountClass } from "@/types/erp";

export interface TrialBalanceRow {
  account_id: string;
  account_code: string;
  name_en: string;
  name_ar: string;
  account_class: AccountClass;
  opening_debit: string;
  opening_credit: string;
  period_debit: string;
  period_credit: string;
  closing_debit: string;
  closing_credit: string;
}

export interface PeriodFinancialMetricPoint {
  period_code: string;
  period_label_en: string;
  period_label_ar: string;
  revenue_functional: number;
  expense_functional: number;
  net_income_functional: number;
}
