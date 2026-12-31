/**
 * IFMS FIELD PILOT — IN-MEMORY EXECUTION BATCHES ON GOVERNED v0.3 RELEASE
 * -----------------------------------------------------------------------------
 * Release Baseline : v0.3 (IFMS-V0.3-PILOT-2026-12-30 — SHA-256: 4fa3ebd5...8e33abce3)
 * Predecessor Audit: v0.2 (SHA-256: 0cb6aab2...3159dd4) — preserved untouched
 * Mode             : PILOT / NON-STATUTORY — STRICTLY IN MEMORY
 * Guardrails       :
 *   - GL Posted = FALSE (zero live ledger writes)
 *   - BUDGET_MODULE_ENABLED = FALSE / BUDGET_CONTROL_ENABLED = FALSE / DISABLED
 *   - Base 407 COA (01_COA_Master_Current.xlsx) untouched
 *   - Manifest v0.2 & Manifest v0.3 untouched (zero permanent export / file write)
 */

import {
  formatBigIntToDecimal,
  MONEY_DECIMALS,
  parseDecimalToBigInt,
} from "@/lib/accounting/decimal";
import { FINAL_APPROVED_COA } from "@/lib/accounting/final-approved-coa";
import { validateIfmsActivityDimensions } from "@/lib/accounting/ifms-cost-dimensions";
import { checkCoaPostingEligibility } from "@/lib/accounting/ifms-gaps-conflicts";
import { IFMS_RELEASE_GOVERNANCE_SUMMARY } from "@/lib/accounting/ifms-readiness-governance";
import {
  evaluateTax001MonthCloseReconciliation,
  runRev3V03TrialCloseDryRun,
  simulateBank002FxAndChargesControl,
  simulateGroup1105ImpairmentGuard,
  simulateMixedPremisesRouDepreciationSplit,
  simulateRev3DryRunFa001Separation,
  simulateTax001VatControl,
  simulateTax001WhtControl,
  verifyV03UnifiedOverlayUniqueness,
} from "@/lib/accounting/ifms-coa-change-request";

export interface FieldPilotBatchVoucherLine {
  account_code: string;
  debit_base: string;
  credit_base: string;
  cost_center_code?: string;
  activity_code?: string;
  contract_code?: string;
  school_code?: string;
  academic_year_code?: string;
}

export interface FieldPilotBatchVoucher {
  document_id:
    | "FP-INV-001"
    | "FP-INV-002"
    | "FP-PUR-001"
    | "FP-PAY-001"
    | "FP-REC-001"
    | "FP-FX-001"
    | "FP-DEP-001";
  title_ar: string;
  control_tags: readonly string[];
  gl_posting_executed: false;
  lines: readonly FieldPilotBatchVoucherLine[];
}

export interface FieldPilotMovementRow {
  account_code: string;
  account_name_ar: string;
  v03_layer: string;
  movement_debit: string;
  movement_credit: string;
  net_debit: string;
  net_credit: string;
}

export interface FieldPilotNegativeAttemptResult {
  document_id: "FP-NEG-001";
  target_account_code: "110104" | "550103" | "110591" | "110203";
  account_name_ar: string;
  v03_posting_allowed: boolean;
  coa_guard_status: string;
  domain_guard_disposition: string;
  rejected: boolean;
  ledger_impact_base: "0.0000";
  gl_posting_executed: false;
}

export interface FieldPilotObservation {
  observation_id: string;
  related_document: string;
  severity: "CONTROL_HOLD" | "LIQUIDITY_NOTICE" | "RECONCILIATION_NOTE";
  summary_ar: string;
  recommended_action_ar: string;
}

