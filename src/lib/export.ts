import type { RoleName } from "@/types";
import {
  buildExportFilename,
  exportCsv,
  filterCsvColumnsForRole,
  type ExportColumnDef,
} from "@/lib/csv";

const INR_EXCEL_FORMAT = "[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0";
const DATE_EXCEL_FORMAT = "dd mmm yyyy";
const PERCENT_EXCEL_FORMAT = "0.00";
const MAX_COL_WIDTH = 40;
const MIN_COL_WIDTH = 10;

function parseExcelDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const d = new Date(`${str.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseExcelNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const num = Number(String(value).trim());
  return Number.isFinite(num) ? num : null;
}

/**
 * Dynamically imports exceljs ONLY when the user triggers an Excel export,
 * keeping it completely out of the initial page bundle.
 */
export async function exportExcel<T>(
  section: string,
  sheetName: string,
  columns: readonly ExportColumnDef<T>[],
  rows: readonly T[],
  role?: RoleName,
  dateIso?: string
): Promise<{ filename: string; columnCount: number; rowCount: number }> {
  const ExcelJS = await import("exceljs");
  const WorkbookCtor = ExcelJS.Workbook ?? ExcelJS.default?.Workbook;
  const workbook = new WorkbookCtor();
  workbook.creator = "WMM Event & Activity Platform";
  workbook.created = new Date();

  const activeCols = role ? filterCsvColumnsForRole(columns, role) : [...columns];
  const safeSheetName = sheetName.slice(0, 31).replace(/[\\/?*[\]:]/g, " ") || "Export";
  const sheet = workbook.addWorksheet(safeSheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  // Header row (bold + light grey fill)
  const headerLabels = activeCols.map((col) => {
    if (col.type === "inr" && !/\(INR\)\s*$/i.test(col.label)) {
      return `${col.label} (INR)`;
    }
    return col.label;
  });

  const headerRow = sheet.addRow(headerLabels);
  headerRow.font = { bold: true, color: { argb: "FF1F2433" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE8E7E3" },
  };
  headerRow.alignment = { vertical: "middle" };
  headerRow.height = 24;

  // Track max text lengths for auto-fitting column widths (capped at 40 chars)
  const maxWidths = headerLabels.map((lbl) => lbl.length + 2);

  // Data rows (built from the EXACT same activeCols array)
  rows.forEach((row) => {
    const excelRow = sheet.addRow(activeCols.map(() => null));
    activeCols.forEach((col, idx) => {
      const cell = excelRow.getCell(idx + 1);
      const raw = col.getExcelValue ? col.getExcelValue(row) : col.get(row);
      const colType = col.type ?? "text";

      if (raw === null || raw === undefined || raw === "" || raw === "null" || raw === "undefined") {
        cell.value = null;
        return;
      }

      if (colType === "date") {
        const dt = parseExcelDate(raw);
        if (dt) {
          cell.value = dt;
          cell.numFmt = DATE_EXCEL_FORMAT;
          maxWidths[idx] = Math.max(maxWidths[idx], 13);
        } else {
          cell.value = String(raw);
          cell.numFmt = "@";
          maxWidths[idx] = Math.max(maxWidths[idx], String(raw).length);
        }
        return;
      }

      if (colType === "inr") {
        const num = parseExcelNumber(raw);
        if (num !== null) {
          cell.value = Math.round(num);
          cell.numFmt = INR_EXCEL_FORMAT;
          cell.alignment = { horizontal: "right" };
          maxWidths[idx] = Math.max(maxWidths[idx], String(Math.round(num)).length + 4);
        } else {
          cell.value = null;
        }
        return;
      }

      if (colType === "percent") {
        const num = parseExcelNumber(raw);
        if (num !== null) {
          cell.value = Number(num.toFixed(2));
          cell.numFmt = PERCENT_EXCEL_FORMAT;
          cell.alignment = { horizontal: "right" };
          maxWidths[idx] = Math.max(maxWidths[idx], 10);
        } else {
          cell.value = null;
        }
        return;
      }

      if (colType === "number") {
        const num = parseExcelNumber(raw);
        if (num !== null) {
          cell.value = num;
          maxWidths[idx] = Math.max(maxWidths[idx], String(num).length + 2);
        } else {
          cell.value = null;
        }
        return;
      }

      // Text: force "@" format so codes like WMM-2026-001 never auto-parse
      const textVal = String(raw);
      cell.value = textVal;
      cell.numFmt = "@";
      maxWidths[idx] = Math.max(maxWidths[idx], textVal.length);
    });
  });

  // Apply fitted column widths (min 10, max 40 chars)
  activeCols.forEach((_, idx) => {
    const col = sheet.getColumn(idx + 1);
    col.width = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, maxWidths[idx] + 2));
  });

  // Auto-filter on header row
  if (activeCols.length > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: activeCols.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = buildExportFilename(section, "xlsx", dateIso);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, columnCount: activeCols.length, rowCount: rows.length };
}

export { exportCsv, type ExportColumnDef };

/* ── Zero-dependency pure-TypeScript PDF 1.4 table generator ──────────────── */

function sanitizePdfText(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  if (raw === "null" || raw === "undefined") return "";
  // Helvetica WinAnsi encoding: replace common Unicode punctuation cleanly
  return raw
    .replace(/₹/g, "INR ")
    .replace(/[–—]/g, "-")
    .replace(/[•·]/g, "|")
    .replace(/[→]/g, "->")
    .replace(/[−]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .trim();
}

function truncatePdfCell(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 2) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 2)}..`;
}

