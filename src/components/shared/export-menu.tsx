"use client";

import * as React from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ExportMenuProps {
  onExportExcel: () => void | Promise<void>;
  onExportCsv: () => void;
  onExportPdf?: () => void | Promise<void>;
  onExportDocx?: () => void | Promise<void>;
  disabled?: boolean;
  label?: string;
  className?: string;
}

/**
 * Split Export button:
 * - Plain click triggers Excel (.xlsx) (default)
 * - Dropdown toggle offers "Excel (.xlsx)", "CSV (.csv)", and optional "PDF (.pdf)" / "Word (.docx)"
 */
export function ExportMenu({
  onExportExcel,
  onExportCsv,
  onExportPdf,
  onExportDocx,
  disabled = false,
  label = "Export",
  className,
}: ExportMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleExcel = async () => {
    setOpen(false);
    setBusy(true);
    try {
      await onExportExcel();
    } finally {
      setBusy(false);
    }
  };

  const handleCsv = () => {
    setOpen(false);
    onExportCsv();
  };

  const handlePdf = async () => {
    if (!onExportPdf) return;
    setOpen(false);
    setBusy(true);
    try {
      await onExportPdf();
    } finally {
      setBusy(false);
    }
  };

  const handleDocx = async () => {
    if (!onExportDocx) return;
    setOpen(false);
    setBusy(true);
    try {
      await onExportDocx();
    } finally {
      setBusy(false);
    }
  };

  const isDisabled = disabled || busy;

  return (
    <div ref={containerRef} className={cn("relative inline-flex", className)}>
      <div className="surface-raised-sm inline-flex h-9 items-stretch overflow-hidden">
        <button
          type="button"
          disabled={isDisabled}
          onClick={handleExcel}
          className="soft-press inline-flex items-center gap-1.5 px-3 text-xs font-medium text-foreground hover:bg-background/60 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{busy ? "Exporting..." : label}</span>
        </button>

        <button
          type="button"
          disabled={isDisabled}
          aria-label="Choose export format"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="soft-press inline-flex items-center justify-center border-l border-border px-2 text-muted-foreground hover:bg-background/60 hover:text-foreground disabled:opacity-50"
        >
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-150",
              open && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </div>

      {open && (
        <div
          role="menu"
          aria-label="Export format options"
          className="surface-raised absolute right-0 top-full z-50 mt-2 w-44 overflow-hidden p-1.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleExcel}
            className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-background/70"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-status-ontrack-text" aria-hidden="true" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleCsv}
            className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-background/70"
          >
            <FileText className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>CSV (.csv)</span>
          </button>
          {onExportPdf && (
            <button
              type="button"
              role="menuitem"
              onClick={handlePdf}
              className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-background/70"
            >
              <FileText className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
              <span>PDF (.pdf)</span>
            </button>
          )}
          {onExportDocx && (
            <button
              type="button"
              role="menuitem"
              onClick={handleDocx}
              className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-background/70"
            >
              <FileText className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
              <span>Word (.docx)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
