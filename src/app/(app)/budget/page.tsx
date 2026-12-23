"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Plus, Trash2, X } from "lucide-react";
import {
  BUDGET_CATEGORIES,
  BUDGET_LINE_TYPES,
  PAYMENT_STATUSES,
} from "@/lib/constants";
import {
  calculateBudgetLine,
  calculateEventFinancials,
  calculatePortfolioFinancials,
  checkEventCostLimit,
  formatINR,
  formatPct,
} from "@/mock/financials";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import { formatCsvMoney } from "@/lib/csv";
import {
  exportCsv,
  exportExcel,
  exportPdf,
  type ExportColumnDef,
} from "@/lib/export";
import {
  canAccessBudgetPage,
  canApproveFinanceLines,
  canEditBudgetLineField,
  canEditRevenue,
  canFullEditBudgetLines,
} from "@/lib/rbac";
import {
  selectEffectiveRole,
  selectVisibleBudgetLines,
  useWmmStore,
} from "@/mock/store";
import type {
  BudgetCategory,
  BudgetLineCalculated,
  BudgetLineType,
  FilterState,
  PaymentStatus,
} from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { ClientDetailModal } from "@/components/shared/client-detail-modal";
import { FilterBar } from "@/components/shared/filter-bar";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import {
  EmptyState,
  NoAccessState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { StatusPill, getPriorityTone, getHealthTone } from "@/components/shared/status-pill";
import { SoftSelect } from "@/components/shared/soft-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import dynamic from "next/dynamic";
const BudgetChartsGrid = dynamic(
  () => import("@/components/charts/module-charts").then((m) => m.BudgetChartsGrid),
  { ssr: false }
);
import { Button } from "@/components/ui/button";
import { toastError, toastSuccess, toastUndo } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";

function filterBudgetLines(
  lines: BudgetLineCalculated[],
  filters: FilterState,
  eventClientById: Map<string, string>,
  eventFormatById: Map<string, string>
): BudgetLineCalculated[] {
  const q = filters.search.trim().toLowerCase();
  return lines.filter((line) => {
    if (q) {
      const hay = `${line.event_code} ${line.category} ${line.description} ${line.vendor_payee} ${line.po_invoice_ref}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.quickPill === "Pending PO" && line.finance_approval !== "Pending") {
      return false;
    }
    if (filters.quickPill === "Overdue" && line.over_budget_by_inr <= 0) {
      return false;
    }
    if (filters.quickPill === "Blocked" && line.payment_status !== "On Hold") {
      return false;
    }
    if (
      filters.stagesOrStatuses.length &&
      !filters.stagesOrStatuses.includes(line.payment_status)
    ) {
      return false;
    }
    if (
      filters.paymentStatuses.length &&
      !filters.paymentStatuses.includes(line.payment_status)
    ) {
      return false;
    }
    if (filters.formats.length) {
      const fmt = eventFormatById.get(line.event_id) ?? "";
      if (!filters.formats.includes(fmt as (typeof filters.formats)[number])) return false;
    }
    if (filters.clients.length) {
      const client = eventClientById.get(line.event_id) ?? "";
      if (!filters.clients.includes(client)) return false;
    }
    return true;
  });
}

function EditableCell({
  value,
  display,
  type = "text",
  disabled = false,
  alignRight = false,
  validate,
  onSave,
}: {
  value: string | number;
  display: string;
  type?: "text" | "number";
  disabled?: boolean;
  alignRight?: boolean;
  validate?: (nextVal: string) => string | null;
  onSave: (nextVal: string) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(String(value));

  React.useEffect(() => {
    if (!editing) setDraft(String(value));
  }, [value, editing]);

  const validationError = editing && validate ? validate(draft) : null;

  if (disabled) {
    return (
      <span
        className={cn(
          "block whitespace-nowrap text-xs text-muted-foreground",
          alignRight && "tabular-nums-inr text-right"
        )}
      >
        {display}
      </span>
    );
  }

  if (editing) {
    const commit = () => {
      if (validate && validate(draft)) return;
      setEditing(false);
      if (draft !== String(value)) onSave(draft);
    };

    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-1">
          <input
            type={type}
            min={type === "number" ? 0 : undefined}
            autoFocus
            aria-invalid={Boolean(validationError)}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setEditing(false);
                setDraft(String(value));
              }
            }}
            className={cn(
              "surface-inset-sm h-7 w-full min-w-[88px] max-w-[140px] px-2 text-xs text-foreground focus:outline-none focus:ring-2",
              validationError
                ? "border border-status-overdue focus:ring-status-overdue"
                : "focus:ring-accent",
              alignRight && "tabular-nums-inr text-right"
            )}
          />
          <button
            type="button"
            disabled={Boolean(validationError)}
            onClick={commit}
            className="soft-press inline-flex h-7 items-center rounded-sm border border-accent bg-accent px-2 text-[10px] font-semibold text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setDraft(String(value));
            }}
            className="surface-raised-sm soft-press inline-flex h-7 items-center px-2 text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            Cancel
          </button>
        </div>
        {validationError && (
          <p role="alert" className="max-w-[220px] whitespace-normal text-[11px] font-medium leading-snug text-status-overdue-text">
            {validationError}
          </p>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      title="Click to edit"
      onClick={() => setEditing(true)}
      className={cn(
        "block w-full whitespace-nowrap rounded-sm px-1 py-0.5 text-xs text-foreground hover:bg-background/80 focus-visible:outline-2 focus-visible:outline-accent",
        alignRight ? "tabular-nums-inr text-right" : "text-left"
      )}
    >
      {display || "—"}
    </button>
  );
}

type BudgetDateRangeId = "all" | "1w" | "1m" | "3m" | "6m" | "1y";

const BUDGET_DATE_RANGES: { id: BudgetDateRangeId; label: string; days?: number }[] = [
  { id: "all", label: "All dates" },
  { id: "1w", label: "Recent 1 week", days: 7 },
  { id: "1m", label: "1 month", days: 30 },
  { id: "3m", label: "3 months", days: 90 },
  { id: "6m", label: "6 months", days: 180 },
  { id: "1y", label: "1 year", days: 365 },
];

const BUDGET_TODAY_MS = Date.parse("2026-12-20T00:00:00Z");
const DAY_MS = 1000 * 60 * 60 * 24;

type BudgetTab = "all" | "pos" | "invoices" | "variances";

const BUDGET_TABS: { id: BudgetTab; label: string }[] = [
  { id: "all", label: "All lines" },
  { id: "pos", label: "PO approvals" },
  { id: "invoices", label: "Invoices" },
  { id: "variances", label: "Variances" },
];

function parseBudgetTab(raw: string | null): BudgetTab {
  if (raw === "pos" || raw === "invoices" || raw === "variances") return raw;
  return "all";
}

function BudgetContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loading = useInitialSkeleton(400);

  const activeTab = parseBudgetTab(searchParams.get("tab"));

  // Raw Zustand slice selectors (Approver receives [] from selectVisibleBudgetLines)
  const role = useWmmStore(selectEffectiveRole);
  const events = useWmmStore((s) => s.events);
  const budgetLines = useWmmStore(selectVisibleBudgetLines);
  const filters = useWmmStore((s) => s.filtersByScope.budget);
  const setScopeFilter = useWmmStore((s) => s.setScopeFilter);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);
  const [showCharts, setShowCharts] = React.useState(false);
  const createBudgetLine = useWmmStore((s) => s.createBudgetLine);
  const updateBudgetLine = useWmmStore((s) => s.updateBudgetLine);
  const approveBudgetLine = useWmmStore((s) => s.approveBudgetLine);
  const rejectBudgetLine = useWmmStore((s) => s.rejectBudgetLine);
  const deleteBudgetLine = useWmmStore((s) => s.deleteBudgetLine);
  const restoreBudgetLine = useWmmStore((s) => s.restoreBudgetLine);

  const allowed = canAccessBudgetPage(role);
  const canApprove = canApproveFinanceLines(role);
  const allowFullEdit = canFullEditBudgetLines(role);
  const allowRevenueEdit = canEditRevenue(role);
  const allowAddLine = allowFullEdit || role === "Event Owner / CS Lead";

  const [selectedEventId, setSelectedEventId] = React.useState<string>("all");
  const [dateRangeId, setDateRangeId] = React.useState<BudgetDateRangeId>("all");
  const [addOpen, setAddOpen] = React.useState(false);
  const [newEventId, setNewEventId] = React.useState("");
  const [newType, setNewType] = React.useState<BudgetLineType>("Cost");
  const [newCategory, setNewCategory] = React.useState<BudgetCategory>("Venue");
  const [newDesc, setNewDesc] = React.useState("");
  const [newVendor, setNewVendor] = React.useState("");
  const [newEstimate, setNewEstimate] = React.useState("0");
  const [newApproved, setNewApproved] = React.useState("0");
  const [newPoRef, setNewPoRef] = React.useState("");
  const [newIsPo, setNewIsPo] = React.useState(false);
  const [clientModalName, setClientModalName] = React.useState<string | null>(null);

  const eventClientById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.client_name])),
    [events]
  );
  const eventFormatById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.format])),
    [events]
  );

  const selectedEvent = React.useMemo(
    () =>
      selectedEventId === "all"
        ? null
        : events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId]
  );

  // Scope lines to selected event + date-range quick pill, then calculate via src/mock/financials.ts
  const eventScopedLines = React.useMemo(() => {
    const eventById = new Map(events.map((e) => [e.id, e]));
    const rangeDef = BUDGET_DATE_RANGES.find((r) => r.id === dateRangeId);
    const maxDays = rangeDef?.days;

    const base = budgetLines.filter((l) => {
      if (selectedEventId !== "all" && l.event_id !== selectedEventId) return false;
      if (maxDays !== undefined) {
        const ev = eventById.get(l.event_id);
        if (!ev || !ev.start_date) return false;
        const evMs = Date.parse(`${ev.start_date}T00:00:00Z`);
        if (Number.isNaN(evMs)) return false;
        if (Math.abs(evMs - BUDGET_TODAY_MS) / DAY_MS > maxDays) return false;
      }
      return true;
    });
    return base.map(calculateBudgetLine);
  }, [budgetLines, events, selectedEventId, dateRangeId]);

  const tabCounts = React.useMemo(() => {
    let pos = 0;
    let invoices = 0;
    let variances = 0;
    for (const l of eventScopedLines) {
      if (l.is_po_or_invoice_line) pos += 1;
      if (
        l.po_invoice_ref.toUpperCase().includes("INV") ||
        l.payment_status === "Invoice Pending" ||
        l.payment_status === "Submitted for Payment"
      ) {
        invoices += 1;
      }
      if (
        l.budget_variance_inr !== 0 ||
        l.actual_vs_approved_inr !== 0 ||
        l.over_budget_by_inr > 0
      ) {
        variances += 1;
      }
    }
    return {
      all: eventScopedLines.length,
      pos,
      invoices,
      variances,
    };
  }, [eventScopedLines]);

  const calculatedLines = React.useMemo(() => {
    if (activeTab === "pos") {
      return eventScopedLines.filter((l) => l.is_po_or_invoice_line);
    }
    if (activeTab === "invoices") {
      return eventScopedLines.filter(
        (l) =>
          l.po_invoice_ref.toUpperCase().includes("INV") ||
          l.payment_status === "Invoice Pending" ||
          l.payment_status === "Submitted for Payment"
      );
    }
    if (activeTab === "variances") {
      return eventScopedLines.filter(
        (l) =>
          l.budget_variance_inr !== 0 ||
          l.actual_vs_approved_inr !== 0 ||
          l.over_budget_by_inr > 0
      );
    }
    return eventScopedLines;
  }, [eventScopedLines, activeTab]);

  const switchTab = React.useCallback(
    (tab: BudgetTab) => {
      if (tab === "all") {
        router.push("/budget");
      } else {
        router.push(`/budget?tab=${tab}`);
      }
    },
    [router]
  );

  const filteredLines = React.useMemo(
    () => filterBudgetLines(calculatedLines, filters, eventClientById, eventFormatById),
    [calculatedLines, filters, eventClientById, eventFormatById]
  );

  const getDraftCount = React.useCallback(
    (draft: FilterState) =>
      filterBudgetLines(calculatedLines, draft, eventClientById, eventFormatById).length,
    [calculatedLines, eventClientById, eventFormatById]
  );

  // Hero roll-up strictly via src/mock/financials.ts
  const heroFinancials = React.useMemo(() => {
    if (selectedEventId !== "all") {
      return calculateEventFinancials(selectedEventId, budgetLines);
    }
    return calculatePortfolioFinancials(
      events.map((e) => e.id),
      budgetLines
    );
  }, [selectedEventId, events, budgetLines]);

  if (!allowed) {
    return (
      <div className="space-y-4">
        <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Budget" }]} />
        <NoAccessState
          title="You do not have access"
          description="You do not have access to financial and budget data with the Approver role."
        />
      </div>
    );
  }

  const validateCostLimit = (
    line: BudgetLineCalculated,
    field: "committed_inr" | "actual_inr",
    raw: string
  ): string | null => {
    if (line.line_type !== "Cost") return null;
    const num = Math.max(0, Number(raw) || 0);
    const candidateLines = budgetLines.map((l) =>
      l.id === line.id ? { ...l, [field]: num } : l
    );
    const check = checkEventCostLimit(line.event_id, budgetLines, candidateLines);
    return check.blocked
      ? "Exceeds approved budget — increase the budget or reduce this value"
      : null;
  };

  const handleMoneyEdit = (
    line: BudgetLineCalculated,
    field: "estimate_inr" | "approved_inr" | "committed_inr" | "actual_inr" | "revenue_inr",
    raw: string
  ) => {
    const num = Math.max(0, Number(raw) || 0);
    const res = updateBudgetLine(line.id, { [field]: num });
    if (res.blocked) {
      toastError("Exceeds event Approved Budget", {
        description: res.reason,
      });
      return;
    }
    if (!res.updated) {
      toastError("You do not have permission to edit this field.");
      return;
    }
    if (res.overBudgetByINR > 0 && field === "actual_inr") {
      toastSuccess(
        "Line updated (Over budget)",
        `${res.eventCode} exceeds approved by ${formatINR(res.overBudgetByINR)}.`
      );
    } else {
      toastSuccess("Budget line updated");
    }
  };

  const budgetColumns: ExportColumnDef<BudgetLineCalculated>[] = [
    { key: "event_code", label: "Event ID", type: "text", get: (l) => formatShortEventId(l.event_code) },
    { key: "line_type", label: "Type", type: "text", get: (l) => l.line_type },
    { key: "category", label: "Category", type: "text", get: (l) => l.category },
    { key: "description", label: "Description", type: "text", get: (l) => l.description },
    { key: "vendor_payee", label: "Vendor / Payee", type: "text", get: (l) => l.vendor_payee },
    {
      key: "estimate_inr",
      label: "Estimate (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.estimate_inr),
      getExcelValue: (l) => l.estimate_inr,
    },
    {
      key: "approved_inr",
      label: "Approved (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.approved_inr),
      getExcelValue: (l) => l.approved_inr,
    },
    {
      key: "committed_inr",
      label: "Committed (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.committed_inr),
      getExcelValue: (l) => l.committed_inr,
    },
    {
      key: "actual_inr",
      label: "Actual (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.actual_inr),
      getExcelValue: (l) => l.actual_inr,
    },
    {
      key: "revenue_inr",
      label: "Revenue (INR)",
      category: "revenue_or_margin",
      type: "inr",
      get: (l) => formatCsvMoney(l.revenue_inr),
      getExcelValue: (l) => l.revenue_inr,
    },
    {
      key: "budget_variance_inr",
      label: "Budget Variance (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.budget_variance_inr),
      getExcelValue: (l) => l.budget_variance_inr,
    },
    {
      key: "actual_vs_approved_inr",
      label: "Actual vs Approved (INR)",
      category: "financial",
      type: "inr",
      get: (l) => formatCsvMoney(l.actual_vs_approved_inr),
      getExcelValue: (l) => l.actual_vs_approved_inr,
    },
    { key: "po_invoice_ref", label: "PO / Invoice Ref", type: "text", get: (l) => l.po_invoice_ref },
    { key: "payment_status", label: "Payment Status", type: "text", get: (l) => l.payment_status },
    { key: "finance_approval", label: "Finance Approval", type: "text", get: (l) => l.finance_approval },
  ];

  const handleExportCsv = () => {
    const res = exportCsv("budget", budgetColumns, filteredLines, role);
    toastSuccess("CSV exported", `${res.rowCount} lines downloaded (${res.columnCount} columns).`);
  };

  const handleExportExcel = async () => {
    const res = await exportExcel("budget", "Budget", budgetColumns, filteredLines, role);
    toastSuccess("Excel exported", `${res.rowCount} lines downloaded (${res.columnCount} columns).`);
  };

  const handleExportPdf = () => {
    const res = exportPdf(
      "budget",
      selectedEvent
        ? `WMM Budget — ${selectedEvent.event_code} ${selectedEvent.name}`
        : "WMM Portfolio Budget",
      budgetColumns,
      filteredLines,
      role
    );
    toastSuccess("PDF exported", `${res.rowCount} lines downloaded (${res.columnCount} columns).`);
  };

  const handleAddLine = (e: React.FormEvent) => {
    e.preventDefault();
    const targetEvId = newEventId || (selectedEventId !== "all" ? selectedEventId : events[0]?.id);
    const ev = events.find((x) => x.id === targetEvId);
    if (!ev || !newDesc.trim()) return;
    const est = Math.max(0, Number(newEstimate) || 0);
    const app = Math.max(0, Number(newApproved) || 0);
    createBudgetLine({
      event_id: ev.id,
      event_code: ev.event_code,
      line_type: newType,
      category: newCategory,
      description: newDesc.trim(),
      vendor_id: null,
      vendor_payee: newVendor.trim() || (newType === "Revenue" ? ev.client_name : "TBD Vendor"),
      estimate_inr: est,
      approved_inr: app,
      committed_inr: 0,
      actual_inr: 0,
      revenue_inr: newType === "Revenue" ? app : 0,
      po_invoice_ref: newPoRef.trim(),
      payment_status: "Not Started",
      finance_approval: newIsPo ? "Pending" : "None",
      is_po_or_invoice_line: newIsPo,
    });
    setNewDesc("");
    setNewVendor("");
    setNewEstimate("0");
    setNewApproved("0");
    setNewPoRef("");
    setNewIsPo(false);
    setAddOpen(false);
    toastSuccess("Budget line added", `${ev.event_code} · ${newCategory}`);
  };

  return (
    <div className="space-y-5">
      {/* Header + Event selector */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Budget" }]} />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Budget tracker
            </h1>
            <InfoTip id="budget-variance" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Click any value to edit inline. All roll-ups update live from src/mock/financials.ts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SoftSelect
            aria-label="Filter budget by event"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            wrapperClassName="min-w-[210px]"
            className="h-9 text-xs"
          >
            <option value="all">All events ({events.length})</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {formatShortEventId(ev.event_code)} · {ev.name}
              </option>
            ))}
          </SoftSelect>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowCharts((v) => !v)}
          >
            {showCharts ? "Hide charts" : "Charts"}
          </Button>
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
          />

          {allowAddLine && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setNewEventId(selectedEventId !== "all" ? selectedEventId : events[0]?.id ?? "");
                setAddOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Add line
            </Button>
          )}
        </div>
      </div>

      {/* Event-profile header above Gross Profit hero */}
      {selectedEvent ? (
        <section className="surface-raised flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading text-xs font-semibold text-accent-text">
                {formatShortEventId(selectedEvent.event_code)}
              </span>
              <StatusPill
                label={selectedEvent.stage}
                tone={getHealthTone(selectedEvent.health)}
                showDot={false}
              />
              <StatusPill
                label={selectedEvent.priority}
                tone={getPriorityTone(selectedEvent.priority)}
                showDot={false}
              />
            </div>
            <h2 className="truncate font-heading text-lg font-semibold text-foreground">
              {selectedEvent.name}
            </h2>
            <p className="text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => setClientModalName(selectedEvent.client_name)}
                className="font-medium text-foreground hover:text-accent-text hover:underline"
              >
                {selectedEvent.client_name}
              </button>{" "}
              · {formatShortDate(selectedEvent.start_date)} –{" "}
              {formatShortDate(selectedEvent.end_date)}
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            Event financial profile
          </span>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
          <span>
            Portfolio financial profile · <strong className="text-foreground">{events.length} events</strong>
          </span>
          <span>Select an event above to inspect its individual profile.</span>
        </div>
      )}

      {/* ONE hero figure: Gross Profit */}
      <section className="surface-raised p-5 md:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <span>Gross Profit</span>
              <InfoTip id="gross-profit" />
            </div>
            <p className="tabular-nums-inr mt-1.5 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
              {formatINR(heroFinancials.gross_profit_inr)}
            </p>
          </div>
          <div className="flex flex-wrap gap-6 border-t border-border pt-3 lg:border-t-0 lg:pt-0">
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Budget (Approved Cost)</span>
                <InfoTip id="budget-approved" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                {formatINR(heroFinancials.budget_inr)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Actual Cost</span>
                <InfoTip id="budget-actual" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                {formatINR(heroFinancials.actual_cost_inr)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Revenue</span>
                <InfoTip id="budget-revenue" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                {formatINR(heroFinancials.revenue_inr)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>Margin %</span>
                <InfoTip id="margin-pct" />
              </p>
              <p className="tabular-nums-inr mt-0.5 text-base font-semibold text-foreground">
                {formatPct(heroFinancials.margin_pct)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Segmented tab switcher synced to ?tab= + Date-range quick pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Budget views"
          className="surface-inset-sm inline-flex flex-wrap gap-1 p-1"
        >
          {BUDGET_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tab.id)}
                className={cn(
                  "soft-press inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-3 text-xs font-medium whitespace-nowrap",
                  active
                    ? "border-accent bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                    active
                      ? "bg-accent-foreground/20 text-accent-foreground"
                      : "bg-card text-muted-foreground"
                  )}
                >
                  {tabCounts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Budget date range"
          className="surface-inset-sm inline-flex flex-wrap items-center gap-0.5 p-1"
        >
          {BUDGET_DATE_RANGES.map((rng) => {
            const active = dateRangeId === rng.id;
            return (
              <button
                key={rng.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDateRangeId(rng.id)}
                className={cn(
                  "soft-press h-8 whitespace-nowrap rounded-sm px-2.5 text-xs font-medium",
                  active
                    ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {rng.label}
              </button>
            );
          })}
        </div>
      </div>

      <FilterBar
        scope="budget"
        stageOrStatusOptions={PAYMENT_STATUSES}
        stageOrStatusLabel="Payment Status"
        resultCount={filteredLines.length}
        getDraftCount={getDraftCount}
        searchPlaceholder="Search event code, category, vendor, or PO ref..."
      />

      {showCharts && (
        <BudgetChartsGrid
          financials={heroFinancials}
          budgetLines={
            selectedEventId === "all"
              ? budgetLines
              : budgetLines.filter((l) => l.event_id === selectedEventId)
          }
          onSelectCategory={(category) =>
            setScopeFilter("budget", { search: category })
          }
        />
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredLines.length === 0 ? (
        <EmptyState
          title="No matching budget lines"
          description="Try clearing filters or switching the event selector."
          actionLabel="Clear filters"
          onAction={() => clearScopeFilters("budget")}
        />
      ) : (
        <>
          {/* Desktop flat editable table */}
          <div className="surface-raised hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-background/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="sticky left-0 z-20 whitespace-nowrap border-r border-border bg-card px-3 py-2.5">
                      Event code
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5">Type</th>
                    <th className="whitespace-nowrap px-3 py-2.5">Category</th>
                    <th className="min-w-[180px] px-3 py-2.5">Description</th>
                    <th className="min-w-[130px] px-3 py-2.5">Vendor / Payee</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Estimate</span>
                        <InfoTip id="budget-estimate" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Approved</span>
                        <InfoTip id="budget-approved" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Committed</span>
                        <InfoTip id="budget-committed" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Actual</span>
                        <InfoTip id="budget-actual" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Revenue</span>
                        <InfoTip id="budget-revenue" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Budget Var</span>
                        <InfoTip id="budget-variance" />
                      </span>
                    </th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <span>Act vs App</span>
                        <InfoTip id="actual-vs-approved" align="right" />
                      </span>
                    </th>
                    <th className="min-w-[120px] px-3 py-2.5">PO / Invoice Ref</th>
                    <th className="min-w-[140px] px-3 py-2.5">Payment Status</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredLines.map((line) => (
                    <tr key={line.id} className="hover:bg-background/40">
                      <td className="sticky left-0 z-10 whitespace-nowrap border-r border-border bg-card px-3 py-2.5">
                        <span className="block font-heading font-semibold text-accent-text">
                          {formatShortEventId(line.event_code)}
                        </span>
                        {eventClientById.get(line.event_id) && (
                          <button
                            type="button"
                            onClick={() =>
                              setClientModalName(eventClientById.get(line.event_id) ?? null)
                            }
                            className="mt-0.5 block max-w-[140px] truncate text-left text-[11px] text-muted-foreground hover:text-accent-text hover:underline"
                          >
                            {eventClientById.get(line.event_id)}
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <StatusPill
                          label={line.line_type}
                          tone={line.line_type === "Revenue" ? "ontrack" : "neutral"}
                          showDot={false}
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-foreground">
                        {line.category}
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.description}
                          display={line.description}
                          disabled={!canEditBudgetLineField(role, "description")}
                          onSave={(val) => {
                            updateBudgetLine(line.id, { description: val });
                            toastSuccess("Description updated");
                          }}
                        />
                        {line.over_budget_by_inr > 0 && (
                          <span className="mt-0.5 block text-[11px] font-semibold text-status-overdue-text">
                            Over budget by {formatINR(line.over_budget_by_inr)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.vendor_payee}
                          display={line.vendor_payee}
                          disabled={!canEditBudgetLineField(role, "vendor_payee")}
                          onSave={(val) => {
                            updateBudgetLine(line.id, { vendor_payee: val });
                            toastSuccess("Vendor updated");
                          }}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.estimate_inr}
                          display={formatINR(line.estimate_inr)}
                          type="number"
                          alignRight
                          disabled={!canEditBudgetLineField(role, "estimate_inr")}
                          onSave={(val) => handleMoneyEdit(line, "estimate_inr", val)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.approved_inr}
                          display={formatINR(line.approved_inr)}
                          type="number"
                          alignRight
                          disabled={!canEditBudgetLineField(role, "approved_inr")}
                          onSave={(val) => handleMoneyEdit(line, "approved_inr", val)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.committed_inr}
                          display={formatINR(line.committed_inr)}
                          type="number"
                          alignRight
                          disabled={!canEditBudgetLineField(role, "committed_inr")}
                          validate={(val) => validateCostLimit(line, "committed_inr", val)}
                          onSave={(val) => handleMoneyEdit(line, "committed_inr", val)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.actual_inr}
                          display={formatINR(line.actual_inr)}
                          type="number"
                          alignRight
                          disabled={!canEditBudgetLineField(role, "actual_inr")}
                          validate={(val) => validateCostLimit(line, "actual_inr", val)}
                          onSave={(val) => handleMoneyEdit(line, "actual_inr", val)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.revenue_inr}
                          display={formatINR(line.revenue_inr)}
                          type="number"
                          alignRight
                          disabled={!canEditBudgetLineField(role, "revenue_inr")}
                          onSave={(val) => handleMoneyEdit(line, "revenue_inr", val)}
                        />
                      </td>
                      <td
                        className={cn(
                          "tabular-nums-inr whitespace-nowrap px-3 py-2.5 text-right font-medium",
                          line.budget_variance_inr < 0
                            ? "text-status-overdue-text"
                            : "text-foreground"
                        )}
                      >
                        {formatINR(line.budget_variance_inr)}
                      </td>
                      <td
                        className={cn(
                          "tabular-nums-inr whitespace-nowrap px-3 py-2.5 text-right font-medium",
                          line.actual_vs_approved_inr < 0
                            ? "text-status-overdue-text"
                            : "text-foreground"
                        )}
                      >
                        {formatINR(line.actual_vs_approved_inr)}
                      </td>
                      <td className="px-3 py-2.5">
                        <EditableCell
                          value={line.po_invoice_ref}
                          display={line.po_invoice_ref}
                          disabled={!canEditBudgetLineField(role, "po_invoice_ref")}
                          onSave={(val) => {
                            updateBudgetLine(line.id, { po_invoice_ref: val });
                            toastSuccess("Reference updated");
                          }}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="space-y-1">
                          <SoftSelect
                            aria-label={`Payment status for ${line.description}`}
                            value={line.payment_status}
                            disabled={!canEditBudgetLineField(role, "payment_status")}
                            onChange={(e) => {
                              const nextVal = e.target.value as PaymentStatus;
                              const res = updateBudgetLine(line.id, {
                                payment_status: nextVal,
                              });
                              if (!res.updated) {
                                toastError("You do not have permission to update payment status.");
                                return;
                              }
                              toastSuccess("Payment status updated", nextVal);
                            }}
                            className="h-8 text-[11px]"
                          >
                            {PAYMENT_STATUSES.map((ps) => (
                              <option key={ps} value={ps}>
                                {ps}
                              </option>
                            ))}
                          </SoftSelect>
                          {line.is_po_or_invoice_line && line.finance_approval !== "None" && (
                            <StatusPill
                              label={`Approval: ${line.finance_approval}`}
                              tone={
                                line.finance_approval === "Approved"
                                  ? "ontrack"
                                  : line.finance_approval === "Rejected"
                                  ? "overdue"
                                  : "attention"
                              }
                              showDot={false}
                            />
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canApprove && line.is_po_or_invoice_line && (
                            <>
                              <button
                                type="button"
                                title="Approve PO / Invoice"
                                aria-label="Approve"
                                onClick={() => {
                                  approveBudgetLine(line.id);
                                  toastSuccess("Approved", line.po_invoice_ref || line.category);
                                }}
                                className={cn(
                                  "soft-press inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-[11px] font-medium",
                                  line.finance_approval === "Approved"
                                    ? "border-status-ontrack bg-status-ontrack text-[#F6F5F1]"
                                    : "surface-raised-sm text-foreground hover:text-status-ontrack-text"
                                )}
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>{line.finance_approval === "Approved" ? "Approved" : "Approve"}</span>
                              </button>
                              <button
                                type="button"
                                title="Reject PO / Invoice"
                                aria-label="Reject"
                                onClick={() => {
                                  rejectBudgetLine(line.id);
                                  toastSuccess("Rejected", line.po_invoice_ref || line.category);
                                }}
                                className={cn(
                                  "soft-press inline-flex h-7 items-center gap-1 rounded-sm border px-2 text-[11px] font-medium",
                                  line.finance_approval === "Rejected"
                                    ? "border-status-overdue bg-status-overdue text-[#F6F5F1]"
                                    : "surface-raised-sm text-muted-foreground hover:text-status-overdue-text"
                                )}
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                                <span>{line.finance_approval === "Rejected" ? "Rejected" : "Reject"}</span>
                              </button>
                            </>
                          )}
                          {allowFullEdit && (
                            <button
                              type="button"
                              title="Delete line"
                              aria-label="Delete line"
                              onClick={() => {
                                const removed = deleteBudgetLine(line.id);
                                if (removed) {
                                  toastUndo("Budget line removed", () =>
                                    restoreBudgetLine(removed)
                                  );
                                }
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground hover:text-status-overdue-text"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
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
            {filteredLines.map((line) => (
              <div key={line.id} className="surface-raised space-y-2.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading font-semibold text-accent-text">
                    {formatShortEventId(line.event_code)}
                  </span>
                  <StatusPill
                    label={line.payment_status}
                    tone={line.over_budget_by_inr > 0 ? "overdue" : "neutral"}
                    showDot={false}
                  />
                </div>
                <div>
                  <h3 className="font-heading text-sm font-semibold text-foreground">
                    {line.category} · {line.line_type}
                  </h3>
                  <p className="text-muted-foreground">{line.description}</p>
                  {line.over_budget_by_inr > 0 && (
                    <p className="mt-1 font-semibold text-status-overdue-text">
                      Over budget by {formatINR(line.over_budget_by_inr)}
                    </p>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-2 border-t border-border pt-2">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Approved</dt>
                    <dd className="tabular-nums-inr font-semibold text-foreground">
                      {formatINR(line.approved_inr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Actual</dt>
                    <dd className="tabular-nums-inr font-semibold text-foreground">
                      {formatINR(line.actual_inr)}
                    </dd>
                  </div>
                </dl>
                {canApprove && line.is_po_or_invoice_line && (
                  <div className="flex items-center gap-2 border-t border-border pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        approveBudgetLine(line.id);
                        toastSuccess("Approved", line.category);
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        rejectBudgetLine(line.id);
                        toastSuccess("Rejected", line.category);
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Add Budget Line Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Add budget line</DialogTitle>
            <DialogDescription>
              Totals and variances recalculate automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddLine} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Event</label>
              <SoftSelect
                value={newEventId}
                onChange={(e) => setNewEventId(e.target.value)}
                className="h-9 text-xs"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatShortEventId(ev.event_code)} · {ev.name}
                  </option>
                ))}
              </SoftSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Type</label>
                <SoftSelect
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as BudgetLineType)}
                  className="h-9 text-xs"
                >
                  {BUDGET_LINE_TYPES.filter((t) => allowRevenueEdit || t !== "Revenue").map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Category</label>
                <SoftSelect
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as BudgetCategory)}
                  className="h-9 text-xs"
                >
                  {BUDGET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SoftSelect>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Description *
              </label>
              <input
                type="text"
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Vendor / Payee
              </label>
              <input
                type="text"
                value={newVendor}
                onChange={(e) => setNewVendor(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Estimate (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={newEstimate}
                  onChange={(e) => setNewEstimate(e.target.value)}
                  className="surface-inset-sm tabular-nums-inr h-9 w-full px-3 text-right text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Approved (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!allowFullEdit}
                  value={allowFullEdit ? newApproved : "0"}
                  onChange={(e) => setNewApproved(e.target.value)}
                  className={cn(
                    "surface-inset-sm tabular-nums-inr h-9 w-full px-3 text-right text-xs text-foreground",
                    !allowFullEdit && "opacity-60"
                  )}
                />
                {!allowFullEdit && (
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    Super Admin or Finance sets Approved Budget.
                  </p>
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                PO / Invoice Ref
              </label>
              <input
                type="text"
                value={newPoRef}
                onChange={(e) => setNewPoRef(e.target.value)}
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={newIsPo}
                onChange={(e) => setNewIsPo(e.target.checked)}
                className="h-4 w-4 accent-[#C49672]"
              />
              <span>PO / Invoice line (eligible for Finance Approve / Reject)</span>
            </label>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add line</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ClientDetailModal
        clientName={clientModalName}
        open={clientModalName !== null}
        onOpenChange={(open) => {
          if (!open) setClientModalName(null);
        }}
      />
    </div>
  );
}

export default function BudgetPage() {
  return (
    <React.Suspense fallback={<SkeletonTable rows={6} />}>
      <BudgetContent />
    </React.Suspense>
  );
}
