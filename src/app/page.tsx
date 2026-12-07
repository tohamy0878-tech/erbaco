import { redirect } from "next/navigation";
import { inspectEnvironmentStatus } from "@/config/env";
import { getErpAuthSessionContext } from "@/features/auth/services/auth-service";
import { getExecutiveDashboardData } from "@/features/dashboard/services/dashboard-service";
import { ExecutiveDashboard } from "@/features/dashboard/components/executive-dashboard";

export default async function HomePage() {
  const envStatus = inspectEnvironmentStatus();
  const authContext = await getErpAuthSessionContext();

  if (!authContext.isAuthenticated) {
    redirect("/login");
  }

  const dashboardData = await getExecutiveDashboardData(
    authContext.activeCompanyId
  );

  return (
    <ExecutiveDashboard
      envStatus={envStatus}
      authContext={authContext}
      dashboardData={dashboardData}
    />
  );
}
