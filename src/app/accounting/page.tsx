import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getAccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { AccountingWorkstationHub } from "@/features/general-ledger/components/accounting-workstation-hub";

export default async function AccountingPage() {
  const authContext = await getErpAuthSessionContext();
  const snapshot = await getAccountingWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <AccountingWorkstationHub
        authContext={authContext}
        snapshot={snapshot}
        initialTab="coa"
      />
    </ErpAppShell>
  );
}
