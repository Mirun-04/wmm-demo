"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  FolderKanban,
  LayoutTemplate,
  List,
  Plus,
} from "lucide-react";
import { EVENT_STAGES } from "@/lib/constants";
import { formatShortEventId } from "@/lib/event-code";
import { filterEvents } from "@/lib/event-filters";
import {
  formatCsvDate,
  formatCsvMoney,
} from "@/lib/csv";
import {
  exportCsv,
  exportExcel,
  exportPdf,
  type ExportColumnDef,
} from "@/lib/export";
import { ExportMenu } from "@/components/shared/export-menu";
import { canEditEvents, canViewFinancials } from "@/lib/rbac";
import {
  selectEffectiveUser,
  selectScheduleConflicts,
  selectVisibleEvents,
  useWmmStore,
} from "@/mock/store";
import { FilterBar } from "@/components/shared/filter-bar";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import {
  EmptyState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import { InfoTip } from "@/components/shared/info-tip";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";
import dynamic from "next/dynamic";
import {
  EventsGanttView,
  EventsKanbanView,
  EventsListView,
} from "@/components/events/events-views";
const EventsGroupedBarChart = dynamic(
  () => import("@/components/charts/module-charts").then((m) => m.EventsGroupedBarChart),
  { ssr: false }
);
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { EventStage, EventWithFinancials, FilterState, Priority } from "@/types";

type EventsViewMode = "list" | "kanban" | "gantt";

function EventsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loading = useInitialSkeleton(400);
  const state = useWmmStore();
  const user = selectEffectiveUser(state);
  const visibleEvents = React.useMemo(() => selectVisibleEvents(state), [state]);
  const conflicts = React.useMemo(() => selectScheduleConflicts(state), [state]);
  const filters = state.filtersByScope.events;
  const setScopeFilter = state.setScopeFilter;
  const clearScopeFilters = state.clearScopeFilters;
  const updateEvent = state.updateEvent;
  const closureRequests = state.closureRequests;
  const [showCharts, setShowCharts] = React.useState(false);

  const editable = canEditEvents(user.role);
  const displayedRowsRef = React.useRef<EventWithFinancials[]>([]);

  const initialParam = searchParams.get("view");
  const [viewMode, setViewMode] = React.useState<EventsViewMode>(
    initialParam === "kanban" || initialParam === "gantt" ? initialParam : "list"
  );

  React.useEffect(() => {
    const v = searchParams.get("view");
    if (v === "kanban" || v === "gantt" || v === "list") {
      setViewMode(v);
    }
  }, [searchParams]);

  const specialFilter = searchParams.get("filter");

  const applySpecialFilter = React.useCallback(
    (list: EventWithFinancials[]) => {
      if (specialFilter === "pending-approvals") {
        return list.filter(
          (e) =>
            e.estimate_status !== "Approved" || e.po_sow_status !== "Received"
        );
      }
      if (specialFilter === "pending-closure") {
        return list.filter(
          (e) => e.closure_status !== "Closed" && e.end_date < "2026-12-20"
        );
      }
      if (specialFilter === "rejected") {
        const latestByEvent = new Map<string, (typeof closureRequests)[number]>();
        for (const req of closureRequests) {
          const prev = latestByEvent.get(req.event_id);
          if (!prev || req.created_at_utc > prev.created_at_utc) {
            latestByEvent.set(req.event_id, req);
          }
        }
        return list.filter((e) => latestByEvent.get(e.id)?.status === "Rejected");
      }
      return list;
    },
    [specialFilter, closureRequests]
  );

  const filteredEvents = React.useMemo(
    () =>
      applySpecialFilter(
        filterEvents(visibleEvents, filters, user.id, state.budgetLines)
      ),
    [applySpecialFilter, visibleEvents, filters, user.id, state.budgetLines]
  );

  // Live preview count for the Filters drawer unsaved draft
  const getDraftCount = React.useCallback(
    (draft: FilterState) =>
      applySpecialFilter(
        filterEvents(visibleEvents, draft, user.id, state.budgetLines)
      ).length,
    [applySpecialFilter, visibleEvents, user.id, state.budgetLines]
  );

  const handleStageChange = React.useCallback(
    (eventId: string, nextStage: EventStage) => {
      const res = updateEvent(eventId, { stage: nextStage });
      if (!res.ok) {
        toastError(res.reason ?? "Blocked by rule: PO Status = Pending", {
          description: "Mark PO / SOW Status as Received before moving live.",
        });
        return;
      }
      toastSuccess("Stage updated", `Moved to ${nextStage}.`);
    },
    [updateEvent]
  );

  const handlePriorityChange = React.useCallback(
    (eventId: string, nextPriority: Priority) => {
      updateEvent(eventId, { priority: nextPriority });
      toastSuccess("Priority updated", `Set to ${nextPriority}.`);
    },
    [updateEvent]
  );

  const handleDisplayedRowsChange = React.useCallback(
    (rows: EventWithFinancials[]) => {
      displayedRowsRef.current = rows;
    },
    []
  );

  const buildEventExportPayload = () => {
    const userMap = new Map(state.users.map((u) => [u.id, u.full_name]));
    const eventColumns: ExportColumnDef<EventWithFinancials>[] = [
      { key: "event_code", label: "Event ID", type: "text", get: (ev) => formatShortEventId(ev.event_code) },
      { key: "name", label: "Event name", type: "text", get: (ev) => ev.name },
      { key: "client_name", label: "Client", type: "text", get: (ev) => ev.client_name },
      { key: "format", label: "Format", type: "text", get: (ev) => ev.format },
      { key: "stage", label: "Stage", type: "text", get: (ev) => ev.stage },
      { key: "priority", label: "Priority", type: "text", get: (ev) => ev.priority },
      { key: "health", label: "Health", type: "text", get: (ev) => ev.health },
      {
        key: "owner",
        label: "Event Owner",
        type: "text",
        get: (ev) => userMap.get(ev.owner_id) ?? "",
      },
      {
        key: "ops_producer",
        label: "Ops / Producer",
        type: "text",
        get: (ev) => userMap.get(ev.ops_producer_id) ?? "",
      },
      {
        key: "start_date",
        label: "Start date",
        type: "date",
        get: (ev) => formatCsvDate(ev.start_date),
      },
      {
        key: "end_date",
        label: "End date",
        type: "date",
        get: (ev) => formatCsvDate(ev.end_date),
      },
      {
        key: "po_sow_status",
        label: "PO / SOW Status",
        type: "text",
        get: (ev) => ev.po_sow_status,
      },
      {
        key: "budget_inr",
        label: "Budget (INR)",
        category: "financial",
        type: "inr",
        get: (ev) => formatCsvMoney(ev.financials?.budget_inr),
        getExcelValue: (ev) => ev.financials?.budget_inr ?? null,
      },
      {
        key: "actual_cost_inr",
        label: "Actual Cost (INR)",
        category: "financial",
        type: "inr",
        get: (ev) => formatCsvMoney(ev.financials?.actual_cost_inr),
        getExcelValue: (ev) => ev.financials?.actual_cost_inr ?? null,
      },
      {
        key: "revenue_inr",
        label: "Revenue (INR)",
        category: "revenue_or_margin",
        type: "inr",
        get: (ev) => formatCsvMoney(ev.financials?.revenue_inr),
        getExcelValue: (ev) => ev.financials?.revenue_inr ?? null,
      },
      {
        key: "gross_profit_inr",
        label: "Gross Profit (INR)",
        category: "financial",
        type: "inr",
        get: (ev) => formatCsvMoney(ev.financials?.gross_profit_inr),
        getExcelValue: (ev) => ev.financials?.gross_profit_inr ?? null,
      },
      {
        key: "margin_pct",
        label: "Margin %",
        category: "revenue_or_margin",
        type: "percent",
        get: (ev) =>
          ev.financials?.margin_pct !== undefined
            ? ev.financials.margin_pct.toFixed(2)
            : "",
        getExcelValue: (ev) => ev.financials?.margin_pct ?? null,
      },
    ];

    const rowsToExport =
      viewMode === "list" && displayedRowsRef.current.length === filteredEvents.length
        ? displayedRowsRef.current
        : filteredEvents;

    return { eventColumns, rowsToExport };
  };

  const handleExportCsv = () => {
    const { eventColumns, rowsToExport } = buildEventExportPayload();
    const result = exportCsv("events", eventColumns, rowsToExport, user.role);
    toastSuccess("CSV exported", `${result.rowCount} events downloaded (${result.columnCount} columns).`);
  };

  const handleExportExcel = async () => {
    const { eventColumns, rowsToExport } = buildEventExportPayload();
    const result = await exportExcel("events", "Events", eventColumns, rowsToExport, user.role);
    toastSuccess("Excel exported", `${result.rowCount} events downloaded (${result.columnCount} columns).`);
  };

  const handleExportPdf = () => {
    const { eventColumns, rowsToExport } = buildEventExportPayload();
    const result = exportPdf(
      "events",
      "WMM Events Report",
      eventColumns,
      rowsToExport,
      user.role
    );
    toastSuccess("PDF exported", `${result.rowCount} events downloaded (${result.columnCount} columns).`);
  };

  const viewSwitcher = (
    <div
      role="group"
      aria-label="Events view switcher"
      className="surface-inset-sm inline-flex h-9 items-center gap-0.5 p-0.5"
    >
      {(
        [
          { id: "list", label: "List", icon: List },
          { id: "kanban", label: "Kanban", icon: FolderKanban },
          { id: "gantt", label: "Gantt", icon: CalendarClock },
        ] as const
      ).map((item) => {
        const Icon = item.icon;
        const active = viewMode === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => setViewMode(item.id)}
            className={cn(
              "soft-press inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium",
              active
                ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Events" }]} />
          <div className="flex flex-wrap items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Events
            </h1>
            <InfoTip id="stage" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {filteredEvents.length} of {visibleEvents.length} events · 15 Dec 2026 to 30 Apr 2027
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href="/events/conflicts" className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-status-attention-text" aria-hidden="true" />
              <span>Conflicts ({conflicts.length})</span>
            </Link>
          </Button>
          {editable && (
            <Button asChild variant="secondary" size="sm">
              <Link href="/events/new-from-template" className="inline-flex items-center gap-1.5">
                <LayoutTemplate className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">From template</span>
              </Link>
            </Button>
          )}
          {canViewFinancials(user.role) && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCharts((v) => !v)}
            >
              {showCharts ? "Hide chart" : "Charts"}
            </Button>
          )}
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
          />
          {editable && (
            <Button asChild size="sm">
              <Link href="/events/new" className="inline-flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New event</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Active Delivery-control / Pipeline filter chip */}
      {(specialFilter === "pending-approvals" ||
        specialFilter === "pending-closure" ||
        specialFilter === "rejected") && (
        <div className="flex items-center gap-2 text-xs">
          <span className="soft-chip inline-flex items-center gap-2 border border-accent bg-card px-3 py-1 font-medium text-foreground">
            <span>
              Filter:{" "}
              {specialFilter === "pending-approvals"
                ? "Pending approvals"
                : specialFilter === "rejected"
                ? "Rejected"
                : "Pending closure"}
            </span>
            <button
              type="button"
              onClick={() => router.push("/events")}
              className="text-accent-text hover:underline"
            >
              Clear
            </button>
          </span>
        </div>
      )}

      {/* Shared 3-tier FilterBar connected to all views */}
      <FilterBar
        scope="events"
        stageOrStatusOptions={EVENT_STAGES}
        stageOrStatusLabel="Stage"
        resultCount={filteredEvents.length}
        getDraftCount={getDraftCount}
        viewSwitcher={viewSwitcher}
        searchPlaceholder="Search event code, client, name, or city..."
      />

      {showCharts && canViewFinancials(user.role) && (
        <EventsGroupedBarChart
          events={filteredEvents}
          role={user.role}
          onSelectEventCode={(code) =>
            setScopeFilter("events", { search: code })
          }
        />
      )}

      {/* Dominant working view */}
      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          title="No matching events"
          description="No events match your current search and filter criteria."
          actionLabel="Clear filters"
          onAction={() => clearScopeFilters("events")}
        />
      ) : viewMode === "list" ? (
        <EventsListView
          events={filteredEvents}
          users={state.users}
          role={user.role}
          onStageChange={handleStageChange}
          onPriorityChange={handlePriorityChange}
          onDisplayedRowsChange={handleDisplayedRowsChange}
        />
      ) : viewMode === "kanban" ? (
        <EventsKanbanView
          events={filteredEvents}
          role={user.role}
          onStageChange={handleStageChange}
        />
      ) : (
        <EventsGanttView
          events={filteredEvents}
          users={state.users}
          role={user.role}
        />
      )}
    </div>
  );
}

export default function EventsPage() {
  return (
    <React.Suspense fallback={<SkeletonTable rows={6} />}>
      <EventsContent />
    </React.Suspense>
  );
}
