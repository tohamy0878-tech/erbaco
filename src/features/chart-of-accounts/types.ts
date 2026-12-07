import type {
  AccountClass,
  ChartOfAccountNode,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

export type {
  AccountClass,
  ChartOfAccountNode,
  NormalBalance,
  SubLedgerControlType,
};

export interface ChartOfAccountTreeItem extends ChartOfAccountNode {
  children: ChartOfAccountTreeItem[];
}
