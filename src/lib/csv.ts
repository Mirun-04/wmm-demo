import { canViewFinancials } from "@/lib/rbac";
import type { RoleName } from "@/types";

/**
 * Shared CSV export helper for every Export button (Events, Tasks, Budget,
 * Vendors, Documents, Audit log).
 *
 * Builds header row AND every data row from the SAME column definition array,
 * guaranteeing exact alignment. Reused by src/lib/export.ts for Excel (.xlsx).
 */

export type CsvColumnCategory = "default" | "financial" | "revenue_or_margin";

export type ExportColumnType = "text" | "date" | "inr" | "percent" | "number";

export interface CsvColumnDef<T> {
  key: string;
  label: string;
  get: (row: T) => unknown;
  category?: CsvColumnCategory;
  /** Optional cell type hint used by Excel (.xlsx) export formatting. */
  type?: ExportColumnType;
  /** Optional raw value getter for Excel (.xlsx) when CSV formats a string (e.g. INR/percent). */
  getExcelValue?: (row: T) => unknown;
}

export type ExportColumnDef<T> = CsvColumnDef<T>;

const FINANCIAL_LABEL_RE =
  /\b(budget|revenue|cost|gross\s*profit|margin|spend|estimate|approved|committed|actual|variance|quote|price)\b/i;

const REVENUE_MARGIN_RE = /\b(revenue|margin)\b/i;

export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const str = String(value);
  if (str === "undefined" || str === "null") return "";
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatCsvDate(value: string | null | undefined): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toISOString().slice(0, 10);
}

export function formatCsvMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return String(Math.round(value));
}

export function filterCsvColumnsForRole<T>(
  columns: readonly CsvColumnDef<T>[],
  role: RoleName
): CsvColumnDef<T>[] {
  if (!canViewFinancials(role)) {
    return columns.filter(
      (col) =>
        col.category !== "financial" &&
        col.category !== "revenue_or_margin" &&
        !FINANCIAL_LABEL_RE.test(col.label) &&
        !FINANCIAL_LABEL_RE.test(col.key)
    );
  }
  if (role === "Ops / Producer") {
    return columns.filter(
      (col) =>
        col.category !== "revenue_or_margin" &&
        !REVENUE_MARGIN_RE.test(col.label) &&
        !REVENUE_MARGIN_RE.test(col.key)
    );
  }
  return [...columns];
}

export function buildCsv<T>(
  columns: readonly CsvColumnDef<T>[],
  rows: readonly T[],
  role?: RoleName
): { content: string; columns: CsvColumnDef<T>[]; rowCount: number } {
  const activeCols = role ? filterCsvColumnsForRole(columns, role) : [...columns];
  const headerLine = activeCols.map((c) => escapeCsvValue(c.label)).join(",");
  const dataLines = rows.map((row) =>
    activeCols.map((c) => escapeCsvValue(c.get(row))).join(",")
  );
  // UTF-8 BOM (\uFEFF) so Excel reads symbols and accents cleanly
  const content = `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
  return { content, columns: activeCols, rowCount: rows.length };
}

export function buildExportFilename(
  section: string,
  ext: "csv" | "xlsx",
  dateIso?: string
): string {
  const cleanSection = section.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const stamp =
    dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
      ? dateIso
      : new Date().toISOString().slice(0, 10);
  return `wmm-${cleanSection}-${stamp}.${ext}`;
}

export function buildCsvFilename(section: string, dateIso?: string): string {
  return buildExportFilename(section, "csv", dateIso);
}

export function exportCsv<T>(
  section: string,
  columns: readonly CsvColumnDef<T>[],
  rows: readonly T[],
  role?: RoleName,
  dateIso?: string
): { filename: string; columnCount: number; rowCount: number } {
  const { content, columns: activeCols, rowCount } = buildCsv(columns, rows, role);
  const filename = buildExportFilename(section, "csv", dateIso);
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return { filename, columnCount: activeCols.length, rowCount };
}
