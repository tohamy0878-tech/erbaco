import * as React from "react";
import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getActiveCompanyWorkspaceData } from "@/features/companies/services/company-workspace-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { OrganizationSettingsHub } from "@/features/companies/components/organization-settings-hub";

export default async function SettingsPage() {
  const authContext = await getErpAuthSessionContext();
  const workspaceData = await getActiveCompanyWorkspaceData(
    authContext.activeCompanyId
  );

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <React.Suspense
        fallback={
          <div className="p-8 text-center text-xs text-muted-foreground">
            Loading organization settings...
          </div>
        }
      >
        <OrganizationSettingsHub
          authContext={authContext}
          workspaceData={workspaceData}
        />
      </React.Suspense>
    </ErpAppShell>
  );
}
