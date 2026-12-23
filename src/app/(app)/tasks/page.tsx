"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  FolderKanban,
  GripVertical,
  List,
  Plus,
} from "lucide-react";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { formatShortEventId } from "@/lib/event-code";
import { formatShortDate } from "@/lib/event-filters";
import {
  DEFAULT_TASK_WINDOW_DAYS,
  TASK_TODAY_ISO,
  isTaskOverdue,
} from "@/lib/task-utils";
import { formatCsvDate } from "@/lib/csv";
import {
  exportCsv,
  exportDocx,
  exportExcel,
  exportPdf,
  type ExportColumnDef,
} from "@/lib/export";
import { canEditTasks } from "@/lib/rbac";
import {
  formatTaskCode,
  selectEffectiveRole,
  useWmmStore,
} from "@/mock/store";
import type {
  FilterState,
  Priority,
  TaskRecord,
  TaskStatus,
} from "@/types";
import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { CharCounter } from "@/components/shared/char-counter";
import { ClientDetailModal } from "@/components/shared/client-detail-modal";
import { FilterBar } from "@/components/shared/filter-bar";
import { ExportMenu } from "@/components/shared/export-menu";
import { InfoTip } from "@/components/shared/info-tip";
import {
  EmptyState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";
import {
  StatusPill,
  getPriorityTone,
  getTaskStatusTone,
} from "@/components/shared/status-pill";
import {
  GanttChart,
  type GanttColorKey,
  type GanttRow,
} from "@/components/shared/gantt-chart";
import { SoftSelect } from "@/components/shared/soft-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";
import { toastError, toastSuccess } from "@/components/shared/toast-helpers";
const TasksOwnerStackedChart = dynamic(
  () => import("@/components/charts/module-charts").then((m) => m.TasksOwnerStackedChart),
  { ssr: false }
);
import { TaskDetailDrawer } from "@/components/tasks/tasks-drawer";
import { cn } from "@/lib/utils";

const TODAY_ISO = TASK_TODAY_ISO;
const PLUS_30_ISO = "2027-01-19";

const TASKS_TABLE_FEATURES = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

function filterTasksList(
  tasks: TaskRecord[],
  filters: FilterState,
  currentUserId: string,
  eventClientById: Map<string, string>,
  eventFormatById: Map<string, string>
): TaskRecord[] {
  const q = filters.search.trim().toLowerCase();
  return tasks.filter((t) => {
    if (q) {
      const hay = `${t.event_code} ${t.title} ${t.workstream} ${t.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.quickPill === "My Items" && t.owner_id !== currentUserId) return false;
    if (
      filters.quickPill === "Next 30 Days" &&
      (!t.due_date || t.due_date < TODAY_ISO || t.due_date > PLUS_30_ISO)
    ) {
      return false;
    }
    if (filters.quickPill === "Overdue" && !isTaskOverdue(t, TODAY_ISO)) {
      return false;
    }
    if (filters.quickPill === "Blocked" && t.status !== "Blocked") return false;
    if (filters.formats.length) {
      const fmt = eventFormatById.get(t.event_id) ?? "";
      if (!filters.formats.includes(fmt as (typeof filters.formats)[number])) return false;
    }
    if (filters.stagesOrStatuses.length && !filters.stagesOrStatuses.includes(t.status)) {
      return false;
    }
    if (filters.priorities.length && !filters.priorities.includes(t.priority)) {
      return false;
    }
    if (filters.owners.length && !filters.owners.includes(t.owner_id)) return false;
    if (filters.clients.length) {
      const client = eventClientById.get(t.event_id) ?? "";
      if (!filters.clients.includes(client)) return false;
    }
    if (filters.dateFrom && (!t.due_date || t.due_date < filters.dateFrom)) return false;
    if (filters.dateTo && t.start_date > filters.dateTo) return false;
    return true;
  });
}

function getTaskGanttColor(t: TaskRecord): GanttColorKey {
  if (t.status === "Done") return "muted";
  if (t.status === "Blocked" || isTaskOverdue(t, TODAY_ISO)) return "overdue";
  if (t.status === "Review" || (Boolean(t.due_date) && t.due_date <= "2026-12-27")) return "due-soon";
  return "on-track";
}

function TaskKanbanCard({
  task,
  ownerInitials,
  editable,
  onOpen,
}: {
  task: TaskRecord;
  ownerInitials: string;
  editable: boolean;
  onOpen: (task: TaskRecord) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled: !editable,
  });
  const style: React.CSSProperties | undefined = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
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
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="rounded-sm border border-border bg-background px-1 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
            #{formatTaskCode(task)}
          </span>
          <span className="font-heading text-[11px] font-semibold text-accent-text">
            {formatShortEventId(task.event_code)}
          </span>
        </div>
        {editable && (
          <button
            type="button"
            aria-label={`Drag ${task.title}`}
            className="cursor-grab text-muted-foreground hover:text-foreground active:cursor-grabbing"
            {...listeners}
            {...attributes}
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => onOpen(task)}
        className="mt-1 block text-left font-heading text-sm font-semibold leading-snug text-foreground hover:text-accent-text"
      >
        {task.title}
      </button>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{task.workstream}</p>

      {task.blocker_note && task.status === "Blocked" && (
        <p className="mt-2 rounded-sm border border-status-overdue bg-background px-2 py-1 text-[11px] text-status-overdue-text">
          {task.blocker_note}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-border pt-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-accent bg-accent font-heading text-[10px] font-bold text-accent-foreground">
          {ownerInitials}
        </span>
        <StatusPill label={task.priority} tone={getPriorityTone(task.priority)} showDot={false} />
        {isTaskOverdue(task) && <StatusPill label="Overdue" tone="overdue" />}
        <span className="text-[11px] text-muted-foreground">
          {formatShortDate(task.due_date)}
        </span>
      </div>
    </div>
  );
}

function TaskKanbanColumn({
  status,
  tasks,
  userMap,
  editable,
  onOpen,
}: {
  status: TaskStatus;
  tasks: TaskRecord[];
  userMap: Map<string, { full_name: string; initials: string }>;
  editable: boolean;
  onOpen: (task: TaskRecord) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex w-[264px] shrink-0 flex-col rounded-panel border border-border bg-background/60 p-2.5",
        isOver && "border-accent bg-background"
      )}
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-border px-1 pb-2">
        <h3 className="font-heading text-xs font-semibold text-foreground">{status}</h3>
        <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
          {tasks.length}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2">
        {tasks.length === 0 ? (
          <div className="rounded-control border border-dashed border-border px-3 py-6 text-center text-[11px] text-muted-foreground">
            Drop task here
          </div>
        ) : (
          tasks.map((t) => (
            <TaskKanbanCard
              key={t.id}
              task={t}
              ownerInitials={userMap.get(t.owner_id)?.initials ?? "WM"}
              editable={editable}
              onOpen={onOpen}
            />
          ))
        )}
      </div>
    </div>
  );
}

function TasksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loading = useInitialSkeleton(400);

  // Raw Zustand slice selectors (never return new arrays/objects)
  const role = useWmmStore(selectEffectiveRole);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const users = useWmmStore((s) => s.users);
  const events = useWmmStore((s) => s.events);
  const vendors = useWmmStore((s) => s.vendors);
  const tasks = useWmmStore((s) => s.tasks);
  const workstreams = useWmmStore((s) => s.workstreams);
  const addWorkstream = useWmmStore((s) => s.addWorkstream);
  const filters = useWmmStore((s) => s.filtersByScope.tasks);
  const setScopeFilter = useWmmStore((s) => s.setScopeFilter);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);
  const createTask = useWmmStore((s) => s.createTask);
  const updateTask = useWmmStore((s) => s.updateTask);
  const addTaskComment = useWmmStore((s) => s.addTaskComment);
  const [showCharts, setShowCharts] = React.useState(false);

  const editable = canEditTasks(role);
  const activeUserId = currentUserId ?? users[0]?.id ?? "";

  const initialView = searchParams.get("view");
  const [viewMode, setViewMode] = React.useState<"list" | "kanban" | "gantt">(
    initialView === "kanban" || initialView === "gantt" ? initialView : "list"
  );
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);
  const [blockerPrompt, setBlockerPrompt] = React.useState<{
    taskId: string;
    note: string;
  } | null>(null);
  const [newTaskOpen, setNewTaskOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState("");
  const [newEventId, setNewEventId] = React.useState("");
  const [newWorkstream, setNewWorkstream] = React.useState<string>("Production / Fabrication");
  const [addingWs, setAddingWs] = React.useState(false);
  const [newWsName, setNewWsName] = React.useState("");
  const [newVendorId, setNewVendorId] = React.useState("");
  const [newPriority, setNewPriority] = React.useState<Priority>("High");
  const [newOwnerId, setNewOwnerId] = React.useState("usr-divya");
  const [newApproverId, setNewApproverId] = React.useState("usr-sanjay");
  const [newStartDate, setNewStartDate] = React.useState(TODAY_ISO);
  const [clientModalName, setClientModalName] = React.useState<string | null>(null);

  const displayedRowsRef = React.useRef<TaskRecord[]>([]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  React.useEffect(() => {
    const v = searchParams.get("view");
    if (v === "kanban" || v === "gantt" || v === "list") setViewMode(v);
    const scope = searchParams.get("scope");
    if (scope === "mine") {
      setScopeFilter("tasks", { quickPill: "My Items" });
    }
    if (searchParams.get("filter") === "overdue-blocked") {
      clearScopeFilters("tasks");
    }
  }, [searchParams, setScopeFilter, clearScopeFilters]);

  const userMap = React.useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );
  const vendorMap = React.useMemo(
    () => new Map(vendors.map((v) => [v.id, v])),
    [vendors]
  );
  const allWorkstreams = workstreams;
  const eventMap = React.useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events]
  );
  const eventClientById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.client_name])),
    [events]
  );
  const eventFormatById = React.useMemo(
    () => new Map(events.map((e) => [e.id, e.format])),
    [events]
  );

  const visibleTasks = React.useMemo(() => {
    if (role !== "Approver") return tasks;
    const assignedEventIds = new Set(
      events
        .filter((e) => e.assigned_approver_ids.includes(activeUserId))
        .map((e) => e.id)
    );
    return tasks.filter(
      (t) => t.owner_id === activeUserId || assignedEventIds.has(t.event_id)
    );
  }, [role, tasks, events, activeUserId]);

  const specialFilter = searchParams.get("filter");

  const filteredTasks = React.useMemo(() => {
    const base = filterTasksList(
      visibleTasks,
      filters,
      activeUserId,
      eventClientById,
      eventFormatById
    );
    if (specialFilter === "overdue-blocked") {
      return base.filter(
        (t) => t.status === "Blocked" || isTaskOverdue(t, TODAY_ISO)
      );
    }
    return base;
  }, [
    visibleTasks,
    filters,
    activeUserId,
    eventClientById,
    eventFormatById,
    specialFilter,
  ]);

  const getDraftCount = React.useCallback(
    (draft: FilterState) => {
      const base = filterTasksList(
        visibleTasks,
        draft,
        activeUserId,
        eventClientById,
        eventFormatById
      );
      if (specialFilter === "overdue-blocked") {
        return base.filter(
          (t) => t.status === "Blocked" || isTaskOverdue(t, TODAY_ISO)
        ).length;
      }
      return base.length;
    },
    [visibleTasks, activeUserId, eventClientById, eventFormatById, specialFilter]
  );

  const requestStatusChange = React.useCallback(
    (taskId: string, nextStatus: TaskStatus) => {
      const current = tasks.find((t) => t.id === taskId);
      if (!current || current.status === nextStatus) return;
      if (nextStatus === "Blocked" && !current.blocker_note.trim()) {
        setBlockerPrompt({ taskId, note: "" });
        return;
      }
      const res = updateTask(taskId, { status: nextStatus });
      if (!res.ok) {
        toastError(res.reason ?? "Could not update task");
        return;
      }
      toastSuccess("Task updated", `Moved to ${nextStatus}.`);
    },
    [tasks, updateTask]
  );

  const columns = React.useMemo<
    ColumnDef<typeof TASKS_TABLE_FEATURES, TaskRecord, unknown>[]
  >(
    () => [
      {
        id: "task_code",
        accessorFn: (r) => formatTaskCode(r),
        header: "Task ID",
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs font-semibold text-muted-foreground">
            #{formatTaskCode(row.original)}
          </span>
        ),
      },
      {
        accessorKey: "title",
        header: "Task / Client",
        cell: ({ row }) => {
          const clientName = eventMap.get(row.original.event_id)?.client_name ?? "";
          return (
            <div className="min-w-[200px] max-w-[280px]">
              <p className="truncate font-medium text-foreground">{row.original.title}</p>
              {clientName && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setClientModalName(clientName);
                  }}
                  className="block max-w-full truncate text-left text-[11px] text-muted-foreground hover:text-accent-text hover:underline"
                >
                  {clientName}
                </button>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "workstream",
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Workstream</span>
            <InfoTip id="workstream" />
          </span>
        ),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {row.original.workstream}
          </span>
        ),
      },
      {
        id: "vendor",
        accessorFn: (r) => (r.vendor_id ? vendorMap.get(r.vendor_id)?.name ?? "" : ""),
        header: "Vendor",
        cell: ({ row }) => {
          const vendor = row.original.vendor_id
            ? vendorMap.get(row.original.vendor_id)
            : null;
          if (!vendor) return <span className="text-xs text-muted-foreground">—</span>;
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                router.push(`/vendors/detail?id=${vendor.id}`);
              }}
              className="whitespace-nowrap text-left text-xs font-medium text-foreground hover:text-accent-text hover:underline"
            >
              {vendor.name}
            </button>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const overdue = isTaskOverdue(row.original, TODAY_ISO);
          return (
            <div className="space-y-1">
              {editable ? (
                <SoftSelect
                  aria-label={`Status for ${row.original.title}`}
                  value={row.original.status}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    requestStatusChange(row.original.id, e.target.value as TaskStatus)
                  }
                  className="h-8 min-w-[126px] text-xs"
                >
                  {TASK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </SoftSelect>
              ) : (
                <StatusPill
                  label={row.original.status}
                  tone={getTaskStatusTone(row.original.status)}
                />
              )}
              {overdue && <StatusPill label="Overdue" tone="overdue" />}
            </div>
          );
        },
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
            <SoftSelect
              aria-label={`Priority for ${row.original.title}`}
              value={row.original.priority}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                updateTask(row.original.id, { priority: e.target.value as Priority });
                toastSuccess("Priority updated", e.target.value);
              }}
              className="h-8 min-w-[96px] text-xs"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </SoftSelect>
          ) : (
            <StatusPill
              label={row.original.priority}
              tone={getPriorityTone(row.original.priority)}
              showDot={false}
            />
          ),
      },
      {
        id: "owner",
        accessorFn: (r) => userMap.get(r.owner_id)?.full_name ?? "",
        header: "Owner",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-foreground">
            {userMap.get(row.original.owner_id)?.full_name ?? "—"}
          </span>
        ),
      },
      {
        id: "approver",
        accessorFn: (r) => userMap.get(r.approver_id)?.full_name ?? "",
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Approver</span>
            <InfoTip id="support-approver" />
          </span>
        ),
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {userMap.get(row.original.approver_id)?.full_name ?? "—"}
          </span>
        ),
      },
      {
        accessorKey: "start_date",
        header: "Start",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {formatShortDate(row.original.start_date)}
          </span>
        ),
      },
      {
        accessorKey: "due_date",
        header: "Due",
        cell: ({ row }) => (
          <span className="block whitespace-nowrap text-xs text-foreground">
            {row.original.due_date ? formatShortDate(row.original.due_date) : "—"}
          </span>
        ),
      },
      {
        id: "completion_date",
        accessorFn: (r) => r.completion_date ?? "",
        header: "Completed",
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {row.original.completion_date
              ? formatShortDate(row.original.completion_date)
              : "—"}
          </span>
        ),
      },
      {
        id: "blocker",
        accessorFn: (r) => r.blocker_note || (r.dependency_task_id ? "Dependent" : ""),
        header: () => (
          <span className="inline-flex items-center gap-0.5">
            <span>Dependency / Blocker</span>
            <InfoTip id="dependency" align="right" />
          </span>
        ),
        cell: ({ row }) => {
          const dep = row.original.dependency_task_id
            ? tasks.find((x) => x.id === row.original.dependency_task_id)
            : null;
          if (row.original.blocker_note) {
            return (
              <span className="block max-w-[200px] truncate text-xs text-status-overdue-text">
                {row.original.blocker_note}
              </span>
            );
          }
          if (dep) {
            return (
              <span className="block max-w-[200px] truncate text-xs text-muted-foreground">
                After: {dep.title}
              </span>
            );
          }
          return <span className="text-xs text-muted-foreground">—</span>;
        },
      },
    ],
    [editable, eventMap, userMap, vendorMap, router, tasks, requestStatusChange, updateTask]
  );

  const table = useTable({
    features: TASKS_TABLE_FEATURES,
    data: filteredTasks,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const orderedRows = table.getRowModel().rows;
  React.useEffect(() => {
    displayedRowsRef.current = orderedRows.map((r) => r.original);
  }, [orderedRows]);

  const ganttRows = React.useMemo<GanttRow[]>(
    () =>
      filteredTasks.map((t) => {
        const ownerName = userMap.get(t.owner_id)?.full_name ?? "Unassigned";
        return {
          id: t.id,
          title: t.title,
          subtitle: `${formatShortEventId(t.event_code)} · ${t.status} · ${ownerName}`,
          start: t.start_date,
          end: t.due_date || t.start_date,
          colorKey: getTaskGanttColor(t),
          barLabel: `${formatShortEventId(t.event_code)} · ${t.title}`,
          dependencies: t.dependency_task_id ? [t.dependency_task_id] : undefined,
          tooltip: {
            code: formatShortEventId(t.event_code),
            title: t.title,
            subtitle: t.workstream,
            fields: [
              { label: "Status", value: t.status },
              { label: "Priority", value: t.priority },
              { label: "Owner", value: ownerName },
              {
                label: "Dates",
                value: t.due_date
                  ? `${formatShortDate(t.start_date)} – ${formatShortDate(t.due_date)}`
                  : `${formatShortDate(t.start_date)} (${DEFAULT_TASK_WINDOW_DAYS}d default window)`,
              },
            ],
          },
        };
      }),
    [filteredTasks, userMap]
  );

  const selectedTask = selectedTaskId
    ? tasks.find((t) => t.id === selectedTaskId) ?? null
    : null;

  const buildExportPayload = () => {
    const taskColumns: ExportColumnDef<TaskRecord>[] = [
      { key: "task_code", label: "Task ID", type: "text", get: (t) => formatTaskCode(t) },
      { key: "title", label: "Task", type: "text", get: (t) => t.title },
      { key: "workstream", label: "Workstream", type: "text", get: (t) => t.workstream },
      {
        key: "vendor",
        label: "Vendor",
        type: "text",
        get: (t) => (t.vendor_id ? vendorMap.get(t.vendor_id)?.name ?? "" : ""),
      },
      { key: "status", label: "Status", type: "text", get: (t) => t.status },
      { key: "priority", label: "Priority", type: "text", get: (t) => t.priority },
      {
        key: "owner",
        label: "Owner",
        type: "text",
        get: (t) => userMap.get(t.owner_id)?.full_name ?? "",
      },
      {
        key: "approver",
        label: "Approver",
        type: "text",
        get: (t) => userMap.get(t.approver_id)?.full_name ?? "",
      },
      {
        key: "start_date",
        label: "Start date",
        type: "date",
        get: (t) => formatCsvDate(t.start_date),
      },
      {
        key: "due_date",
        label: "Due date",
        type: "date",
        get: (t) => formatCsvDate(t.due_date),
      },
      {
        key: "completion_date",
        label: "Completion date",
        type: "date",
        get: (t) => formatCsvDate(t.completion_date ?? ""),
      },
      {
        key: "blocker_note",
        label: "Blocker note",
        type: "text",
        get: (t) => t.blocker_note,
      },
    ];
    const rows =
      viewMode === "list" && displayedRowsRef.current.length === filteredTasks.length
        ? displayedRowsRef.current
        : filteredTasks;
    return { taskColumns, rows };
  };

  const handleExportCsv = () => {
    const { taskColumns, rows } = buildExportPayload();
    const res = exportCsv("tasks", taskColumns, rows, role);
    toastSuccess("CSV exported", `${res.rowCount} tasks downloaded (${res.columnCount} columns).`);
  };

  const handleExportExcel = async () => {
    const { taskColumns, rows } = buildExportPayload();
    const res = await exportExcel("tasks", "Tasks", taskColumns, rows, role);
    toastSuccess("Excel exported", `${res.rowCount} tasks downloaded (${res.columnCount} columns).`);
  };

  const handleExportPdf = () => {
    const { taskColumns, rows } = buildExportPayload();
    const res = exportPdf("tasks", "WMM Tasks Report", taskColumns, rows, role);
    toastSuccess("PDF exported", `${res.rowCount} tasks downloaded (${res.columnCount} columns).`);
  };

  const handleExportDocx = () => {
    const { taskColumns, rows } = buildExportPayload();
    const res = exportDocx("tasks", "WMM Tasks Report", taskColumns, rows, role);
    toastSuccess("Word exported", `${res.rowCount} tasks downloaded (${res.columnCount} columns).`);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const ev = events.find((x) => x.id === (newEventId || events[0]?.id));
    if (!ev || !newTitle.trim()) {
      toastError("Enter a task title and select an event.");
      return;
    }
    createTask({
      event_id: ev.id,
      event_code: ev.event_code,
      title: newTitle.trim(),
      description: "",
      workstream: newWorkstream,
      status: "Not Started",
      priority: newPriority,
      owner_id: newOwnerId,
      approver_id: newApproverId || ev.owner_id,
      vendor_id: newVendorId || null,
      start_date: newStartDate || TODAY_ISO,
      due_date: "",
      completion_date: null,
      dependency_task_id: null,
      blocker_note: "",
    });
    setNewTitle("");
    setNewVendorId("");
    setNewStartDate(TODAY_ISO);
    setAddingWs(false);
    setNewWsName("");
    setNewTaskOpen(false);
    toastSuccess("Task created", `${ev.event_code} · ${newTitle.trim()}`);
  };

  const handleDragEnd = (evt: DragEndEvent) => {
    if (!evt.over) return;
    requestStatusChange(String(evt.active.id), String(evt.over.id) as TaskStatus);
  };

  const viewSwitcher = (
    <div
      role="group"
      aria-label="Tasks view switcher"
      className="surface-inset-sm inline-flex h-9 items-center gap-0.5 p-0.5"
    >
      {(
        [
          { id: "list", label: "List", icon: List },
          { id: "kanban", label: "Kanban", icon: FolderKanban },
          { id: "gantt", label: "Gantt", icon: CalendarClock },
        ] as const
      ).map((opt) => {
        const Icon = opt.icon;
        const active = viewMode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => setViewMode(opt.id)}
            className={cn(
              "soft-press inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium",
              active
                ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Breadcrumbs items={[{ label: "Home", href: "/home" }, { label: "Tasks" }]} />
          <div className="flex items-center gap-1.5">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Tasks
            </h1>
            <InfoTip id="workstream" />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {filteredTasks.length} of {visibleTasks.length} deliverables across active workstreams
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowCharts((v) => !v)}
          >
            {showCharts ? "Hide chart" : "Charts"}
          </Button>
          <ExportMenu
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
            onExportPdf={handleExportPdf}
            onExportDocx={handleExportDocx}
          />
          {editable && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setNewEventId(events[0]?.id ?? "");
                const firstApprover = users.find(
                  (u) => u.status === "Active" && u.role === "Approver"
                );
                if (firstApprover) setNewApproverId(firstApprover.id);
                setNewTaskOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              New task
            </Button>
          )}
        </div>
      </div>

      {specialFilter === "overdue-blocked" && (
        <div className="flex items-center gap-2 text-xs">
          <span className="soft-chip inline-flex items-center gap-2 border border-status-overdue bg-card px-3 py-1 font-medium text-status-overdue-text">
            <span>Filter: Overdue / Blocked</span>
            <button
              type="button"
              onClick={() => router.push("/tasks")}
              className="text-accent-text hover:underline"
            >
              Clear
            </button>
          </span>
        </div>
      )}

      <FilterBar
        scope="tasks"
        stageOrStatusOptions={TASK_STATUSES}
        stageOrStatusLabel="Status"
        resultCount={filteredTasks.length}
        getDraftCount={getDraftCount}
        viewSwitcher={viewSwitcher}
        searchPlaceholder="Search event code, task title, or workstream..."
      />

      {showCharts && (
        <TasksOwnerStackedChart
          tasks={visibleTasks}
          users={users}
          onSelectOwnerId={(ownerId) =>
            setScopeFilter("tasks", { owners: [ownerId] })
          }
        />
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No matching tasks"
          description="Try adjusting your search or clearing active filters."
          actionLabel="Clear filters"
          onAction={() => clearScopeFilters("tasks")}
        />
      ) : viewMode === "list" ? (
        <>
          <div className="surface-raised hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-0 text-left text-sm">
                <thead>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id} className="bg-background/50">
                      {hg.headers.map((header, idx) => {
                        const sorted = header.column.getIsSorted();
                        return (
                          <th
                            key={header.id}
                            className={cn(
                              "whitespace-nowrap border-b border-border px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
                              idx === 0 &&
                                "sticky left-0 z-30 w-[132px] min-w-[132px] max-w-[132px] overflow-hidden border-r border-border bg-card"
                            )}
                          >
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1 hover:text-foreground"
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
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
                <tbody>
                  {orderedRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedTaskId(row.original.id)}
                      className="cursor-pointer hover:bg-background/60"
                    >
                      {row.getAllCells().map((cell, idx) => (
                        <td
                          key={cell.id}
                          className={cn(
                            "border-b border-border px-3.5 py-3 align-middle",
                            idx === 0 &&
                              "sticky left-0 z-20 w-[132px] min-w-[132px] max-w-[132px] overflow-hidden border-r border-border bg-card"
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards (<768px) */}
          <div className="space-y-3 md:hidden">
            {filteredTasks.map((t) => {
              const owner = userMap.get(t.owner_id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className="surface-raised block w-full space-y-2.5 p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-sm border border-border bg-background px-1 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                        #{formatTaskCode(t)}
                      </span>
                      <span className="font-heading text-xs font-semibold text-accent-text">
                        {formatShortEventId(t.event_code)}
                      </span>
                    </div>
                    <StatusPill label={t.priority} tone={getPriorityTone(t.priority)} showDot={false} />
                  </div>
                  <div>
                    <h3 className="font-heading text-base font-semibold text-foreground">
                      {t.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {eventMap.get(t.event_id)?.client_name ?? ""} · {t.workstream}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-accent bg-accent font-heading text-[10px] font-bold text-accent-foreground">
                        {owner?.initials ?? "WM"}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {formatShortDate(t.due_date)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isTaskOverdue(t) && <StatusPill label="Overdue" tone="overdue" />}
                      <StatusPill label={t.status} tone={getTaskStatusTone(t.status)} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : viewMode === "kanban" ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className="overflow-x-auto pb-3">
            <div className="flex min-w-max gap-3">
              {TASK_STATUSES.map((st) => (
                <TaskKanbanColumn
                  key={st}
                  status={st}
                  tasks={filteredTasks.filter((t) => t.status === st)}
                  userMap={userMap}
                  editable={editable}
                  onOpen={(t) => setSelectedTaskId(t.id)}
                />
              ))}
            </div>
          </div>
        </DndContext>
      ) : (
        <GanttChart
          rows={ganttRows}
          showDependencies
          todayIso={TODAY_ISO}
          leftColumnTitle="Task"
          onBarClick={(row) => setSelectedTaskId(row.id)}
        />
      )}

      {/* Task Slide-Over / Mobile Bottom Sheet */}
      <TaskDetailDrawer
        task={selectedTask}
        allTasks={tasks}
        users={users}
        vendors={vendors}
        workstreams={allWorkstreams}
        role={role}
        open={selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
        onUpdateTask={updateTask}
        onAddWorkstream={addWorkstream}
        onAddComment={addTaskComment}
      />

      {/* Required Blocker Note Dialog when moving to Blocked */}
      <Dialog
        open={blockerPrompt !== null}
        onOpenChange={(open) => {
          if (!open) setBlockerPrompt(null);
        }}
      >
        <DialogContent className="max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Blocker note required</DialogTitle>
            <DialogDescription>
              Explain what is blocking this task before moving it to Blocked.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <div className="flex justify-end">
              <CharCounter length={(blockerPrompt?.note ?? "").length} max={50} />
            </div>
            <textarea
              rows={3}
              maxLength={50}
              value={blockerPrompt?.note ?? ""}
              onChange={(e) =>
                setBlockerPrompt((prev) =>
                  prev ? { ...prev, note: e.target.value.slice(0, 50) } : null
                )
              }
              placeholder="e.g. Awaiting vendor fire safety certificate..."
              className="surface-inset-sm w-full p-3 text-sm text-foreground"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBlockerPrompt(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!blockerPrompt?.note.trim()) {
                  toastError("Enter a blocker note first.");
                  return;
                }
                const res = updateTask(blockerPrompt.taskId, {
                  status: "Blocked",
                  blocker_note: blockerPrompt.note.trim(),
                });
                if (!res.ok) {
                  toastError(res.reason ?? "Could not set Blocked status");
                  return;
                }
                setBlockerPrompt(null);
                toastSuccess("Task marked Blocked");
              }}
            >
              Mark Blocked
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Task Dialog */}
      <Dialog open={newTaskOpen} onOpenChange={setNewTaskOpen}>
        <DialogContent className="max-w-[460px]">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>Link this deliverable to an event.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Event
              </label>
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
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Title *
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Confirm stage lighting plot"
                className="surface-inset-sm h-9 w-full px-3 text-xs text-foreground"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Workstream
                </label>
                <SoftSelect
                  value={newWorkstream}
                  onChange={(e) => {
                    if (e.target.value === "__add__") {
                      setAddingWs(true);
                      setNewWsName("");
                      return;
                    }
                    setNewWorkstream(e.target.value);
                  }}
                  className="h-9 text-xs"
                >
                  {allWorkstreams.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                  <option value="__add__">+ Add workstream</option>
                </SoftSelect>
                {addingWs && (
                  <div className="mt-1.5 flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      value={newWsName}
                      onChange={(e) => setNewWsName(e.target.value)}
                      placeholder="New workstream..."
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const res = addWorkstream(newWsName);
                          if (!res.ok) {
                            toastError(res.reason ?? "Could not add workstream");
                            return;
                          }
                          if (res.value) setNewWorkstream(res.value);
                          toastSuccess("Workstream added", res.value);
                          setNewWsName("");
                          setAddingWs(false);
                        } else if (e.key === "Escape") {
                          setNewWsName("");
                          setAddingWs(false);
                        }
                      }}
                      className="surface-inset-sm h-7 min-w-0 flex-1 px-2 text-xs text-foreground"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2 text-[10px]"
                      onClick={() => {
                        const res = addWorkstream(newWsName);
                        if (!res.ok) {
                          toastError(res.reason ?? "Could not add workstream");
                          return;
                        }
                        if (res.value) setNewWorkstream(res.value);
                        toastSuccess("Workstream added", res.value);
                        setNewWsName("");
                        setAddingWs(false);
                      }}
                    >
                      Add
                    </Button>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Vendor
                </label>
                <SoftSelect
                  value={newVendorId}
                  onChange={(e) => setNewVendorId(e.target.value)}
                  className="h-9 text-xs"
                >
                  <option value="">None</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Priority
                </label>
                <SoftSelect
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as Priority)}
                  className="h-9 text-xs"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Owner
                </label>
                <SoftSelect
                  value={newOwnerId}
                  onChange={(e) => setNewOwnerId(e.target.value)}
                  className="h-9 text-xs"
                >
                  {users
                    .filter((u) => u.status === "Active" && u.role === "Approver")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground">
                  <span>Approver / Support</span>
                  <InfoTip id="support-approver" />
                </label>
                <SoftSelect
                  value={newApproverId}
                  onChange={(e) => setNewApproverId(e.target.value)}
                  className="h-9 text-xs"
                >
                  {users
                    .filter((u) => u.status === "Active" && u.role === "Approver")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                </SoftSelect>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Start date
                </label>
                <input
                  type="date"
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                  className="surface-inset-sm h-9 w-full px-2.5 text-xs text-foreground"
                />
              </div>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setNewTaskOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Create task</Button>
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

export default function TasksPage() {
  return (
    <React.Suspense fallback={<SkeletonTable rows={6} />}>
      <TasksContent />
    </React.Suspense>
  );
}