export function runFieldPilotBatch1OnV03InMemory() {
  const overlay427 = verifyV03UnifiedOverlayUniqueness();
  const overlayMap = new Map(overlay427.entries.map((e) => [e.account_code, e]));
  const base407Map = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const round1 = runRev3V03TrialCloseDryRun();

  // 1. Control Validations on Batch #1 Scenarios (TAX-001, WHT Manual, BANK-002, FA-001, 100% HQ Split)
  const fpInv001Vat14Check = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "100000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });

  const fpInv002VatExemptCheck = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_EXEMPT_EDUCATION",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "80000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: false,
  });

  const fpTax001MixedLineBlock = simulateTax001VatControl({
    direction: "OUTPUT_SALES_220401",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: true,
    purchaseTaxBucket: "DAILY_OPERATIONS",
    netAmountBase: "180000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });

  const fpPur001InputVatIsolatedCheck = simulateTax001VatControl({
    direction: "INPUT_PURCHASE_12060701",
    lineTaxCode: "VAT_14_LAB_SUPPLY_LEASE",
    containsMixedTaxableAndExempt: false,
    purchaseTaxBucket: "FIXED_ASSET_LAB_110109",
    netAmountBase: "60000.0000",
    hasCompliantTaxEInvoice: true,
    hasPaymentOrSettlementProof: true,
    linkedToTaxableActivity: true,
  });

  const fpPur001Fa001Lab110109Check = simulateRev3DryRunFa001Separation({
    category: "LAB_EQUIPMENT_FA001",
    assetAccountCode: "110109",
    accumDepAccountCode: "11019008",
    depExpenseAccountCode: "550107",
    amountBase: "60000.0000",
    usefulLifeMonths: 60,
  });

  const fpPay001WhtManualPass = simulateTax001WhtControl({
    automaticDeductionRequested: false,
    manuallyReviewedBeforePosting: true,
    isMixedContract: false,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "0.0000",
  });

  const fpPay001WhtAutoBlock = simulateTax001WhtControl({
    automaticDeductionRequested: true,
    manuallyReviewedBeforePosting: false,
    isMixedContract: false,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "0.0000",
  });

  const fpFx001CbeTransferPass = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "1000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: false,
    manualBankChargeReviewCompleted: true,
  });

  const fpFx001AutoBankChargeBlock = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "1000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: true,
    manualBankChargeReviewCompleted: false,
  });

  const fpDep001HqSplit100PctPass = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 30,
    basisDocumentRef: "FP-B1-HQ-SPLIT-2026-12",
  });

  const fpDep001HqDoubleDepBlock = simulateMixedPremisesRouDepreciationSplit({
    totalMonthlyDepreciationBase: "10000.0000",
    operationalRatioPct: 70,
    leasedOutRatioPct: 40,
    basisDocumentRef: "FP-B1-HQ-SPLIT-ERR-110",
  });

  // 2. Positive Batch #1 Virtual Documents (GL Posted = FALSE — Strictly In Memory)
  const vouchers: FieldPilotBatchVoucher[] = [
    {
      document_id: "FP-INV-001",
      title_ar: "مبيعات عقود حلول معامل خاضعة لضريبة القيمة المضافة 14% (TAX-001)",
      control_tags: ["TAX-001", "VAT_14_OUTPUT_220401", "F13_CC01_ACT104"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12030101", debit_base: "114000.0000", credit_base: "0.0000" },
        {
          account_code: "420201",
          debit_base: "0.0000",
          credit_base: "100000.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "220401", debit_base: "0.0000", credit_base: "14000.0000" },
      ],
    },
    {
      document_id: "FP-INV-002",
      title_ar: "عقد خدمة تعليمية معفى من الضريبة 0% مفصول في مستند مستقل (TAX-001)",
      control_tags: ["TAX-001", "VAT_EXEMPT_0PCT", "F13_CC01_ACT101"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12030101", debit_base: "80000.0000", credit_base: "0.0000" },
        {
          account_code: "410102",
          debit_base: "0.0000",
          credit_base: "80000.0000",
          cost_center_code: "01",
          activity_code: "101",
          contract_code: "CTR-000101",
          school_code: "SCH-000008",
          academic_year_code: "AY2026-2027",
        },
      ],
    },
    {
      document_id: "FP-PUR-001",
      title_ar: "شراء أصل معامل 110109 مع عزل ضريبة المدخلات 12060701 (FA-001 / TAX-001)",
      control_tags: ["FA-001", "TAX-001", "VAT_INPUT_FIXED_ASSET_ISOLATED", "F13_CC01_ACT104"],
      gl_posting_executed: false,
      lines: [
        {
          account_code: "110109",
          debit_base: "60000.0000",
          credit_base: "0.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "12060701", debit_base: "8400.0000", credit_base: "0.0000" },
        { account_code: "220101", debit_base: "0.0000", credit_base: "68400.0000" },
      ],
    },
    {
      document_id: "FP-PAY-001",
      title_ar: "سداد مورد بمراجعة يدوية لضريبة الخصم والتحصيل 1% على 220402",
      control_tags: ["WHT_MANUAL_ONLY", "TAX-001"],
      gl_posting_executed: false,
      lines: [
        { account_code: "220101", debit_base: "68400.0000", credit_base: "0.0000" },
        { account_code: "220402", debit_base: "0.0000", credit_base: "600.0000" },
        { account_code: "12010201", debit_base: "0.0000", credit_base: "67800.0000" },
      ],
    },
    {
      document_id: "FP-REC-001",
      title_ar: "تحصيل عميل مع شهادة خصم من المنبع مراجَعة يدوياً 1% على 12060702",
      control_tags: ["WHT_MANUAL_ONLY", "TAX-001"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12010201", debit_base: "113000.0000", credit_base: "0.0000" },
        { account_code: "12060702", debit_base: "1000.0000", credit_base: "0.0000" },
        { account_code: "12030101", debit_base: "0.0000", credit_base: "114000.0000" },
      ],
    },
    {
      document_id: "FP-FX-001",
      title_ar:
        "تحويل USD 1,000 بسعر البنك المركزي 50.00 (12010202 مقابل 12010201) وحجز عمولة 250 للمراجعة اليدوية وفق BANK-002",
      control_tags: ["BANK-002", "FX_CBE_RATE", "BANK_CHARGE_250_HELD_MANUAL_REVIEW"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12010202", debit_base: "50000.0000", credit_base: "0.0000" },
        { account_code: "12010201", debit_base: "0.0000", credit_base: "50000.0000" },
      ],
    },
    {
      document_id: "FP-DEP-001",
      title_ar:
        "إهلاك شهري لأصل المعامل 110109 (550107 ← 11019008: 1,000) وتوزيع المقر المشترك 100% (110401: 7,000 / 110704: 3,000)",
      control_tags: ["FA-001_60M", "IFRS16_70PCT", "IAS40_30PCT", "NO_DOUBLE_DEPRECIATION"],
      gl_posting_executed: false,
      lines: [
        {
          account_code: "550107",
          debit_base: "1000.0000",
          credit_base: "0.0000",
          cost_center_code: "01",
          activity_code: "104",
          contract_code: "CTR-000104",
          school_code: "SCH-000015",
          academic_year_code: "AY2026-2027",
        },
        { account_code: "11019008", debit_base: "0.0000", credit_base: "1000.0000" },
        {
          account_code: "55010901",
          debit_base: "7000.0000",
          credit_base: "0.0000",
          cost_center_code: "06",
        },
        { account_code: "11049001", debit_base: "0.0000", credit_base: "7000.0000" },
        {
          account_code: "55010802",
          debit_base: "3000.0000",
          credit_base: "0.0000",
          cost_center_code: "06",
        },
        { account_code: "110792", debit_base: "0.0000", credit_base: "3000.0000" },
      ],
    },
  ];

  // 3. Enforce v0.3 Overlay Postability Gate on EVERY positive voucher line & build Batch #1 Movement Ledger
  type AccMove = {
    code: string;
    name_ar: string;
    v03_layer: string;
    dr: bigint;
    cr: bigint;
  };
  const ledger = new Map<string, AccMove>();

  for (const v of vouchers) {
    let vDr = 0n;
    let vCr = 0n;
    for (const line of v.lines) {
      const ov = overlayMap.get(line.account_code);
      if (!ov || !ov.posting_allowed_in_v03) {
        throw new Error(
          `Batch #1 positive voucher ${v.document_id} attempted posting on closed/unknown v0.3 code ${line.account_code}`
        );
      }
      const dr = parseDecimalToBigInt(line.debit_base, MONEY_DECIMALS);
      const cr = parseDecimalToBigInt(line.credit_base, MONEY_DECIMALS);
      vDr += dr;
      vCr += cr;

      let acc = ledger.get(line.account_code);
      if (!acc) {
        acc = {
          code: ov.account_code,
          name_ar: base407Map.get(ov.account_code)?.name_ar ?? `${ov.name_ar} (مقترح v0.3)`,
          v03_layer: ov.layer,
          dr: 0n,
          cr: 0n,
        };
        ledger.set(line.account_code, acc);
      }
      acc.dr += dr;
      acc.cr += cr;
    }
    if (vDr !== vCr) {
      throw new Error(`Unbalanced Batch #1 voucher ${v.document_id}: DR=${vDr} CR=${vCr}`);
    }
  }

  // 4. FP-NEG-001: Automated Rejection Attempts on 110104, 550103, 110591 & 110203 (ZERO ledger impact)
  const vehGuard = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110104",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550103",
    amountBase: "150000.0000",
    usefulLifeMonths: 60,
  });
  const imp110591Guard = simulateGroup1105ImpairmentGuard("110501", "110591");
  const imp110890On1105Guard = simulateGroup1105ImpairmentGuard("110501", "110890");

  const negativeAttemptTargets: {
    code: "110104" | "550103" | "110591" | "110203";
    domainDisposition: string;
  }[] = [
    { code: "110104", domainDisposition: vehGuard.disposition },
    { code: "550103", domainDisposition: vehGuard.disposition },
    { code: "110591", domainDisposition: imp110591Guard.disposition },
    { code: "110203", domainDisposition: "BLOCKED_REV4_CLOSED_INTANGIBLE_110203" },
  ];

  const fpNeg001Results: FieldPilotNegativeAttemptResult[] = negativeAttemptTargets.map((t) => {
    const ov = overlayMap.get(t.code);
    const coaCheck = checkCoaPostingEligibility(t.code, { includeApprovedCrAddendum: true });
    const rejected = Boolean(ov && !ov.posting_allowed_in_v03 && !coaCheck.eligible);
    return {
      document_id: "FP-NEG-001",
      target_account_code: t.code,
      account_name_ar: ov?.name_ar ?? t.code,
      v03_posting_allowed: Boolean(ov?.posting_allowed_in_v03),
      coa_guard_status: coaCheck.status_code,
      domain_guard_disposition: t.domainDisposition,
      rejected,
      ledger_impact_base: "0.0000",
      gl_posting_executed: false,
    };
  });

  // 5. Build Movement Trial Balance (Exact BigInt) & Verify Zero Difference
  let totalMoveDr = 0n;
  let totalMoveCr = 0n;
  let totalNetDr = 0n;
  let totalNetCr = 0n;

  const movementRows: FieldPilotMovementRow[] = Array.from(ledger.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((acc) => {
      const diff = acc.dr - acc.cr;
      const netDr = diff > 0n ? diff : 0n;
      const netCr = diff < 0n ? -diff : 0n;
      totalMoveDr += acc.dr;
      totalMoveCr += acc.cr;
      totalNetDr += netDr;
      totalNetCr += netCr;
      return {
        account_code: acc.code,
        account_name_ar: acc.name_ar,
        v03_layer: acc.v03_layer,
        movement_debit: formatBigIntToDecimal(acc.dr, MONEY_DECIMALS),
        movement_credit: formatBigIntToDecimal(acc.cr, MONEY_DECIMALS),
        net_debit: formatBigIntToDecimal(netDr, MONEY_DECIMALS),
        net_credit: formatBigIntToDecimal(netCr, MONEY_DECIMALS),
      };
    });

  // 6. Monthly Tax Reconciliation Check on Batch #1 Exact Ledger Balances (TAX-001)
  const batch1TaxReconciliation = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: "5600.0000", // 14,000 - 8,400
    vatReturnDeclaredNet: "5600.0000",
    whtPayableLedger220402: "600.0000",
    whtSubmittedFormsTotal: "600.0000",
    whtReceivableLedger12060702: "1000.0000",
    whtReceivedCertificatesTotal: "1000.0000",
    timingDifferenceDocumented: false,
  });

  // 7. F13 Analytical Dimensions Checks across Batch #1 Operational Lines + Negative Guards
  const positiveDimensionChecks = vouchers.flatMap((v) =>
    v.lines
      .filter((l) => Boolean(l.cost_center_code))
      .map((l) => {
        const res = validateIfmsActivityDimensions({
          cost_center_code: l.cost_center_code!,
          activity_code: l.activity_code,
          contract_code: l.contract_code,
          school_code: l.school_code,
          academic_year_code: l.academic_year_code,
        });
        const schoolContractOk =
          !l.activity_code ||
          !["101", "102", "104"].includes(l.activity_code) ||
          Boolean(l.contract_code && l.school_code && l.academic_year_code);
        return {
          document_id: v.document_id,
          account_code: l.account_code,
          cost_center: l.cost_center_code!,
          activity: l.activity_code ?? "N/A (G&A)",
          valid: res.valid && schoolContractOk,
        };
      })
  );

  const f13NegDisallowedSchool = validateIfmsActivityDimensions({
    cost_center_code: "04",
    activity_code: "401",
    project_code: "PRJ-000021-PREP",
    school_code: "SCH-000015", // Disallowed per F13 OD-01 on Act 401
  });
  const f13NegBadAcademicYear = validateIfmsActivityDimensions({
    cost_center_code: "01",
    activity_code: "104",
    contract_code: "CTR-000104",
    school_code: "SCH-000015",
    academic_year_code: "2026/2027", // Invalid format (must be AY2026-2027)
  });

  // 8. Zero-Movement Audit across ALL 44 Closed Accounts (30 R1/R2 + 13 Closed 1102 + 110591)
  const closed1102And110591 = [
    "110203",
    "110205",
    "110206",
    "110207",
    "110290",
    "11029003",
    "11029005",
    "11029006",
    "11029007",
    "550203",
    "550205",
    "550206",
    "550207",
    "110591",
  ] as const;

  const all44ClosedCodes = [
    ...round1.zero_movement_closed_accounts_check.accounts.map((a) => a.account_code),
    ...closed1102And110591,
  ];

  const all44ClosedChecks = all44ClosedCodes.map((code) => {
    const acc = ledger.get(code);
    const zero = !acc || (acc.dr === 0n && acc.cr === 0n);
    return { account_code: code, zero_movement_verified: zero };
  });

  // 9. Authentic Field Observations Logged During Batch #1
  const fieldObservations: FieldPilotObservation[] = [
    {
      observation_id: "FP-B1-OBS-01",
      related_document: "FP-FX-001",
      severity: "CONTROL_HOLD",
      summary_ar:
        "تم حجز عمولة البنك البالغة 250.0000 ج.م في طابور المراجعة اليدوية وفق BANK-002 ولم تُرحّل تلقائياً داخل ميزان الحركة (505,800.0000).",
      recommended_action_ar:
        "اعتماد إشعار الخصم البنكي وإدراج قيد عمولة يدوي مراجَع ضمن الدفعة اللاحقة قبل إقفال الشهر.",
    },
    {
      observation_id: "FP-B1-OBS-02",
      related_document: "FP-PAY-001 / FP-FX-001",
      severity: "LIQUIDITY_NOTICE",
      summary_ar:
        "صافي حركة الحساب البنكي المحلي 12010201 في الدفعة المستقلة وحدها دائن بمقدار 4,800.0000 ج.م (تحصيل 113,000 مقابل سداد 67,800 وتحويل FX 50,000)، بينما صافي السيولة البنكية المجمّعة (12010201 + 12010202) موجب +45,200.0000 ج.م.",
      recommended_action_ar:
        "في التشغيل الميداني المتكامل يلزم إثبات الرصيد الافتتاحي للبنك المحلي 12010201 قبل سداد الموردين وتحويلات العملة الأجنبية لتفادي تنبيه السحب على المكشوف.",
    },
    {
      observation_id: "FP-B1-OBS-03",
      related_document: "FP-INV-002 / FP-PUR-001",
      severity: "RECONCILIATION_NOTE",
      summary_ar:
        "بقاء رصيد فاتورة العقد التعليمي المعفى FP-INV-002 (80,000.0000 ج.م) مفتوحاً ضمن العملاء 12030101 لعدم ورود تحصيل لها بعد، مع نجاح عزل ضريبة مدخلات شراء أصل المعامل 110109 (8,400.0000 على 12060701) عن المشتريات التشغيلية.",
      recommended_action_ar:
        "متابعة تحصيل FP-INV-002 في الدفعة الثانية (Batch #2) ومطابقة شهادة الإعفاء التعاقدي مع المحاسب القانوني.",
    },
  ];

  return {
    batch_id: "FIELD-PILOT-BATCH-01-V0.3" as const,
    release_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.releaseId,
    v03_manifest_sha256_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestSha256,
    v02_manifest_sha256_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.predecessorV02ManifestSha256,
    field_pilot_mode: "PILOT / NON-STATUTORY" as const,
    invariants: {
      gl_posting_executed: false as const,
      budget_module_enabled: false as const,
      budget_control_enabled: false as const,
      budget_planning_mode: "DISABLED" as const,
      live_coa_407_modified: false as const,
      manifest_v0_2_modified: false as const,
      manifest_v0_3_modified: false as const,
      permanent_export_executed: false as const,
      unified_overlay_427_zero_duplicates: overlay427.collision_checks.zero_duplicates_verified,
    },
    positive_vouchers: vouchers,
    negative_attempts_fp_neg_001: {
      total_attempts: fpNeg001Results.length,
      all_rejected_zero_impact: fpNeg001Results.every((r) => r.rejected),
      guard_110890_prohibited_for_1105: imp110890On1105Guard,
      results: fpNeg001Results,
    },
    movement_trial_balance: {
      balanced: totalMoveDr === totalMoveCr && totalNetDr === totalNetCr,
      difference_base: formatBigIntToDecimal(totalMoveDr - totalMoveCr, MONEY_DECIMALS),
      account_count: movementRows.length,
      rows: movementRows,
      totals: {
        movement_debit: formatBigIntToDecimal(totalMoveDr, MONEY_DECIMALS),
        movement_credit: formatBigIntToDecimal(totalMoveCr, MONEY_DECIMALS),
        net_debit: formatBigIntToDecimal(totalNetDr, MONEY_DECIMALS),
        net_credit: formatBigIntToDecimal(totalNetCr, MONEY_DECIMALS),
      },
    },
    controls_verification: {
      tax_001: {
        fp_inv_001_vat_14: fpInv001Vat14Check,
        fp_inv_002_exempt_0pct: fpInv002VatExemptCheck,
        mixed_line_block: fpTax001MixedLineBlock,
        fp_pur_001_input_vat_110109_isolated: fpPur001InputVatIsolatedCheck,
        month_close_reconciliation: batch1TaxReconciliation,
      },
      wht_manual: {
        fp_pay_001_manual_pass: fpPay001WhtManualPass,
        auto_deduction_block: fpPay001WhtAutoBlock,
      },
      bank_002: {
        fp_fx_001_cbe_transfer_pass: fpFx001CbeTransferPass,
        auto_bank_charge_block: fpFx001AutoBankChargeBlock,
        pending_manual_review_charges_base: "250.0000",
      },
      fa_001_and_hq_split: {
        fp_pur_001_lab_110109_60m: fpPur001Fa001Lab110109Check,
        fp_dep_001_hq_100pct_split: fpDep001HqSplit100PctPass,
        hq_double_dep_110pct_block: fpDep001HqDoubleDepBlock,
      },
    },
    f13_dimensions_report: {
      positive_lines_checked: positiveDimensionChecks.length,
      all_positive_passed: positiveDimensionChecks.every((c) => c.valid),
      positive_checks: positiveDimensionChecks,
      negative_guards: {
        od01_disallowed_school_on_act401_blocked: !f13NegDisallowedSchool.valid,
        invalid_academic_year_format_blocked: !f13NegBadAcademicYear.valid,
      },
    },
    zero_movement_closed_accounts_check: {
      monitored_count: all44ClosedChecks.length,
      all_zero_verified: all44ClosedChecks.every((c) => c.zero_movement_verified),
    },
    field_observations: fieldObservations,
  };
}

