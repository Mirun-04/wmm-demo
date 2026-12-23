"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { saveEvidenceFile } from "@/lib/evidence-db";
import {
  calculateBudgetLine,
  calculateEventFinancials,
  formatINR,
  formatPct,
} from "@/mock/financials";
import {
  canDeleteRecords,
  canEditEvents,
  canViewFinancials,
} from "@/lib/rbac";
import {
  selectEffectiveUser,
  selectVisibleBudgetLines,
  selectVisibleEvents,
  useWmmStore,
} from "@/mock/store";
import {
  exportCsv,
  exportExcel,
  exportPdf,
  type ExportColumnDef,
} from "@/lib/export";
import { formatCsvMoney } from "@/lib/csv";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CharCounter } from "@/components/shared/char-counter";
import { ClientDetailModal } from "@/components/shared/client-detail-modal";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EmptyState,
  NoAccessState,
} from "@/components/shared/states";
import {
  StatusPill,
  getHealthTone,
  getPriorityTone,
  getTaskStatusTone,
} from "@/components/shared/status-pill";
import { EventFormatForm } from "@/components/events/event-format-form";
import { AddVendorDialog } from "@/components/vendors/add-vendor-dialog";
import { Button } from "@/components/ui/button";
import {
  toastError,
  toastSimulatedEmail,
  toastSuccess,
} from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

type DetailTab =
  | "overview"
  | "tasks"
  | "budget"
  | "vendors"
  | "documents"
  | "comments";

const TABS: { id: DetailTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "budget", label: "Budget" },
  { id: "vendors", label: "Vendors" },
  { id: "documents", label: "Documents" },
  { id: "comments", label: "Comments" },
];

