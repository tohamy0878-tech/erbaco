import type { Locale } from "@/types/erp";
import type {
  ExcelColumnDef,
  ExcelSheetInput,
  ParsedCoaImportRow,
} from "@/lib/export-import/excel-engine";

export type { ExcelColumnDef, ExcelSheetInput, ParsedCoaImportRow };

/**
 * Lazy-loads the `xlsx` workbook engine ONLY when a user clicks an Excel export
 * button, keeping ~280 KB out of initial client bundles across every ERP page.
 */
export async function exportMultiSheetExcelXlsx(params: {
  filename: string;
  sheets: ExcelSheetInput[];
  rtl?: boolean;
}): Promise<void> {
  const mod = await import("@/lib/export-import/excel-engine");
  mod.exportMultiSheetExcelXlsx(params);
}

export async function exportTableToExcelXlsx(params: {
  filename: string;
  sheetName: string;
  title?: string;
  subtitle?: string;
  columns: ExcelColumnDef[];
  rows: Array<Record<string, string | number | boolean | null | undefined>>;
  rtl?: boolean;
}): Promise<void> {
  const mod = await import("@/lib/export-import/excel-engine");
  mod.exportTableToExcelXlsx(params);
}

export async function downloadChartOfAccountsTemplateXlsx(
  locale: Locale
): Promise<void> {
  const mod = await import("@/lib/export-import/excel-engine");
  mod.downloadChartOfAccountsTemplateXlsx(locale);
}

export async function parseChartOfAccountsFromExcelBufferLazy(
  buffer: ArrayBuffer
): Promise<ParsedCoaImportRow[]> {
  const mod = await import("@/lib/export-import/excel-engine");
  return mod.parseChartOfAccountsFromExcelBuffer(buffer);
}
