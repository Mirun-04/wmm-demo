"use client";

import * as React from "react";
import { Download, FileText } from "lucide-react";
import { getEvidenceFile } from "@/lib/evidence-db";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function EvidenceViewerDialog({
  requestId,
  fileName,
  fileExt,
  open,
  onOpenChange,
  subtitle,
  allowDownload = true,
}: {
  requestId: string | null;
  fileName: string;
  fileExt: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtitle?: string;
  allowDownload?: boolean;
}) {
  const [loading, setLoading] = React.useState(false);
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const [mimeType, setMimeType] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !requestId) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    setLoading(true);
    setErrorMsg(null);
    setObjectUrl(null);
    setMimeType("");

    getEvidenceFile(requestId)
      .then((rec) => {
        if (cancelled) return;
        if (!rec) {
          setErrorMsg(
            "File contents are not stored in this browser's IndexedDB (it may have been uploaded before IndexedDB storage was enabled or in a different browser)."
          );
          return;
        }
        createdUrl = URL.createObjectURL(rec.blob);
        setObjectUrl(createdUrl);
        setMimeType(rec.type || rec.blob.type || "");
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Unable to read evidence file from IndexedDB.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, requestId]);

  const extLower = fileExt.toLowerCase();
  const isPdf = mimeType === "application/pdf" || extLower === "pdf";
  const isImage =
    mimeType.startsWith("image/") ||
    extLower === "jpg" ||
    extLower === "jpeg" ||
    extLower === "png";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-[780px] flex-col">
        <DialogHeader>
          <DialogTitle className="truncate">{fileName}</DialogTitle>
          <DialogDescription>
            {subtitle ?? `Closure evidence preview (${fileExt.toUpperCase()}) stored in browser IndexedDB.`}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-[260px] flex-1 overflow-auto rounded-control border border-border bg-background/50 p-3">
          {loading ? (
            <div className="flex h-[260px] items-center justify-center text-xs text-muted-foreground">
              Loading evidence file...
            </div>
          ) : errorMsg ? (
            <div className="flex h-[240px] flex-col items-center justify-center gap-2 px-6 text-center text-xs text-muted-foreground">
              <FileText className="h-8 w-8 opacity-60" aria-hidden="true" />
              <p>{errorMsg}</p>
            </div>
          ) : objectUrl && isPdf ? (
            <iframe
              src={objectUrl}
              title={fileName}
              className="h-[60vh] w-full rounded-sm border border-border bg-white"
            />
          ) : objectUrl && isImage ? (
            <div className="flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={objectUrl}
                alt={fileName}
                className="max-h-[60vh] max-w-full rounded-sm object-contain"
              />
            </div>
          ) : objectUrl ? (
            <div className="flex h-[240px] flex-col items-center justify-center gap-2 px-6 text-center text-xs text-muted-foreground">
              <FileText className="h-8 w-8 text-accent-text" aria-hidden="true" />
              <p>Preview is not available for {fileExt.toUpperCase()} files. Use Download to open it.</p>
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {objectUrl && allowDownload && (
            <Button asChild size="sm" variant="secondary">
              <a href={objectUrl} download={fileName}>
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Download
              </a>
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