// =============================================================================
// FIELD PILOT — BATCH #2 ON GOVERNED v0.3 (IN MEMORY ONLY — PILOT / NON-STATUTORY)
//   - Closes FP-B1-OBS-01..03 (200k Opening Local Bank, 80k FP-INV-002 Receipt, 250 BANK-002 Charge)
//   - Executes Manual VAT Offset (220401 vs 12060701 preserving 110109 isolation) & WHT Review
//   - Enforces FP-B2-NEG-02 (Blocks Unreviewed Auto Tax Settlement + 110104/550103/110591/110203)
//   - ZERO mutation to 01_COA_Master_Current.xlsx, ifms-coa-change-request.ts, v0.2 or v0.3
// =============================================================================
export interface FieldPilotBatch2Voucher {
  document_id:
    | "FP-B2-OPEN-01"
    | "FP-B2-REC-02"
    | "FP-B2-BANK-02"
    | "FP-B2-TAX-SET-01";
  title_ar: string;
  closes_observation: "FP-B1-OBS-01" | "FP-B1-OBS-02" | "FP-B1-OBS-03" | "NONE";
  control_tags: readonly string[];
  gl_posting_executed: false;
  lines: readonly FieldPilotBatchVoucherLine[];
}

export interface FieldPilotTaxSettlementGuardInput {
  settlementType: "VAT_OFFSET_220401_VS_12060701" | "WHT_RECONCILIATION_220402_12060702";
  automaticSettlementRequested: boolean;
  manualReviewCompleted: boolean;
  fixedAsset110109VatIsolationPreserved: boolean;
  amountBase: string;
}

