import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getAccountingWorkspaceSnapshot } from "@/features/general-ledger/services/accounting-engine-service";
import { ErpAppShell } from "@/components/layout/erp-app-shell";
import { AccountingWorkstationHub } from "@/features/general-ledger/components/accounting-workstation-hub";

interface AccountingSearchParams {
  tab?: string;
  entryId?: string;
}

interface AccountingPageProps {
  searchParams?: Promise<AccountingSearchParams>;
}

export default async function AccountingPage({
  searchParams,
}: AccountingPageProps) {
  const [params, authContext] = await Promise.all([
    searchParams ?? Promise.resolve<AccountingSearchParams>({}),
    getErpAuthSessionContext(),
  ]);
  const snapshot = await getAccountingWorkspaceSnapshot(
    authContext.activeCompanyId
  );

  const allowedTabs = new Set([
    "coa",
    "new-journal",
    "register",
    "trial-balance",
    "account-statement",
    "audit",
  ]);
  const initialTab =
    params.tab && allowedTabs.has(params.tab)
      ? params.tab
      : params.entryId
        ? "register"
        : "coa";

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
        initialTab={initialTab}
        initialEntryId={params.entryId}
      />
    </ErpAppShell>
  );
}
