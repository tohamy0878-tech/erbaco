import type { CostCenter } from "@/types/erp";

export type { CostCenter };

export interface CostCenterTreeItem extends CostCenter {
  children: CostCenterTreeItem[];
}
