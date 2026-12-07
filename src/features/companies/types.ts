import type {
  BusinessActivityType,
  Company,
  CompanyMembership,
  CompanyRole,
  ErpPermission,
} from "@/types/erp";

export type {
  BusinessActivityType,
  Company,
  CompanyMembership,
  CompanyRole,
  ErpPermission,
};

export interface CompanySwitchContext {
  activeCompany: Company | null;
  activeMembership: CompanyMembership | null;
  availableMemberships: CompanyMembership[];
}
