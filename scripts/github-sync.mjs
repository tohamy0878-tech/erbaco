#!/usr/bin/env node
/**
 * Pro Pyramakerz Global ERP — Direct GitHub Sync & Push Engine
 * -----------------------------------------------------------------------------
 * Uploads ONLY added/modified files directly to GitHub in ONE atomic commit
 * via the official GitHub Git Data API — works on Windows without needing Git
 * installed or Administrator privileges, and triggers Vercel auto-deployment.
 *
 * Usage:
 *   npm run github:status                        # Check changed files vs GitHub (no token needed for public repo)
 *   npm run github:setup                         # One-time secure GITHUB_TOKEN setup in .env.local
 *   npm run push -- "وصف التعديلات"               # Typecheck + push changed files in 1 commit
 *   npm run push -- --skip-check "Quick fix"     # Push without running typecheck
 *   npm run push -- --delete "Cleanup files"     # Also delete remote files removed locally
 *   node scripts/github-sync.mjs --interactive   # Guided interactive mode (used by push-github.bat)
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline";
import { spawnSync, exec } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(ROOT_DIR, ".env.local");
const GITIGNORE_PATH = path.join(ROOT_DIR, ".gitignore");

const DEFAULT_OWNER = "tohamy0878-tech";
const DEFAULT_REPO = "erbaco";
const DEFAULT_BRANCH = "main";
const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB safety limit
const BLOB_UPLOAD_CONCURRENCY = 5;

// Hardcoded security & build exclusions — NEVER uploaded to GitHub
const HARDCODED_IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  ".next",
  "out",
  "build",
  "coverage",
  ".vercel",
  ".turbo",
  ".cache",
  ".pnp",
  ".yarn",
]);

const HARDCODED_IGNORED_FILES = new Set([
  ".env",
  ".DS_Store",
  "Thumbs.db",
  "next-env.d.ts",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".bmp",
  ".tiff",
  ".pdf",
  ".xlsx",
  ".xls",
  ".docx",
  ".zip",
  ".gz",
  ".tar",
  ".7z",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".mp4",
  ".mp3",
  ".wav",
  ".webm",
]);

// =============================================================================
// Console styling helpers
// =============================================================================
const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
  orange: "\x1b[38;5;208m",
};

function logInfo(msg) {
  console.log(`${C.cyan}ℹ${C.reset} ${msg}`);
}
function logOk(msg) {
  console.log(`${C.green}✔${C.reset} ${msg}`);
}
function logWarn(msg) {
  console.log(`${C.yellow}⚠${C.reset} ${msg}`);
}
function logErr(msg) {
  console.error(`${C.red}✖${C.reset} ${msg}`);
}

// =============================================================================
// CLI Argument Parser
// =============================================================================
function parseArgs(argv) {
  const opts = {
    statusOnly: false,
    setupOnly: false,
    skipCheck: false,
    deleteRemote: false,
    interactive: false,
    yes: false,
    help: false,
    message: "",
  };

  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--status" || arg === "--dry-run" || arg === "-s") {
      opts.statusOnly = true;
    } else if (arg === "--setup") {
      opts.setupOnly = true;
    } else if (arg === "--skip-check" || arg === "--no-check") {
      opts.skipCheck = true;
    } else if (arg === "--delete" || arg === "--prune") {
      opts.deleteRemote = true;
    } else if (arg === "--interactive" || arg === "-i") {
      opts.interactive = true;
    } else if (arg === "--yes" || arg === "-y") {
      opts.yes = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "-m" || arg === "--message") {
      if (i + 1 < argv.length) {
        opts.message = argv[++i];
      }
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  if (!opts.message && positional.length > 0) {
    opts.message = positional.join(" ");
  }

  return opts;
}

function printHelp() {
  console.log(`
${C.orange}${C.bold}Pro Pyramakerz Global ERP — GitHub Direct Push${C.reset}

Usage:
  npm run github:status                     عرض الملفات الجديدة والمعدّلة مقارنة بـ GitHub
  npm run github:setup                      إعداد رمز GitHub (GITHUB_TOKEN) مرة واحدة فقط
  npm run push -- "رسالة التعديل"           فحص الكود + رفع التعديلات إلى GitHub + نشر Vercel تلقائياً
  npm run push -- --skip-check "تعديل سريع" الرفع مباشرة بدون فحص typecheck
  npm run push -- --delete "تنظيف ملفات"    حذف الملفات المحذوفة محلياً من GitHub أيضاً
`);
}

// =============================================================================
// .env.local reader / updater (never logs secrets)
// =============================================================================
function readEnvLocal() {
  const vars = {};
  if (!fs.existsSync(ENV_LOCAL_PATH)) return vars;
  const content = fs.readFileSync(ENV_LOCAL_PATH, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function saveEnvLocalKey(key, value) {
  let content = fs.existsSync(ENV_LOCAL_PATH)
    ? fs.readFileSync(ENV_LOCAL_PATH, "utf8")
    : "";
  const regex = new RegExp(`^${key}=.*$`, "m");
  if (regex.test(content)) {
    content = content.replace(regex, `${key}=${value}`);
  } else {
    const needsNewline = content.length > 0 && !content.endsWith("\n");
    content +=
      (needsNewline ? "\n" : "") +
      `\n# GitHub Direct Sync Token (local-only, never committed)\n${key}=${value}\n`;
  }
  fs.writeFileSync(ENV_LOCAL_PATH, content, "utf8");
}

// =============================================================================
// Interactive Prompt Helper
// =============================================================================
function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function openBrowserUrl(url) {
  if (process.platform === "win32") {
    exec(`start "" "${url}"`);
  } else if (process.platform === "darwin") {
    exec(`open "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

// =============================================================================
// Gitignore & Security Matcher
// =============================================================================
function globToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]");
  return new RegExp(`^${escaped}$`, "i");
}

function loadGitignoreRules() {
  const rules = [];
  if (!fs.existsSync(GITIGNORE_PATH)) return rules;
  const lines = fs.readFileSync(GITIGNORE_PATH, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const negated = trimmed.startsWith("!");
    let pat = negated ? trimmed.slice(1) : trimmed;
    const dirOnly = pat.endsWith("/");
    if (dirOnly) pat = pat.slice(0, -1);
    const anchored = pat.startsWith("/");
    if (anchored) pat = pat.slice(1);
    rules.push({
      negated,
      dirOnly,
      anchored,
      hasSlash: pat.includes("/"),
      regex: globToRegex(pat),
    });
  }
  return rules;
}

function isHardcodedIgnored(relPosixPath, name, isDir) {
  if (isDir) {
    return HARDCODED_IGNORED_DIRS.has(name);
  }
  if (HARDCODED_IGNORED_FILES.has(name)) return true;
  if (/^\.env(\..+)?\.local$/i.test(name)) return true;
  if (/^\.env\.(production|development|staging)$/i.test(name)) return true;
  if (/\.(pem|key|p12|pfx|tsbuildinfo)$/i.test(name)) return true;
  if (/^~\$/.test(name)) return true;
  if (/^(npm-debug|yarn-debug|yarn-error|\.pnpm-debug)\.log/i.test(name)) {
    return true;
  }
  if (relPosixPath.startsWith(".git/")) return true;
  return false;
}

function isGitignored(relPosixPath, name, isDir, rules) {
  let ignored = false;
  for (const rule of rules) {
    if (rule.dirOnly && !isDir) continue;
    const target = rule.anchored || rule.hasSlash ? relPosixPath : name;
    if (rule.regex.test(target)) {
      ignored = !rule.negated;
    }
  }
  return ignored;
}

// =============================================================================
// File Scanner + Git Blob SHA-1 Calculator + Secret Guard
// =============================================================================
function isBinaryFile(relPath, buffer) {
  const ext = path.extname(relPath).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) return true;
  const sampleLen = Math.min(buffer.length, 8192);
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0) return true;
  }
  return false;
}

function computeGitBlobSha(buffer) {
  const header = Buffer.from(`blob ${buffer.length}\0`, "utf8");
  return crypto
    .createHash("sha1")
    .update(header)
    .update(buffer)
    .digest("hex");
}

function scanForAccidentalSecrets(relPath, textContent) {
  // Construct patterns dynamically so this script does not flag itself
  const patterns = [
    {
      label: "GitHub Classic PAT",
      re: new RegExp(`\\b${"gh" + "p"}_[A-Za-z0-9]{20,}\\b`),
    },
    {
      label: "GitHub Fine-Grained PAT",
      re: new RegExp(`\\b${"github" + "_pat"}_[A-Za-z0-9_]{30,}\\b`),
    },
    {
      label: "Private Key Block",
      re: new RegExp(`-----BEGIN [A-Z ]*${"PRIVATE" + " KEY"}-----`),
    },
    {
      label: "Supabase Service Role JWT",
      re: new RegExp(
        `${"SUPABASE_SERVICE" + "_ROLE_KEY"}\\s*=\\s*eyJ[A-Za-z0-9._-]{20,}`
      ),
    },
  ];

  for (const p of patterns) {
    if (p.re.test(textContent)) {
      return `${relPath} (${p.label})`;
    }
  }
  return null;
}

function collectLocalFiles(rules) {
  const files = new Map();

  function walk(absDir, relPrefix) {
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const absPath = path.join(absDir, entry.name);
      const isDir = entry.isDirectory();

      if (isHardcodedIgnored(relPosix, entry.name, isDir)) continue;
      if (isGitignored(relPosix, entry.name, isDir, rules)) continue;

      if (isDir) {
        walk(absPath, relPosix);
      } else if (entry.isFile()) {
        const stat = fs.statSync(absPath);
        if (stat.size > MAX_SINGLE_FILE_BYTES) {
          logWarn(
            `تخطي ملف كبير جداً (>25MB): ${relPosix} (${(stat.size / 1024 / 1024).toFixed(1)} MB)`
          );
          continue;
        }
        const rawBuffer = fs.readFileSync(absPath);
        const binary = isBinaryFile(relPosix, rawBuffer);
        const rawSha = computeGitBlobSha(rawBuffer);

        let lfBuffer = rawBuffer;
        let lfSha = rawSha;
        if (!binary) {
          const text = rawBuffer.toString("utf8");
          const lfText = text.replace(/\r\n/g, "\n");
          if (lfText !== text) {
            lfBuffer = Buffer.from(lfText, "utf8");
            lfSha = computeGitBlobSha(lfBuffer);
          }
        }

        files.set(relPosix, {
          relPath: relPosix,
          absPath,
          binary,
          size: stat.size,
          rawSha,
          lfSha,
          uploadBuffer: binary ? rawBuffer : lfBuffer,
        });
      }
    }
  }

  walk(ROOT_DIR, "");
  return files;
}

// =============================================================================
// GitHub REST API Client
// =============================================================================
async function ghFetch(urlPath, { method = "GET", token = "", body = null, retries = 2 } = {}) {
  const url = urlPath.startsWith("http")
    ? urlPath
    : `https://api.github.com${urlPath}`;

  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Pro-Pyramakerz-Global-ERP-Sync/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    if (res.ok) {
      return res.json();
    }

    const errText = await res.text();
    let errMsg = errText;
    try {
      const parsed = JSON.parse(errText);
      errMsg = parsed.message || errText;
    } catch {
      // keep raw text
    }

    if ((res.status >= 500 || res.status === 429) && attempt < retries) {
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      continue;
    }

    const error = new Error(`GitHub API ${res.status}: ${errMsg}`);
    error.status = res.status;
    throw error;
  }
}

async function verifyToken(token, owner, repo) {
  const repoInfo = await ghFetch(`/repos/${owner}/${repo}`, { token });
  if (!repoInfo.permissions || !repoInfo.permissions.push) {
    throw new Error(
      `الرمز (Token) صحيح لكنه لا يملك صلاحية الرفع (Write / push) على المستودع ${owner}/${repo}. تأكد من تفعيل صلاحية repo أو Contents: Read and write.`
    );
  }
  let login = owner;
  try {
    const userInfo = await ghFetch("/user", { token });
    if (userInfo?.login) login = userInfo.login;
  } catch {
    // Fine-grained repo-only tokens may not allow /user; that is completely fine
  }
  return { login, defaultBranch: repoInfo.default_branch || DEFAULT_BRANCH };
}

async function runTokenSetupWizard(owner, repo) {
  const tokenUrl = `https://github.com/settings/tokens/new?scopes=repo&description=ProPyramakerz-ERP-DirectPush`;

  console.log("");
  console.log(`${C.orange}${C.bold}═══════════════════════════════════════════════════════════${C.reset}`);
  console.log(`${C.bold}  إعداد الربط المباشر مع GitHub (مرة واحدة فقط)${C.reset}`);
  console.log(`${C.orange}${C.bold}═══════════════════════════════════════════════════════════${C.reset}`);
  console.log(`  المستودع المستهدف: ${C.cyan}https://github.com/${owner}/${repo}${C.reset}`);
  console.log("");
  console.log(`  1. افتح الرابط التالي لإنشاء Personal Access Token بصلاحية ${C.bold}repo${C.reset}:`);
  console.log(`     ${C.blue}${tokenUrl}${C.reset}`);
  console.log(`  2. اضغط ${C.bold}Generate token${C.reset} ثم انسخ الرمز (يبدأ بـ ghp_ أو github_pat_).`);
  console.log(`  3. سيتم حفظه محلياً بأمان داخل ${C.bold}.env.local${C.reset} (محمي داخل .gitignore ولن يُرفع أبداً).`);
  console.log("");

  const shouldOpen = await ask("هل تريد فتح صفحة إنشاء الرمز في المتصفح الآن؟ (Y/n): ");
  if (shouldOpen === "" || /^y(es)?$/i.test(shouldOpen)) {
    openBrowserUrl(tokenUrl);
  }

  const token = await ask("\nالصق رمز GitHub (GITHUB_TOKEN) هنا واضغط Enter: ");
  if (!token || token.length < 15) {
    throw new Error("لم يتم إدخال رمز GitHub صالح.");
  }

  logInfo("جارٍ التحقق من صلاحيات الرمز على المستودع...");
  const verified = await verifyToken(token, owner, repo);
  saveEnvLocalKey("GITHUB_TOKEN", token);
  logOk(`تم التحقق وحفظ الرمز بنجاح في .env.local (المستخدم: ${verified.login}).`);
  return token;
}

// =============================================================================
// Pre-Push TypeScript Quality Gate
// =============================================================================
function runTypecheck() {
  logInfo("جارٍ فحص سلامة الكود (npm run typecheck) قبل الرفع...");
  const isWin = process.platform === "win32";
  const npmExe = isWin ? "npm.cmd" : "npm";
  const env = { ...process.env };
  if (isWin && !String(env.PATH || "").toLowerCase().includes("nodejs")) {
    env.PATH = `${env.PATH || ""};C:\\Program Files\\nodejs`;
  }

  const result = spawnSync(npmExe, ["run", "typecheck"], {
    cwd: ROOT_DIR,
    stdio: "inherit",
    env,
    shell: isWin,
  });

  if (result.status !== 0) {
    throw new Error(
      "فشل فحص الأنواع (typecheck) — تم إيقاف الرفع لحماية نشر Vercel. أصلح الأخطاء ثم أعد المحاولة (أو استخدم --skip-check)."
    );
  }
  logOk("نجح فحص الأنواع (0 أخطاء).");
}

// =============================================================================
// Parallel Blob Uploader
// =============================================================================
async function uploadBlobsInBatches(items, owner, repo, token) {
  const results = [];
  let completed = 0;
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const currentIdx = index++;
      const item = items[currentIdx];
      const blob = await ghFetch(`/repos/${owner}/${repo}/git/blobs`, {
        method: "POST",
        token,
        body: {
          content: item.uploadBuffer.toString("base64"),
          encoding: "base64",
        },
      });
      completed++;
      process.stdout.write(
        `\r  ${C.cyan}↑${C.reset} تم رفع ${completed}/${items.length} ملف: ${item.relPath.slice(0, 60).padEnd(60, " ")}`
      );
      results[currentIdx] = {
        path: item.relPath,
        mode: item.remoteMode || "100644",
        type: "blob",
        sha: blob.sha,
      };
    }
  }

  const workers = Array.from(
    { length: Math.min(BLOB_UPLOAD_CONCURRENCY, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  process.stdout.write("\n");
  return results;
}

// =============================================================================
// Main Execution
// =============================================================================
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const envLocal = readEnvLocal();
  const owner = process.env.GITHUB_OWNER || envLocal.GITHUB_OWNER || DEFAULT_OWNER;
  const repo = process.env.GITHUB_REPO || envLocal.GITHUB_REPO || DEFAULT_REPO;
  const branch = process.env.GITHUB_BRANCH || envLocal.GITHUB_BRANCH || DEFAULT_BRANCH;
  let token = process.env.GITHUB_TOKEN || envLocal.GITHUB_TOKEN || "";

  console.log("");
  console.log(
    `${C.orange}${C.bold}Pyramakerz® ERP${C.reset} ${C.dim}│${C.reset} ${C.bold}GitHub Direct Sync${C.reset} (${C.cyan}${owner}/${repo}@${branch}${C.reset})`
  );

  if (opts.setupOnly) {
    await runTokenSetupWizard(owner, repo);
    return;
  }

  // 1. Fetch remote branch head & recursive tree
  logInfo("جارٍ قراءة آخر نسخة على GitHub ومقارنة الملفات...");
  const refData = await ghFetch(`/repos/${owner}/${repo}/git/ref/heads/${branch}`, {
    token,
  });
  const latestCommitSha = refData.object.sha;
  const latestCommit = await ghFetch(
    `/repos/${owner}/${repo}/git/commits/${latestCommitSha}`,
    { token }
  );
  const baseTreeSha = latestCommit.tree.sha;
  const treeData = await ghFetch(
    `/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
    { token }
  );

  if (treeData.truncated) {
    throw new Error(
      "شجرة المستودع على GitHub كبيرة جداً ومقتطعة (truncated). يرجى استخدام git CLI."
    );
  }

  const remoteFiles = new Map();
  for (const node of treeData.tree) {
    if (node.type === "blob") {
      remoteFiles.set(node.path, { sha: node.sha, mode: node.mode || "100644" });
    }
  }

  // 2. Scan local workspace
  const gitignoreRules = loadGitignoreRules();
  const localFiles = collectLocalFiles(gitignoreRules);

  const added = [];
  const modified = [];
  const remoteOnly = [];

  for (const [relPath, fileInfo] of localFiles.entries()) {
    const remote = remoteFiles.get(relPath);
    if (!remote) {
      added.push(fileInfo);
    } else if (remote.sha !== fileInfo.rawSha && remote.sha !== fileInfo.lfSha) {
      modified.push({ ...fileInfo, remoteMode: remote.mode });
    }
  }

  for (const relPath of remoteFiles.keys()) {
    if (!localFiles.has(relPath) && !relPath.startsWith(".github/")) {
      remoteOnly.push(relPath);
    }
  }

  added.sort((a, b) => a.relPath.localeCompare(b.relPath));
  modified.sort((a, b) => a.relPath.localeCompare(b.relPath));
  remoteOnly.sort((a, b) => a.localeCompare(b));

  // 3. Print Diff Summary
  console.log("");
  console.log(
    `  آخر Commit على GitHub: ${C.yellow}${latestCommitSha.slice(0, 7)}${C.reset} — ${C.dim}${latestCommit.message.split("\n")[0]}${C.reset}`
  );
  console.log(
    `  ملخص المقارنة: ${C.green}+${added.length} جديد${C.reset}  │  ${C.yellow}~${modified.length} معدّل${C.reset}  │  ${C.dim}محذوف محلياً: ${remoteOnly.length}${C.reset}`
  );

  if (added.length > 0) {
    console.log(`\n  ${C.green}${C.bold}ملفات جديدة (+${added.length}):${C.reset}`);
    for (const f of added) {
      console.log(`    ${C.green}+${C.reset} ${f.relPath}`);
    }
  }
  if (modified.length > 0) {
    console.log(`\n  ${C.yellow}${C.bold}ملفات معدّلة (~${modified.length}):${C.reset}`);
    for (const f of modified) {
      console.log(`    ${C.yellow}~${C.reset} ${f.relPath}`);
    }
  }
  if (remoteOnly.length > 0) {
    const deleteNote = opts.deleteRemote
      ? `${C.red}(سيتم حذفها من GitHub)${C.reset}`
      : `${C.dim}(لن تُحذف إلا بإضافة --delete)${C.reset}`;
    console.log(`\n  ${C.dim}ملفات موجودة على GitHub وغير موجودة محلياً (${remoteOnly.length})${C.reset} ${deleteNote}:`);
    for (const p of remoteOnly.slice(0, 15)) {
      console.log(`    ${C.dim}-${C.reset} ${p}`);
    }
    if (remoteOnly.length > 15) {
      console.log(`    ${C.dim}... و ${remoteOnly.length - 15} ملفات أخرى${C.reset}`);
    }
  }

  const filesToUpload = [...added, ...modified];
  const filesToDelete = opts.deleteRemote ? remoteOnly : [];

  if (filesToUpload.length === 0 && filesToDelete.length === 0) {
    console.log("");
    logOk("جميع الملفات متطابقة تماماً مع GitHub — لا توجد تعديلات للرفع!");
    return;
  }

  if (opts.statusOnly) {
    console.log("");
    logInfo("وضع المعاينة فقط (--status). للرفع الفعلي شغّل: npm run push -- \"وصف التعديل\"");
    return;
  }

  // 4. Secret content scan BEFORE touching GitHub
  for (const fileInfo of filesToUpload) {
    if (!fileInfo.binary) {
      const leak = scanForAccidentalSecrets(
        fileInfo.relPath,
        fileInfo.uploadBuffer.toString("utf8")
      );
      if (leak) {
        throw new Error(
          `تم اكتشاف مفتاح سري محتمل داخل الملف: ${leak} — تم إيقاف الرفع فوراً لحماية حسابك!`
        );
      }
    }
  }

  // 5. Ensure GITHUB_TOKEN is configured & valid
  if (!token) {
    if (process.stdin.isTTY) {
      token = await runTokenSetupWizard(owner, repo);
    } else {
      throw new Error(
        "لم يتم العثور على GITHUB_TOKEN في .env.local. شغّل أولاً: npm run github:setup (أو أضف GITHUB_TOKEN=ghp_... داخل .env.local)."
      );
    }
  } else {
    await verifyToken(token, owner, repo);
  }

  // 6. Commit message & confirmation
  let commitMessage = opts.message;
  if (!commitMessage && (opts.interactive || process.stdin.isTTY)) {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const defaultMsg = `Update ERP (${added.length} added, ${modified.length} modified) — ${stamp}`;
    console.log("");
    const userMsg = await ask(
      `اكتب وصف التعديل (أو اضغط Enter لاستخدام "${defaultMsg}"): `
    );
    commitMessage = userMsg || defaultMsg;
  } else if (!commitMessage) {
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
    commitMessage = `Update Pro Pyramakerz ERP (${added.length} added, ${modified.length} modified) — ${stamp}`;
  }

  if (opts.interactive && !opts.yes) {
    const confirm = await ask(
      `\nتأكيد رفع ${filesToUpload.length} ملف إلى ${owner}/${repo}@${branch}؟ (Y/n): `
    );
    if (confirm !== "" && !/^y(es)?$/i.test(confirm)) {
      logWarn("تم إلغاء عملية الرفع.");
      return;
    }
  }

  // 7. Run typecheck quality gate unless skipped
  if (!opts.skipCheck) {
    const hasCodeChanges = filesToUpload.some((f) =>
      /\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(f.relPath)
    );
    if (hasCodeChanges) {
      runTypecheck();
    }
  }

  // 8. Upload blobs in parallel
  console.log("");
  logInfo(`جارٍ رفع ${filesToUpload.length} ملف إلى GitHub...`);
  const treeEntries =
    filesToUpload.length > 0
      ? await uploadBlobsInBatches(filesToUpload, owner, repo, token)
      : [];

  for (const delPath of filesToDelete) {
    treeEntries.push({
      path: delPath,
      mode: "100644",
      type: "blob",
      sha: null,
    });
  }

  // 9. Create new Git Tree
  logInfo("جارٍ بناء شجرة الـ Commit الجديدة...");
  const newTree = await ghFetch(`/repos/${owner}/${repo}/git/trees`, {
    method: "POST",
    token,
    body: {
      base_tree: baseTreeSha,
      tree: treeEntries,
    },
  });

  // 10. Create Commit pointing to latestCommitSha
  const newCommit = await ghFetch(`/repos/${owner}/${repo}/git/commits`, {
    method: "POST",
    token,
    body: {
      message: commitMessage,
      tree: newTree.sha,
      parents: [latestCommitSha],
    },
  });

  // 11. Fast-forward branch ref (force: false for safety)
  await ghFetch(`/repos/${owner}/${repo}/git/refs/heads/${branch}`, {
    method: "PATCH",
    token,
    body: {
      sha: newCommit.sha,
      force: false,
    },
  });

  console.log("");
  console.log(`${C.green}${C.bold}═══════════════════════════════════════════════════════════${C.reset}`);
  logOk(`تم رفع جميع التعديلات إلى GitHub بنجاح في Commit واحد!`);
  console.log(`  Commit SHA : ${C.yellow}${newCommit.sha.slice(0, 7)}${C.reset}`);
  console.log(`  الرسالة    : ${commitMessage}`);
  console.log(
    `  الرابط     : ${C.blue}https://github.com/${owner}/${repo}/commit/${newCommit.sha}${C.reset}`
  );
  console.log(`  Vercel     : سيبدأ النشر التلقائي (Auto-Deploy) خلال ثوانٍ.`);
  console.log(`${C.green}${C.bold}═══════════════════════════════════════════════════════════${C.reset}`);
  console.log("");
}

main().catch((err) => {
  console.log("");
  logErr(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
