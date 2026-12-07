import { inspectEnvironmentStatus } from "@/config/env";
import { LoginForm } from "@/features/auth/components/login-form";

export default function LoginPage() {
  const envStatus = inspectEnvironmentStatus();
  return <LoginForm isEnvConfigured={envStatus.isPublicEnvValid} />;
}
