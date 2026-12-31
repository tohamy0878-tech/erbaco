import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  IFMS_COA_CR_FA_2026_12_29_DRY_RUN,
  IFMS_REV4_CLOSED_EXISTING_OVERRIDES,
  IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT,
  runRev3V03TrialCloseRound3UatDryRun,
  verifyV03UnifiedOverlayUniqueness,
} from "../src/lib/accounting/ifms-coa-change-request";

const repoRoot = path.resolve(__dirname, "..");

function sha256File(relPath: string): { sha256: string; size_bytes: number } {
  const abs = path.resolve(repoRoot, relPath);
  const buf = fs.readFileSync(abs);
  return {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    size_bytes: buf.length,
  };
}

function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(Buffer.from(text, "utf-8")).digest("hex");
}

function main() {
  // 1. Pre-Upgrade Gate: Verify ZERO duplicate codes across all 427 accounts in the Unified Overlay
  const overlay = verifyV03UnifiedOverlayUniqueness();
  assert.equal(overlay.counts.base_407_count, 407, "Base COA must remain exactly 407 accounts");
  assert.equal(overlay.counts.rev3_total_additions_count, 11, "Rev3 additions must be 11 (6 active + 5 closed)");
  assert.equal(overlay.counts.rev4_total_additions_count, 9, "Rev4 additions must be 9 (3 active + 6 closed)");
  assert.equal(overlay.counts.raw_combined_count, 427, "Raw combined overlay must equal 427");
  assert.equal(overlay.counts.unique_combined_count, 427, "Unique combined overlay must equal 427");
  assert.equal(overlay.counts.duplicate_codes_count, 0, "Unified 427-account overlay MUST have 0 duplicates");
  assert.equal(overlay.collision_checks.zero_duplicates_verified, true, "Zero-duplicate gate failed");
  assert.equal(overlay.collision_checks.all_additive_parents_exist_in_base_407, true, "Additive parent missing");
  assert.equal(overlay.collision_checks.all_override_targets_exist_in_base_407, true, "Override target missing");
  assert.deepEqual(overlay.coa_cr_v1_0_cross_check.standalone_collisions_with_427_overlay, []);

  // 2. Verify Trial Close #3 / UAT passes completely in memory (GL Posted = FALSE, BUDGET = FALSE)
  const uat3 = runRev3V03TrialCloseRound3UatDryRun();
  assert.equal(uat3.invariants.gl_posting_executed, false);
  assert.equal(uat3.invariants.budget_module_enabled, false);
  assert.equal(uat3.invariants.budget_control_enabled, false);
  assert.equal(uat3.invariants.budget_planning_mode, "DISABLED");
  assert.equal(uat3.final_trial_balance.balanced, true);
  assert.equal(uat3.unofficial_financial_statements.balance_sheet.balanced, true);
  assert.equal(uat3.unofficial_financial_statements.cash_flow_statement.reconciled, true);
  assert.equal(uat3.zero_movement_closed_accounts_check.monitored_count, 44);
  assert.equal(uat3.zero_movement_closed_accounts_check.all_zero_verified, true);
  assert.equal(uat3.f13_dimensions_report.total_positive_lines_checked, 17);
  assert.equal(uat3.f13_dimensions_report.all_positive_passed, true);

  // 3. Verify v0.2 Manifest is bit-for-bit untouched AND create/verify immutable backup of v0.2
  const v02RelPath = "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json";
  const v02BackupRelPath =
    "docs/architecture/backups/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.backup.2026-12-30.json";
  const expectedV02Sha = "0cb6aab226b8d4e2d0d27e59442b464f8229f8a5d4bdf7d1132729b7b3159dd4";

  const v02AbsPath = path.resolve(repoRoot, v02RelPath);
  const v02BackupAbsPath = path.resolve(repoRoot, v02BackupRelPath);
  const v02Bytes = fs.readFileSync(v02AbsPath);
  const v02ActualSha = crypto.createHash("sha256").update(v02Bytes).digest("hex");
  assert.equal(
    v02ActualSha,
    expectedV02Sha,
    `Predecessor v0.2 manifest hash mismatch! Expected ${expectedV02Sha}, got ${v02ActualSha}`
  );

  fs.mkdirSync(path.dirname(v02BackupAbsPath), { recursive: true });
  fs.writeFileSync(v02BackupAbsPath, v02Bytes);
  const v02BackupInfo = sha256File(v02BackupRelPath);
  assert.equal(
    v02BackupInfo.sha256,
    expectedV02Sha,
    "Backup copy of v0.2 manifest MUST match v0.2 SHA-256 byte-for-byte"
  );

  const manifestV02 = JSON.parse(v02Bytes.toString("utf-8"));
  const canonicalOverlay427Sha256 = sha256Text(overlay.canonical_json);

  // 4. Compute SHA-256 for governed v0.3 reference & engine artifacts (no circular self-reference)
  const governedArtifacts = {
    "docs/coa/final_approved_chart_of_accounts.csv": sha256File(
      "docs/coa/final_approved_chart_of_accounts.csv"
    ),
    "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.json": {
      sha256: v02ActualSha,
      size_bytes: v02Bytes.length,
    },
    "docs/architecture/backups/SHA256_Manifest_Antigravity_Design_Package_v0_2_DRAFT.backup.2026-12-30.json":
      v02BackupInfo,
    "public/ifms-checklist-approval.html": sha256File("public/ifms-checklist-approval.html"),
    "src/lib/accounting/ifms-coa-change-request.ts": sha256File(
      "src/lib/accounting/ifms-coa-change-request.ts"
    ),
  };

  // 5. Assemble SHA256_Manifest_Antigravity_Design_Package_v0_3_PILOT.json
  const manifestV03 = {
    package:
      "IFMS Antigravity Design Package v0.3 (PILOT / NON-STATUTORY — COA-CR-FA-2026-12-29 + Rev4 Locked)",
    manifest_version: "0.3-PILOT-NON-STATUTORY-APPROVED",
    release_id: "IFMS-V0.3-PILOT-2026-12-30",
    date: "2026-12-30",
    status: "GOVERNED PILOT / NON-STATUTORY RELEASE — GL POSTED = FALSE — NOT LIVE PRODUCTION",
    source_scope: "COA-CR-FA-2026-12-29 (Rev3) + Rev4 Locked (REV4-GATE-DRY-RUN-2026-12-30)",
    field_pilot_non_statutory_mode: {
      mode: "PILOT / NON-STATUTORY",
      active: true,
      effective_date: "2026-12-30",
      gl_posting_executed: false,
      statutory_filing_prohibited: true,
      official_approval_prohibited: true,
      disclaimer_ar:
        "المخرجات والتقارير الخاصة بإصدار v0.3 مخصّصة للاختبار التجريبي الميداني فقط (PILOT / NON-STATUTORY)، مع بقاء GL Posted = FALSE وليست اعتماداً رسمياً أو إقراراً ضريبياً.",
    },
    invariants: {
      gl_posting_executed: false,
      live_coa_407_modified: false,
      base_coa_01_master_sha256: "34ebf6bbe8f9ee8b44392de9bfdd7548b517d4c27357cb60f5d144a188864f73",
      proposed_0009_sql_executed: false,
      external_connection_active: false,
      budget_module_enabled: false,
      budget_control_enabled: false,
      budget_planning_mode: "DISABLED",
      budget_control_mode: "DISABLED",
      vehicles_110104_and_550103_closed: true,
      tax_001_bank_002_wht_controls_preserved: true,
    },
    governance: {
      "WS-01": "OPEN – NOT FROZEN",
      "Baseline Freeze": "NOT APPROVED (PILOT / NON-STATUTORY — GL Posted = FALSE)",
      "DOC-06": "NOT AUTHORIZED / NOT STARTED (PILOT / NON-STATUTORY — GL Posted = FALSE)",
      "DOC-05": "CLOSED – DOCUMENTARY GOVERNANCE REVIEW (R4 SCOPE) only",
      SIT_UAT:
        "ISOLATED PILOT / UAT ROUND 3 PASSED (NON-POSTING / GL Posted = FALSE; LIVE PRODUCTION SIT/UAT NOT EXECUTED)",
    },
    predecessor_audit_chain: {
      non_destructive_policy:
        "Predecessor v0.1 historical hashes and v0.2 manifest are preserved untouched without silent overwrite; an exact byte-for-byte backup of v0.2 is archived alongside v0.3.",
      v0_1_reconciled_files: manifestV02.superseded_predecessor_audit_trail.reconciled_files,
      v0_2_manifest_file: v02RelPath,
      v0_2_manifest_sha256: v02ActualSha,
      v0_2_manifest_size_bytes: v02Bytes.length,
      v0_2_backup_file: v02BackupRelPath,
      v0_2_backup_sha256: v02BackupInfo.sha256,
      v0_2_backup_exact_match: v02BackupInfo.sha256 === v02ActualSha,
    },
    unified_overlay_427_verification: {
      verified_before_version_upgrade: true,
      canonical_overlay_427_sha256: canonicalOverlay427Sha256,
      counts: overlay.counts,
      collision_checks: overlay.collision_checks,
      coa_cr_v1_0_cross_check: overlay.coa_cr_v1_0_cross_check,
      rev3_active_additions: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_active.map(
        (a) => ({ code: a.code, parent_code: a.parent_code, name_ar: a.name_ar, posting_allowed: true })
      ),
      rev3_closed_additions: IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_proposed_additions_closed.map(
        (a) => ({ code: a.code, parent_code: a.parent_code, name_ar: a.name_ar, posting_allowed: false })
      ),
      rev4_active_additions:
        IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.active_true.map(
          (a) => ({ code: a.code, parent_code: a.parent_code, name_ar: a.name_ar, posting_allowed: true })
        ),
      rev4_closed_additions:
        IFMS_REV4_GATE_DRY_RUN_REVIEW_DRAFT.rev4_proposed_additions_in_memory.closed_false.map(
          (a) => ({ code: a.code, parent_code: a.parent_code, name_ar: a.name_ar, posting_allowed: false })
        ),
      rev3_closed_existing_override_codes:
        IFMS_COA_CR_FA_2026_12_29_DRY_RUN.rev3_closed_parent_and_unused_overrides.map((o) => o.code),
      rev4_closed_existing_override_codes: IFMS_REV4_CLOSED_EXISTING_OVERRIDES.map((o) => o.code),
    },
    trial_close_and_uat_verification: {
      round1_tb_ending_base: uat3.preserved_prior_rounds.round1_tb_ending,
      round1_monthly_depreciation_base: uat3.preserved_prior_rounds.round1_monthly_depreciation,
      round2_tb_ending_base: uat3.preserved_prior_rounds.round2_tb_ending,
      round3_uat_tb_opening_base: uat3.final_trial_balance.totals.opening_debit,
      round3_uat_tb_period_base: uat3.final_trial_balance.totals.period_debit,
      round3_uat_tb_ending_base: uat3.final_trial_balance.totals.ending_debit,
      round3_uat_income_statement_net_profit_base:
        uat3.unofficial_financial_statements.income_statement.net_profit_base,
      round3_uat_balance_sheet_total_assets_base:
        uat3.unofficial_financial_statements.balance_sheet.total_assets_base,
      round3_uat_cash_flow_ending_base:
        uat3.unofficial_financial_statements.cash_flow_statement.ending_cash_and_banks_base,
      closed_accounts_zero_movement: `${uat3.zero_movement_closed_accounts_check.monitored_count}/${uat3.zero_movement_closed_accounts_check.monitored_count}`,
      f13_positive_lines_passed: uat3.f13_dimensions_report.total_positive_lines_checked,
      pm_conflicts_closed: "6/6 (PM-CONF-01..06)",
      rev4_option_a_1102_locked: true,
      rev4_fin_01_110591_closed: true,
    },
    base_package_file_count: manifestV02.file_count,
    base_package_27_files: manifestV02.files,
    v0_3_governed_artifacts: governedArtifacts,
  };

  const v03RelPath = "docs/architecture/SHA256_Manifest_Antigravity_Design_Package_v0_3_PILOT.json";
  const v03AbsPath = path.resolve(repoRoot, v03RelPath);
  const v03JsonText = `${JSON.stringify(manifestV03, null, 2)}\n`;
  fs.writeFileSync(v03AbsPath, v03JsonText, "utf-8");

  const v03Info = sha256File(v03RelPath);

  console.log("=== GOVERNED v0.3 PILOT MANIFEST GENERATED ===");
  console.log(`Unified Overlay Count : ${overlay.counts.unique_combined_count} (Duplicates: ${overlay.counts.duplicate_codes_count})`);
  console.log(`Postable / Non-Post   : ${overlay.counts.postable_in_v03_count} postable / ${overlay.counts.non_postable_in_v03_count} non-postable`);
  console.log(`Canonical 427 SHA-256 : ${canonicalOverlay427Sha256}`);
  console.log(`v0.2 Manifest SHA-256 : ${v02ActualSha} (UNCHANGED)`);
  console.log(`v0.2 Backup SHA-256   : ${v02BackupInfo.sha256} (EXACT MATCH)`);
  console.log(`v0.3 Manifest File    : ${v03RelPath} (${v03Info.size_bytes} bytes)`);
  console.log(`v0.3 Manifest SHA-256 : ${v03Info.sha256}`);
}

main();
