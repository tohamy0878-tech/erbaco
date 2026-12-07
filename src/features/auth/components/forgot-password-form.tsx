"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mail,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { tryCreateSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLocale } from "@/lib/i18n/locale-context";
import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LanguageToggle } from "@/components/layout/language-toggle";

export function ForgotPasswordForm({
  isEnvConfigured,
}: {
  isEnvConfigured: boolean;
}) {
  const { locale, dir } = useLocale();
  const isAr = locale === "ar";
  const [email, setEmail] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const supabase = tryCreateSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(
        isAr
          ? "بيانات اتصال Supabase غير مهيأة."
          : "Supabase credentials are not configured."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : "http://localhost:3000";
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${origin}/auth/callback?next=/reset-password`,
        }
      );

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage(
        isAr
          ? "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني بنجاح."
          : "Password reset link has been sent to your email address."
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to send reset email"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-gradient-to-b from-slate-50 via-white to-orange-50/35 erp-surface-mesh p-4">
      <div className="w-full max-w-md space-y-4 erp-fade-up">
        <div className="flex items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
          >
            <BackIcon className="h-4 w-4" />
            <span>
              {isAr ? "العودة لتسجيل الدخول" : "Back to Sign In"}
            </span>
          </Link>
          <LanguageToggle />
        </div>

        <Card className="rounded-3xl border-slate-200/85 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)] overflow-hidden">
          <CardHeader className="items-center text-center space-y-3 pb-4">
            <BrandLogoMark size="lg" priority />
            <BrandWordmark height={22} width={120} />
            <div className="space-y-1">
              <CardTitle className="text-xl">
                {isAr ? "إعادة تعيين كلمة المرور" : "Reset Your Password"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "أدخل بريدك الإلكتروني المسجل وسنرسل لك رابطاً آمناً لاستعادة حسابك."
                  : "Enter your registered email and we will send you a secure recovery link."}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {successMessage && (
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  {successMessage}
                </AlertDescription>
              </Alert>
            )}

            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-xs">
                  {errorMessage}
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reset-email" className="text-xs font-semibold">
                  {isAr ? "البريد الإلكتروني" : "Email Address"}
                </Label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute top-3.5 start-3.5" />
                  <Input
                    id="reset-email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accountant@pyramakerz.com"
                    className="ps-10 text-start h-11 rounded-xl"
                    disabled={!isEnvConfigured || isSubmitting}
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="erp-btn-sheen w-full h-11 rounded-xl font-bold bg-gradient-to-l from-orange-600 to-amber-600 text-white shadow-md shadow-orange-600/20 hover:from-orange-700 hover:to-orange-600"
                disabled={!isEnvConfigured || isSubmitting}
              >
                {isSubmitting
                  ? isAr
                    ? "جاري الإرسال..."
                    : "Sending Reset Link..."
                  : isAr
                    ? "إرسال رابط إعادة التعيين"
                    : "Send Password Reset Link"}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="border-t bg-slate-50/80 px-6 py-3 justify-center text-[11px] text-slate-500">
            {isAr
              ? `${BRAND.nameAr} — حماية جلسات Supabase SSR Auth`
              : `${BRAND.nameEn} — Secured via Supabase SSR Auth`}
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
