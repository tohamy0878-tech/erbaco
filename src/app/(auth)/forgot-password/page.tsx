import { inspectEnvironmentStatus } from "@/config/env";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export default function ForgotPasswordPage() {
  const envStatus = inspectEnvironmentStatus();
  return <ForgotPasswordForm isEnvConfigured={envStatus.isPublicEnvValid} />;
}
