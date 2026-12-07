"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { tryCreateSupabaseBrowserClient } from "@/lib/supabase/client";
import { useLocale } from "@/lib/i18n/locale-context";
import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LanguageToggle } from "@/components/layout/language-toggle";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
});

export function LoginForm({ isEnvConfigured }: { isEnvConfigured: boolean }) {
  const { t, locale } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();
  const [mode, setMode] = React.useState<"signin" | "signup">("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null
  );

  function getPostLoginTarget(): string {
    if (typeof window === "undefined") return "/";
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next");
    if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
      return nextParam;
    }
    return "/";
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(
        isAr
          ? "يرجى إدخال بريد إلكتروني صحيح وكلمة مرور لا تقل عن 6 أحرف."
          : "Please enter a valid email address and a password of at least 6 characters."
      );
      return;
    }

    const supabase = tryCreateSupabaseBrowserClient();
    if (!supabase) {
      setErrorMessage(t.auth.missingCredentialsWarning);
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
        });

        if (error) {
          setErrorMessage(error.message);
          return;
        }

        if (data.session) {
          router.push(getPostLoginTarget());
          router.refresh();
          return;
        }

        setSuccessMessage(
          isAr
            ? "تم إنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول (أو تأكيد البريد الإلكتروني إذا كان التفعيل مفعلاً)."
            : "Account created successfully! You can now sign in (or confirm your email if verification is enabled)."
        );
        setMode("signin");
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      router.push(getPostLoginTarget());
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication error"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const pillars = [
    {
      icon: Scale,
      title: isAr
        ? "محرك قيد مزدوج بدقة IFRS"
        : "Exact IFRS Double-Entry Engine",
      desc: isAr
        ? "توازن تلقائي على مستوى PostgreSQL مع شجرة حسابات معتمدة من 6 مستويات."
        : "PostgreSQL-enforced balancing triggers and 6-level approved IFRS COA.",
    },
    {
      icon: Building2,
      title: isAr
        ? "إدارة متعددة الشركات والعملات"
        : "Multi-Company & Multi-Currency",
      desc: isAr
        ? "عزل أمني تام لبيانات كل كيان قانوني عبر RLS وصلاحيات RBAC دقيقة."
        : "Strict tenant isolation with granular role permissions per legal entity.",
    },
    {
      icon: Layers,
      title: isAr
        ? "الأصول ومراكز التكلفة والمشاريع"
        : "Assets, Cost Centers & Projects",
      desc: isAr
        ? "إهلاك وإطفاء آلي (IAS 16/38)، توزيع تكاليف، ونقطة التعادل."
        : "Automated depreciation/amortization (IAS 16/38) and project profitability.",
    },
    {
      icon: BarChart3,
      title: isAr
        ? "قوائم مالية وذكاء مالي لحظي"
        : "Real-Time Financial Intelligence",
      desc: isAr
        ? "الميزانية، الدخل، التدفقات النقدية، والتجميع الموحد مع التتبع التفصيلي."
        : "Balance Sheet, Income, Cash Flow, and consolidation with GL drill-down.",
    },
  ];

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 overflow-hidden">
      {/* Executive Dark Showcase Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#070B14] via-slate-950 to-[#111827] p-10 xl:p-14 text-white">
        {/* Ambient architectural glow & dot grid */}
        <div className="pointer-events-none absolute inset-0 erp-hero-grid opacity-55" />
        <div className="pointer-events-none absolute -top-24 -end-20 h-[420px] w-[420px] rounded-full bg-orange-600/20 blur-3xl erp-float-slow" />
        <div className="pointer-events-none absolute -bottom-28 -start-24 h-[380px] w-[380px] rounded-full bg-amber-500/12 blur-3xl erp-float-reverse" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[520px] w-[520px] rounded-full border border-white/[0.04]" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[720px] w-[720px] rounded-full border border-orange-500/[0.06]" />

        {/* Top Official Wordmark Header */}
        <div className="relative z-10 flex items-center justify-between gap-4 erp-fade-up">
          <BrandWordmark pill height={28} width={144} priority />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-bold text-orange-300 backdrop-blur-sm">
            <Sparkles className="h-3 w-3" />
            <span>{isAr ? BRAND.nameAr : BRAND.nameEn}</span>
          </span>
        </div>

        {/* Centerpiece Circular Animated Emblem + Value Pillars */}
        <div className="relative z-10 my-auto space-y-8 py-6">
          <div className="flex flex-col xl:flex-row xl:items-center gap-7">
            {/* Circular Animated Orbital Brand Emblem */}
            <div className="erp-fade-up erp-float-slow shrink-0 self-start xl:self-center">
              <BrandLogoMark size="xl" darkSurface priority />
            </div>

            <div className="space-y-3 max-w-xl erp-fade-up erp-delay-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isAr
                  ? "بيئة مالية محمية بـ PostgreSQL 17 RLS"
                  : "Secured by PostgreSQL 17 Row-Level Security"}
              </span>
              <h1 className="text-3xl xl:text-[34px] font-extrabold leading-tight tracking-tight text-white">
                {isAr
                  ? "منصة الإدارة المالية الذكية لمجموعة برو بريمكيزر جلوبل."
                  : "Executive Financial & Cost OS for Pro Pyramakerz Global."}
              </h1>
              <p className="text-sm text-slate-300/90 leading-relaxed">
                {isAr
                  ? "تحكم كامل في الأستاذ العام، المبيعات والمشتريات، الخزينة، الأصول الثابتة وغير الملموسة، والتقارير الختامية بدقة 100%."
                  : "Complete command over General Ledger, AR/AP, Treasury, Fixed & Intangible Assets, and live statutory statements."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 erp-stagger">
            {pillars.map((p, idx) => {
              const Icon = p.icon;
              return (
                <div
                  key={idx}
                  className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-orange-500/45 hover:bg-white/[0.07] hover:shadow-[0_12px_30px_-10px_rgba(234,88,12,0.25)]"
                >
                  <div className="flex items-center gap-3 mb-1.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500/25 to-amber-500/10 text-orange-400 ring-1 ring-orange-500/30 transition-transform duration-200 group-hover:scale-105">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-xs font-bold text-white">{p.title}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Legal/Spec Strip */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-xs text-slate-400">
          <span>
            {isAr
              ? "دعم ثنائي كامل للغة العربية (RTL) والإنجليزية (LTR)"
              : "Native Bilingual Arabic (RTL) & English (LTR)"}
          </span>
          <span className="font-mono text-[11px] text-orange-300/80">
            PYRAMAKERZ® • IFRS ERP
          </span>
        </div>
      </div>

      {/* Luminous Auth Form Column */}
      <div className="relative lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-b from-slate-50 via-white to-orange-50/35 erp-surface-mesh">
        {/* Top bar */}
        <div className="flex items-center justify-between erp-fade-up">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200/80 bg-orange-50/80 px-3 py-1 text-[11px] font-bold text-orange-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              {isAr ? "بوابة الدخول الآمنة" : "Secure Enterprise Portal"}
            </span>
          </span>
          <LanguageToggle />
        </div>

        {/* Centered Elevated Form Card */}
        <div className="mx-auto w-full max-w-md my-auto py-8 erp-fade-up erp-delay-1">
          <div className="rounded-3xl border border-slate-200/85 bg-white/95 p-6 sm:p-8 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)] backdrop-blur-sm space-y-6">
            {/* Circular Animated Brand Emblem + Wordmark */}
            <div className="flex flex-col items-center text-center space-y-3">
              <BrandLogoMark size="lg" priority />
              <div className="space-y-1">
                <div className="flex justify-center">
                  <BrandWordmark height={24} width={128} priority />
                </div>
                <p className="text-xs font-bold text-orange-600">
                  {isAr ? BRAND.erpLabelAr : BRAND.erpLabelEn}
                </p>
                <h2 className="pt-1 text-xl font-extrabold text-slate-900">
                  {mode === "signin"
                    ? isAr
                      ? "تسجيل الدخول للمنظومة المالية"
                      : "Sign in to your workspace"
                    : isAr
                      ? "إنشاء حساب مؤسسي جديد"
                      : "Create your corporate account"}
                </h2>
                <p className="text-xs text-slate-500">
                  {mode === "signin"
                    ? t.auth.loginSubtitle
                    : isAr
                      ? "أنشئ حسابك ثم ابدأ بإدارة شركتك ودليل الحسابات المعتمد في دقائق."
                      : "Sign up to bootstrap your legal entity and approved Chart of Accounts."}
                </p>
              </div>
            </div>

            {/* Mode Toggle Pills */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100/90 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-all duration-200 ${
                  mode === "signin"
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {isAr ? "تسجيل الدخول" : "Sign In"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setErrorMessage(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition-all duration-200 ${
                  mode === "signup"
                    ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {isAr ? "حساب جديد" : "Create Account"}
              </button>
            </div>

            {!isEnvConfigured && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-xs leading-relaxed">
                  {t.auth.missingCredentialsWarning}
                </AlertDescription>
              </Alert>
            )}

            {successMessage && (
              <Alert variant="success">
                <ShieldCheck className="h-4 w-4" />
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
                <Label
                  htmlFor="email"
                  className="text-xs font-semibold text-slate-700"
                >
                  {t.auth.emailLabel}
                </Label>
                <div className="relative group">
                  <Mail className="h-4 w-4 text-slate-400 group-focus-within:text-orange-600 transition-colors absolute top-3.5 start-3.5" />
                  <Input
                    id="email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.auth.emailPlaceholder}
                    className="ps-10 text-start h-11 rounded-xl border-slate-200/90 focus-visible:ring-orange-500"
                    disabled={!isEnvConfigured || isSubmitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="password"
                    className="text-xs font-semibold text-slate-700"
                  >
                    {t.auth.passwordLabel}
                  </Label>
                  {mode === "signin" && (
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700 hover:underline"
                    >
                      {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                    </Link>
                  )}
                </div>
                <div className="relative group">
                  <Lock className="h-4 w-4 text-slate-400 group-focus-within:text-orange-600 transition-colors absolute top-3.5 start-3.5" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="ps-10 pe-10 text-start h-11 rounded-xl border-slate-200/90 focus-visible:ring-orange-500"
                    disabled={!isEnvConfigured || isSubmitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-3 end-3.5 text-slate-400 hover:text-slate-700 transition-colors"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="erp-btn-sheen w-full h-11 rounded-xl font-bold bg-gradient-to-l from-orange-600 via-orange-600 to-amber-600 text-white shadow-lg shadow-orange-600/25 hover:from-orange-700 hover:to-orange-600"
                disabled={!isEnvConfigured || isSubmitting}
              >
                {isSubmitting
                  ? t.auth.signingInButton
                  : mode === "signup"
                    ? isAr
                      ? "إنشاء الحساب والدخول للمنظومة"
                      : "Create Account & Enter ERP"
                    : t.auth.signInButton}
              </Button>
            </form>
          </div>
        </div>

        {/* Security Footer */}
        <div className="border-t border-slate-200/70 pt-4 text-center text-[11px] text-slate-500">
          {isAr
            ? `${BRAND.nameAr} (${BRAND.shortWordmark}) — جلسات مشفرة عبر Supabase SSR Auth وصلاحيات RBAC.`
            : `${BRAND.nameEn} (${BRAND.shortWordmark}) — Encrypted SSR sessions via Supabase Auth & RBAC.`}
        </div>
      </div>
    </div>
  );
}
