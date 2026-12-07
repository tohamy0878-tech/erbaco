import type { Locale } from "@/types/erp";

export interface PdfTableColumn {
  key: string;
  header: string;
  align?: "start" | "end" | "center";
  mono?: boolean;
}

export interface PdfTableSection {
  sectionTitle?: string;
  columns: PdfTableColumn[];
  rows: Array<Record<string, string | number | null | undefined>>;
  footerRow?: Record<string, string | number | null | undefined>;
}

export interface BrandedPdfReportInput {
  title: string;
  subtitle?: string;
  companyName: string;
  companyCode?: string;
  currency?: string;
  locale: Locale;
  summaryCards?: Array<{ label: string; value: string }>;
  tables: PdfTableSection[];
}

function escapeHtml(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a publication-grade, branded Arabic RTL / English LTR printable PDF document
 * with proper Arabic glyph shaping (`Cairo` font), tabular numbers (`JetBrains Mono`),
 * company header, repeating table headers across pages, and invokes the browser's native
 * "Save as PDF / Print" dialog.
 */
export function exportBrandedPdfDocument(input: BrandedPdfReportInput): void {
  if (typeof window === "undefined") return;

  const isAr = input.locale === "ar";
  const dir = isAr ? "rtl" : "ltr";
  const printedAt = new Date().toLocaleString(isAr ? "ar-EG" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const summaryHtml =
    input.summaryCards && input.summaryCards.length > 0
      ? `<div class="kpi-grid">${input.summaryCards
        .map(
          (card) => `
          <div class="kpi-card">
            <div class="kpi-label">${escapeHtml(card.label)}</div>
            <div class="kpi-value">${escapeHtml(card.value)}</div>
          </div>`
        )
        .join("")}</div>`
      : "";

  const tablesHtml = input.tables
    .map((tbl) => {
      const headCells = tbl.columns
        .map((col) => {
          const alignClass =
            col.align === "end"
              ? "text-end"
              : col.align === "center"
                ? "text-center"
                : "text-start";
          return `<th class="${alignClass}">${escapeHtml(col.header)}</th>`;
        })
        .join("");

      const bodyRows = tbl.rows
        .map((row) => {
          const tds = tbl.columns
            .map((col) => {
              const alignClass =
                col.align === "end"
                  ? "text-end"
                  : col.align === "center"
                    ? "text-center"
                    : "text-start";
              const monoClass = col.mono ? "mono" : "";
              return `<td class="${alignClass} ${monoClass}">${escapeHtml(
                row[col.key]
              )}</td>`;
            })
            .join("");
          return `<tr>${tds}</tr>`;
        })
        .join("");

      const footerHtml = tbl.footerRow
        ? `<tfoot><tr>${tbl.columns
          .map((col) => {
            const alignClass =
              col.align === "end"
                ? "text-end"
                : col.align === "center"
                  ? "text-center"
                  : "text-start";
            const monoClass = col.mono ? "mono" : "";
            return `<td class="${alignClass} ${monoClass}">${escapeHtml(
              tbl.footerRow?.[col.key]
            )}</td>`;
          })
          .join("")}</tr></tfoot>`
        : "";

      return `
        <section class="table-section">
          ${tbl.sectionTitle
          ? `<h2 class="section-title">${escapeHtml(tbl.sectionTitle)}</h2>`
          : ""
        }
          <table>
            <thead><tr>${headCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
            ${footerHtml}
          </table>
        </section>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="${input.locale}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(input.title)} — ${escapeHtml(input.companyName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      color: #0f172a;
      background: #ffffff;
      font-family: ${isAr
      ? "'Cairo', 'Inter', system-ui, sans-serif"
      : "'Inter', 'Cairo', system-ui, sans-serif"
    };
      font-size: 11px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2.5px solid #ea580c;
      padding-bottom: 12px;
      margin-bottom: 16px;
      gap: 16px;
    }
    .brand-title {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 2px 0;
    }
    .brand-sub {
      font-size: 11px;
      color: #475569;
      margin: 0;
    }
    .meta-box {
      text-align: ${isAr ? "left" : "right"};
      font-size: 10px;
      color: #475569;
    }
    .meta-pill {
      display: inline-block;
      background: #fff7ed;
      color: #c2410c;
      border: 1px solid #fed7aa;
      border-radius: 999px;
      padding: 2px 8px;
      font-weight: 700;
      margin-bottom: 4px;
    }
    .report-title-bar {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 14px;
    }
    .report-title-bar h1 {
      font-size: 15px;
      font-weight: 800;
      margin: 0 0 2px 0;
      color: #0f172a;
    }
    .report-title-bar p {
      font-size: 11px;
      margin: 0;
      color: #64748b;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 16px;
    }
    .kpi-card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
      background: #ffffff;
    }
    .kpi-label {
      font-size: 10px;
      color: #64748b;
      margin-bottom: 3px;
    }
    .kpi-value {
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }
    .table-section {
      margin-bottom: 18px;
      page-break-inside: auto;
    }
    .section-title {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #e2e8f0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #0f172a;
      color: #ffffff;
      font-weight: 700;
      padding: 6px 8px;
      border: 1px solid #0f172a;
    }
    td {
      padding: 5.5px 8px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tfoot td {
      background: #fff7ed;
      font-weight: 800;
      border-top: 2px solid #ea580c;
      color: #0f172a;
    }
    .text-start { text-align: ${isAr ? "right" : "left"}; }
    .text-end { text-align: ${isAr ? "left" : "right"}; }
    .text-center { text-align: center; }
    .mono {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
      direction: ltr;
    }
    .doc-footer {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #64748b;
    }
    .no-print {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
    }
    .btn-print {
      background: #ea580c;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 7px 14px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">
      ${isAr ? "حفظ كملف PDF / طباعة" : "Save as PDF / Print"}
    </button>
  </div>

  <header class="doc-header">
    <div style="display:flex;align-items:center;gap:12px;">
      <img src="${typeof window !== "undefined" ? window.location.origin : ""}/brand/pyramakerz-logo.png" alt="Pyramakerz" style="height:28px;width:auto;object-fit:contain;" />
      <div>
        <p class="brand-title">${escapeHtml(input.companyName)}</p>
        <p class="brand-sub">
          ${isAr ? "منظومة برو بريمكيزر جلوبل للإدارة المالية والمحاسبية" : "Pro Pyramakerz Global — Multi-Company Financial ERP"}
        </p>
      </div>
    </div>
    <div class="meta-box">
      ${input.companyCode || input.currency
      ? `<div class="meta-pill">${escapeHtml(
        [input.companyCode, input.currency].filter(Boolean).join(" • ")
      )}</div><br/>`
      : ""
    }
      <div>${isAr ? "تاريخ الإصدار:" : "Generated:"} ${escapeHtml(printedAt)}</div>
    </div>
  </header>

  <div class="report-title-bar">
    <h1>${escapeHtml(input.title)}</h1>
    ${input.subtitle ? `<p>${escapeHtml(input.subtitle)}</p>` : ""}
  </div>

  ${summaryHtml}
  ${tablesHtml}

  <footer class="doc-footer">
    <span>${isAr
      ? "تقرير محاسبي رسمي صادر من منظومة برو بريمكيزر جلوبل (Pyramakerz®) — جميع الأرقام مشتقة من القيود المرحّلة"
      : "Official Accounting Report generated by Pro Pyramakerz Global (Pyramakerz®) ERP"
    }</span>
    <span>${escapeHtml(printedAt)}</span>
  </footer>

  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 350);
    });
  </script>
</body>
</html>`;

  const printWin = window.open("", "_blank", "width=1024,height=768");
  if (!printWin) {
    // Fallback if popup blocker blocked window.open
    window.print();
    return;
  }
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}
