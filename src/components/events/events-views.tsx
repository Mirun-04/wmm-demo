"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatShortEventId } from "@/lib/event-code";
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  createSortedRowModel,
  flexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, GripVertical } from "lucide-react";
import { EVENT_STAGES, PRIORITIES } from "@/lib/constants";
import { formatShortDate } from "@/lib/event-filters";
import { formatINR, formatPct } from "@/mock/financials";
import { canEditEvents, canViewFinancials } from "@/lib/rbac";
import type {
  EventStage,
  EventWithFinancials,
  Priority,
  RoleName,
  UserProfile,
} from "@/types";
import {
  StatusPill,
  getHealthTone,
  getPriorityTone,
} from "@/components/shared/status-pill";
import { InfoTip } from "@/components/shared/info-tip";
import { ClientDetailModal } from "@/components/shared/client-detail-modal";
import {
  GanttChart,
  type GanttColorKey,
  type GanttRow,
} from "@/components/shared/gantt-chart";
import { cn } from "@/lib/utils";

/* ── 1. LIST VIEW (desktop table + mobile cards) ─────────────────────────── */

const EVENTS_TABLE_FEATURES = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

export function EventsListView({
  events,
  users,
  role,
  onStageChange,
  onPriorityChange,
  onDisplayedRowsChange,
}: {
  events: EventWithFinancials[];
  users: UserProfile[];
  role: RoleName;
  onStageChange: (eventId: string, nextStage: EventStage) => void;
  onPriorityChange: (eventId: string, nextPriority: Priority) => void;
  onDisplayedRowsChange?: (rows: EventWithFinancials[]) => void;
}) {
  const router = useRouter();
  const showFinancials = canViewFinancials(role);
  const editable = canEditEvents(role);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [clientModalName, setClientModalName] = React.useState<string | null>(null);

  const userMap = React.useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );

  const columns = React.useMemo<
    ColumnDef<typeof EVENTS_TABLE_FEATURES, EventWithFinancials, unknown>[]
  >(() => {
    const base: ColumnDef<typeof EVENTS_TABLE_FEATURES, EventWithFinancials, unknown>[] = [
      {
        accessorKey: "event_code",
        header: "Event ID",
        cell: ({ row }) => (
          <Link
            href={`/events/detail?id=${row.original.id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-heading text-xs font-semibold text-accent-text hover:underline"
          >
            {formatShortEventId(row.original.event_code)}
          </Link>
        ),
      },
      {
        accessorKey: "name",
        header: "Event",
        cell: ({ row }) => (
          <div className="min-w-[180px] max-w-[260px]">
            <p className="truncate font-medium text-foreground">
              {row.original.name}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {row.original.format}
              {row.original.city ? ` · ${row.original.city}` : ""}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "client_name",
        header: "Client",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setClientModalName(row.original.client_name);
            }}
            className="whitespace-nowrap text-left text-xs font-medium text-foreground hover:text-accent-text hover:underline"
          >
            {row.original.client_name}
          </button>
        ),
      },
      {
        accessorKey: "stage",
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Stage</span>
            <InfoTip id="stage" />
          </span>
        ),
        cell: ({ row }) =>
          editable ? (
            <select
              aria-label={`Stage for ${row.original.event_code}`}
              value={row.original.stage}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                onStageChange(row.original.id, e.target.value as EventStage)
              }
              className="surface-inset-sm h-8 min-w-[144px] px-2 text-xs text-foreground"
            >
              {EVENT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          ) : (
            <span className="whitespace-nowrap text-xs text-foreground">
              {row.original.stage}
            </span>
          ),
      },
      {
        accessorKey: "priority",
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Priority</span>
            <InfoTip id="priority" />
          </span>
        ),
        cell: ({ row }) =>
          editable ? (
            <select
              aria-label={`Priority for ${row.original.event_code}`}
              value={row.original.priority}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                onPriorityChange(row.original.id, e.target.value as Priority)
              }
              className="surface-inset-sm h-8 min-w-[96px] px-2 text-xs text-foreground"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <StatusPill
              label={row.original.priority}
              tone={getPriorityTone(row.original.priority)}
              showDot={false}
            />
          ),
      },
      {
        accessorKey: "health",
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Health</span>
            <InfoTip id="health" />
          </span>
        ),
        cell: ({ row }) => (
          <StatusPill
            label={row.original.health}
            tone={getHealthTone(row.original.health)}
          />
        ),
      },
      {
        accessorKey: "start_date",
        header: "Event Date",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {formatShortDate(row.original.start_date)}
          </span>
        ),
      },
    ];

    if (showFinancials) {
      base.push(
        {
          id: "gross_profit_inr",
          accessorFn: (row) => row.financials?.gross_profit_inr ?? 0,
          header: () => (
            <span className="inline-flex items-center justify-end gap-0.5">
              <span>Gross Profit</span>
              <InfoTip id="gross-profit" align="right" />
            </span>
          ),
          cell: ({ row }) => (
            <span className="tabular-nums-inr block whitespace-nowrap text-right text-xs font-semibold text-foreground">
              {formatINR(row.original.financials?.gross_profit_inr)}
            </span>
          ),
        },
        {
          id: "margin_pct",
          accessorFn: (row) => row.financials?.margin_pct ?? 0,
          header: () => (
            <span className="inline-flex items-center justify-end gap-0.5">
              <span>Margin %</span>
              <InfoTip id="margin-pct" align="right" />
            </span>
          ),
          cell: ({ row }) => (
            <span className="tabular-nums-inr block whitespace-nowrap text-right text-xs text-muted-foreground">
              {formatPct(row.original.financials?.margin_pct)}
            </span>
          ),
        }
      );
    }

    return base;
  }, [editable, showFinancials, onStageChange, onPriorityChange]);

  const table = useTable({
    features: EVENTS_TABLE_FEATURES,
    data: events,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const orderedRows = table.getRowModel().rows;
  React.useEffect(() => {
    if (onDisplayedRowsChange) {
      onDisplayedRowsChange(orderedRows.map((r) => r.original));
    }
  }, [orderedRows, onDisplayedRowsChange]);

  return (
    <>
      {/* Desktop flat table with sticky first column */}
      <div className="surface-raised hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-border bg-background/50">
                  {hg.headers.map((header, idx) => {
                    const isSticky = idx === 0;
                    const sorted = header.column.getIsSorted();
                    const isNumCol =
                      header.id === "gross_profit_inr" ||
                      header.id === "margin_pct";
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        className={cn(
                          "whitespace-nowrap px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
                          isSticky &&
                            "sticky left-0 z-20 border-r border-border bg-card",
                          isNumCol && "text-right"
                        )}
                      >
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex items-center gap-1 hover:text-foreground",
                            isNumCol && "ml-auto"
                          )}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                          {sorted === "asc" ? (
                            <ArrowUp className="h-3 w-3 text-accent-text" aria-hidden="true" />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="h-3 w-3 text-accent-text" aria-hidden="true" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => router.push(`/events/detail?id=${row.original.id}`)}
                  className="cursor-pointer transition-colors hover:bg-background/60"
                >
                  {row.getAllCells().map((cell, idx) => {
                    const isSticky = idx === 0;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          "px-3.5 py-3 align-middle",
                          isSticky &&
                            "sticky left-0 z-10 border-r border-border bg-card"
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile cards (<768px) — exact PATCH layout */}
      <div className="space-y-3 md:hidden">
        {events.map((ev) => {
          const owner = userMap.get(ev.owner_id);
          return (
            <Link
              key={ev.id}
              href={`/events/detail?id=${ev.id}`}
              className="surface-raised block space-y-2.5 p-4"
            >
              {/* Top row: event code + priority badge */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-xs font-semibold text-accent-text">
                  {formatShortEventId(ev.event_code)}
                </span>
                <StatusPill
                  label={ev.priority}
                  tone={getPriorityTone(ev.priority)}
                  showDot={false}
                />
              </div>

              {/* Middle: title + client */}
              <div className="min-w-0">
                <h3 className="truncate font-heading text-base font-semibold text-foreground">
                  {ev.name}
                </h3>
                <p className="truncate text-xs text-muted-foreground">
                  {ev.client_name} · {ev.format}
                </p>
              </div>

              {/* Bottom: owner avatar + due date + stage pill */}
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    title={owner?.full_name ?? "Owner"}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent bg-accent font-heading text-[10px] font-bold text-accent-foreground"
                  >
                    {owner?.initials ?? "WM"}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {formatShortDate(ev.start_date)}
                  </span>
                </div>
                <StatusPill
                  label={ev.stage}
                  tone={getHealthTone(ev.health)}
                  showDot={false}
                />
              </div>
            </Link>
          );
        })}
      </div>

      <ClientDetailModal
        clientName={clientModalName}
        open={clientModalName !== null}
        onOpenChange={(open) => {
          if (!open) setClientModalName(null);
        }}
      />
    </>
  );
}

/* ── 2. KANBAN VIEW (drag-and-drop by stage + PO gate) ───────────────────── */

function KanbanCard({
  event,
  editable,
  onStageChange,
}: {
  event: EventWithFinancials;
  editable: boolean;
  onStageChange: (eventId: string, nextStage: EventStage) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: event.id,
      disabled: !editable,
    });

  const style: React.CSSProperties | undefined = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-control border border-border bg-card p-3",
        isDragging && "opacity-90 shadow-[var(--shadow-raised)]"
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="font-heading text-[11px] font-semibold text-accent-text">
          {formatShortEventId(event.event_code)}
        </span>
        {editable && (
          <button
            type="button"
            aria-label={`Drag ${event.event_code}`}
            className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
            {...listeners}
            {...attributes}
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <Link
        href={`/events/detail?id=${event.id}`}
        className="mt-1 block font-heading text-sm font-semibold leading-snug text-foreground hover:text-accent-text"
      >
        {event.name}
      </Link>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {event.client_name} · {event.format}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
        <StatusPill
          label={event.priority}
          tone={getPriorityTone(event.priority)}
          showDot={false}
        />
        <StatusPill
          label={event.health}
          tone={getHealthTone(event.health)}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
        <span>{formatShortDate(event.start_date)}</span>
        <span>PO: {event.po_sow_status}</span>
      </div>

      {editable && (
        <select
          aria-label={`Move ${event.event_code} to stage`}
          value={event.stage}
          onChange={(e) => onStageChange(event.id, e.target.value as EventStage)}
          className="surface-inset-sm mt-2 h-7 w-full px-2 text-[11px] text-foreground md:hidden"
        >
          {EVENT_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function KanbanColumn({
  stage,
  events,
  editable,
  onStageChange,
}: {
  stage: EventStage;
  events: EventWithFinancials[];
  editable: boolean;
  onStageChange: (eventId: string, nextStage: EventStage) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[264px] shrink-0 flex-col rounded-panel border border-border bg-background/60 p-2.5",
        isOver && "border-accent bg-background"
      )}
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-border px-1 pb-2">
        <h3 className="font-heading text-xs font-semibold text-foreground">
          {stage}
        </h3>
        <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          {events.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        {events.length === 0 ? (
          <div className="rounded-control border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground">
            Drop event here
          </div>
        ) : (
          events.map((ev) => (
            <KanbanCard
              key={ev.id}
              event={ev}
              editable={editable}
              onStageChange={onStageChange}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function EventsKanbanView({
  events,
  role,
  onStageChange,
}: {
  events: EventWithFinancials[];
  role: RoleName;
  onStageChange: (eventId: string, nextStage: EventStage) => void;
}) {
  const editable = canEditEvents(role);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleDragEnd = (evt: DragEndEvent) => {
    const { active, over } = evt;
    if (!over) return;
    const eventId = String(active.id);
    const targetStage = String(over.id) as EventStage;
    const current = events.find((e) => e.id === eventId);
    if (!current || current.stage === targetStage) return;
    onStageChange(eventId, targetStage);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragEnd={handleDragEnd}
    >
      <div className="overflow-x-auto pb-3">
        <div className="flex min-w-max gap-3">
          {EVENT_STAGES.map((stage) => (
            <KanbanColumn
              key={stage}
              stage={stage}
              events={events.filter((e) => e.stage === stage)}
              editable={editable}
              onStageChange={onStageChange}
            />
          ))}
        </div>
      </div>
    </DndContext>
  );
}

/* ── 3. GANTT VIEW (shared reusable GanttChart component) ────────────────── */

function getEventDurationDays(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.floor((e - s) / (1000 * 60 * 60 * 24)) + 1;
}

function getEventGanttColorKey(ev: EventWithFinancials): GanttColorKey {
  if (ev.stage === "Completed" || ev.stage === "Cancelled") return "muted";
  if (ev.health === "Overdue") return "overdue";
  if (ev.health === "Due soon") return "due-soon";
  return "on-track";
}

export function EventsGanttView({
  events,
  users,
  role,
}: {
  events: EventWithFinancials[];
  users: UserProfile[];
  role: RoleName;
}) {
  const router = useRouter();
  const showFinancials = canViewFinancials(role);

  const ganttRows = React.useMemo<GanttRow[]>(() => {
    const userMap = new Map(users.map((u) => [u.id, u]));
    return events.map((ev) => {
      const ownerName = userMap.get(ev.owner_id)?.full_name ?? "Unassigned";
      const days = getEventDurationDays(ev.start_date, ev.end_date);
      const fields = [
        {
          label: "Dates",
          value:
            days > 0
              ? `${formatShortDate(ev.start_date)} – ${formatShortDate(ev.end_date)} (${days} ${days === 1 ? "day" : "days"})`
              : "No dates set",
        },
        { label: "Stage", value: ev.stage },
        { label: "Health", value: ev.health },
        { label: "Owner", value: ownerName },
      ];
      if (showFinancials && ev.financials) {
        fields.push({
          label: "Gross Profit",
          value: formatINR(ev.financials.gross_profit_inr),
          emphasis: true,
        } as { label: string; value: string; emphasis?: boolean });
      }
      return {
        id: ev.id,
        title: ev.name,
        subtitle: `${formatShortEventId(ev.event_code)} · ${ev.stage} · ${ownerName}`,
        start: ev.start_date,
        end: ev.end_date,
        colorKey: getEventGanttColorKey(ev),
        barLabel: `${formatShortEventId(ev.event_code)} · ${ev.name}`,
        tooltip: {
          code: formatShortEventId(ev.event_code),
          title: ev.name,
          subtitle: ev.client_name,
          fields,
        },
      };
    });
  }, [events, users, showFinancials]);

  const handleBarClick = React.useCallback(
    (row: GanttRow) => {
      router.push(`/events/detail?id=${row.id}`);
    },
    [router]
  );

  return (
    <GanttChart
      rows={ganttRows}
      onBarClick={handleBarClick}
      todayIso="2026-12-20"
      leftColumnTitle="Event"
    />
  );
}
