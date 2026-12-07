"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Calculator,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  History,
  Lock,
  Play,
  Plus,
  Printer,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { formatBilingualAccountOption, getLocalizedName } from "@/lib/utils";
import { hasMembershipPermission } from "@/features/auth/roles";
import type { ErpAuthSessionContext } from "@/features/auth/services/auth-service";
import {
  formatBigIntToDecimal,
  formatDisplayAmount,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import {
  calculateIntangibleMonthlyAmortization,
  evaluateAssetDisposalAndBuildJournalLines,
  evaluateIas36Impairment,
  evaluateIntangibleExpiryStatus,
  generateAssetMonthlySchedule,
  INTANGIBLE_ASSET_CATEGORY_DEFAULTS,
  type IntangibleAcquisitionMode,
  type IntangibleAmortizationMethod,
  type IntangibleAssetCategory,
  type IntangibleAssetStatus,
  type IntangibleUsefulLifeType,
} from "@/lib/accounting/assets-engine";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  createIntangibleAssetAction,
  deleteIntangibleAssetAction,
  disposeIntangibleAssetAction,
  recordIntangibleImpairmentTestAction,
  runIntangibleAssetsAmortizationAction,
} from "@/features/assets/actions";
import type { IntangibleAssetsWorkspaceSnapshot } from "@/features/assets/services/assets-service";
import { AssetsMigrationBanner } from "@/features/assets/components/assets-migration-banner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface IntangibleAssetsHubProps {
  authContext: ErpAuthSessionContext;
  snapshot: IntangibleAssetsWorkspaceSnapshot;
}

const ACQ_MODE_LABELS: Record<
  IntangibleAcquisitionMode,
  { ar: string; en: string }
> = {
  purchased: { ar: "شراء واقتناء خارجي", en: "External Purchase" },
  internally_developed: {
    ar: "تطوير داخلي (مستوفي شروط IAS 38)",
    en: "Internally Developed (IAS 38)",
  },
  business_combination: {
    ar: "تجميع أعمال واستحواذ (IFRS 3)",
    en: "Business Combination (IFRS 3)",
  },
};

const STATUS_META: Record<
  IntangibleAssetStatus,
  {
    ar: string;
    en: string;
    variant: "success" | "secondary" | "warning" | "destructive" | "outline";
  }
> = {
  draft: { ar: "مسودة", en: "Draft", variant: "outline" },
  active: { ar: "نشط", en: "Active", variant: "success" },
  fully_amortized: {
    ar: "مُطفأ بالكامل",
    en: "Fully Amortized",
    variant: "secondary",
  },
  expired: { ar: "منتهي الصلاحية", en: "Expired", variant: "warning" },
  impaired: { ar: "مضمحل بالكامل", en: "Fully Impaired", variant: "destructive" },
  disposed: { ar: "مُستبعد / متنازل عنه", en: "Disposed", variant: "destructive" },
};

