import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { IfmsPrototypeHub } from "@/features/ifms-prototype/components/ifms-prototype-hub";

export default async function IfmsPrototypePage() {
  const authContext = await getErpAuthSessionContext();

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <IfmsPrototypeHub />
    </ErpAppShell>
  );
}
