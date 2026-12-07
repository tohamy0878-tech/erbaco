import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getIntangibleAssetsWorkspaceSnapshot } from "@/features/assets/services/assets-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { IntangibleAssetsHub } from "@/features/assets/components/intangible-assets-hub";

export default async function IntangibleAssetsPage() {
  const authContext = await getErpAuthSessionContext();
  const snapshot = await getIntangibleAssetsWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <IntangibleAssetsHub authContext={authContext} snapshot={snapshot} />
    </ErpAppShell>
  );
}
