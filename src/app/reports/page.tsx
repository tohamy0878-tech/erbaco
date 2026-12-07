import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getFinancialIntelligenceWorkspaceSnapshot } from "@/features/reports/services/financial-intelligence-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { FinancialIntelligenceHub } from "@/features/reports/components/financial-intelligence-hub";
import { AccountingWorkstationHub } from "@/features/general-ledger/components/accounting-workstation-hub";

export default async function FinancialReportsPage() {
  const authContext = await getErpAuthSessionContext();
  const workspace = await getFinancialIntelligenceWorkspaceSnapshot({
    activeCompanyId: authContext.activeCompanyId,
    memberships: authContext.memberships,
  });

  return (
    <ErpAppShell
      memberships={authContext.memberships}
      activeCompanyId={authContext.activeCompanyId}
      isDatabaseConnected={authContext.areCoreTablesPresent}
      userEmail={authContext.user?.email ?? null}
    >
      <div className="space-y-8">
        <FinancialIntelligenceHub
          authContext={authContext}
          workspace={workspace}
          initialTab="statements"
        />
        <AccountingWorkstationHub
          authContext={authContext}
          snapshot={workspace.accountingSnapshot}
          initialTab="trial-balance"
        />
      </div>
    </ErpAppShell>
  );
}
