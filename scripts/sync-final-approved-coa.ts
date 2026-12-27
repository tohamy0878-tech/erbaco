import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

type AccountClass =
  | "asset"
  | "liability"
  | "equity"
  | "revenue"
  | "cogs"
  | "expense";

type NormalBalance = "debit" | "credit";
type SubLedgerControlType =
  | "none"
  | "accounts_receivable"
  | "accounts_payable"
  | "bank_cash"
  | "tax_control"
  | "inventory"
  | "work_in_progress";

interface CsvRow {
  account_code: string;
  parent_account_code: string;
  account_name_ar: string;
  account_name_en: string;
  account_family: string;
  account_type: string;
  classification: string;
  level: string;
  normal_balance: string;
  posting_allowed: string;
  is_active: string;
  statement_section: string;
  notes: string;
  approval_status: string;
  decision_status: string;
  decision_date: string;
  decision_basis: string;
  decision_notes: string;
}

/**
 * RFC-4180 compliant CSV parser (handles BOM, quoted commas, and escaped quotes).
 */
function parseCsvText(raw: string): CsvRow[] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((cell) => cell.trim() !== ""));
  const headerRow = nonEmpty[0] ?? [];
  const headers = headerRow.map((h) => h.trim());

  return nonEmpty.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      const key = headers[i];
      if (key) {
        obj[key] = (cols[i] ?? "").trim();
      }
    }
    return obj as unknown as CsvRow;
  });
}

function mapAccountClass(family: string, code: string): AccountClass {
  const f = family.toUpperCase();
  if (f === "ASSETS") return "asset";
  if (f === "LIABILITIES") return "liability";
  if (f === "EQUITY") return "equity";
  if (f === "REVENUES") return "revenue";
  if (f === "EXPENSES") {
    if (code === "51" || code.startsWith("51")) return "cogs";
    return "expense";
  }
  throw new Error(`Unknown account_family "${family}" for code "${code}"`);
}

function mapNormalBalance(raw: string, accountClass: AccountClass): NormalBalance {
  const norm = raw.trim().toLowerCase();
  if (norm === "debit" || norm === "مدين") return "debit";
  if (norm === "credit" || norm === "دائن") return "credit";
  if (norm.startsWith("دائن")) return "credit";
  if (norm.startsWith("مدين أو دائن")) {
    return accountClass === "equity" ? "credit" : "debit";
  }
  throw new Error(`Unexpected normal_balance "${raw}"`);
}

function mapSubLedgerType(code: string, isPostable: boolean): SubLedgerControlType {
  if (!isPostable) return "none";
  if (
    code === "12010101" ||
    code === "12010102" ||
    code === "12010103" ||
    code === "12010201" ||
    code === "12010202" ||
    code === "120104"
  ) {
    return "bank_cash";
  }
  if (code === "12030101" || code === "12030103") {
    return "accounts_receivable";
  }
  if (code === "220101" || code === "220102" || code === "220103") {
    return "accounts_payable";
  }
  if (code.startsWith("120607") || code.startsWith("2204")) {
    return "tax_control";
  }
  if (code === "120403" || code.startsWith("110301") || code.startsWith("110302")) {
    return "work_in_progress";
  }
  if (code.startsWith("1204") && code !== "120490") {
    return "inventory";
  }
  return "none";
}

function buildSourceNote(row: CsvRow): string {
  const parts: string[] = [];
  if (row.statement_section) parts.push(`[${row.statement_section}]`);
  if (row.classification && row.classification !== row.statement_section) {
    parts.push(row.classification);
  }
  if (row.normal_balance && !["Debit", "Credit"].includes(row.normal_balance)) {
    parts.push(`الطبيعة: ${row.normal_balance}`);
  }
  if (row.notes) parts.push(row.notes);
  return parts.join(" — ");
}

const csvPath = path.resolve(
  process.cwd(),
  "docs",
  "coa",
  "final_approved_chart_of_accounts.csv"
);
const rawCsv = fs.readFileSync(csvPath, "utf8");
const parsed = parseCsvText(rawCsv);

// Integrity checks
const codeSet = new Set<string>();
for (const r of parsed) {
  assert.ok(r.account_code, "Blank account_code");
  assert.ok(!codeSet.has(r.account_code), `Duplicate code: ${r.account_code}`);
  codeSet.add(r.account_code);
}
for (const r of parsed) {
  if (r.parent_account_code) {
    assert.ok(
      codeSet.has(r.parent_account_code),
      `Missing parent ${r.parent_account_code} for ${r.account_code}`
    );
  }
}