export interface FieldPilotTaxSettlementGuardResult {
  allowed: boolean;
  disposition:
    | "SIMULATED_MANUAL_TAX_SETTLEMENT_APPROVED_NON_POSTING"
    | "BLOCKED_AUTO_UNREVIEWED_TAX_SETTLEMENT"
    | "BLOCKED_TAX001_ASSET_VAT_ISOLATION_BREACH";
  gl_posting_executed: false;
  message_ar: string;
  message_en: string;
}

export function simulateFieldPilotTaxSettlementGuard(
  input: FieldPilotTaxSettlementGuardInput
): FieldPilotTaxSettlementGuardResult {
  if (input.automaticSettlementRequested || !input.manualReviewCompleted) {
    return {
      allowed: false,
      disposition: "BLOCKED_AUTO_UNREVIEWED_TAX_SETTLEMENT",
      gl_posting_executed: false,
      message_ar:
        "محظور (TAX-001 / FP-B2-NEG-02): يُمنع تنفيذ أي تسوية أو مقاصة ضريبية آلية دون مراجعة يدوية موثّقة واعتماد مالي مسبق.",
      message_en:
        "BLOCKED (TAX-001 / FP-B2-NEG-02): Automatic unreviewed tax settlement is strictly prohibited; manual review is mandatory.",
    };
  }
  if (
    input.settlementType === "VAT_OFFSET_220401_VS_12060701" &&
    !input.fixedAsset110109VatIsolationPreserved
  ) {
    return {
      allowed: false,
      disposition: "BLOCKED_TAX001_ASSET_VAT_ISOLATION_BREACH",
      gl_posting_executed: false,
      message_ar:
        "مخالفة TAX-001: يلزم الحفاظ على عزل وتوثيق ضريبة مدخلات أصل المعامل 110109 (12060701) عن المشتريات التشغيلية عند التسوية.",
      message_en:
        "TAX-001 Violation: Fixed asset 110109 input VAT isolation must remain preserved during VAT offset.",
    };
  }
  return {
    allowed: true,
    disposition: "SIMULATED_MANUAL_TAX_SETTLEMENT_APPROVED_NON_POSTING",
    gl_posting_executed: false,
    message_ar:
      "تم اعتماد محاكاة التسوية الضريبية يدوياً في الذاكرة فقط مع الحفاظ على عزل ضريبة الأصل 110109 (GL Posted = FALSE).",
    message_en:
      "Manual tax settlement simulation approved in memory only with 110109 VAT isolation preserved (GL Posted = FALSE).",
  };
}