/**
 * Generates a clean landscape table PDF (.pdf) using the EXACT same column
 * definitions, active filters, and role-stripping rules as CSV and Excel.
 */
export function exportPdf<T>(
  section: string,
  title: string,
  columns: readonly ExportColumnDef<T>[],
  rows: readonly T[],
  role?: RoleName,
  dateIso?: string
): { filename: string; columnCount: number; rowCount: number } {
  const activeCols = role ? filterCsvColumnsForRole(columns, role) : [...columns];
  const pageWidth = 842; // A4 landscape (pt)
  const pageHeight = 595;
  const margin = 28;
  const usableWidth = pageWidth - margin * 2;
  const colCount = Math.max(1, activeCols.length);
  const colWidth = usableWidth / colCount;
  const maxCharsPerCell = Math.max(8, Math.floor(colWidth / 4.4));
  const rowHeight = 16;
  const headerTopY = pageHeight - 54;
  const rowsPerPage = Math.max(1, Math.floor((headerTopY - 46) / rowHeight));
  const stamp =
    dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
      ? dateIso
      : new Date().toISOString().slice(0, 10);

  const pageStreams: string[] = [];
  const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));

  for (let p = 0; p < totalPages; p++) {
    const slice = rows.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    const cmds: string[] = [];

    // Title
    cmds.push("0.12 0.14 0.2 rg");
    cmds.push("BT /F2 12 Tf 28 564 Td (" + sanitizePdfText(title) + ") Tj ET");
    cmds.push("0.36 0.42 0.44 rg");
    cmds.push(
      `BT /F1 8 Tf 28 551 Td (${sanitizePdfText(
        `Exported ${stamp} | ${rows.length} rows | Page ${p + 1} of ${totalPages}`
      )}) Tj ET`
    );

    // Table header bar
    cmds.push("0.91 0.91 0.89 rg");
    cmds.push(`${margin} ${headerTopY - 14} ${usableWidth.toFixed(1)} 16 re f`);
    cmds.push("0.12 0.14 0.2 rg");
    activeCols.forEach((col, i) => {
      const x = margin + i * colWidth + 3;
      const lbl = truncatePdfCell(sanitizePdfText(col.label), maxCharsPerCell);
      cmds.push(`BT /F2 7 Tf ${x.toFixed(1)} ${headerTopY - 9} Td (${lbl}) Tj ET`);
    });

    // Data rows
    slice.forEach((row, rIdx) => {
      const y = headerTopY - 14 - (rIdx + 1) * rowHeight;
      if (rIdx % 2 === 1) {
        cmds.push("0.96 0.96 0.94 rg");
        cmds.push(`${margin} ${y} ${usableWidth.toFixed(1)} ${rowHeight} re f`);
      }
      cmds.push("0.85 0.85 0.82 RG 0.4 w");
      cmds.push(`${margin} ${y} m ${margin + usableWidth} ${y} l S`);
      cmds.push("0.12 0.14 0.2 rg");
      activeCols.forEach((col, cIdx) => {
        const x = margin + cIdx * colWidth + 3;
        const val = truncatePdfCell(sanitizePdfText(col.get(row)), maxCharsPerCell);
        cmds.push(`BT /F1 6.8 Tf ${x.toFixed(1)} ${y + 5} Td (${val}) Tj ET`);
      });
    });

    pageStreams.push(cmds.join("\n"));
  }

  // Assemble minimal valid PDF 1.4 document
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  const pageIds: number[] = [];
  for (const stream of pageStreams) {
    const contentId = addObj(
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds
    .map((id) => `${id} 0 R`)
    .join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const cleanSection = section.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const filename = `wmm-${cleanSection}-${stamp}.pdf`;
  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, columnCount: activeCols.length, rowCount: rows.length };
}

/* ── Zero-dependency pure-TypeScript DOCX (OOXML ZIP) table generator ─────── */

function escapeXml(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  if (raw === "null" || raw === "undefined") return "";
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val, true);
}