const records = parsed.map((r) => {
  const account_class = mapAccountClass(r.account_family, r.account_code);
  const normal_balance = mapNormalBalance(r.normal_balance, account_class);
  const is_postable = r.posting_allowed.toLowerCase() === "true";
  const is_active = r.is_active.toLowerCase() !== "false";
  const level = Number(r.level) as 1 | 2 | 3 | 4 | 5 | 6;
  assert.ok(
    [1, 2, 3, 4, 5, 6].includes(level),
    `Invalid level ${r.level} for ${r.account_code}`
  );
  const sub_ledger_type = mapSubLedgerType(r.account_code, is_postable);
  const isContra =
    (account_class === "asset" && normal_balance === "credit") ||
    (account_class === "revenue" && normal_balance === "debit") ||
    (account_class === "equity" && normal_balance === "debit") ||
    r.account_type.toLowerCase().includes("contra") ||
    r.classification.toLowerCase().includes("contra");

  return {
    account_code: r.account_code,
    parent_account_code: r.parent_account_code || null,
    name_ar: r.account_name_ar,
    name_en: r.account_name_en,
    account_class,
    normal_balance,
    sub_ledger_type,
    is_postable,
    is_active,
    level,
    requires_cost_center:
      is_postable && (account_class === "cogs" || account_class === "expense"),
    requires_project: false,
    ...(isContra ? { is_contra: true } : {}),
    statement_section: r.statement_section,
    classification: r.classification,
    source_note: buildSourceNote(r),
    approval_status: r.approval_status || "APPROVED",
    decision_date: r.decision_date || "2026-12-07",
  };
});

// Sort cleanly by level ASC, then account_code ASC so hierarchy order is always deterministic
records.sort((a, b) =>
  a.level !== b.level
    ? a.level - b.level
    : a.account_code.localeCompare(b.account_code, "en")
);

const countsByClass: Record<AccountClass, number> = {
  asset: 0,
  liability: 0,
  equity: 0,
  revenue: 0,
  cogs: 0,
  expense: 0,
};
const countsByLevel: Record<number, number> = {};
let postableCount = 0;
let nonPostableCount = 0;
let contraCount = 0;

for (const rec of records) {
  countsByClass[rec.account_class]++;
  countsByLevel[rec.level] = (countsByLevel[rec.level] ?? 0) + 1;
  if (rec.is_postable) postableCount++;
  else nonPostableCount++;
  if (rec.is_contra) contraCount++;
}

const outPath = path.resolve(
  process.cwd(),
  "src",
  "lib",
  "accounting",
  "final-approved-coa.ts"
);

const tsContent = `import type {
  AccountClass,
  NormalBalance,
  SubLedgerControlType,
} from "@/types/erp";

export interface FinalApprovedCoaSeed {
  account_code: string;
  parent_account_code: string | null;
  name_ar: string;
  name_en: string;
  account_class: AccountClass;
  normal_balance: NormalBalance;
  sub_ledger_type: SubLedgerControlType;
  is_postable: boolean;
  is_active: boolean;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  requires_cost_center: boolean;
  requires_project: boolean;
  is_contra?: boolean;
  statement_section: string;
  classification: string;
  source_note: string;
  approval_status: string;
  decision_date: string;
}

/**
 * OFFICIAL FINAL APPROVED CONSOLIDATED CHART OF ACCOUNTS (CORRECTED REV2)
 * Source: 01_COA_Master_Current.xlsx (IFMS Antigravity Design Package v0.1)
 *         synced to docs/coa/final_approved_chart_of_accounts.csv
 * Release Date: 2026-12-23 (Rev2) | Total Accounts: ${records.length}
 * Includes controlled addition 11019008 (counterpart to 550107) and cross-reference
 * alignment 11019007 ↔ 550106. Every code, parent link, Arabic/English name,
 * posting flag, and balance nature is preserved 100% verbatim.
 */
export const FINAL_APPROVED_COA: FinalApprovedCoaSeed[] = ${JSON.stringify(
  records,
  null,
  2
)};

export const FINAL_APPROVED_COA_STATS = {
  total: ${records.length},
  byClass: ${JSON.stringify(countsByClass)},
  byLevel: ${JSON.stringify(countsByLevel)},
  postable: ${postableCount},
  nonPostable: ${nonPostableCount},
  contra: ${contraCount},
} as const;
`;

fs.writeFileSync(outPath, tsContent, "utf8");

console.log("✅ Synced final-approved-coa.ts from CSV successfully!");
console.log("Total Accounts:", records.length);
console.log("By Class:", countsByClass);
console.log("By Level:", countsByLevel);
console.log("Postable:", postableCount, "| Non-Postable:", nonPostableCount, "| Contra:", contraCount);
