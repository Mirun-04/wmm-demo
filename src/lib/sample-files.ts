import type { DocumentRecord } from "@/types";
import { formatShortEventId } from "@/lib/event-code";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizePdfText(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(files: Array<{ name: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const sum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5980, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5980, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const all = [...localParts, ...centralParts, end];
  const totalLength = all.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(totalLength);
  let pos = 0;
  for (const p of all) {
    out.set(p, pos);
    pos += p.length;
  }
  return new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export function buildValidPdfBlob(lines: string[]): Blob {
  const safeLines = lines.map(sanitizePdfText);
  const streamParts = ["BT", "/F2 14 Tf", "50 760 Td", `(${safeLines[0] ?? "WMM Document"}) Tj`];
  streamParts.push("/F1 10 Tf");
  streamParts.push("0 -24 Td");
  for (let i = 1; i < safeLines.length; i++) {
    streamParts.push(`(${safeLines[i]}) Tj`);
    streamParts.push("0 -16 Td");
  }
  streamParts.push("ET");
  const stream = streamParts.join("\n");

  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objs.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function buildValidDocxBlob(title: string, lines: string[]): Blob {
  const paragraphs = [
    `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${escapeXml(title)}</w:t></w:r></w:p>`,
    ...lines.map(
      (line) =>
        `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
    ),
  ].join("");

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;
  const rels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;
  const docXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr/></w:body></w:document>`;

  return buildStoredZip([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rels },
    { name: "word/document.xml", content: docXml },
  ]);
}

export async function buildValidXlsxBlob(
  title: string,
  rows: Array<[string, string]>
): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Document");
  ws.addRow(["Field", "Value"]).font = { bold: true };
  ws.addRow(["Title", title]);
  for (const [k, v] of rows) ws.addRow([k, v]);
  ws.getColumn(1).width = 22;
  ws.getColumn(2).width = 48;
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export async function buildValidPngBlob(title: string, lines: string[]): Promise<Blob> {
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 420;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#F6F5F1";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#D9D8D2";
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
      ctx.fillStyle = "#C49672";
      ctx.fillRect(40, 44, 6, 36);
      ctx.fillStyle = "#1F2433";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(title.slice(0, 42), 60, 68);
      ctx.fillStyle = "#5B6B70";
      ctx.font = "14px sans-serif";
      lines.slice(0, 10).forEach((line, idx) => {
        ctx.fillText(line.slice(0, 72), 48, 120 + idx * 26);
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png")
      );
      if (blob) return blob;
    }
  }
  // Minimal valid 1x1 PNG fallback
  const b64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

export function getMimeTypeForExt(ext: string): string {
  switch (ext.toUpperCase()) {
    case "PDF":
      return "application/pdf";
    case "DOCX":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "XLSX":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "PNG":
      return "image/png";
    case "JPG":
    case "JPEG":
      return "image/jpeg";
    case "CSV":
      return "text/csv;charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

export async function generateSampleDocumentBlob(
  doc: DocumentRecord,
  uploadedByName: string
): Promise<Blob> {
  const shortCode = formatShortEventId(doc.event_code);
  const infoLines = [
    `Document Type: ${doc.doc_type}`,
    `Event ID: ${shortCode}`,
    `Filename: ${doc.file_name}`,
    `Uploaded By: ${uploadedByName}`,
    `Uploaded (UTC): ${doc.uploaded_at_utc.slice(0, 16).replace("T", " ")} UTC`,
    `Notes: ${doc.notes || "-"}`,
    "",
    doc.preview_summary,
    "",
    "Sample document generated by WMM Prototype.",
  ];

  const ext = doc.file_ext.toUpperCase();
  if (ext === "PDF") return buildValidPdfBlob([doc.title, ...infoLines]);
  if (ext === "DOCX") return buildValidDocxBlob(doc.title, infoLines);
  if (ext === "XLSX") {
    return buildValidXlsxBlob(doc.title, [
      ["Document Type", doc.doc_type],
      ["Event ID", shortCode],
      ["Filename", doc.file_name],
      ["Uploaded By", uploadedByName],
      ["Uploaded (UTC)", doc.uploaded_at_utc],
      ["Notes", doc.notes || "-"],
      ["Summary", doc.preview_summary],
    ]);
  }
  if (ext === "PNG" || ext === "JPG" || ext === "JPEG") {
    return buildValidPngBlob(doc.title, infoLines);
  }
  if (ext === "CSV") {
    const csvRows = [
      ["Field", "Value"],
      ["Title", doc.title],
      ["Document Type", doc.doc_type],
      ["Event ID", shortCode],
      ["Filename", doc.file_name],
      ["Uploaded By", uploadedByName],
      ["Uploaded (UTC)", doc.uploaded_at_utc],
      ["Summary", doc.preview_summary],
    ]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    return new Blob([`\uFEFF${csvRows}`], { type: "text/csv;charset=utf-8" });
  }
  return new Blob([infoLines.join("\r\n")], { type: "application/octet-stream" });
}
