import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getCostAccountingWorkspaceSnapshot } from "@/features/cost-centers/services/cost-accounting-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { CostAccountingHub } from "@/features/cost-centers/components/cost-accounting-hub";

export default async function CostAccountingPage() {
  const authContext = await getErpAuthSessionContext();
  const snapshot = await getCostAccountingWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <CostAccountingHub authContext={authContext} snapshot={snapshot} />
    </ErpAppShell>
  );
}
