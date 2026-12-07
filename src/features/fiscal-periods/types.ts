import type {
  AccountingPeriod,
  AccountingPeriodStatus,
  FiscalYear,
  FiscalYearStatus,
} from "@/types/erp";

export type {
  AccountingPeriod,
  AccountingPeriodStatus,
  FiscalYear,
  FiscalYearStatus,
};

export interface FiscalCalendarWithPeriods extends FiscalYear {
  periods: AccountingPeriod[];
}