function writeU32(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

function buildUncompressedZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const enc = new TextEncoder();
  const entries = files.map((f) => {
    const nameBytes = enc.encode(f.name);
    const dataBytes = enc.encode(f.content);
    return { nameBytes, dataBytes, crc: crc32(dataBytes) };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const e of entries) {
    localTotal += 30 + e.nameBytes.length + e.dataBytes.length;
    centralTotal += 46 + e.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  const localOffsets: number[] = [];

  let pos = 0;
  for (const e of entries) {
    localOffsets.push(pos);
    writeU32(view, pos, 0x04034b50); // local header signature
    writeU16(view, pos + 4, 20); // version needed
    writeU16(view, pos + 6, 0); // flags
    writeU16(view, pos + 8, 0); // compression: store (0)
    writeU16(view, pos + 10, 0); // mod time
    writeU16(view, pos + 12, 0); // mod date
    writeU32(view, pos + 14, e.crc);
    writeU32(view, pos + 18, e.dataBytes.length);
    writeU32(view, pos + 22, e.dataBytes.length);
    writeU16(view, pos + 26, e.nameBytes.length);
    writeU16(view, pos + 28, 0); // extra length
    out.set(e.nameBytes, pos + 30);
    out.set(e.dataBytes, pos + 30 + e.nameBytes.length);
    pos += 30 + e.nameBytes.length + e.dataBytes.length;
  }

  const centralStart = pos;
  entries.forEach((e, idx) => {
    writeU32(view, pos, 0x02014b50); // central directory signature
    writeU16(view, pos + 4, 20); // version made by
    writeU16(view, pos + 6, 20); // version needed
    writeU16(view, pos + 8, 0); // flags
    writeU16(view, pos + 10, 0); // compression: store
    writeU16(view, pos + 12, 0); // time
    writeU16(view, pos + 14, 0); // date
    writeU32(view, pos + 16, e.crc);
    writeU32(view, pos + 20, e.dataBytes.length);
    writeU32(view, pos + 24, e.dataBytes.length);
    writeU16(view, pos + 28, e.nameBytes.length);
    writeU16(view, pos + 30, 0); // extra
    writeU16(view, pos + 32, 0); // comment
    writeU16(view, pos + 34, 0); // disk
    writeU16(view, pos + 36, 0); // internal attrs
    writeU32(view, pos + 38, 0); // external attrs
    writeU32(view, pos + 42, localOffsets[idx]);
    out.set(e.nameBytes, pos + 46);
    pos += 46 + e.nameBytes.length;
  });

  // End of central directory record
  writeU32(view, pos, 0x06054b50);
  writeU16(view, pos + 4, 0);
  writeU16(view, pos + 6, 0);
  writeU16(view, pos + 8, entries.length);
  writeU16(view, pos + 10, entries.length);
  writeU32(view, pos + 12, centralTotal);
  writeU32(view, pos + 16, centralStart);
  writeU16(view, pos + 20, 0);

  return out;
}

/**
 * Generates a real valid Word (.docx) table document using the exact same
 * column definitions, active filters, and role-stripping rules as CSV/Excel/PDF.
 */
export function exportDocx<T>(
  section: string,
  title: string,
  columns: readonly ExportColumnDef<T>[],
  rows: readonly T[],
  role?: RoleName,
  dateIso?: string
): { filename: string; columnCount: number; rowCount: number } {
  const activeCols = role ? filterCsvColumnsForRole(columns, role) : [...columns];
  const stamp =
    dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
      ? dateIso
      : new Date().toISOString().slice(0, 10);

  const cellXml = (text: string, isHeader: boolean) => {
    const shade = isHeader
      ? `<w:shd w:val="clear" w:color="auto" w:fill="E8E7E3"/>`
      : "";
    const bold = isHeader ? `<w:b/>` : "";
    return `<w:tc><w:tcPr>${shade}</w:tcPr><w:p><w:r><w:rPr>${bold}<w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${escapeXml(
      text
    )}</w:t></w:r></w:p></w:tc>`;
  };

  const headerRowXml = `<w:tr>${activeCols
    .map((c) => cellXml(c.label, true))
    .join("")}</w:tr>`;
  const bodyRowsXml = rows
    .map(
      (r) =>
        `<w:tr>${activeCols.map((c) => cellXml(String(c.get(r) ?? ""), false)).join("")}</w:tr>`
    )
    .join("");

  const documentXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>` +
    `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>` +
    `<w:p><w:r><w:rPr><w:color w:val="5B6B70"/><w:sz w:val="18"/></w:rPr><w:t>${escapeXml(
      `Exported ${stamp} · ${rows.length} rows`
    )}</w:t></w:r></w:p>` +
    `<w:tbl>` +
    `<w:tblPr><w:tblBorders>` +
    `<w:top w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `<w:left w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `<w:bottom w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `<w:right w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `<w:insideH w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `<w:insideV w:val="single" w:sz="4" w:color="D9D8D2"/>` +
    `</w:tblBorders></w:tblPr>` +
    headerRowXml +
    bodyRowsXml +
    `</w:tbl>` +
    `<w:sectPr><w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/>` +
    `<w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr>` +
    `</w:body></w:document>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;

  const relsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;

  const zipBytes = buildUncompressedZip([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: relsXml },
    { name: "word/document.xml", content: documentXml },
  ]);

  const cleanSection = section.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const filename = `wmm-${cleanSection}-${stamp}.docx`;
  const blob = new Blob([zipBytes as unknown as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, columnCount: activeCols.length, rowCount: rows.length };
}