function EventDetailContent() {
  const searchParams = useSearchParams();
  const eventId = searchParams.get("id") ?? "";
  const router = useRouter();
  const state = useWmmStore();
  const user = selectEffectiveUser(state);
  const visibleEvents = React.useMemo(() => selectVisibleEvents(state), [state]);
  const event = visibleEvents.find((e) => e.id === eventId);
  const rawEvent = state.events.find((e) => e.id === eventId);

  const showFinancials = canViewFinancials(user.role);
  const canEdit = canEditEvents(user.role);
  const canDelete = canDeleteRecords(user.role);
  const isSuperAdmin = user.role === "Super Admin";

  const [tab, setTab] = React.useState<DetailTab>("overview");
  const [editing, setEditing] = React.useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = React.useState(false);
  const [closeEvidence, setCloseEvidence] = React.useState<{
    file: File;
    name: string;
    ext: string;
  } | null>(null);
  const [closeNote, setCloseNote] = React.useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [commentText, setCommentText] = React.useState("");
  const [mentionQuery, setMentionQuery] = React.useState<string | null>(null);
  const [clientModalOpen, setClientModalOpen] = React.useState(false);
  const [addVendorOpen, setAddVendorOpen] = React.useState(false);

  if (!rawEvent) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: "Not found" },
          ]}
        />
        <EmptyState
          title="Event not found"
          description="This event may have been deleted or the URL is invalid."
          actionLabel="Back to Events"
          onAction={() => router.push("/events")}
        />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: formatShortEventId(rawEvent.event_code) },
          ]}
        />
        <NoAccessState
          title="You do not have access"
          description="Approvers can only open events assigned to them."
        />
      </div>
    );
  }

  const userMap = new Map(state.users.map((u) => [u.id, u]));
  const owner = userMap.get(event.owner_id);
  const producer = userMap.get(event.ops_producer_id);
  const nextOwner = userMap.get(event.next_action_owner_id);
  const eventTasks = state.tasks.filter((t) => t.event_id === event.id);
  const visibleBudgetLines = selectVisibleBudgetLines(state);
  const eventBudgetLines = visibleBudgetLines
    .filter((b) => b.event_id === event.id)
    .map(calculateBudgetLine);
  const liveFinancials = showFinancials
    ? calculateEventFinancials(event.id, visibleBudgetLines)
    : null;
  const eventVendors = state.vendors.filter((v) =>
    event.vendor_ids.includes(v.id)
  );
  const eventDocs = state.documents.filter((d) => d.event_id === event.id);
  const eventComments = state.eventComments[event.id] ?? [];
  const clientRecord =
    state.clients.find(
      (c) => c.name.toLowerCase() === event.client_name.toLowerCase()
    ) ?? null;

  const isClosed =
    event.stage === "Completed" || event.closure_status === "Closed";
  const pendingClosureRequest = state.closureRequests.find(
    (r) => r.event_id === event.id && r.status === "Pending"
  );

  interface EventExportRow {
    section: string;
    item: string;
    detail: string;
    status: string;
    amount_inr?: number;
  }

  const buildSingleEventExport = () => {
    const rows: EventExportRow[] = [
      { section: "Overview", item: "Event ID", detail: formatShortEventId(event.event_code), status: event.stage },
      { section: "Overview", item: "Name", detail: event.name, status: event.priority },
      { section: "Overview", item: "Client", detail: event.client_name, status: event.health },
      { section: "Overview", item: "Format / Type", detail: `${event.format} · ${event.event_type}`, status: "" },
      { section: "Overview", item: "Dates", detail: `${event.start_date} – ${event.end_date}`, status: event.closure_status },
      { section: "Overview", item: "PO / SOW", detail: `${event.po_sow_status}${event.po_sow_reference ? ` (${event.po_sow_reference})` : ""}`, status: event.estimate_status },
      ...eventTasks.map((t) => ({
        section: "Task",
        item: t.title,
        detail: `${t.workstream} · Owner: ${userMap.get(t.owner_id)?.full_name ?? "—"} · Due: ${t.due_date || "—"}`,
        status: t.status,
      })),
      ...(showFinancials
        ? eventBudgetLines.map((b) => ({
            section: "Budget",
            item: `${b.category} (${b.line_type})`,
            detail: b.description,
            status: b.payment_status,
            amount_inr: b.line_type === "Revenue" ? b.revenue_inr : b.actual_inr,
          }))
        : []),
      ...eventVendors.map((v) => ({
        section: "Vendor",
        item: v.name,
        detail: `${v.vendor_type} · ${v.city} · ${v.contact_name}`,
        status: `NDA: ${v.contract_nda_status} / PO: ${v.po_status}`,
      })),
      ...eventDocs.map((d) => ({
        section: "Document",
        item: d.title,
        detail: `${d.file_name} (${d.doc_type})`,
        status: d.uploaded_at_utc.slice(0, 10),
      })),
    ];

    const cols: ExportColumnDef<EventExportRow>[] = [
      { key: "section", label: "Section", type: "text", get: (r) => r.section },
      { key: "item", label: "Item", type: "text", get: (r) => r.item },
      { key: "detail", label: "Detail", type: "text", get: (r) => r.detail },
      { key: "status", label: "Status", type: "text", get: (r) => r.status },
      {
        key: "amount_inr",
        label: "Amount (INR)",
        category: "financial",
        type: "inr",
        get: (r) => formatCsvMoney(r.amount_inr),
        getExcelValue: (r) => r.amount_inr ?? null,
      },
    ];

    return { rows, cols };
  };

  const handleExportCsv = () => {
    const { rows, cols } = buildSingleEventExport();
    const res = exportCsv(event.event_code.toLowerCase(), cols, rows, user.role);
    toastSuccess("CSV exported", `${res.rowCount} rows exported for ${event.event_code}.`);
  };

  const handleExportExcel = async () => {
    const { rows, cols } = buildSingleEventExport();
    const res = await exportExcel(event.event_code.toLowerCase(), event.event_code, cols, rows, user.role);
    toastSuccess("Excel exported", `${res.rowCount} rows exported for ${event.event_code}.`);
  };

  const handleExportPdf = () => {
    const { rows, cols } = buildSingleEventExport();
    const res = exportPdf(event.event_code.toLowerCase(), `${event.event_code} — ${event.name}`, cols, rows, user.role);
    toastSuccess("PDF exported", `${res.rowCount} rows exported for ${event.event_code}.`);
  };

  const handleCommentChange = (value: string) => {
    setCommentText(value);
    const match = value.match(/@([a-zA-Z\s]{0,20})$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const insertMention = (fullName: string) => {
    setCommentText((prev) =>
      prev.replace(/@([a-zA-Z\s]{0,20})$/, `@${fullName} `)
    );
    setMentionQuery(null);
  };

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const { mentionedNames } = state.addEventComment(event.id, commentText);
    setCommentText("");
    setMentionQuery(null);
    if (mentionedNames.length > 0) {
      toastSimulatedEmail(`Mention sent to ${mentionedNames.join(", ")}.`);
    } else {
      toastSuccess("Comment posted");
    }
  };

  if (editing) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/home" },
            { label: "Events", href: "/events" },
            { label: formatShortEventId(event.event_code) },
            { label: "Edit" },
          ]}
        />
        <EventFormatForm
          mode="edit"
          initialEvent={rawEvent}
          onCancel={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: "Home", href: "/home" },
              { label: "Events", href: "/events" },
              { label: formatShortEventId(event.event_code) },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-heading text-xs font-semibold text-accent-text">
              {formatShortEventId(event.event_code)}
            </span>
            <StatusPill label={event.format} tone="neutral" showDot={false} />
            <StatusPill label={event.priority} tone={getPriorityTone(event.priority)} showDot={false} />
            <StatusPill label={event.health} tone={getHealthTone(event.health)} />
          </div>
          <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {event.name}
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => setClientModalOpen(true)}
              className="font-medium text-foreground hover:text-accent-text hover:underline"
            >
              {event.client_name}
            </button>{" "}
            · {event.event_type} ·{" "}
            {formatShortDate(event.start_date)} – {formatShortDate(event.end_date)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
          />
          {canEdit && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
          {canEdit && !isClosed && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={Boolean(pendingClosureRequest)}
              onClick={() => {
                setCloseEvidence(null);
                setCloseNote("");
                setConfirmCloseOpen(true);
              }}
            >
              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {pendingClosureRequest ? "Closure pending approval" : "Close event"}
            </Button>
          )}
          {isSuperAdmin && isClosed && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                state.reopenEvent(event.id);
                toastSuccess("Event reopened", `${event.event_code} moved back to Planning.`);
              }}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Reopen
            </Button>
          )}
          {canDelete && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          )}
        </div>
      </div>

      {/* Risk banner */}
      {event.risk_flag && event.risk_note && (
        <div className="rounded-control border border-status-overdue bg-background px-4 py-3 text-xs text-status-overdue-text">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>{event.risk_note}</span>
          </span>
        </div>
      )}

      {/* ONE hero figure: Gross Profit (stripped for Approver) */}
      {showFinancials && liveFinancials ? (
        <section className="surface-raised p-5 md:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                <span>Gross Profit</span>
                <InfoTip id="gross-profit" />
              </div>
              <p className="tabular-nums-inr mt-1.5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
                {formatINR(liveFinancials.gross_profit_inr)}
              </p>
            </div>
            <div className="flex flex-wrap gap-6 border-t border-border pt-3 sm:border-t-0 sm:pt-0">
              <div>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Budget</span>
                  <InfoTip id="budget-approved" />
                </p>
                <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                  {formatINR(liveFinancials.budget_inr)}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Spent</span>
                  <InfoTip id="budget-actual" />
                </p>
                <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                  {formatINR(liveFinancials.actual_cost_inr)}
                </p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Margin %</span>
                  <InfoTip id="margin-pct" />
                </p>
                <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                  {formatPct(liveFinancials.margin_pct)}
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="surface-raised flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="text-xs text-muted-foreground">Stage</p>
            <p className="mt-0.5 font-heading text-2xl font-bold text-foreground">
              {event.stage}
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Financial values are removed for Approver role.
          </p>
        </section>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Event detail sections"
        className="surface-inset-sm flex gap-1 overflow-x-auto p-1"
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                "soft-press h-9 shrink-0 whitespace-nowrap rounded-sm px-3.5 text-xs font-semibold",
                active
                  ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
              {t.id === "tasks" ? ` (${eventTasks.length})` : ""}
              {t.id === "vendors" ? ` (${eventVendors.length})` : ""}
              {t.id === "documents" ? ` (${eventDocs.length})` : ""}
              {t.id === "comments" ? ` (${eventComments.length})` : ""}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="surface-raised space-y-3 p-5 text-sm">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Event details
            </h2>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Client</dt>
                <dd className="text-right">
                  <button
                    type="button"
                    onClick={() => setClientModalOpen(true)}
                    className="font-medium text-accent-text hover:underline"
                  >
                    {event.client_name}
                  </button>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Objective</dt>
                <dd className="max-w-[65%] text-right text-foreground">
                  {event.objective || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Event Owner / CS Lead</dt>
                <dd className="font-medium text-foreground">{owner?.full_name ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Ops / Producer</dt>
                <dd className="font-medium text-foreground">{producer?.full_name ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Client Contact</dt>
                <dd className="text-foreground">{event.client_contact || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Expected Audience</dt>
                <dd className="tabular-nums-inr font-medium text-foreground">
                  {event.expected_audience} pax
                </dd>
              </div>
              {event.city && (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">City / Venue</dt>
                  <dd className="max-w-[65%] text-right text-foreground">
                    {event.city} · {event.venue_address}
                  </dd>
                </div>
              )}
              {event.virtual_platform && (
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-muted-foreground">Virtual Platform</dt>
                  <dd className="text-right text-foreground">
                    {event.virtual_platform} ({event.registration_status})
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <div className="surface-raised space-y-3 p-5 text-sm">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Governance &amp; closure
            </h2>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Stage</dt>
                <dd className="font-medium text-foreground">{event.stage}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Estimate Status</dt>
                <dd className="text-foreground">{event.estimate_status}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">PO / SOW Status</dt>
                <dd className="font-medium text-foreground">
                  {event.po_sow_status}
                  {event.po_sow_reference ? ` (${event.po_sow_reference})` : ""}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Next Action</dt>
                <dd className="max-w-[65%] text-right text-foreground">
                  {event.next_action || "—"} ({nextOwner?.full_name ?? "—"},{" "}
                  {formatShortDate(event.next_action_due_date)})
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Post-event Report Due</dt>
                <dd className="text-foreground">
                  {formatShortDate(event.post_event_report_due)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-muted-foreground">Closure Status</dt>
                <dd className="font-medium text-foreground">{event.closure_status}</dd>
              </div>
              <div className="py-2">
                <dt className="mb-1 text-muted-foreground">Notes</dt>
                <dd className="text-foreground">{event.notes || "—"}</dd>
              </div>
            </dl>
          </div>

          {/* Read-only Client summary block in Overview tab (PATCH 2 > Events item 5) */}
          {clientRecord && (
            <div className="surface-raised space-y-3 p-5 text-sm lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-semibold text-foreground">
                  Client summary (read-only)
                </h2>
                <button
                  type="button"
                  onClick={() => setClientModalOpen(true)}
                  className="text-xs font-medium text-accent-text hover:underline"
                >
                  Open client panel
                </button>
              </div>
              <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground">Client Name</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{clientRecord.name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">GST Number</dt>
                  <dd className="mt-0.5 font-mono text-foreground">{clientRecord.gst_number || "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Primary Contact</dt>
                  <dd className="mt-0.5 text-foreground">
                    {clientRecord.primary_contact_name || "—"}
                    {clientRecord.primary_contact_role ? ` (${clientRecord.primary_contact_role})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Contact Details</dt>
                  <dd className="mt-0.5 text-foreground">
                    {clientRecord.primary_contact_email || "—"}
                    {clientRecord.primary_contact_phone ? ` · ${clientRecord.primary_contact_phone}` : ""}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Billing Address</dt>
                  <dd className="mt-0.5 text-foreground">{clientRecord.billing_address || "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Shipping Address</dt>
                  <dd className="mt-0.5 text-foreground">{clientRecord.shipping_address || "—"}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}

      {tab === "tasks" && (
        eventTasks.length === 0 ? (
          <EmptyState title="No linked tasks" description="Tasks created for this event will appear here." />
        ) : (
          <div className="surface-raised divide-y divide-border overflow-hidden">
            {eventTasks.map((task) => {
              const tOwner = userMap.get(task.owner_id);
              return (
                <div key={task.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{task.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {task.workstream} · Owner: {tOwner?.full_name ?? "—"} · Due{" "}
                      {formatShortDate(task.due_date)}
                    </p>
                  </div>
                  <StatusPill label={task.status} tone={getTaskStatusTone(task.status)} />
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === "budget" && (
        !showFinancials ? (
          <NoAccessState
            title="You do not have access"
            description="Financial values are stripped for the Approver role."
          />
        ) : eventBudgetLines.length === 0 ? (
          <EmptyState title="No budget lines" description="No Cost or Revenue lines recorded for this event yet." />
        ) : (
          <div className="surface-raised overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="px-3.5 py-2.5">Type</th>
                    <th className="px-3.5 py-2.5">Category</th>
                    <th className="px-3.5 py-2.5">Description</th>
                    <th className="px-3.5 py-2.5 text-right">Approved</th>
                    <th className="px-3.5 py-2.5 text-right">Actual</th>
                    <th className="px-3.5 py-2.5 text-right">Revenue</th>
                    <th className="px-3.5 py-2.5">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {eventBudgetLines.map((line) => (
                    <tr key={line.id}>
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {line.line_type}
                      </td>
                      <td className="px-3.5 py-2.5 text-foreground">{line.category}</td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">
                        {line.description}
                        {line.over_budget_by_inr > 0 && (
                          <span className="ml-2 font-semibold text-status-overdue-text">
                            Over budget by {formatINR(line.over_budget_by_inr)}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums-inr px-3.5 py-2.5 text-right text-foreground">
                        {formatINR(line.approved_inr)}
                      </td>
                      <td className="tabular-nums-inr px-3.5 py-2.5 text-right text-foreground">
                        {formatINR(line.actual_inr)}
                      </td>
                      <td className="tabular-nums-inr px-3.5 py-2.5 text-right text-foreground">
                        {formatINR(line.revenue_inr)}
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground">
                        {line.payment_status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {tab === "vendors" && (
        <div className="space-y-3">
          {canEdit && (
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={() => setAddVendorOpen(true)}>
                <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Add vendor
              </Button>
            </div>
          )}
          {eventVendors.length === 0 ? (
            <EmptyState
              title="No vendors linked"
              description="Assign vendors to this event to track readiness."
              actionLabel={canEdit ? "+ Add vendor" : undefined}
              onAction={canEdit ? () => setAddVendorOpen(true) : undefined}
            />
          ) : (
            <div className="surface-raised divide-y divide-border overflow-hidden">
              {eventVendors.map((vendor) => (
                <div key={vendor.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div>
                    <Link
                      href={`/vendors/detail?id=${vendor.id}`}
                      className="font-heading font-semibold text-foreground hover:text-accent-text"
                    >
                      {vendor.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {vendor.vendor_type} · {vendor.city} · {vendor.contact_name}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill
                      label={`NDA: ${vendor.contract_nda_status}`}
                      tone={
                        vendor.contract_nda_status === "Expired" ||
                        vendor.contract_nda_status === "Pending"
                          ? "overdue"
                          : vendor.contract_nda_status === "Signed"
                          ? "ontrack"
                          : "neutral"
                      }
                      showDot={false}
                    />
                    <StatusPill
                      label={`PO: ${vendor.po_status}`}
                      tone="neutral"
                      showDot={false}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "documents" && (
        eventDocs.length === 0 ? (
          <EmptyState title="No documents uploaded" description="POs, SOWs, quotes, and invoices for this event will show here." />
        ) : (
          <div className="surface-raised divide-y divide-border overflow-hidden">
            {eventDocs.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">{doc.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {doc.file_name} · {doc.doc_type} · {doc.file_ext}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {doc.uploaded_at_utc.slice(0, 10)} UTC
                </span>
              </div>
            ))}
          </div>
        )
      )}

      {tab === "comments" && (
        <div className="surface-raised space-y-4 p-5">
          {eventComments.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No comments yet. Mention a teammate using @Full Name.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {eventComments.map((c) => {
                const author = userMap.get(c.author_id);
                return (
                  <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-heading font-semibold text-foreground">
                        {author?.full_name ?? "Team member"}
                      </span>
                      <span className="text-muted-foreground">
                        {c.created_at_utc.slice(0, 16).replace("T", " ")} UTC
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-foreground">{c.body}</p>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={handlePostComment} className="relative space-y-2 border-t border-border pt-4">
            <label htmlFor="ev-comment" className="block text-xs font-medium text-foreground">
              Post a comment (type @ to mention a teammate)
            </label>
            <textarea
              id="ev-comment"
              rows={2}
              value={commentText}
              onChange={(e) => handleCommentChange(e.target.value)}
              placeholder="Write an update or mention @Meera Iyer..."
              className="surface-inset-sm w-full p-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
            {mentionQuery !== null && (
              <div className="surface-raised max-w-xs p-1.5">
                {state.users
                  .filter(
                    (u) =>
                      u.status !== "Deactivated" &&
                      u.full_name.toLowerCase().includes(mentionQuery)
                  )
                  .slice(0, 5)
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => insertMention(u.full_name)}
                      className="flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs hover:bg-background/70"
                    >
                      <span className="font-medium text-foreground">{u.full_name}</span>
                      <span className="text-[11px] text-muted-foreground">{u.role}</span>
                    </button>
                  ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Post comment
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Close Event Evidence Request Modal (PATCH 2 item 12) */}
      <Dialog
        open={confirmCloseOpen}
        onOpenChange={(open) => {
          if (!open) setConfirmCloseOpen(false);
        }}
      >
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Request closure for {formatShortEventId(event.event_code)}</DialogTitle>
            <DialogDescription>
              Closing requires Super Admin approval. Upload at least one evidence file (JPEG, PDF, or DOCX).
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!closeEvidence) {
                toastError("Evidence file required", {
                  description: "Attach a JPEG, PDF, or DOCX file before submitting.",
                });
                return;
              }
              const res = state.submitClosureRequest(
                event.id,
                closeEvidence.name,
                closeEvidence.ext,
                closeNote
              );
              if (!res.ok) {
                toastError(res.reason ?? "Could not submit closure request.");
                return;
              }
              if (res.request) {
                void saveEvidenceFile(
                  res.request.id,
                  closeEvidence.file,
                  closeEvidence.name,
                  closeEvidence.file.type
                ).catch(() => {
                  toastError("Evidence preview save failed", {
                    description: "The request was submitted, but the file could not be stored in IndexedDB.",
                  });
                });
              }
              toastSuccess(
                "Closure request sent",
                `Sent to Admin > Approvals for ${event.event_code}.`
              );
              setConfirmCloseOpen(false);
              setCloseEvidence(null);
              setCloseNote("");
            }}
            className="space-y-3"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Evidence file * (JPEG, PDF, DOCX)
              </label>
              <input
                type="file"
                accept=".jpg,.jpeg,.pdf,.docx"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
                  if (![".jpg", ".jpeg", ".pdf", ".docx"].includes(ext)) {
                    e.target.value = "";
                    setCloseEvidence(null);
                    toastError("Unsupported evidence file", {
                      description: "Only JPEG, PDF, or DOCX files are accepted.",
                    });
                    return;
                  }
                  setCloseEvidence({
                    file,
                    name: file.name,
                    ext: ext.slice(1).toUpperCase(),
                  });
                }}
                className="surface-inset-sm w-full px-3 py-2 text-xs text-foreground"
              />
              {closeEvidence && (
                <p className="mt-1 text-[11px] text-status-ontrack-text">
                  Attached: {closeEvidence.name}
                </p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-foreground">
                  Optional note
                </label>
                <CharCounter length={closeNote.length} max={120} />
              </div>
              <textarea
                rows={2}
                maxLength={120}
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value.slice(0, 120))}
                placeholder="Add closure context for the reviewer..."
                className="surface-inset-sm w-full p-2.5 text-xs text-foreground"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmCloseOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Submit closure request</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Event Confirm Dialog (Super Admin — must type event_code) */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title={`Delete ${event.event_code}?`}
        description="This permanently removes the event and its linked tasks, budget lines, and documents from the prototype store."
        requireMatchText={event.event_code}
        confirmLabel="Delete event"
        destructive
        onConfirm={() => {
          state.deleteEvent(event.id);
          toastSuccess("Event deleted", `${event.event_code} removed.`);
          router.push("/events");
        }}
      />

      <ClientDetailModal
        clientName={event.client_name}
        open={clientModalOpen}
        onOpenChange={setClientModalOpen}
      />

      <AddVendorDialog
        open={addVendorOpen}
        onOpenChange={setAddVendorOpen}
        prelinkedEventId={event.id}
        prelinkedEventCode={formatShortEventId(event.event_code)}
      />
    </div>
  );
}

export default function EventDetailPage() {
  return (
    <React.Suspense fallback={<div className="surface-raised p-6 text-sm text-muted-foreground">Loading event...</div>}>
      <EventDetailContent />
    </React.Suspense>
  );
}
