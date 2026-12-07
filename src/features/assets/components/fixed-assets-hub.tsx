"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Lock,
  Play,
  Plus,
  Printer,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  TrendingDown,
  Wrench,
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
  calculateFixedAssetMonthlyDepreciation,
  evaluateAssetDisposalAndBuildJournalLines,
  evaluateIas36Impairment,
  FIXED_ASSET_CATEGORY_DEFAULTS,
  generateAssetMonthlySchedule,
  type FixedAssetCategory,
  type FixedAssetDepreciationMethod,
  type FixedAssetStatus,
} from "@/lib/accounting/assets-engine";
import { exportMultiSheetExcelXlsx } from "@/lib/export-import/excel-browser-export";
import { exportBrandedPdfDocument } from "@/lib/export-import/pdf-report-engine";
import {
  createFixedAssetAction,
  deleteFixedAssetAction,
  disposeFixedAssetAction,
  recordFixedAssetImpairmentAction,
  runFixedAssetsDepreciationAction,
} from "@/features/assets/actions";
import type { FixedAssetsWorkspaceSnapshot } from "@/features/assets/services/assets-service";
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

interface FixedAssetsHubProps {
  authContext: ErpAuthSessionContext;
  snapshot: FixedAssetsWorkspaceSnapshot;
}

const METHOD_LABELS: Record<
  FixedAssetDepreciationMethod,
  { ar: string; en: string }
> = {
  straight_line: { ar: "القسط الثابت", en: "Straight-Line" },
  declining_balance: { ar: "الرصيد المتناقص", en: "Declining Balance" },
  units_of_production: { ar: "وحدات الإنتاج", en: "Units of Production" },
  non_depreciable: { ar: "غير قابل للإهلاك", en: "Non-Depreciable" },
};

const STATUS_META: Record<
  FixedAssetStatus,
  {
    ar: string;
    en: string;
    variant: "success" | "secondary" | "warning" | "destructive" | "outline";
  }
> = {
  draft: { ar: "مسودة", en: "Draft", variant: "outline" },
  active: { ar: "نشط / قيد الاستخدام", en: "Active", variant: "success" },
  under_maintenance: {
    ar: "تحت الصيانة",
    en: "Maintenance",
    variant: "warning",
  },
  fully_depreciated: {
    ar: "مهلك بالكامل",
    en: "Fully Depreciated",
    variant: "secondary",
  },
  disposed: { ar: "مُستبعد / مباع", en: "Disposed", variant: "destructive" },
  written_off: { ar: "مُخرّد / مُعدم", en: "Written Off", variant: "destructive" },
};

