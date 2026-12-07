import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getCommercialWorkspaceSnapshot } from "@/features/partners/services/commercial-workspace-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { CommercialTreasuryHub } from "@/features/partners/components/commercial-treasury-hub";

export default async function TreasuryPage() {
  const authContext = await getErpAuthSessionContext();
  const snapshot = await getCommercialWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <CommercialTreasuryHub
        authContext={authContext}
        snapshot={snapshot}
        initialSection="treasury"
      />
    </ErpAppShell>
  );
}
