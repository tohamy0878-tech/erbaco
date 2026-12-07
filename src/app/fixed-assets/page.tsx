import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getFixedAssetsWorkspaceSnapshot } from "@/features/assets/services/assets-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { FixedAssetsHub } from "@/features/assets/components/fixed-assets-hub";

export default async function FixedAssetsPage() {
  const authContext = await getErpAuthSessionContext();
  const snapshot = await getFixedAssetsWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <FixedAssetsHub authContext={authContext} snapshot={snapshot} />
    </ErpAppShell>
  );
}