export function FixedAssetsHub({ authContext, snapshot }: FixedAssetsHubProps) {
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

  // Smart IFRS COA lookups
  const findAccByCode = React.useCallback(
    (codePrefix: string) =>
      postableAccounts.find((a) => a.account_code === codePrefix) ??
      postableAccounts.find((a) => a.account_code.startsWith(codePrefix)) ??
      null,
    [postableAccounts]
  );

  const FIXED_DEP_EXP_BY_CATEGORY: Record<FixedAssetCategory, string> = {
    land: "",
    buildings: "550101",
    machinery: "550102",
    vehicles: "550103",
    furniture: "550104",
    computers: "550105",
    office_equipment: "550104",
    other: "550106",
  };

  const defaultAccumDepAcc = React.useMemo(
    () =>
      findAccByCode("11010901") ??
      findAccByCode("110109") ??
      findAccByCode("110190") ??
      postableAccounts.find(
        (a) =>
          a.account_class === "asset" && a.normal_balance === "credit"
      ) ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultDepExpAcc = React.useMemo(
    () =>
      findAccByCode("550102") ??
      findAccByCode("5501") ??
      postableAccounts.find((a) => a.account_class === "expense") ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultImpairmentContraAcc = React.useMemo(
    () =>
      findAccByCode("110110") ??
      findAccByCode("110191") ??
      defaultAccumDepAcc,
    [findAccByCode, defaultAccumDepAcc]
  );
  const defaultImpairmentExpAcc = React.useMemo(
    () =>
      findAccByCode("560204") ??
      defaultDepExpAcc,
    [findAccByCode, defaultDepExpAcc]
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
      findAccByCode("460101") ??
      findAccByCode("428901") ??
      postableAccounts.find((a) => a.account_class === "revenue") ??
      null,
    [findAccByCode, postableAccounts]
  );
  const defaultLossAcc = React.useMemo(
    () =>
      findAccByCode("560101") ??
      findAccByCode("648901") ??
      postableAccounts.find((a) => a.account_class === "expense") ??
      null,
    [findAccByCode, postableAccounts]
  );

  const ppeCostAccounts = React.useMemo(() => {
    const matching = postableAccounts.filter(
      (a) =>
        (a.account_code.startsWith("1101") || a.account_code === "1201") &&
        a.normal_balance === "debit"
    );
    return matching.length > 0
      ? matching
      : postableAccounts.filter(
        (a) => a.account_class === "asset" && a.normal_balance === "debit"
      );
  }, [postableAccounts]);

  // --- Register Filter State ---
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");

  // --- Create Asset Form State ---
  const todayIso = openPeriods[0]?.start_date ?? new Date().toISOString().slice(0, 10);
  const [assetCode, setAssetCode] = React.useState(
    `FA-${String(snapshot.assets.length + 1).padStart(4, "0")}`
  );
  const [serialNumber, setSerialNumber] = React.useState("");
  const [category, setCategory] = React.useState<FixedAssetCategory>("machinery");
  const [nameAr, setNameAr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [custodianName, setCustodianName] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [branchId, setBranchId] = React.useState(snapshot.branches[0]?.id ?? "");
  const [departmentId, setDepartmentId] = React.useState("");
  const [costCenterId, setCostCenterId] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [supplierId, setSupplierId] = React.useState("");
  const [acquisitionDate, setAcquisitionDate] = React.useState(todayIso);
  const [availableDate, setAvailableDate] = React.useState(todayIso);
  const [acquisitionCost, setAcquisitionCost] = React.useState("120000.0000");
  const [salvageValue, setSalvageValue] = React.useState("0.0000");
  const [usefulLifeMonths, setUsefulLifeMonths] = React.useState(120);
  const [depMethod, setDepMethod] =
    React.useState<FixedAssetDepreciationMethod>("straight_line");
  const [decliningRatePct, setDecliningRatePct] = React.useState("15.0000");
  const [totalExpectedUnits, setTotalExpectedUnits] = React.useState("10000.0000");
  const [assetAccountId, setAssetAccountId] = React.useState(
    findAccByCode("110103")?.id ?? ppeCostAccounts[0]?.id ?? ""
  );
  const [accumDepAccountId, setAccumDepAccountId] = React.useState(
    defaultAccumDepAcc?.id ?? ""
  );
  const [depExpAccountId, setDepExpAccountId] = React.useState(
    defaultDepExpAcc?.id ?? ""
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

  function handleCategoryChange(nextCat: FixedAssetCategory) {
    setCategory(nextCat);
    const meta = FIXED_ASSET_CATEGORY_DEFAULTS[nextCat];
    setUsefulLifeMonths(meta.defaultLifeMonths);
    setDepMethod(meta.defaultMethod);
    setDecliningRatePct(meta.defaultDecliningRatePct);
    const matchedAcc = findAccByCode(meta.code);
    if (matchedAcc) setAssetAccountId(matchedAcc.id);
    const depExpCode = FIXED_DEP_EXP_BY_CATEGORY[nextCat];
    if (depExpCode) {
      const matchedDepExp = findAccByCode(depExpCode);
      if (matchedDepExp) setDepExpAccountId(matchedDepExp.id);
    }
  }

  // --- Monthly Depreciation Run State ---
  const [depPeriodId, setDepPeriodId] = React.useState(openPeriods[0]?.id ?? "");
  const [depPostingDate, setDepPostingDate] = React.useState(
    openPeriods[0]?.end_date ?? todayIso
  );
  const [unitsInputs, setUnitsInputs] = React.useState<Record<string, string>>(
    {}
  );

  // --- Schedule / Simulator + Impairment + Disposal State ---
  const [selectedScheduleAssetId, setSelectedScheduleAssetId] =
    React.useState<string>("simulator");
  const [simCost, setSimCost] = React.useState("120000.0000");
  const [simSalvage, setSimSalvage] = React.useState("12000.0000");
  const [simLifeMonths, setSimLifeMonths] = React.useState(36);
  const [simMethod, setSimMethod] =
    React.useState<FixedAssetDepreciationMethod>("straight_line");
  const [simRate, setSimRate] = React.useState("25.0000");

  const activeAssets = React.useMemo(
    () =>
      snapshot.assets.filter(
        (a) => a.status !== "disposed" && a.status !== "written_off"
      ),
    [snapshot.assets]
  );

  const [impAssetId, setImpAssetId] = React.useState(activeAssets[0]?.id ?? "");
  const [impPeriodId, setImpPeriodId] = React.useState(openPeriods[0]?.id ?? "");
  const [impDate, setImpDate] = React.useState(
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
  const [dispIsWriteOff, setDispIsWriteOff] = React.useState(false);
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

  // Live preview of monthly depreciation inside the Create form
  const formMonthlyPreview = React.useMemo(() => {
    try {
      const calc = calculateFixedAssetMonthlyDepreciation({
        acquisitionCost: acquisitionCost || "0",
        salvageValue: salvageValue || "0",
        accumulatedDepreciation: "0.0000",
        accumulatedImpairment: "0.0000",
        usefulLifeMonths,
        method: category === "land" ? "non_depreciable" : depMethod,
        decliningRatePct,
        totalExpectedUnits,
        unitsConsumedThisPeriod: "100.0000",
      });
      return calc.chargeAmount;
    } catch {
      return "0.0000";
    }
  }, [
    acquisitionCost,
    salvageValue,
    usefulLifeMonths,
    category,
    depMethod,
    decliningRatePct,
    totalExpectedUnits,
  ]);

  // Filtered register
  const filteredAssets = React.useMemo(
    () =>
      snapshot.assets.filter((a) => {
        if (categoryFilter !== "all" && a.category !== categoryFilter) {
          return false;
        }
        if (statusFilter !== "all" && a.status !== statusFilter) {
          return false;
        }
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          a.asset_code.toLowerCase().includes(q) ||
          a.name_ar.toLowerCase().includes(q) ||
          a.name_en.toLowerCase().includes(q) ||
          (a.serial_number ?? "").toLowerCase().includes(q) ||
          (a.custodian_name ?? "").toLowerCase().includes(q)
        );
      }),
    [snapshot.assets, categoryFilter, statusFilter, search]
  );

  // Batch depreciation preview
  const depPreviewRows = React.useMemo(() => {
    const depEventsByPeriod = new Set(
      snapshot.events
        .filter(
          (e) =>
            e.event_type === "depreciation" && e.fiscal_period_id === depPeriodId
        )
        .map((e) => e.fixed_asset_id)
    );
    const depCountMap = new Map<string, number>();
    for (const ev of snapshot.events) {
      if (ev.event_type === "depreciation") {
        depCountMap.set(
          ev.fixed_asset_id,
          (depCountMap.get(ev.fixed_asset_id) ?? 0) + 1
        );
      }
    }

    return snapshot.assets
      .filter((a) => a.status === "active" || a.status === "under_maintenance")
      .map((a) => {
        const alreadyDone = depEventsByPeriod.has(a.id);
        const notStarted = a.available_for_use_date > depPostingDate;
        const nonDep = a.depreciation_method === "non_depreciable";
        let charge = "0.0000";
        let newNbv = a.net_book_value;

        if (!alreadyDone && !notStarted && !nonDep) {
          try {
            const res = calculateFixedAssetMonthlyDepreciation({
              acquisitionCost: a.acquisition_cost,
              salvageValue: a.salvage_value,
              accumulatedDepreciation: a.accumulated_depreciation,
              accumulatedImpairment: a.accumulated_impairment,
              usefulLifeMonths: a.useful_life_months,
              method: a.depreciation_method,
              decliningRatePct: a.declining_rate_pct,
              totalExpectedUnits: a.total_expected_units,
              unitsConsumedThisPeriod: unitsInputs[a.id] ?? "0",
              monthsAlreadyDepreciated: depCountMap.get(a.id) ?? 0,
            });
            charge = res.chargeAmount;
            newNbv = res.newNetBookValue;
          } catch {
            charge = "0.0000";
          }
        }

        return {
          asset: a,
          alreadyDone,
          notStarted,
          nonDep,
          charge,
          newNbv,
        };
      });
  }, [snapshot.assets, snapshot.events, depPeriodId, depPostingDate, unitsInputs]);

  const totalBatchDep = React.useMemo(() => {
    let sum = 0n;
    for (const r of depPreviewRows) {
      sum += parseDecimalToBigInt(r.charge, MONEY_DECIMALS);
    }
    return formatBigIntToDecimal(sum, MONEY_DECIMALS);
  }, [depPreviewRows]);

  // Schedule rows (registered asset or simulator)
  const scheduleRows = React.useMemo(() => {
    try {
      if (selectedScheduleAssetId === "simulator") {
        return generateAssetMonthlySchedule({
          startDateIso: todayIso,
          acquisitionCost: simCost,
          salvageValue: simSalvage,
          usefulLifeMonths: simLifeMonths,
          method: simMethod,
          decliningRatePct: simRate,
          maxRows: 120,
        });
      }
      const target = snapshot.assets.find(
        (a) => a.id === selectedScheduleAssetId
      );
      if (!target) return [];
      return generateAssetMonthlySchedule({
        startDateIso: target.available_for_use_date,
        acquisitionCost: target.acquisition_cost,
        salvageValue: target.salvage_value,
        usefulLifeMonths: target.useful_life_months,
        method: target.depreciation_method,
        decliningRatePct: target.declining_rate_pct,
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
    simSalvage,
    simLifeMonths,
    simMethod,
    simRate,
  ]);

  // Live preview of Impairment & Disposal
  const selectedImpAsset = activeAssets.find((a) => a.id === impAssetId) ?? null;
  const impPreview = React.useMemo(() => {
    if (!selectedImpAsset) return null;
    try {
      return evaluateIas36Impairment({
        acquisitionCost: selectedImpAsset.acquisition_cost,
        accumulatedCharge: selectedImpAsset.accumulated_depreciation,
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
        accumulatedCharge: selectedDispAsset.accumulated_depreciation,
        accumulatedImpairment: selectedDispAsset.accumulated_impairment,
        proceeds: dispIsWriteOff ? "0.0000" : dispProceeds || "0",
        assetAccountId: selectedDispAsset.asset_account_id,
        accumulatedChargeAccountId:
          selectedDispAsset.accumulated_dep_account_id ?? "preview",
        accumulatedImpairmentAccountId:
          selectedDispAsset.impairment_account_id ?? "preview",
        proceedsAccountId: dispProceedsAccId || "preview",
        gainAccountId: dispGainAccId || "preview",
        lossAccountId: dispLossAccId || "preview",
      });
    } catch {
      return null;
    }
  }, [
    selectedDispAsset,
    dispIsWriteOff,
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
  async function handleCreateAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await createFixedAssetAction({
        company_id: activeCompany.id,
        asset_code: assetCode,
        serial_number: serialNumber || null,
        category,
        name_ar: nameAr,
        name_en: nameEn,
        branch_id: branchId || null,
        department_id: departmentId || null,
        cost_center_id: costCenterId || null,
        project_id: projectId || null,
        supplier_id: supplierId || null,
        custodian_name: custodianName || null,
        location: location || null,
        acquisition_date: acquisitionDate,
        available_for_use_date: availableDate,
        acquisition_cost: acquisitionCost,
        salvage_value: salvageValue,
        useful_life_months: usefulLifeMonths,
        depreciation_method: depMethod,
        declining_rate_pct: decliningRatePct,
        total_expected_units: totalExpectedUnits,
        asset_account_id: assetAccountId,
        accumulated_dep_account_id: accumDepAccountId || null,
        dep_expense_account_id: depExpAccountId || null,
        impairment_account_id: impairmentContraId || null,
        post_acquisition_journal: postAcqJournal,
        funding_account_id: fundingAccountId || null,
        fiscal_period_id: acqPeriodId || null,
        notes: notes || null,
      });
      showResult(res);
      if (res.success) {
        setAssetCode(`FA-${String(snapshot.assets.length + 2).padStart(4, "0")}`);
        setNameAr("");
        setNameEn("");
        setSerialNumber("");
        setNotes("");
        setActiveTab("register");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRunDepreciation() {
    if (!activeCompany || !depPeriodId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await runFixedAssetsDepreciationAction({
        company_id: activeCompany.id,
        fiscal_period_id: depPeriodId,
        posting_date: depPostingDate,
        units_by_asset_id: unitsInputs,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRecordImpairment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany || !impAssetId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await recordFixedAssetImpairmentAction({
        company_id: activeCompany.id,
        asset_id: impAssetId,
        fiscal_period_id: impPeriodId,
        event_date: impDate,
        recoverable_amount: impRecoverable,
        impairment_expense_account_id: impExpAccId,
        accumulated_impairment_account_id: impContraAccId,
        notes: impNotes || null,
      });
      showResult(res);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDisposeAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCompany || !dispAssetId) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await disposeFixedAssetAction({
        company_id: activeCompany.id,
        asset_id: dispAssetId,
        fiscal_period_id: dispPeriodId,
        disposal_date: dispDate,
        disposal_proceeds: dispIsWriteOff ? "0.0000" : dispProceeds,
        proceeds_account_id: dispProceedsAccId || null,
        gain_account_id: dispGainAccId || null,
        loss_account_id: dispLossAccId || null,
        is_write_off: dispIsWriteOff,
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
      filename: `Fixed_Assets_IAS16_${activeCompany.code}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      rtl: isAr,
      sheets: [
        {
          sheetName: isAr ? "سجل الأصول الثابتة" : "Fixed Assets Register",
          title: `${getLocalizedName(activeCompany, locale)} — ${isAr ? "سجل الأصول الثابتة (IAS 16)" : "Fixed Assets Register (IAS 16)"}`,
          columns: [
            { key: "code", header: isAr ? "كود الأصل" : "Asset Code", width: 14 },
            { key: "name_ar", header: isAr ? "الاسم بالعربية" : "Name (AR)", width: 28 },
            { key: "name_en", header: isAr ? "الاسم بالإنجليزية" : "Name (EN)", width: 28 },
            { key: "category", header: isAr ? "الفئة" : "Category", width: 18 },
            { key: "method", header: isAr ? "طريقة الإهلاك" : "Method", width: 18 },
            { key: "acq_date", header: isAr ? "تاريخ الاقتناء" : "Acq. Date", width: 14 },
            { key: "life", header: isAr ? "العمر (شهر)" : "Life (Mo)", width: 12 },
            { key: "cost", header: isAr ? "التكلفة" : "Original Cost", width: 16 },
            { key: "acc_dep", header: isAr ? "مجمع الإهلاك" : "Accum. Dep.", width: 16 },
            { key: "acc_imp", header: isAr ? "مجمع الاضمحلال" : "Impairment", width: 16 },
            { key: "nbv", header: isAr ? "صافي القيمة الدفترية" : "Net Book Value", width: 18 },
            { key: "status", header: isAr ? "الحالة" : "Status", width: 16 },
          ],
          rows: filteredAssets.map((a) => ({
            code: a.asset_code,
            name_ar: a.name_ar,
            name_en: a.name_en,
            category: isAr
              ? FIXED_ASSET_CATEGORY_DEFAULTS[a.category].label_ar
              : FIXED_ASSET_CATEGORY_DEFAULTS[a.category].label_en,
            method: isAr
              ? METHOD_LABELS[a.depreciation_method].ar
              : METHOD_LABELS[a.depreciation_method].en,
            acq_date: a.acquisition_date,
            life: a.useful_life_months,
            cost: a.acquisition_cost,
            acc_dep: a.accumulated_depreciation,
            acc_imp: a.accumulated_impairment,
            nbv: a.net_book_value,
            status: a.status,
          })),
        },
        {
          sheetName: isAr ? "مطابقة الأستاذ العام" : "GL Reconciliation",
          columns: [
            { key: "code", header: isAr ? "كود الحساب" : "GL Code", width: 14 },
            { key: "name", header: isAr ? "اسم الحساب" : "Account Name", width: 34 },
            { key: "type", header: isAr ? "النوع" : "Type", width: 16 },
            { key: "balance", header: isAr ? "الرصيد" : "Net Balance", width: 18 },
          ],
          rows: snapshot.glAccountBalances.map((r) => ({
            code: r.account_code,
            name: isAr ? r.name_ar : r.name_en,
            type: r.is_contra ? "Contra Asset" : "Asset",
            balance: r.net_balance,
          })),
        },
        {
          sheetName: isAr ? "سجل الحركات" : "Lifecycle Events",
          columns: [
            { key: "date", header: isAr ? "التاريخ" : "Date", width: 14 },
            { key: "asset", header: isAr ? "الأصل" : "Asset", width: 24 },
            { key: "type", header: isAr ? "نوع الحركة" : "Event", width: 16 },
            { key: "amount", header: isAr ? "المبلغ" : "Amount", width: 16 },
            { key: "nbv", header: isAr ? "القيمة الدفترية بعد" : "NBV After", width: 16 },
            { key: "je", header: isAr ? "رقم القيد" : "Journal #", width: 18 },
          ],
          rows: snapshot.events.map((ev) => {
            const a = assetById.get(ev.fixed_asset_id);
            return {
              date: ev.event_date,
              asset: a ? `${a.asset_code} - ${a.name_ar}` : ev.fixed_asset_id,
              type: ev.event_type,
              amount: ev.amount_base,
              nbv: ev.nbv_after,
              je: ev.journal_entry_id
                ? snapshot.journalNumberById[ev.journal_entry_id] ??
                ev.reference_number ??
                ""
                : ev.reference_number ?? "",
            };
          }),
        },
      ],
    });
  }

  function handleExportPdf() {
    if (!activeCompany) return;
    exportBrandedPdfDocument({
      title: isAr
        ? "تقرير سجل الأصول الثابتة والإهلاك (IAS 16)"
        : "Fixed Assets & Depreciation Register (IAS 16)",
      subtitle: isAr
        ? `إجمالي الأصول: ${filteredAssets.length} | صافي القيمة الدفترية: ${formatDisplayAmount(snapshot.reconciliation.subLedgerNetBookValue, 2)} ${currency}`
        : `Total Assets: ${filteredAssets.length} | Net Book Value: ${formatDisplayAmount(snapshot.reconciliation.subLedgerNetBookValue, 2)} ${currency}`,
      companyName: getLocalizedName(activeCompany, locale),
      companyCode: activeCompany.code,
      currency,
      locale,
      tables: [
        {
          sectionTitle: isAr ? "كشف الأصول الثابتة" : "Fixed Assets Schedule",
          columns: [
            { key: "code", header: isAr ? "الكود" : "Code", mono: true },
            { key: "name", header: isAr ? "اسم الأصل" : "Asset Name" },
            { key: "method", header: isAr ? "الإهلاك" : "Method" },
            { key: "cost", header: isAr ? "التكلفة" : "Cost", align: "end", mono: true },
            { key: "dep", header: isAr ? "مجمع الإهلاك" : "Acc. Dep.", align: "end", mono: true },
            { key: "imp", header: isAr ? "الاضمحلال" : "Impairment", align: "end", mono: true },
            { key: "nbv", header: isAr ? "صافي القيمة" : "NBV", align: "end", mono: true },
          ],
          rows: filteredAssets.map((a) => ({
            code: a.asset_code,
            name: isAr ? a.name_ar : a.name_en,
            method: isAr
              ? METHOD_LABELS[a.depreciation_method].ar
              : METHOD_LABELS[a.depreciation_method].en,
            cost: formatDisplayAmount(a.acquisition_cost, 2),
            dep: formatDisplayAmount(a.accumulated_depreciation, 2),
            imp: formatDisplayAmount(a.accumulated_impairment, 2),
            nbv: formatDisplayAmount(a.net_book_value, 2),
          })),
          footerRow: {
            code: "",
            name: isAr ? "إجمالي الأصول النشطة" : "Active Sub-Ledger Totals",
            method: "",
            cost: formatDisplayAmount(snapshot.reconciliation.subLedgerGrossCost, 2),
            dep: formatDisplayAmount(snapshot.reconciliation.subLedgerAccumulatedCharge, 2),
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
                ? "يرجى اختيار أو تأسيس شركة أولاً لتشغيل موديول الأصول الثابتة"
                : "Select or Create a Company First to Access Fixed Assets"}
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
            <Badge variant="default" className="font-mono">
              IAS 16 • PPE (1101)
            </Badge>
            <Badge variant="secondary" className="font-mono">
              {activeCompany.code} • {currency}
            </Badge>
            <Badge variant={rec.isReconciled ? "success" : "warning"}>
              {rec.isReconciled
                ? isAr
                  ? "متطابق 100% مع الأستاذ العام (1101)"
                  : "100% Reconciled to GL (1101)"
                : isAr
                  ? `فرق مطابقة مع الأستاذ: ${formatDisplayAmount(rec.nbvVariance, 2)}`
                  : `GL Variance: ${formatDisplayAmount(rec.nbvVariance, 2)}`}
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <Building2 className="h-6 w-6 text-orange-600" />
            <span>
              {isAr
                ? `إدارة الأصول الثابتة والإهلاك — ${getLocalizedName(activeCompany, locale)}`
                : `Fixed Assets & Depreciation (IAS 16) — ${getLocalizedName(activeCompany, locale)}`}
            </span>
          </h1>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "سجل مركزي للأراضي والمباني والآلات والسيارات والأجهزة، إهلاك آلي (قسط ثابت / متناقص / وحدات إنتاج)، اختبار اضمحلال IAS 36، واستبعاد بقيود يومية متوازنة بدقة BigInt."
              : "Central PPE register with automated monthly depreciation (Straight-Line, Declining Balance, Units of Production), IAS 36 impairment, and disposal derecognition linked directly to GL."}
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
              onClick={() => setActiveTab("add-asset")}
              className="gap-1.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>{isAr ? "رسملة أصل ثابت جديد" : "Register Fixed Asset"}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Resilient Migration Banner if 0006 hasn't been executed in Supabase yet */}
      {!snapshot.tablesReady && (
        <AssetsMigrationBanner migrationSql={snapshot.migrationSql} />
      )}

      {/* Feedback Alert */}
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
                ? "تم تنفيذ العملية بنجاح"
                : "Operation Completed"
              : isAr
                ? "تنبيه محاسبي"
                : "Accounting Alert"}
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
              {isAr ? "إجمالي التكلفة التاريخية (السجل / الأستاذ)" : "Gross Historical Cost (Sub-Ledger / GL)"}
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
              GL (1101*): {formatDisplayAmount(rec.glGrossCost, 2)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground">
              {isAr ? "مجمع الإهلاك المتراكم (110109)" : "Accumulated Depreciation (110109)"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-amber-700">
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
              {isAr ? "مجمع خسائر الاضمحلال (110110)" : "Accumulated Impairment (110110)"}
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
            <p className="text-[11px] text-muted-foreground font-mono">
              GL: ({formatDisplayAmount(rec.glAccumulatedImpairment, 2)})
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200/80 bg-emerald-50/30">
          <CardContent className="p-5 space-y-1">
            <p className="text-xs font-semibold text-emerald-900">
              {isAr ? "صافي القيمة الدفترية (Net Book Value)" : "Net Carrying Amount (NBV)"}
            </p>
            <p className="font-mono text-2xl font-extrabold tabular-nums text-emerald-700">
              {formatDisplayAmount(
                snapshot.tablesReady ? rec.subLedgerNetBookValue : rec.glNetBookValue,
                2
              )}{" "}
              <span className="text-xs font-semibold text-emerald-700/70">
                {currency}
              </span>
            </p>
            <p className="text-[11px] text-emerald-800/80">
              {isAr
                ? `${activeAssets.length} أصل نشط • ${snapshot.assets.length} إجمالي السجل`
                : `${activeAssets.length} active • ${snapshot.assets.length} registered`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Workspace Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-6"
      >
        <TabsList className="flex flex-wrap h-auto gap-1 bg-muted/70 p-1.5">
          <TabsTrigger value="register" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? `سجل الأصول الثابتة (${snapshot.assets.length})`
                : `Asset Register (${snapshot.assets.length})`}
            </span>
          </TabsTrigger>
          <TabsTrigger value="add-asset" className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>{isAr ? "إضافة / رسملة أصل" : "Capitalize Asset"}</span>
          </TabsTrigger>
          <TabsTrigger value="depreciation" className="gap-1.5 text-xs">
            <Play className="h-3.5 w-3.5" />
            <span>{isAr ? "تشغيل الإهلاك الدوري" : "Monthly Depreciation Run"}</span>
          </TabsTrigger>
          <TabsTrigger value="schedule-actions" className="gap-1.5 text-xs">
            <Calculator className="h-3.5 w-3.5" />
            <span>
              {isAr
                ? "جدول الإهلاك والاضمحلال والاستبعاد"
                : "Schedule, Impairment & Disposal"}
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
            TAB 1: FIXED ASSETS REGISTER
        =================================================================== */}
        <TabsContent value="register" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {isAr
                      ? `سجل الأصول الثابتة التفصيلي (${filteredAssets.length})`
                      : `Fixed Assets Sub-Ledger Register (${filteredAssets.length})`}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "متابعة التكلفة التاريخية ومجمع الإهلاك والاضمحلال وصافي القيمة الدفترية ومراكز التكلفة والعهدة لكل أصل."
                      : "Track original cost, accumulated depreciation, IAS 36 impairment, net book value, and custody per asset."}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {isAr ? "كل فئات الأصول (1101)" : "All Categories"}
                    </option>
                    {(
                      Object.keys(
                        FIXED_ASSET_CATEGORY_DEFAULTS
                      ) as FixedAssetCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {FIXED_ASSET_CATEGORY_DEFAULTS[cat].code} —{" "}
                        {isAr
                          ? FIXED_ASSET_CATEGORY_DEFAULTS[cat].label_ar
                          : FIXED_ASSET_CATEGORY_DEFAULTS[cat].label_en}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="all">
                      {isAr ? "كل الحالات" : "All Statuses"}
                    </option>
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {isAr ? v.ar : v.en}
                      </option>
                    ))}
                  </select>
                  <div className="relative w-52">
                    <Search className="h-4 w-4 text-muted-foreground absolute top-2.5 start-3" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        isAr ? "بحث بالكود، الاسم، العهدة..." : "Search assets..."
                      }
                      className="ps-9 text-xs"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredAssets.length === 0 ? (
                <div className="rounded-xl border border-dashed p-10 text-center space-y-3">
                  <Building2 className="h-9 w-9 mx-auto text-slate-300" />
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    {snapshot.tablesReady
                      ? isAr
                        ? "لا توجد أصول ثابتة مسجلة حالياً. ابدأ بإضافة ورسملة أول أصل ثابت ليتم ربطه آلياً بحسابات 1101 وجدولة إهلاكه الشهري."
                        : "No fixed assets registered yet. Capitalize your first fixed asset to link it to GL 1101 and automate depreciation."
                      : isAr
                        ? "فعّل جداول الترحيل (Migration 0006) أعلاه لبدء تسجيل الأصول، أو استخدم تبويب «جدول الإهلاك والمحاكاة» و«مطابقة الأستاذ العام» مباشرة الآن."
                        : "Run Migration 0006 above to persist fixed assets, or explore the Depreciation Simulator & Live GL Reconciliation tabs right now."}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {canManageAssets && snapshot.tablesReady && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setActiveTab("add-asset")}
                      >
                        <Plus className="h-4 w-4" />
                        <span>
                          {isAr ? "إضافة أصل ثابت الآن" : "Register Fixed Asset"}
                        </span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setActiveTab("schedule-actions")}
                    >
                      <Calculator className="h-4 w-4" />
                      <span>
                        {isAr ? "فتح حاسبة وجدول الإهلاك" : "Open Depreciation Calculator"}
                      </span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-muted/60 border-b text-muted-foreground">
                      <tr>
                        <th className="py-2.5 px-3 text-start">
                          {isAr ? "كود الأصل" : "Code"}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {isAr ? "الأصل والفئة والعهدة" : "Asset & Category"}
                        </th>
                        <th className="py-2.5 px-3 text-start">
                          {isAr ? "الإهلاك والعمر" : "Method & Life"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {isAr ? "التكلفة" : "Cost"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {isAr ? "مجمع الإهلاك" : "Acc. Dep."}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {isAr ? "صافي الدفترية (NBV)" : "Net Book Value"}
                        </th>
                        <th className="py-2.5 px-3 text-center">
                          {isAr ? "الحالة" : "Status"}
                        </th>
                        <th className="py-2.5 px-3 text-end">
                          {isAr ? "إجراءات" : "Actions"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredAssets.map((a) => {
                        const catMeta = FIXED_ASSET_CATEGORY_DEFAULTS[a.category];
                        const st = STATUS_META[a.status] ?? STATUS_META.active;
                        const costBig = parseDecimalToBigInt(
                          a.acquisition_cost,
                          MONEY_DECIMALS
                        );
                        const depBig = parseDecimalToBigInt(
                          a.accumulated_depreciation,
                          MONEY_DECIMALS
                        );
                        const depPct =
                          costBig > 0n
                            ? Math.min(100, Number((depBig * 100n) / costBig))
                            : 0;

                        return (
                          <tr key={a.id} className="hover:bg-muted/20">
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-primary">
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
                                <span>
                                  {catMeta.code} • {isAr ? catMeta.label_ar : catMeta.label_en}
                                </span>
                                {a.custodian_name && (
                                  <span>• {isAr ? "عهدة:" : "Custodian:"} {a.custodian_name}</span>
                                )}
                                {a.location && <span>• {a.location}</span>}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <Badge variant="outline" className="text-[10px]">
                                {isAr
                                  ? METHOD_LABELS[a.depreciation_method].ar
                                  : METHOD_LABELS[a.depreciation_method].en}
                              </Badge>
                              <div className="text-[10px] text-muted-foreground mt-1">
                                {a.depreciation_method === "non_depreciable"
                                  ? isAr
                                    ? "غير خاضع للإهلاك"
                                    : "Non-depreciable"
                                  : isAr
                                    ? `${a.useful_life_months} شهراً (${depPct}% مهلك)`
                                    : `${a.useful_life_months} mo (${depPct}% dep.)`}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums">
                              {formatDisplayAmount(a.acquisition_cost, 2)}
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums text-amber-700">
                              {formatDisplayAmount(a.accumulated_depreciation, 2)}
                              {parseDecimalToBigInt(a.accumulated_impairment, MONEY_DECIMALS) > 0n && (
                                <div className="text-[10px] text-rose-600">
                                  {isAr ? "اضمحلال:" : "Imp:"}{" "}
                                  {formatDisplayAmount(a.accumulated_impairment, 2)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-end font-mono tabular-nums font-bold text-emerald-700">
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
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => {
                                    setSelectedScheduleAssetId(a.id);
                                    setImpAssetId(a.id);
                                    setDispAssetId(a.id);
                                    setActiveTab("schedule-actions");
                                  }}
                                >
                                  <Calculator className="h-3.5 w-3.5" />
                                </Button>
                                {canManageAssets && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={isSubmitting}
                                    className="h-7 px-2 text-slate-400 hover:text-destructive"
                                    title={isAr ? "حذف (فقط إذا لم يرحّل)" : "Delete unposted"}
                                    onClick={async () => {
                                      if (
                                        !window.confirm(
                                          isAr
                                            ? `حذف الأصل (${a.asset_code})؟`
                                            : `Delete asset (${a.asset_code})?`
                                        )
                                      )
                                        return;
                                      setIsSubmitting(true);
                                      try {
                                        const res = await deleteFixedAssetAction(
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
            TAB 2: REGISTER & CAPITALIZE FIXED ASSET
        =================================================================== */}
        <TabsContent value="add-asset">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "تسجيل ورسملة أصل ثابت جديد (IAS 16)"
                  : "Register & Capitalize Fixed Asset (IAS 16)"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "يتم ربط الفئة تلقائياً بحسابها القياسي في شجرة الحسابات النهائية (110101–110108) ومجمع الإهلاك (110109) ومصروف الإهلاك (550101–550107)."
                  : "Automatically maps each PPE category to Final Approved COA accounts (110101–110108), Accumulated Depreciation (110109), and Depreciation Expense (550101–550107)."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateAsset} className="space-y-5">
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
                    <Label className="text-xs">{isAr ? "فئة الأصل الثابت" : "Asset Category"}</Label>
                    <select
                      value={category}
                      onChange={(e) =>
                        handleCategoryChange(e.target.value as FixedAssetCategory)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      {(
                        Object.keys(
                          FIXED_ASSET_CATEGORY_DEFAULTS
                        ) as FixedAssetCategory[]
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {FIXED_ASSET_CATEGORY_DEFAULTS[cat].code} —{" "}
                          {isAr
                            ? FIXED_ASSET_CATEGORY_DEFAULTS[cat].label_ar
                            : FIXED_ASSET_CATEGORY_DEFAULTS[cat].label_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "اسم الأصل (عربي) *" : "Asset Name (AR) *"}</Label>
                    <Input
                      required
                      dir="rtl"
                      placeholder={isAr ? "ماكينة طباعة صناعية خط 1" : "Industrial Printer Line 1"}
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "اسم الأصل (English — اختياري)" : "Asset Name (EN — Optional)"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="Industrial Printer Line 1"
                      value={nameEn}
                      onChange={(e) => setNameEn(e.target.value)}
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
                    <Label className="text-xs">{isAr ? "تاريخ الجاهزية للاستخدام (بدء الإهلاك)" : "Available-for-Use Date"}</Label>
                    <Input
                      type="date"
                      dir="ltr"
                      required
                      value={availableDate}
                      onChange={(e) => setAvailableDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? `تكلفة الاقتناء (${currency})` : `Acquisition Cost (${currency})`}</Label>
                    <Input
                      dir="ltr"
                      required
                      value={acquisitionCost}
                      onChange={(e) => setAcquisitionCost(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? `القيمة التخريدية / المتبقية (${currency})` : `Salvage / Residual Value (${currency})`}</Label>
                    <Input
                      dir="ltr"
                      value={salvageValue}
                      onChange={(e) => setSalvageValue(e.target.value)}
                      className="font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "طريقة الإهلاك (IAS 16)" : "Depreciation Method"}</Label>
                    <select
                      disabled={category === "land"}
                      value={category === "land" ? "non_depreciable" : depMethod}
                      onChange={(e) =>
                        setDepMethod(e.target.value as FixedAssetDepreciationMethod)
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="straight_line">{isAr ? "القسط الثابت (Straight-Line)" : "Straight-Line"}</option>
                      <option value="declining_balance">{isAr ? "الرصيد المتناقص (Declining Balance)" : "Declining Balance"}</option>
                      <option value="units_of_production">{isAr ? "وحدات الإنتاج (Units of Production)" : "Units of Production"}</option>
                      <option value="non_depreciable">{isAr ? "غير قابل للإهلاك (الأراضي)" : "Non-Depreciable (Land)"}</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "العمر الإنتاجي (بالأشهر)" : "Useful Life (Months)"}</Label>
                    <Input
                      type="number"
                      min={0}
                      max={1200}
                      disabled={category === "land" || depMethod === "non_depreciable"}
                      value={usefulLifeMonths}
                      onChange={(e) => setUsefulLifeMonths(Number(e.target.value))}
                      className="font-mono"
                    />
                  </div>

                  {depMethod === "declining_balance" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">{isAr ? "معدل الإهلاك المتناقص السنوي (%)" : "Annual Declining Rate (%)"}</Label>
                      <Input
                        dir="ltr"
                        value={decliningRatePct}
                        onChange={(e) => setDecliningRatePct(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                  )}

                  {depMethod === "units_of_production" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs">{isAr ? "إجمالي الوحدات المتوقعة" : "Total Expected Units"}</Label>
                      <Input
                        dir="ltr"
                        value={totalExpectedUnits}
                        onChange={(e) => setTotalExpectedUnits(e.target.value)}
                        className="font-mono"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "الرقم التسلسلي / الباركود" : "Serial / Asset Tag"}</Label>
                    <Input
                      dir="ltr"
                      placeholder="SN-2026-001"
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "الموقع / الموظف المستلم (العهدة)" : "Custodian / Location"}</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <Input
                        placeholder={isAr ? "العهدة" : "Custodian"}
                        value={custodianName}
                        onChange={(e) => setCustodianName(e.target.value)}
                      />
                      <Input
                        placeholder={isAr ? "الموقع" : "Location"}
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Organizational & Cost Dimensions */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 rounded-xl border bg-muted/20 p-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "الفرع" : "Branch"}</Label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="">—</option>
                      {snapshot.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} - {getLocalizedName(b, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "الإدارة / القسم" : "Department"}</Label>
                    <select
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="">—</option>
                      {snapshot.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} - {getLocalizedName(d, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "مركز التكلفة (لتحميل الإهلاك)" : "Cost Center"}</Label>
                    <select
                      value={costCenterId}
                      onChange={(e) => setCostCenterId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                    >
                      <option value="">—</option>
                      {snapshot.costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code} - {getLocalizedName(cc, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{isAr ? "المشروع / المورد" : "Project / Supplier"}</Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={projectId}
                        onChange={(e) => setProjectId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">{isAr ? "مشروع —" : "Project —"}</option>
                        {snapshot.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code}
                          </option>
                        ))}
                      </select>
                      <select
                        value={supplierId}
                        onChange={(e) => setSupplierId(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                      >
                        <option value="">{isAr ? "مورد —" : "Supplier —"}</option>
                        {snapshot.suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} - {isAr ? s.name_ar : s.name_en}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* GL Account Mapping */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 rounded-xl border bg-slate-50/70 p-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب الأصل الثابت (1101xx) *" : "Fixed Asset GL Account *"}
                    </Label>
                    <select
                      required
                      value={assetAccountId}
                      onChange={(e) => setAssetAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {ppeCostAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {formatBilingualAccountOption(a, locale)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب مجمع الإهلاك (110109)" : "Accumulated Depreciation Account"}
                    </Label>
                    <select
                      value={accumDepAccountId}
                      onChange={(e) => setAccumDepAccountId(e.target.value)}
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
                      {isAr ? "حساب مصروف الإهلاك (550101–550107)" : "Depreciation Expense Account"}
                    </Label>
                    <select
                      value={depExpAccountId}
                      onChange={(e) => setDepExpAccountId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="">—</option>
                      {postableAccounts
                        .filter(
                          (a) =>
                            a.account_class === "expense" ||
                            a.account_class === "cogs"
                        )
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {formatBilingualAccountOption(a, locale)}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {isAr ? "حساب مجمع الاضمحلال (110110)" : "Accumulated Impairment Account"}
                    </Label>
                    <select
                      value={impairmentContraId}
                      onChange={(e) => setImpairmentContraId(e.target.value)}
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
                </div>

                {/* Optional Automatic Acquisition GL Entry */}
                <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4 space-y-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={postAcqJournal}
                      onChange={(e) => setPostAcqJournal(e.target.checked)}
                    />
                    <span>
                      {isAr
                        ? "ترحيل قيد الرسملة والاقتناء آلياً للأستاذ العام (مدين: الأصل 1101xx / دائن: البنك أو المورد)"
                        : "Auto-Post Acquisition Capitalization Journal Entry to General Ledger (DR Asset / CR Funding)"}
                    </span>
                  </label>
                  {postAcqJournal && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {isAr ? "الطرف الدائن (البنك / الصندوق / المورد)" : "Credit Funding Account (Bank / Cash / AP)"}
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
                        <Label className="text-xs">
                          {isAr ? "الفترة المحاسبية المفتوحة" : "Open Fiscal Period"}
                        </Label>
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

                {/* Live Summary + Submit */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
                  <div className="text-xs text-muted-foreground">
                    {isAr ? "قسط الإهلاك الشهري المبدئي المتوقع:" : "Estimated Initial Monthly Depreciation:"}{" "}
                    <span className="font-mono font-bold text-primary text-sm">
                      {formatDisplayAmount(formMonthlyPreview, 2)} {currency}
                    </span>
                  </div>
                  <Button
                    type="submit"
                    disabled={!canManageAssets || !snapshot.tablesReady || isSubmitting}
                    className="gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>
                      {isAr
                        ? postAcqJournal
                          ? "حفظ الأصل وترحيل قيد الرسملة"
                          : "حفظ الأصل في السجل الفرعي"
                        : postAcqJournal
                          ? "Register Asset & Post GL Journal"
                          : "Save Fixed Asset"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===================================================================
            TAB 3: MONTHLY BATCH DEPRECIATION RUN
        =================================================================== */}
        <TabsContent value="depreciation" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "تشغيل وترحيل قيد الإهلاك الشهري المجمّع (Batch Depreciation Run)"
                  : "Monthly Fixed Assets Depreciation Run"}
              </CardTitle>
              <CardDescription className="text-xs">
                {isAr
                  ? "يحسب النظام قسط الإهلاك الدقيق لكل أصل نشط باستخدام BigInt، يمنع تكرار إهلاك نفس الفترة تلقائياً، ويرحّل قيداً متوازناً (مدين: مصروف الإهلاك على مركز التكلفة / دائن: مجمع الإهلاك 110190)."
                  : "Computes exact BigInt depreciation per active asset, blocks duplicate period runs, and posts a balanced GL entry by Cost Center."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border bg-muted/20 p-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">{isAr ? "الفترة المحاسبية المفتوحة" : "Open Fiscal Period"}</Label>
                  <select
                    value={depPeriodId}
                    onChange={(e) => {
                      setDepPeriodId(e.target.value);
                      const p = openPeriods.find((x) => x.id === e.target.value);
                      if (p) setDepPostingDate(p.end_date);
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
                  <Label className="text-xs">{isAr ? "تاريخ قيد الإهلاك" : "Depreciation Posting Date"}</Label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={depPostingDate}
                    onChange={(e) => setDepPostingDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    disabled={
                      !canManageAssets ||
                      !snapshot.tablesReady ||
                      isSubmitting ||
                      parseDecimalToBigInt(totalBatchDep, MONEY_DECIMALS) <= 0n
                    }
                    onClick={handleRunDepreciation}
                    className="w-full gap-2"
                  >
                    <Play className="h-4 w-4" />
                    <span>
                      {isAr
                        ? `ترحيل قيد الإهلاك (${formatDisplayAmount(totalBatchDep, 2)} ${currency})`
                        : `Post Depreciation (${formatDisplayAmount(totalBatchDep, 2)} ${currency})`}
                    </span>
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-muted/60 border-b text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">{isAr ? "الأصل" : "Asset"}</th>
                      <th className="py-2 px-3 text-start">{isAr ? "الطريقة" : "Method"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية الحالية" : "Current NBV"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "وحدات الفترة (عند الحاجة)" : "Period Units"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "قسط الإهلاك" : "Period Charge"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية بعد الإهلاك" : "NBV After"}</th>
                      <th className="py-2 px-3 text-center">{isAr ? "الحالة للفترة" : "Period Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {depPreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          {isAr
                            ? "لا توجد أصول نشطة لحساب إهلاكها حالياً."
                            : "No active assets available for depreciation."}
                        </td>
                      </tr>
                    ) : (
                      depPreviewRows.map((row) => (
                        <tr key={row.asset.id}>
                          <td className="py-2 px-3 font-medium">
                            <span className="font-mono text-primary me-1.5">
                              {row.asset.asset_code}
                            </span>
                            {isAr ? row.asset.name_ar : row.asset.name_en}
                          </td>
                          <td className="py-2 px-3">
                            {isAr
                              ? METHOD_LABELS[row.asset.depreciation_method].ar
                              : METHOD_LABELS[row.asset.depreciation_method].en}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.asset.net_book_value, 2)}
                          </td>
                          <td className="py-2 px-3 text-end">
                            {row.asset.depreciation_method === "units_of_production" ? (
                              <Input
                                dir="ltr"
                                value={unitsInputs[row.asset.id] ?? ""}
                                onChange={(e) =>
                                  setUnitsInputs((prev) => ({
                                    ...prev,
                                    [row.asset.id]: e.target.value,
                                  }))
                                }
                                placeholder="0.0000"
                                className="h-7 w-24 ms-auto text-end font-mono text-xs"
                              />
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums font-bold text-amber-700">
                            {formatDisplayAmount(row.charge, 2)}
                          </td>
                          <td className="py-2 px-3 text-end font-mono tabular-nums">
                            {formatDisplayAmount(row.newNbv, 2)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            {row.alreadyDone ? (
                              <Badge variant="success" className="text-[10px]">
                                {isAr ? "تم الترحيل مسبقاً ✓" : "Already Posted ✓"}
                              </Badge>
                            ) : row.nonDep ? (
                              <Badge variant="outline" className="text-[10px]">
                                {isAr ? "أرض / لا يُهلك" : "Non-Depreciable"}
                              </Badge>
                            ) : row.notStarted ? (
                              <Badge variant="secondary" className="text-[10px]">
                                {isAr ? "قبل تاريخ الجاهزية" : "Not In Service Yet"}
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-[10px]">
                                {isAr ? "جاهز للترحيل" : "Ready to Post"}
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
            TAB 4: SCHEDULE + SIMULATOR + IAS 36 IMPAIRMENT + DISPOSAL
        =================================================================== */}
        <TabsContent value="schedule-actions" className="space-y-6">
          {/* Interactive Schedule & Simulator */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {isAr
                      ? "جدول الإهلاك التفصيلي وحاسبة المحاكاة (BigInt Exact Schedule)"
                      : "Depreciation Schedule & Exact BigInt Simulator"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {isAr
                      ? "استعرض الجدول الزمني الكامل لأي أصل مسجل أو جرّب محاكي الإهلاك الفوري للتخطيط المالي."
                      : "Inspect full monthly projection for any registered asset or run instant financial planning simulations."}
                  </CardDescription>
                </div>
                <select
                  value={selectedScheduleAssetId}
                  onChange={(e) => setSelectedScheduleAssetId(e.target.value)}
                  className="h-9 min-w-[260px] rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="simulator">
                    {isAr ? "★ محاكي حاسبة الإهلاك الفوري" : "★ Live Depreciation Simulator"}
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
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl border bg-muted/20 p-3.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "التكلفة" : "Cost"}</Label>
                    <Input dir="ltr" value={simCost} onChange={(e) => setSimCost(e.target.value)} className="h-8 font-mono text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "القيمة التخريدية" : "Salvage"}</Label>
                    <Input dir="ltr" value={simSalvage} onChange={(e) => setSimSalvage(e.target.value)} className="h-8 font-mono text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "العمر (شهر)" : "Months"}</Label>
                    <Input type="number" min={1} max={360} value={simLifeMonths} onChange={(e) => setSimLifeMonths(Number(e.target.value))} className="h-8 font-mono text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "الطريقة" : "Method"}</Label>
                    <select
                      value={simMethod}
                      onChange={(e) => setSimMethod(e.target.value as FixedAssetDepreciationMethod)}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="straight_line">{isAr ? "قسط ثابت" : "Straight-Line"}</option>
                      <option value="declining_balance">{isAr ? "رصيد متناقص" : "Declining"}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">{isAr ? "معدل المتناقص %" : "Declining %"}</Label>
                    <Input dir="ltr" disabled={simMethod !== "declining_balance"} value={simRate} onChange={(e) => setSimRate(e.target.value)} className="h-8 font-mono text-xs" />
                  </div>
                </div>
              )}

              <div className="overflow-x-auto max-h-[300px] overflow-y-auto rounded-xl border">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-card border-b text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">#</th>
                      <th className="py-2 px-3 text-start">{isAr ? "الشهر" : "Period"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية أول الشهر" : "Opening NBV"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "قسط الإهلاك" : "Depreciation"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "المجمع التراكمي" : "Accumulated"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفترية آخر الشهر" : "Closing NBV"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y font-mono tabular-nums">
                    {scheduleRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center font-sans text-muted-foreground">
                          {isAr ? "هذا الأصل غير قابل للإهلاك." : "Non-depreciable asset."}
                        </td>
                      </tr>
                    ) : (
                      scheduleRows.map((r) => (
                        <tr key={r.periodIndex} className="hover:bg-muted/20">
                          <td className="py-1.5 px-3 text-muted-foreground">{r.periodIndex}</td>
                          <td className="py-1.5 px-3">{r.periodLabel}</td>
                          <td className="py-1.5 px-3 text-end">{formatDisplayAmount(r.openingNbv, 2)}</td>
                          <td className="py-1.5 px-3 text-end text-amber-700 font-semibold">{formatDisplayAmount(r.chargeAmount, 2)}</td>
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

          {/* IAS 36 Impairment + IAS 16 Disposal Cards */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* IAS 36 Impairment */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-rose-700">
                  <ShieldAlert className="h-4 w-4" />
                  <CardTitle className="text-base">
                    {isAr ? "اختبار وإثبات اضمحلال الأصول الثابتة (IAS 36)" : "IAS 36 Impairment Test & Loss"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {isAr
                    ? "إذا كانت القيمة الاستردادية أقل من صافي القيمة الدفترية، يتم إثبات خسارة الاضمحلال بقيد آلي (مدين 630105 / دائن 110191)."
                    : "If Recoverable Amount < Carrying Amount, automatically posts Impairment Loss (DR 630105 / CR 110191)."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRecordImpairment} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الأصل الثابت" : "Fixed Asset"}</Label>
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
                      <Label className="text-xs">{isAr ? "الفترة المفتوحة" : "Fiscal Period"}</Label>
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
                      <Label className="text-xs">{isAr ? "تاريخ الاختبار" : "Test Date"}</Label>
                      <Input type="date" dir="ltr" value={impDate} onChange={(e) => setImpDate(e.target.value)} />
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
                      <Label className="text-xs">{isAr ? "مجمع الاضمحلال (110191)" : "Accum. Impairment GL"}</Label>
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
                    placeholder={isAr ? "ملاحظات تقييم القيمة الاستردادية..." : "Valuation basis / notes..."}
                    value={impNotes}
                    onChange={(e) => setImpNotes(e.target.value)}
                    className="text-xs"
                  />
                  {impPreview && (
                    <div className="rounded-lg border bg-muted/30 p-3 text-xs flex flex-wrap justify-between gap-2">
                      <span>
                        {isAr ? "الدفترية:" : "NBV:"} <strong className="font-mono">{formatDisplayAmount(impPreview.carryingAmountBefore, 2)}</strong>
                      </span>
                      <span className={impPreview.isImpaired ? "text-rose-700 font-bold" : "text-emerald-700 font-bold"}>
                        {impPreview.isImpaired
                          ? `${isAr ? "خسارة اضمحلال:" : "Loss:"} ${formatDisplayAmount(impPreview.impairmentLoss, 2)}`
                          : isAr
                            ? "لا يوجد اضمحلال ✓"
                            : "No Impairment ✓"}
                      </span>
                    </div>
                  )}
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    className="w-full"
                    disabled={!canManageAssets || !snapshot.tablesReady || !impAssetId || isSubmitting}
                  >
                    <TrendingDown className="h-4 w-4" />
                    <span>{isAr ? "تثبيت نتيجة اختبار الاضمحلال" : "Record IAS 36 Impairment Result"}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* IAS 16 Disposal / Sale / Write-off */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-orange-700">
                  <Wrench className="h-4 w-4" />
                  <CardTitle className="text-base">
                    {isAr ? "بيع أو تخريد واستبعاد أصل ثابت (IAS 16)" : "Fixed Asset Disposal / Sale / Write-Off"}
                  </CardTitle>
                </div>
                <CardDescription className="text-xs">
                  {isAr
                    ? "يقفل التكلفة الأصلية ومجمع الإهلاك والاضمحلال ويُثبت متحصلات البيع والربح (428901) أو الخسارة الرأسمالية (648901) في قيد واحد متوازن."
                    : "Derecognizes Cost, Accum. Depreciation & Impairment, and posts Cash/Bank proceeds plus Capital Gain (428901) or Loss (648901)."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleDisposeAsset} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-xs">{isAr ? "الأصل المراد استبعاده" : "Asset to Dispose"}</Label>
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
                      <Label className="text-xs">{isAr ? `قيمة البيع / المتحصلات (${currency})` : "Disposal Proceeds"}</Label>
                      <Input
                        dir="ltr"
                        disabled={dispIsWriteOff}
                        value={dispIsWriteOff ? "0.0000" : dispProceeds}
                        onChange={(e) => setDispProceeds(e.target.value)}
                        className="font-mono"
                      />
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
                      <Label className="text-xs">{isAr ? "حساب المتحصلات (البنك/الصندوق)" : "Proceeds Account"}</Label>
                      <select
                        disabled={dispIsWriteOff}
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
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dispIsWriteOff}
                      onChange={(e) => setDispIsWriteOff(e.target.checked)}
                    />
                    <span>{isAr ? "تخريد وإعدام بدون مقابل بيع (Write-Off)" : "Scrap / Write-Off (Zero Proceeds)"}</span>
                  </label>
                  <Input
                    placeholder={isAr ? "سبب الاستبعاد / رقم محضر البيع أو التخريد..." : "Disposal reason / reference..."}
                    value={dispNotes}
                    onChange={(e) => setDispNotes(e.target.value)}
                    className="text-xs"
                  />
                  {dispPreview && (
                    <div className="rounded-lg border bg-muted/30 p-3 text-xs flex flex-wrap justify-between gap-2">
                      <span>
                        {isAr ? "الدفترية:" : "NBV:"} <strong className="font-mono">{formatDisplayAmount(dispPreview.carryingAmountBeforeDisposal, 2)}</strong>
                      </span>
                      <span className={dispPreview.isGain ? "text-emerald-700 font-bold" : dispPreview.isLoss ? "text-rose-700 font-bold" : "font-bold"}>
                        {dispPreview.isGain
                          ? `${isAr ? "ربح رأسمالي:" : "Gain:"} +${formatDisplayAmount(dispPreview.gainOrLoss, 2)}`
                          : dispPreview.isLoss
                            ? `${isAr ? "خسارة رأسمالية:" : "Loss:"} ${formatDisplayAmount(dispPreview.gainOrLoss, 2)}`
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
                    <span>{isAr ? "اعتماد الاستبعاد وترحيل قيد الإقفال" : "Confirm Disposal & Post GL Entry"}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ===================================================================
            TAB 5: GL RECONCILIATION (1101*) & LIFECYCLE AUDIT LEDGER
        =================================================================== */}
        <TabsContent value="reconciliation" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {isAr
                  ? "مطابقة الدفتر الفرعي للأصول الثابتة مع الأستاذ العام (1101*)"
                  : "Fixed Assets Sub-Ledger vs. General Ledger (1101*) Reconciliation"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs border-collapse font-mono tabular-nums">
                  <thead className="bg-muted/60 border-b font-sans text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3 text-start">{isAr ? "البند" : "Component"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الدفتر الفرعي للأصول" : "Sub-Ledger"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الأستاذ العام (GL 1101*)" : "General Ledger"}</th>
                      <th className="py-2 px-3 text-end">{isAr ? "الفرق" : "Variance"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "التكلفة التاريخية (Gross Cost)" : "Gross Cost"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerGrossCost, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glGrossCost, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.grossCostVariance, 2)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "مجمع الإهلاك (110190)" : "Accumulated Depreciation"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerAccumulatedCharge, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glAccumulatedCharge, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.accumulatedChargeVariance, 2)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 font-sans font-medium">{isAr ? "مجمع الاضمحلال (110191)" : "Accumulated Impairment"}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.subLedgerAccumulatedImpairment, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.glAccumulatedImpairment, 2)}</td>
                      <td className="py-2 px-3 text-end">{formatDisplayAmount(rec.impairmentVariance, 2)}</td>
                    </tr>
                    <tr className="bg-primary/5 font-bold">
                      <td className="py-2.5 px-3 font-sans">{isAr ? "صافي القيمة الدفترية (NBV)" : "Net Book Value"}</td>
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
                    {isAr ? "تفصيل أرصدة حسابات الأستاذ العام (1101*)" : "Live General Ledger Account Balances (1101*)"}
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
                            <td className="py-1.5 px-3 font-mono text-primary">{g.account_code}</td>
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
                <History className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">
                  {isAr ? `سجل حركات دورة حياة الأصول (${snapshot.events.length})` : `Asset Lifecycle Events (${snapshot.events.length})`}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {snapshot.events.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  {isAr ? "لا توجد حركات مسجلة بعد." : "No asset events recorded yet."}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-muted/50 border-b text-muted-foreground">
                      <tr>
                        <th className="py-2 px-3 text-start">{isAr ? "التاريخ" : "Date"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "الأصل" : "Asset"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "الحركة" : "Event"}</th>
                        <th className="py-2 px-3 text-end">{isAr ? "المبلغ" : "Amount"}</th>
                        <th className="py-2 px-3 text-end">{isAr ? "الدفترية بعد" : "NBV After"}</th>
                        <th className="py-2 px-3 text-start">{isAr ? "رقم القيد" : "GL Journal"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {snapshot.events.map((ev) => {
                        const a = assetById.get(ev.fixed_asset_id);
                        return (
                          <tr key={ev.id}>
                            <td className="py-2 px-3 font-mono">{ev.event_date}</td>
                            <td className="py-2 px-3">
                              {a ? `${a.asset_code} — ${isAr ? a.name_ar : a.name_en}` : ev.fixed_asset_id}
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
                            <td className="py-2 px-3 font-mono text-primary">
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