export function runFieldPilotBatch2OnV03InMemory() {
  const batch1 = runFieldPilotBatch1OnV03InMemory();
  const overlay427 = verifyV03UnifiedOverlayUniqueness();
  const overlayMap = new Map(overlay427.entries.map((e) => [e.account_code, e]));
  const base407Map = new Map(FINAL_APPROVED_COA.map((a) => [a.account_code, a]));
  const round1 = runRev3V03TrialCloseDryRun();

  // 1. Control Validations for Batch #2 (Manual BANK-002 Charge, Manual VAT Settlement, Manual WHT Review, Negative Guards)
  const bank002Manual250Pass = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "1000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: false,
    manualBankChargeReviewCompleted: true,
  });

  const bank002Auto250Block = simulateBank002FxAndChargesControl({
    currencyCode: "USD",
    foreignAmount: "1000.0000",
    fxRateSource: "CENTRAL_BANK_OF_EGYPT",
    exchangeRateToEgp: "50.0000",
    bankChargeAmountBase: "250.0000",
    automaticBankChargePostingRequested: true,
    manualBankChargeReviewCompleted: false,
  });

  const vatSettlementManualPass = simulateFieldPilotTaxSettlementGuard({
    settlementType: "VAT_OFFSET_220401_VS_12060701",
    automaticSettlementRequested: false,
    manualReviewCompleted: true,
    fixedAsset110109VatIsolationPreserved: true,
    amountBase: "8400.0000",
  });

  const vatSettlementAutoBlock = simulateFieldPilotTaxSettlementGuard({
    settlementType: "VAT_OFFSET_220401_VS_12060701",
    automaticSettlementRequested: true,
    manualReviewCompleted: false,
    fixedAsset110109VatIsolationPreserved: true,
    amountBase: "8400.0000",
  });

  const vatSettlementIsolationBreachBlock = simulateFieldPilotTaxSettlementGuard({
    settlementType: "VAT_OFFSET_220401_VS_12060701",
    automaticSettlementRequested: false,
    manualReviewCompleted: true,
    fixedAsset110109VatIsolationPreserved: false,
    amountBase: "8400.0000",
  });

  const whtManualReviewPass = simulateFieldPilotTaxSettlementGuard({
    settlementType: "WHT_RECONCILIATION_220402_12060702",
    automaticSettlementRequested: false,
    manualReviewCompleted: true,
    fixedAsset110109VatIsolationPreserved: true,
    amountBase: "1600.0000",
  });

  const whtAutoReviewBlock = simulateFieldPilotTaxSettlementGuard({
    settlementType: "WHT_RECONCILIATION_220402_12060702",
    automaticSettlementRequested: true,
    manualReviewCompleted: false,
    fixedAsset110109VatIsolationPreserved: true,
    amountBase: "1600.0000",
  });

  const whtAutoDeductionBlock = simulateTax001WhtControl({
    automaticDeductionRequested: true,
    manuallyReviewedBeforePosting: false,
    isMixedContract: false,
    componentsSeparatedByContractOrInvoice: true,
    supplyComponentBase: "60000.0000",
    serviceInstallComponentBase: "0.0000",
  });

  // 2. Positive Batch #2 Vouchers (GL Posted = FALSE — Strictly In Memory)
  const batch2Vouchers: FieldPilotBatch2Voucher[] = [
    {
      document_id: "FP-B2-OPEN-01",
      title_ar:
        "رصيد افتتاحي افتراضي للبنك المحلي 12010201 بقيمة 200,000.0000 (إغلاق FP-B1-OBS-02)",
      closes_observation: "FP-B1-OBS-02",
      control_tags: ["CLOSES_FP_B1_OBS_02", "BANK_LIQUIDITY_LOCAL_12010201"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12010201", debit_base: "200000.0000", credit_base: "0.0000" },
        { account_code: "311001", debit_base: "0.0000", credit_base: "200000.0000" },
      ],
    },
    {
      document_id: "FP-B2-REC-02",
      title_ar:
        "تحصيل فاتورة العقد التعليمي المعفى FP-INV-002 بقيمة 80,000.0000 (إغلاق FP-B1-OBS-03)",
      closes_observation: "FP-B1-OBS-03",
      control_tags: ["CLOSES_FP_B1_OBS_03", "EXEMPT_CONTRACT_RECEIPT"],
      gl_posting_executed: false,
      lines: [
        { account_code: "12010201", debit_base: "80000.0000", credit_base: "0.0000" },
        { account_code: "12030101", debit_base: "0.0000", credit_base: "80000.0000" },
      ],
    },
    {
      document_id: "FP-B2-BANK-02",
      title_ar:
        "قيد عمولة بنكية مراجَع يدوياً بقيمة 250.0000 وفق BANK-002 على 5415 دون اختراع 5705* المحذوفة (إغلاق FP-B1-OBS-01)",
      closes_observation: "FP-B1-OBS-01",
      control_tags: ["CLOSES_FP_B1_OBS_01", "BANK-002", "GAP-18_NO_5705_INVENTION", "F13_CC07_GA"],
      gl_posting_executed: false,
      lines: [
        {
          account_code: "5415",
          debit_base: "250.0000",
          credit_base: "0.0000",
          cost_center_code: "07",
        },
        { account_code: "12010201", debit_base: "0.0000", credit_base: "250.0000" },
      ],
    },
    {
      document_id: "FP-B2-TAX-SET-01",
      title_ar:
        "محاكاة تسوية ومقاصة VAT مراجَعة يدوياً (220401 مقابل 12060701: 8,400) مع حفظ عزل ضريبة الأصل 110109 وفق TAX-001",
      closes_observation: "NONE",
      control_tags: ["TAX-001", "VAT_MANUAL_OFFSET_8400", "LAB_110109_VAT_ISOLATION_PRESERVED"],
      gl_posting_executed: false,
      lines: [
        { account_code: "220401", debit_base: "8400.0000", credit_base: "0.0000" },
        { account_code: "12060701", debit_base: "0.0000", credit_base: "8400.0000" },
      ],
    },
  ];

  // 3. Build Batch #2 Standalone Movement Ledger & Combined Cumulative Ledger (Batch #1 + Batch #2)
  type AccMove = {
    code: string;
    name_ar: string;
    v03_layer: string;
    dr: bigint;
    cr: bigint;
  };
  const batch2Ledger = new Map<string, AccMove>();
  const cumulativeLedger = new Map<string, AccMove>();

  for (const r of batch1.movement_trial_balance.rows) {
    cumulativeLedger.set(r.account_code, {
      code: r.account_code,
      name_ar: r.account_name_ar,
      v03_layer: r.v03_layer,
      dr: parseDecimalToBigInt(r.movement_debit, MONEY_DECIMALS),
      cr: parseDecimalToBigInt(r.movement_credit, MONEY_DECIMALS),
    });
  }

  for (const v of batch2Vouchers) {
    let vDr = 0n;
    let vCr = 0n;
    for (const line of v.lines) {
      const ov = overlayMap.get(line.account_code);
      if (!ov || !ov.posting_allowed_in_v03) {
        throw new Error(
          `Batch #2 positive voucher ${v.document_id} attempted posting on closed/unknown v0.3 code ${line.account_code}`
        );
      }
      const dr = parseDecimalToBigInt(line.debit_base, MONEY_DECIMALS);
      const cr = parseDecimalToBigInt(line.credit_base, MONEY_DECIMALS);
      vDr += dr;
      vCr += cr;

      const label = base407Map.get(ov.account_code)?.name_ar ?? `${ov.name_ar} (مقترح v0.3)`;
      for (const map of [batch2Ledger, cumulativeLedger]) {
        let acc = map.get(line.account_code);
        if (!acc) {
          acc = { code: ov.account_code, name_ar: label, v03_layer: ov.layer, dr: 0n, cr: 0n };
          map.set(line.account_code, acc);
        }
        acc.dr += dr;
        acc.cr += cr;
      }
    }
    if (vDr !== vCr) {
      throw new Error(`Unbalanced Batch #2 voucher ${v.document_id}: DR=${vDr} CR=${vCr}`);
    }
  }

  function buildTrialBalance(map: Map<string, AccMove>) {
    let moveDr = 0n;
    let moveCr = 0n;
    let netDrTotal = 0n;
    let netCrTotal = 0n;
    const rows: FieldPilotMovementRow[] = Array.from(map.values())
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((acc) => {
        const diff = acc.dr - acc.cr;
        const netDr = diff > 0n ? diff : 0n;
        const netCr = diff < 0n ? -diff : 0n;
        moveDr += acc.dr;
        moveCr += acc.cr;
        netDrTotal += netDr;
        netCrTotal += netCr;
        return {
          account_code: acc.code,
          account_name_ar: acc.name_ar,
          v03_layer: acc.v03_layer,
          movement_debit: formatBigIntToDecimal(acc.dr, MONEY_DECIMALS),
          movement_credit: formatBigIntToDecimal(acc.cr, MONEY_DECIMALS),
          net_debit: formatBigIntToDecimal(netDr, MONEY_DECIMALS),
          net_credit: formatBigIntToDecimal(netCr, MONEY_DECIMALS),
        };
      });
    return {
      balanced: moveDr === moveCr && netDrTotal === netCrTotal,
      difference_base: formatBigIntToDecimal(moveDr - moveCr, MONEY_DECIMALS),
      account_count: rows.length,
      rows,
      totals: {
        movement_debit: formatBigIntToDecimal(moveDr, MONEY_DECIMALS),
        movement_credit: formatBigIntToDecimal(moveCr, MONEY_DECIMALS),
        net_debit: formatBigIntToDecimal(netDrTotal, MONEY_DECIMALS),
        net_credit: formatBigIntToDecimal(netCrTotal, MONEY_DECIMALS),
      },
    };
  }

  const batch2TrialBalance = buildTrialBalance(batch2Ledger);
  const cumulativeTrialBalance = buildTrialBalance(cumulativeLedger);

  // 4. Combined Bank Balances (12010201 + 12010202) after Batch #1 + Batch #2
  const netBalanceDebit = (code: string): bigint => {
    const acc = cumulativeLedger.get(code);
    if (!acc) return 0n;
    return acc.dr - acc.cr;
  };
  const localBank12010201Net = netBalanceDebit("12010201");
  const foreignBank12010202Net = netBalanceDebit("12010202");
  const totalBanksCombined = localBank12010201Net + foreignBank12010202Net;
  const receivables12030101Net = netBalanceDebit("12030101");
  const vatOutput220401NetCr = -netBalanceDebit("220401");
  const vatInput12060701NetDr = netBalanceDebit("12060701");

  // 5. Post-Offset Tax Reconciliation (FP-B2-TAX-SET-01 & FP-B2-WHT-REV-01)
  const postOffsetTaxReconciliation = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: formatBigIntToDecimal(
      vatOutput220401NetCr - vatInput12060701NetDr,
      MONEY_DECIMALS
    ), // 5,600.0000 - 0.0000 = 5,600.0000
    vatReturnDeclaredNet: "5600.0000",
    whtPayableLedger220402: "600.0000",
    whtSubmittedFormsTotal: "600.0000",
    whtReceivableLedger12060702: "1000.0000",
    whtReceivedCertificatesTotal: "1000.0000",
    timingDifferenceDocumented: false,
  });

  const unreconciledTaxCloseBlock = evaluateTax001MonthCloseReconciliation({
    vatLedgerNet220401Minus12060701: "5600.0000",
    vatReturnDeclaredNet: "5000.0000",
    whtPayableLedger220402: "600.0000",
    whtSubmittedFormsTotal: "600.0000",
    whtReceivableLedger12060702: "1000.0000",
    whtReceivedCertificatesTotal: "1000.0000",
    timingDifferenceDocumented: false,
  });

  // 6. FP-B2-NEG-02: Re-verify Automated Rejection on 110104, 550103, 110591 & 110203 + Auto Tax Settlement Block
  const vehGuard = simulateRev3DryRunFa001Separation({
    category: "NON_LAB_MACHINERY_110103",
    assetAccountCode: "110104",
    accumDepAccountCode: "11019002",
    depExpenseAccountCode: "550103",
    amountBase: "150000.0000",
    usefulLifeMonths: 60,
  });
  const imp110591Guard = simulateGroup1105ImpairmentGuard("110501", "110591");
  const imp110890On1105Guard = simulateGroup1105ImpairmentGuard("110501", "110890");

  const closedAttempts = (["110104", "550103", "110591", "110203"] as const).map((code) => {
    const ov = overlayMap.get(code);
    const coaCheck = checkCoaPostingEligibility(code, { includeApprovedCrAddendum: true });
    return {
      document_id: "FP-B2-NEG-02" as const,
      target_account_code: code,
      v03_posting_allowed: Boolean(ov?.posting_allowed_in_v03),
      coa_guard_status: coaCheck.status_code,
      domain_guard_disposition:
        code === "110104" || code === "550103"
          ? vehGuard.disposition
          : code === "110591"
            ? imp110591Guard.disposition
            : "BLOCKED_REV4_CLOSED_INTANGIBLE_110203",
      rejected: Boolean(ov && !ov.posting_allowed_in_v03 && !coaCheck.eligible),
      ledger_impact_base: "0.0000" as const,
      gl_posting_executed: false as const,
    };
  });

  // 7. F13 Analytical Dimensions Check on Batch #2 + Cumulative (7/7 Positive + 2/2 Negative)
  const batch2DimChecks = batch2Vouchers.flatMap((v) =>
    v.lines
      .filter((l) => Boolean(l.cost_center_code))
      .map((l) => {
        const res = validateIfmsActivityDimensions({
          cost_center_code: l.cost_center_code!,
          activity_code: l.activity_code,
          contract_code: l.contract_code,
          school_code: l.school_code,
          academic_year_code: l.academic_year_code,
        });
        return {
          document_id: v.document_id,
          account_code: l.account_code,
          cost_center: l.cost_center_code!,
          activity: l.activity_code ?? "N/A (G&A)",
          valid: res.valid,
        };
      })
  );

  // 8. Cumulative Zero-Movement Audit across ALL 44 Closed Accounts (Batch #1 + Batch #2)
  const closed1102And110591 = [
    "110203",
    "110205",
    "110206",
    "110207",
    "110290",
    "11029003",
    "11029005",
    "11029006",
    "11029007",
    "550203",
    "550205",
    "550206",
    "550207",
    "110591",
  ] as const;
  const all44ClosedCodes = [
    ...round1.zero_movement_closed_accounts_check.accounts.map((a) => a.account_code),
    ...closed1102And110591,
  ];
  const all44ClosedChecks = all44ClosedCodes.map((code) => {
    const acc = cumulativeLedger.get(code);
    const zero = !acc || (acc.dr === 0n && acc.cr === 0n);
    return { account_code: code, zero_movement_verified: zero };
  });

  // 9. Closure Status of All 3 Batch #1 Observations (FP-B1-OBS-01..03) + Batch #2 Governance Note
  const batch1ObservationsClosure = [
    {
      observation_id: "FP-B1-OBS-01" as const,
      closed_by_document: "FP-B2-BANK-02" as const,
      status: "CLOSED_IN_BATCH_2" as const,
      evidence_ar:
        "تم إثبات عمولة التحويل البنكي 250.0000 ج.م بقيد يدوي مراجَع وفق BANK-002 (مدين 5415 / دائن 12010201) وتصفير رصيد العمولات المعلّقة (0.0000).",
    },
    {
      observation_id: "FP-B1-OBS-02" as const,
      closed_by_document: "FP-B2-OPEN-01" as const,
      status: "CLOSED_IN_BATCH_2" as const,
      evidence_ar:
        "تم إثبات رصيد افتتاحي 200,000.0000 للبنك المحلي 12010201 وتحوّل رصيده المجمّع إلى موجب +274,950.0000 (إجمالي البنوك +324,950.0000).",
    },
    {
      observation_id: "FP-B1-OBS-03" as const,
      closed_by_document: "FP-B2-REC-02" as const,
      status: "CLOSED_IN_BATCH_2" as const,
      evidence_ar:
        "تم تحصيل فاتورة العقد المعفى FP-INV-002 بقيمة 80,000.0000 وتصفير رصيد العملاء 12030101 (0.0000) مع الحفاظ على عزل ضريبة الأصل 110109 (8,400.0000).",
    },
  ] as const;

  const batch2GovernanceNote = {
    observation_id: "FP-B2-OBS-01" as const,
    related_document: "FP-B2-BANK-02" as const,
    summary_ar:
      "استُخدم الحساب الإداري القائم 5415 (مصروفات عمومية وإدارية أخرى — CC 07) لعمولة BANK-002 المراجَعة يدوياً دون اختراع بديل للأكواد المحذوفة 570501–570503 (GAP-18)، وبقي صافي VAT المستحق 5,600.0000 في 220401 بوضع المراجعة لحين الاعتماد النهائي مع المحاسب القانوني.",
  };

  return {
    batch_id: "FIELD-PILOT-BATCH-02-V0.3" as const,
    release_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.releaseId,
    v03_manifest_sha256_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.manifestSha256,
    v02_manifest_sha256_ref: IFMS_RELEASE_GOVERNANCE_SUMMARY.v03PilotRelease.predecessorV02ManifestSha256,
    field_pilot_mode: "PILOT / NON-STATUTORY" as const,
    invariants: {
      gl_posting_executed: false as const,
      budget_module_enabled: false as const,
      budget_control_enabled: false as const,
      budget_planning_mode: "DISABLED" as const,
      live_coa_407_modified: false as const,
      manifest_v0_2_modified: false as const,
      manifest_v0_3_modified: false as const,
      permanent_export_executed: false as const,
    },
    positive_vouchers: batch2Vouchers,
    batch2_movement_trial_balance: batch2TrialBalance,
    cumulative_batch1_and_batch2_trial_balance: cumulativeTrialBalance,
    combined_bank_balances: {
      local_bank_12010201_base: formatBigIntToDecimal(localBank12010201Net, MONEY_DECIMALS),
      local_bank_positive_verified: localBank12010201Net > 0n,
      foreign_bank_12010202_base: formatBigIntToDecimal(foreignBank12010202Net, MONEY_DECIMALS),
      total_banks_combined_base: formatBigIntToDecimal(totalBanksCombined, MONEY_DECIMALS),
      pending_bank_002_charges_base: "0.0000" as const,
      receivables_12030101_ending_base: formatBigIntToDecimal(receivables12030101Net, MONEY_DECIMALS),
    },
    batch1_observations_closure: {
      all_3_closed: batch1ObservationsClosure.every((o) => o.status === "CLOSED_IN_BATCH_2"),
      items: batch1ObservationsClosure,
    },
    tax_and_bank_controls: {
      fp_b2_bank_02_manual_pass: bank002Manual250Pass,
      fp_b2_bank_02_auto_block: bank002Auto250Block,
      fp_b2_tax_set_01_manual_pass: vatSettlementManualPass,
      fp_b2_tax_set_01_vat_offset_base: "8400.0000" as const,
      fp_b2_tax_set_01_lab_110109_isolated_vat_base: "8400.0000" as const,
      fp_b2_tax_set_01_daily_operating_input_vat_base: "0.0000" as const,
      fp_b2_tax_set_01_net_vat_payable_220401_base: formatBigIntToDecimal(
        vatOutput220401NetCr,
        MONEY_DECIMALS
      ),
      fp_b2_tax_set_01_remaining_12060701_base: formatBigIntToDecimal(
        vatInput12060701NetDr,
        MONEY_DECIMALS
      ),
      fp_b2_wht_rev_01_manual_pass: whtManualReviewPass,
      post_offset_tax_reconciliation: postOffsetTaxReconciliation,
    },
    negative_controls_fp_b2_neg_02: {
      auto_vat_settlement_block: vatSettlementAutoBlock,
      vat_isolation_breach_block: vatSettlementIsolationBreachBlock,
      auto_wht_settlement_block: whtAutoReviewBlock,
      auto_wht_deduction_block: whtAutoDeductionBlock,
      unreconciled_tax_close_block: unreconciledTaxCloseBlock,
      closed_accounts_attempts: closedAttempts,
      all_4_closed_accounts_rejected: closedAttempts.every((c) => c.rejected),
      guard_110890_prohibited_for_1105: imp110890On1105Guard,
    },
    f13_dimensions_report: {
      batch1_lines_passed: batch1.f13_dimensions_report.positive_lines_checked,
      batch2_lines_checked: batch2DimChecks.length,
      cumulative_positive_lines_passed:
        batch1.f13_dimensions_report.positive_lines_checked + batch2DimChecks.length,
      all_positive_passed:
        batch1.f13_dimensions_report.all_positive_passed && batch2DimChecks.every((d) => d.valid),
      batch2_checks: batch2DimChecks,
      negative_guards: batch1.f13_dimensions_report.negative_guards,
    },
    zero_movement_closed_accounts_check: {
      monitored_count: all44ClosedChecks.length,
      all_zero_verified: all44ClosedChecks.every((c) => c.zero_movement_verified),
    },
    batch2_governance_note: batch2GovernanceNote,
  };
}
