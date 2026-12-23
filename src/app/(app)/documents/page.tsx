"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  Eye,
  FileText,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  DOCUMENT_TYPES,
  MAX_UPLOAD_BYTES,
} from "@/lib/constants";
import { formatShortEventId } from "@/lib/event-code";
import { getEvidenceFile, saveEvidenceFile } from "@/lib/evidence-db";
import { formatCsvDate } from "@/lib/csv";
import {
  exportCsv,
  exportExcel,
  type ExportColumnDef,
} from "@/lib/export";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { DocumentRecord, DocumentType, FilterState } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { FilterBar } from "@/components/shared/filter-bar";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  EmptyState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { SoftSelect } from "@/components/shared/soft-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  toastError,
  toastSuccess,
  toastUndo,
} from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatUtcDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hh}:${mm} UTC`;
}

function escapePdfLine(str: string): string {
  return str
    .replace(/[–—]/g, "-")
    .replace(/[•·]/g, "|")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildPlaceholderPdf(lines: string[]): Blob {
  const cmds = lines.map((line, i) => {
    const y = 760 - i * 18;
    const font = i === 0 ? "/F2 14" : "/F1 10";
    return `BT ${font} Tf 48 ${y} Td (${escapePdfLine(line)}) Tj ET`;
  });
  const stream = cmds.join("\n");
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
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

function filterDocuments(
  docs: DocumentRecord[],
  typeChip: DocumentType | "All",
  filters: FilterState,
  eventClientById: Map<string, string>,
  eventFormatById: Map<string, string>
): DocumentRecord[] {
  const q = filters.search.trim().toLowerCase();
  return docs.filter((doc) => {
    if (typeChip !== "All" && doc.doc_type !== typeChip) return false;
    if (q) {
      const hay = `${formatShortEventId(doc.event_code)} ${doc.title} ${doc.file_name} ${doc.doc_type}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.quickPill === "Pending PO" && doc.doc_type !== "Client PO") {
      return false;
    }
    if (
      filters.stagesOrStatuses.length &&
      !filters.stagesOrStatuses.includes(doc.doc_type)
    ) {
      return false;
    }
    if (filters.formats.length) {
      const fmt = eventFormatById.get(doc.event_id) ?? "";
      if (!filters.formats.includes(fmt as (typeof filters.formats)[number])) return false;
    }
    if (filters.clients.length) {
      const client = eventClientById.get(doc.event_id) ?? "";
      if (!filters.clients.includes(client)) return false;
    }
    if (filters.owners.length && !filters.owners.includes(doc.uploaded_by_id)) {
      return false;
    }
    return true;
  });
}

function parseDocTypeParam(raw: string | null): DocumentType | "All" {
  if (raw && (DOCUMENT_TYPES as readonly string[]).includes(raw)) {
    return raw as DocumentType;
  }
  return "All";
}

function DocumentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loading = useInitialSkeleton(400);

  // Raw Zustand slices
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const events = useWmmStore((s) => s.events);
  const documents = useWmmStore((s) => s.documents);
  const filters = useWmmStore((s) => s.filtersByScope.documents);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);
  const addDocument = useWmmStore((s) => s.addDocument);
  const deleteDocument = useWmmStore((s) => s.deleteDocument);
  const restoreDocument = useWmmStore((s) => s.restoreDocument);

  const activeUserId = currentUserId ?? users[0]?.id ?? "usr-meera";

  const [typeChip, setTypeChip] = React.useState<DocumentType | "All">(() =>
    parseDocTypeParam(searchParams.get("type"))
  );
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [uploadEventId, setUploadEventId] = React.useState("");
  const [uploadType, setUploadType] = React.useState<DocumentType>("Client PO");
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadNotes, setUploadNotes] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<{
    file: File;
    name: string;
    ext: "PDF" | "DOCX" | "XLSX" | "PNG";
    size: number;
  } | null>(null);
  const [previewDoc, setPreviewDoc] = React.useState<DocumentRecord | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [previewMime, setPreviewMime] = React.useState("");
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [docToDelete, setDocToDelete] = React.useState<DocumentRecord | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!previewDoc) {
      setPreviewUrl(null);
      setPreviewMime("");
      setPreviewLoading(false);
      return;
    }
    const ext = previewDoc.file_ext.toUpperCase();
    const isInline = ext === "PDF" || ext === "PNG" || ext === "JPG" || ext === "JPEG";
    if (!isInline) {
      setPreviewUrl(null);
      setPreviewMime("");
      setPreviewLoading(false);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setPreviewLoading(true);
    setPreviewUrl(null);

    (async () => {
      try {
        const stored = await getEvidenceFile(`doc:${previewDoc.id}`).catch(() => null);
        const blob = stored
          ? stored.blob
          : await (await import("@/lib/sample-files")).generateSampleDocumentBlob(
              previewDoc,
              userMap.get(previewDoc.uploaded_by_id) ?? "Unknown"
            );
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setPreviewUrl(createdUrl);
        setPreviewMime(stored?.type || blob.type || "");
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewDoc]);

  const typeParam = searchParams.get("type");
  const uploadParam = searchParams.get("upload");

  React.useEffect(() => {
    setTypeChip(parseDocTypeParam(typeParam));
  }, [typeParam]);

  React.useEffect(() => {
    if (uploadParam === "1") {
      const firstId = useWmmStore.getState().events[0]?.id || "";
      setUploadEventId((prev) => prev || firstId);
      setSelectedFile(null);
      setUploadOpen(true);
    }
  }, [uploadParam]);

  const handleSelectTypeChip = React.useCallback(
    (chip: DocumentType | "All") => {
      setTypeChip(chip);
      if (chip === "All") {
        router.push("/documents");
      } else {
        router.push(`/documents?type=${encodeURIComponent(chip)}`);
      }
    },
    [router]
  );

  const userMap = React.useMemo(
    () => new Map(users.map((u) => [u.id, u.full_name])),
    [users]
  );
  const eventClientById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.client_name])),
    [events]
  );
  const eventFormatById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.format])),
    [events]
  );

  const visibleEvents = React.useMemo(
    () =>
      role === "Approver"
        ? events.filter((e) => e.assigned_approver_ids.includes(activeUserId))
        : events,
    [role, events, activeUserId]
  );

  const visibleDocs = React.useMemo(() => {
    if (role !== "Approver") return documents;
    const allowedIds = new Set(visibleEvents.map((e) => e.id));
    return documents.filter((d) => allowedIds.has(d.event_id));
  }, [role, documents, visibleEvents]);

  const filteredDocs = React.useMemo(
    () => filterDocuments(visibleDocs, typeChip, filters, eventClientById, eventFormatById),
    [visibleDocs, typeChip, filters, eventClientById, eventFormatById]
  );

  const getDraftCount = React.useCallback(
    (draft: FilterState) =>
      filterDocuments(visibleDocs, typeChip, draft, eventClientById, eventFormatById).length,
    [visibleDocs, typeChip, eventClientById, eventFormatById]
  );

  const docColumns: ExportColumnDef<DocumentRecord>[] = [
    { key: "event_code", label: "Event ID", type: "text", get: (d) => formatShortEventId(d.event_code) },
    { key: "title", label: "Document Title", type: "text", get: (d) => d.title },
    { key: "doc_type", label: "Type", type: "text", get: (d) => d.doc_type },
    { key: "file_name", label: "File Name", type: "text", get: (d) => d.file_name },
    { key: "file_ext", label: "Format", type: "text", get: (d) => d.file_ext },
    {
      key: "file_size",
      label: "Size",
      type: "text",
      get: (d) => formatFileSize(d.file_size_bytes),
    },
    {
      key: "uploaded_by",
      label: "Uploaded By",
      type: "text",
      get: (d) => userMap.get(d.uploaded_by_id) ?? "",
    },
    {
      key: "uploaded_at",
      label: "Uploaded Date",
      type: "date",
      get: (d) => formatCsvDate(d.uploaded_at_utc),
    },
    { key: "notes", label: "Notes", type: "text", get: (d) => d.notes },
  ];

  const handleExportCsv = () => {
    const res = exportCsv("documents", docColumns, filteredDocs, role);
    toastSuccess("CSV exported", `${res.rowCount} documents downloaded (${res.columnCount} columns).`);
  };

  const handleExportExcel = async () => {
    const res = await exportExcel("documents", "Documents", docColumns, filteredDocs, role);
    toastSuccess("Excel exported", `${res.rowCount} documents downloaded (${res.columnCount} columns).`);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const extDot = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
    if (
      !ALLOWED_UPLOAD_EXTENSIONS.includes(
        extDot as (typeof ALLOWED_UPLOAD_EXTENSIONS)[number]
      )
    ) {
      e.target.value = "";
      setSelectedFile(null);
      toastError("Unsupported file type", {
        description: `Only PDF, DOCX, XLSX, and PNG files are allowed (got ${extDot || "unknown"}).`,
        onRetry: () => {
          setUploadOpen(true);
          setTimeout(() => fileInputRef.current?.click(), 50);
        },
      });
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      e.target.value = "";
      setSelectedFile(null);
      toastError("File exceeds 25 MB limit", {
        description: `${file.name} is ${formatFileSize(file.size)}. Maximum allowed size is 25 MB.`,
        onRetry: () => {
          setUploadOpen(true);
          setTimeout(() => fileInputRef.current?.click(), 50);
        },
      });
      return;
    }

    const extUpper = extDot.slice(1).toUpperCase() as "PDF" | "DOCX" | "XLSX" | "PNG";
    setSelectedFile({ file, name: file.name, ext: extUpper, size: file.size });
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetEv = events.find((ev) => ev.id === (uploadEventId || events[0]?.id));
    if (!targetEv) {
      toastError("Select an event first.");
      return;
    }
    if (!selectedFile) {
      toastError("Choose a valid file to upload.", {
        description: "Accepted formats: PDF, DOCX, XLSX, PNG up to 25 MB.",
        onRetry: () => fileInputRef.current?.click(),
      });
      return;
    }
    const created = addDocument({
      event_id: targetEv.id,
      event_code: targetEv.event_code,
      title: uploadTitle.trim() || selectedFile.name,
      doc_type: uploadType,
      file_name: selectedFile.name,
      file_ext: selectedFile.ext,
      file_size_bytes: selectedFile.size,
      uploaded_by_id: activeUserId,
      notes: uploadNotes.trim(),
      preview_summary: `Uploaded ${uploadType} (${selectedFile.name}) linked to ${targetEv.event_code}.`,
    });
    void saveEvidenceFile(
      `doc:${created.id}`,
      selectedFile.file,
      selectedFile.name,
      selectedFile.file.type
    ).catch(() => {
      toastError("File storage warning", {
        description: "Metadata saved, but the file bytes could not be stored in IndexedDB.",
      });
    });
    toastSuccess("Document uploaded", `${selectedFile.name} added to ${targetEv.event_code}.`);
    setSelectedFile(null);
    setUploadTitle("");
    setUploadNotes("");
    setUploadOpen(false);
  };

  const handleDownload = async (doc: DocumentRecord) => {
    try {
      const stored = await getEvidenceFile(`doc:${doc.id}`).catch(() => null);
      const blob = stored
        ? stored.blob
        : await (await import("@/lib/sample-files")).generateSampleDocumentBlob(
            doc,
            userMap.get(doc.uploaded_by_id) ?? "Unknown"
          );
      const downloadName = doc.file_name;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toastSuccess("Download started", downloadName);
    } catch {
      toastError("Download failed", { description: `Could not prepare ${doc.file_name}.` });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Documents" }]} />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Documents (PO vault)
            </h1>
            <InfoTip id="po-sow-status" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {filteredDocs.length} of {visibleDocs.length} files · PDF, DOCX, XLSX, PNG up to 25 MB
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Placeholder files are generated locally until real storage is connected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setUploadEventId(events[0]?.id ?? "");
              setSelectedFile(null);
              setUploadOpen(true);
            }}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Upload
          </Button>
        </div>
      </div>

      {/* Document type chips */}
      <div
        role="group"
        aria-label="Document type filter"
        className="flex flex-wrap items-center gap-1.5"
      >
        {(["All", ...DOCUMENT_TYPES] as const).map((chip) => {
          const active = typeChip === chip;
          return (
            <button
              key={chip}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelectTypeChip(chip)}
              className={cn(
                "soft-chip soft-press h-8 border px-3 text-xs font-medium",
                active
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {chip}
            </button>
          );
        })}
      </div>

      <FilterBar
        scope="documents"
        quickPills={[]}
        stageOrStatusOptions={DOCUMENT_TYPES}
        stageOrStatusLabel="Document Type"
        resultCount={filteredDocs.length}
        getDraftCount={getDraftCount}
        searchPlaceholder="Search event code, document title, or filename..."
      />

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredDocs.length === 0 ? (
        <EmptyState
          title="No matching documents"
          description="Try another type chip or clear active filters."
          actionLabel="Clear filters"
          onAction={() => {
            handleSelectTypeChip("All");
            clearScopeFilters("documents");
          }}
        />
      ) : (
        <>
          <div className="surface-raised hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="sticky left-0 z-20 border-r border-border bg-card px-3.5 py-2.5">
                      Event code
                    </th>
                    <th className="px-3.5 py-2.5">Document</th>
                    <th className="px-3.5 py-2.5">Type</th>
                    <th className="px-3.5 py-2.5">Format</th>
                    <th className="px-3.5 py-2.5">Uploaded By</th>
                    <th className="px-3.5 py-2.5">Date (UTC)</th>
                    <th className="px-3.5 py-2.5 text-right">Size</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-background/40">
                      <td className="sticky left-0 z-10 whitespace-nowrap border-r border-border bg-card px-3.5 py-3 font-heading font-semibold text-accent-text">
                        {formatShortEventId(doc.event_code)}
                      </td>
                      <td className="px-3.5 py-3">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="text-left font-medium text-foreground hover:text-accent-text"
                        >
                          {doc.title}
                        </button>
                        <p className="text-[11px] text-muted-foreground">{doc.file_name}</p>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <StatusPill label={doc.doc_type} tone="neutral" showDot={false} />
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 font-medium text-muted-foreground">
                        {doc.file_ext}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                        {userMap.get(doc.uploaded_by_id) ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                        {formatUtcDateTime(doc.uploaded_at_utc)}
                      </td>
                      <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right text-muted-foreground">
                        {formatFileSize(doc.file_size_bytes)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Preview ${doc.title}`}
                            title="Preview"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Download ${doc.file_name}`}
                            title="Download"
                            onClick={() => handleDownload(doc)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${doc.title}`}
                            title="Delete"
                            onClick={() => setDocToDelete(doc)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:text-status-overdue-text"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards (<768px) */}
          <div className="space-y-3 md:hidden">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="surface-raised space-y-2.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-semibold text-accent-text">
                    {formatShortEventId(doc.event_code)}
                  </span>
                  <StatusPill label={doc.doc_type} tone="neutral" showDot={false} />
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="text-left font-heading text-sm font-semibold text-foreground"
                  >
                    {doc.title}
                  </button>
                  <p className="text-muted-foreground">
                    {doc.file_name} · {formatFileSize(doc.file_size_bytes)}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="text-muted-foreground">
                    {formatCsvDate(doc.uploaded_at_utc)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="font-medium text-accent-text"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="font-medium text-foreground"
                    >
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocToDelete(doc)}
                      className="font-medium text-status-overdue-text"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Upload document</DialogTitle>
            <DialogDescription>
              Accepted types: PDF, DOCX, XLSX, PNG (max 25 MB).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Event
              </label>
              <SoftSelect
                value={uploadEventId}
                onChange={(e) => setUploadEventId(e.target.value)}
                className="h-9 text-xs"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatShortEventId(ev.event_code)} · {ev.name}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Document type
              </label>
              <SoftSelect
                value={uploadType}
                onChange={(e) => setUploadType(e.target.value as DocumentType)}
                className="h-9 text-xs"
              >
                {DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Title
              </label>
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g. Client Signed PO"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                File *
              </label>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileSelected}
                className="surface-inset-sm w-full px-3 py-2 text-xs text-foreground"
              />
              {selectedFile && (
                <p className="mt-1 text-[11px] text-status-ontrack-text">
                  Ready: {selectedFile.name} ({selectedFile.ext}, {formatFileSize(selectedFile.size)})
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                rows={2}
                value={uploadNotes}
                onChange={(e) => setUploadNotes(e.target.value)}
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground"
              />
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Upload</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Preview Drawer */}
      <Sheet
        open={previewDoc !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
      >
        <SheetContent className="flex max-h-[85dvh] flex-col md:inset-y-0 md:bottom-0 md:left-auto md:right-0 md:top-0 md:h-full md:max-h-none md:w-[440px] md:max-w-[92vw] md:rounded-l-panel md:rounded-r-none md:border-b-0 md:border-r-0">
          {previewDoc && (
            <>
              <SheetHeader className="border-b border-border pb-3 pr-10">
                <div className="flex items-center gap-2">
                  <span className="font-heading text-xs font-semibold text-accent-text">
                    {formatShortEventId(previewDoc.event_code)}
                  </span>
                  <StatusPill label={previewDoc.doc_type} tone="neutral" showDot={false} />
                </div>
                <SheetTitle className="text-left">{previewDoc.title}</SheetTitle>
                <SheetDescription className="text-left text-xs">
                  {previewDoc.file_name} · {previewDoc.file_ext} ·{" "}
                  {formatFileSize(previewDoc.file_size_bytes)}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
                {(() => {
                  const ext = previewDoc.file_ext.toUpperCase();
                  const isPdf = ext === "PDF" || previewMime === "application/pdf";
                  const isImage =
                    ext === "PNG" ||
                    ext === "JPG" ||
                    ext === "JPEG" ||
                    previewMime.startsWith("image/");

                  if (previewLoading) {
                    return (
                      <div className="surface-inset flex min-h-[220px] items-center justify-center p-6 text-xs text-muted-foreground">
                        Loading preview...
                      </div>
                    );
                  }
                  if (previewUrl && isPdf) {
                    return (
                      <iframe
                        src={previewUrl}
                        title={previewDoc.file_name}
                        className="h-[360px] w-full rounded-control border border-border bg-white"
                      />
                    );
                  }
                  if (previewUrl && isImage) {
                    return (
                      <div className="surface-inset flex items-center justify-center p-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewUrl}
                          alt={previewDoc.file_name}
                          className="max-h-[340px] max-w-full rounded-sm object-contain"
                        />
                      </div>
                    );
                  }
                  return (
                    <div className="surface-inset flex min-h-[180px] flex-col items-center justify-center p-6 text-center">
                      <FileText className="mb-3 h-10 w-10 text-accent-text" aria-hidden="true" />
                      <p className="font-heading text-sm font-semibold text-foreground">
                        {previewDoc.file_name}
                      </p>
                      <p className="mt-2 max-w-xs text-xs text-muted-foreground">
                        Preview is not available for {ext} files. Click Download to open it.
                      </p>
                    </div>
                  );
                })()}

                <dl className="divide-y divide-border text-xs">
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-muted-foreground">Uploaded by</dt>
                    <dd className="font-medium text-foreground">
                      {userMap.get(previewDoc.uploaded_by_id) ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-muted-foreground">Uploaded (UTC)</dt>
                    <dd className="text-foreground">
                      {formatUtcDateTime(previewDoc.uploaded_at_utc)}
                    </dd>
                  </div>
                  <div className="py-2">
                    <dt className="mb-1 text-muted-foreground">Notes</dt>
                    <dd className="text-foreground">{previewDoc.notes || "—"}</dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setDocToDelete(previewDoc);
                    setPreviewDoc(null);
                  }}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleDownload(previewDoc)}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={docToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setDocToDelete(null);
        }}
        title="Delete document?"
        description={
          docToDelete
            ? `Remove "${docToDelete.title}" (${docToDelete.file_name}) from ${docToDelete.event_code}?`
            : ""
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (!docToDelete) return;
          const removed = deleteDocument(docToDelete.id);
          if (removed) {
            toastUndo("Document deleted", () => restoreDocument(removed), removed.file_name);
          }
          setDocToDelete(null);
        }}
      />
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <React.Suspense fallback={<SkeletonTable rows={6} />}>
      <DocumentsContent />
    </React.Suspense>
  );
}