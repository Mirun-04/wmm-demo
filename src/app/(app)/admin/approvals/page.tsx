"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Download, Eye, FileText, Forward, X } from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { downloadEvidenceFromDb } from "@/lib/evidence-db";
import { calculateEventFinancials, formatINR } from "@/mock/financials";
import {
  canAccessAdmin,
  canApproveFinanceLines,
  canApproveFinalClosure,
  canReviewClosureRequests,
  canViewFinancials,
} from "@/lib/rbac";
import {
  selectEffectiveRole,
  useWmmStore,
} from "@/mock/store";
import type { ClosureRequestRecord } from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CharCounter } from "@/components/shared/char-counter";
import { EvidenceViewerDialog } from "@/components/shared/evidence-viewer-dialog";
import { EmptyState, NoAccessState } from "@/components/shared/states";
import { StatusPill } from "@/components/shared/status-pill";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";

export default function AdminApprovalsPage() {
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const closureRequests = useWmmStore((s) => s.closureRequests);
  const events = useWmmStore((s) => s.events);
  const clients = useWmmStore((s) => s.clients);
  const vendors = useWmmStore((s) => s.vendors);
  const budgetLines = useWmmStore((s) => s.budgetLines);
  const approveBudgetLine = useWmmStore((s) => s.approveBudgetLine);
  const rejectBudgetLine = useWmmStore((s) => s.rejectBudgetLine);
  const forwardClosureRequest = useWmmStore((s) => s.forwardClosureRequest);
  const approveClosureRequest = useWmmStore((s) => s.approveClosureRequest);
  const rejectClosureRequest = useWmmStore((s) => s.rejectClosureRequest);

  const [rejectTarget, setRejectTarget] = React.useState<ClosureRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [previewTarget, setPreviewTarget] = React.useState<ClosureRequestRecord | null>(null);

  const isAdmin = canAccessAdmin(role);
  const canReview = canReviewClosureRequests(role);
  const isFinalApprover = canApproveFinalClosure(role);
  const showFinancials = canViewFinancials(role);
  const canApproveBudget = canApproveFinanceLines(role);

  const activeUserId = currentUserId ?? users[0]?.id ?? "";

  const eventMap = React.useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events]
  );
  const clientMap = React.useMemo(
    () => new Map(clients.map((c) => [c.name.toLowerCase(), c])),
    [clients]
  );
  const vendorMap = React.useMemo(
    () => new Map(vendors.map((v) => [v.id, v])),
    [vendors]
  );

  const pendingBudgetLines = React.useMemo(() => {
    if (!showFinancials || !isAdmin) return [];
    return budgetLines.filter(
      (l) => l.is_po_or_invoice_line && l.finance_approval === "Pending"
    );
  }, [budgetLines, showFinancials, isAdmin]);

  const visibleRequests = React.useMemo(() => {
    if (isAdmin) return closureRequests;
    return closureRequests.filter((r) => {
      const ev = eventMap.get(r.event_id);
      return ev?.assigned_approver_ids.includes(activeUserId);
    });
  }, [closureRequests, isAdmin, eventMap, activeUserId]);

  if (!canReview) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Approvals" },
          ]}
        />
        <NoAccessState
          title="You do not have access"
          description="Only Super Admin and assigned Approvers can open Approvals."
        />
      </div>
    );
  }

  const pendingEventCount = visibleRequests.filter(
    (r) => r.status === "Pending" || r.status === "Awaiting Admin Approval"
  ).length;

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const res = rejectClosureRequest(rejectTarget.id, rejectReason);
    if (!res.ok) {
      toastError(res.reason ?? "Enter a rejection reason.");
      return;
    }
    toastSuccess("Closure rejected", `${rejectTarget.event_code} remains open; owner notified.`);
    setRejectTarget(null);
    setRejectReason("");
  };

  const handleDownloadEvidence = async (req: ClosureRequestRecord) => {
    try {
      const found = await downloadEvidenceFromDb(req.id, req.evidence_file_name);
      if (!found) {
        toastError("Evidence file not found", {
          description: "This file is not stored in this browser's IndexedDB.",
        });
      }
    } catch {
      toastError("Failed to download evidence file.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={
            isAdmin
              ? [{ label: "Home", href: "/home" }, { label: "Admin" }, { label: "Approvals" }]
              : [{ label: "Home", href: "/home" }, { label: "Approvals" }]
          }
        />
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
          Approvals
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {isAdmin
            ? `${pendingBudgetLines.length} pending budget lines · ${pendingEventCount} pending event closures`
            : `${pendingEventCount} pending closure ${pendingEventCount === 1 ? "request" : "requests"} assigned to you`}
        </p>
      </div>

      {/* Table 1: Budget approvals (Super Admin only; Finance keeps approving in Budget tracker) */}
      {isAdmin && showFinancials && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Budget approvals ({pendingBudgetLines.length})
            </h2>
            <Link
              href="/budget?tab=pos"
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Open Budget tracker
            </Link>
          </div>

          {pendingBudgetLines.length === 0 ? (
            <EmptyState
              title="No pending PO or invoice lines"
              description="All PO and invoice lines awaiting Finance/Admin approval have been reviewed."
            />
          ) : (
            <div className="surface-raised overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <th className="whitespace-nowrap px-4 py-2.5">Event ID</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="min-w-[180px] px-3.5 py-2.5">Description</th>
                      <th className="px-3.5 py-2.5">Vendor / Payee</th>
                      <th className="px-3.5 py-2.5">PO / Ref</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Approved</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Committed</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Actual</th>
                      <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pendingBudgetLines.map((line) => (
                      <tr key={line.id} className="hover:bg-background/40">
                        <td className="whitespace-nowrap px-4 py-3">
                          <Link
                            href={`/events/detail?id=${line.event_id}`}
                            className="font-heading font-semibold text-accent-text hover:underline"
                          >
                            {formatShortEventId(line.event_code)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                          {line.category}
                        </td>
                        <td className="px-3.5 py-3 text-muted-foreground">
                          {line.description}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-foreground">
                          {line.vendor_payee}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-muted-foreground">
                          {line.po_invoice_ref || "—"}
                        </td>
                        <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right text-foreground">
                          {formatINR(line.approved_inr)}
                        </td>
                        <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right text-foreground">
                          {formatINR(line.committed_inr)}
                        </td>
                        <td className="tabular-nums-inr whitespace-nowrap px-3.5 py-3 text-right text-foreground">
                          {formatINR(line.actual_inr)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right">
                          {canApproveBudget && (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                  approveBudgetLine(line.id);
                                  toastSuccess("Approved", line.po_invoice_ref || line.category);
                                }}
                              >
                                <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  rejectBudgetLine(line.id);
                                  toastSuccess("Rejected", line.po_invoice_ref || line.category);
                                }}
                              >
                                <X className="mr-1 h-3.5 w-3.5 text-status-overdue-text" aria-hidden="true" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Table 2: Event approvals (closure requests) */}
      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Event approvals ({visibleRequests.length})
        </h2>

        {visibleRequests.length === 0 ? (
          <EmptyState
            title="No closure requests yet"
            description="When an event owner submits evidence via Close event, it appears here for review and approval."
          />
        ) : (
          <div className="surface-raised overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="min-w-[200px] px-4 py-2.5">Event</th>
                    <th className="min-w-[160px] px-3.5 py-2.5">Client</th>
                    {showFinancials && (
                      <th className="min-w-[170px] px-3.5 py-2.5">Budget Summary</th>
                    )}
                    <th className="min-w-[150px] px-3.5 py-2.5">Vendors</th>
                    <th className="min-w-[200px] px-3.5 py-2.5">Evidence</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="whitespace-nowrap px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleRequests.map((req) => {
                    const ev = eventMap.get(req.event_id);
                    const client = ev ? clientMap.get(ev.client_name.toLowerCase()) : null;
                    const evVendors = ev
                      ? ev.vendor_ids
                          .map((vid) => vendorMap.get(vid)?.name)
                          .filter(Boolean)
                      : [];
                    const fin =
                      showFinancials && ev
                        ? calculateEventFinancials(ev.id, budgetLines)
                        : null;

                    return (
                      <tr key={req.id} className="align-top hover:bg-background/40">
                        <td className="px-4 py-3">
                          <Link
                            href={`/events/detail?id=${req.event_id}`}
                            className="font-heading font-semibold text-accent-text hover:underline"
                          >
                            {formatShortEventId(req.event_code)}
                          </Link>
                          <p className="font-medium text-foreground">{req.event_name}</p>
                          {ev && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {ev.format} · {ev.stage} · {formatShortDate(ev.start_date)} –{" "}
                              {formatShortDate(ev.end_date)} · {ev.expected_audience} pax
                            </p>
                          )}
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Requested by {req.requested_by_name}
                          </p>
                        </td>
                        <td className="px-3.5 py-3">
                          <p className="font-medium text-foreground">
                            {ev?.client_name ?? "—"}
                          </p>
                          {client?.gst_number && (
                            <p className="font-mono text-[11px] text-muted-foreground">
                              GST: {client.gst_number}
                            </p>
                          )}
                          {client?.primary_contact_name && (
                            <p className="text-[11px] text-muted-foreground">
                              {client.primary_contact_name}
                            </p>
                          )}
                        </td>
                        {showFinancials && (
                          <td className="px-3.5 py-3">
                            {fin ? (
                              <dl className="space-y-0.5 text-[11px]">
                                <div className="flex justify-between gap-2">
                                  <dt className="text-muted-foreground">Approved:</dt>
                                  <dd className="tabular-nums-inr font-medium text-foreground">
                                    {formatINR(fin.budget_inr)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-muted-foreground">Actual:</dt>
                                  <dd className="tabular-nums-inr font-medium text-foreground">
                                    {formatINR(fin.actual_cost_inr)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-muted-foreground">Revenue:</dt>
                                  <dd className="tabular-nums-inr font-medium text-foreground">
                                    {formatINR(fin.revenue_inr)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-muted-foreground">Gross Profit:</dt>
                                  <dd className="tabular-nums-inr font-semibold text-foreground">
                                    {formatINR(fin.gross_profit_inr)}
                                  </dd>
                                </div>
                              </dl>
                            ) : (
                              "—"
                            )}
                          </td>
                        )}
                        <td className="px-3.5 py-3 text-[11px] text-muted-foreground">
                          {evVendors.length > 0 ? evVendors.join(", ") : "None"}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground">
                            <FileText className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                            <span className="max-w-[140px] truncate">{req.evidence_file_name}</span>
                          </div>
                          {isAdmin && (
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
                                onClick={() => handleDownloadEvidence(req)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>Download</span>
                              </button>
                            </div>
                          )}
                          {req.note && (
                            <p className="mt-1 text-[11px] text-muted-foreground">{req.note}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3">
                          <StatusPill
                            label={req.status}
                            tone={
                              req.status === "Approved"
                                ? "ontrack"
                                : req.status === "Rejected"
                                ? "overdue"
                                : req.status === "Awaiting Admin Approval"
                                ? "accent"
                                : "attention"
                            }
                          />
                          {req.approver_reviewed_by_name && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Forwarded by {req.approver_reviewed_by_name}
                            </p>
                          )}
                          {req.status === "Rejected" && req.rejection_reason && (
                            <p className="mt-1 max-w-[180px] text-[11px] text-status-overdue-text">
                              Reason: {req.rejection_reason}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-3 text-right">
                          {req.status === "Pending" || req.status === "Awaiting Admin Approval" ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {isFinalApprover ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    approveClosureRequest(req.id);
                                    toastSuccess(
                                      "Closure approved",
                                      `${req.event_code} marked Closed.`
                                    );
                                  }}
                                >
                                  <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                  Confirm approval
                                </Button>
                              ) : req.status === "Pending" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    const res = forwardClosureRequest(req.id);
                                    if (!res.ok) {
                                      toastError(res.reason ?? "Could not forward request.");
                                      return;
                                    }
                                    toastSuccess(
                                      "Forwarded to Super Admin",
                                      `${req.event_code} awaits final Admin approval.`
                                    );
                                  }}
                                >
                                  <Forward className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                  Approve &amp; forward
                                </Button>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">
                                  Awaiting Super Admin
                                </span>
                              )}
                              {(isFinalApprover || req.status === "Pending") && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setRejectTarget(req);
                                    setRejectReason("");
                                  }}
                                >
                                  <X className="mr-1 h-3.5 w-3.5 text-status-overdue-text" aria-hidden="true" />
                                  Reject approval
                                </Button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">
                              Reviewed by {req.reviewed_by_name ?? "Admin"}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Reject reason modal */}
      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Reject closure approval</DialogTitle>
            <DialogDescription>
              Provide a reason for {rejectTarget?.event_code}. The event remains open and{" "}
              {rejectTarget?.requested_by_name} will receive this note.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReject} className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-foreground">
                  Rejection reason *
                </label>
                <CharCounter length={rejectReason.length} max={120} />
              </div>
              <textarea
                rows={3}
                required
                maxLength={120}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value.slice(0, 120))}
                placeholder="Explain what evidence or reconciliation is missing..."
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Reject approval
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Evidence inline preview modal (PDF & images from IndexedDB) */}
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
