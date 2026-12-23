"use client";

import * as React from "react";
import Link from "next/link";
import { Download, Eye, FileText } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { downloadEvidenceFromDb } from "@/lib/evidence-db";
import { canAccessAdmin } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";
import type { ClosureRequestRecord } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { EvidenceViewerDialog } from "@/components/shared/evidence-viewer-dialog";
import { EmptyState, NoAccessState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import { toastError } from "@/components/shared/toast-helpers";

export default function AdminGrievancePage() {
  const role = useWmmStore(selectEffectiveRole);
  const closureRequests = useWmmStore((s) => s.closureRequests);
  const [previewTarget, setPreviewTarget] = React.useState<ClosureRequestRecord | null>(null);

  const rejections = React.useMemo(
    () =>
      closureRequests
        .filter((r) => r.status === "Rejected")
        .sort((a, b) =>
          (b.reviewed_at_utc ?? b.created_at_utc).localeCompare(
            a.reviewed_at_utc ?? a.created_at_utc
          )
        ),
    [closureRequests]
  );

  if (!canAccessAdmin(role)) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Grievance" }]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin can view all rejection records."
        />
      </div>
    );
  }

  const handleDownload = async (req: ClosureRequestRecord) => {
    try {
      const ok = await downloadEvidenceFromDb(req.id, req.evidence_file_name);
      if (!ok) {
        toastError("Evidence file not found", {
          description: "This file is not stored in this browser's IndexedDB.",
        });
      }
    } catch {
      toastError("Failed to download evidence file.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs
          items={[{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Grievance" }]}
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Grievance
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {rejections.length} closure {rejections.length === 1 ? "rejection" : "rejections"} across the workspace, newest first.
        </p>
      </div>

      {rejections.length === 0 ? (
        <EmptyState
          title="No rejections recorded"
          description="Rejected event-closure requests and reasons appear here for Super Admin review."
        />
      ) : (
        <div className="surface-raised overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="min-w-[180px] px-4 py-2.5">Event</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Requested By</th>
                  <th className="min-w-[220px] px-3.5 py-2.5">Rejection Reason</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Reviewed By</th>
                  <th className="min-w-[180px] px-3.5 py-2.5">Evidence</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Date (UTC)</th>
                  <th className="whitespace-nowrap px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rejections.map((req) => (
                  <tr key={req.id} className="align-top hover:bg-background/40">
                    <td className="px-4 py-3">
                      <Link
                        href={`/events/detail?id=${req.event_id}`}
                        className="font-heading font-semibold text-accent-text hover:underline"
                      >
                        {formatShortEventId(req.event_code)}
                      </Link>
                      <p className="font-medium text-foreground">{req.event_name}</p>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                      {req.requested_by_name}
                    </td>
                    <td className="px-3.5 py-3 text-status-overdue-text">
                      {req.rejection_reason}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                      {req.reviewed_by_name ?? "Super Admin"}
                    </td>
                    <td className="px-3.5 py-3">
                      <div className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground">
                        <FileText className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                        <span className="max-w-[140px] truncate">{req.evidence_file_name}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewTarget(req)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-text hover:underline"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(req)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>Download</span>
                        </button>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3 text-muted-foreground">
                      {(req.reviewed_at_utc ?? req.created_at_utc).slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <StatusPill label="Rejected" tone="overdue" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EvidenceViewerDialog
        requestId={previewTarget?.id ?? null}
        fileName={previewTarget?.evidence_file_name ?? ""}
        fileExt={previewTarget?.evidence_file_ext ?? ""}
        open={previewTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewTarget(null);
        }}
      />
    </div>
  );
}