export function IntangibleAssetsHub({
  authContext,
  snapshot,
}: IntangibleAssetsHubProps) {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();

  const activeCompany = authContext.activeCompany;
  const activeMembership = authContext.activeMembership;
  const canManageAssets = hasMembershipPermission(
    activeMembership,
    "assets.manage"
  );
  const currency = activeCompany?.base_currency ?? "EGP";

  const [activeTab, setActiveTab] = React.useState("register");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const postableAccounts = React.useMemo(
    () => snapshot.accounts.filter((a) => a.is_postable && a.is_active),
    [snapshot.accounts]
  );
  const openPeriods = React.useMemo(
    () => snapshot.fiscalPeriods.filter((p) => p.status !== "locked"),
    [snapshot.fiscalPeriods]
  );

  const findAccByCode = React.useCallback(
    (codePrefix: string) =>
      postableAccounts.find((a) => a.account_code === codePrefix) ??
      postableAccounts.find((a) => a.account_code.startsWith(codePrefix)) ??
      null,
    [postableAccounts]
  );

  const INTANGIBLE_AMORT_EXP_BY_CATEGORY: Record<IntangibleAssetCategory, string> = {
    software: "550201",
    license: "550202",
    patent: "550203",
    copyright: "550204",
    trademark: "550205",
    franchise: "550206",
    goodwill: "",
    other: "550207",
  };

  const defaultAccumAmortAcc = React.useMemo(
    () =>
      findAccByCode("110208") ??
      findAccByCode("110290") ??
      postableAccounts.find(
        (a) => a.account_class === "asset" && a.normal_balance === "credit"
      ) ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultAmortExpAcc = React.useMemo(
    () =>
      findAccByCode("550201") ??
      findAccByCode("5502") ??
      postableAccounts.find((a) => a.account_class === "expense") ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultImpairmentContraAcc = React.useMemo(
    () =>
      findAccByCode("110209") ??
      findAccByCode("110291") ??
      defaultAccumAmortAcc,
    [findAccByCode, defaultAccumAmortAcc]
  );
  const defaultImpairmentExpAcc = React.useMemo(
    () =>
      findAccByCode("560204") ??
      defaultAmortExpAcc,
    [findAccByCode, defaultAmortExpAcc]
  );
  const defaultFundingAcc = React.useMemo(
    () =>
      findAccByCode("12010201") ??
      findAccByCode("12010101") ??
      findAccByCode("1201") ??
      postableAccounts.find((a) => a.sub_ledger_type === "bank_cash") ??
      postableAccounts[0] ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultGainAcc = React.useMemo(
    () =>
      findAccByCode("460102") ??
      findAccByCode("428901") ??
      postableAccounts.find((a) => a.account_class === "revenue") ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultLossAcc = React.useMemo(
    () =>
      findAccByCode("560102") ??
      findAccByCode("648901") ??
      postableAccounts.find((a) => a.account_class === "expense") ??
      null,
    [findAccByCode, postableAccounts]
  );

  const intangibleCostAccounts = React.useMemo(() => {
    const matching = postableAccounts.filter(
      (a) => a.account_code.startsWith("1102") && a.normal_balance === "debit"
    );
    return matching.length > 0
      ? matching
      : postableAccounts.filter(
        (a) => a.account_class === "asset" && a.normal_balance === "debit"
      );
  }, [postableAccounts]);

  // --- Register Filters ---
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [lifeTypeFilter, setLifeTypeFilter] = React.useState("all");

  // --- Create Form State ---
  const todayIso = openPeriods[0]?.start_date ?? new Date().toISOString().slice(0, 10);
  const [assetCode, setAssetCode] = React.useState(
    `IA-${String(snapshot.assets.length + 1).padStart(4, "0")}`
  );
  const [registrationNumber, setRegistrationNumber] = React.useState("");
  const [category, setCategory] =
    React.useState<IntangibleAssetCategory>("software");
  const [nameAr, setNameAr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [acquisitionMode, setAcquisitionMode] =
    React.useState<IntangibleAcquisitionMode>("purchased");
  const [usefulLifeType, setUsefulLifeType] =
    React.useState<IntangibleUsefulLifeType>("finite");
  const [vendorOrRegistrar, setVendorOrRegistrar] = React.useState("");
  const [branchId, setBranchId] = React.useState(snapshot.branches[0]?.id ?? "");
  const [departmentId, setDepartmentId] = React.useState("");
  const [costCenterId, setCostCenterId] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [acquisitionDate, setAcquisitionDate] = React.useState(todayIso);
  const [availableDate, setAvailableDate] = React.useState(todayIso);
  const [expiryDate, setExpiryDate] = React.useState("");
  const [acquisitionCost, setAcquisitionCost] = React.useState("72000.0000");
  const [residualValue, setResidualValue] = React.useState("0.0000");
  const [usefulLifeMonths, setUsefulLifeMonths] = React.useState(36);
  const [amortMethod, setAmortMethod] =
    React.useState<IntangibleAmortizationMethod>("straight_line");
  const [assetAccountId, setAssetAccountId] = React.useState(
    findAccByCode("110201")?.id ?? intangibleCostAccounts[0]?.id ?? ""
  );
  const [accumAmortAccountId, setAccumAmortAccountId] = React.useState(
    defaultAccumAmortAcc?.id ?? ""
  );
  const [amortExpAccountId, setAmortExpAccountId] = React.useState(
    defaultAmortExpAcc?.id ?? ""
  );
  const [impairmentContraId, setImpairmentContraId] = React.useState(
    defaultImpairmentContraAcc?.id ?? ""
  );
  const [postAcqJournal, setPostAcqJournal] = React.useState(true);
  const [fundingAccountId, setFundingAccountId] = React.useState(
    defaultFundingAcc?.id ?? ""
  );
  const [acqPeriodId, setAcqPeriodId] = React.useState(
    openPeriods[0]?.id ?? ""
  );
  const [notes, setNotes] = React.useState("");

  function handleCategoryChange(nextCat: IntangibleAssetCategory) {
    setCategory(nextCat);
    const meta = INTANGIBLE_ASSET_CATEGORY_DEFAULTS[nextCat];
    setUsefulLifeType(meta.defaultLifeType);
    setUsefulLifeMonths(meta.defaultLifeMonths);
    setAmortMethod(meta.defaultMethod);
    if (nextCat === "goodwill") {
      setAcquisitionMode("business_combination");
    }
    const matched = findAccByCode(meta.code);
    if (matched) setAssetAccountId(matched.id);
    const amortCode = INTANGIBLE_AMORT_EXP_BY_CATEGORY[nextCat];
    if (amortCode) {
      const matchedAmort = findAccByCode(amortCode);
      if (matchedAmort) setAmortExpAccountId(matchedAmort.id);
    }
  }

  function handleLifeTypeChange(nextLife: IntangibleUsefulLifeType) {
    if (category === "goodwill") return; // IAS 38: Goodwill is strictly indefinite
    setUsefulLifeType(nextLife);
    if (nextLife === "indefinite") {
      setAmortMethod("none_indefinite");
      setUsefulLifeMonths(0);
    } else {
      setAmortMethod("straight_line");
      setUsefulLifeMonths(36);
    }
  }

  // --- Amortization Run State ---
  const [amortPeriodId, setAmortPeriodId] = React.useState(
    openPeriods[0]?.id ?? ""
  );
  const [amortPostingDate, setAmortPostingDate] = React.useState(
    openPeriods[0]?.end_date ?? todayIso
  );

  // --- IAS 36 Impairment Test + Schedule + Disposal State ---
  const activeAssets = React.useMemo(
    () => snapshot.assets.filter((a) => a.status !== "disposed"),
    [snapshot.assets]
  );

  const [selectedScheduleAssetId, setSelectedScheduleAssetId] =
    React.useState<string>("simulator");
  const [simCost, setSimCost] = React.useState("72000.0000");
  const [simLifeMonths, setSimLifeMonths] = React.useState(36);

  const [impAssetId, setImpAssetId] = React.useState(activeAssets[0]?.id ?? "");
  const [impPeriodId, setImpPeriodId] = React.useState(openPeriods[0]?.id ?? "");
  const [impTestDate, setImpTestDate] = React.useState(
    openPeriods[0]?.end_date ?? todayIso
  );
  const [impRecoverable, setImpRecoverable] = React.useState("0.0000");
  const [impExpAccId, setImpExpAccId] = React.useState(
    defaultImpairmentExpAcc?.id ?? ""
  );
  const [impContraAccId, setImpContraAccId] = React.useState(
    defaultImpairmentContraAcc?.id ?? ""
  );
  const [impNotes, setImpNotes] = React.useState("");

  const [dispAssetId, setDispAssetId] = React.useState(activeAssets[0]?.id ?? "");
  const [dispPeriodId, setDispPeriodId] = React.useState(openPeriods[0]?.id ?? "");
  const [dispDate, setDispDate] = React.useState(
    openPeriods[0]?.end_date ?? todayIso
  );
  const [dispProceeds, setDispProceeds] = React.useState("0.0000");
  const [dispProceedsAccId, setDispProceedsAccId] = React.useState(
    defaultFundingAcc?.id ?? ""
  );
  const [dispGainAccId, setDispGainAccId] = React.useState(
    defaultGainAcc?.id ?? ""
  );
  const [dispLossAccId, setDispLossAccId] = React.useState(
    defaultLossAcc?.id ?? ""
  );
  const [dispNotes, setDispNotes] = React.useState("");

  function showResult(res: {
    success: boolean;
    message_ar: string;
    message_en: string;
  }) {
    setFeedback({
      type: res.success ? "success" : "error",
      message: isAr ? res.message_ar : res.message_en,
    });
    if (res.success) {
      router.refresh();
    }
  }

  // Expiry & Indefinite KPI counts
  const expiringOrExpiredCount = React.useMemo(
    () =>
      activeAssets.filter((a) => {
        const exp = evaluateIntangibleExpiryStatus(
          a.expiry_or_renewal_date,
          a.useful_life_type
        );
        return exp.state === "expired" || exp.state === "expiring_soon";
      }).length,
    [activeAssets]
  );

  const indefiniteCount = React.useMemo(
    () => activeAssets.filter((a) => a.useful_life_type === "indefinite").length,
    [activeAssets]
  );

  // Create form live preview
  const formMonthlyPreview = React.useMemo(() => {
    try {
      const calc = calculateIntangibleMonthlyAmortization({
        category,
        usefulLifeType: category === "goodwill" ? "indefinite" : usefulLifeType,
        amortizationMethod:
          category === "goodwill" || usefulLifeType === "indefinite"
            ? "none_indefinite"
            : amortMethod,
        acquisitionCost: acquisitionCost || "0",
        residualValue: residualValue || "0",
        accumulatedAmortization: "0.0000",
        accumulatedImpairment: "0.0000",
        usefulLifeMonths,
      });
      return calc.chargeAmount;
    } catch {
      return "0.0000";
    }
  }, [
    category,
    usefulLifeType,
    amortMethod,
    acquisitionCost,
    residualValue,
    usefulLifeMonths,
  ]);

  const filteredAssets = React.useMemo(
    () =>
      snapshot.assets.filter((a) => {
        if (categoryFilter !== "all" && a.category !== categoryFilter) {
          return false;
        }
        if (lifeTypeFilter !== "all" && a.useful_life_type !== lifeTypeFilter) {
          return false;
        }
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          a.asset_code.toLowerCase().includes(q) ||
          a.name_ar.toLowerCase().includes(q) ||
          a.name_en.toLowerCase().includes(q) ||
          (a.registration_number ?? "").toLowerCase().includes(q) ||
          (a.vendor_or_registrar ?? "").toLowerCase().includes(q)
        );
      }),
    [snapshot.assets, categoryFilter, lifeTypeFilter, search]
  );

  // Monthly amortization preview
  const amortPreviewRows = React.useMemo(() => {
    const doneInPeriod = new Set(
      snapshot.events
        .filter(
          (e) =>
            e.event_type === "amortization" &&
            e.fiscal_period_id === amortPeriodId
        )
        .map((e) => e.intangible_asset_id)
    );
    const countMap = new Map<string, number>();
    for (const ev of snapshot.events) {
      if (ev.event_type === "amortization") {
        countMap.set(
          ev.intangible_asset_id,
          (countMap.get(ev.intangible_asset_id) ?? 0) + 1
        );
      }
    }

    return snapshot.assets
      .filter((a) => a.status === "active")
      .map((a) => {
        const alreadyDone = doneInPeriod.has(a.id);
        const isIndefinite =
          a.category === "goodwill" ||
          a.useful_life_type === "indefinite" ||
          a.amortization_method === "none_indefinite";
        const notStarted = a.available_for_use_date > amortPostingDate;
        let charge = "0.0000";
        let newNbv = a.net_book_value;

        if (!alreadyDone && !isIndefinite && !notStarted) {
          try {
            const calc = calculateIntangibleMonthlyAmortization({
              category: a.category,
              usefulLifeType: a.useful_life_type,
              amortizationMethod: a.amortization_method,
              acquisitionCost: a.acquisition_cost,
              residualValue: a.residual_value,
              accumulatedAmortization: a.accumulated_amortization,
              accumulatedImpairment: a.accumulated_impairment,
              usefulLifeMonths: a.useful_life_months,
              monthsAlreadyAmortized: countMap.get(a.id) ?? 0,
            });
            charge = calc.chargeAmount;
            newNbv = calc.newNetBookValue;
          } catch {
            charge = "0.0000";
          }
        }

        return {
          asset: a,
          alreadyDone,
          isIndefinite,
          notStarted,
          charge,
          newNbv,
        };
      });
  }, [snapshot.assets, snapshot.events, amortPeriodId, amortPostingDate]);

  const totalBatchAmort = React.useMemo(() => {
    let sum = 0n;
    for (const r of amortPreviewRows) {
      sum += parseDecimalToBigInt(r.charge, MONEY_DECIMALS);
    }
    return formatBigIntToDecimal(sum, MONEY_DECIMALS);
  }, [amortPreviewRows]);

  const scheduleRows = React.useMemo(() => {
    try {
      if (selectedScheduleAssetId === "simulator") {
        return generateAssetMonthlySchedule({
          startDateIso: todayIso,
          acquisitionCost: simCost,
          salvageValue: "0.0000",
          usefulLifeMonths: simLifeMonths,
          method: "straight_line",
          maxRows: 120,
        });
      }
      const target = snapshot.assets.find(
        (a) => a.id === selectedScheduleAssetId
      );
      if (!target || target.useful_life_type === "indefinite") return [];
      return generateAssetMonthlySchedule({
        startDateIso: target.available_for_use_date,
        acquisitionCost: target.acquisition_cost,
        salvageValue: target.residual_value,
        usefulLifeMonths: target.useful_life_months,
        method: "straight_line",
        maxRows: 120,
      });
    } catch {
      return [];
    }
  }, [
    selectedScheduleAssetId,
    snapshot.assets,
    todayIso,
    simCost,
    simLifeMonths,
  ]);

  const selectedImpAsset = activeAssets.find((a) => a.id === impAssetId) ?? null;
  const impPreview = React.useMemo(() => {
    if (!selectedImpAsset) return null;
    try {
      return evaluateIas36Impairment({
        acquisitionCost: selectedImpAsset.acquisition_cost,
        accumulatedCharge: selectedImpAsset.accumulated_amortization,
        accumulatedImpairment: selectedImpAsset.accumulated_impairment,
        recoverableAmount: impRecoverable || "0",
      });
    } catch {
      return null;
    }
  }, [selectedImpAsset, impRecoverable]);

  const selectedDispAsset =
    activeAssets.find((a) => a.id === dispAssetId) ?? null;
  const dispPreview = React.useMemo(() => {
    if (!selectedDispAsset) return null;
    try {
      return evaluateAssetDisposalAndBuildJournalLines({
        assetCode: selectedDispAsset.asset_code,
        assetName: selectedDispAsset.name_ar,
        originalCost: selectedDispAsset.acquisition_cost,
        accumulatedCharge: selectedDispAsset.accumulated_amortization,
        accumulatedImpairment: selectedDispAsset.accumulated_impairment,
        proceeds: dispProceeds || "0",
        assetAccountId: selectedDispAsset.asset_account_id,
        accumulatedChargeAccountId:
          selectedDispAsset.accumulated_amort_account_id ?? "preview",
        accumulatedImpairmentAccountId:
          selectedDispAsset.impairment_account_id ?? "preview",
        proceedsAccountId: dispProceedsAccId || "preview",
        gainAccountId: dispGainAccId || "preview",
        lossAccountId: dispLossAccId || "preview",
        isIntangible: true,
      });
    } catch {
      return null;
    }
  }, [
    selectedDispAsset,
    dispProceeds,
    dispProceedsAccId,
    dispGainAccId,
    dispLossAccId,
  ]);

  const assetById = React.useMemo(
    () => new Map(snapshot.assets.map((a) => [a.id, a])),
    [snapshot.assets]
  );

  // --- HANDLERS ---
  async function handleCreateIntangible(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createIntangibleAssetAction({
        company_id: activeCompany.id,
        asset_code: assetCode,
        registration_number: registrationNumber || null,
        category,
        name_ar: nameAr,
        name_en: nameEn,
        acquisition_mode: acquisitionMode,
        useful_life_type: category === "goodwill" ? "indefinite" : usefulLifeType,
        branch_id: branchId || null,
        department_id: departmentId || null,
        cost_center_id: costCenterId || null,
        project_id: projectId || null,
        vendor_or_registrar: vendorOrRegistrar || null,
        acquisition_date: acquisitionDate,
        available_for_use_date: availableDate,
        expiry_or_renewal_date: expiryDate || null,
        acquisition_cost: acquisitionCost,
        residual_value: residualValue,
        useful_life_months: usefulLifeMonths,
        amortization_method:
          category === "goodwill" || usefulLifeType === "indefinite"
            ? "none_indefinite"
            : amortMethod,
        asset_account_id: assetAccountId,
        accumulated_amort_account_id: accumAmortAccountId || null,
        amort_expense_account_id: amortExpAccountId || null,
        impairment_account_id: impairmentContraId || null,
        post_acquisition_journal: postAcqJournal,
        funding_account_id: fundingAccountId || null,
        fiscal_period_id: acqPeriodId || null,
        notes: notes || null,
      });
      showResult(res);
      if (res.success) {
        setAssetCode(`IA-${String(snapshot.assets.length + 2).padStart(4, "0")}`);
        setNameAr("");
        setNameEn("");
        setRegistrationNumber("");
        setNotes("");
        setActiveTab("register");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRunAmortization() {
    if (!activeCompany || !amortPeriodId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await runIntangibleAssetsAmortizationAction({
        company_id: activeCompany.id,
        fiscal_period_id: amortPeriodId,
        posting_date: amortPostingDate,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRecordImpairmentTest(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany || !impAssetId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await recordIntangibleImpairmentTestAction({
        company_id: activeCompany.id,
        asset_id: impAssetId,
        fiscal_period_id: impPeriodId || null,
        test_date: impTestDate,
        recoverable_amount: impRecoverable,
        impairment_expense_account_id: impExpAccId || null,
        accumulated_impairment_account_id: impContraAccId || null,
        notes: impNotes || null,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDisposeIntangible(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany || !dispAssetId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await disposeIntangibleAssetAction({
        company_id: activeCompany.id,
        asset_id: dispAssetId,
        fiscal_period_id: dispPeriodId,
        disposal_date: dispDate,
        disposal_proceeds: dispProceeds,
        proceeds_account_id: dispProceedsAccId || null,
        gain_account_id: dispGainAccId || null,
        loss_account_id: dispLossAccId || null,
        notes: dispNotes || null,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  // --- EXPORT EXCEL & PDF ---
  function handleExportExcel() {
    if (!activeCompany) return;
    exportMultiSheetExcelXlsx({
      filename: `Intangible_Assets_IAS38_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "سجل الأصول غير الملموسة" : "Intangible Assets",
          title: `${getLocalizedName(activeCompany, locale)} — ${isAr ? "سجل الأصول غير الملموسة (IAS 38)" : "Intangible Assets Register (IAS 38)"}`,
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", width: 14 },
            { key: "name_ar", header: isAr ? "الاسم بالعربية" : "Name (AR)", width: 28 },
            { key: "name_en", header: isAr ? "الاسم بالإنجليزية" : "Name (EN)", width: 28 },
            { key: "category", header: isAr ? "الفئة" : "Category", width: 20 },
            { key: "life_type", header: isAr ? "نوع العمر" : "Useful Life", width: 16 },
            { key: "expiry", header: isAr ? "تاريخ الانتهاء" : "Expiry Date", width: 14 },
            { key: "cost", header: isAr ? "التكلفة" : "Cost", width: 16 },
            { key: "acc_amort", header: isAr ? "مجمع الإطفاء" : "Accum. Amort.", width: 16 },
            { key: "acc_imp", header: isAr ? "مجمع الاضمحلال" : "Impairment", width: 16 },
            { key: "nbv", header: isAr ? "صافي الدفترية" : "Carrying Amount", width: 16 },
            { key: "ias36", header: isAr ? "آخر فحص IAS 36" : "Last IAS 36 Test", width: 16 },
          ],
          rows: filteredAssets.map((a) => ({
            code: a.asset_code,
            name_ar: a.name_ar,
            name_en: a.name_en,
            category: isAr
              ? INTANGIBLE_ASSET_CATEGORY_DEFAULTS[a.category].label_ar
              : INTANGIBLE_ASSET_CATEGORY_DEFAULTS[a.category].label_en,
            life_type:
              a.useful_life_type === "indefinite"
                ? isAr
                  ? "غير محدد (IAS 36)"
                  : "Indefinite (IAS 36)"
                : `${a.useful_life_months}m`,
            expiry: a.expiry_or_renewal_date ?? "",
            cost: a.acquisition_cost,
            acc_amort: a.accumulated_amortization,
            acc_imp: a.accumulated_impairment,
            nbv: a.net_book_value,
            ias36: a.last_impairment_test_date ?? "",
          })),
        },
        {
          sheetName: isAr ? "مطابقة الأستاذ العام" : "GL Reconciliation",
          columns: [
            { key: "code", header: isAr ? "كود الحساب" : "GL Code", width: 14 },
            { key: "name", header: isAr ? "الحساب" : "Account", width: 34 },
            { key: "type", header: isAr ? "النوع" : "Type", width: 14 },
            { key: "balance", header: isAr ? "الرصيد" : "Balance", width: 18 },
          ],
          rows: snapshot.glAccountBalances.map((r) => ({
            code: r.account_code,
            name: isAr ? r.name_ar : r.name_en,
            type: r.is_contra ? "Contra Asset" : "Intangible Asset",
            balance: r.net_balance,
          })),
        },
      ],
    });
  }

  function handleExportPdf() {
    if (!activeCompany) return;
    exportBrandedPdfDocument({
      title: isAr
        ? "تقرير سجل الأصول غير الملموسة والإطفاء (IAS 38)"
        : "Intangible Assets & Amortization Register (IAS 38)",
      subtitle: isAr
        ? `عدد الأصول: ${filteredAssets.length} | صافي القيمة الدفترية: ${formatDisplayAmount(snapshot.reconciliation.subLedgerNetBookValue, 2)} ${currency}`
        : `Total Assets: ${filteredAssets.length} | Carrying Amount: ${formatDisplayAmount(snapshot.reconciliation.subLedgerNetBookValue, 2)} ${currency}`,
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency,
      locale,
      tables: [
        {
          sectionTitle: isAr ? "كشف الأصول غير الملموسة" : "Intangible Assets Schedule",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "الأصل" : "Intangible Asset" },
            { key: "life", header: isAr ? "العمر" : "Life" },
            { key: "cost", header: isAr ? "التكلفة" : "Cost", align: "end", mono: true },
            { key: "amort", header: isAr ? "مجمع الإطفاء" : "Acc. Amort.", align: "end", mono: true },
            { key: "imp", header: isAr ? "الاضمحلال" : "Impairment", align: "end", mono: true },
            { key: "nbv", header: isAr ? "صافي الدفترية" : "Carrying", align: "end", mono: true },
          ],
          rows: filteredAssets.map((a) => ({
            code: a.asset_code,
            name: isAr ? a.name_ar : a.name_en,
            life:
              a.useful_life_type === "indefinite"
                ? isAr
                  ? "غير محدد"
                  : "Indefinite"
                : `${a.useful_life_months}m`,
            cost: formatDisplayAmount(a.acquisition_cost, 2),
            amort: formatDisplayAmount(a.accumulated_amortization, 2),
            imp: formatDisplayAmount(a.accumulated_impairment, 2),
            nbv: formatDisplayAmount(a.net_book_value, 2),
          })),
          footerRow: {
            code: "",
            name: isAr ? "إجمالي الأصول النشطة" : "Active Sub-Ledger Totals",
            life: "",
            cost: formatDisplayAmount(snapshot.reconciliation.subLedgerGrossCost, 2),
            amort: formatDisplayAmount(snapshot.reconciliation.subLedgerAccumulatedCharge, 2),
            imp: formatDisplayAmount(snapshot.reconciliation.subLedgerAccumulatedImpairment, 2),
            nbv: formatDisplayAmount(snapshot.reconciliation.subLedgerNetBookValue, 2),
          },
        },
      ],
    });
  }

  if (!activeCompany) {
    return (
      <Card className="border-primary/30">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-5 w-5" />
            <CardTitle className="text-lg">
              {isAr
                ? "يرجى اختيار أو تأسيس شركة أولاً لتشغيل موديول الأصول غير الملموسة"
                : "Select or Create a Company First to Access Intangible Assets"}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/settings?tab=companies">
              {isAr ? "الانتقال لإعداد الشركات" : "Go to Company Setup"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const rec = snapshot.reconciliation;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-indigo-600 text-white font-mono">
              IAS 38 & IAS 36 • Intangibles (1102)
            </Badge>
            <Badge variant="secondary" className="font-mono">
              {activeCompany.code} • {currency}
            </Badge>
            <Badge variant={rec.isReconciled ? "success" : "warning"}>
              {rec.isReconciled
                ? isAr
                  ? "متطابق 100% مع الأستاذ العام (1102)"
                  : "100% Reconciled to GL (1102)"
                : isAr
                  ? `فرق مطابقة مع الأستاذ: ${formatDisplayAmount(rec.nbvVariance, 2)}`
                  : `GL Variance: ${formatDisplayAmount(rec.nbvVariance, 2)}`}
            </Badge>
            {expiringOrExpiredCount > 0 && (
              <Badge variant="destructive" className="gap-1">
                <Clock className="h-3 w-3" />
                {isAr
                  ? `${expiringOrExpiredCount} ترخيص قارب/انتهت صلاحيته`
                  : `${expiringOrExpiredCount} Expiring/Expired License(s)`}
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <span>
              {isAr
                ? `إدارة الأصول غير الملموسة والإطفاء — ${getLocalizedName(activeCompany, locale)}`
                : `Intangible Assets & Amortization (IAS 38) — ${getLocalizedName(activeCompany, locale)}`}
            </span>
          </h1>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "إدارة البرامج والتراخيص وبراءات الاختراع والعلامات التجارية والامتياز والشهرة، إطفاء شهري آلي للأصول محددة العمر، وحماية صارمة للشهرة والأصول غير محددة العمر باختبار اضمحلال IAS 36."
              : "Manage software, licenses, patents, copyrights, trademarks, franchises, and goodwill with automated IAS 38 amortization and mandatory IAS 36 impairment testing."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportExcel}
            className="gap-1.5 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>{isAr ? "تصدير Excel" : "Excel"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleExportPdf}
            className="gap-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5 text-slate-700" />
            <span>{isAr ? "تصدير PDF" : "PDF"}</span>
          </Button>
          {canManageAssets && (
            <Button
              type="button"
              size="sm"
              onClick={() => setActiveTab("add-intangible")}
              className="gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? "إضافة أصل غير ملموس" : "Register Intangible"}</span>
            </Button>
          )}
        </div>
      </div>

      {!snapshot.tablesReady && (
        <AssetsMigrationBanner migrationSql={snapshot.migrationSql} />
      )}

      {feedback && (
        <Alert variant={feedback.type === "success" ? "success" : "destructive"}>
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <AlertTitle className="text-xs font-semibold">
            {feedback.type === "success"
              ? isAr
                ? "تمت العملية بنجاح"
                : "Operation Completed"
              : isAr
                ? "تنبيه معيار IAS 38 / IAS 36"
                : "IAS 38 / IAS 36 Alert"}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {feedback.message}
          </AlertDescription>
        </Alert>
      )}

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">
              {isAr ? "إجمالي تكلفة الأصول غير الملموسة (1102*)" : "Gross Intangible Cost (1102*)"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-foreground">
              {formatDisplayAmount(
                snapshot.tablesReady ? rec.subLedgerGrossCost : rec.glGrossCost,
                2
              )}{" "}
              <span className="text-xs font-semibold text-muted-foreground">
                {currency}
              </span>
            </p>
            <p className="text-[11px] text-muted-foreground font-mono">
              GL (1102*): {formatDisplayAmount(rec.glGrossCost, 2)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">
              {isAr ? "مجمع الإطفاء المتراكم (110290)" : "Accumulated Amortization (110290)"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-indigo-700">
              ({formatDisplayAmount(
                snapshot.tablesReady
                  ? rec.subLedgerAccumulatedCharge
                  : rec.glAccumulatedCharge,
                2
              )}){" "}
              <span className="text-xs font-semibold text-muted-foreground">
                {currency}
              </span>
            </p>
            <p className="text-[11px] text-muted-foreground font-mono">
              GL: ({formatDisplayAmount(rec.glAccumulatedCharge, 2)})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">
              {isAr ? "مجمع الاضمحلال IAS 36 (110291)" : "Accumulated Impairment (110291)"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-rose-700">
              ({formatDisplayAmount(
                snapshot.tablesReady
                  ? rec.subLedgerAccumulatedImpairment
                  : rec.glAccumulatedImpairment,
                2
              )}){" "}
              <span className="text-xs font-semibold text-muted-foreground">
                {currency}
              </span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              {isAr
                ? `${indefiniteCount} أصل بعمر غير محدد (شهرة/علامات)`
                : `${indefiniteCount} Indefinite / Goodwill asset(s)`}
            </p>
          </CardContent>
        </Card>

        <Card className="border-indigo-200/80 bg-indigo-50/30">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-indigo-950">
              {isAr ? "صافي القيمة الدفترية (Carrying Amount)" : "Net Carrying Amount"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-indigo-700">
              {formatDisplayAmount(
                snapshot.tablesReady ? rec.subLedgerNetBookValue : rec.glNetBookValue,
                2
              )}{" "}
              <span className="text-xs font-semibold text-indigo-700/70">
                {currency}
              </span>
            </p>
            <p className="text-[11px] text-indigo-900/80">
              {isAr
                ? `${activeAssets.length} أصل نشط • ${expiringOrExpiredCount} تنبيه تجديد`
                : `${activeAssets.length} active • ${expiringOrExpiredCount} renewal alert(s)`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Workspace Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="register" className="gap-1.5 text-xs">
            <Award className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? `سجل الأصول غير الملموسة (${snapshot.assets.length})`
                : `Intangibles Register (${snapshot.assets.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="add-intangible" className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>{isAr ? "الاعتراف بأصل جديد (IAS 38)" : "Recognize Intangible"}</span>
          </TabsTrigger>
          <TabsTrigger value="amortization" className="gap-1.5 text-xs">
            <Play className="h-3.5 w-3.5" />
            <span>{isAr ? "تشغيل الإطفاء الشهري" : "Monthly Amortization Run"}</span>
          </TabsTrigger>
          <TabsTrigger value="ias36-schedule" className="gap-1.5 text-xs">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? "اختبار الاضمحلال IAS 36 والجدول والاستبعاد"
                : "IAS 36 Testing, Schedule & Disposal"}
            </span>
          </TabsTrigger>
          <TabsTrigger value="reconciliation" className="gap-1.5 text-xs">
            <Scale className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? `مطابقة الأستاذ العام والحركات (${snapshot.events.length})`
                : `GL Reconciliation & Ledger (${snapshot.events.length})`}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* ===================================================================
            TAB 1: INTANGIBLES REGISTER
        =================================================================== */}
        <TabsContent value="register">
          <Card>
            <CardHeader className="pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {isAr
                      ? `سجل الأصول غير الملموسة والتراخيص والشهرة (${filteredAssets.length})`
                      : `Intangible Assets, Licenses & Goodwill Register (${filteredAssets.length})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "يميز النظام تلقائياً بين الأصول محددة العمر (قابلة للإطفاء) والأصول غير محددة العمر والشهرة (خاضعة لاختبار اضمحلال سنوي IAS 36)."
                      : "Distinguishes finite-life amortizable intangibles from indefinite-life assets & Goodwill subject to annual IAS 36 testing."}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {isAr ? "كل الفئات (1102)" : "All Categories"}
                    </option>
                    {(
                      Object.keys(
                        INTANGIBLE_ASSET_CATEGORY_DEFAULTS
                      ) as IntangibleAssetCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].code} —{" "}
                        {isAr
                          ? INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].label_ar
                          : INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].label_en}
                      </option>
                    ))}
                  </select>
                  <select
                    value={lifeTypeFilter}
                    onChange={(e) => setLifeTypeFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">{isAr ? "كل الأعمار" : "All Life Types"}</option>
                    <option value="finite">{isAr ? "محدد العمر (يُطفأ)" : "Finite (Amortizable)"}</option>
                    <option value="indefinite">{isAr ? "غير محدد / شهرة (IAS 36)" : "Indefinite / Goodwill"}</option>
                  </select>
                  <div className="relative w-52">
                    <Search className="h-4 w-4 text-muted-foreground absolute top-2.5 start-3" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={isAr ? "بحث بالكود أو رقم الترخيص..." : "Search code or license..."}
                      className="ps-9 text-xs"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredAssets.length === 0 ? (
                <div className="rounded-xl border border-dashed p-10 text-center space-y-3">
                  <Sparkles className="h-9 w-9 mx-auto text-indigo-300" />
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    {snapshot.tablesReady
                      ? isAr
                        ? "لا توجد أصول غير ملموسة مسجلة بعد. ابدأ بإضافة البرمجيات أو التراخيص أو العلامات التجارية أو الشهرة لربطها مباشرة بحسابات 1102."
                        : "No intangible assets registered yet. Recognize software, licenses, patents, trademarks, or goodwill linked to GL 1102."
                      : isAr
                        ? "فعّل ملف الترحيل (Migration 0006) أعلاه لحفظ الأصول غير الملموسة، أو استخدم محاكي جدول الإطفاء ومطابقة الأستاذ العام (1102*) مباشرة الآن."
                        : "Run Migration 0006 above to store intangible assets, or use the Amortization Simulator and Live GL (1102*) reconciliation right now."}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {canManageAssets && snapshot.tablesReady && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setActiveTab("add-intangible")}
                      >
                        <Plus className="h-4 w-4" />
                        <span>{isAr ? "إضافة أصل غير ملموس" : "Register Intangible"}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveTab("ias36-schedule")}
                    >
                      <Calculator className="h-4 w-4" />
                      <span>{isAr ? "فتح حاسبة وجدول الإطفاء" : "Open Amortization Simulator"}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-muted/60 border-b text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-3 text-start">{isAr ? "الكود" : "Code"}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? "الأصل والفئة والتسجيل" : "Intangible & Category"}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? "العمر والانتهاء / IAS 36" : "Life & Renewal"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "التكلفة" : "Cost"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "مجمع الإطفاء" : "Acc. Amort."}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "صافي الدفترية" : "Carrying"}</th>
                        <th className="py-2.5 px-3 text-center">{isAr ? "الحالة" : "Status"}</th>
                        <th className="py-2.5 px-3 text-end">{isAr ? "إجراءات" : "Actions"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredAssets.map((a) => {
                        const catMeta = INTANGIBLE_ASSET_CATEGORY_DEFAULTS[a.category];
                        const st = STATUS_META[a.status] ?? STATUS_META.active;
                        const expiry = evaluateIntangibleExpiryStatus(
                          a.expiry_or_renewal_date,
                          a.useful_life_type
                        );

                        return (
                          <tr key={a.id} className="hover:bg-muted/20">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-indigo-700">
                                {a.asset_code}
                              </div>
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {a.acquisition_date}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-foreground">
                                {isAr ? a.name_ar : a.name_en}
                              </div>
                              <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2">
                                <span>{catMeta.code} • {isAr ? catMeta.label_ar : catMeta.label_en}</span>
                                {a.registration_number && (
                                  <span className="font-mono">• #{a.registration_number}</span>
                                )}
                                <span>
                                  • {isAr ? ACQ_MODE_LABELS[a.acquisition_mode].ar : ACQ_MODE_LABELS[a.acquisition_mode].en}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap space-y-1">
                              {a.useful_life_type === "indefinite" ? (
                                <Badge variant="warning" className="text-[10px]">
                                  {isAr ? "عمر غير محدد — اختبار IAS 36" : "Indefinite — IAS 36"}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px]">
                                  {isAr
                                    ? `محدد (${a.useful_life_months} شهراً)`
                                    : `Finite (${a.useful_life_months} mo)`}
                                </Badge>
                              )}
                              <div className="text-[10px]">
                                {expiry.state === "expired" && (
                                  <span className="text-rose-700 font-bold">
                                    {isAr ? `منتهي منذ ${Math.abs(expiry.daysRemaining ?? 0)} يوم` : "Expired"}
                                  </span>
                                )}
                                {expiry.state === "expiring_soon" && (
                                  <span className="text-amber-700 font-bold">
                                    {isAr ? `ينتهي خلال ${expiry.daysRemaining} يوم` : `Expires in ${expiry.daysRemaining}d`}
                                  </span>
                                )}
                                {a.last_impairment_test_date && (
                                  <span className="text-muted-foreground block">
                                    IAS 36: {a.last_impairment_test_date}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                              {formatDisplayAmount(a.acquisition_cost, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums text-indigo-700">
                              {formatDisplayAmount(a.accumulated_amortization, 2)}
                              {parseDecimalToBigInt(a.accumulated_impairment, MONEY_DECIMALS) > 0n && (
                                <div className="text-[10px] text-rose-600">
                                  {isAr ? "اضمحلال:" : "Imp:"}{" "}
                                  {formatDisplayAmount(a.accumulated_impairment, 2)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums font-bold text-indigo-700">
                              {formatDisplayAmount(a.net_book_value, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <Badge variant={st.variant} className="text-[10px]">
                                {isAr ? st.ar : st.en}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-end whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2"
                                  title={isAr ? "اختبار اضمحلال وجدول إطفاء" : "IAS 36 & Schedule"}
                                  onClick={() => {
                                    setSelectedScheduleAssetId(a.id);
                                    setImpAssetId(a.id);
                                    setDispAssetId(a.id);
                                    setActiveTab("ias36-schedule");
                                  }}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                                </Button>
                                {canManageAssets && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={isSubmitting}
                                    className="h-7 px-2 text-slate-400 hover:text-destructive"
                                    onClick={async () => {
                                      if (
                                        !window.confirm(
                                          isAr
                                            ? `حذف الأصل غير الملموس (${a.asset_code})؟`
                                            : `Delete intangible asset (${a.asset_code})?`
                                        )
                                      )
                                        return;
                                      setIsSubmitting(true);
                                      try {
                                        const res = await deleteIntangibleAssetAction(
                                          activeCompany.id,
                                          a.id
                                        );
                                        showResult(res);
                                      } finally {
                                        setIsSubmitting(false);
                                      }
                                    }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 2: RECOGNIZE NEW INTANGIBLE ASSET (IAS 38)
        =================================================================== */}
        <TabsContent value="add-intangible">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "تسجيل والاعتراف بأصل غير ملموس جديد (IAS 38)"
                  : "Recognize & Capitalize Intangible Asset (IAS 38)"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "تُربط كل فئة آلياً بحسابها القياسي (110201–110289)، ومجمع الإطفاء (110290)، ومصروف الإطفاء (630102). عند اختيار «الشهرة 110207» يُمنع الإطفاء تلقائياً طبقاً لمعيار IFRS 3 / IAS 38."
                  : "Auto-maps categories to Unified IFRS COA (110201–110289), Accum. Amortization (110290), and Expense (630102). Goodwill automatically enforces indefinite life & zero amortization."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateIntangible} className="space-y-5">
                {category === "goodwill" && (
                  <Alert variant="warning">
                    <ShieldAlert className="h-4 w-4" />
                    <AlertTitle className="text-xs font-bold">
                      {isAr
                        ? "قاعدة معيار IAS 38 / IFRS 3 للشهرة (Goodwill)"
                        : "IAS 38 / IFRS 3 Goodwill Guardrail Active"}
                    </AlertTitle>
                    <AlertDescription className="text-xs">
                      {isAr
                        ? "الشهرة الناتجة عن تجميع الأعمال لا يتم إطفاؤها دورياً نهائياً؛ بل يُحتفظ بها بعمر إنتاجي غير محدد وتخضع إلزامياً لاختبار اضمحلال سنوي (IAS 36)."
                        : "Goodwill is strictly prohibited from amortization under IFRS and must be tested at least annually for impairment under IAS 36."}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "كود الأصل" : "Asset Code"}</Label>
                    <Input
                      required
                      dir="ltr"
                      value={assetCode}
                      onChange={(e) => setAssetCode(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "فئة الأصل غير الملموس" : "Category"}</Label>
                    <select
                      value={category}
                      onChange={(e) =>
                        handleCategoryChange(e.target.value as IntangibleAssetCategory)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      {(
                        Object.keys(
                          INTANGIBLE_ASSET_CATEGORY_DEFAULTS
                        ) as IntangibleAssetCategory[]
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].code} —{" "}
                          {isAr
                            ? INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].label_ar
                            : INTANGIBLE_ASSET_CATEGORY_DEFAULTS[cat].label_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "اسم الأصل (عربي) *" : "Asset Name (AR) *"}</Label>
                    <Input
                      required
                      dir="rtl"
                      placeholder={isAr ? "ترخيص نظام تخطيط الموارد ERP" : "Enterprise ERP Software License"}
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "اسم الأصل (English — اختياري)" : "Asset Name (EN — Optional)"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="Enterprise ERP License"
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "طريقة الاقتناء / النشأة" : "Acquisition Mode"}</Label>
                    <select
                      value={acquisitionMode}
                      onChange={(e) =>
                        setAcquisitionMode(e.target.value as IntangibleAcquisitionMode)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="purchased">{isAr ? ACQ_MODE_LABELS.purchased.ar : ACQ_MODE_LABELS.purchased.en}</option>
                      <option value="internally_developed">{isAr ? ACQ_MODE_LABELS.internally_developed.ar : ACQ_MODE_LABELS.internally_developed.en}</option>
                      <option value="business_combination">{isAr ? ACQ_MODE_LABELS.business_combination.ar : ACQ_MODE_LABELS.business_combination.en}</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "طبيعة العمر الإنتاجي (IAS 38)" : "Useful Life Type"}</Label>
                    <select
                      disabled={category === "goodwill"}
                      value={category === "goodwill" ? "indefinite" : usefulLifeType}
                      onChange={(e) =>
                        handleLifeTypeChange(e.target.value as IntangibleUsefulLifeType)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="finite">{isAr ? "محدد العمر (يخضع للإطفاء)" : "Finite (Amortizable)"}</option>
                      <option value="indefinite">{isAr ? "غير محدد العمر (لا يُطفأ — IAS 36)" : "Indefinite (IAS 36 Only)"}</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "العمر الإنتاجي (بالأشهر)" : "Useful Life (Months)"}</Label>
                    <Input
                      type="number"
                      min={0}
                      max={600}
                      disabled={category === "goodwill" || usefulLifeType === "indefinite"}
                      value={usefulLifeMonths}
                      onChange={(e) => setUsefulLifeMonths(Number(e.target.value))}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? `التكلفة الرأسمالية (${currency})` : `Cost (${currency})`}</Label>
                    <Input
                      dir="ltr"
                      required
                      value={acquisitionCost}
                      onChange={(e) => setAcquisitionCost(e.target.value)}
                      className="font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "تاريخ الاقتناء" : "Acquisition Date"}</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      required
                      value={acquisitionDate}
                      onChange={(e) => {
                        setAcquisitionDate(e.target.value);
                        setAvailableDate(e.target.value);
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "تاريخ الجاهزية للاستخدام" : "Available-for-Use Date"}</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      required
                      value={availableDate}
                      onChange={(e) => setAvailableDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "تاريخ انتهاء / تجديد الترخيص (اختياري)" : "License Expiry / Renewal Date"}</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "رقم التسجيل / البراءة / الجهة المانحة" : "Reg. # / Registrar"}</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        dir="ltr"
                        placeholder="LIC-2026"
                        value={registrationNumber}
                        onChange={(e) => setRegistrationNumber(e.target.value)}
                        className="font-mono"
                      />
                      <Input
                        placeholder={isAr ? "الجهة / المورد" : "Vendor"}
                        value={vendorOrRegistrar}
                        onChange={(e) => setVendorOrRegistrar(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Dimensions & GL Mapping */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 rounded-xl border bg-slate-50/70 p-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب الأصل غير الملموس (1102xx) *" : "Intangible Asset GL Account *"}
                    </Label>
                    <select
                      required
                      value={assetAccountId}
                      onChange={(e) => setAssetAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {intangibleCostAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب مجمع الإطفاء (110290)" : "Accumulated Amortization Account"}
                    </Label>
                    <select
                      value={accumAmortAccountId}
                      onChange={(e) => setAccumAmortAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {postableAccounts
                        .filter((a) => a.account_class === "asset")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب مصروف الإطفاء (550201–550207)" : "Amortization Expense Account"}
                    </Label>
                    <select
                      value={amortExpAccountId}
                      onChange={(e) => setAmortExpAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {postableAccounts
                        .filter((a) => a.account_class === "expense" || a.account_class === "cogs")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "مركز التكلفة / مجمع الاضمحلال (110209)" : "Cost Center / Impairment"}
                    </Label>
                    <div className="grid grid-cols-2 gap-1">
                      <select
                        value={costCenterId}
                        onChange={(e) => setCostCenterId(e.target.value)}
                        className="h-9 rounded-md border border-input bg-background px-1.5 text-[11px]"
                      >
                        <option value="">{isAr ? "مركز —" : "CC —"}</option>
                        {snapshot.costCenters.map((cc) => (
                          <option key={cc.id} value={cc.id}>
                            {cc.code}
                          </option>
                        ))}
                      </select>
                      <select
                        value={impairmentContraId}
                        onChange={(e) => setImpairmentContraId(e.target.value)}
                        className="h-9 rounded-md border border-input bg-background px-1.5 text-[11px]"
                      >
                        {postableAccounts
                          .filter((a) => a.account_class === "asset")
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.account_code}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Optional Auto-Posting Acquisition Entry */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postAcqJournal}
                      onChange={(e) => setPostAcqJournal(e.target.checked)}
                    />
                    <span>
                      {isAr
                        ? "ترحيل قيد الاعتراف والرسملة آلياً للأستاذ العام (مدين: 1102xx / دائن: البنك أو المورد)"
                        : "Auto-Post IAS 38 Recognition Journal Entry (DR 1102xx / CR Funding)"}
                    </span>
                  </label>
                  {postAcqJournal && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {isAr ? "الطرف الدائن (البنك / المورد / رأس المال)" : "Credit Funding Account"}
                        </Label>
                        <select
                          required={postAcqJournal}
                          value={fundingAccountId}
                          onChange={(e) => setFundingAccountId(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="">—</option>
                          {postableAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {formatBilingualAccountOption(a, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">{isAr ? "الفترة المحاسبية المفتوحة" : "Open Fiscal Period"}</Label>
                        <select
                          required={postAcqJournal}
                          value={acqPeriodId}
                          onChange={(e) => setAcqPeriodId(e.target.value)}
                          className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="">—</option>
                          {openPeriods.map((p) => (
                            <option key={p.id} value={p.id}>
                              #{p.period_number} - {getLocalizedName(p, locale)} ({p.start_date} → {p.end_date})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Monthly Amortization Preview + Submit */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
                  <div className="text-xs text-muted-foreground">
                    {category === "goodwill" || usefulLifeType === "indefinite" ? (
                      <span className="font-semibold text-amber-700">
                        {isAr
                          ? "قسط الإطفاء الشهري: 0.00 (عمر غير محدد — اختبار اضمحلال IAS 36 سنوياً)"
                          : "Monthly Amortization: 0.00 (Indefinite Life — Annual IAS 36 Review)"}
                      </span>
                    ) : (
                      <>
                        {isAr ? "قسط الإطفاء الشهري المتوقع:" : "Estimated Monthly Amortization:"}{" "}
                        <span className="font-mono font-bold text-indigo-700 text-sm">
                          {formatDisplayAmount(formMonthlyPreview, 2)} {currency}
                        </span>
                      </>
                    )}
                  </div>
                  <Button
                    type="submit"
                    disabled={!canManageAssets || !snapshot.tablesReady || isSubmitting}
                    className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isAr
                        ? postAcqJournal
                          ? "حفظ وترحيل قيد الاعتراف"
                          : "حفظ الأصل في السجل"
                        : postAcqJournal
                          ? "Recognize & Post GL Journal"
                          : "Save Intangible Asset"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 3: MONTHLY AMORTIZATION RUN
        =================================================================== */}
        <TabsContent value="amortization">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "تشغيل وترحيل قيد الإطفاء الشهري للأصول محددة العمر (IAS 38)"
                  : "Monthly Finite-Life Amortization Run (IAS 38)"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "يقوم النظام تلقائياً بإطفاء الأصول محددة العمر فقط (مدين 550201–550207 / دائن 110208) وتخطي الشهرة والأصول غير محددة العمر امتثالاً لمعيار IAS 38."
                  : "Amortizes finite-life intangibles only (DR 550201–550207 / CR 110208) and strictly skips Goodwill & indefinite-life assets."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border bg-muted/20 p-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">{isAr ? "الفترة المحاسبية المفتوحة" : "Open Fiscal Period"}</Label>
                  <select
                    value={amortPeriodId}
                    onChange={(e) => {
                      setAmortPeriodId(e.target.value);
                      const p = openPeriods.find((x) => x.id === e.target.value);
                      if (p) setAmortPostingDate(p.end_date);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    {openPeriods.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.period_number} - {getLocalizedName(p, locale)} ({p.start_date} → {p.end_date})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{isAr ? "تاريخ قيد الإطفاء" : "Amortization Posting Date"}</Label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={amortPostingDate}
                    onChange={(e) => setAmortPostingDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    disabled={
                      !canManageAssets ||
                      !snapshot.tablesReady ||
                      isSubmitting ||
                      parseDecimalToBigInt(totalBatchAmort, MONEY_DECIMALS) <= 0n
                    }
                    onClick={handleRunAmortization}
                    className="w-full gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    <Play className="h-4 w-4" />
                    <span>
                      {isAr
                        ? `ترحيل قيد الإطفاء (${formatDisplayAmount(totalBatchAmort, 2)} ${currency})`
                        : `Post Amortization (${formatDisplayAmount(totalBatchAmort, 2)} ${currency})`}
                    </span>
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-muted/60 border-b text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">{isAr ? "الأصل غير الملموس" : "Intangible Asset"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "نوع العمر" : "Life Type"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية الحالية" : "Current Carrying"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "قسط الإطفاء" : "Period Charge"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية بعد الإطفاء" : "Carrying After"}</th>
                      <th className="py-2 px-3 text-center">{isAr ? "الحالة للفترة" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {amortPreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-muted-foreground">
                          {isAr
                            ? "لا توجد أصول غير ملموسة نشطة حالياً."
                            : "No active intangible assets."}
                        </td>
                      </tr>
                    ) : (
                      amortPreviewRows.map((row) => (
                        <tr key={row.asset.id}>
                          <td className="py-2 px-3 font-medium">
                            <span className="font-mono text-indigo-700 me-1.5">
                              {row.asset.asset_code}
                            </span>
                            {isAr ? row.asset.name_ar : row.asset.name_en}
                          </td>
                          <td className="py-2 px-3">
                            {row.isIndefinite
                              ? isAr
                                ? "غير محدد / شهرة"
                                : "Indefinite / Goodwill"
                              : isAr
                                ? `${row.asset.useful_life_months} شهراً`
                                : `${row.asset.useful_life_months} mo`}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.asset.net_book_value, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums font-bold text-indigo-700">
                            {formatDisplayAmount(row.charge, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.newNbv, 2)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {row.alreadyDone ? (
                              <Badge variant="success" className="text-[10px]">
                                {isAr ? "تم الإطفاء مسبقاً ✓" : "Already Posted ✓"}
                              </Badge>
                            ) : row.isIndefinite ? (
                              <Badge variant="outline" className="text-[10px]">
                                {isAr ? "تخطي (IAS 38 — اختبار IAS 36)" : "Skipped (IAS 36 Only)"}
                              </Badge>
                            ) : row.notStarted ? (
                              <Badge variant="secondary" className="text-[10px]">
                                {isAr ? "قبل تاريخ الجاهزية" : "Not Available Yet"}
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-[10px]">
                                {isAr ? "جاهز للإطفاء" : "Ready"}
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 4: IAS 36 IMPAIRMENT TEST + AMORTIZATION SCHEDULE + DISPOSAL
        =================================================================== */}
        <TabsContent value="ias36-schedule" className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* IAS 36 Impairment Testing */}
            <Card className="border-indigo-200/80">
              <CardHeader>
                <div className="flex items-center gap-2 text-indigo-700">
                  <ShieldCheck className="h-4 w-4" />
                  <CardTitle className="text-base">
                    {isAr
                      ? "اختبار الاضمحلال السنوي والطارئ (IAS 36 — للشهرة والأصول غير الملموسة)"
                      : "IAS 36 Annual & Trigger Impairment Test"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {isAr
                    ? "إذا كانت القيمة الاستردادية ≥ الدفترية، يوثّق النظام اجتياز الاختبار دون قيد. وإذا كانت أقل، يرحّل قيد خسارة الاضمحلال (مدين 560204 / دائن 110209) تلقائياً."
                    : "Logs a compliant IAS 36 pass if Recoverable >= Carrying; otherwise posts exact Impairment Loss (DR 560204 / CR 110209)."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRecordImpairmentTest} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الأصل غير الملموس / الشهرة" : "Intangible Asset"}</Label>
                      <select
                        value={impAssetId}
                        onChange={(e) => setImpAssetId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">—</option>
                        {activeAssets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.asset_code} - {a.name_ar} (NBV: {formatDisplayAmount(a.net_book_value, 2)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? `القيمة الاستردادية (${currency})` : "Recoverable Amount"}</Label>
                      <Input dir="ltr" value={impRecoverable} onChange={(e) => setImpRecoverable(e.target.value)} className="font-mono" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "تاريخ الفحص" : "Test Date"}</Label>
                      <Input type="date" dir="ltr" value={impTestDate} onChange={(e) => setImpTestDate(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الفترة المحاسبية (عند وجود خسارة)" : "Fiscal Period"}</Label>
                      <select
                        value={impPeriodId}
                        onChange={(e) => setImpPeriodId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {openPeriods.map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.period_number} - {getLocalizedName(p, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "حساب خسارة الاضمحلال (630105)" : "Impairment Expense GL"}</Label>
                      <select
                        value={impExpAccId}
                        onChange={(e) => setImpExpAccId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {postableAccounts.filter((a) => a.account_class === "expense").map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "حساب مجمع الاضمحلال (110209)" : "Accum. Impairment GL"}</Label>
                      <select
                        value={impContraAccId}
                        onChange={(e) => setImpContraAccId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {postableAccounts.filter((a) => a.account_class === "asset").map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Input
                    placeholder={isAr ? "أساس التقييم (DCF / القيمة العادلة) وملاحظات لجنة المراجعة..." : "DCF / Fair value valuation notes..."}
                    value={impNotes}
                    onChange={(e) => setImpNotes(e.target.value)}
                    className="text-xs"
                  />
                  {impPreview && (
                    <div className="rounded-lg border bg-muted/30 p-3 text-xs flex flex-wrap justify-between gap-2">
                      <span>
                        {isAr ? "الدفترية:" : "Carrying:"} <strong className="font-mono">{formatDisplayAmount(impPreview.carryingAmountBefore, 2)}</strong>
                      </span>
                      <span className={impPreview.isImpaired ? "text-rose-700 font-bold" : "text-emerald-700 font-bold"}>
                        {impPreview.isImpaired
                          ? `${isAr ? "خسارة اضمحلال:" : "Impairment Loss:"} ${formatDisplayAmount(impPreview.impairmentLoss, 2)}`
                          : isAr
                            ? "اجتاز اختبار IAS 36 دون خسارة ✓"
                            : "Passed IAS 36 Review (Zero Loss) ✓"}
                      </span>
                    </div>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    variant={impPreview?.isImpaired ? "destructive" : "default"}
                    className="w-full"
                    disabled={!canManageAssets || !snapshot.tablesReady || !impAssetId || isSubmitting}
                  >
                    <span>
                      {impPreview?.isImpaired
                        ? isAr
                          ? "ترحيل قيد خسارة الاضمحلال IAS 36"
                          : "Post IAS 36 Impairment Loss"
                        : isAr
                          ? "توثيق اجتياز اختبار IAS 36 السنوي"
                          : "Log IAS 36 Compliance Pass"}
                    </span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* IAS 38 Disposal / Derecognition */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {isAr
                    ? "استبعاد / بيع أو التنازل عن أصل غير ملموس (IAS 38)"
                    : "Intangible Asset Derecognition / Sale"}
                </CardTitle>
                <CardDescription className="text-xs">
                  {isAr
                    ? "يقفل التكلفة ومجمع الإطفاء ومجمع الاضمحلال ويحسب صافي الربح (428901) أو الخسارة (648901) بقيد واحد متوازن."
                    : "Derecognizes Cost, Accum. Amortization & Impairment, posting net Gain (428901) or Loss (648901)."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleDisposeIntangible} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الأصل غير الملموس" : "Intangible Asset"}</Label>
                      <select
                        value={dispAssetId}
                        onChange={(e) => setDispAssetId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">—</option>
                        {activeAssets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.asset_code} - {a.name_ar} (NBV: {formatDisplayAmount(a.net_book_value, 2)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? `قيمة التنازل / البيع (${currency})` : "Proceeds"}</Label>
                      <Input dir="ltr" value={dispProceeds} onChange={(e) => setDispProceeds(e.target.value)} className="font-mono" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الفترة المفتوحة" : "Fiscal Period"}</Label>
                      <select
                        value={dispPeriodId}
                        onChange={(e) => setDispPeriodId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {openPeriods.map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.period_number} - {getLocalizedName(p, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "تاريخ الاستبعاد" : "Disposal Date"}</Label>
                      <Input type="date" dir="ltr" value={dispDate} onChange={(e) => setDispDate(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "حساب المتحصلات" : "Proceeds Account"}</Label>
                      <select
                        value={dispProceedsAccId}
                        onChange={(e) => setDispProceedsAccId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {postableAccounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "حساب أرباح / خسائر الاستبعاد" : "Gain / Loss Accounts"}</Label>
                      <div className="grid grid-cols-2 gap-1">
                        <select
                          value={dispGainAccId}
                          onChange={(e) => setDispGainAccId(e.target.value)}
                          className="h-9 rounded-md border border-input bg-background px-1.5 text-[11px]"
                        >
                          {postableAccounts.filter((a) => a.account_class === "revenue").map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.account_code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={dispLossAccId}
                          onChange={(e) => setDispLossAccId(e.target.value)}
                          className="h-9 rounded-md border border-input bg-background px-1.5 text-[11px]"
                        >
                          {postableAccounts.filter((a) => a.account_class === "expense").map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.account_code}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  <Input
                    placeholder={isAr ? "سبب الاستبعاد أو إنهاء الترخيص..." : "Derecognition notes..."}
                    value={dispNotes}
                    onChange={(e) => setDispNotes(e.target.value)}
                    className="text-xs"
                  />
                  {dispPreview && (
                    <div className="rounded-lg border bg-muted/30 p-3 text-xs flex flex-wrap justify-between gap-2">
                      <span>
                        {isAr ? "الدفترية:" : "Carrying:"} <strong className="font-mono">{formatDisplayAmount(dispPreview.carryingAmountBeforeDisposal, 2)}</strong>
                      </span>
                      <span className={dispPreview.isGain ? "text-emerald-700 font-bold" : dispPreview.isLoss ? "text-rose-700 font-bold" : "font-bold"}>
                        {dispPreview.isGain
                          ? `${isAr ? "ربح:" : "Gain:"} +${formatDisplayAmount(dispPreview.gainOrLoss, 2)}`
                          : dispPreview.isLoss
                            ? `${isAr ? "خسارة:" : "Loss:"} ${formatDisplayAmount(dispPreview.gainOrLoss, 2)}`
                            : isAr
                              ? "تعادل (0.00)"
                              : "Break-even (0.00)"}
                      </span>
                    </div>
                  )}
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={!canManageAssets || !snapshot.tablesReady || !dispAssetId || isSubmitting}
                  >
                    <span>{isAr ? "اعتماد الاستبعاد وترحيل قيد الإقفال" : "Confirm Derecognition & Post GL Entry"}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Amortization Schedule Viewer & Simulator */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {isAr
                      ? "جدول الإطفاء الشهري وحاسبة المحاكاة (IAS 38 Schedule)"
                      : "Amortization Schedule & Live Simulator"}
                  </CardTitle>
                </div>
                <select
                  value={selectedScheduleAssetId}
                  onChange={(e) => setSelectedScheduleAssetId(e.target.value)}
                  className="h-9 min-w-[260px] rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="simulator">
                    {isAr ? "★ محاكي حاسبة الإطفاء الفوري" : "★ Live Amortization Simulator"}
                  </option>
                  {snapshot.assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.asset_code} — {isAr ? a.name_ar : a.name_en}
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedScheduleAssetId === "simulator" && (
                <div className="grid grid-cols-2 gap-3 max-w-md rounded-xl border bg-muted/20 p-3.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "التكلفة الرأسمالية" : "Cost"}</Label>
                    <Input dir="ltr" value={simCost} onChange={(e) => setSimCost(e.target.value)} className="h-8 font-mono text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "العمر (بالأشهر)" : "Life (Months)"}</Label>
                    <Input type="number" min={1} max={360} value={simLifeMonths} onChange={(e) => setSimLifeMonths(Number(e.target.value))} className="h-8 font-mono text-xs" />
                  </div>
                </div>
              )}

              <div className="overflow-x-auto max-h-[280px] overflow-y-auto rounded-xl border">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-card border-b text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">#</th>
                      <th className="py-2 px-3 text-start">{isAr ? "الشهر" : "Period"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية أول الشهر" : "Opening"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "قسط الإطفاء" : "Amortization"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "المجمع التراكمي" : "Accumulated"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية آخر الشهر" : "Closing"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono tabular-nums">
                    {scheduleRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center font-sans text-muted-foreground">
                          {isAr
                            ? "أصل ذو عمر إنتاجي غير محدد (أو شهرة) — لا يُطفأ ويخضع لاختبار الاضمحلال IAS 36."
                            : "Indefinite-life asset / Goodwill — not amortized under IAS 38."}
                        </td>
                      </tr>
                    ) : (
                      scheduleRows.map((r) => (
                        <tr key={r.periodIndex} className="hover:bg-muted/20">
                          <td className="py-1.5 px-3 text-muted-foreground">{r.periodIndex}</td>
                          <td className="py-1.5 px-3">{r.periodLabel}</td>
                          <td className="py-1.5 px-3 text-end">{formatDisplayAmount(r.openingNbv, 2)}</td>
                          <td className="py-1.5 px-3 text-end text-indigo-700 font-semibold">{formatDisplayAmount(r.chargeAmount, 2)}</td>
                          <td className="py-1.5 px-3 text-end">{formatDisplayAmount(r.accumulatedCharge, 2)}</td>
                          <td className="py-1.5 px-3 text-end font-semibold text-emerald-700">{formatDisplayAmount(r.closingNbv, 2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 5: GL RECONCILIATION (1102*) & LIFECYCLE AUDIT LEDGER
        =================================================================== */}
        <TabsContent value="reconciliation" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "مطابقة الدفتر الفرعي للأصول غير الملموسة مع الأستاذ العام (1102*)"
                  : "Intangible Assets Sub-Ledger vs. General Ledger (1102*) Reconciliation"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs border-collapse font-mono tabular-nums">
                  <thead className="bg-muted/60 border-b font-sans text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">{isAr ? "البند" : "Component"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفتر الفرعي" : "Sub-Ledger"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الأستاذ العام (GL 1102*)" : "General Ledger"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الفرق" : "Variance"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "التكلفة الرأسمالية (110201–110289)" : "Gross Cost"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerGrossCost, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glGrossCost, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.grossCostVariance, 2)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "مجمع الإطفاء (110208)" : "Accumulated Amortization"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerAccumulatedCharge, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glAccumulatedCharge, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.accumulatedChargeVariance, 2)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "مجمع الاضمحلال (110209)" : "Accumulated Impairment"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerAccumulatedImpairment, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glAccumulatedImpairment, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.impairmentVariance, 2)}</td>
                    </tr>
                    <tr className="bg-indigo-50/70 font-bold">
                      <td className="py-2.5 px-3 font-sans">{isAr ? "صافي القيمة الدفترية" : "Net Carrying Amount"}</td>
                      <td className="py-2.5 px-3 text-end">{formatDisplayAmount(rec.subLedgerNetBookValue, 2)}</td>
                      <td className="py-2.5 px-3 text-end">{formatDisplayAmount(rec.glNetBookValue, 2)}</td>
                      <td className="py-2.5 px-3 text-end">{formatDisplayAmount(rec.nbvVariance, 2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {snapshot.glAccountBalances.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">
                    {isAr ? "تفصيل أرصدة حسابات الأستاذ العام (1102*)" : "Live General Ledger Balances (1102*)"}
                  </p>
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-muted/50 border-b text-muted-foreground">
                        <tr>
                          <th className="py-2 px-3 text-start">{isAr ? "الكود" : "Code"}</th>
                          <th className="py-2 px-3 text-start">{isAr ? "الحساب" : "Account"}</th>
                          <th className="py-2 px-3 text-end">{isAr ? "الرصيد الختامي" : "Closing Balance"}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {snapshot.glAccountBalances.map((g) => (
                          <tr key={g.account_id}>
                            <td className="py-1.5 px-3 font-mono text-indigo-700">{g.account_code}</td>
                            <td className="py-1.5 px-3">
                              {isAr ? g.name_ar : g.name_en}
                              {g.is_contra && (
                                <Badge variant="warning" className="ms-2 text-[10px]">
                                  {isAr ? "حساب مقابل" : "Contra"}
                                </Badge>
                              )}
                            </td>
                            <td className="py-1.5 px-3 text-end font-mono tabular-nums font-semibold">
                              {formatDisplayAmount(g.net_balance, 2)} {currency}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-indigo-600" />
                <CardTitle className="text-base">
                  {isAr ? `سجل حركات الأصول غير الملموسة واختبارات IAS 36 (${snapshot.events.length})` : `Intangible Lifecycle & IAS 36 Events (${snapshot.events.length})`}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {snapshot.events.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  {isAr ? "لا توجد حركات مسجلة بعد." : "No intangible asset events recorded yet."}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-muted/50 border-b text-muted-foreground">
                      <tr>
                        <th className="py-2 px-3 text-start">{isAr ? "التاريخ" : "Date"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "الأصل" : "Asset"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "الحدث" : "Event"}</th>
                        <th className="py-2 px-3 text-end">{isAr ? "المبلغ" : "Amount"}</th>
                        <th className="py-2 px-3 text-end">{isAr ? "الدفترية بعد" : "Carrying After"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "رقم القيد / المرجع" : "Journal / Ref"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {snapshot.events.map((ev) => {
                        const a = assetById.get(ev.intangible_asset_id);
                        return (
                          <tr key={ev.id}>
                            <td className="py-2 px-3 font-mono">{ev.event_date}</td>
                            <td className="py-2 px-3">
                              {a ? `${a.asset_code} — ${isAr ? a.name_ar : a.name_en}` : ev.intangible_asset_id}
                            </td>
                            <td className="py-2 px-3">
                              <Badge variant="outline" className="text-[10px] font-mono">
                                {ev.event_type.toUpperCase()}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 text-end font-mono tabular-nums font-semibold">
                              {formatDisplayAmount(ev.amount_base, 2)}
                            </td>
                            <td className="py-2 px-3 text-end font-mono tabular-nums">
                              {formatDisplayAmount(ev.nbv_after, 2)}
                            </td>
                            <td className="py-2 px-3 font-mono text-indigo-700">
                              {ev.journal_entry_id
                                ? snapshot.journalNumberById[ev.journal_entry_id] ??
                                ev.reference_number ??
                                "—"
                                : ev.reference_number ?? "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
